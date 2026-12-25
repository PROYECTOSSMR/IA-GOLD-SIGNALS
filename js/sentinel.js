// IA GOLD SENTINEL · acceso: inicio de sesión, prueba gratis, suscripción, conexión con MT5 y panel de clientes
if (window.top !== window.self) { try { window.top.location = window.self.location; } catch (e) { document.documentElement.innerHTML = ''; } }
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore, doc, collection, getDoc, getDocs, setDoc, updateDoc, serverTimestamp, Timestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

// ====== CONFIGURACIÓN ======
const FB = {
  apiKey: 'AIzaSyCXmGNXBVFolxqdeRvTVFg-_6iw-NnDCHc', authDomain: 'journal-trading-61c9d.firebaseapp.com',
  projectId: 'journal-trading-61c9d', storageBucket: 'journal-trading-61c9d.firebasestorage.app',
  messagingSenderId: '106942864827', appId: '1:106942864827:web:abdd6d2ff5193b1a9af89e',
};
const ADMINS = ['RzmhYB8ndpbslZ982ufSluTlxNG3'];        // UID de los administradores (agregar aquí el del socio)
const WHATSAPP = '573003840905';
const PRECIO_MES = '49 USD al mes', PRECIO_ANO = '390 USD al año';
const DIAS_PRUEBA = 7;
const COL = 'centinela_usuarios';
const ROBOT = 'robot/Centinela_Conector.ex5';           // el robot compilado, en el mismo repositorio

const CGI = window.CGI;
const app = initializeApp(FB), auth = getAuth(app), db = getFirestore(app);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let uid = null, esAdmin = false, nombre = '', perfil = null, modo = 'in', registrando = false, llave = '', abierta = false;

