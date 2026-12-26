// YAH SYSTEM · Orquestador de la aplicación
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } },
};
const pct = (v, d = 2) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(d)}%`;
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

let startSym = store.get('yah_sym3', 'XAUUSD');
if (!INST[startSym]) startSym = 'XAUUSD';
const S = {
  sym: startSym, tf: store.get('yah_tf', '1h'),
  candles: [], res: null, bt: null, mode: 'loading', ws: null, wsTimer: null, liveTimer: null,
  price: 0, tick: {}, scan: {}, scanCs: {}, loadId: 0, needTrain: false, lastSig: null,
  ov: { ema: true, bb: false, sr: false, sig: false, lv: true, cone: true, paths: true, trend: false, fib: false, struct: true, rec: true, ses: true, nb: true, flow: true, mc: true, hmm: true, kal: false, conf: true, liq: true, adr: true, piv: false, pd: false, cdl: true, div: true, tpo: true, kz: true, ...store.get('yah_ov', {}) },
  sub: store.get('yah_sub', 'rsi'), view: store.get('yah_view', 'tv'), scanFilter: 'fx', draw: [], chatDraw: [],
  quality: null, calendar: null, rules: null, closedOnly: false, align: null, tvq: {}, liveTimer2: null,
};
let chart;

// ================= LOG =================
function log(msg, cls = '') {
  const el = $('#logBody'), t = new Date().toLocaleTimeString('es-ES');
  const d = document.createElement('div');
  d.innerHTML = `<span class="t">[${t}]</span> <span class="${cls}">${msg}</span>`;
  el.prepend(d);
  while (el.children.length > 250) el.lastChild.remove();
}
function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.innerHTML = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// ================= BOOT =================
async function boot() {
  const lines = ['Descargando velas reales de tu MT5…', 'Calculando indicadores y volatilidad…', 'Cargando el comité validado (walk-forward 4/4)…', 'Cargando resultados fuera de muestra y probabilidades bayesianas…', 'Comprobando reglas de mercado y noticias…'];
  const box = $('#bootLines');
  for (let i = 0; i < lines.length; i++) {
    box.insertAdjacentHTML('beforeend', `<div>${lines[i]}</div>`);
    $('#bootBar').style.width = `${((i + 1) / (lines.length + 1)) * 100}%`;
    await new Promise(r => setTimeout(r, 200));
  }
}

// ================= UI SETUP =================
function setupUI() {
  const groups = [...new Set(SYMBOLS.map(s => INST[s].group))];
  $('#symbol').innerHTML = groups.map(g => `<optgroup label="${g}">${SYMBOLS.filter(s => INST[s].group === g).map(s => `<option value="${s}">${disp(s)} · ${INST[s].name}</option>`).join('')}</optgroup>`).join('');
  $('#symbol').value = S.sym;
  $('#symbol').onchange = e => switchSymbol(e.target.value);
  if (!TFS[S.tf]) S.tf = '1h';
  $('#tf').innerHTML = Object.keys(TFS).map(t => `<button data-tf="${t}" class="${t === S.tf ? 'on' : ''}" title="${t}">${TF_LABEL[t]}</button>`).join('');
  $('#tf').onclick = e => {
    const t = e.target.dataset.tf; if (!t || t === S.tf) return;
    S.tf = t; store.set('yah_tf', t);
    $$('#tf button').forEach(b => b.classList.toggle('on', b.dataset.tf === t));
    load(); scan(); if (S.view === 'tv') loadTVWidget();
  };
  const syncOv = () => { $$('#ovToggles button').forEach(b => b.classList.toggle('on', !!S.ov[b.dataset.ov])); $('#layersN').textContent = Object.keys(S.ov).filter(k => S.ov[k]).length; store.set('yah_ov', S.ov); };
  // modo riguroso: una sola vez, se apagan las capas que no superan al azar (siguen disponibles a mano)
  if (!store.get('yah_riguroso', false)) { ['struct', 'trend', 'fib', 'conf', 'liq', 'pd', 'cdl', 'div', 'sig'].forEach(k => (S.ov[k] = false)); store.set('yah_riguroso', true); }
  syncOv();
  $('#ovToggles').onclick = e => {
    const k = e.target.closest('[data-ov]')?.dataset.ov; if (!k) return;
    S.ov[k] = !S.ov[k]; syncOv(); renderChart();
  };
  $('#layersBtn').onclick = e => { e.stopPropagation(); $('#layersPop').hidden = !$('#layersPop').hidden; };
  $('#layersPop').onclick = e => {
    e.stopPropagation();
    const pr = e.target.dataset.preset; if (!pr) return;
    const P = { claro: ['lv', 'cone'], future: ['cone', 'paths', 'lv', 'ses', 'ema'], clean: ['lv', 'ses', 'nb', 'flow', 'cone'], quant: ['lv', 'nb', 'flow', 'cone', 'hmm', 'kal', 'tpo'], smc: ['lv', 'struct', 'liq', 'pd', 'conf', 'kz', 'ses'], pro: ['lv', 'nb', 'flow', 'struct', 'rec', 'conf', 'liq', 'adr', 'cdl', 'div', 'tpo', 'kz', 'ema', 'ses'], all: Object.keys(S.ov) }[pr];
    Object.keys(S.ov).forEach(k => (S.ov[k] = P.includes(k))); syncOv(); renderChart();
  };
  document.addEventListener('click', () => ($('#layersPop').hidden = true));
  $('#subToggles').onclick = e => {
    const k = e.target.dataset.sub; if (!k) return;
    S.sub = k; store.set('yah_sub', k); $$('#subToggles button').forEach(b => b.classList.toggle('on', b.dataset.sub === k));
    $('#chartWrap').classList.toggle('nosub', k === 'none'); renderChart();
  };
  $$('#subToggles button').forEach(b => b.classList.toggle('on', b.dataset.sub === S.sub));
  $('#chartWrap').classList.toggle('nosub', S.sub === 'none');
  $('#chartCtl').onclick = e => {
    const k = e.target.closest('[data-cc]')?.dataset.cc; if (!k) return;
    if (k === 'in') chart.zoom(0.75); else if (k === 'out') chart.zoom(1.35); else if (k === 'fit') chart.fit();
    else if (k === 'auto') { chart.autoScale(); toast('Auto-escala de precio activada'); }
    else if (k === 'log') e.target.classList.toggle('on', chart.toggleLog());
    else if (k === 'shot') { chart.screenshot(); toast('Imagen del gráfico guardada'); }
    else if (k === 'full') toggleFull();
  };
  $('#ccLive').onclick = () => chart.goLive();
  // divisor arrastrable: alto del panel inferior
  const setBH = h => { h = Math.max(120, Math.min(window.innerHeight - 330, h)); document.documentElement.style.setProperty('--bh', h + 'px'); return h; };
  setBH(store.get('yah_bh', 250));
  $('#split').onpointerdown = e => {
    e.preventDefault(); const y0 = e.clientY, h0 = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--bh')) || 300;
    $('#split').classList.add('on');
    const mv = ev => setBH(h0 - (ev.clientY - y0));
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); $('#split').classList.remove('on'); store.set('yah_bh', parseInt(getComputedStyle(document.documentElement).getPropertyValue('--bh'))); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  $('#split').ondblclick = () => { setBH(250); store.set('yah_bh', 250); };
  $('#drawTools').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.act === 'magnet') { chart.magnet = !chart.magnet; b.classList.toggle('on', chart.magnet); toast(chart.magnet ? 'Imán activado: los clics se pegan a máximos, mínimos, aperturas y cierres' : 'Imán desactivado: precio libre'); return; }
    if (b.dataset.act === 'undo') { S.draw.pop(); saveDraw(); return; }
    if (b.dataset.act === 'clear') { if (S.draw.length && confirm('¿Borrar todos tus dibujos de ' + disp(S.sym) + '?')) { S.draw = []; saveDraw(); } return; }
    const t = b.dataset.tool, on = chart.tool !== t;
    chart.setTool(on ? t : null);
    $$('#drawTools [data-tool]').forEach(x => x.classList.toggle('on', on && x.dataset.tool === t));
    drawHint(on ? t : null);
  };
  $('#viewTabs').onclick = e => {
    const b = e.target.closest('[data-view]'); if (!b) return;
    S.view = b.dataset.view; store.set('yah_view', S.view);
    $$('#viewTabs [data-view]').forEach(x => x.classList.toggle('on', x === b));
    $$('.view').forEach(v => v.classList.toggle('on', v.id === 'view-' + S.view));
    if (S.view === 'tv') loadTVWidget();
    // Capa IA siempre en pantalla completa (se ve bien y con todo a mano)
    if (S.view === 'ai' && !$('.chart-panel').classList.contains('full')) toggleFull();
  };
  $('#fbAsk').onclick = () => Deep.run();
  $('#fbChat').onclick = () => $('#chatToggle').click();
  $('#fbExit').onclick = () => toggleFull();
  $('#scanFilter').onclick = e => {
    const f = e.target.dataset.f; if (!f) return;
    S.scanFilter = f; $$('#scanFilter button').forEach(b => b.classList.toggle('on', b.dataset.f === f)); renderScanner();
  };
  // modos: cada uno muestra solo sus pestañas y recuerda la última abierta
  const setMode = (m, open = true) => {
    $$('#modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
    $$('#tabs button').forEach(b => (b.hidden = b.dataset.mode !== m));
    store.set('yah_mode', m);
    if (open) { const last = store.get('yah_tab_' + m, null), b = $(`#tabs button[data-tab="${last}"][data-mode="${m}"]`) || $(`#tabs button[data-mode="${m}"]`); b && b.click(); }
  };
  $('#modes').onclick = e => { const m = e.target.closest('button')?.dataset.mode; if (m) setMode(m); };
  $('#tabs').onclick = e => {
    const k = e.target.dataset.tab; if (!k) return;
    store.set('yah_tab_' + e.target.dataset.mode, k);
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === k));
    $$('.tab-body').forEach(b => b.classList.toggle('on', b.id === 'tab-' + k));
    if (k === 'bt') drawEquity();
    if (k === 'journal') Journal.render();
    if (k === 'pf' && typeof PORTFOLIO !== 'undefined') drawPortfolio(PORTFOLIO.variants[S.pfVar]);
  };
  setMode(store.get('yah_mode', 'op'));
  const setFocus = v => { document.body.classList.toggle('focus', v); $('#focusBtn').classList.toggle('on', v); $('#focusBtn').textContent = v ? '⇥ Paneles' : '⇤ Enfoque'; store.set('yah_focus', v); setTimeout(() => window.dispatchEvent(new Event('resize')), 50); };
  $('#focusBtn').onclick = () => setFocus(!document.body.classList.contains('focus'));
  document.addEventListener('keydown', e => { if ((e.key === 'e' || e.key === 'E') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !e.ctrlKey && !e.metaKey && !e.altKey) setFocus(!document.body.classList.contains('focus')); });
  setFocus(store.get('yah_focus', false));
  $('#btRun').onclick = () => { runBacktest(); toast('Backtest recalculado'); };
  $('#rescan').onclick = () => scan();
  $('#copyAnalysis').onclick = () => copyText($('#analysis').innerText, 'Análisis copiado');
  ['#cBal', '#cRisk', '#cStop'].forEach(id => ($(id).oninput = renderCalc));
  $('#calcAI').onclick = () => { if (S.res) { $('#cStop').value = aiStopPips().toFixed(1); renderCalc(); } };
  $('#pineBtn').onclick = openPine;
  $('#pineClose').onclick = () => ($('#pineModal').hidden = true);
  $('#pineModal').onclick = e => { if (e.target.id === 'pineModal') $('#pineModal').hidden = true; };
  $('#pineCopy').onclick = () => copyText($('#pineCode').value, 'Código Pine copiado. Pégalo en el Editor Pine de TradingView.');
  $('#pineDl').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([$('#pineCode').value], { type: 'text/plain' }));
    a.download = `IA_GOLD_SENTINEL_${S.sym}_${S.tf}.pine`; a.click(); URL.revokeObjectURL(a.href);
  };


  setInterval(() => { $('#clock').textContent = new Date().toLocaleString('es-ES', { hour12: false }); }, 1000);
  setInterval(() => { if (S.res && S.rules) Verdict.render(); }, 5000);   // la puerta «datos frescos» se reevalúa sola
  window.YAH_FS = store.get('yah_fs', 1.2); document.documentElement.style.setProperty('--fs', window.YAH_FS);
  chart = new TVChart($('#tvMain'), $('#tvSub'), $('#legend'));
  chart.onDraw = d => { S.draw.push(d); saveDraw(); log(`Dibujo añadido: ${{ hline: 'nivel horizontal', trend: 'línea de tendencia', fib: 'Fibonacci', rect: 'zona', pos: 'posición' }[d.type]} en ${fmtP(d.pts[d.pts.length - 1].p)}`, 'v'); };
  chart.onEdit = () => saveDraw();
  chart.onDelete = k => { S.draw.splice(k, 1); saveDraw(); toast('Dibujo borrado'); };
  chart.onRange = live => ($('#ccLive').hidden = live);
  chart.onAlert = d => { if (d.alert) { toast(`🔔 Te avisaré cuando ${disp(S.sym)} cruce ${fmtP(d.pts[0].p)}`); if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } };
  chart.sizer = (e, sl) => {
    if (!isFx(S.sym) || !(Math.abs(e - sl) > 0)) return '';
    const inst = INST[S.sym], eq = Paper.equity(), risk = Paper.st.shield.riskPct, pv = inst.pip * inst.contract * quoteUSD(S.sym);
    const lots = (eq * risk / 100) / (Math.abs(pips(e - sl, S.sym)) * pv);
    return `Tamaño: <b>${lots.toFixed(2)} lotes</b> arriesgando el ${risk}% de $${Math.round(eq).toLocaleString('es-ES')} ($${(eq * risk / 100).toFixed(0)})`;
  };
  $('#proBtn').onclick = e => { e.stopPropagation(); toggleProPanel(); };
  // tamaño de la letra (toda la app, el chat y el gráfico)
  const setFs = v => {
    v = Math.round(Math.max(0.9, Math.min(1.8, v)) * 20) / 20;
    window.YAH_FS = v; document.documentElement.style.setProperty('--fs', v); store.set('yah_fs', v);
    $('#fsVal').textContent = Math.round(v * 100) + '%'; chart.setFontScale(); renderChart();
  };
  $('#fsDown').onclick = () => setFs(window.YAH_FS - 0.1);
  $('#fsUp').onclick = () => setFs(window.YAH_FS + 0.1);
  setFs(window.YAH_FS);
  NBUI.init(); ProjUI.init(); ProbNow.init();
  FlowUI.init();
  StatUI.init();
  EurUI.init();
  ProbUI.init();
  DiagUI.init();
  if (store.get('yah_pro_open', false)) setTimeout(() => toggleProPanel(true), 0);
  setInterval(loadPro1h, 10 * 60e3);
  chart.onPending = on => drawHint(chart.tool, on);
  $$('#viewTabs [data-view]').forEach(x => x.classList.toggle('on', x.dataset.view === S.view));
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'view-' + S.view));
  if (S.view === 'tv') loadTVWidget();
  Paper.init();
  Journal.init();
  renderStructHistory();
  renderRecLab();
  renderPortfolio();
  Retrain.init();
  Center.init();
  $('#deepBtn').onclick = () => Deep.run();
  loadCOT(); setInterval(loadCOT, 6 * 3600e3);
  window.addEventListener('resize', () => typeof PORTFOLIO !== 'undefined' && drawPortfolio(PORTFOLIO.variants[S.pfVar]));
  setInterval(loadRec1h, 60e3);
  setInterval(() => { if (isFx(S.sym)) loadMacro(S.tf).then(() => { if (S.precision) quickAnalysis(); }); }, 5 * 60e3);
  $('#oracleBtn').onclick = e => { e.stopPropagation(); Oracle.toggleMenu(); };
  Oracle.init();
  Chat.init();
  S.precision = store.get('yah_prec', false);
  $('#precMode').checked = S.precision;
  $('#precMode').onchange = e => { S.precision = e.target.checked; store.set('yah_prec', S.precision); log(`Modo alta precisión ${S.precision ? 'ACTIVADO: solo señales con la probabilidad más alta' : 'desactivado'}`, 'v'); if (S.closed) fullAnalysis(); };
  renderSessions(); setInterval(renderSessions, 30000);
  window.addEventListener('resize', drawEquity);
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const busy = chart.tool || chart.sel != null || !$('#layersPop').hidden;
      chart.cancel(); $$('#drawTools [data-tool]').forEach(x => x.classList.remove('on')); drawHint(null); $('#pineModal').hidden = true; $('#layersPop').hidden = true;
      if (!busy && $('.chart-panel').classList.contains('full')) toggleFull();
    }
    if ((e.key === 'f' || e.key === 'F') && S.view === 'ai' && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) toggleFull();
  });
}

function copyText(t, msg) {
  (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(msg)).catch(() => {
    const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove(); toast(msg);
  });
}

function drawHint(tool, pending) {
  const el = $('#drawHint');
  if (!tool) { el.classList.remove('on'); return; }
  const msg = {
    hline: 'Haz clic donde quieras el nivel',
    trend: pending ? 'Ahora clic en el segundo punto' : 'Clic en el primer punto de la tendencia',
    rect: pending ? 'Ahora clic en la esquina opuesta' : 'Clic en una esquina de la zona',
    fib: pending ? 'Ahora clic en el final del impulso' : 'Clic en el inicio del impulso (máximo o mínimo)',
    pos: pending ? 'Ahora clic en el STOP (debajo = compra, encima = venta)' : 'Clic en el precio de ENTRADA',
    measure: pending ? 'Clic en el punto final' : 'Clic en el punto inicial para medir',
  }[tool] + (chart.magnet ? ' · 🧲 imán activo' : '');
  el.textContent = msg + ' · Esc para salir'; el.classList.add('on');
}
function toggleFull() {
  const on = $('.chart-panel').classList.toggle('full');
  document.body.classList.toggle('chart-full', on);
  $('#chartCtl [data-cc="full"]').classList.toggle('on', on);
  if (on && S.view !== 'ai') $('#viewTabs [data-view="ai"]').click();
  if (on) { const el = $('#fbSym'); if (el) el.textContent = `${disp(S.sym)} · ${S.tf}`; }
  // demasiadas capas = gráfico ilegible: al entrar se deja solo lo esencial (se puede cambiar en ◧ Capas IA)
  if (on && Object.keys(S.ov).filter(k => S.ov[k]).length > 6) {
    const b = $('#layersPop [data-preset="claro"]'); if (b) b.click();
    toast('Vista clara: plan y proyección. Añade más en ◧ Capas IA');
  }
  if (on) setTimeout(() => { try { chart.fit(); chart.zoom(0.55); } catch (e) { /* sin gráfico aún */ } }, 120);
  // al salir de pantalla completa se vuelve a la vista de TradingView
  if (!on && S.view === 'ai') $('#viewTabs [data-view="tv"]').click();
  setTimeout(() => window.dispatchEvent(new Event('resize')), 60);   // el gráfico se reajusta al nuevo tamaño
}
// aviso sobre el gráfico cuando no hay datos reales (0 = quitarlo)
function renderOffline(wait) {
  let el = document.getElementById('offlineBox');
  if (!wait) { if (el) el.remove(); return; }
  const host = document.querySelector('#chartWrap') || document.querySelector('.chart-wrap') || document.body;
  if (!el) { el = document.createElement('div'); el.id = 'offlineBox'; el.className = 'offline-box'; host.appendChild(el); }
  el.innerHTML = `<b>Sin datos reales de ${esc(disp(S.sym))}</b><span>${isFx(S.sym) ? 'El servidor local o el proveedor (Yahoo/TradingView) no responden.' : 'Binance no responde.'} No se muestran precios inventados ni se dan señales.</span><span>Reintento automático en ${wait} s · <a href="#" id="offlineRetry">reintentar ahora</a></span>`;
  el.querySelector('#offlineRetry').onclick = ev => { ev.preventDefault(); clearTimeout(S.retryTimer); load(); };
}

function saveDraw() { store.set('yah_draw_' + S.sym, S.draw); chart.renderUser(S.draw); }

function setConn(state) {
  const el = $('#conn');
  el.className = 'conn ' + (state === 'offline' ? 'off' : state === 'reconnect' ? '' : 'live');
  el.querySelector('span').textContent = { live: 'EN VIVO · Binance', fx: 'EN VIVO · MT5', offline: 'SIN DATOS · reintentando', reconnect: 'Reconectando…' }[state];
}

