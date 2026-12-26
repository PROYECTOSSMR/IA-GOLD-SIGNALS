// CENTINELA GOLD IA · relevo entre el MT5 del cliente y la app web
//
//   Robot MT5 (Centinela_Conector) ──► /ea/*   ──┐
//                                                ├─ Sala (un Durable Object por usuario)
//   App web (navegador o celular)   ──► /web/* ──┘
//
// Variables del Worker (Configuración → Variables y secretos):
//   FB_PROYECTO  = journal-trading-61c9d          (texto)
//   ADMIN        = UID de los administradores, separados por coma (texto)
//   ORIGENES     = https://proyectossmr.github.io (texto; separados por coma)
//   SECRETO      = cadena larga al azar           (SECRETO: firma las sesiones y las llaves del conector)
// Enlace Durable Object:  SALA → clase Sala

import { chat, profundo } from './chat_ia.js';

const VERSION = '1.3.2';
const SESION_MS = 2 * 3600e3;          // la web renueva su sesión cada 2 h
const EA_VIVO_MS = 20e3;               // sin latido en 20 s = MT5 desconectado
const ESPERA_VELAS_MS = 25e3;          // cuánto espera la web a que el MT5 mande velas
const TFS = { '1m': 60e3, '5m': 300e3, '15m': 900e3, '30m': 1800e3, '1h': 3600e3, '2h': 7200e3, '4h': 14400e3,
              '1d': 86400e3, '1w': 604800e3, '1M': 2592000e3 };

// ------------------------------------------------------------------ utilidades
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uTxt = s => b64u(enc.encode(s));
const desB64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra } });

async function hmac(secreto, texto) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(texto)));
}
function igual(a, b) {               // comparación en tiempo constante
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0;
}
const admins = env => String(env.ADMIN || '').split(',').map(s => s.trim()).filter(Boolean);

function cors(resp, req, env) {
  const o = req.headers.get('Origin') || '';
  // direcciones de la plataforma siempre permitidas (además de las que se pongan en la variable ORIGENES)
  const fijas = ['https://iagoldsentinel.com', 'https://www.iagoldsentinel.com', 'https://centinela-gold-ia.sanfel0586.workers.dev', 'https://proyectossmr.github.io'];
  const ok = fijas.concat(String(env.ORIGENES || '').split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean));
  const permitido = ok.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
  const h = new Headers(resp.headers);
  if (permitido) {
    h.set('Access-Control-Allow-Origin', o);
    h.set('Vary', 'Origin');
    h.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    h.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    h.set('Access-Control-Expose-Headers', 'X-EA');
    h.set('Access-Control-Max-Age', '86400');
  }
  return new Response(resp.body, { status: resp.status, headers: h });
}

// JSON con claves ordenadas (para que la huella del registro sea siempre la misma)
const estable = v => Array.isArray(v) ? '[' + v.map(estable).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + estable(v[k])).join(',') + '}'
  : JSON.stringify(v === undefined ? null : v);
async function sha256(t) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(t)))].map(b => b.toString(16).padStart(2, '0')).join(''); }

// ------------------------------------------------------------------ Firebase: verificar el token de inicio de sesión
let JWKS = { t: 0, keys: null };
async function clavesGoogle() {
  if (JWKS.keys && Date.now() - JWKS.t < 3600e3) return JWKS.keys;
  const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
  if (!r.ok) throw new Error('jwks ' + r.status);
  JWKS = { t: Date.now(), keys: (await r.json()).keys };
  return JWKS.keys;
}
async function verificarFirebase(idToken, env) {
  const p = String(idToken || '').split('.');
  if (p.length !== 3) return null;
  let cab, cuerpo;
  try { cab = JSON.parse(new TextDecoder().decode(desB64u(p[0]))); cuerpo = JSON.parse(new TextDecoder().decode(desB64u(p[1]))); }
  catch (e) { return null; }
  if (cab.alg !== 'RS256') return null;
  const jwk = (await clavesGoogle()).find(k => k.kid === cab.kid);
  if (!jwk) return null;
  const k = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, desB64u(p[2]), enc.encode(p[0] + '.' + p[1]));
  const ahora = Date.now() / 1000;
  if (!ok || cuerpo.aud !== env.FB_PROYECTO || cuerpo.iss !== 'https://securetoken.google.com/' + env.FB_PROYECTO
      || !(cuerpo.exp > ahora) || cuerpo.iat > ahora + 300 || !cuerpo.sub) return null;
  return { uid: cuerpo.sub, email: cuerpo.email || '' };
}