// ====== estilos y pantallas (se agregan a la página) ======
document.head.insertAdjacentHTML('beforeend', `<style>
#sgGate{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:20px;overflow:auto;
  background:#070304 radial-gradient(900px 520px at 80% -10%,rgba(255,207,74,.10),transparent 60%),radial-gradient(700px 500px at 0% 110%,rgba(176,24,44,.16),transparent 60%);
  color:#f0e2e3;font:15px/1.5 Inter,'Segoe UI',system-ui,sans-serif}
#sgGate .box{width:min(440px,100%);background:#120709;border:1px solid #4a1a22;border-radius:20px;padding:30px 30px 26px;box-shadow:0 30px 80px rgba(0,0,0,.6)}
.sg-logo{font:800 26px Inter,sans-serif;letter-spacing:.14em;text-align:center;margin:0 0 2px}.sg-logo b{color:#ffcf4a;text-shadow:0 0 14px rgba(255,207,74,.35)}
.sg-sub{text-align:center;color:#b08a8f;font-size:13px;margin-bottom:20px}
.sg-tabs{display:flex;gap:6px;background:#0b0405;border:1px solid #2a1216;border-radius:12px;padding:4px;margin-bottom:14px}
.sg-tabs button{flex:1;border:0;border-radius:9px;padding:9px;background:none;color:#b08a8f;font:600 14px Inter,sans-serif;cursor:pointer}
.sg-tabs button.on{background:#ffcf4a;color:#1a1205}
#sgGate label{display:block;font-size:12.5px;color:#b08a8f;margin:10px 0 4px}
#sgGate input{width:100%;padding:11px 12px;border-radius:10px;border:1px solid #4a1a22;background:#070304;color:#f0e2e3;font:inherit;box-sizing:border-box}
.sg-btn{display:inline-block;width:100%;margin-top:16px;padding:12px;border:0;border-radius:11px;background:#ffcf4a;color:#1a1205;font:800 15px Inter,sans-serif;cursor:pointer;text-align:center;text-decoration:none;box-sizing:border-box}
.sg-btn.sec{background:#2a1216;color:#f0e2e3;border:1px solid #4a1a22;font-weight:600}
.sg-err{color:#ff5a6a;font-size:13.5px;min-height:18px;margin-top:10px}
.sg-mut{color:#b08a8f;font-size:12.5px}
.sg-price{display:flex;gap:10px;margin:14px 0}.sg-price div{flex:1;border:1px solid #4a1a22;border-radius:12px;padding:10px;text-align:center}
.sg-price b{display:block;font-size:20px;color:#ffcf4a}
.hide{display:none !important}
#sgBar{position:fixed;left:50%;transform:translateX(-50%);top:8px;z-index:9000;background:#3a0d14;border:1px solid #ff5a6a;color:#ffe3e6;
  border-radius:12px;padding:8px 14px;font:600 13.5px Inter,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5);display:flex;gap:12px;align-items:center}
#sgBar button{border:0;border-radius:8px;padding:6px 12px;background:#ffcf4a;color:#1a1205;font:700 13px Inter,sans-serif;cursor:pointer}
#sgAcc{flex:0 0 auto;border:1px solid #ffcf4a;background:rgba(255,207,74,.08);color:#ffcf4a;border-radius:10px;padding:8px 14px;font:800 13px Inter,sans-serif;letter-spacing:.06em;cursor:pointer;margin:0 10px;white-space:nowrap}
#sgAcc:hover{background:rgba(255,207,74,.18)}
#sgInst{flex:0 0 auto;border:0;background:#ffcf4a;color:#1a1205;border-radius:10px;padding:8px 12px;font:800 12.5px Inter,sans-serif;letter-spacing:.04em;cursor:pointer;margin-right:10px;white-space:nowrap}
#sgAcc i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#ff5a6a;margin-right:7px}
#sgAcc.ok i{background:#4ade80;box-shadow:0 0 8px #4ade80}
#sgModal{position:fixed;inset:0;z-index:9500;background:rgba(0,0,0,.6);display:grid;place-items:center;padding:18px}
#sgModal .mb{width:min(720px,100%);max-height:90vh;overflow:auto;background:#120709;border:1px solid #4a1a22;border-radius:18px;color:#f0e2e3;font:14.5px/1.55 Inter,sans-serif}
#sgModal .mh{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid #2a1216}
#sgModal .mh h3{margin:0;font-size:17px}#sgModal .x{background:none;border:0;color:#b08a8f;font-size:20px;cursor:pointer}
#sgModal .mt{display:flex;gap:6px;padding:12px 20px 0}#sgModal .mt button{border:1px solid #4a1a22;background:#0b0405;color:#b08a8f;border-radius:9px;padding:7px 12px;font:600 13px Inter,sans-serif;cursor:pointer}
#sgModal .mt button.on{background:#ffcf4a;color:#1a1205;border-color:#ffcf4a}
#sgModal .mc{padding:16px 20px 22px}
#sgModal ol{padding-left:20px}#sgModal li{margin:7px 0}
#sgModal code,.sg-key{font:12.5px 'JetBrains Mono',Consolas,monospace}
.sg-key{display:block;word-break:break-all;background:#070304;border:1px solid #4a1a22;border-radius:10px;padding:10px 12px;color:#b9f6ca;margin:6px 0}
.sg-sbtn{border:0;border-radius:9px;padding:8px 14px;background:#ffcf4a;color:#1a1205;font:700 13.5px Inter,sans-serif;cursor:pointer;text-decoration:none;display:inline-block}
.sg-sbtn.sec{background:#2a1216;color:#f0e2e3;border:1px solid #4a1a22}
.sg-tbl{width:100%;border-collapse:collapse;font-size:13.5px}.sg-tbl th,.sg-tbl td{padding:7px 6px;border-bottom:1px solid #2a1216;text-align:left}
.sg-tbl th{color:#b08a8f;font-weight:600}.sg-up{color:#4ade80}.sg-dn{color:#ff5a6a}
.sg-mini{border:0;border-radius:7px;padding:5px 9px;font:700 12px Inter,sans-serif;cursor:pointer;background:#ffcf4a;color:#1a1205;margin:2px}
.sg-mini.b{background:#2a1216;color:#f0e2e3;border:1px solid #4a1a22}.sg-mini.r{background:#5a1420;color:#ffe3e6}
.sg-st{display:inline-block;padding:3px 10px;border-radius:99px;font-weight:700;font-size:12.5px}
.sg-st.ok{background:rgba(74,222,128,.12);color:#4ade80}.sg-st.mal{background:rgba(255,90,106,.12);color:#ff5a6a}
#sgToast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:100001;background:#1a0b0e;border:1px solid #4a1a22;color:#f0e2e3;padding:10px 16px;border-radius:10px;font:600 14px Inter,sans-serif}
/* funciones de la versión de escritorio que no existen en la web */
.pf-maint,#dgRun{display:none !important}
</style>`);