// ================= DATOS =================
async function load() {
  const id = ++S.loadId;
  S.res = null; S.bt = null; S.rules = null; S.struct = null; S.proj = null;
  if (S.ws) { S.ws.onclose = null; S.ws.close(); S.ws = null; }
  clearTimeout(S.wsTimer); clearInterval(S.liveTimer); clearInterval(S.liveTimer2); S.align = null;
  $('#obPanel').hidden = isFx(S.sym);
  $('#sessPanel').hidden = $('#calcPanel').hidden = !isFx(S.sym);
  $('#btFee').value = isFx(S.sym) ? 0.005 : 0.075;
  $('#hVolL').textContent = isFx(S.sym) ? 'Rango 24h' : 'Vol 24h';
  log(`Solicitando velas <span class="k">${disp(S.sym)}</span> · ${S.tf}…`);
  let cs;
  try {
    const raw = await API.klines(S.sym, S.tf, 1000, { cache: true }), san = sanitize(raw);
    if (san.cs.length < 120) throw new Error('pocas velas válidas');
    cs = san.cs; S.quality = san.q; S.mode = 'live';
    if (san.q.bad || san.q.fixed || san.q.dup) log(`Integridad: ${san.q.bad} velas descartadas, ${san.q.fixed} corregidas, ${san.q.dup} duplicadas.`, 'w');
  }
  catch (e) {
    // SIN DATOS REALES: nada de velas inventadas. Gráfico vacío, sin señales, y reintento automático (10 s → 20 s → … 60 s)
    if (id !== S.loadId) return;
    S.mode = 'offline'; S.candles = []; S.closed = null; S.price = null; S.quality = null;
    S.retryN = (S.retryN || 0) + 1; const wait = Math.min(60, 10 * 2 ** (S.retryN - 1));
    chart.setData([], S.sym, S.tf); setConn('offline'); renderOffline(wait);
    $('#hPrice').textContent = '—'; document.title = `Sin datos · ${disp(S.sym)} · IA GOLD SENTINEL`;   // nunca un precio de otro par o antiguo
    log(`Sin datos reales de ${disp(S.sym)} (${isFx(S.sym) ? 'servidor local / Yahoo' : 'Binance'}): ${esc(e.message || 'sin respuesta')}. Reintento en ${wait} s.`, 'w');
    clearTimeout(S.retryTimer); S.retryTimer = setTimeout(() => { if (id === S.loadId && S.mode === 'offline') load(); }, wait * 1000);
    return;
  }
  S.retryN = 0; renderOffline(0);
  if (id !== S.loadId) return;
  // alinear el histórico al precio en vivo de TradingView (cada feed cotiza distinto; el oro de Yahoo son futuros)
  if (S.mode === 'live') {
    try {
      const q = (await API.tvQuotes([S.sym]))[S.sym];
      if (id !== S.loadId) return;
      if (q && q.live) {
        const last = cs[cs.length - 1], off = isFx(S.sym) ? q.live - last.c : 0;
        if (Math.abs(off) / last.c < 0.02) {
          if (off) cs.forEach(c => { c.o += off; c.h += off; c.l += off; c.c += off; });
          last.c = q.live; last.h = Math.max(last.h, q.live); last.l = Math.min(last.l, q.live);
          S.align = { off, src: q.src, mode: q.mode, t: Date.now() }; S.pxAt = Date.now();
          S.tvq[S.sym] = q;
          if (off) log(`Velas alineadas a TradingView ${q.src}: ajuste ${isFx(S.sym) ? pips(off, S.sym).toFixed(1) + ' pips' : fmtP(off)}.`, 'k');
        } else log(`Diferencia excesiva con TradingView (${fmtP(off)}): no se alinea.`, 'w');
      }
    } catch (e) { log('No se pudo verificar el precio con TradingView.', 'w'); }
  }
  S.candles = cs; S.price = cs[cs.length - 1].c;
  S.draw = store.get('yah_draw_' + S.sym, []);
  S.chatDraw = store.get('yah_aidraw_' + S.sym, []);
  chart.setData(cs, S.sym, S.tf);
  chart.renderUser(S.draw);
  chart.renderChat(S.chatDraw);
  log(`Recibidas ${cs.length} velas. Rango ${fmtP(Math.min(...cs.map(c => c.l)))} – ${fmtP(Math.max(...cs.map(c => c.h)))}`);
  // intermercado: se espera como mucho 2,5 s; si tarda más, la pantalla se muestra ya y el análisis
  // se repite solo cuando llegan los datos (antes se esperaban hasta 6 s con la pantalla de carga)
  if (isFx(S.sym)) {
    const mp = loadMacro(S.tf);
    const ok = await Promise.race([mp.then(() => true, () => true), new Promise(r => setTimeout(() => r(false), 2500))]);
    if (!ok) mp.then(() => { if (id === S.loadId && S.candles && S.candles.length) fullAnalysis(); }).catch(() => {});
  }
  if (id !== S.loadId) return;
  fullAnalysis();
  loadRec1h();
  loadPro1h();
  NBUI.loadLog();
  FlowUI.load(true);
  EurUI.load();
  chart.fit();
  onPrice(S.price);
  renderHeader();
  connectLive(id);
}

function mergeCandles(fresh) {
  const cs = S.candles; let added = 0;
  for (const c of fresh) {
    const last = cs[cs.length - 1];
    if (c.t === last.t) cs[cs.length - 1] = c;
    else if (c.t > last.t) { cs.push(c); added++; }
  }
  while (cs.length > 1000) cs.shift();
  if (added) { setTimeout(() => NBUI.loadLog(), 1500); S.needTrain = true; log(`Nueva vela ${S.tf} en ${disp(S.sym)} @ ${fmtP(cs[cs.length - 1].o)}`, 'v'); chart.setData(cs, S.sym, S.tf); chart.renderUser(S.draw); chart.renderChat(S.chatDraw); }
  else chart.update(cs[cs.length - 1]);
}

function connectLive(id) {
  if (S.mode !== 'live') return;
  if (isFx(S.sym)) {
    setConn('fx');
    const off = () => (S.align ? S.align.off : 0);
    S.liveTimer = setInterval(async () => {
      if (document.hidden) return;   // pestaña oculta: no gastar solicitudes
      try {
        const d = sanitize(await API.klines(S.sym, S.tf, 5, { quick: true })).cs.map(c => ({ ...c, o: c.o + off(), h: c.h + off(), l: c.l + off(), c: c.c + off() }));
        if (id !== S.loadId) return;
        const lastT = S.candles[S.candles.length - 1].t;
        mergeCandles(d.filter(c => c.t > lastT)); // solo velas nuevas: la actual la mueve TradingView
      } catch (e) { /* el precio sigue llegando de TradingView */ }
    }, 10000);
    S.liveTimer2 = setInterval(async () => {
      if (document.hidden) return;
      try {
        const q = (await API.tvQuotes([S.sym]))[S.sym];
        if (id !== S.loadId || !q || !q.live) return;
        S.tvq[S.sym] = q;
        const last = S.candles[S.candles.length - 1];
        last.c = q.live; last.h = Math.max(last.h, q.live); last.l = Math.min(last.l, q.live);
        chart.update(last); onPrice(q.live); setConn('fx');
      } catch (e) { setConn('reconnect'); }
    }, 3000);
    return;
  }
  const ws = new WebSocket(API.wsUrl(S.sym, S.tf));
  S.ws = ws;
  ws.onopen = () => { setConn('live'); log('WebSocket conectado: flujo de velas en tiempo real.', 'g'); };
  ws.onmessage = e => {
    const k = JSON.parse(e.data).k; if (!k || !S.candles.length) return;
    mergeCandles([{ t: k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c, v: +k.v }]);
    onPrice(+k.c);
  };
  ws.onclose = () => { setConn('reconnect'); S.wsTimer = setTimeout(() => connectLive(id), 3000); };
  ws.onerror = () => ws.close();
}

function onPrice(p) {
  const prev = S.price; S.price = p; S.pxAt = Date.now();
  checkAlerts(prev, p);
  const el = $('#hPrice');
  el.textContent = fmtP(p);
  if (prev && p !== prev) { el.className = 'mono ' + (p > prev ? 'flash-up' : 'flash-dn'); void el.offsetWidth; el.style.color = p > prev ? 'var(--up)' : 'var(--dn)'; }
  document.title = `${fmtP(p)} · ${disp(S.sym)} · IA GOLD SENTINEL`;
  S.tick[S.sym] = { ...(S.tick[S.sym] || {}), p };
  Paper.mark();
  Journal.evaluate();
}

function switchSymbol(sym) {
  S.sym = sym; store.set('yah_sym3', sym); $('#symbol').value = sym;
  chart.setTool(null); $$('#drawTools [data-tool]').forEach(x => x.classList.remove('on')); drawHint(null);
  renderScanner(); load(); loadDepth(); renderCalendar(); renderRecLab(); EurUI.load();
  if (S.view === 'tv') loadTVWidget();
}

// ================= TRADINGVIEW EN VIVO =================
let tvScript = null;
function loadTVWidget() {
  const el = $('#tvWidget');
  const make = () => {
    el.innerHTML = '<div id="tvWidgetInner" style="height:100%"></div>';
    new TradingView.widget({
      container_id: 'tvWidgetInner', autosize: true, symbol: INST[S.sym].tv, interval: TV_INTERVAL[S.tf],
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Etc/UTC', theme: 'dark', style: '1', locale: 'es',
      backgroundColor: '#05070d', gridColor: 'rgba(150,70,80,0.08)', enable_publishing: false, allow_symbol_change: true,
      hide_side_toolbar: false, withdateranges: true, details: true, calendar: false,
      studies: ['RSI@tv-basicstudies', 'MAExp@tv-basicstudies'],
    });
  };
  if (window.TradingView) return make();
  if (!tvScript) {
    el.innerHTML = '<div class="tv-loading">Cargando TradingView…</div>';
    tvScript = document.createElement('script');
    tvScript.src = 'https://s3.tradingview.com/tv.js';
    tvScript.onload = make;
    tvScript.onerror = () => (el.innerHTML = '<div class="tv-loading">No se pudo cargar TradingView (¿sin conexión?)</div>');
    document.head.appendChild(tvScript);
  }
}

function openPine() {
  if (!S.res) return toast('Espera a que termine el análisis');
  const ai = S.chatDraw.flatMap(d => d.type === 'level' ? [{ type: 'hline', label: '✦ ' + d.label, pts: [{ p: d.p }] }]
    : d.type === 'zone' ? [{ type: 'hline', label: '✦ ' + d.label + ' ↑', pts: [{ p: d.hi }] }, { type: 'hline', label: '✦ ' + d.label + ' ↓', pts: [{ p: d.lo }] }]
      : [{ type: 'trend', label: d.label, pts: d.pts }]);
  $('#pineCode').value = Pine.build(S.sym, S.tf, S.res, S.draw.concat(ai), S.candles);
  $('#pineModal').hidden = false;
  log('Código Pine Script generado con los dibujos de la IA y los tuyos.', 'k');
}

// ================= CHAT IA: contexto y dibujos =================
const utcStr = t => new Date(t).toISOString().slice(0, 16).replace('T', ' ');

// instantánea compacta de lo que el usuario ve, enviada con cada pregunta
function chatContext() {
  // durante la carga de un par todavía no hay velas: contexto mínimo y explícito (nunca cifras de otro par)
  if (!S.candles || !S.candles.length) return { instrumento: disp(S.sym), simbolo: S.sym, temporalidad: S.tf, hora_utc: utcStr(Date.now()), aviso: 'Los datos de este par se están cargando: no hay velas todavía. No des precios ni niveles; pide al usuario que repita la pregunta en unos segundos.', avisos_de_coherencia: ['datos cargando'] };
  const r = S.res, fx = isFx(S.sym), d = digitsFor(S.price || 1) + (fx ? 0 : 1);
  const f = x => (x == null || !isFinite(x) ? null : +x.toFixed(d));
  const ctx = {
    instrumento: disp(S.sym), simbolo: S.sym, nombre: INST[S.sym].name, temporalidad: S.tf, tipo: fx ? 'forex' : 'cripto',
    tamaño_pip: fx ? INST[S.sym].pip : null, hora_utc: utcStr(Date.now()), precio: f(S.price),
    fuente_datos: fx ? `Precio en vivo: TradingView ${S.tvq[S.sym]?.src || ''} (bid). Velas históricas: Yahoo Finance alineadas a TradingView (ajuste ${S.align ? (pips(S.align.off, S.sym)).toFixed(1) : '?'} pips)` : 'Binance',
    compra_venta_tradingview: S.tvq[S.sym] ? { bid: S.tvq[S.sym].bid, ask: S.tvq[S.sym].ask, spread_pips: fx && S.tvq[S.sym].ask != null ? +pips(S.tvq[S.sym].ask - S.tvq[S.sym].bid, S.sym).toFixed(1) : null, max_sesion_tradingview: S.tvq[S.sym].hi, min_sesion_tradingview: S.tvq[S.sym].lo, cambio_sesion_tradingview_pct: S.tvq[S.sym].ch != null ? +S.tvq[S.sym].ch.toFixed(2) : null } : null,
    formato_velas: '[fecha_utc, open, high, low, close]',
    ultimas_velas: S.candles.slice(-60).map(c => [utcStr(c.t), f(c.o), f(c.h), f(c.l), f(c.c)]),
  };
  if (r) {
    const I = r.I, n = I.C.length - 1;
    ctx.indicadores = {
      ema9: f(I.ema9[n]), ema21: f(I.ema21[n]), ema50: f(I.ema50[n]), ema200: f(I.ema200[n]),
      rsi14: +I.rsi[n].toFixed(1), macd_hist: f(I.macd.hist[n]), atr14: f(I.atr[n]),
      atr_pips: fx ? +pips(I.atr[n], S.sym).toFixed(1) : null, adx: +(I.adx.adx[n] ?? 0).toFixed(1),
      bollinger_sup: f(I.bb.up[n]), bollinger_inf: f(I.bb.lo[n]), estocastico_k: +(I.stoch.k[n] ?? 0).toFixed(1),
    };
    ctx.señal_ia = {
      señal: r.sig.t, score: +r.score.toFixed(1), confianza_pct: +r.conf.toFixed(0), consenso_pct: +(r.agree * 100).toFixed(0),
      prob_alcista_red_3velas: r.p != null ? +(r.p * 100).toFixed(1) : null,
      precision_red_fuera_muestra: r.ml ? +(r.ml.acc * 100).toFixed(1) : null,
      referencias_red: r.ml ? { seguir_tendencia: +(r.ml.refTrend * 100).toFixed(1), clase_dominante: +(r.ml.refMaj * 100).toFixed(1), red_activada: r.ml.useGate } : null,
      meta_modelo: r.meta ? { probabilidad_exito_pct: r.meta.p != null ? +(r.meta.p * 100).toFixed(1) : null, umbral_pct: +(r.meta.thr * 100).toFixed(0), señal_candidata: r.meta.candidate, aprobada: r.meta.pass, gestion: r.meta.be ? 'stop a la entrada al llegar a +1R' : null, evidencia: 'ver evidencia_del_sistema (cifras oficiales)' } : null,
      validacion_estrategia_fuera_muestra: r.learn ? { operaciones: r.learn.oos.n, acierto_pct: +(r.learn.oos.winRate * 100).toFixed(1), profit_factor: isFinite(r.learn.oos.pf) ? +r.learn.oos.pf.toFixed(2) : null, r_medio: +r.learn.oos.avgR.toFixed(2), umbral: r.th, objetivo_R: r.tpR } : null,
      agentes: r.agents.map(a => ({ agente: a.n, voto: +(a.s * 100).toFixed(0), detalle: a.d })),
    };
    ctx.plan_ia = { direccion: r.lv.dir, entrada: f(r.lv.entry), stop: f(r.lv.sl), tp1: f(r.lv.tp1), tp2: f(r.lv.tp2), riesgo_beneficio: +r.lv.rr.toFixed(2) };
    ctx.resistencias = r.sr.res.map(l => ({ precio: f(l.price), toques: l.touches }));
    ctx.soportes = r.sr.sup.map(l => ({ precio: f(l.price), toques: l.touches }));
    ctx.tendencias = (r.trend || []).map(t => ({ tipo: t.kind === 'res' ? 'bajista (resistencia)' : 'alcista (soporte)', desde: utcStr(S.candles[t.i1].t), precio_desde: f(t.p1), precio_actual_linea: f(t.p2), toques: t.touches, rota: t.broken }));
    if (r.fib) ctx.fibonacci = { impulso: r.fib.up ? 'alcista' : 'bajista', alto: f(r.fib.hi), bajo: f(r.fib.lo), retroceso_actual_pct: +(r.fib.ret * 100).toFixed(1) };
    ctx.regimen = { nombre: r.reg.name, percentil_volatilidad: +(r.reg.volPct * 100).toFixed(0) };
  }
  if (S.bt) ctx.backtest = { retorno_pct: +(S.bt.ret * 100).toFixed(2), comprar_mantener_pct: +(S.bt.bh * 100).toFixed(2), operaciones: S.bt.trades.length, acierto_pct: +(S.bt.winRate * 100).toFixed(1), profit_factor: isFinite(S.bt.pf) ? +S.bt.pf.toFixed(2) : null };
  if (fx) { const ss = AI.sessions(); ctx.sesiones = { activas: ss.act, liquidez: ss.liq, fin_de_semana: ss.weekend }; }
  ctx.dibujos_usuario = S.draw.map(x => x.type === 'hline' ? { tipo: 'nivel', precio: f(x.pts[0].p) } : { tipo: { fib: 'fibonacci', rect: 'zona', pos: 'posicion (entrada, stop)', trend: 'tendencia' }[x.type] || x.type, puntos: x.pts.map(q => [utcStr(q.t), f(q.p)]) });
  ctx.dibujos_analista = S.chatDraw.map(x => ({ tipo: x.type, etiqueta: x.label, precio: f(x.p ?? x.hi), precio_bajo: x.lo != null ? f(x.lo) : undefined }));
  ctx.posiciones_simuladas = Paper.st.pos.map(p => ({ par: p.sym, lado: p.side === 'long' ? 'compra' : 'venta', entrada: f(p.entry), apalancamiento: p.lev, stop: f(p.sl), objetivo: f(p.tp), pnl_usd: +Paper.pnl(p, Paper.px(p.sym) || p.entry).toFixed(2) }));
  const lows = S.candles.map(c => c.l), highs = S.candles.map(c => c.h);
  const span = Math.max(...highs) - Math.min(...lows);
  ctx.rango_valido = { min: f(Math.min(...lows) - span * 0.1), max: f(Math.max(...highs) + span * 0.1), nota: 'mín/máx de las velas cargadas ±10%' };
  ctx.calidad_datos = { modo: 'real', ...(S.quality || {}), ultima_vela_utc: utcStr(S.candles[S.candles.length - 1].t), señal_con_velas_cerradas: S.closedOnly };
  if (S.rules) {
    ctx.reglas_mercado = S.rules.list.map(x => ({ regla: x.n, estado: x.st, detalle: x.d }));
    ctx.señal_final_tras_reglas = { señal: S.rules.sig.t, confianza_pct: Math.round(S.rules.conf), motivo_bloqueo: S.rules.reason };
  }
  if (S.calendar) {
    const curs = fx ? [S.sym.slice(0, 3), S.sym.slice(3)] : ['USD'], now = Date.now();
    ctx.calendario_economico = S.calendar.filter(e => curs.includes(e.cur) && (e.impact === 'High' || e.impact === 'Medium') && e.t > now - 3600e3 && e.t < now + 48 * 3600e3)
      .slice(0, 12).map(e => ({ hora_utc: utcStr(e.t), divisa: e.cur, impacto: e.impact === 'High' ? 'alto' : 'medio', evento: e.title, prevision: e.forecast, anterior: e.previous }));
  }
  if (S.struct) {
    const X = S.struct, sl = (k, d) => { const q = stStat(k, d); return q ? { casos: q.all.n, sigue_pct: +(q.all.sigue * 100).toFixed(1), r_medio: +q.all.avgR.toFixed(3), r_medio_reciente: +q.test.avgR.toFixed(3), veredicto: verdict(q).t } : null; };
    ctx.estructura = {
      tendencia: X.trend > 0 ? 'alcista (HH+HL)' : X.trend < 0 ? 'bajista (LH+LL)' : 'mixta',
      ultimos_giros: X.lastSw.map(s => ({ tipo: s.lab, precio: f(s.p), hora_utc: utcStr(S.closed[s.i].t) })),
      formandose: X.pending.map(p => ({ patron: STRUCT_LBL(p.k), direccion: p.dir === 0 ? 'ruptura en cualquier sentido' : p.dir > 0 ? 'alcista' : 'bajista', activacion: p.dir === 0 ? { arriba: f(p.up), abajo: f(p.down) } : f(p.trig), invalidacion: p.inval != null ? f(p.inval) : null, historico: p.dir === 0 ? { ruptura_arriba: sl(p.k, 1), ruptura_abajo: sl(p.k, -1) } : sl(p.k, p.dir) })),
      activado_reciente: X.recent.map(x => ({ estructura: STRUCT_LBL(x.k), direccion: x.dir > 0 ? 'alcista' : 'bajista', hace_velas: S.closed.length - 1 - x.j, entrada: f(x.entry), invalidacion: f(x.inval), historico: sl(x.k, x.dir) })),
      zonas_pendientes: X.zones.slice(-6).map(z => ({ tipo: STRUCT_LBL(z.k), desde: f(z.bot), hasta: f(z.top) })),
      conclusion_historica: 'En 109.000 estructuras de 12 pares ninguna mostró ventaja estable por sí sola (R medio ≈ 0). No presentarlas como señales fiables.',
    };
    if (S.analog) ctx.analogos = { vecinos: S.analog.n, pct_toco_mas_1atr_primero: +(S.analog.pUp * 100).toFixed(1), mediana_12_velas_atr: +S.analog.median.toFixed(2), acierto_historico_comprobado_pct: +(STRUCT_STATS.analogEval.acc * 100).toFixed(1), nota: 'acierto ≈ 50%: sin poder predictivo demostrado' };
  }
  if (typeof RECURRENT_STATS !== 'undefined' && RECURRENT_STATS.per[S.sym]) {
    const R = RECURRENT_STATS.per[S.sym];
    ctx.patrones_recurrentes = {
      se_cumplen_casi_siempre: R.tests.filter(t => t.cls.c === 'casi siempre').map(t => ({ patron: t.name, pct: +(t.p * 100).toFixed(1), pct_si_el_mercado_fuera_al_azar: t.azar != null ? +(t.azar * 100).toFixed(1) : null, origen: t.cls.origen, reciente_pct: +(t.pTe * 100).toFixed(1) })),
      pruebas_de_direccion: R.tests.filter(t => t.kind === 'dir').map(t => ({ patron: t.name, pct: +(t.p * 100).toFixed(1), resultado: t.cls.c })),
      mapa_hoy: S.recToday ? { hora_ny: +S.recToday.nyHour.toFixed(2), niveles: S.recToday.items.filter(i => i.level != null).map(i => ({ nivel: i.name, precio: f(i.level), ya_tocado: i.done, prob_tocar_antes_cierre_ny_pct: i.done ? 100 : i.p != null ? Math.round(i.p * 100) : null })),
        prob_maximo_o_minimo_de_ayer_pct: S.recToday.combo.pdhl != null ? Math.round(S.recToday.combo.pdhl * 100) : null, prob_romper_rango_asiatico_pct: S.recToday.combo.asia != null ? Math.round(S.recToday.combo.asia * 100) : null,
        rango_hoy_pips: +S.recToday.rangeP.toFixed(1), adr_pips: S.recToday.adr ? +S.recToday.adr.toFixed(1) : null } : null,
      calibracion_modelo_toque: RECURRENT_STATS.touch ? `error medio ${(RECURRENT_STATS.touch.pruebaAjustada.ece * 100).toFixed(1)} puntos en ${RECURRENT_STATS.touch.prueba.n} casos nunca vistos` : null,
      nota: 'Los % de patrones clásicos son casi iguales a los de un mercado con dirección aleatoria y la misma volatilidad: indican dónde y cuándo suele llegar el precio, no la dirección. Las probabilidades del mapa de hoy (por nivel, según distancia y hora) sí están calibradas.',
    };
  }
  if (S.macroP[S.tf] && isFx(S.sym)) {
    const P = S.macroP[S.tf], T = S.closed[S.closed.length - 1].t, e = AI.macroFeatures(S.sym, T, 1, P);
    ctx.intermercado = { efecto_sobre_compra: { dxy_5: +e[0].toFixed(2), dxy_20: +e[1].toFixed(2), bono10a: +e[2].toFixed(2), sp500: +e[3].toFixed(2), vix: +e[4].toFixed(2), petroleo: +e[5].toFixed(2) }, nota: 'z-scores con signo económico para una COMPRA del par: positivo favorece alza' };
  }
  if (S.cot && isFx(S.sym)) { const z = c => (S.cot[c] ? +S.cot[c].z[S.cot[c].z.length - 1].toFixed(2) : null); ctx.cot_especuladores_z = { [S.sym.slice(0, 3)]: z(S.sym.slice(0, 3)), [S.sym.slice(3)]: z(S.sym.slice(3)) }; }
  if (S.nb) ctx.proxima_vela = NBUI.summary();
  if (S.flow) ctx.flujo_de_dinero = FlowUI.summary();
  if (S.stat) ctx.laboratorio_estadistico = StatUI.summary();
  if (S.sym === 'EURUSD') { const eu = EurUI.summary(); if (eu) ctx.especialista_eurusd = eu; }
  { const pb = ProbUI.summary(); if (pb) ctx.backtest_masivo_probabilistico = pb; }
  if (S.pro) {
    ctx.lectura_profesional = Pro.summary(S.pro);
    if (EV) ctx.evidencia_historica_conceptos_pro = { nota: 'prueba +1 ATR antes que −1 ATR en 12 pares; control = mismo concepto en sitio aleatorio', confluencia: [EV.confluencia.rebota, EV.confluencia.control], vela_en_nivel: [EV.velas.en_nivel, EV.velas.en_cualquier_sitio], liquidez_tomada: [EV.liquidez.tomada_48v, EV.liquidez.control_48v], premium_descuento: [EV.premium_descuento.buena_ubicacion, EV.premium_descuento.mala_ubicacion], sesgo_diario: EV.sesgo_diario.a_favor, pivote_P_tocado: EV.pivotes.P, adr_superado: EV.adr.supera };
  }
  // ---- un solo valor por concepto (evita que la IA reciba cifras contradictorias) ----
  const pip = fx ? INST[S.sym].pip : null;
  if (ctx.lectura_profesional && ctx.lectura_profesional.adr && S.pro && S.pro.adr && pip) {
    const A = ctx.lectura_profesional.adr; delete A.medio; A.adr_10_dias_pips = +(S.pro.adr.avg / pip).toFixed(1);
  }
  const mh = ctx.patrones_recurrentes && ctx.patrones_recurrentes.mapa_hoy;
  if (mh && 'adr_pips' in mh) { mh.adr_5_dias_pips_solo_modelo_de_toque = mh.adr_pips; delete mh.adr_pips; }
  if (S.recToday) {
    const T = S.recToday;
    ctx.dia_forex = { definicion: 'el día de Forex empieza a las 17:00 de Nueva York (todos los «hoy/ayer» del contexto usan esta definición)', apertura: f(T.o), maximo: f(T.dH), minimo: f(T.dL), rango_pips: pip ? +T.rangeP.toFixed(1) : null,
      maximo_ayer: T.prev ? f(T.prev.h) : null, minimo_ayer: T.prev ? f(T.prev.l) : null, adr_10_dias_pips: S.pro && S.pro.adr && pip ? +(S.pro.adr.avg / pip).toFixed(1) : null };
  }
  if (typeof BACKTEST_STATS !== 'undefined' && BACKTEST_STATS.evidencia) {
    const C = BACKTEST_STATS.evidencia.comite, P = typeof PLAN_STATS !== 'undefined' ? PLAN_STATS : null;
    ctx.evidencia_del_sistema = { oficial: true, que_es: 'cifras oficiales del sistema que usa la app (meta-modelo desplegado), medidas fuera de muestra; si otra cifra del contexto parece contradecirlas, mandan estas',
      prob_ventaja_real_pct: Math.round(C.pEdge * 100), ventaja_esperada_R_por_operacion: C.post, operaciones_fuera_de_muestra: C.n,
      prob_ventaja_por_temporalidad_pct: P ? Object.fromEntries(Object.entries(P.tf).map(([k, v]) => [k, Math.round(v.pEdge * 100)])) : null,
      temporalidades_recomendadas: P ? P.recomendadas : null, en_esta_temporalidad_pct: P && P.tf[S.tf] ? Math.round(P.tf[S.tf].pEdge * 100) : null };
    if (ctx.backtest_masivo_probabilistico) delete ctx.backtest_masivo_probabilistico.por_temporalidad;   // otra medición (sin escudo): se queda solo la oficial
  }
  if (typeof Verdict !== 'undefined' && S.res) ctx.veredicto_maestro = Verdict.ctx();
  if (typeof ProjUI !== 'undefined') { const pj = ProjUI.summary(); if (pj) ctx.proyeccion_calibrada = pj; }
  ctx.definiciones = { R: 'unidad de riesgo: 1R = distancia entrada-stop', ADR: 'rango medio diario de los 10 días de Forex completos anteriores', pips: pip ? `1 pip = ${pip}` : 'no aplica', probabilidades: 'en %, tal como vienen en el contexto (no las recalcules)' };
  ctx.avisos_de_coherencia = auditContext(ctx);
  ctx.instrumentos_disponibles = SYMBOLS;
  return ctx;
}