// suscripción: centinela_usuarios/{uid} (estado 'activo' y vence en el futuro). Se lee con el token del propio usuario.
async function suscripcion(uid, idToken, env) {
  if (admins(env).includes(uid)) return { ok: true, admin: true, vence: Date.now() + 3650 * 86400e3 };
  const url = `https://firestore.googleapis.com/v1/projects/${env.FB_PROYECTO}/databases/(default)/documents/centinela_usuarios/${uid}`;
  const r = await fetch(url, { headers: { Authorization: 'Bearer ' + idToken } });
  if (r.status === 404) return { ok: false, motivo: 'sin_cuenta' };
  if (!r.ok) return { ok: false, motivo: 'firestore_' + r.status };
  const f = (await r.json()).fields || {};
  const estado = f.estado && f.estado.stringValue;
  const vence = f.vence && f.vence.timestampValue ? Date.parse(f.vence.timestampValue) : 0;
  if (estado !== 'activo') return { ok: false, motivo: estado || 'sin_estado' };
  if (!(vence > Date.now())) return { ok: false, motivo: 'vencida', vence };
  return { ok: true, admin: false, vence };
}

// sesión de la web: base64(json).firma
async function crearSesion(datos, env) {
  const cuerpo = b64uTxt(JSON.stringify(datos));
  return cuerpo + '.' + await hmac(env.SECRETO, 'ses:' + cuerpo);
}
async function leerSesion(req, env) {
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const [cuerpo, firma] = t.split('.');
  if (!cuerpo || !firma || !igual(firma, await hmac(env.SECRETO, 'ses:' + cuerpo))) return null;
  let d; try { d = JSON.parse(new TextDecoder().decode(desB64u(cuerpo))); } catch (e) { return null; }
  if (!(d.exp > Date.now()) || !(d.vence > Date.now())) return null;
  return d;
}

// llave del conector (la pega el cliente en el robot): CGI1.<uid>.<firma>
async function llaveEA(uid, env) { return `CGI1.${uid}.${(await hmac(env.SECRETO, 'ea:' + uid)).slice(0, 32)}`; }
async function uidDeLlave(llave, env) {
  const p = String(llave || '').trim().split('.');
  if (p.length !== 3 || p[0] !== 'CGI1' || !/^[A-Za-z0-9]{10,64}$/.test(p[1])) return null;
  return igual(p[2], (await hmac(env.SECRETO, 'ea:' + p[1])).slice(0, 32)) ? p[1] : null;
}

// ------------------------------------------------------------------ velas mayores a partir de 1 h (como el sistema original)
// 2H / 4H: bloques UTC. Diario / semanal: día de Forex que cierra a las 17:00 de Nueva York, etiquetado a las 00:00 UTC.
const BASE_TF = { '2h': ['1h', 2], '4h': ['1h', 4], '1d': ['1h', 24], '1w': ['1h', 120] };
function domingo(y, mes, n) {               // n-ésimo domingo del mes (mes 0-11), en días desde 1970
  const d1 = Date.UTC(y, mes, 1) / 86400e3, dow = (d1 + 4) % 7;   // 0 = domingo
  return d1 + ((7 - dow) % 7) + 7 * (n - 1);
}
function nyOffset(ms) {                     // horas de Nueva York respecto a UTC (−4 verano, −5 invierno)
  const y = new Date(ms).getUTCFullYear();
  const ini = domingo(y, 2, 2) * 86400e3 + 7 * 3600e3, fin = domingo(y, 10, 1) * 86400e3 + 6 * 3600e3;
  return ms >= ini && ms < fin ? -4 : -5;
}
function agregar(rows, tf) {
  const out = [];
  if (tf === '2h' || tf === '4h') {
    const g = (tf === '2h' ? 2 : 4) * 3600e3;
    for (const r of rows) {
      const k = r.t - (r.t % g), b = out[out.length - 1];
      if (b && b.t === k) { b.h = Math.max(b.h, r.h); b.l = Math.min(b.l, r.l); b.c = r.c; b.v += r.v; }
      else out.push({ t: k, o: r.o, h: r.h, l: r.l, c: r.c, v: r.v });
    }
    return out;
  }
  for (const r of rows) {
    const dia = Math.floor((r.t + (nyOffset(r.t) + 7) * 3600e3) / 86400e3), dow = (dia + 4) % 7;
    if (dow === 0 || dow === 6) continue;                          // fin de semana: cotizaciones residuales
    const k = tf === '1d' ? dia : dia - ((dow + 6) % 7);           // semana desde el lunes
    const b = out[out.length - 1];
    if (b && b._k === k) { b.h = Math.max(b.h, r.h); b.l = Math.min(b.l, r.l); b.c = r.c; b.v += r.v; b._n++; }
    else out.push({ _k: k, _n: 1, t: k * 86400e3, o: r.o, h: r.h, l: r.l, c: r.c, v: r.v });
  }
  return out.filter((b, i) => b._n >= (tf === '1d' ? 4 : 1) || i === out.length - 1)
            .map(({ t, o, h, l, c, v }) => ({ t, o, h, l, c, v }));
}
function mensual(rows) {                    // velas MN1 del broker → día 1 a las 00:00 UTC
  return rows.map(r => { const d = new Date(r.t + 12 * 3600e3); return { ...r, t: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) }; });
}