document.body.insertAdjacentHTML('afterbegin', `
<div id="sgGate">
  <div class="box" id="sgCargando"><div class="sg-logo">IA GOLD <b>SENTINEL</b></div><div class="sg-sub">Cargando…</div></div>
  <div class="box hide" id="sgLogin">
    <div class="sg-logo">IA GOLD <b>SENTINEL</b></div><div class="sg-sub">Terminal de trading con IA · Gold Trading Academy</div>
    <div class="sg-tabs"><button id="sgTIn" class="on">Entrar</button><button id="sgTNew">Crear cuenta</button></div>
    <label>Usuario</label><input id="sgUser" autocomplete="username">
    <label>Contraseña</label><input id="sgPass" type="password" autocomplete="current-password">
    <div id="sgNewBox" class="hide"><label>Repite la contraseña</label><input id="sgPass2" type="password" autocomplete="new-password">
      <div class="sg-mut" style="margin-top:8px">Al crear tu cuenta tienes <b>${DIAS_PRUEBA} días gratis</b>. Si ya tienes usuario del Journal o de IA Gold Signals, usa «Entrar».</div></div>
    <button class="sg-btn" id="sgBtn">Entrar</button>
    <div class="sg-err" id="sgErr"></div>
    <div class="sg-mut" style="text-align:center;margin-top:6px">Necesitas MetaTrader 5 abierto con el robot conector. Herramienta educativa: no es asesoría financiera.</div>
  </div>
  <div class="box hide" id="sgEspera">
    <div class="sg-logo">IA GOLD <b>SENTINEL</b></div>
    <h3 id="sgET" style="text-align:center;margin:14px 0 6px"></h3>
    <p id="sgEM" class="sg-mut" style="text-align:center;font-size:14px"></p>
    <div class="sg-price"><div><b>49 USD</b>al mes</div><div><b>390 USD</b>al año</div></div>
    <a class="sg-btn" id="sgEW" target="_blank" rel="noopener">Activar por WhatsApp</a>
    <button class="sg-btn sec" id="sgER">Ya pagué · comprobar de nuevo</button>
    <button class="sg-btn sec" id="sgES">Salir</button>
  </div>
</div>`);

const $ = id => document.getElementById(id);
const toast = t => { let e = $('sgToast'); if (!e) { document.body.insertAdjacentHTML('beforeend', '<div id="sgToast"></div>'); e = $('sgToast'); } e.textContent = t; e.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (e.hidden = true), 2800); };
const pantalla = p => ['sgCargando', 'sgLogin', 'sgEspera'].forEach(x => $(x).classList.toggle('hide', x !== p));