// Auditoría del contexto: detecta cifras del mismo concepto que no cuadran entre sí antes de dárselas a la IA
function auditContext(ctx) {
  const out = [], pip = ctx.tamaño_pip, rel = (a, b) => Math.abs(a - b) / Math.max(1e-12, Math.abs(b));
  const adrs = [['lectura_profesional', ctx.lectura_profesional?.adr?.adr_10_dias_pips], ['especialista_eurusd', ctx.especialista_eurusd?.adr10_pips], ['dia_forex', ctx.dia_forex?.adr_10_dias_pips]].filter(x => x[1] != null);
  for (let i = 1; i < adrs.length; i++) if (rel(adrs[i][1], adrs[0][1]) > 0.03) out.push(`ADR distinto en ${adrs[0][0]} (${adrs[0][1]}) y ${adrs[i][0]} (${adrs[i][1]})`);
  const D = ctx.dia_forex, L = ctx.lectura_profesional;
  if (D && D.maximo_ayer != null && ctx.patrones_recurrentes?.mapa_hoy?.niveles) {
    const m = ctx.patrones_recurrentes.mapa_hoy.niveles.find(x => x.nivel === 'Máximo de ayer');
    if (m && pip && Math.abs(m.precio - D.maximo_ayer) / pip > 1.5) out.push(`Máximo de ayer distinto: mapa ${m.precio} vs día de Forex ${D.maximo_ayer}`);
  }
  const tv = ctx.compra_venta_tradingview; if (tv && tv.ask != null && tv.bid != null && tv.ask < tv.bid) out.push(`Cotización anómala del feed: ask ${tv.ask} por debajo del bid ${tv.bid} (spread negativo); confirma el precio en tu bróker`);
  if (ctx.precio != null && ctx.ultimas_velas?.length) { const c = ctx.ultimas_velas[ctx.ultimas_velas.length - 1][4]; if (rel(ctx.precio, c) > 0.005) out.push(`Precio en vivo ${ctx.precio} lejos del último cierre ${c}`); }
  if (ctx.plan_ia && ctx.plan_ia.entrada != null && ctx.rango_valido) for (const k of ['entrada', 'stop', 'tp1', 'tp2']) { const v = ctx.plan_ia[k]; if (v != null && (v < ctx.rango_valido.min || v > ctx.rango_valido.max)) out.push(`plan_ia.${k} fuera del rango válido`); }
  if (L && L.pivotes_diarios && D && D.maximo_ayer != null && pip) { const P = L.pivotes_diarios.P; if (P != null && (P > D.maximo_ayer + pip || P < D.minimo_ayer - pip)) out.push('Pivote diario fuera del rango de ayer (datos inconsistentes)'); }
  return out.length ? out : ['ninguno: las cifras del contexto son coherentes entre sí'];
}

// ejecuta en el navegador una orden de dibujo del analista; devuelve la etiqueta para el chat
function applyChatDraw(cmd) {
  const col = cmd.color || 'azul';
  let label;
  if (cmd.tool === 'dibujar_nivel') { S.chatDraw.push({ type: 'level', p: cmd.precio, label: cmd.etiqueta, color: col }); label = `${cmd.etiqueta} · ${fmtP(cmd.precio)}`; }
  else if (cmd.tool === 'dibujar_zona') {
    const hi = Math.max(cmd.precio_alto, cmd.precio_bajo), lo = Math.min(cmd.precio_alto, cmd.precio_bajo);
    S.chatDraw.push({ type: 'zone', hi, lo, label: cmd.etiqueta, color: col }); label = `Zona ${cmd.etiqueta} · ${fmtP(lo)}–${fmtP(hi)}`;
  } else if (cmd.tool === 'dibujar_tendencia') {
    const pts = [{ t: cmd.t1, p: cmd.precio_inicio }, { t: cmd.t2, p: cmd.precio_fin }].sort((a, b) => a.t - b.t);
    S.chatDraw.push({ type: 'trend', pts, label: cmd.etiqueta, color: col }); label = `Tendencia ${cmd.etiqueta}`;
  } else if (cmd.tool === 'borrar_dibujos') { S.chatDraw = []; label = 'Dibujos del analista borrados'; }
  else if (cmd.tool === 'cambiar_grafico') {
    if (cmd.temporalidad && cmd.temporalidad !== S.tf) {
      S.tf = cmd.temporalidad; store.set('yah_tf', S.tf);
      $$('#tf button').forEach(b => b.classList.toggle('on', b.dataset.tf === S.tf));
    }
    if (cmd.simbolo && INST[cmd.simbolo]) switchSymbol(cmd.simbolo); else load();
    scan();
    return `Gráfico → ${disp(cmd.simbolo || S.sym)} ${cmd.temporalidad || S.tf}`;
  }
  store.set('yah_aidraw_' + S.sym, S.chatDraw);
  chart.renderChat(S.chatDraw);
  log(`Analista IA: ${label}`, 'v');
  return label;
}

// ================= ANÁLISIS =================
// opciones del motor: temporalidad mayor, stop mínimo, costes y horario según el instrumento
const HTF_K = { '1m': 5, '5m': 3, '15m': 4, '30m': 4, '1h': 4, '2h': 4, '4h': 6, '1d': 5, '1w': 4, '1M': 3 };
// intermercado (DXY, bono 10 años, S&P 500, VIX, petróleo) por temporalidad, con caché de 5 minutos
S.macroP = {}; S.macroT = {}; S.macroBusy = {};
function loadMacro(tf) {
  if (S.macroP[tf] && Date.now() - S.macroT[tf] < 5 * 60e3) return Promise.resolve(S.macroP[tf]);
  if (!S.macroBusy[tf]) S.macroBusy[tf] = fetchMacro(tf).finally(() => { S.macroBusy[tf] = null; });   // una sola descarga a la vez por temporalidad
  return S.macroBusy[tf];
}
async function fetchMacro(tf) {
  try {
    const map = {};
    await Promise.all(MACRO.map(async k => { try { map[k] = sanitize(await API.macro(k, tf, 1500)).cs; } catch (e) { /* sin esa serie */ } }));
    if (Object.keys(map).length >= 3) { S.macroP[tf] = AI.macroPrep(map); S.macroT[tf] = Date.now(); }
  } catch (e) { /* sin intermercado: el modo precisión no estará disponible */ }
  return S.macroP[tf] || null;
}
function engineOpts() {
  const price = S.price || S.candles[S.candles.length - 1].c;
  return { sym: S.sym, macroP: S.macroP[S.tf] || null, fx: isFx(S.sym), intraday: TFS[S.tf] < 86400e3, htfK: HTF_K[S.tf] || 4, minStopFrac: Rules.minStop(S.sym, price) / price, fee: +$('#btFee').value / 100, tf: S.tf, tfMs: TFS[S.tf], precision: !!S.precision };
}

// la señal se calcula solo con velas CERRADAS (la vela en curso no la repinta)
function closedCandles() {
  const cs = S.candles, last = cs[cs.length - 1];
  S.closedOnly = last.t + TFS[S.tf] > Date.now();
  return S.closedOnly ? cs.slice(0, -1) : cs;
}

function applyRules() {
  const r = S.res; if (!r) return;
  S.rules = Rules.evaluate(r, {
    sym: S.sym, tf: S.tf, price: S.price || r.I.C[r.I.C.length - 1], candles: S.candles, quality: S.quality,
    mode: S.mode, calendar: S.calendar, positions: Paper.st.pos, closedOnly: S.closedOnly, align: S.align, tvq: S.tvq[S.sym],
  });
  S.rules.key = `${S.sym}|${S.tf}`;   // las reglas solo valen para este par y temporalidad
  r.raw = r.raw || { sig: r.sig, conf: r.conf };
  r.sig = S.rules.sig; r.conf = S.rules.conf;
  const p = S.rules.plan;
  r.lv = { dir: p.dir, entry: p.entry, sl: p.sl, tp1: p.tp1, tp2: p.tp2, rr: p.rr };
}

function fullAnalysis() {
  const t0 = performance.now();
  S.closed = closedCandles();
  S.res = AI.analyze(S.closed, engineOpts());
  S.needTrain = false;
  const ml = S.res.ml;
  if (ml) log(`Red neuronal reentrenada · ${ml.nTrain} muestras · prueba no vista <span class="k">${(ml.acc * 100).toFixed(1)}%</span> (referencias ${(Math.max(ml.refTrend, ml.refMaj) * 100).toFixed(1)}%) · ${ml.useGate ? 'ACTIVADA' : 'peso mínimo: no bate a las referencias'} · ${(performance.now() - t0).toFixed(0)} ms`, 'k');
  const L = S.res.learn;
  if (L) { $('#btTh').value = L.params.th; $('#btTp').value = L.params.tpR; if (L.oos.n) log(`Validación fuera de muestra: ${L.oos.n} operaciones · acierto ${(L.oos.winRate * 100).toFixed(0)}% · PF ${isFinite(L.oos.pf) ? L.oos.pf.toFixed(2) : '∞'} · R medio ${L.oos.avgR.toFixed(2)}`, L.oos.avgR > 0 ? 'g' : 'w'); }
  if (S.res.trend.length) log(`IA trazó ${S.res.trend.length} línea(s) de tendencia, ${S.res.sr.res.length + S.res.sr.sup.length} niveles S/R y Fibonacci del último impulso.`, 'v');
  runBacktest(true);
  renderAI();
}

function quickAnalysis() {
  if (!S.candles.length || !S.res) return;
  if (S.needTrain) return fullAnalysis();
  S.closed = closedCandles();
  S.res = AI.analyze(S.closed, { ...engineOpts(), reuse: S.res.learn });
  renderAI();
}

function runBacktest(silent) {
  if (!S.res) return;
  const opt = { th: +$('#btTh').value, tpR: +$('#btTp').value, fee: +$('#btFee').value / 100 };
  S.bt = AI.backtest(S.closed || S.candles, S.res, opt);
  if (!S.bt) return;
  renderBacktest();
  if (!silent) { log(`Backtest: ${S.bt.trades.length} operaciones · retorno ${pct(S.bt.ret)} · acierto ${(S.bt.winRate * 100).toFixed(1)}%`, S.bt.ret >= 0 ? 'g' : 'r'); renderChart(); }
}

function renderChart() { if (S.res) chart.render(S.res, S.bt, S.ov, S.sub); }

const aiStopPips = () => Math.abs(pips(S.res.lv.entry - S.res.lv.sl, S.sym));

// ================= RENDER IA =================
function renderAI() {
  if (!S.res) return;
  applyRules();
  try {
    S.struct = Structure.current(S.res.I);
    S.analog = typeof ANALOG_DB !== 'undefined' && S.struct.sig ? Structure.knn(ANALOG_DB, S.struct.sig, 40) : null;
    S.res.struct = S.struct;
  } catch (e) { S.struct = null; S.analog = null; }
  computePro();
  if (S.flow && !S.flow.error && S.res) FlowUI.compute(); 
  NBUI.compute();
  ProjUI.compute();
  StatUI.compute();
  EurUI.compute();
  renderStructure();
  const r = S.res;
  const { score, sig, conf, p, agents, lv, ml, reg, sr } = r;
  renderRules();

  const V = Verdict.render();
  const raw = r.meta && Number.isFinite(r.meta.scoreP) ? r.meta.scoreP : score;   // score del sistema base, antes del comité
  $('#vdCtx').innerHTML = `Contexto (no es señal): sistema base <b class="${raw >= 0 ? 'up' : 'dn'}">${raw >= 0 ? '+' : ''}${raw.toFixed(0)}</b> · régimen <b>${esc(reg.name.toLowerCase())}</b>`;

  const vKey = `${S.sym}|${S.tf}`;
  if (S.lastSig && S.lastSig.k === vKey && S.lastSig.t !== V.state) {
    log(`Veredicto en ${disp(S.sym)} ${S.tf}: ${S.lastSig.t} → <b class="${V.cls === 'b' ? 'g' : V.cls === 's' ? 'r' : ''}">${V.state}</b> · ${esc(V.why)}`, 'v');
    if (V.dir) toast(`<b>${disp(S.sym)}</b> · Veredicto maestro: <b class="${V.dir > 0 ? 'up' : 'dn'}">${V.state}</b>`);
  }
  S.lastSig = { k: vKey, t: V.state };

  if (r.trend) {
    const pre = S.rules.blocks.length ? [`<b class="dn">⛔ SIN OPERACIÓN.</b> ${esc(S.rules.blocks.map(b => b.d).join(' · '))}`]
      : S.rules.sig.filtered ? [`<b class="warn">⚠ Señal filtrada a NEUTRAL</b> por ${S.rules.warns.length} advertencias de las reglas de mercado.`] : [];
    $('#analysis').innerHTML = pre.concat(AI.narrative(r, S.sym, S.tf)).map(t => `<p>${t}</p>`).join('');
  }

  $('#agAgree').textContent = `consenso ${(r.agree * 100).toFixed(0)}%`;
  $('#agents').innerHTML = agents.map(a => {
    const w = Math.abs(a.s) * 50, col = a.s >= 0 ? 'var(--up)' : 'var(--dn)';
    const pos = a.s >= 0 ? `left:50%;width:${w}%` : `left:${50 - w}%;width:${w}%`;
    return `<div class="agent"><div class="n">${a.n}<small>${esc(a.d)}</small></div>
      <div class="bar"><i style="${pos};background:${col};box-shadow:0 0 8px ${col}"></i></div>
      <div class="v" style="color:${col}">${a.s >= 0 ? '+' : ''}${(a.s * 100).toFixed(0)}</div></div>`;
  }).join('');

  const fx = isFx(S.sym);
  const d = x => (fx ? `${pips(x - lv.entry, S.sym) >= 0 ? '+' : ''}${pips(x - lv.entry, S.sym).toFixed(1)} pips` : pct(x / lv.entry - 1));
  $('#lvDir').textContent = fx ? (lv.dir === 'LARGO' ? 'COMPRA' : 'VENTA') : lv.dir;
  $('#lvDir').style.color = lv.dir === 'LARGO' ? 'var(--up)' : 'var(--dn)';
  $('#levels').innerHTML = `
    <div class="lv e"><span>Entrada</span><b>${fmtP(lv.entry)}</b></div>
    <div class="lv sl"><span>Stop · detrás de la estructura</span><b>${fmtP(lv.sl)}<small>${d(lv.sl)}</small></b></div>
    <div class="lv tp"><span>Objetivo 1 · ${(Math.abs(lv.tp1 - lv.entry) / Math.abs(lv.entry - lv.sl)).toFixed(1)} R</span><b>${fmtP(lv.tp1)}<small>${d(lv.tp1)}</small></b></div>
    <div class="lv tp"><span>Objetivo 2 · ${(Math.abs(lv.tp2 - lv.entry) / Math.abs(lv.entry - lv.sl)).toFixed(1)} R</span><b>${fmtP(lv.tp2)}<small>${d(lv.tp2)}</small></b></div>
    ${r.meta && r.meta.be ? `<div class="lv e"><span>Gestión</span><b style="font-size:11px">stop a la entrada al llegar a +1R</b></div>` : ''}
    <div class="lv rr"><span>Riesgo/Beneficio <b>1 : ${lv.rr.toFixed(2)}</b></span><span>Señal <b class="${sig.c === 'b' ? 'up' : sig.c === 's' ? 'dn' : ''}">${sig.t}</b></span></div>`;

  renderMeta(r);
  renderMacroCtx();
  if (ml) {
    const top = ml.imp.map((v, j) => [AI.FEATS[j], v]).sort((a, b) => b[1] - a[1]).slice(0, 6), mx = top[0][1];
    $('#model').innerHTML = `
      <div class="kv"><span>Estado</span><b class="${ml.useGate ? 'up' : 'warn'}">${ml.useGate ? 'ACTIVA (bate a las referencias)' : 'PESO MÍNIMO (no bate a las referencias)'}</b></div>
      <div class="kv"><span>Muestras (triple barrera ±${AI.BARRIER} ATR)</span><b>${ml.nTrain}</b></div>
      <div class="kv"><span>Precisión en prueba no vista</span><b class="${ml.acc > Math.max(ml.refTrend, ml.refMaj) ? 'up' : 'dn'}">${(ml.acc * 100).toFixed(1)}% · ${ml.nVal}</b></div>
      <div class="kv"><span>Cuando opina (umbral ${(ml.thr * 100).toFixed(0)}%)</span><b>${ml.accSel != null ? (ml.accSel * 100).toFixed(1) + '% · cobertura ' + (ml.coverage * 100).toFixed(0) + '%' : '—'}</b></div>
      <div class="kv"><span>Referencia: seguir tendencia</span><b>${(ml.refTrend * 100).toFixed(1)}%</b></div>
      <div class="kv"><span>Referencia: clase dominante</span><b>${(ml.refMaj * 100).toFixed(1)}%</b></div>
      <div class="sub">Importancia de variables</div>
      ${top.map(([n, v]) => `<div class="imp"><span>${n}</span><div class="meter"><i style="width:${(v / mx) * 100}%"></i></div><b>${(v * 100).toFixed(1)}</b></div>`).join('')}`;
  } else $('#model').innerHTML = '<div class="kv"><span>Datos insuficientes para entrenar</span></div>';

  $('#regName').textContent = reg.name;
  $('#regName').style.color = /ALCISTA/.test(reg.name) ? 'var(--up)' : /BAJISTA/.test(reg.name) ? 'var(--dn)' : /VOLATIL/.test(reg.name) ? 'var(--warn)' : 'var(--acc)';
  $('#regAdx').textContent = reg.adx.toFixed(1);
  $('#regAdxBar').style.width = Math.min(100, reg.adx * 2) + '%';
  $('#regVol').textContent = (reg.volPct * 100).toFixed(0) + '%';
  $('#regVolBar').style.width = reg.volPct * 100 + '%';
  $('#regAtr').textContent = fx ? `${pips(reg.atr, S.sym).toFixed(1)} pips` : `${fmtP(reg.atr)} (${((reg.atr / lv.entry) * 100).toFixed(2)}%)`;
  $('#srList').innerHTML =
    sr.res.slice().reverse().map(l => `<div class="r"><span>R ×${l.touches}</span><span>${fmtP(l.price)}</span></div>`).join('') +
    `<div class="cur">${fmtP(lv.entry)}</div>` +
    sr.sup.map(l => `<div class="su"><span>S ×${l.touches}</span><span>${fmtP(l.price)}</span></div>`).join('');

  if (fx && document.activeElement !== $('#cStop')) { $('#cStop').value = aiStopPips().toFixed(1); }
  renderCalc();
  Paper.autopilot(r);
  Journal.record(r);
  renderChart();
}