// ------------------------------------------------------------------ COT de la CFTC (público, caché 12 h)
const COT_CODES = { EUR: '099741', GBP: '096742', JPY: '097741', CHF: '092741', AUD: '232741', CAD: '090741',
                    NZD: '112741', USD: '098662', XAU: '088691', XAG: '084691' };
let COT = { t: 0, data: null };
async function cot() {
  if (COT.data && Date.now() - COT.t < 12 * 3600e3) return COT.data;
  const where = `cftc_contract_market_code in(${Object.values(COT_CODES).map(c => `'${c}'`).join(',')}) AND report_date_as_yyyy_mm_dd >= '2019-01-01'`;
  const q = new URLSearchParams({
    $select: 'cftc_contract_market_code,report_date_as_yyyy_mm_dd,noncomm_positions_long_all,noncomm_positions_short_all,comm_positions_long_all,comm_positions_short_all,open_interest_all',
    $where: where, $limit: '50000', $order: 'report_date_as_yyyy_mm_dd' });
  const r = await fetch('https://publicreporting.cftc.gov/resource/6dca-aqww.json?' + q, { cf: { cacheTtl: 43200 } });
  if (!r.ok) { if (COT.data) return COT.data; throw new Error('cftc ' + r.status); }
  const inv = Object.fromEntries(Object.entries(COT_CODES).map(([k, v]) => [v, k])), out = {};
  for (const x of await r.json()) {
    const k = inv[x.cftc_contract_market_code];
    const L = +x.noncomm_positions_long_all, S = +x.noncomm_positions_short_all, OI = +x.open_interest_all;
    if (!k || !Number.isFinite(L) || !Number.isFinite(S) || !Number.isFinite(OI)) continue;
    (out[k] = out[k] || []).push({ d: x.report_date_as_yyyy_mm_dd.slice(0, 10), net: OI ? (L - S) / OI : 0, L, S,
      CL: +x.comm_positions_long_all || 0, CS: +x.comm_positions_short_all || 0, OI });
  }
  COT = { t: Date.now(), data: out };
  return out;
}