// ====== cuentas (mismo usuario que el Journal, IA Gold Signals y Signal Order Flow) ======
function emailDe(u) { const s = u.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9._-]/g, '-').replace(/\.{2,}/g, '.').replace(/^[.-]+|[.]+$/g, ''); return s.length >= 3 ? s + '@journal.app' : null; }
function msgErr(e) {
  const c = (e && e.code) || '';
  return ({ 'auth/email-already-in-use': 'Ese usuario ya existe. Si es tuyo (del Journal o IA Gold Signals), usa «Entrar».',
    'auth/invalid-credential': 'Usuario o contraseña incorrectos', 'auth/wrong-password': 'Usuario o contraseña incorrectos',
    'auth/user-not-found': 'Usuario o contraseña incorrectos', 'auth/invalid-login-credentials': 'Usuario o contraseña incorrectos',
    'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos.', 'auth/network-request-failed': 'Sin conexión a internet',
    'permission-denied': 'Sin permiso: revisa que las reglas de IA GOLD SENTINEL estén publicadas en Firebase' }[c]) || ('Error: ' + (c || (e && e.message) || 'desconocido'));
}
function setModo(m) { modo = m; $('sgTIn').className = m === 'in' ? 'on' : ''; $('sgTNew').className = m === 'new' ? 'on' : ''; $('sgNewBox').classList.toggle('hide', m !== 'new'); $('sgBtn').textContent = m === 'in' ? 'Entrar' : 'Crear mi cuenta'; $('sgErr').textContent = ''; }
$('sgTIn').onclick = () => setModo('in'); $('sgTNew').onclick = () => setModo('new');
['sgUser', 'sgPass', 'sgPass2'].forEach(id => ($(id).onkeydown = e => { if (e.key === 'Enter') login(); }));
$('sgBtn').onclick = login;
const perfilPrueba = n => ({ nombre: n, estado: 'activo', prueba: true, vence: Timestamp.fromDate(new Date(Date.now() + DIAS_PRUEBA * 864e5)), creado: serverTimestamp() });