// ================= ESTRUCTURA DE MERCADO =================
const STRUCT_LBL = k => (Structure.NAMES[k] || k);
function stStat(k, dir) {
  if (typeof STRUCT_STATS === 'undefined') return null;
  const B = STRUCT_STATS.byType;
  return B[k] || B[`${k}_${dir > 0 ? 'up' : 'down'}`] || null;
}
function verdict(st) {
  if (!st || !st.all || st.all.n < 100) return { t: 'pocos datos', c: 'mut' };
  const a = st.all.avgR, t = st.test ? st.test.avgR : 0;
  if (a > 0.05 && t > 0.03) return { t: 'favorable', c: 'up' };
  if (a < -0.05 && t < -0.03) return { t: 'desfavorable', c: 'dn' };
  return { t: 'sin ventaja', c: 'warn' };
}
function statLine(k, dir) {
  const st = stStat(k, dir); if (!st) return '';
  const v = verdict(st), A = st.all, T = st.test, tfS = st.byTf && st.byTf[S.tf];
  return `<span class="st-stat">Histórico: ${A.n.toLocaleString('es-ES')} casos · sigue ${(A.sigue * 100).toFixed(0)}% · R medio ${A.avgR >= 0 ? '+' : ''}${A.avgR.toFixed(2)} · reciente ${T.avgR >= 0 ? '+' : ''}${T.avgR.toFixed(2)}${tfS && tfS.n ? ` · en ${S.tf} ${tfS.avgR >= 0 ? '+' : ''}${tfS.avgR.toFixed(2)} (${tfS.n})` : ''} <b class="${v.c}">${v.t}</b></span>`;
}
function renderStructure() {
  const X = S.struct, el = $('#structNow'); if (!el) return;
  if (!X) { el.innerHTML = '<div class="kv"><span>Sin datos</span></div>'; return; }
  const I = S.res.I, n = I.C.length, a = I.atr[n - 1], fx = isFx(S.sym);
  const dist = p => (fx ? `${Math.abs(pips(p - S.price, S.sym)).toFixed(1)} p` : `${Math.abs((p / S.price - 1) * 100).toFixed(2)}%`);
  const tr = X.trend > 0 ? ['ALCISTA', 'up'] : X.trend < 0 ? ['BAJISTA', 'dn'] : ['MIXTA', 'warn'];
  $('#stTrend').textContent = tr[0]; $('#stTrend').className = 'badge mono ' + tr[1];
  const chips = X.lastSw.map(s => `<span class="sw ${s.lab === 'HH' || s.lab === 'HL' ? 'up' : s.lab === 'LH' || s.lab === 'LL' ? 'dn' : ''}" title="${fmtP(s.p)}">${s.lab}</span>`).join('');
  const ev = [...X.setups].reverse().find(x => x.k === 'bos' || x.k === 'choch');
  const ago = j => `hace ${n - 1 - j} velas`;
  const pend = X.pending.map(p => {
    const dirTxt = p.dir === 0 ? `ruptura ↑ ${fmtP(p.up)} (${dist(p.up)}) o ↓ ${fmtP(p.down)} (${dist(p.down)})` : `${p.dir > 0 ? 'alcista' : 'bajista'} · se activa al cerrar ${p.dir > 0 ? 'sobre' : 'bajo'} ${fmtP(p.trig)} (${dist(p.trig)}) · invalida ${fmtP(p.inval)}`;
    return `<div class="st-item pend"><b>🕓 ${STRUCT_LBL(p.k)}</b><span>${dirTxt}</span>${p.dir === 0 ? statLine(p.k, 1) + statLine(p.k, -1) : statLine(p.k, p.dir)}</div>`;
  }).join('');
  const rec = X.recent.slice(-5).reverse().map(x => `<div class="st-item ${x.dir > 0 ? 'bull' : 'bear'}"><b>${x.dir > 0 ? '▲' : '▼'} ${STRUCT_LBL(x.k)}</b><span>${ago(x.j)} · entrada ${fmtP(x.entry)} · invalida ${fmtP(x.inval)}</span>${statLine(x.k, x.dir)}</div>`).join('');
  const zones = X.zones.filter(z => n - 1 > z.born).sort((p, q) => Math.abs((p.top + p.bot) / 2 - S.price) - Math.abs((q.top + q.bot) / 2 - S.price)).slice(0, 3)
    .map(z => `<div class="st-zone ${z.dir > 0 ? 'bull' : 'bear'}">${STRUCT_LBL(z.k)} <b>${fmtP(z.bot)} – ${fmtP(z.top)}</b> <small>${dist((z.top + z.bot) / 2)} · sin revisitar</small></div>`).join('');
  el.innerHTML = `
    <div class="sw-row">${chips}</div>
    <div class="kv"><span>Estructura</span><b class="${tr[1]}">${X.trend > 0 ? 'Máximos y mínimos crecientes' : X.trend < 0 ? 'Máximos y mínimos decrecientes' : 'Sin secuencia clara'}</b></div>
    ${ev ? `<div class="kv"><span>Último evento</span><b class="${ev.dir > 0 ? 'up' : 'dn'}">${ev.k === 'choch' ? 'CHoCH' : 'BOS'} ${ev.dir > 0 ? 'alcista' : 'bajista'} en ${fmtP(ev.level)} · ${ago(ev.j)}</b></div>` : ''}
    ${X.lastH ? `<div class="kv"><span>Último máximo / mínimo</span><b>${fmtP(X.lastH.p)} / ${X.lastL ? fmtP(X.lastL.p) : '—'}</b></div>` : ''}
    <div class="sub">Formándose ahora</div>${pend || '<div class="st-empty">Ningún patrón esperando ruptura</div>'}
    <div class="sub">Activado en las últimas 10 velas</div>${rec || '<div class="st-empty">Nada reciente</div>'}
    <div class="sub">Zonas FVG / order block cercanas</div>${zones || '<div class="st-empty">Sin zonas pendientes</div>'}`;
  renderAnalogs();
}
function renderAnalogs() {
  const A = S.analog, el = $('#analogs'); if (!el) return;
  if (!A) { el.innerHTML = '<div class="kv"><span>Base de análogos no disponible</span></div>'; return; }
  const E = STRUCT_STATS.analogEval;
  $('#anaBadge').textContent = `${ANALOG_DB.n.toLocaleString('es-ES')} giros`;
  const up = A.pUp * 100;
  el.innerHTML = `
    <div class="kv"><span>Momentos más parecidos de la historia</span><b>${A.n} (desde el último giro, hace ${S.struct.barsSince} velas)</b></div>
    <div class="ana-bar"><i style="width:${up}%"></i><span>${up.toFixed(0)}% tocó +1 ATR antes que −1 ATR</span></div>
    <div class="kv"><span>Movimiento a 12 velas (mediana · rango central)</span><b>${A.median >= 0 ? '+' : ''}${A.median.toFixed(2)} ATR · ${A.q25.toFixed(1)} a ${A.q75.toFixed(1)}</b></div>
    <div class="ana-warn">Comprobación honesta: con vecinos solo del pasado, los análogos acertaron <b>${(E.acc * 100).toFixed(1)}%</b> (${E.n} casos; con consenso fuerte, ${(E.accConf * 100).toFixed(1)}%). <b>No predicen mejor que una moneda</b>: úsalos como contexto, no como señal.</div>
    <div class="sub">Los 8 más parecidos</div>
    ${A.rows.slice(0, 8).map(r => `<div class="ana-row"><span>${r.s}</span><span>${new Date(r.time).toLocaleDateString('es-ES')}</span><b class="${r.ret >= 0 ? 'up' : 'dn'}">${r.ret >= 0 ? '+' : ''}${r.ret.toFixed(1)} ATR</b></div>`).join('')}`;
}
function renderStructHistory() {
  if (typeof STRUCT_STATS === 'undefined') return;
  const B = STRUCT_STATS.byType, F = STRUCT_STATS.formed;
  const name = k => { const b = k.replace(/_(up|down)$/, ''); return STRUCT_LBL(b) + (k.endsWith('_up') ? ' · ruptura ↑' : k.endsWith('_down') ? ' · ruptura ↓' : ''); };
  const pc = v => (v == null ? '—' : (v * 100).toFixed(1) + '%'), r = v => (v == null ? '—' : (v >= 0 ? '+' : '') + v.toFixed(3));
  const rows = Object.keys(B).sort((x, y) => B[y].all.avgR - B[x].all.avgR).map(k => {
    const A = B[k].all, T = B[k].test, v = verdict(B[k]);
    const tf = ['15m', '30m', '1h', '2h', '4h', '1d'].map(t => { const q = B[k].byTf[t]; return `<span class="${q.avgR > 0 ? 'up' : 'dn'}">${q.n ? (q.avgR >= 0 ? '+' : '') + q.avgR.toFixed(2) : '—'}</span>`; }).join(' ');
    return `<tr><td>${name(k)}</td><td>${A.n.toLocaleString('es-ES')}</td><td>${pc(A.sigue)}</td><td>${pc(A.win)}</td><td class="${A.avgR > 0 ? 'up' : 'dn'}">${r(A.avgR)}</td><td>${A.pf ? A.pf.toFixed(2) : '—'}</td><td>${T.n}</td><td class="${T.avgR > 0 ? 'up' : 'dn'}">${r(T.avgR)}</td><td class="mono st-tf">${tf}</td><td><b class="${v.c}">${v.t}</b></td></tr>`;
  }).join('');
  $('#stTbl').innerHTML = `<tr><th>Estructura</th><th>Casos</th><th>Sigue 1 ATR</th><th>Gana</th><th>R medio</th><th>PF</th><th>Prueba n</th><th>Prueba R</th><th>R por TF (15m·30m·1h·2h·4h·D)</th><th>Veredicto</th></tr>` + rows;
  const pats = Object.entries(F).filter(([k]) => ['dt', 'db', 'hs', 'ihs', 'flag_bull', 'flag_bear'].includes(k)).map(([k, v]) => `${STRUCT_LBL(k)}: ${(v.activados / v.formados * 100).toFixed(0)}% se activa`).join(' · ');
  $('#stNote').innerHTML = `<b>${STRUCT_STATS.setups.toLocaleString('es-ES')} estructuras</b> detectadas de forma causal (sin mirar al futuro) en ${STRUCT_STATS.series} series (12 pares × 6 temporalidades). Entrada al confirmarse; stop en la invalidación del patrón; objetivo 2R; «Sigue 1 ATR» = el precio avanza 1 ATR a favor antes que 1 ATR en contra. «Prueba» = último 20% del tiempo. Con objetivo 2R, el punto de equilibrio es ganar el 33%. <br>Conclusión: <b>ninguna estructura tiene ventaja estable por sí sola</b>; todas rondan R medio 0. Activación de patrones: ${pats}.`;
}

// ================= PATRONES RECURRENTES =================
// ================= TRADER PROFESIONAL =================
// historial de 1H (alineado a TradingView) para pivotes, ADR y sesgos de marco mayor en cualquier temporalidad
async function loadPro1h() {
  const sym = S.sym, id = S.loadId;
  try {
    let cs;
    if (S.tf === '1h') cs = S.candles;
    else {
      cs = sanitize(await API.klines(sym, '1h', 1000)).cs;
      const off = S.align && isFx(sym) ? S.align.off : 0;
      if (off) cs.forEach(c => { c.o += off; c.h += off; c.l += off; c.c += off; });
    }
    if (id !== S.loadId) return;
    S.pro1h = cs; S.pro1hSym = sym;
    try { S.pro1d = sanitize(await API.klines(sym, '1d', 400)).cs; } catch (e) { S.pro1d = null; }
  } catch (e) { S.pro1h = null; }
  if (S.res) { computePro(); renderChart(); }
}
function computePro() {
  if (!S.res || typeof Pro === 'undefined') return;
  try {
    S.pro = Pro.analyze({ cs: S.closed || S.candles, h1: S.pro1hSym === S.sym ? S.pro1h : null, d1: S.pro1hSym === S.sym ? S.pro1d : null, res: S.res, sym: S.sym, rules: S.rules, pip: isFx(S.sym) ? INST[S.sym].pip : null, live: S.price });
    S.res.pro = S.pro;
  } catch (e) { console.warn('Pro', e); S.pro = null; S.res.pro = null; }
  renderPro();
}
const EV = typeof PRO_STATS !== 'undefined' ? PRO_STATS : null;
const evPct = v => (v == null ? '—' : (v * 100).toFixed(1).replace('.', ',') + '%');
// evidencia histórica de cada punto del método (12 pares, miles de días) frente a un control
function evidence(id) {
  if (!EV) return null;
  const E = {
    bD: [EV.sesgo_diario.a_favor, 0.5, 'a favor del sesgo diario', 'azar'], b4: [EV.sesgo_diario.a_favor_fuerte, 0.5, 'con sesgo diario fuerte', 'azar'],
    loc: [EV.premium_descuento.buena_ubicacion, EV.premium_descuento.mala_ubicacion, 'buena ubicación', 'mala ubicación'],
    trg: [EV.velas.en_nivel, EV.velas.en_cualquier_sitio, 'vela en nivel', 'misma vela en cualquier sitio'],
    wall: [EV.confluencia.rebota, EV.confluencia.control, 'rebote en confluencia', 'zona aleatoria'],
    kz: [EV.killzones.parte_del_movimiento, EV.killzones.parte_del_tiempo, 'del movimiento diario', 'del tiempo'],
  }[id];
  if (!E) return id === 'liq' || id === 'st' ? { cls: 'no', txt: 'datos: sin ventaja propia (estudio de 109.000 estructuras)' } : id === 'rr' ? { cls: 'yes', txt: 'matemática: con R:B 2 basta acertar el 34 %' } : id === 'adr' ? { cls: 'mid', txt: `datos: solo el ${evPct(EV.adr.supera)} de los días supera su ADR` } : null;
  const d = E[0] - E[1], cls = id === 'kz' ? 'yes' : Math.abs(d) < 0.01 ? 'no' : d > 0 ? (d >= 0.03 ? 'yes' : 'mid') : 'no';
  return { cls, txt: `datos: ${evPct(E[0])} ${E[2]} frente a ${evPct(E[1])} ${E[3]}${cls === 'no' ? ' → sin ventaja' : cls === 'mid' ? ' → ventaja débil' : ''}` };
}
function renderPro() {
  const P = S.pro, el = $('#proPanel');
  $('#proScore').textContent = P ? `${P.check.score}/10` : '–';
  $('#proScore').className = P ? 'g-' + P.check.grade.replace('+', 'p') : '';
  if (!el || el.hidden || !P || !S.res) return;   // durante una carga S.res está vacío: se redibuja al terminar
  const keep = el.scrollTop; requestAnimationFrame(() => (el.scrollTop = keep));
  const K = P.check, dist = p => chart.distTxt(p, S.price || P.price, false), f = fmtP;
  const sys = S.res.meta, blocks = S.rules ? S.rules.blocks : [];
  const EVB = typeof BACKTEST_STATS !== 'undefined' && BACKTEST_STATS.evidencia ? BACKTEST_STATS.evidencia.comite : null;
  const sysTxt = K.sysYes ? `<b class="up">SÍ · ${K.side.toUpperCase()}</b> · comité ${sys.votes}/${sys.members}, probabilidad ${(sys.p * 100).toFixed(0)}%`
    : `<b class="dn">NO</b> · ${esc(blocks.length ? blocks[0].d : sys && !sys.candidate ? 'el sistema base no ve señal clara' : sys ? `comité ${sys.votes}/${sys.members} sin acuerdo` : 'sin meta-modelo')}`;
  const bias = (t, b) => `<span class="pp-b ${b ? (b.dir > 0 ? 'up' : b.dir < 0 ? 'dn' : '') : ''}">${t} ${b ? (b.dir > 0 ? '▲' : b.dir < 0 ? '▼' : '◆') : '·'}<small>${b ? b.txt : 'sin datos'}</small></span>`;
  const dr = P.dr, A = P.adr;
  const zone = (z, side) => z ? `<div class="pp-z ${side}"><b>${side === 'buy' ? '🟢 Compraría en' : '🔴 Vendería en'} ${f(z.lo)}–${f(z.hi)}</b><small>${z.members.join(' + ')} · fuerza ${z.score.toFixed(1)} · ${dist(z.mid)}</small></div>` : '';
  el.innerHTML = `
    <div class="pp-head"><b>🎓 Lectura del trader profesional</b><button id="proClose" title="Cerrar">✕</button></div>
    <div class="pp-score g-${K.grade.replace('+', 'p')}"><div class="pp-ring"><b>${K.score}</b><small>/10</small><i>${K.grade}</i></div><p>${esc(K.verdict)}</p></div>
    <div class="pp-sys"><span>Decisión del sistema <em>(la única validada con datos${EVB ? `: P(ventaja real) ${Math.round(EVB.pEdge * 100)} %, ≈ ${EVB.post >= 0 ? '+' : ''}${EVB.post.toFixed(2).replace('.', ',')} R por operación en ${EVB.n} operaciones no vistas` : ''})</em></span>${sysTxt}</div>
    <h4>Lista de comprobación · ${K.side}</h4>
    <ul class="pp-check">${K.items.map(x => { const e = evidence(x.id); return `<li class="${x.ok === true ? 'ok' : x.ok === false ? 'bad' : 'na'}"><i>${x.ok === true ? '✓' : x.ok === false ? '✕' : '·'}</i><div><b>${esc(x.name)}</b><small>${esc(x.why)}</small>${e ? `<em class="ev ${e.cls}">${esc(e.txt)}</em>` : ''}</div></li>`; }).join('')}</ul>
    <h4>Sesgo de marcos mayores</h4>
    <div class="pp-bias">${bias('Semanal', P.bias.W)}${bias('Diario', P.bias.D)}${bias('4H', P.bias.H4)}</div>
    ${dr ? `<h4>Ubicación en el rango · ${dr.pos > 0.5 ? 'premium (caro)' : 'descuento (barato)'}</h4>
    <div class="pp-range"><i style="left:${Math.max(0, Math.min(100, dr.pos * 100))}%"></i><span class="ote l" style="left:${21.4}%;width:${16.8}%"></span><span class="ote s" style="left:${61.8}%;width:${16.8}%"></span></div>
    <div class="pp-rl"><span>${f(dr.lo)}</span><span>50% ${f(dr.eq)}</span><span>${f(dr.hi)}</span></div>` : ''}
    ${A ? `<h4>Recorrido de hoy (ADR 10 días = ${chart.unitTxt(A.avg)})</h4>
    <div class="pp-adr"><i style="width:${Math.min(100, A.used * 100)}%" class="${A.used > 0.9 ? 'hot' : ''}"></i><b>${Math.round(A.used * 100)}%</b></div>
    <small class="pp-note">Techo ${f(A.hi)} (${dist(A.hi)}) · suelo ${f(A.lo)} (${dist(A.lo)}). Solo el ${evPct(EV ? EV.adr.supera : A.exceed)} de los días supera su ADR${EV ? `; tras agotarlo, el ${evPct(EV.adr.retrocede_tras_agotar)} retrocede al menos un 25 %` : ''}.</small>` : ''}
    <h4>Dónde actuaría un profesional</h4>
    ${zone(K.buyZ, 'buy')}${zone(K.sellZ, 'sell')}${!K.buyZ && !K.sellZ ? '<small class="pp-note">Sin zonas de confluencia claras cerca.</small>' : ''}
    <div class="pp-list">${P.conf.slice(0, 6).map(z => `<div><span class="${z.side > 0 ? 'dn' : 'up'}">${z.side > 0 ? '▲' : '▼'} ${f(z.mid)}</span><small>${z.members.slice(0, 3).join(' + ')}${z.members.length > 3 ? '…' : ''}</small><b>×${z.members.length} · ${dist(z.mid)}</b></div>`).join('')}</div>
    ${P.liq.length || P.pw ? `<h4>Liquidez (stops acumulados)</h4><div class="pp-list">${P.liq.map(l => `<div><span>💧 ${l.t === 'H' ? 'Máx. iguales' : 'Mín. iguales'}</span><small>${f(l.p)}</small><b>${dist(l.p)}</b></div>`).join('')}${P.pw ? `<div><span>Semana pasada</span><small>${f(P.pw.l)} – ${f(P.pw.h)}</small><b>${dist(P.pw.h)} / ${dist(P.pw.l)}</b></div>` : ''}</div>` : ''}
    ${P.piv ? `<h4>Pivotes de hoy (cierre de NY)</h4><div class="pp-piv">${['S2', 'S1', 'P', 'R1', 'R2'].map(k => `<span class="${k[0] === 'S' ? 'up' : k[0] === 'R' ? 'dn' : ''}"><b>${k}</b>${f(P.piv[k])}<small>${EV ? evPct(EV.pivotes[k]) + ' de los días' : ''}</small></span>`).join('')}</div>` : ''}
    ${P.cdl.length || P.div.length ? `<h4>Velas y divergencias recientes</h4><div class="pp-list">${P.cdl.slice(-4).reverse().map(c => `<div><span class="${c.dir > 0 ? 'up' : c.dir < 0 ? 'dn' : ''}">🕯 ${c.k}</span><small>${esc(c.at)}</small><b>hace ${P.n - 1 - c.i}</b></div>`).join('')}${P.div.map(d => `<div><span class="${d.dir > 0 ? 'up' : 'dn'}">〽 ${d.name}</span><small>RSI ${d.rA.toFixed(0)}→${d.rB.toFixed(0)}</small><b>hace ${P.n - 1 - d.b.i}</b></div>`).join('')}</div>` : ''}
    <div class="pp-kz">⏰ ${P.kz ? esc(P.kz) : 'Fuera de las killzones (Londres 02–05 h NY · Nueva York 07–10 h NY)'}</div>
    ${EV ? `<h4>Lo que dicen los datos (${EV.pares} pares · ${EV.dias.toLocaleString('es-ES')} días)</h4>
    <table class="pp-ev"><tr><th>Concepto clásico</th><th>Resultado</th><th>Control</th></tr>
      <tr><td>Rebote en confluencia</td><td>${evPct(EV.confluencia.rebota)}</td><td>${evPct(EV.confluencia.control)}</td></tr>
      <tr><td>Vela de giro en nivel</td><td>${evPct(EV.velas.en_nivel)}</td><td>${evPct(EV.velas.en_cualquier_sitio)}</td></tr>
      <tr><td>Liquidez tomada (48 velas)</td><td>${evPct(EV.liquidez.tomada_48v)}</td><td>${evPct(EV.liquidez.control_48v)}</td></tr>
      <tr><td>Comprar en descuento / vender en premium</td><td>${evPct(EV.premium_descuento.buena_ubicacion)}</td><td>${evPct(EV.premium_descuento.mala_ubicacion)}</td></tr>
      <tr><td>A favor del sesgo diario</td><td>${evPct(EV.sesgo_diario.a_favor)}</td><td>50,0%</td></tr>
      <tr><td>Movimiento en killzones</td><td>${evPct(EV.killzones.parte_del_movimiento)}</td><td>${evPct(EV.killzones.parte_del_tiempo)} del tiempo</td></tr>
      <tr><td>Pivote diario tocado</td><td>${evPct(EV.pivotes.P)}</td><td>—</td></tr>
    </table>
    <small class="pp-note">Prueba: llegar a +1 ATR antes que a −1 ATR. La mayoría de las «reglas de oro» rinden casi igual que el azar por sí solas; sirven para <b>ubicar</b> entradas y stops, no para predecir. La ventaja medible está en la decisión del sistema, que combina muchas señales y se validó en periodos no vistos.</small>` : ''}`;
  $('#proClose').onclick = () => toggleProPanel(false);
}
function toggleProPanel(on) {
  const el = $('#proPanel'); on = on == null ? el.hidden : on;
  el.hidden = !on; store.set('yah_pro_open', on); $('#proBtn').classList.toggle('on', on);
  if (on) { ['#nbPanel', '#flowPanel', '#statPanel', '#eurPanel', '#projPanel'].forEach(x => ($(x).hidden = true)); ['#nbBtn', '#flowBtn', '#statBtn', '#eurBtn', '#projBtn'].forEach(x => $(x).classList.remove('on')); }
  if (on && S.view !== 'ai') $('#viewTabs [data-view="ai"]').click();
  renderPro();
}
// alertas de precio en tus niveles (cruce entre el precio anterior y el actual)
function checkAlerts(prev, p) {
  if (!prev || !S.draw.length) return;
  let changed = false;
  S.draw.forEach(d => {
    if (d.type !== 'hline' || !d.alert) return;
    const L = d.pts[0].p;
    if ((prev < L && p >= L) || (prev > L && p <= L)) {
      d.alert = false; d.fired = Date.now(); changed = true;
      const msg = `${disp(S.sym)} cruzó ${p >= L ? '▲ al alza' : '▼ a la baja'} tu nivel ${fmtP(L)}`;
      toast('🔔 ' + msg); log('🔔 Alerta: ' + msg, 'v');
      try { const ac = new (window.AudioContext || window.webkitAudioContext)(), o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.35); } catch (e) { /* sin audio */ }
      if ('Notification' in window && Notification.permission === 'granted') try { new Notification('IA GOLD SENTINEL · alerta de precio', { body: msg }); } catch (e) { /* sin notificaciones */ }
    }
  });
  if (changed) saveDraw();
}