// ------------------------------------------------------------------ Telegram
const tgEsc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const tgSym = s => (s.length === 6 ? s.slice(0, 3) + '/' + s.slice(3) : s);
const tgDec = s => (/^XAU/.test(s) ? 2 : /^XAG/.test(s) ? 3 : /JPY$/.test(s) ? 3 : /^(US|NAS|SPX|GER|UK|BTC|ETH)/.test(s) ? 2 : 5);
const tgTf = t => ({ '15m': '15 min', '30m': '30 min', '1h': '1 hora', '2h': '2 horas', '4h': '4 horas', '1d': 'Diario' }[t] || t);
function tgHoraNY(ms) {
  try { return new Date(ms).toLocaleTimeString('es-CO', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false }); }
  catch (e) { return ''; }
}
function tgSenal(b) {
  const d = tgDec(b.sym), compra = b.dir === 1;
  const lineas = [
    `${compra ? '🟢' : '🔴'} <b>${compra ? 'COMPRA' : 'VENTA'} · ${tgEsc(tgSym(b.sym))}</b> · ${tgEsc(tgTf(b.tf))}`,
    '',
    `Entrada: <code>${b.entry.toFixed(d)}</code>`,
    `Stop: <code>${b.sl.toFixed(d)}</code>`,
    `Objetivo: <code>${b.tp.toFixed(d)}</code>`,
  ];
  if (typeof b.p === 'number' && isFinite(b.p)) lineas.push(`Probabilidad del comité: ${(b.p * 100).toFixed(0)}%${b.prec ? ' ★' : ''}`);
  lineas.push(`Stop a la entrada al llegar a +1R · ${tgHoraNY(Date.now())} NY`, '', '<i>IA GOLD SENTINEL · Gold Trading Academy · no es asesoría financiera</i>');
  return lineas.join('\n');
}
function tgResultado(s0, b) {
  const R = typeof b.R === 'number' && isFinite(b.R) ? b.R : null, d = tgDec(s0.sym);
  const tit = { objetivo: '✅ OBJETIVO', 'a cero': '⚪ CERRADA A CERO', stop: '🔴 STOP', tiempo: '⏹ CERRADA POR TIEMPO' }[b.status] || '⏹ CERRADA';
  return `${tit} · ${tgEsc(tgSym(s0.sym))} ${tgEsc(tgTf(s0.tf))} ${s0.dir === 1 ? 'compra' : 'venta'}` +
    (R != null ? `\nResultado: <b>${R >= 0 ? '+' : ''}${R.toFixed(2)}R</b>` : '') +
    (typeof b.exit === 'number' && isFinite(b.exit) ? ` · salida <code>${b.exit.toFixed(d)}</code>` : '');
}
// envía a canal y (si existe) chat privado; si hay mensajes previos, responde a ellos. Devuelve [{c, m}]
async function tgEnviar(E, texto, previos) {
  const chats = [E.TG_CANAL, E.TG_PRIVADO].filter(Boolean), out = [];
  out.errores = [];
  for (const c of chats) {
    const ant = (previos || []).find(x => x.c === String(c));
    const cuerpo = { chat_id: c, text: texto, parse_mode: 'HTML', disable_web_page_preview: true };
    if (ant) cuerpo.reply_parameters = { message_id: ant.m, allow_sending_without_reply: true };
    try {
      const r = await fetch(`${E.TG_API || 'https://api.telegram.org'}/bot${E.TG_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
      const d = await r.json().catch(() => ({}));
      if (d.ok && d.result) out.push({ c: String(c), m: d.result.message_id });
      else out.errores.push(`${String(c) === String(E.TG_CANAL) ? 'canal' : 'tu chat'}: ${d.description || 'HTTP ' + r.status}`);
    } catch (e) { out.errores.push('sin conexión con Telegram'); }
  }
  return out;
}

// ------------------------------------------------------------------ Worker
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), ruta = url.pathname;
    if (req.method === 'OPTIONS') return cors(new Response(null, { status: 204 }), req, env);
    if (!env.SECRETO || !env.FB_PROYECTO) return json({ error: 'Faltan las variables SECRETO o FB_PROYECTO' }, 500);
    try {
      // --- la web inicia sesión con su token de Firebase
      if (ruta === '/web/sesion' && req.method === 'POST') {
        const idToken = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
        const u = await verificarFirebase(idToken, env);
        if (!u) return cors(json({ error: 'token_invalido' }, 401), req, env);
        const s = await suscripcion(u.uid, idToken, env);
        if (!s.ok) return cors(json({ error: 'sin_suscripcion', motivo: s.motivo, vence: s.vence || null }, 403), req, env);
        const exp = Date.now() + SESION_MS;
        return cors(json({ sesion: await crearSesion({ uid: u.uid, adm: s.admin, exp, vence: s.vence }, env),
                           exp, vence: s.vence, admin: s.admin, llave_ea: await llaveEA(u.uid, env), version: VERSION }), req, env);
      }
      if (ruta.startsWith('/web/')) {
        const s = await leerSesion(req, env);
        if (!s) return cors(json({ error: 'sesion' }, 401), req, env);
        if (ruta === '/web/cot') return cors(json(await cot()), req, env);
        const sala = env.SALA.get(env.SALA.idFromName(s.uid));
        const h = new Headers(req.headers);
        h.set('X-CGI-Adm', s.adm ? '1' : '0');
        return cors(await sala.fetch(new Request(req, { headers: h })), req, env);
      }
      if (ruta.startsWith('/ea/')) {
        const uid = await uidDeLlave(req.headers.get('X-Llave'), env);
        if (!uid) return json({ error: 'llave_invalida' }, 401);
        return env.SALA.get(env.SALA.idFromName(uid)).fetch(req);
      }
      if (ruta === '/') return new Response('CENTINELA GOLD IA · relevo ' + VERSION, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      return json({ error: 'no_encontrado' }, 404);
    } catch (e) {
      return cors(json({ error: 'interno', detalle: String(e && e.message || e).slice(0, 200) }, 500), req, env);
    }
  },
};

// ------------------------------------------------------------------ Sala: el estado en vivo de un usuario
export class Sala {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.quotes = {};            // EURUSD → {p,bid,ask,hi,lo,ch,t,src}
    this.ea = null;              // {visto, broker, cuenta, servidor, simbolos, version, offset}
    this.pedidos = new Map();    // id → {sym, tf, limit, enviado, waiters: []}
    this.cache = new Map();      // 'EURUSD|1h' → {t, rows}
    this.cal = null;             // {t, data}
    this.webVisto = 0;
    this.n = 0;
  }

  eaVivo() { return this.ea && Date.now() - this.ea.visto < EA_VIVO_MS; }
  estado() {
    return { conectado: !!this.eaVivo(), visto: this.ea ? this.ea.visto : 0, broker: this.ea && this.ea.broker,
             cuenta: this.ea && this.ea.cuenta, servidor: this.ea && this.ea.servidor, version: this.ea && this.ea.version,
             simbolos: this.ea ? this.ea.simbolos : {}, faltan: this.ea ? this.ea.faltan : [] };
  }

  async fetch(req) {
    const url = new URL(req.url), r = url.pathname;
    // ---------------- desde el robot de MT5
    if (r === '/ea/latido') {
      const b = await req.json().catch(() => ({}));
      const ahora = Date.now();
      this.ea = { visto: ahora, broker: String(b.broker || '').slice(0, 60), cuenta: String(b.cuenta || '').slice(0, 20),
                  servidor: String(b.servidor || '').slice(0, 60), version: String(b.version || '').slice(0, 12),
                  simbolos: b.simbolos && typeof b.simbolos === 'object' ? b.simbolos : (this.ea ? this.ea.simbolos : {}),
                  faltan: Array.isArray(b.faltan) ? b.faltan.slice(0, 60) : (this.ea ? this.ea.faltan : []), offset: +b.offset || 0 };
      if (b.q && typeof b.q === 'object') {
        for (const [k, v] of Object.entries(b.q)) {
          if (!Array.isArray(v)) continue;
          const [bid, ask, hi, lo, ch, t] = v.map(Number);
          if (!(bid > 0)) continue;
          this.quotes[k] = { p: bid, bid, ask, hi, lo, ch, t: t || ahora, src: (this.ea.simbolos[k] || k) + ' · MT5', mode: 'streaming' };
        }
      }
      // pedidos de velas pendientes (se reenvían si el robot no respondió en 12 s)
      const pend = [];
      for (const [id, p] of this.pedidos) {
        if (ahora - p.creado > ESPERA_VELAS_MS + 5e3) { this.pedidos.delete(id); continue; }
        if (!p.enviado || ahora - p.enviado > 12e3) { p.enviado = ahora; pend.push({ id, sym: p.sym, tf: p.tf, n: p.limit }); }
      }
      const calViejo = !this.cal || ahora - this.cal.t > 15 * 60e3;
      // si nadie mira la web, el robot late más despacio (menos peticiones)
      const mirando = ahora - this.webVisto < 90e3 || this.pedidos.size > 0;
      // pedido de velas pendiente: rápido · alguien mirando: cada 2,5 s · nadie: cada 20 s
      return json({ pedidos: pend, calendario: calViejo, espera: this.pedidos.size > 0 ? 1000 : (mirando ? 2500 : 20000) });
    }
    if (r === '/ea/velas') {
      const b = await req.json().catch(() => ({}));
      const p = this.pedidos.get(String(b.id));
      const rows = Array.isArray(b.rows) ? b.rows : null;
      if (rows) {
        const velas = [];
        for (const x of rows) {
          if (!Array.isArray(x) || x.length < 5) continue;
          velas.push({ t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] || 0 });
        }
        velas.sort((a, c) => a.t - c.t);
        const key = (p ? p.sym : b.sym) + '|' + (p ? p.tf : b.tf);
        this.cache.set(key, { t: Date.now(), rows: velas, pedido: p ? p.limit : velas.length });
        if (this.cache.size > 80) this.cache.delete(this.cache.keys().next().value);
        if (p) { p.waiters.forEach(w => w.ok(velas)); this.pedidos.delete(String(b.id)); }
      } else if (p) {
        p.waiters.forEach(w => w.mal(String(b.error || 'sin_datos'))); this.pedidos.delete(String(b.id));
      }
      return json({ ok: true });
    }
    if (r === '/ea/calendario') {
      const b = await req.json().catch(() => ({}));
      if (Array.isArray(b.ev)) {
        const imp = ['None', 'Low', 'Medium', 'High', 'Holiday'];
        this.cal = { t: Date.now(), data: b.ev.filter(Array.isArray).map(e => ({ t: +e[0], cur: String(e[1] || ''), impact: imp[+e[2]] || 'Low',
          title: String(e[3] || '').slice(0, 120), forecast: e[4] == null ? '' : String(e[4]), previous: e[5] == null ? '' : String(e[5]) }))
          .sort((a, c) => a.t - c.t) };
      }
      return json({ ok: true });
    }

    // ---------------- desde la web
    this.webVisto = Date.now();
    const cab = { 'X-EA': JSON.stringify({ c: !!this.eaVivo(), b: this.ea && this.ea.broker, v: this.ea && this.ea.visto }) };
    if (r === '/web/estado') return json(this.estado());
    // ---- Analista IA (no necesita el MT5, salvo para consultar velas de otro par)
    if (r === '/web/chat/estado') {
      const adm = req.headers.get('X-CGI-Adm') === '1', limite = +(this.env.CHAT_MES || 300);
      const usados = (await this.state.storage.get('chat:' + new Date().toISOString().slice(0, 7))) || 0;
      return json({ mode: 'web', web: true, ready: !!this.env.ANTHROPIC_KEY, model: 'IA GOLD SENTINEL',
                    usados, limite: adm ? null : limite, restantes: adm ? null : Math.max(0, limite - usados) });
    }
    if ((r === '/web/chat' || r === '/web/deep') && req.method === 'POST') {
      const adm = req.headers.get('X-CGI-Adm') === '1', limite = +(this.env.CHAT_MES || 300);
      const clave = 'chat:' + new Date().toISOString().slice(0, 7);
      const usados = (await this.state.storage.get(clave)) || 0, coste = r === '/web/deep' ? 2 : 1;
      const cuerpo = await req.json().catch(() => ({}));
      const { readable, writable } = new TransformStream();
      const w = writable.getWriter();
      const emit = ev => w.write(enc.encode('data: ' + JSON.stringify(ev) + '\n\n')).catch(() => {});
      const trabajo = (async () => {
        try {
          if (!adm && usados + coste > limite) {
            emit({ type: 'error', message: `Llegaste al límite de ${limite} mensajes del Analista IA este mes. Se renueva el día 1.` });
            return;
          }
          await this.state.storage.put(clave, usados + coste);
          const velasMT5 = (sym, tf, n) => this.velas(sym, tf, n);
          if (r === '/web/chat') await chat({ cuerpo, env: this.env, emit, velasMT5 });
          else await profundo({ cuerpo, env: this.env, emit });
        } catch (e) {
          emit({ type: 'error', message: 'Error del Analista IA: ' + String(e && e.message || e).slice(0, 200) });
        } finally { w.close().catch(() => {}); }
      })();
      this.state.waitUntil && this.state.waitUntil(trabajo);
      return new Response(readable, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' } });
    }

    // ---- señales a Telegram (solo el administrador las emite; el token del bot vive en Cloudflare) ----
    if (r.startsWith('/web/tg/')) {
      const adm = req.headers.get('X-CGI-Adm') === '1', E = this.env;
      const listo = !!(E.TG_TOKEN && E.TG_CANAL);
      if (r === '/web/tg/estado') return json({ adm, listo, canal: !!E.TG_CANAL, privado: !!E.TG_PRIVADO });
      if (!adm) return json({ error: 'solo_admin' }, 403);
      if (req.method !== 'POST') return json({ error: 'metodo' }, 405);
      if (!listo) return json({ error: 'telegram_sin_configurar' }, 503);
      let b; try { b = JSON.parse((await req.text()).slice(0, 4000)); } catch (e) { return json({ error: 'json' }, 400); }
      const st = this.state.storage;
      if (r === '/web/tg/prueba') {
        const ids = await tgEnviar(E, '🛰 <b>IA GOLD SENTINEL</b>\nConexión con Telegram lista. Aquí llegarán las señales.');
        const tk = String(E.TG_TOKEN), forma = /^\d{6,12}:[A-Za-z0-9_-]{30,50}$/.test(tk) ? 'ok' : `token con forma rara (${tk.length} caracteres${/\s/.test(tk) ? ', con espacios' : ''}${/^bot/i.test(tk) ? ', empieza por bot' : ''})`;
        return json({ ok: ids.length > 0, enviados: ids.length, error: ids.length ? undefined : 'Telegram dice → ' + ids.errores.join(' · ') + (forma === 'ok' ? '' : ' · ' + forma) });
      }
      if (r === '/web/tg/senal') {
        const num = v => typeof v === 'number' && isFinite(v);
        if (!b || typeof b.key !== 'string' || b.key.length > 80 || typeof b.sym !== 'string' || !/^[A-Z0-9]{3,12}$/.test(b.sym)
            || typeof b.tf !== 'string' || b.tf.length > 6 || (b.dir !== 1 && b.dir !== -1) || !num(b.entry) || !num(b.sl) || !num(b.tp))
          return json({ error: 'senal no válida' }, 400);
        if (await st.get('tg:' + b.key)) return json({ duplicado: true });
        const ids = await tgEnviar(E, tgSenal(b));
        await st.put('tg:' + b.key, { ids, sym: b.sym, tf: b.tf, dir: b.dir, entry: b.entry, at: Date.now() });
        return json({ ok: ids.length > 0, enviados: ids.length });
      }
      if (r === '/web/tg/resultado') {
        if (!b || typeof b.key !== 'string' || b.key.length > 80 || typeof b.status !== 'string') return json({ error: 'resultado no válido' }, 400);
        const s0 = await st.get('tg:' + b.key);
        if (!s0) return json({ error: 'sin_senal' }, 404);
        if (s0.res) return json({ duplicado: true });
        const ids = await tgEnviar(E, tgResultado(s0, b), s0.ids);
        s0.res = { status: b.status, R: b.R, at: Date.now() };
        await st.put('tg:' + b.key, s0);
        return json({ ok: ids.length > 0, enviados: ids.length });
      }
      return json({ error: 'no_encontrado' }, 404);
    }

    // registro auditable de predicciones (no necesita el MT5): cadena de huellas SHA-256 guardada en el relevo
    if (r === '/web/nb/log' && req.method === 'POST') {
      const txt = await req.text();
      if (txt.length > 8000) return json({ error: 'registro_grande' }, 413);
      let rec; try { rec = JSON.parse(txt); } catch (e) { return json({ error: 'json' }, 400); }
      if (!rec || typeof rec !== 'object' || Array.isArray(rec) || typeof rec.id !== 'string' || rec.id.length > 80
          || typeof rec.sym !== 'string' || rec.sym.length > 20) return json({ error: 'registro no válido' }, 400);
      delete rec.hash; delete rec.prev; delete rec.recibido;
      const st = this.state.storage;
      if (await st.get('nbid:' + rec.id)) return json({ duplicado: true });
      const meta = (await st.get('nbmeta')) || { n: 0, last: '0'.repeat(64) };
      rec.recibido = Date.now(); rec.prev = meta.last;
      const hash = await sha256(estable(rec));
      const n = meta.n + 1;
      await st.put({ ['nb:' + String(n).padStart(10, '0')]: { ...rec, hash }, ['nbid:' + rec.id]: n, nbmeta: { n, last: hash } });
      return json({ ok: true, hash, recibido: rec.recibido });
    }
    if (r === '/web/nb/log') {
      const sym = url.searchParams.get('sym'), tf = url.searchParams.get('tf');
      const m = await this.state.storage.list({ prefix: 'nb:', reverse: true, limit: 5000 });
      const out = [];
      for (const v of m.values()) { if ((!sym || v.sym === sym) && (!tf || v.tf === tf)) out.push(v); if (out.length >= 500) break; }
      return json(out.reverse());
    }
    if (r === '/web/nb/verify') {
      let prev = '0'.repeat(64), n = 0, desde;
      for (;;) {
        const m = await this.state.storage.list({ prefix: 'nb:', start: desde, limit: 1000 });
        if (!m.size) break;
        for (const [k, v] of m) {
          if (k === desde) continue;
          const { hash, ...rec } = v;
          if (rec.prev !== prev || await sha256(estable(rec)) !== hash) return json({ ok: false, n, fallo_en: n + 1 });
          prev = hash; n++; desde = k;
        }
        if (m.size < 1000) break;
      }
      return json({ ok: true, n });
    }
    if (!this.eaVivo()) return json({ error: 'mt5_desconectado', ...this.estado() }, 503, cab);

    if (r === '/web/quote') {
      const syms = (url.searchParams.get('syms') || '').split(',').filter(Boolean);
      const out = {};
      for (const s of syms) if (this.quotes[s]) out[s] = this.quotes[s];
      return json(out, 200, cab);
    }
    if (r === '/web/calendar') {
      if (!this.cal) return json({ error: 'calendario_pendiente' }, 503, cab);
      return json(this.cal.data, 200, cab);
    }
    if (r === '/web/klines') {
      const sym = String(url.searchParams.get('sym') || '').toUpperCase().replace(/[^A-Z0-9_]/g, '');
      const tf = String(url.searchParams.get('tf') || '');
      const limit = Math.max(10, Math.min(20000, parseInt(url.searchParams.get('limit') || '1000', 10) || 1000));
      if (!sym || !TFS[tf]) return json({ error: 'parametros' }, 400, cab);
      try { return json(await this.velas(sym, tf, limit), 200, cab); }
      catch (e) { const m = String(e && e.message || e); return json({ error: m }, m === 'mt5_no_responde' ? 504 : m === 'mt5_desconectado' ? 503 : 404, cab); }
    }
    return json({ error: 'no_encontrado' }, 404);
  }

  // velas de un símbolo y temporalidad, pedidas al robot de MT5 (con caché). 2H/4H/D/S se arman desde 1H.
  async velas(sym, tf, limit) {
    if (!this.eaVivo()) throw new Error('mt5_desconectado');
    const [btf, f] = BASE_TF[tf] || [tf, 1];
    const nBase = Math.min(20000, limit * f + 2 * f);
    const key = sym + '|' + btf, c = this.cache.get(key);
    const final = rows => { const x = f > 1 ? agregar(rows, tf) : tf === '1M' ? mensual(rows) : rows; return x.slice(-limit); };
    // frescura: el par abierto se refresca cada pocos segundos; los históricos largos se reutilizan más tiempo
    const ttl = limit > 2000 ? 10 * 60e3 : Math.min(3e3, TFS[tf] / 4);
    if (c && Date.now() - c.t < ttl && (c.rows.length >= nBase || c.pedido >= nBase)) return final(c.rows);
    let p = [...this.pedidos.values()].find(x => x.sym === sym && x.tf === btf && x.limit >= nBase);
    if (!p) {
      const id = String(++this.n) + '-' + Date.now().toString(36);
      p = { sym, tf: btf, limit: nBase, creado: Date.now(), enviado: 0, waiters: [] };
      this.pedidos.set(id, p);
    }
    try {
      const v = await new Promise((ok, mal) => { p.waiters.push({ ok, mal }); setTimeout(() => mal('tiempo'), ESPERA_VELAS_MS); });
      return final(v);
    } catch (e) {
      if (c) return final(c.rows);                                   // mejor la copia anterior que nada
      throw new Error(e === 'tiempo' ? 'mt5_no_responde' : String(e));
    }
  }
}