function login() {
  const n = $('sgUser').value.trim(), p = $('sgPass').value, E = $('sgErr'); E.textContent = '';
  if (!n) return (E.textContent = 'Escribe tu usuario');
  if (!p) return (E.textContent = 'Escribe tu contraseña');
  const em = emailDe(n); if (!em) return (E.textContent = 'Usuario no válido (mínimo 3 letras o números)');
  if (modo === 'in') { signInWithEmailAndPassword(auth, em, p).catch(e => (E.textContent = msgErr(e))); return; }
  if (!/^[A-Za-zÁÉÍÓÚáéíóúÑñÜü0-9._ -]{3,20}$/.test(n)) return (E.textContent = 'Usuario: 3 a 20 caracteres (letras, números, espacio, punto o guion)');
  if (p.length < 8 || !/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return (E.textContent = 'La contraseña debe tener al menos 8 caracteres, con letras y números');
  if (p !== $('sgPass2').value) return (E.textContent = 'Las contraseñas no coinciden');
  registrando = true;
  createUserWithEmailAndPassword(auth, em, p)
    .then(c => setDoc(doc(db, COL, c.user.uid), perfilPrueba(n)).then(() => { registrando = false; iniciar(c.user); }))
    .catch(e => { registrando = false; E.textContent = msgErr(e); });
}

onAuthStateChanged(auth, u => { if (registrando) return; if (!u) { uid = null; pantalla('sgLogin'); return; } iniciar(u); });

async function sesionRelevo(u, forzar) {
  const r = await fetch(CGI.SRV + '/web/sesion', { method: 'POST', headers: { Authorization: 'Bearer ' + await u.getIdToken(!!forzar) } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'relevo ' + r.status), { relevo: d, status: r.status });
  CGI.ses = d.sesion; llave = d.llave_ea;
  return d;
}
CGI.renovar = async () => { if (auth.currentUser) await sesionRelevo(auth.currentUser, true); };

async function iniciar(u) {
  uid = u.uid; esAdmin = ADMINS.includes(uid);
  pantalla('sgCargando');
  try {
    if (esAdmin) { nombre = 'Administrador'; perfil = null; }
    else {
      const ref = doc(db, COL, uid); let d = await getDoc(ref);
      if (!d.exists()) { nombre = (u.email || 'usuario').split('@')[0]; await setDoc(ref, perfilPrueba(nombre)); d = await getDoc(ref); }
      perfil = d.data(); nombre = perfil.nombre || '';
      const vence = perfil.vence && perfil.vence.toDate ? perfil.vence.toDate() : null;
      if (!(perfil.estado === 'activo' && vence && vence > new Date())) return espera(perfil.estado === 'bloqueado' ? 'bloqueado' : 'vencida', vence);
    }
    await sesionRelevo(u, false);
    entrar();
  } catch (e) {
    if (e.relevo && e.status === 403) return espera(e.relevo.motivo === 'bloqueado' ? 'bloqueado' : 'vencida', e.relevo.vence ? new Date(e.relevo.vence) : null);
    pantalla('sgLogin');
    $('sgErr').textContent = e.relevo ? 'No se pudo conectar con el servidor de IA GOLD SENTINEL (' + (e.relevo.error || e.status) + ').' : msgErr(e);
  }
}

function espera(est, vence) {
  pantalla('sgEspera');
  $('sgET').textContent = est === 'bloqueado' ? 'Acceso bloqueado' : (perfil && perfil.prueba ? 'Tu prueba gratis terminó' : 'Suscripción vencida');
  $('sgEM').textContent = est === 'bloqueado' ? 'Tu acceso fue desactivado. Comunícate por WhatsApp.'
    : `Hola ${nombre}. ${perfil && perfil.prueba ? `Tus ${DIAS_PRUEBA} días gratis terminaron` : `Tu suscripción venció el ${vence ? vence.toLocaleDateString('es-CO') : '—'}`}. Actívala para seguir usando IA GOLD SENTINEL.`;
  $('sgEW').href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Hola, quiero activar IA GOLD SENTINEL. Mi usuario es: ${nombre}`)}`;
}
$('sgER').onclick = () => { if (auth.currentUser) iniciar(auth.currentUser); };
$('sgES').onclick = () => signOut(auth).then(() => location.reload());

// ====== dentro de la plataforma ======
function entrar() {
  if (abierta) { $('sgGate').classList.add('hide'); return; }
  abierta = true;
  $('sgGate').classList.add('hide');
  CGI._abrir();                                   // la plataforma arranca ahora
  clearInterval(entrar.r); entrar.r = setInterval(() => CGI.renovar().catch(() => {}), 90 * 60e3);
  botonCuenta();
  vigilarMT5();
}

function botonCuenta() {
  const bar = document.querySelector('.topbar');
  if (!bar || $('sgAcc')) return;
  const marca = bar.querySelector('.brand');
  const html = '<button id="sgAcc" title="Mi cuenta · conexión con MT5"><i></i>MI CUENTA</button>';
  if (marca) marca.insertAdjacentHTML('afterend', html); else bar.insertAdjacentHTML('afterbegin', html);
  $('sgAcc').onclick = () => modal('mt5');
  botonInstalar();
}

// ====== instalar como app (PWA) ======
let promptInstalar = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptInstalar = e; botonInstalar(); });
addEventListener('appinstalled', () => { promptInstalar = null; const b = $('sgInst'); if (b) b.remove(); toast('✓ IA GOLD SENTINEL instalada'); });
function botonInstalar() {
  if (!promptInstalar || $('sgInst') || !$('sgAcc')) return;
  $('sgAcc').insertAdjacentHTML('afterend', '<button id="sgInst" title="Instalar IA GOLD SENTINEL como app en este equipo">📲 INSTALAR APP</button>');
  $('sgInst').onclick = async () => { const p = promptInstalar; promptInstalar = null; $('sgInst').remove(); p.prompt(); try { await p.userChoice; } catch (e) { /* nada */ } };
}

let estadoMT5 = null, avisado = false;
async function vigilarMT5() {
  const mirar = async () => {
    try {
      const r = await fetch(CGI.SRV + '/web/estado', { headers: { Authorization: 'Bearer ' + CGI.ses } });
      if (r.status === 401) { await CGI.renovar(); return; }
      estadoMT5 = await r.json();
    } catch (e) { return; }
    const ok = !!estadoMT5.conectado, b = $('sgAcc');
    if (b) { b.classList.toggle('ok', ok); b.title = 'Mi cuenta · ' + (ok ? 'MT5 conectado' : 'MT5 desconectado'); }
    let bar = $('sgBar');
    if (!ok) {
      if (!bar) {
        document.body.insertAdjacentHTML('beforeend', '<div id="sgBar">⚠ Tu MT5 no está conectado: sin él no hay precios ni velas. <button id="sgBarB">Cómo conectarlo</button></div>');
        $('sgBarB').onclick = () => modal('mt5');
      }
      if (!avisado && !estadoMT5.visto) { avisado = true; modal('mt5'); }   // primera vez: se explica cómo conectarlo
    } else if (bar) bar.remove();
    if ($('sgModal') && $('sgModal').dataset.tab === 'mt5') pintarModal('mt5');
  };
  await mirar();
  setInterval(mirar, 10000);
}