async function loadRec1h() {
  if (!isFx(S.sym)) { S.recToday = null; renderRecNow(); return; }
  const sym = S.sym;
  try {
    const cs = S.tf === '1h' && S.candles.length ? S.candles : sanitize(await API.klines(sym, '1h', 300)).cs;
    if (sym !== S.sym) return;   // cambió el par mientras se descargaba
    const live = cs.map(c => ({ ...c }));
    if (S.price && live.length) { const l = live[live.length - 1]; l.c = S.price; l.h = Math.max(l.h, S.price); l.l = Math.min(l.l, S.price); }
    const off = S.align && S.tf !== '1h' ? S.align.off : 0;   // mismo ajuste a TradingView que el gráfico
    if (off) live.forEach(c => { c.o += off; c.h += off; c.l += off; c.c += off; });
    const RS = typeof RECURRENT_STATS !== 'undefined' ? RECURRENT_STATS : null;
    S.recToday = Recurrent.today(live, sym, RS ? RS.per[sym] : null, RS ? RS.touch : null, Date.now());
    if (S.recToday) { RecFwd.resolve(sym, live); RecFwd.record(sym, S.recToday); }
  } catch (e) {   // un tiempo de espera agotado no es un fallo de la app: se reintenta cada minuto
    if (e.name === 'AbortError' || /abort/i.test(e.message)) log('Mapa de hoy: el servidor tardó demasiado; se reintenta en 1 min.', 'w');
    else console.warn('Rec', e);
    S.recToday = null;
  }
  renderRecNow();
  if (S.res) { S.res.rec = S.recToday; renderChart(); }
}

// Registro de verificación en vivo: cada hora guarda la probabilidad que dio el modelo a cada nivel pendiente y,
// cuando el día de Forex termina, comprueba si se tocó. Así se mide el error REAL del modelo con datos nuevos.
const RecFwd = {
  KEY: 'yah_rec_fwd', MAX: 5000,
  all() { const a = store.get(this.KEY, []); return Array.isArray(a) ? a : []; },
  save(a) { store.set(this.KEY, a.slice(-this.MAX)); },
  record(sym, T) {
    if (S.mode !== 'live') return;
    const a = this.all(), h = Math.floor(T.nyHour), seen = new Set(a.filter(x => x.s === sym && x.d === T.day).map(x => x.id + '|' + x.h));
    let n = 0;
    for (const it of T.items) {
      if (it.done || it.p == null || it.level == null || it.pend || seen.has(it.id + '|' + h)) continue;
      a.push({ s: sym, d: T.day, id: it.id, lv: it.level, up: it.level > T.price, p: +it.p.toFixed(4), h, t: Date.now() }); n++;
    }
    if (n) this.save(a);
  },
  // resuelve los días ya cerrados con las velas de 1h (las mismas, alineadas, con las que se calcularon)
  resolve(sym, cs) {
    const a = this.all(), today = Recurrent.dayKey(cs[cs.length - 1].t); let ch = 0;
    for (const x of a) {
      if (x.ok != null || x.s !== sym || x.d >= today) continue;
      const bars = cs.filter(c => Recurrent.dayKey(c.t) === x.d && c.t + 36e5 > x.t);
      if (!bars.length) { if (today - x.d > 10) { x.ok = -1; ch++; } continue; }   // sin velas para comprobarlo: se descarta
      x.ok = x.up ? (Math.max(...bars.map(c => c.h)) >= x.lv ? 1 : 0) : (Math.min(...bars.map(c => c.l)) <= x.lv ? 1 : 0); ch++;
    }
    if (ch) this.save(a);
  },
  stats() {
    const r = this.all().filter(x => x.ok === 0 || x.ok === 1); if (!r.length) return null;
    const br = r.reduce((s, x) => s + (x.p - x.ok) ** 2, 0) / r.length, B = [0, 0.2, 0.4, 0.6, 0.8].map(lo => { const b = r.filter(x => x.p >= lo && x.p < lo + 0.2 + (lo === 0.8 ? 1e-9 : 0)); return { lo, n: b.length, p: b.length ? b.reduce((s, x) => s + x.p, 0) / b.length : null, o: b.length ? b.filter(x => x.ok).length / b.length : null }; });
    return { n: r.length, days: new Set(r.map(x => x.s + x.d)).size, brier: br, pm: r.reduce((s, x) => s + x.p, 0) / r.length, om: r.filter(x => x.ok).length / r.length, bins: B, pend: this.all().filter(x => x.ok == null).length };
  },
};

function renderRecNow() {
  const el = $('#recNow'); if (!el) return;
  const RS = typeof RECURRENT_STATS !== 'undefined' ? RECURRENT_STATS : null, R = RS ? RS.per[S.sym] : null, T = S.recToday, M = RS && RS.touch;
  if (!R || !isFx(S.sym)) { el.innerHTML = '<div class="kv"><span>Disponible para Forex y metales</span></div>'; $('#recBadge').textContent = '—'; return; }
  const pc = v => (v == null ? '—' : Math.round(v * 100) + '%'), dist = p => `${Math.abs(pips(p - S.price, S.sym)).toFixed(1)} p`;
  const casi = R.tests.filter(x => x.cls.c === 'casi siempre');
  $('#recBadge').textContent = T && T.items.some(x => x.p != null) ? 'probabilidad en vivo' : `${casi.length} casi siempre`;
  let html = '';
  if (T) {
    const it = id => T.items.find(x => x.id === id), hNY = `${String(Math.floor(T.nyHour)).padStart(2, '0')}:${String(Math.floor((T.nyHour % 1) * 60)).padStart(2, '0')}`;
    html += `<div class="rec-head">Probabilidad de tocar cada nivel <b>antes del cierre de Nueva York (17:00)</b> · ahora ${hNY} NY${T.adr ? ` · ADR ${T.adr.toFixed(0)} p` : ''}</div>`;
    const bar = p => `<em class="rp"><i style="width:${Math.round((p ?? 0) * 100)}%"></i></em>`;
    const row = (x, label) => {
      if (!x) return '';
      const st = x.done ? 'done' : x.pend ? '' : 'pend', where = x.level == null ? '' : `${fmtP(x.level)} · ${x.done ? 'tocado ✓' : `a ${dist(x.level)} ${x.level > S.price ? '↑' : '↓'}`}`;
      const sub = x.done ? 'Ya ocurrió hoy.' : x.pend ? 'El rango asiático se cierra a las 07:00 UTC.' : x.p == null ? '' : `${pc(x.p)} de tocarlo hoy${x.hist != null ? ` · media de un día cualquiera ${pc(x.hist)}` : ''}`;
      return `<div class="rn ${st}"><i>${x.done ? '✓' : x.pend ? '·' : pc(x.p)}</i><div><b>${label || x.name}${where ? ` <small>${where}</small>` : ''}</b><span>${sub}</span>${!x.done && x.p != null ? bar(x.p) : ''}</div></div>`;
    };
    const pdh = it('pdh'), pdl = it('pdl'), ah = it('asiaH'), al = it('asiaL');
    if (pdh && pdl) html += `<div class="rn combo ${pdh.done || pdl.done ? 'done' : 'pend'}"><i>${pdh.done || pdl.done ? '✓' : pc(T.combo.pdhl)}</i><div><b>Máximo O mínimo de ayer</b><span>${pdh.done || pdl.done ? 'Cumplido hoy.' : `${pc(T.combo.pdhl)} de que se toque alguno hoy (cálculo conjunto, no suma)`}</span></div></div>`;
    html += row(pdh) + row(pdl) + row(it('pp')) + row(it('pmid'));
    if (ah && al) {
      if (T.asia && T.asia.done && !ah.done && !al.done) html += `<div class="rn combo pend"><i>${pc(T.combo.asia)}</i><div><b>Romper el rango asiático</b><span>${pc(T.combo.asia)} de que se rompa por algún lado hoy · ${fmtP(al.level)} – ${fmtP(ah.level)}</span></div></div>`;
      html += row(ah, 'Romper el máximo asiático') + row(al, 'Romper el mínimo asiático');
    }
    const iy = it('insideY'); if (iy) html += `<div class="rn ${iy.done ? 'done' : 'pend'}"><i>${iy.done ? '✓' : '·'}</i><div><b>Ayer fue día interno</b><span>${iy.done ? 'Su rango ya se rompió hoy.' : `${pc(iy.hist)} de las veces se rompe al día siguiente`}</span></div></div>`;
    html += row(it('open')) + row(it('rndU')) + row(it('rndD'));
    if (T.adr) html += `<div class="adr"><div class="kv"><span>Rango de hoy / ADR de ${(M && M.adrN) || 10} días (${T.adr.toFixed(0)} p)</span><b>${T.rangeP.toFixed(0)} p · ${pc(T.used)}</b></div><div class="adr-bar"><i style="width:${Math.min(100, T.used * 66.7)}%"></i><em style="left:66.7%"></em></div></div>`;
    if (M && M.pruebaAjustada) html += `<small class="mut rec-cal">Modelo de 12 pares (${M.muestras.toLocaleString('es-ES')} horas). En ${M.prueba.n.toLocaleString('es-ES')} casos nunca vistos, cuando dice X % ocurre X % ± ${(M.pruebaAjustada.ece * 100).toFixed(1).replace('.', ',')} puntos (${M.pruebaAjustada.calib.filter((b, i) => i % 3 === 0).map(b => `${Math.round(b.pred * 100)}→${Math.round(b.real * 100)} %`).join(', ')}).</small>`;
  }
  // verificación en vivo con días nuevos
  const F = RecFwd.stats();
  html += `<div class="sub">Verificación en vivo (días nuevos, no usados para entrenar)</div>` + (F ? `<div class="kv"><span>${F.n} predicciones · ${F.days} días resueltos${F.pend ? ` · ${F.pend} pendientes` : ''}</span><b>dijo ${pc(F.pm)} · ocurrió ${pc(F.om)}</b></div>
    <div class="kv"><span>Error (Brier, menor = mejor) · en el laboratorio ${M ? M.pruebaAjustada.brier.toFixed(3).replace('.', ',') : '—'}</span><b>${F.brier.toFixed(3).replace('.', ',')}</b></div>
    <div class="rec-bins">${F.bins.filter(b => b.n).map(b => `<span>${Math.round(b.lo * 100)}–${Math.round(b.lo * 100) + 20} %<b>${pc(b.o)}</b><small>${b.n}</small></span>`).join('')}</div>
    ${F.n < 300 ? '<small class="mut">Aún pocos datos: la comparación es fiable a partir de unas 300 predicciones (≈ 2 semanas con la app abierta).</small>' : ''}` : '<small class="mut">Se van guardando las probabilidades de cada hora; al cerrar cada día de Forex se comprueba si acertaron.</small>');
  // perfil horario
  if (R.profile) {
    const mx = Math.max(...R.profile.map(p => p.rng)), hNow = new Date().getUTCHours();
    const topHi = R.profile.slice().sort((a, b) => b.pHi + b.pLo - a.pHi - a.pLo).slice(0, 3).map(p => `${String(p.h).padStart(2, '0')}h`).join(', ');
    html += `<div class="sub">Volatilidad media por hora (UTC)</div>
      <div class="hprof">${R.profile.map(p => `<i class="${p.h === hNow ? 'now' : ''}" style="height:${(p.rng / mx) * 100}%" title="${String(p.h).padStart(2, '0')}:00 UTC · ${p.rng.toFixed(1)} pips · máximo del día ${(p.pHi * 100).toFixed(0)}% · mínimo ${(p.pLo * 100).toFixed(0)}%"></i>`).join('')}</div>
      <div class="hprof-x"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
      <small class="mut">Horas en que más se forman el máximo o el mínimo del día: ${topHi} UTC.</small>`;
  }
  html += `<div class="sub">Se cumple casi siempre en ${disp(S.sym)}</div>` + casi.map(x => `<div class="rc"><b>${pc(x.p)}</b><span>${x.name}</span><small>al azar ${pc(x.azar)} · ${x.cls.origen === 'matemática' ? 'lo da la volatilidad, no el mercado' : esc(x.cls.origen || '')} · reciente ${pc(x.pTe)}</small></div>`).join('');
  html += `<div class="rec-warn">Estos % dicen <b>dónde y cuándo</b> suele llegar el precio, no hacia qué lado. Comparados con un mercado de dirección aleatoria y la misma volatilidad, salen casi iguales: son consecuencia de cuánto se mueve el precio, no de una «memoria» del mercado. Por eso se usan para objetivos y stops, no para adivinar la dirección.</div>`;
  el.innerHTML = html;
}
function renderRecLab() {
  if (typeof RECURRENT_STATS === 'undefined') return;
  const RS = RECURRENT_STATS, R = RS.per[S.sym], SM = RS.summary, pc = v => (v == null ? '—' : (v * 100).toFixed(1).replace('.', ',') + '%'), sg = v => (v == null ? '—' : (v >= 0 ? '+' : '') + (v * 100).toFixed(1).replace('.', ','));
  if (!R) { $('#recTbl').innerHTML = '<tr><td class="empty">Disponible para Forex y metales</td></tr>'; $('#recSum').innerHTML = ''; $('#recNote').innerHTML = ''; return; }
  $('#recTbl').innerHTML = `<tr><th>${disp(S.sym)} · patrón</th><th>Días</th><th>Ocurre</th><th>Al azar</th><th>Dif.</th><th>Reciente</th><th>IC 95%</th><th>Clase</th><th>Origen</th></tr>` +
    R.tests.slice().sort((a, b) => b.p - a.p).map(t => `<tr title="${esc(t.desc)}"><td>${t.name}</td><td>${t.n}</td><td><b>${pc(t.p)}</b></td><td>${t.kind === 'dir' ? '50,0%' : pc(t.azar)}</td><td class="${t.cls.origen && t.cls.origen.startsWith('mercado') ? 'up' : ''}">${sg(t.p - (t.kind === 'dir' ? 0.5 : t.azar))}</td><td>${pc(t.pTe)}</td><td>${(t.ci[0] * 100).toFixed(0)}–${(t.ci[1] * 100).toFixed(0)}%</td><td><b class="${t.cls.cls}">${t.cls.c}</b></td><td>${t.cls.origen ? esc(t.cls.origen) : '—'}</td></tr>`).join('');
  $('#recSum').innerHTML = `<tr><th>Patrón (12 activos)</th><th>Real</th><th>Al azar</th><th>Casi siempre</th><th>Del mercado</th></tr>` +
    Object.values(SM).sort((a, b) => b.mean - a.mean).map(x => `<tr><td>${x.name}</td><td><b>${pc(x.mean)}</b></td><td>${x.kind === 'dir' ? '50,0%' : pc(x.azar)}</td><td>${x.kind === 'struct' ? `${x.casi}/${x.n}` : '—'}</td><td>${x.kind === 'dir' ? `${x.sig}/${x.n} con sesgo` : `${x.mercado}/${x.n}`}</td></tr>`).join('');
  const M = RS.touch;
  $('#recNote').innerHTML = `Laboratorio v2: <b>${R.nDays}</b> días de Forex (17:00 NY) de ${disp(S.sym)} con velas de 1h (${R.desde} → ${R.hasta}). «Al azar» = las mismas velas con la dirección elegida al azar (${RS.sims} simulaciones): misma volatilidad, sin memoria. Un patrón solo es «del mercado» si difiere del azar con Bonferroni (${RS.nTests} pruebas) en los dos tramos. «Reciente» = último 30 % del tiempo.
    <b>Conclusión: ningún patrón clásico supera al azar: sus % altos los produce la propia volatilidad.</b> Lo útil es el <b>modelo de toque</b> del Mapa de hoy: con la distancia en ADR y la hora de NY acierta su probabilidad con ${(M.pruebaAjustada.ece * 100).toFixed(1).replace('.', ',')} puntos de error en ${M.prueba.n.toLocaleString('es-ES')} casos nunca vistos (${(M.pruebaAjustada.mejora * 100).toFixed(0)} % mejor que dar siempre la misma cifra). Los niveles clásicos no «atraen» al precio más que un nivel cualquiera a la misma distancia; el rango asiático incluso frena un poco su ruptura (corregido en el modelo).`;
}