// ====== ventana «Mi cuenta» ======
function modal(tab) {
  if (!$('sgModal')) {
    document.body.insertAdjacentHTML('beforeend', `<div id="sgModal"><div class="mb">
      <div class="mh"><h3>IA GOLD <span style="color:#ffcf4a">SENTINEL</span> · Mi cuenta</h3><button class="x" id="sgMX">✕</button></div>
      <div class="mt"><button data-t="mt5">Conectar MT5</button><button data-t="sus">Mi suscripción</button>${esAdmin ? '<button data-t="adm">Clientes</button>' : ''}<button data-t="salir">Salir</button></div>
      <div class="mc" id="sgMC"></div></div></div>`);
    $('sgMX').onclick = () => $('sgModal').remove();
    $('sgModal').onclick = e => { if (e.target.id === 'sgModal') $('sgModal').remove(); };
    $('sgModal').querySelector('.mt').onclick = e => { const t = e.target.getAttribute('data-t'); if (t) pintarModal(t); };
  }
  pintarModal(tab);
}

function pintarModal(t) {
  const m = $('sgModal'); if (!m) return;
  if (t === 'salir') { signOut(auth).then(() => location.reload()); return; }
  m.dataset.tab = t;
  m.querySelectorAll('.mt button').forEach(b => b.classList.toggle('on', b.getAttribute('data-t') === t));
  const C = $('sgMC');
  if (t === 'mt5') {
    const e = estadoMT5 || {}, ok = !!e.conectado;
    const faltan = (e.faltan || []).length ? `<div class="sg-mut">Tu broker no tiene: ${esc(e.faltan.join(', '))}. La plataforma funciona sin ellos.</div>` : '';
    C.innerHTML = `<p>Estado: <span class="sg-st ${ok ? 'ok' : 'mal'}">${ok ? 'MT5 conectado' : 'MT5 desconectado'}</span>
      ${e.broker ? ` · ${esc(e.broker)} · cuenta ${esc(e.cuenta)} · robot v${esc(e.version)}` : ''}</p>${faltan}
      <p style="margin-top:14px"><b>IA GOLD SENTINEL usa los precios de tu propio MT5.</b> Deja MetaTrader 5 abierto con el robot conector mientras uses la plataforma (en el PC o en el celular).</p>
      <ol>
        <li>Descarga el robot: <a class="sg-sbtn" href="${ROBOT}" download>⬇ Centinela_Conector.ex5</a></li>
        <li>En MT5: <b>Archivo → Abrir carpeta de datos → MQL5 → Experts</b>, pega el archivo y en el Navegador pulsa <b>Actualizar</b>.</li>
        <li><b>Herramientas → Opciones → Asesores Expertos</b>: marca <b>Permitir WebRequest</b> y agrega<br><code>${esc(CGI.SRV)}</code></li>
        <li>Arrastra <b>Centinela_Conector</b> a un gráfico (cualquiera) y pega tu llave en «Llave del conector»:
          <span class="sg-key" id="sgKey">${esc(llave)}</span><button class="sg-sbtn sec" id="sgKeyC">📋 Copiar mi llave</button></li>
        <li>Pestaña <b>Común</b>: marca <b>Permitir trading algorítmico</b> y acepta. En segundos verás «MT5 conectado».</li>
      </ol>
      <p class="sg-mut">El robot <b>no abre operaciones</b>: solo envía precios, velas y el calendario económico de tu broker. Tu llave es personal: no la compartas.</p>`;
    $('sgKeyC').onclick = async () => { try { await navigator.clipboard.writeText(llave); toast('✓ Llave copiada'); } catch (er) { toast('Selecciona la llave y cópiala con Ctrl + C'); } };
  } else if (t === 'sus') {
    if (esAdmin) { C.innerHTML = '<p>Eres administrador: acceso completo.</p>'; return; }
    const v = perfil && perfil.vence && perfil.vence.toDate ? perfil.vence.toDate() : null;
    const d = v ? Math.max(0, Math.ceil((v - new Date()) / 864e5)) : 0;
    C.innerHTML = `<p>Usuario: <b>${esc(nombre)}</b></p>
      <p>Estado: <span class="sg-st ok">${perfil && perfil.prueba ? 'Prueba gratis' : 'Activa'}</span> · vence el <b>${v ? v.toLocaleDateString('es-CO') : '—'}</b> (${d === 1 ? 'queda 1 día' : 'quedan ' + d + ' días'})</p>
      <div class="sg-price"><div><b>49 USD</b>al mes</div><div><b>390 USD</b>al año</div></div>
      <a class="sg-sbtn" target="_blank" rel="noopener" href="https://wa.me/${WHATSAPP}?text=${encodeURIComponent('Hola, quiero renovar IA GOLD SENTINEL. Mi usuario es: ' + nombre)}">Renovar por WhatsApp</a>`;
  } else if (t === 'adm') admin(C);
}

// ====== administrador: activar, extender o bloquear clientes ======
async function admin(C) {
  C.innerHTML = '<p class="sg-mut">Cargando clientes…</p>';
  try {
    const q = await getDocs(collection(db, COL)); const L = [];
    q.forEach(d => L.push({ id: d.id, ...d.data() }));
    L.sort((a, b) => ((b.creado && b.creado.toMillis ? b.creado.toMillis() : 0) - (a.creado && a.creado.toMillis ? a.creado.toMillis() : 0)));
    const act = L.filter(x => x.estado === 'activo' && x.vence && x.vence.toDate() > new Date()).length;
    C.innerHTML = `<p><b>${L.length}</b> clientes · <b>${act}</b> con acceso</p><table class="sg-tbl"><tr><th>Usuario</th><th>Estado</th><th>Vence</th><th></th></tr>` + L.map(x => {
      const v = x.vence && x.vence.toDate ? x.vence.toDate() : null, ok = x.estado === 'activo' && v && v > new Date();
      return `<tr><td>${esc(x.nombre)}</td><td class="${ok ? 'sg-up' : 'sg-dn'}">${x.estado === 'bloqueado' ? 'Bloqueado' : ok ? (x.prueba ? 'Prueba' : 'Activo') : 'Vencido'}</td>
        <td>${v ? v.toLocaleDateString('es-CO') : '—'}</td>
        <td><button class="sg-mini" data-u="${x.id}" data-d="30">+30 días</button><button class="sg-mini b" data-u="${x.id}" data-d="365">+1 año</button><button class="sg-mini r" data-u="${x.id}" data-b="1">Bloquear</button></td></tr>`;
    }).join('') + '</table>';
    C.onclick = async e => {
      const b = e.target.closest('button[data-u]'); if (!b) return;
      const id = b.getAttribute('data-u'), x = L.find(y => y.id === id);
      try {
        if (b.getAttribute('data-b')) { await updateDoc(doc(db, COL, id), { estado: 'bloqueado' }); toast(`${x.nombre}: bloqueado`); }
        else {
          const dias = +b.getAttribute('data-d'), base = x.vence && x.vence.toDate && x.vence.toDate() > new Date() && !x.prueba ? x.vence.toDate() : new Date();
          await updateDoc(doc(db, COL, id), { estado: 'activo', prueba: false, vence: Timestamp.fromDate(new Date(base.getTime() + dias * 864e5)), actualizado: serverTimestamp() });
          toast(`${x.nombre}: +${dias} días`);
        }
        admin(C);
      } catch (er) { toast(msgErr(er)); }
    };
  } catch (e) { C.textContent = msgErr(e); }
}