// ================= SIMULADOR DE CARTERA =================
function renderPortfolio() {
  if (typeof PORTFOLIO === 'undefined') { $('#pfNote').textContent = 'Ejecuta node herramientas/cartera.js para generar la simulación.'; return; }
  const V = PORTFOLIO.variants, keys = Object.keys(V);
  S.pfVar = S.pfVar && V[S.pfVar] ? S.pfVar : (V.precision ? 'precision' : keys[0]);
  $('#pfVar').innerHTML = keys.map(k => `<button data-v="${k}" class="${k === S.pfVar ? 'on' : ''}">${V[k].name}</button>`).join('');
  $('#pfVar').onclick = e => { const k = e.target.dataset.v; if (k) { S.pfVar = k; renderPortfolio(); } };
  const P = V[S.pfVar], pc = v => (v * 100).toFixed(1) + '%';
  const m = (l, v, c = '') => `<div class="metric"><span>${l}</span><b class="${c}">${v}</b></div>`;
  $('#pfMetrics').innerHTML =
    m('Capital final (desde 10.000 $)', '$' + P.final.toLocaleString('es-ES', { maximumFractionDigits: 0 }), P.ret >= 0 ? 'up' : 'dn') +
    m('Resultado', (P.ret >= 0 ? '+' : '') + pc(P.ret), P.ret >= 0 ? 'up' : 'dn') +
    m('Peor caída', '−' + pc(P.maxDD), P.maxDD > 0.1 ? 'dn' : '') +
    m('Operaciones', `${P.n} en ${P.days} días`) +
    m('Ganan / a cero / pierden 1R', `${pc(P.win)} · ${pc(P.scratch)} · ${pc(P.fullLoss)}`) +
    m('Profit factor', P.pf ? P.pf.toFixed(2) : '—', P.pf >= 1 ? 'up' : 'dn') +
    m('R medio por operación', (P.avgR >= 0 ? '+' : '') + P.avgR.toFixed(2) + ' R', P.avgR > 0 ? 'up' : 'dn') +
    m('Freno de caída', P.ddLock ? '⚠ se activó' : 'no se activó', P.ddLock ? 'dn' : 'up');
  $('#pfMonths').innerHTML = P.months.map(x => `<span class="pm ${x.ret >= 0 ? 'up' : 'dn'}" style="--a:${Math.min(1, Math.abs(x.ret) * 8).toFixed(2)}" title="${x.n} operaciones"><small>${x.m}</small><b>${x.ret >= 0 ? '+' : ''}${(x.ret * 100).toFixed(1)}%</b></span>`).join('');
  $('#pfSkip').innerHTML = Object.entries(P.skipped).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span>${k}: <b>${v}</b></span>`).join('') || '<span>Ninguna</span>';
  $('#pfTrades').innerHTML = '<tr><th>Cierre</th><th>Par</th><th>TF</th><th>Lado</th><th>Prob.</th><th>R</th><th>PnL $</th></tr>' + P.trades.slice(0, 25).map(t => `<tr><td>${new Date(t.t1).toLocaleDateString('es-ES')}</td><td>${disp(t.sym)}</td><td>${t.tf}</td><td><span class="tag ${t.dir > 0 ? 'long' : 'short'}">${t.dir > 0 ? 'COMPRA' : 'VENTA'}</span></td><td>${(t.p * 100).toFixed(0)}%</td><td class="${t.R > 0.1 ? 'up' : t.R < -0.5 ? 'dn' : ''}">${t.R >= 0 ? '+' : ''}${t.R.toFixed(2)}</td><td class="${t.pnl >= 0 ? 'up' : 'dn'}">${t.pnl.toFixed(0)}</td></tr>`).join('');
  $('#pfNote').innerHTML = `Simulación del sistema completo en el <b>último 20% del tiempo de cada serie</b> (nunca usado para entrenar): señales del meta-modelo en 12 pares × 6 temporalidades, en orden cronológico, con riesgo del 1% por operación, máximo 3 posiciones, sin exposición duplicada por divisa, límite diario del 3%, freno al −10% y pausa tras 3 pérdidas. Coste conservador de 0.05 R por operación. Modelo del ${new Date(PORTFOLIO.modelTrainedAt).toLocaleDateString('es-ES')}. <b>Advertencias:</b> los tramos no vistos de las series diarias abarcan unos 2 años, y los de las intradía son meses recientes; «Sin 4H» se eligió después de ver que el 4H no tenía ventaja, así que es optimista; un resultado pasado no garantiza el futuro.`;
  drawPortfolio(P);
}
function drawPortfolio(P) {
  const cv = $('#pfCanvas'); if (!cv || !cv.offsetParent) return;
  const r = cv.parentElement.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  cv.width = r.width * dpr; cv.height = r.height * dpr;
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = r.width, H = r.height, pad = 10, C = P.curve; if (C.length < 2) return;
  const t0 = C[0].t, t1 = C[C.length - 1].t, lo = Math.min(...C.map(c => c.eq), 10000), hi = Math.max(...C.map(c => c.eq));
  const x = t => pad + ((t - t0) / (t1 - t0 || 1)) * (W - pad * 2), y = v => pad + 16 + ((hi - v) / (hi - lo || 1)) * (H - pad * 2 - 16);
  g.clearRect(0, 0, W, H);
  g.strokeStyle = 'rgba(154,116,121,.3)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(pad, y(10000)); g.lineTo(W - pad, y(10000)); g.stroke(); g.setLineDash([]);
  let peak = C[0].eq;
  g.fillStyle = 'rgba(255,61,113,.12)';
  C.forEach((c, k) => { peak = Math.max(peak, c.eq); if (k && c.eq < peak) g.fillRect(x(C[k - 1].t), y(peak), Math.max(1, x(c.t) - x(C[k - 1].t)), y(c.eq) - y(peak)); });
  const col = P.ret >= 0 ? '0,214,143' : '255,61,113';
  g.beginPath(); C.forEach((c, k) => (k ? g.lineTo(x(c.t), y(c.eq)) : g.moveTo(x(c.t), y(c.eq))));
  g.strokeStyle = `rgb(${col})`; g.lineWidth = 2; g.stroke();
  g.lineTo(x(t1), H); g.lineTo(x(t0), H); g.closePath();
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, `rgba(${col},.25)`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fill();
  g.font = '10px Inter'; g.fillStyle = `rgb(${col})`; g.fillText(`● Capital (${new Date(t0).toLocaleDateString('es-ES')} → ${new Date(t1).toLocaleDateString('es-ES')})`, pad, 12);
  g.fillStyle = '#ff3d71'; g.fillText('■ caídas desde el máximo', pad + 260, 12);
}

// ================= REENTRENAMIENTO =================
const Retrain = {
  t: null,
  init() {
    $('#retrainBtn').onclick = () => this.start();
    $('#rtClose').onclick = () => ($('#rtModal').hidden = true);
  },
  async start() {
    const st = await (await fetch('/api/retrain/status')).json().catch(() => null);
    if (!st || !st.running) {
      if (!confirm('Se descargarán datos nuevos y se reentrenarán todos los modelos (2–5 minutos). Se guarda una copia de los actuales por si quieres volver atrás. ¿Continuar?')) return;
      const r = await fetch('/api/retrain', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (!r.ok && r.status !== 409) return toast('No se pudo iniciar el reentrenamiento');
      log('🔄 Reentrenamiento iniciado.', 'k');
    }
    $('#rtModal').hidden = false;
    this.poll();
  },
  async poll() {
    clearTimeout(this.t);
    let st;
    try { st = await (await fetch('/api/retrain/status')).json(); } catch (e) { this.t = setTimeout(() => this.poll(), 2000); return; }
    const ic = { pending: '○', running: '◌', ok: '✓', error: '✕' };
    $('#rtSteps').innerHTML = st.steps.map(x => `<div class="rt-step ${x.state}"><i>${ic[x.state]}</i>${x.name}</div>`).join('');
    $('#rtLog').textContent = st.log.slice(-12).join('\n');
    const acts = $('#rtActions');
    if (st.running) { acts.innerHTML = '<span class="mut">Trabajando… puedes cerrar esta ventana, sigue en segundo plano.</span>'; this.t = setTimeout(() => this.poll(), 1500); return; }
    if (st.error) {
      $('#rtCmp').innerHTML = `<div class="rt-err">✕ ${esc(st.error)}. Los modelos anteriores siguen intactos si el fallo fue antes del entrenamiento; si no, puedes restaurarlos.</div>`;
    } else if (st.compare) {
      const o = st.compare.old, n = st.compare.new, f = (x, k, d = 2) => (x && x[k] != null ? (k === 'win' ? (x[k] * 100).toFixed(1) + '%' : x[k].toFixed(d)) : '—');
      const worse = o && n && ((n.pf != null && o.pf != null && n.pf < o.pf * 0.9) || (n.precPf != null && o.precPf != null && n.precPf < o.precPf * 0.8) || (n.precPf != null && n.precPf < 1));
      $('#rtCmp').innerHTML = `<table class="tbl"><tr><th>Meta-modelo · prueba no vista</th><th>Anterior</th><th>Nuevo</th></tr>
        <tr><td>Operaciones</td><td>${o ? o.n : '—'}</td><td>${n ? n.n : '—'}</td></tr>
        <tr><td>Acierto</td><td>${f(o, 'win')}</td><td>${f(n, 'win')}</td></tr>
        <tr><td>Profit factor</td><td>${f(o, 'pf')}</td><td class="${worse ? 'dn' : 'up'}">${f(n, 'pf')}</td></tr>
        <tr><td>R medio</td><td>${f(o, 'R', 3)}</td><td>${f(n, 'R', 3)}</td></tr>
        <tr><td>★ Alta precisión · operaciones</td><td>${o ? o.precN : '—'}</td><td>${n ? n.precN : '—'}</td></tr>
        <tr><td>★ Alta precisión · acierto</td><td>${o && o.precWin != null ? (o.precWin * 100).toFixed(1) + '%' : '—'}</td><td>${n && n.precWin != null ? (n.precWin * 100).toFixed(1) + '%' : '—'}</td></tr>
        <tr><td>★ Alta precisión · profit factor</td><td>${f(o, 'precPf')}</td><td class="${n && n.precPf < 1 ? 'dn' : 'up'}">${f(n, 'precPf')}</td></tr></table>
        ${worse ? '<div class="rt-err">⚠ El modelo nuevo rinde peor en su prueba (general o alta precisión). Recomendado: restaurar el anterior.</div>' : '<div class="rt-ok">✓ Modelos actualizados con los datos más recientes.</div>'}`;
    }
    acts.innerHTML = `<button class="btn ghost" id="rtRestore">Restaurar modelos anteriores</button><button class="btn acc" id="rtReload">Recargar para usar los nuevos</button>`;
    $('#rtReload').onclick = () => location.reload();
    $('#rtRestore').onclick = async () => {
      if (!confirm('¿Volver a los modelos que había antes de reentrenar?')) return;
      const r = await (await fetch('/api/retrain/restore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
      toast(`Restaurados: ${(r.restored || []).length} archivos`); setTimeout(() => location.reload(), 800);
    };
  },
};

// ================= CONTEXTO MACRO Y COT =================
async function loadCOT() {
  try { S.cot = AI.cotPrep(await API.fetchJSON('/api/cot', 40000)); } catch (e) { S.cot = null; }
  renderMacroCtx();
}
function renderMacroCtx() {
  const el = $('#macroCtx'); if (!el) return;
  if (!isFx(S.sym)) { el.innerHTML = '<div class="kv"><span>Disponible para Forex y metales</span></div>'; return; }
  const P = S.macroP[S.tf], T = S.closed && S.closed.length ? S.closed[S.closed.length - 1].t : Date.now();
  const lbl = { DXY: 'Índice dólar (DXY)', US10Y: 'Bono 10 años EE. UU.', SPX: 'S&P 500', VIX: 'VIX (miedo)', OIL: 'Petróleo' };
  const fx = P ? AI.macroFeatures(S.sym, T, 1, P) : null, eff = { DXY: fx && fx[0], US10Y: fx && fx[2], SPX: fx && fx[3], VIX: fx && fx[4], OIL: fx && fx[5] };
  let up = 0, dn = 0;
  const rows = MACRO.map(k => {
    const s = P && P[k]; if (!s) return `<div class="mc-row"><span>${lbl[k]}</span><b class="mut">sin datos</b></div>`;
    const j = s.c.length - 1, ch = s.diff ? s.c[j] - s.c[Math.max(0, j - 5)] : (s.c[j] / s.c[Math.max(0, j - 5)] - 1) * 100, e = eff[k] || 0;
    if (e > 0.5) up++; else if (e < -0.5) dn++;
    const tag = Math.abs(e) <= 0.5 ? '<i class="mut">neutral</i>' : e > 0 ? '<i class="up">favorece ▲</i>' : '<i class="dn">favorece ▼</i>';
    return `<div class="mc-row"><span>${lbl[k]}</span><b class="mono">${s.c[j].toFixed(k === 'US10Y' || k === 'VIX' ? 2 : 2)}</b><small class="${ch >= 0 ? 'up' : 'dn'}">${ch >= 0 ? '+' : ''}${ch.toFixed(2)}${s.diff ? '' : '%'} (5 velas)</small>${tag}</div>`;
  }).join('');
  let cot = '';
  if (S.cot) {
    const zs = cur => { const c = S.cot[cur]; return c ? c.z[c.z.length - 1] : null; };
    const b = S.sym.slice(0, 3), q = S.sym.slice(3), zb = zs(b), zq = zs(q);
    const word = z => (z == null ? '—' : z >= 1.5 ? 'muy largos' : z >= 0.5 ? 'largos' : z <= -1.5 ? 'muy cortos' : z <= -0.5 ? 'cortos' : 'neutros');
    cot = `<div class="sub">Especuladores (COT, semanal)</div>
      <div class="mc-row"><span>${b}</span><b class="mono">${zb != null ? (zb >= 0 ? '+' : '') + zb.toFixed(1) + 'σ' : '—'}</b><small>${word(zb)}</small></div>
      <div class="mc-row"><span>${q}</span><b class="mono">${zq != null ? (zq >= 0 ? '+' : '') + zq.toFixed(1) + 'σ' : '—'}</b><small>${word(zq)}</small></div>
      <small class="mut">σ = cuánto se aparta su posición neta de su media de 3 años. Posiciones muy extremas a veces anticipan giros.</small>`;
  }
  $('#mcBadge').textContent = P ? `${up} ▲ · ${dn} ▼` : '—';
  el.innerHTML = (P ? rows : '<div class="kv"><span>Cargando intermercado…</span></div>') + cot +
    '<div class="rec-warn">Medido en 4 tramos: el intermercado y el COT suben algo la ventaja por operación dentro del comité, pero por sí solos no predicen la dirección.</div>';
}

// ================= META-MODELO =================
function renderMeta(r) {
  const el = $('#metaPanel'); if (!el) return;
  if (typeof META_MODEL === 'undefined') { el.innerHTML = '<div class="kv"><span>No entrenado (node herramientas/entrenar_meta.js)</span></div>'; return; }
  const M = META_MODEL, m = r.meta, T = M.test, tfS = M.byTf[S.tf];
  $('#metaBadge').textContent = `${M.signals.toLocaleString('es-ES')} señales`;
  const pc = v => (v * 100).toFixed(1) + '%';
  el.innerHTML = `
    ${m ? `<div class="meta-now ${m.pass ? 'ok' : 'no'}"><span>${m.candidate ? (m.pass ? 'Señal APROBADA' : 'Señal RECHAZADA') : 'Sin señal candidata'}${m.precision ? ' · ★ con intermercado' : ''}</span>
      <b>${m.p != null ? pc(m.p) : '—'}</b><small>probabilidad de llegar al objetivo antes que al stop · umbral ${pc(m.thr)}${m.members > 1 ? ` · comité ${m.votes}/${m.members} a favor (consenso ≥ ${M.cons})` : ''}</small>
      ${m.precWanted && !m.precision ? '<small class="warn">Modo precisión sin datos intermercado: usando el comité normal</small>' : ''}</div>`
      : `<div class="kv"><span>Solo para Forex y metales</span></div>`}
    <div class="sub">Validación en datos nunca vistos (último 20% del tiempo)</div>
    <div class="kv"><span>Todas las señales</span><b>${T.base.n} · ${pc(T.base.win)} · PF ${T.base.pf.toFixed(2)}</b></div>
    <div class="kv"><span>Filtradas por el meta-modelo</span><b class="up">${T.meta.n} · ${pc(T.meta.win)} · PF ${T.meta.pf.toFixed(2)}</b></div>
    <div class="kv"><span>Pérdidas completas</span><b>${pc(T.base.fullLoss)} → ${pc(T.meta.fullLoss)}</b></div>
    ${M.precTest ? `<div class="kv"><span>★ Alta precisión (comité + intermercado)</span><b class="up">${M.precTest.n} · ${pc(M.precTest.win)} · PF ${M.precTest.pf.toFixed(2)}</b></div>` : ''}
    ${typeof VALIDATION !== 'undefined' ? `<div class="kv"><span>Walk-forward (4 tramos no vistos)</span><b class="up">comité ${VALIDATION.summary.D.pos}/4 · R ${VALIDATION.summary.D.R >= 0 ? '+' : ''}${VALIDATION.summary.D.R.toFixed(2)} · ★ ${VALIDATION.summary.C.pos}/4 · R ${VALIDATION.summary.C.R >= 0 ? '+' : ''}${VALIDATION.summary.C.R.toFixed(2)}</b></div>
      <div class="wf-tf">${Object.entries(VALIDATION.perTf).map(([t, v]) => `<span class="${v.pos >= 3 ? 'up' : v.pos <= 1 ? 'dn' : 'warn'} ${t === S.tf ? 'cur' : ''}" title="R por tramo: ${v.R.join(' / ')}">${TF_LABEL[t]} ${v.pos}/4</span>`).join('')}</div>` : ''}
    ${tfS ? `<div class="kv"><span>En ${S.tf} (no vistas)</span><b class="${tfS.R > 0 ? 'up' : 'dn'}">${tfS.n} ops · R medio ${tfS.R >= 0 ? '+' : ''}${tfS.R.toFixed(2)}</b></div>` : ''}
    <div class="kv"><span>Entrenado</span><b>${new Date(M.trainedAt).toLocaleDateString('es-ES')} · ${M.series} series</b></div>`;
}

// ================= REGLAS DE MERCADO =================
function renderRules() {
  const R = S.rules; if (!R) return;
  const icon = { ok: '✓', warn: '!', block: '✕', info: 'i' };
  const order = { block: 0, warn: 1, info: 2, ok: 3 };
  $('#rulesSum').textContent = `${R.ok}/${R.list.length} OK${R.blocks.length ? ` · ${R.blocks.length} bloqueo` : ''}${R.warns.length ? ` · ${R.warns.length} aviso` : ''}`;
  $('#rulesSum').className = 'badge mono ' + (R.blocks.length ? 'dn' : R.warns.length ? 'warn' : 'up');
  $('#rules').innerHTML = R.list.slice().sort((a, b) => order[a.st] - order[b.st]).map(x =>
    `<div class="rule ${x.st}"><i>${icon[x.st]}</i><div><b>${x.n}</b><span>${esc(x.d)}</span></div></div>`).join('');
  const st = $('#sigState'); if (!st) return;
  st.hidden = !(R.blocks.length || R.sig.filtered);
  st.textContent = R.blocks.length ? `⛔ ${R.blocks[0].n}: ${R.blocks[0].d}` : `Filtrada por ${R.warns.length} avisos (señal original: ${S.res.raw.sig.t})`;
}

// ================= CALENDARIO ECONÓMICO =================
async function loadCalendar() {
  try { S.calendar = await API.calendar(); }
  catch (e) { if (!S.calendar) log('Calendario económico no disponible (sin conexión al proveedor).', 'w'); }
  renderCalendar();
  if (S.res) renderAI();
}

function renderCalendar() {
  const el = $('#cal'); if (!el) return;
  if (!S.calendar) { el.innerHTML = '<div class="cal-empty">Calendario no disponible</div>'; return; }
  const curs = isFx(S.sym) ? [S.sym.slice(0, 3), S.sym.slice(3)] : ['USD'];
  const now = Date.now();
  const evs = S.calendar.filter(e => e.t > now - 2 * 3600e3 && (curs.includes(e.cur) || (e.impact === 'High' && e.cur === 'USD')) && e.impact !== 'Holiday' && e.impact !== 'Non-Economic')
    .filter(e => e.impact === 'High' || e.impact === 'Medium').slice(0, 9);
  $('#calCur').textContent = curs.join(' · ');
  el.innerHTML = evs.length ? evs.map(e => {
    const d = new Date(e.t), past = e.t < now, mins = Math.round((e.t - now) / 60e3);
    const when = past ? 'pasado' : mins < 60 ? `en ${mins} min` : d.toLocaleString('es-ES', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    return `<div class="cal-row ${past ? 'past' : ''} ${e.impact === 'High' ? 'high' : 'med'}">
      <span class="cal-imp"></span><span class="cal-cur mono">${esc(e.cur)}</span>
      <span class="cal-t">${esc(e.title)}<small>${e.forecast ? 'Prev. ' + esc(e.forecast) : ''}${e.previous ? ' · Ant. ' + esc(e.previous) : ''}</small></span>
      <span class="cal-when mono">${when}</span></div>`;
  }).join('') : '<div class="cal-empty">Sin eventos relevantes esta semana</div>';
}

// ================= SESIONES / LOTAJE =================
function renderSessions() {
  const s = AI.sessions();
  $('#sessLiq').textContent = s.liq;
  $('#sessLiq').style.color = s.weekend ? 'var(--warn)' : /MÁXIMA|ALTA/.test(s.liq) ? 'var(--up)' : 'var(--mut)';
  const bar = (a, b) => (a < b ? [[a, b]] : [[a, 24], [0, b]]);
  const toLocal = h => { const d = new Date(); d.setUTCHours(h, 0, 0, 0); return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); };
  $('#sess').innerHTML = s.list.map(x => `
    <div class="sess-row ${x.on ? 'on' : ''}">
      <span class="sess-n"><i style="background:${x.c}"></i>${x.n}</span>
      <div class="sess-track">${bar(x.a, x.b).map(([a, b]) => `<i style="left:${(a / 24) * 100}%;width:${((b - a) / 24) * 100}%;background:${x.c}"></i>`).join('')}<b style="left:${(s.h / 24) * 100}%"></b></div>
      <span class="sess-t mono">${toLocal(x.a)}–${toLocal(x.b)}</span>
    </div>`).join('') + '<div class="sess-note">Horario en tu hora local · con el horario de verano de cada plaza</div>';
}

// valor en USD de 1 unidad de la divisa cotizada / base
// última cotización real conocida de cada par (se guarda para no recurrir a valores fijos antiguos al convertir a USD)
const LastPx = { m: (() => { try { return store.get('yah_lastpx', {}) || {}; } catch (e) { return {}; } })(), t: 0,
  set(sym, p) { if (Number.isFinite(p) && p > 0) { this.m[sym] = p; if (Date.now() - this.t > 60e3) { this.t = Date.now(); store.set('yah_lastpx', this.m); } } } };
function quoteUSD(sym) {
  if (!isFx(sym)) return 1;
  const q = sym.slice(3), px = s => S.tick[s]?.p || (s === S.sym ? S.price : null) || S.tvq[s]?.live || LastPx.m[s] || null;
  if (q === 'USD') return 1;
  if (q === 'JPY') return 1 / (px('USDJPY') || 156);
  if (q === 'GBP') return px('GBPUSD') || 1.33;
  if (q === 'CHF') return 1 / (px('USDCHF') || 0.8);
  if (q === 'CAD') return 1 / (px('USDCAD') || 1.38);
  return 1;
}
function baseUSD(sym, price) {
  if (!isFx(sym)) return price;
  const b = sym.slice(0, 3);
  if (b === 'USD') return 1;
  return price * quoteUSD(sym);
}

function renderCalc() {
  if (!isFx(S.sym)) return;
  const bal = +$('#cBal').value, risk = +$('#cRisk').value / 100, stop = +$('#cStop').value, inst = INST[S.sym];
  const pipValLot = inst.pip * inst.contract * quoteUSD(S.sym);
  const riskUSD = bal * risk, lots = stop > 0 ? riskUSD / (stop * pipValLot) : 0;
  const notional = lots * inst.contract * baseUSD(S.sym, S.price || 1);
  $('#calcOut').innerHTML = `
    <div><span>Tamaño</span><b class="acc">${lots.toFixed(2)} lotes</b></div>
    <div><span>Riesgo</span><b class="dn">$${riskUSD.toFixed(2)}</b></div>
    <div><span>Valor del pip (1 lote)</span><b>$${pipValLot.toFixed(2)}</b></div>
    <div><span>Nocional</span><b>$${fmtN(notional)}</b></div>
    <div><span>Apalanc. efectivo</span><b>${(notional / bal).toFixed(1)}x</b></div>
    <div><span>Beneficio en TP1</span><b class="up">$${S.res ? (Math.abs(pips(S.res.lv.tp1 - S.res.lv.entry, S.sym)) * pipValLot * lots).toFixed(2) : '—'}</b></div>`;
}

// ================= BACKTEST UI =================
function renderBacktest() {
  const b = S.bt; if (!b) return;
  const m = (l, v, c = '') => `<div class="metric"><span>${l}</span><b class="${c}">${v}</b></div>`;
  const o = b.oos;
  $('#btMetrics').innerHTML =
    m('Fuera de muestra · ops', o.n) +
    m('Fuera de muestra · acierto', (o.winRate * 100).toFixed(1) + '%', o.avgR > 0 ? 'up' : 'dn') +
    m('Fuera de muestra · PF', isFinite(o.pf) ? o.pf.toFixed(2) : '∞', o.pf >= 1 ? 'up' : 'dn') +
    m('Fuera de muestra · R medio', (o.avgR >= 0 ? '+' : '') + o.avgR.toFixed(2) + ' R', o.avgR > 0 ? 'up' : 'dn') +
    m('Retorno estrategia', pct(b.ret), b.ret >= 0 ? 'up' : 'dn') +
    m('Comprar y mantener', pct(b.bh), b.bh >= 0 ? 'up' : 'dn') +
    m('Operaciones', b.trades.length) +
    m('Tasa de acierto', (b.winRate * 100).toFixed(1) + '%', b.winRate >= 0.5 ? 'up' : '') +
    m('Profit factor', isFinite(b.pf) ? b.pf.toFixed(2) : '∞', b.pf >= 1 ? 'up' : 'dn') +
    m('Drawdown máx.', '-' + (b.mdd * 100).toFixed(2) + '%', 'dn') +
    m('Sharpe anual.', b.sharpe.toFixed(2), b.sharpe >= 0 ? 'up' : 'dn') +
    m('R medio (total)', (b.avgR >= 0 ? '+' : '') + b.avgR.toFixed(2) + ' R');
  const cut = typeof META_MODEL !== 'undefined' && META_MODEL.cuts ? META_MODEL.cuts[`${S.sym}_${S.tf}`] : null;
  const cs0 = S.closed || S.candles, unseen = cut ? b.trades.filter(t => cs0[t.i] && cs0[t.i].t >= cut) : null;
  const metaTxt = S.res.meta ? (unseen ? `Meta-modelo activo: ${unseen.length} de ${b.trades.length} operaciones son posteriores a su entrenamiento (${unseen.filter(t => t.pnl > 0).length} ganadoras); las anteriores están dentro de muestra para él. ` : 'Meta-modelo activo. ') : '';
  $('#btNote').textContent = metaTxt + `Mismas reglas que en vivo: stop detrás de la estructura, filtro de temporalidad mayor, espacio hasta el nivel y horario. Los pesos se aprenden solo con el tramo de entrenamiento; «fuera de muestra» son velas que el sistema no vio. ${o.n < 30 ? 'Pocas operaciones: resultado poco fiable estadísticamente. ' : ''}Resultados pasados no garantizan resultados futuros.`;
  drawEquity();
}

function drawEquity() {
  const b = S.bt, cv = $('#eqCanvas'); if (!b || !cv.offsetParent) return;
  const r = cv.parentElement.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  cv.width = r.width * dpr; cv.height = r.height * dpr;
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = r.width, H = r.height, P = 8;
  const all = b.curve.concat(b.bhCurve), lo = Math.min(...all), hi = Math.max(...all);
  const x = i => P + (i / (b.curve.length - 1)) * (W - P * 2);
  const y = v => P + 14 + ((hi - v) / (hi - lo || 1)) * (H - P * 2 - 14);
  g.clearRect(0, 0, W, H);
  g.strokeStyle = 'rgba(154,116,121,.25)'; g.setLineDash([3, 3]);
  g.beginPath(); g.moveTo(P, y(1)); g.lineTo(W - P, y(1)); g.stroke(); g.setLineDash([]);
  if (b.oosFrom != null && b.oosFrom > b.start) {
    const xo = x(b.oosFrom - b.start);
    g.fillStyle = 'rgba(176,24,44,.07)'; g.fillRect(xo, 0, W - xo, H);
    g.fillStyle = '#b0182c'; g.font = '9px JetBrains Mono'; g.fillText('FUERA DE MUESTRA', xo + 4, H - 6);
  }
  g.strokeStyle = 'rgba(154,116,121,.7)'; g.lineWidth = 1; g.beginPath();
  b.bhCurve.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v)))); g.stroke();
  const col = b.ret >= 0 ? '0,214,143' : '255,61,113';
  g.beginPath(); b.curve.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v))));
  g.strokeStyle = `rgb(${col})`; g.lineWidth = 2; g.stroke();
  g.lineTo(x(b.curve.length - 1), H); g.lineTo(x(0), H); g.closePath();
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, `rgba(${col},.25)`); gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr; g.fill();
  g.font = '10px Inter'; g.fillStyle = `rgb(${col})`; g.fillText('● Estrategia IA GOLD SENTINEL', P, 12);
  g.fillStyle = '#9a7479'; g.fillText('● Comprar y mantener', P + 105, 12);
}

// ================= ESCÁNER =================
async function scan() {
  const btn = $('#rescan'); btn.classList.add('spin');
  if (!Object.keys(S.scan).length) $('#scanList').innerHTML = Array(8).fill('<div class="skeleton"></div>').join('');
  const tf = S.tf;
  const one = async sym => {
    let cs;
    try { cs = sanitize(await API.klines(sym, tf, 300)).cs; } catch (e) { delete S.scan[sym]; return; }   // sin datos reales: fuera del escáner
    if (tf !== S.tf || cs.length < 60) return;
    S.scanCs[sym] = cs;
    const r = AI.analyze(cs, { ml: false });
    S.scan[sym] = { score: r.score, sig: r.sig, price: cs[cs.length - 1].c };
    if (isFx(sym) && !S.tvq[sym]) S.tick[sym] = { ...stats24(cs), p: sym === S.sym && S.price ? S.price : cs[cs.length - 1].c };
  };
  // Forex en grupos pequeños (el proveedor limita ráfagas), cripto en paralelo
  const fx = FX_SYMBOLS.slice();
  await Promise.all([
    Promise.all(CRYPTO_SYMBOLS.map(one)),
    (async () => { while (fx.length) { await Promise.all(fx.splice(0, 3).map(one)); renderScanner(); } })(),
  ]);
  btn.classList.remove('spin');
  renderScanner(); renderTape(); renderHeader();
  const best = Object.entries(S.scan).filter(([s]) => isFx(s)).sort((a, b) => Math.abs(b[1].score) - Math.abs(a[1].score))[0];
  if (best) log(`Escáner completado (${SYMBOLS.length} instrumentos, ${tf}). Mayor convicción Forex: <span class="k">${disp(best[0])}</span> ${best[1].sig.t} (${best[1].score.toFixed(1)})`);
}

function stats24(cs) {
  const last = cs[cs.length - 1], tfMs = cs.length > 1 ? cs[cs.length - 1].t - cs[cs.length - 2].t : 3600e3;
  let k = cs.length - 1;
  if (tfMs >= 86400e3) k = cs.length - 2;
  else while (k > 0 && cs[k].t > last.t - 86400e3) k--;
  const win = cs.slice(k + 1).length ? cs.slice(k + 1) : [last];
  const hi = Math.max(...win.map(c => c.h)), lo = Math.min(...win.map(c => c.l));
  return { ch: ((last.c - cs[k].c) / cs[k].c) * 100, hi, lo, qv: win.reduce((a, c) => a + c.v * c.c, 0) };
}

// píldora del escáner: solo muestra COMPRA/VENTA si el comité la aprobó (centro de señales); si no, el score es contexto en gris
const approved = s => (typeof Center !== 'undefined' && Center.list.some(x => x.sym === s && !x.block.length) ? 1 : 0);
function scanPill(s, d) {
  const c = typeof Center !== 'undefined' ? Center.list.find(x => x.sym === s && !x.block.length) : null;
  if (c) return `<div class="score-pill ${c.dir > 0 ? 'b' : 's'}" title="Aprobada por el comité en ${c.tf} · ${(c.p * 100).toFixed(0)}%">✓ ${c.dir > 0 ? 'COMPRA' : 'VENTA'}<small>${TF_LABEL[c.tf] || c.tf} · comité</small></div>`;
  return `<div class="score-pill ctx" title="Score del sistema base: contexto, no es señal">${d.score >= 0 ? '+' : ''}${d.score.toFixed(0)}<small>sin señal</small></div>`;
}
// minigráfico de las últimas 24 velas (verde si sube, rojo si baja)
function spark(cs) {
  if (!cs || cs.length < 25) return '<i class="spark"></i>';
  const v = cs.slice(-24).map(c => c.c), lo = Math.min(...v), hi = Math.max(...v), W = 56, H = 20;
  const pts = v.map((x, k) => `${((k / 23) * W).toFixed(1)},${(H - 1 - ((x - lo) / (hi - lo || 1)) * (H - 2)).toFixed(1)}`).join(' ');
  const up = v[23] >= v[0];
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${up ? 'var(--up)' : 'var(--dn)'}" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
}
function renderScanner() {
  const pill = scanPill;
  const rows = SYMBOLS.filter(s => S.scan[s] && (S.scanFilter === 'all' || INST[s].type === S.scanFilter)).sort((a, b) => approved(b) - approved(a) || S.scan[b].score - S.scan[a].score);
  if (!rows.length) return;
  $('#scanList').innerHTML = rows.map(s => {
    const d = S.scan[s], t = S.tick[s] || {}, ch = t.ch;
    return `<div class="scan-row ${s === S.sym ? 'cur' : ''}" data-s="${s}">
      <div class="s">${short(s)}<small class="${ch >= 0 ? 'up' : 'dn'}">${ch != null ? (ch >= 0 ? '+' : '') + ch.toFixed(2) + '%' : INST[s].name}</small></div>
      ${spark(S.scanCs[s])}
      <div class="p mono">${fmtP(t.p || d.price)}</div>
      ${pill(s, d)}</div>`;
  }).join('');
  $$('.scan-row').forEach(el => (el.onclick = () => el.dataset.s !== S.sym && switchSymbol(el.dataset.s)));
}

// ================= TICKERS / CABECERA / CINTA =================
async function loadFxQuotes() {
  try {
    const q = await API.tvQuotes(FX_SYMBOLS);
    for (const s in q) { S.tvq[s] = q[s]; S.tick[s] = { p: s === S.sym && S.price ? S.price : q[s].live, ch: q[s].ch, hi: q[s].hi, lo: q[s].lo, qv: 0 }; LastPx.set(s, q[s].live); }
    renderHeader(); renderScanner(); renderTape(); Paper.mark();
  } catch (e) { /* se reintenta en el siguiente ciclo */ }
}

async function loadCryptoTickers() {
  try {
    const t = await API.cryptoTickers();
    for (const s in t) S.tick[s] = { ...t[s], p: s === S.sym && S.price ? S.price : t[s].p };
  } catch (e) { /* el escáner rellena con datos de velas */ }
  renderHeader(); renderScanner(); renderTape(); Paper.mark();
}

function renderHeader() {
  let t = S.tick[S.sym];
  if (isFx(S.sym) && S.candles.length && !S.tvq[S.sym]) t = S.tick[S.sym] = { ...stats24(S.candles), p: S.price };
  if (!t || t.ch == null) return;
  $('#hChange').textContent = `${t.ch >= 0 ? '+' : ''}${t.ch.toFixed(2)}% 24h`;
  $('#hChange').className = 'mono ' + (t.ch >= 0 ? 'up' : 'dn');
  $('#hHigh').textContent = fmtP(t.hi); $('#hLow').textContent = fmtP(t.lo);
  $('#hVol').textContent = isFx(S.sym) ? `${pips(t.hi - t.lo, S.sym).toFixed(1)} pips` : fmtN(t.qv) + ' $';
}

function renderTape() {
  const html = SYMBOLS.map(s => {
    const t = S.tick[s]; if (!t || t.ch == null) return '';
    const sc = S.scan[s];
    return `<span><b>${short(s)}</b>${fmtP(t.p)} <i class="${t.ch >= 0 ? 'up' : 'dn'}">${t.ch >= 0 ? '▲' : '▼'} ${Math.abs(t.ch).toFixed(2)}%</i>${sc ? ` <i class="mut">IA ${sc.score >= 0 ? '+' : ''}${sc.score.toFixed(0)}</i>` : ''}</span>`;
  }).join('');
  $('#tape').innerHTML = html + html;
}

// ================= LIBRO DE ÓRDENES (cripto) =================
async function loadDepth() {
  if (isFx(S.sym)) return;
  let d;
  try { d = await API.depth(S.sym); }
  catch (e) { $('#ob').innerHTML = '<div class="ob-mid">Libro de órdenes no disponible: sin conexión con Binance</div>'; $('#obSpread').textContent = ''; return; }
  const asks = d.asks.slice(0, 8).reverse(), bids = d.bids.slice(0, 8);
  const mx = Math.max(...asks.concat(bids).map(x => x[1]));
  const row = (x, c) => `<div class="ob-row ${c}"><i style="width:${(x[1] / mx) * 100}%"></i><span>${fmtP(x[0])}</span><span>${x[1].toFixed(4)}</span></div>`;
  const spread = d.asks[0][0] - d.bids[0][0], mid = (d.asks[0][0] + d.bids[0][0]) / 2;
  $('#ob').innerHTML = asks.map(x => row(x, 'a')).join('') + `<div class="ob-mid">${fmtP(mid)}</div>` + bids.map(x => row(x, 'b')).join('');
  $('#obSpread').textContent = `spread ${((spread / mid) * 100).toFixed(4)}%`;
  const bv = d.bids.reduce((s, x) => s + x[0] * x[1], 0), av = d.asks.reduce((s, x) => s + x[0] * x[1], 0), bp = bv / (bv + av);
  $('#obBar').style.width = bp * 100 + '%';
  $('#obBidP').textContent = (bp * 100).toFixed(0) + '%'; $('#obAskP').textContent = ((1 - bp) * 100).toFixed(0) + '%';
}

// ================= TRADING SIMULADO =================
// ================= TRADING SIMULADO + ESCUDO DE RIESGO =================
// El escudo no predice nada: GARANTIZA por código límites que no se pueden saltar
// (ni con órdenes manuales ni con el piloto automático).
const ACCOUNT_LEV = { fx: 30, crypto: 3 };   // apalancamiento de la cuenta (para el margen)
const SHIELD_DEF = { riskPct: 1, dailyLoss: 3, maxDD: 10, maxPos: 3, maxStreak: 3, coolH: 12, maxLev: 10 };
const SHIELD_LBL = {
  riskPct: 'Riesgo por operación %', dailyLoss: 'Pérdida máx. diaria %', maxDD: 'Caída máx. desde el pico %',
  maxPos: 'Posiciones abiertas máx.', maxStreak: 'Pausa tras N pérdidas seguidas', coolH: 'Horas de pausa', maxLev: 'Apalancamiento efectivo máx.',
};

const Paper = {
  st: null, side: 'long', FEE: 0.00005,
  init() {
    this.st = store.get('yah_paper', null) || this.fresh();
    this.st.shield = { ...SHIELD_DEF, ...(this.st.shield || {}) };
    this.st.guard = { peak: 10000, day: null, dayStart: null, streak: 0, lockUntil: 0, lockWhy: '', ddLock: false, ...(this.st.guard || {}) };
    this.st.pos.forEach(p => { if (p.units == null) p.units = p.qty; });
    $('#sideToggle').onclick = e => {
      const s = e.target.dataset.side; if (!s) return;
      this.side = s;
      $$('#sideToggle button').forEach(b => b.classList.toggle('on', b.dataset.side === s));
      $('#ordGo').className = 'btn ' + s; $('#ordGo').textContent = s === 'long' ? 'Abrir COMPRA' : 'Abrir VENTA';
      this.info();
    };
    $('#ordGo').onclick = () => {
      const pl = this.aiStops(this.side === 'long' ? 1 : -1);
      if (!pl) return toast('Espera a que termine el análisis');
      this.open(S.sym, this.side, pl.sl, pl.tp, 'manual');
    };
    $('#paperReset').onclick = () => {
      if (!confirm('¿Reiniciar la cuenta simulada a 10.000 USD? Se borran posiciones e historial.')) return;
      const sh = this.st.shield; this.st = this.fresh(); this.st.shield = sh; this.st.guard = { peak: 10000, day: null, dayStart: null, streak: 0, lockUntil: 0, lockWhy: '', ddLock: false };
      this.save(); this.render(); toast('Cuenta simulada reiniciada: 10.000 USD');
    };
    $('#autoPilot').checked = !!this.st.auto;
    $('#autoPilot').onchange = e => { this.st.auto = e.target.checked; this.save(); log(`Piloto automático IA ${e.target.checked ? 'ACTIVADO' : 'desactivado'} (sujeto al escudo de riesgo)`, 'v'); };
    $('#shieldCfg').innerHTML = Object.keys(SHIELD_DEF).map(k => `<label>${SHIELD_LBL[k]} <input type="number" data-k="${k}" value="${this.st.shield[k]}" step="${k === 'riskPct' ? 0.1 : 1}" min="${k === 'riskPct' ? 0.1 : 1}" max="${k === 'riskPct' ? 3 : k === 'maxLev' ? 30 : 100}"></label>`).join('');
    $('#shieldCfg').onchange = e => {
      const k = e.target.dataset.k; if (!k) return;
      const lim = { riskPct: [0.1, 3], dailyLoss: [0.5, 20], maxDD: [2, 50], maxPos: [1, 10], maxStreak: [1, 10], coolH: [1, 168], maxLev: [1, 30] }[k];
      const v = Math.min(lim[1], Math.max(lim[0], +e.target.value || SHIELD_DEF[k]));
      e.target.value = v; this.st.shield[k] = v; this.save(); this.renderShield(); this.info();
      log(`Escudo: ${SHIELD_LBL[k]} = ${v}`, 'v');
    };
    $('#shUnlock').onclick = () => {
      const g = this.st.guard;
      if (!g.ddLock && g.lockUntil <= Date.now()) return toast('El escudo no está bloqueado');
      if (!confirm('El escudo te detuvo para protegerte. ¿Seguro que quieres desbloquearlo ahora?')) return;
      g.ddLock = false; g.lockUntil = 0; g.peak = this.equity(); g.streak = 0;
      this.save(); this.renderShield(); log('Escudo desbloqueado manualmente.', 'w');
    };
    this.render();
  },
  fresh() { return { bal: 10000, pos: [], hist: [], auto: false }; },
  save() { store.set('yah_paper', this.st); },
  px(sym) { return sym === S.sym ? S.price : S.tick[sym]?.p; },
  pnl(p, px) { return (p.side === 'long' ? 1 : -1) * (px - p.entry) * p.units * quoteUSD(p.sym); },
  equity() { return this.st.pos.reduce((e, p) => e + p.margin + this.pnl(p, this.px(p.sym) || p.entry), this.st.bal); },

  // stop y objetivo de la IA para una dirección (si el plan es de la dirección contraria se usa uno simétrico por ATR)
  aiStops(dir) {
    const r = S.res; if (!r || !S.price) return null;
    if (Math.sign(r.lv.tp1 - S.price) === dir && Math.sign(S.price - r.lv.sl) === dir) return { sl: r.lv.sl, tp: r.lv.tp1 };
    const a = r.I.atr[r.I.atr.length - 1], d = Math.max(1.5 * a, Rules.minStop(S.sym, S.price));
    return { sl: S.price - dir * d, tp: S.price + dir * 2 * d };
  },
  // tamaño de posición a partir del riesgo (nunca al revés)
  size(sym, px, sl) {
    const sh = this.st.shield, eq = this.equity();
    const perUnit = Math.abs(px - sl) * quoteUSD(sym);
    let units = (eq * sh.riskPct / 100) / perUnit;
    let notional = units * baseUSD(sym, px), levEff = notional / eq;
    if (levEff > sh.maxLev) { units *= sh.maxLev / levEff; notional = units * baseUSD(sym, px); levEff = sh.maxLev; }
    return { units, riskUSD: units * perUnit, notional, levEff, margin: notional / (isFx(sym) ? ACCOUNT_LEV.fx : ACCOUNT_LEV.crypto) };
  },
  exposure(sym, side) {
    const d = side === 'long' ? 1 : -1;
    return isFx(sym) ? { [sym.slice(0, 3)]: d, [sym.slice(3)]: -d } : { [short(sym)]: d, USD: -d };
  },
  // devuelve el motivo del bloqueo o null si la orden cumple TODAS las reglas del escudo
  check(sym, side, sl, px) {
    const g = this.st.guard, sh = this.st.shield, dir = side === 'long' ? 1 : -1;
    if (g.ddLock) return `Freno de caída activo: la cuenta cayó ${sh.maxDD}% desde su máximo.`;
    if (g.lockUntil > Date.now()) return `Escudo en pausa hasta ${new Date(g.lockUntil).toLocaleString('es-ES', { weekday: 'short', hour: '2-digit', minute: '2-digit' })} (${g.lockWhy}).`;
    if (!sl || !Number.isFinite(sl)) return 'Stop obligatorio: no se permite operar sin stop.';
    if (dir * (px - sl) <= 0) return 'El stop está al lado equivocado del precio.';
    if (sym === S.sym && S.rules && S.rules.key === `${S.sym}|${S.tf}` && S.rules.blocks.length) return `Reglas de mercado: ${S.rules.blocks[0].n}. ${S.rules.blocks[0].d}`;
    if (this.st.pos.length >= sh.maxPos) return `Máximo de ${sh.maxPos} posiciones abiertas.`;
    if (this.st.pos.some(p => p.sym === sym)) return 'Ya hay una posición abierta en este par.';
    const mine = this.exposure(sym, side);
    for (const p of this.st.pos) {
      const ex = this.exposure(p.sym, p.side);
      for (const c in mine) if (ex[c] && ex[c] === mine[c]) return `Exposición duplicada en ${c}: ya tienes ${disp(p.sym)} en la misma dirección para esa divisa.`;
    }
    return null;
  },

  open(sym, side, sl, tp, src) {
    const px = this.px(sym);
    if (!px) return toast('Precio no disponible todavía');
    const why = this.check(sym, side, sl, px);
    if (why) { toast(`🛡 <b>Escudo de riesgo</b>: ${esc(why)}`); log(`🛡 Escudo bloqueó ${src === 'auto' ? 'al piloto' : 'una orden'} en ${disp(sym)}: ${why}`, 'w'); return false; }
    const z = this.size(sym, px, sl);
    if (z.margin > this.st.bal) { toast('Margen insuficiente'); return false; }
    const fee = z.notional * (isFx(sym) ? this.FEE : 0.0004);
    this.st.bal -= z.margin + fee;
    const p = { id: Date.now() + Math.random(), sym, side, entry: px, units: z.units, lev: +z.levEff.toFixed(1), margin: z.margin, sl, tp, t: Date.now(), src, risk: Math.abs(px - sl), riskUSD: z.riskUSD, be: false };
    this.st.pos.push(p); this.save(); this.render();
    const size = isFx(sym) ? `${(z.units / INST[sym].contract).toFixed(2)} lotes` : `${z.units.toFixed(4)} uds`;
    log(`${src === 'auto' ? '🤖 Piloto IA' : 'Orden'}: ${side === 'long' ? 'COMPRA' : 'VENTA'} ${disp(sym)} ${size} @ ${fmtP(px)} · riesgo $${z.riskUSD.toFixed(2)} (${this.st.shield.riskPct}%) · SL ${fmtP(sl)} · TP ${fmtP(tp)}`, side === 'long' ? 'g' : 'r');
    toast(`${side === 'long' ? 'COMPRA' : 'VENTA'} en <b>${disp(sym)}</b> @ ${fmtP(px)} · riesgo $${z.riskUSD.toFixed(2)}`);
    return true;
  },
  // fill: precio de ejecución. El objetivo es una orden limitada (se ejecuta a su precio, nunca mejor);
  // el stop es a mercado (al precio que haya, con su deslizamiento). Sin fill: precio actual.
  close(id, why = 'Manual', fill) {
    const i = this.st.pos.findIndex(p => p.id === id); if (i < 0) return;
    const p = this.st.pos[i], px = Number.isFinite(fill) ? fill : this.px(p.sym) || p.entry;
    const pnl = Math.max(-p.margin, this.pnl(p, px));
    this.st.bal += p.margin + pnl;
    this.st.pos.splice(i, 1);
    const R = p.riskUSD ? pnl / p.riskUSD : null;
    this.st.hist.unshift({ sym: p.sym, side: p.side, entry: p.entry, exit: px, pnl, R, why, t: Date.now() });
    this.st.hist = this.st.hist.slice(0, 100);
    const g = this.st.guard, sh = this.st.shield;
    g.streak = pnl < 0 ? g.streak + 1 : 0;
    if (g.streak >= sh.maxStreak) {
      g.lockUntil = Date.now() + sh.coolH * 3600e3; g.lockWhy = `${g.streak} pérdidas seguidas`; g.streak = 0;
      toast(`🛡 Escudo: ${g.lockWhy}. Pausa de ${sh.coolH} h para evitar operar en caliente.`); log(`🛡 Pausa automática: ${g.lockWhy}.`, 'w');
    }
    this.save(); this.render();
    log(`Cierre ${disp(p.sym)} (${why}) @ ${fmtP(px)} · PnL ${pnl.toFixed(2)} USD${R != null ? ` (${R >= 0 ? '+' : ''}${R.toFixed(2)} R)` : ''}`, pnl >= 0 ? 'g' : 'r');
  },
  closeAll(why) { [...this.st.pos].forEach(p => this.close(p.id, why)); },
  guardCheck() {
    const g = this.st.guard, sh = this.st.shield, eq = this.equity(), today = new Date().toISOString().slice(0, 10);
    if (g.day !== today) { g.day = today; g.dayStart = eq; }
    g.peak = Math.max(g.peak, eq);
    if (!g.ddLock && eq <= g.peak * (1 - sh.maxDD / 100)) {
      this.closeAll('Freno de caída'); g.ddLock = true;
      toast(`🛡 <b>Freno de caída</b>: la cuenta cayó ${sh.maxDD}% desde su máximo. Todo cerrado y operaciones bloqueadas.`);
      log(`🛡 Freno de caída activado (−${sh.maxDD}% desde el pico). Posiciones cerradas.`, 'r');
    }
    if (g.lockUntil <= Date.now() && g.dayStart && eq <= g.dayStart * (1 - sh.dailyLoss / 100)) {
      this.closeAll('Límite diario');
      const t = new Date(); t.setUTCHours(24, 0, 0, 0);
      g.lockUntil = t.getTime(); g.lockWhy = `pérdida diaria de ${sh.dailyLoss}% alcanzada`;
      toast(`🛡 Límite de pérdida diaria alcanzado. Operaciones bloqueadas hasta mañana.`); log('🛡 Límite diario alcanzado: posiciones cerradas, bloqueo hasta las 00:00 UTC.', 'r');
    }
    this.save();
  },
  mark() {
    if (!this.st) return;
    for (const p of [...this.st.pos]) {
      const px = this.px(p.sym); if (!px) continue;
      const L = p.side === 'long';
      // gestión: al ganar 1R el stop pasa a la entrada (la operación ya no puede perder)
      if (p.risk && !p.be && (L ? px - p.entry : p.entry - px) >= p.risk) { p.sl = p.entry; p.be = true; this.save(); log(`${disp(p.sym)}: +1R alcanzado, stop movido a la entrada ${fmtP(p.entry)}`, 'g'); }
      if (p.sl && (L ? px <= p.sl : px >= p.sl)) this.close(p.id, p.be ? 'Stop en entrada' : 'Stop loss');
      else if (p.tp && (L ? px >= p.tp : px <= p.tp)) this.close(p.id, 'Take profit', p.tp);
      else if (this.pnl(p, px) <= -p.margin * 0.95) this.close(p.id, 'Liquidación');
    }
    this.guardCheck();
    this.renderLive(); this.info(); this.renderShield();
  },
  autopilot(r) {
    if (!this.st.auto || !S.price || !S.rules || S.rules.blocks.length) return;
    if (r.sig.c === 'n' || this.st.pos.some(p => p.sym === S.sym)) return;
    if (r.meta ? !r.meta.pass : (!r.learn || r.learn.oos.avgR <= 0)) return;   // con meta-modelo: solo señales aprobadas
    const dir = r.sig.c === 'b' ? 1 : -1, pl = this.aiStops(dir);
    if (pl) this.open(S.sym, dir > 0 ? 'long' : 'short', pl.sl, pl.tp, 'auto');
  },
  // señal nueva del Centro de señales (cualquier par): solo si el piloto está activo; el escudo decide
  autoFromCenter(f) {
    if (!this.st.auto || this.st.pos.some(p => p.sym === f.sym)) return;
    this.open(f.sym, f.dir > 0 ? 'long' : 'short', f.sl, f.tp, 'auto');
  },
  info() {
    if (!S.price || !S.res) return;
    const dir = this.side === 'long' ? 1 : -1, pl = this.aiStops(dir); if (!pl) return;
    const z = this.size(S.sym, S.price, pl.sl), why = this.check(S.sym, this.side, pl.sl, S.price);
    const sz = isFx(S.sym) ? `${(z.units / INST[S.sym].contract).toFixed(2)} lotes` : `${z.units.toFixed(4)} ${short(S.sym)}`;
    $('#ordInfo').innerHTML = `${sz} · riesgo $${z.riskUSD.toFixed(2)} (${this.st.shield.riskPct}%)<br>SL ${fmtP(pl.sl)} · TP ${fmtP(pl.tp)} · apal. ${z.levEff.toFixed(1)}x` +
      (why ? `<br><span class="dn">🛡 ${esc(why)}</span>` : '<br><span class="up">🛡 Cumple el escudo</span>');
  },
  renderShield() {
    const el = $('#shield'); if (!el) return;
    const g = this.st.guard, sh = this.st.shield, eq = this.equity();
    const dayPnl = g.dayStart ? (eq / g.dayStart - 1) * 100 : 0, dd = g.peak ? (1 - eq / g.peak) * 100 : 0;
    const locked = g.ddLock || g.lockUntil > Date.now();
    $('#shieldState').textContent = locked ? 'BLOQUEADO' : 'ACTIVO';
    $('#shieldState').className = 'badge mono ' + (locked ? 'dn' : 'up');
    const bar = (v, max, inv) => { const w = Math.min(100, Math.max(0, (v / max) * 100)); return `<div class="meter sh"><i style="width:${w}%;background:${w > 75 ? 'var(--dn)' : w > 45 ? 'var(--warn)' : 'var(--up)'}"></i></div>`; };
    el.innerHTML = `
      ${locked ? `<div class="sh-lock">⛔ ${g.ddLock ? `Freno de caída: −${sh.maxDD}% desde el máximo` : `Pausa: ${esc(g.lockWhy)} · hasta ${new Date(g.lockUntil).toLocaleString('es-ES', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`}</div>` : ''}
      <div class="kv"><span>Riesgo por operación</span><b>${sh.riskPct}% · $${(eq * sh.riskPct / 100).toFixed(2)}</b></div>
      <div class="kv"><span>Resultado de hoy</span><b class="${dayPnl >= 0 ? 'up' : 'dn'}">${dayPnl >= 0 ? '+' : ''}${dayPnl.toFixed(2)}% / límite −${sh.dailyLoss}%</b></div>${bar(-dayPnl, sh.dailyLoss)}
      <div class="kv"><span>Caída desde el máximo</span><b>${dd.toFixed(2)}% / ${sh.maxDD}%</b></div>${bar(dd, sh.maxDD)}
      <div class="kv"><span>Posiciones abiertas</span><b>${this.st.pos.length} / ${sh.maxPos}</b></div>${bar(this.st.pos.length, sh.maxPos)}
      <div class="kv"><span>Pérdidas seguidas</span><b>${g.streak} / ${sh.maxStreak}</b></div>${bar(g.streak, sh.maxStreak)}
      <div class="sh-rules">✓ Stop obligatorio · ✓ Tamaño según riesgo · ✓ Sin exposición duplicada por divisa · ✓ Bloqueos de mercado respetados · ✓ Apalancamiento ≤ ${sh.maxLev}x</div>`;
  },
  render() {
    const h = this.st.hist;
    $('#histTbl').innerHTML = '<tr><th>Par</th><th>Lado</th><th>Entrada</th><th>Salida</th><th>PnL</th><th>Motivo</th></tr>' +
      (h.length ? h.slice(0, 10).map(x => `<tr><td>${disp(x.sym)}</td><td><span class="tag ${x.side}">${x.side === 'long' ? 'COMPRA' : 'VENTA'}</span></td><td>${fmtP(x.entry)}</td><td>${fmtP(x.exit)}</td><td class="${x.pnl >= 0 ? 'up' : 'dn'}">${x.pnl.toFixed(2)}${x.R != null ? ` (${x.R >= 0 ? '+' : ''}${x.R.toFixed(2)}R)` : ''}</td><td>${x.why}</td></tr>`).join('')
        : '<tr><td colspan="6" class="empty">Sin operaciones cerradas</td></tr>');
    this.renderLive(); this.renderShield();
  },
  renderLive() {
    const st = this.st;
    let upnl = 0;
    const rows = st.pos.map(p => {
      const px = this.px(p.sym) || p.entry, pl = this.pnl(p, px); upnl += pl;
      const mv = isFx(p.sym) ? `${((p.side === 'long' ? 1 : -1) * pips(px - p.entry, p.sym)).toFixed(1)} p` : '';
      return `<tr><td>${disp(p.sym)}${p.src === 'auto' ? ' 🤖' : ''}</td><td><span class="tag ${p.side}">${p.side === 'long' ? 'COMPRA' : 'VENTA'} ${p.lev}x</span></td><td>${fmtP(p.entry)}</td><td>${fmtP(px)}</td><td>${p.sl ? fmtP(p.sl) + (p.be ? ' 🔒' : '') + ' / ' + fmtP(p.tp) : '—'}</td><td class="${pl >= 0 ? 'up' : 'dn'}">${pl.toFixed(2)} ${mv}</td><td>${typeof ProjUI !== 'undefined' ? ProjUI.tradeHTML(p, px) : '—'}</td><td><button class="x" data-id="${p.id}">Cerrar</button></td></tr>`;
    });
    $('#posTbl').innerHTML = '<tr><th>Par</th><th>Lado</th><th>Entrada</th><th>Actual</th><th>SL / TP</th><th>PnL $</th><th title="Probabilidad ahora: objetivo / ninguno / stop">Probabilidad ahora</th><th></th></tr>' +
      (rows.length ? rows.join('') : '<tr><td colspan="8" class="empty">Sin posiciones abiertas</td></tr>');
    $('#posTbl').querySelectorAll('.x').forEach(b => (b.onclick = () => this.close(+b.dataset.id)));
    const eq = this.equity(), tot = eq - 10000;
    const m = (l, v, c = '') => `<div class="metric"><span>${l}</span><b class="${c}">${v}</b></div>`;
    $('#acct').innerHTML = m('Saldo disponible', st.bal.toFixed(2)) + m('Patrimonio', eq.toFixed(2)) +
      m('PnL abierto', upnl.toFixed(2), upnl >= 0 ? 'up' : 'dn') + m('Rendimiento total', pct(tot / 10000), tot >= 0 ? 'up' : 'dn');
  },
};

// ================= DIARIO DE SEÑALES EN VIVO (prueba hacia delante) =================
// Cada señal aprobada se registra con su plan y se evalúa sola con los precios en vivo.
const Journal = {
  list: [],
  init() {
    this.list = store.get('yah_journal', []); $('#jClear').onclick = () => { if (confirm('¿Borrar el diario de señales?')) { this.list = []; this.save(); this.render(); } }; this.render();
    setTimeout(() => this.reconcile(), 25e3); setInterval(() => this.reconcile(), 10 * 60e3);
  },
  save() { store.set('yah_journal', this.list.slice(0, 500)); },
  record(r) {
    if (S.mode !== 'live' || !r.meta || !r.meta.pass || !S.rules || S.rules.blocks.length || r.sig.c === 'n' || !S.closed) return;
    const bar = S.closed[S.closed.length - 1].t, key = `${S.sym}|${S.tf}|${bar}`;
    if (this.list.some(j => j.key === key)) return;
    const dir = r.sig.c === 'b' ? 1 : -1, sl = r.lv.sl, tp = r.lv.tp1;
    if (dir * (S.price - sl) <= 0 || dir * (tp - S.price) <= 0) return;
    this.list.unshift({ key, sym: S.sym, tf: S.tf, at: Date.now(), dir, entry: S.price, sl, tp, risk: Math.abs(S.price - sl), p: r.meta.p, prec: !!S.precision, status: 'abierta', be: false, R: null });
    this.save(); this.render();
    log(`📒 Diario: señal ${dir > 0 ? 'COMPRA' : 'VENTA'} ${disp(S.sym)} ${S.tf} @ ${fmtP(S.price)} (prob. ${(r.meta.p * 100).toFixed(0)}%) registrada para seguimiento.`, 'k');
  },
  recordExt(f) {
    if (this.list.some(j => j.key === f.key)) return;
    const px = (f.sym === S.sym ? S.price : S.tick[f.sym]?.p) || f.entry;
    if (f.dir * (px - f.sl) <= 0 || f.dir * (f.tp - px) <= 0) return;   // el precio ya se movió más allá del plan
    this.list.unshift({ key: f.key, sym: f.sym, tf: f.tf, at: Date.now(), dir: f.dir, entry: px, sl: f.sl, tp: f.tp, risk: Math.abs(px - f.sl), p: f.p, prec: f.strong, status: 'abierta', be: false, R: null, src: 'centro' });
    this.save(); this.render();
  },
  evaluate() {
    let changed = false;
    for (const j of this.list) {
      if (j.status !== 'abierta') continue;
      const px = j.sym === S.sym ? S.price : S.tick[j.sym]?.p; if (!px) continue;
      const fav = j.dir * (px - j.entry);
      if (!j.be && fav >= j.risk) { j.be = true; j.sl = j.entry; changed = true; }
      const end = (st, exit) => { j.status = st; j.exit = exit; j.R = (j.dir * (exit - j.entry)) / j.risk; j.closedAt = Date.now(); changed = true; };
      if (j.dir * (px - j.sl) <= 0) end(j.be ? 'a cero' : 'stop', j.sl);
      else if (j.dir * (px - j.tp) >= 0) end('objetivo', j.tp);
      else if (Date.now() - j.at > 4 * AI.HORIZON * TFS[j.tf]) end('tiempo', px);
    }
    if (changed) { this.save(); this.render(); }
  },
  // Reconciliación con velas: si la app estuvo cerrada, el precio pudo tocar stop u objetivo y volver. Se repasa vela a vela
  // desde la entrada (solo velas cerradas posteriores a la de la señal; si en una misma vela toca stop y objetivo, cuenta el
  // stop; el stop a la entrada vale desde la vela siguiente a la que alcanza +1R). Mismo desfase TradingView que el gráfico.
  async reconcile() {
    if (this._rec || S.mode !== 'live') return; this._rec = true;
    try {
      const open = this.list.filter(j => j.status === 'abierta' && TFS[j.tf] && Date.now() - j.at > TFS[j.tf]);
      const groups = {}; open.forEach(j => ((groups[j.sym + '|' + j.tf] = groups[j.sym + '|' + j.tf] || []).push(j)));
      let changed = false;
      for (const key of Object.keys(groups)) {
        const [sym, tf] = key.split('|'), q = S.tvq[sym]; if (!q || !q.live) continue;
        let cs; try { cs = sanitize(await API.klines(sym, tf, 1000)).cs; } catch (e) { continue; }
        if (cs.length < 3) continue;
        const off = Math.abs(q.live / cs[cs.length - 1].c - 1) < 0.02 ? q.live - cs[cs.length - 1].c : 0, ms = TFS[tf], now = Date.now();
        for (const j of groups[key]) {
          if (j.status !== 'abierta') continue;
          const b0 = Math.floor(j.at / ms) * ms, bars = cs.filter(c => c.t > b0 && c.t + ms <= now);
          let be = j.be, sl = j.sl, n = 0;
          for (const c of bars) {
            n++;
            const h = c.h + off, l = c.l + off, hitSL = j.dir > 0 ? l <= sl : h >= sl, hitTP = j.dir > 0 ? h >= j.tp : l <= j.tp;
            const end = (st, exit) => { j.status = st; j.exit = exit; j.R = (j.dir * (exit - j.entry)) / j.risk; j.closedAt = c.t + ms; j.be = be; j.sl = sl; j.rec = true; changed = true; };
            if (hitSL) { end(be ? 'a cero' : 'stop', sl); break; }
            if (hitTP) { end('objetivo', j.tp); break; }
            if (!be && (j.dir > 0 ? h - j.entry : j.entry - l) >= j.risk) { be = true; sl = j.entry; }
            if (n >= 4 * AI.HORIZON) { end('tiempo', c.c + off); break; }
          }
          if (j.status === 'abierta' && be && !j.be) { j.be = true; j.sl = j.entry; changed = true; }
        }
      }
      if (changed) { this.save(); this.render(); log('📒 Diario: señales revisadas con las velas mientras la app estaba cerrada.', 'k'); }
    } finally { this._rec = false; }
  },
  render() {
    const done = this.list.filter(j => j.status !== 'abierta'), open = this.list.length - done.length;
    const win = done.filter(j => j.R > 0.05).length, sumR = done.reduce((s, j) => s + j.R, 0);
    const gw = done.filter(j => j.R > 0).reduce((s, j) => s + j.R, 0), gl = -done.filter(j => j.R < 0).reduce((s, j) => s + j.R, 0);
    const m = (l, v, c = '') => `<div class="metric"><span>${l}</span><b class="${c}">${v}</b></div>`;
    $('#jSum').innerHTML = m('Señales', this.list.length) + m('Abiertas', open) + m('Cerradas', done.length) +
      m('Acierto real', done.length ? (win / done.length * 100).toFixed(1) + '%' : '—', win / Math.max(1, done.length) >= 0.4 ? 'up' : '') +
      m('R total', (sumR >= 0 ? '+' : '') + sumR.toFixed(2), sumR >= 0 ? 'up' : 'dn') + m('R medio', done.length ? (sumR / done.length).toFixed(2) : '—') +
      m('Profit factor', gl ? (gw / gl).toFixed(2) : done.length ? '∞' : '—');
    this.analytics(done);
    $('#jTbl').innerHTML = '<tr><th>Hora</th><th>Par</th><th>TF</th><th>Lado</th><th>Prob.</th><th>Entrada</th><th>SL / TP</th><th>Estado</th><th>R</th></tr>' +
      (this.list.length ? this.list.slice(0, 30).map(j => `<tr><td>${new Date(j.at).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td><td>${disp(j.sym)}</td><td>${j.tf}${j.prec ? ' ★' : ''}</td><td><span class="tag ${j.dir > 0 ? 'long' : 'short'}">${j.dir > 0 ? 'COMPRA' : 'VENTA'}</span></td><td>${(j.p * 100).toFixed(0)}%</td><td>${fmtP(j.entry)}</td><td>${fmtP(j.sl)}${j.be ? ' 🔒' : ''} / ${fmtP(j.tp)}</td><td>${j.status}</td><td class="${j.R > 0 ? 'up' : j.R < 0 ? 'dn' : ''}">${j.R != null ? (j.R >= 0 ? '+' : '') + j.R.toFixed(2) : '—'}</td></tr>`).join('')
        : '<tr><td colspan="9" class="empty">Aún no hay señales aprobadas. Se registran solas cuando el meta-modelo aprueba una y las reglas lo permiten.</td></tr>');
  },
};

Journal.analytics = function (done) {
  const cv = $('#jCurve');
  const tfRows = ['15m', '30m', '1h', '2h', '4h', '1d', '1w', '1M'].map(tf => { const d = done.filter(j => j.tf === tf); if (!d.length) return ''; const R = d.reduce((s, j) => s + j.R, 0); return `<tr><td>${TF_LABEL[tf]}</td><td>${d.length}</td><td>${(d.filter(j => j.R > 0.05).length / d.length * 100).toFixed(0)}%</td><td class="${R >= 0 ? 'up' : 'dn'}">${R >= 0 ? '+' : ''}${R.toFixed(2)}R</td></tr>`; }).join('');
  $('#jTf').innerHTML = '<tr><th>TF</th><th>Cerradas</th><th>Ganan</th><th>R total</th></tr>' + (tfRows || '<tr><td colspan="4" class="empty">Aún sin operaciones cerradas</td></tr>');
  const bins = [[0, 0.3], [0.3, 0.35], [0.35, 0.4], [0.4, 1]];
  $('#jCal').innerHTML = '<tr><th>El modelo dijo</th><th>Cerradas</th><th>Llegaron al objetivo</th></tr>' + bins.map(([a, b]) => {
    const d = done.filter(j => j.p >= a && j.p < b); if (!d.length) return '';
    const hit = d.filter(j => j.status === 'objetivo').length / d.length;
    return `<tr><td>${(a * 100).toFixed(0)}–${(b * 100).toFixed(0)}%</td><td>${d.length}</td><td class="${Math.abs(hit - (a + b) / 2) < 0.12 ? 'up' : 'warn'}">${(hit * 100).toFixed(0)}%</td></tr>`;
  }).join('') + (done.length < 30 ? '<tr><td colspan="3" class="empty">Con menos de 30 cerradas, estas cifras aún son ruido.</td></tr>' : '');
  if (!cv || !cv.offsetParent) return;
  const r = cv.parentElement.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  cv.width = r.width * dpr; cv.height = r.height * dpr;
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height);
  const pts = done.slice().sort((a, b) => (a.closedAt || 0) - (b.closedAt || 0)); let acc = 0;
  const ys = [0].concat(pts.map(j => (acc += j.R)));
  if (ys.length < 2) { g.fillStyle = '#9a7479'; g.font = '11px Inter'; g.fillText('La curva aparecerá cuando se cierren operaciones del diario', 10, r.height / 2); return; }
  const lo = Math.min(0, ...ys), hi = Math.max(0, ...ys), P = 8, x = i => P + (i / (ys.length - 1)) * (r.width - 2 * P), y = v => P + ((hi - v) / (hi - lo || 1)) * (r.height - 2 * P);
  g.strokeStyle = 'rgba(154,116,121,.4)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(P, y(0)); g.lineTo(r.width - P, y(0)); g.stroke(); g.setLineDash([]);
  g.beginPath(); ys.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v)))); g.strokeStyle = acc >= 0 ? '#00d68f' : '#ff3d71'; g.lineWidth = 2; g.stroke();
};

// ================= INICIO =================
// llave USB: sin la memoria conectada la app se bloquea; al volver a conectarla, se recarga sola
// (versión web: sin llave USB; el acceso lo controla el inicio de sesión de IA GOLD SENTINEL)
(async function main() {
  await window.CGI.listo;   // SENTINEL: espera al inicio de sesión y a la suscripción
  if (!window.LightweightCharts) {
    document.body.innerHTML = '<div style="padding:40px;font:14px Inter;color:#fff">No se pudo cargar el motor gráfico de TradingView. Revisa tu conexión a internet y recarga.</div>';
    return;
  }
  setupUI();
  const bootP = boot();
  log('IA GOLD SENTINEL iniciado. Núcleo neuronal en línea · modo Forex.', 'k');
  await load();
  await bootP;
  $('#bootBar').style.width = '100%';
  setTimeout(() => $('#boot').classList.add('hide'), 300);
  loadCryptoTickers(); loadFxQuotes(); loadDepth(); scan(); loadCalendar();
  setInterval(() => { if (!document.hidden) loadFxQuotes(); }, 10000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadFxQuotes(); });
  setInterval(loadCalendar, 15 * 60e3);
  setInterval(renderCalendar, 60e3);
  setInterval(quickAnalysis, 5000);
  setInterval(loadCryptoTickers, 15000);
  setInterval(loadDepth, 3000);
  setInterval(scan, 120000);
  setInterval(renderHeader, 10000);
})();
