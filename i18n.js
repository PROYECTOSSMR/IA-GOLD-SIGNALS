/* Gold Trading Academy · idiomas (19 idiomas)
 * - Botón de globo 🌐 arriba a la derecha con menú desplegable de idiomas
 *   (dentro de #i18nSlot o de cualquier elemento con data-i18n-slot; si no hay, flotante).
 * - Recuerda el idioma en este navegador (localStorage "gta_lang"). Por defecto: español.
 * - Traduce los textos que aparecen en pantalla (también los que se crean después),
 *   los placeholder/title/alt, el título de la pestaña y los avisos confirm()/alert().
 * - Diccionario base: window.I18N_DIC (claves en español → inglés; números = "#", "*" = cualquier texto).
 * - Cada idioma adicional vive en su propio archivo lang/<código>.js:
 *       window.I18N_LANGS = window.I18N_LANGS || {};
 *       window.I18N_LANGS.pt = { d: { "clave en español": "traducción", ... }, f: { "fragmento": "traducción" } };
 *   Lo que falte en un idioma se muestra en inglés (nunca se rompe la pantalla).
 * - Para agregar un idioma: crea lang/<código>.js, añádelo a LANGS (abajo) y, si quieres, a LOCALE y PAYPAL.
 * - Árabe (y otros RTL): pone dir="rtl" en <html>.
 */
(function () {
  "use strict";
  var LS = "gta_lang";

  // [código, nombre en su propio idioma]
  var LANGS = [
    ["es", "Español"], ["en", "English"], ["pt", "Português"], ["fr", "Français"], ["de", "Deutsch"],
    ["it", "Italiano"], ["nl", "Nederlands"], ["pl", "Polski"], ["ru", "Русский"], ["uk", "Українська"],
    ["tr", "Türkçe"], ["ar", "العربية"], ["hi", "हिन्दी"], ["id", "Bahasa Indonesia"], ["vi", "Tiếng Việt"],
    ["th", "ไทย"], ["ja", "日本語"], ["ko", "한국어"], ["zh", "中文"]
  ];
  var VALID = {}; LANGS.forEach(function (l) { VALID[l[0]] = 1; });
  var RTL = { ar: 1, he: 1, fa: 1, ur: 1 };
  // formato de fechas y números por idioma (dígitos latinos siempre)
  var LOCALE = { es: "es-CO", en: "en-US", pt: "pt-BR", fr: "fr-FR", de: "de-DE", it: "it-IT", nl: "nl-NL", pl: "pl-PL",
    ru: "ru-RU", uk: "uk-UA", tr: "tr-TR", ar: "ar-u-nu-latn", hi: "hi-IN-u-nu-latn", id: "id-ID", vi: "vi-VN",
    th: "th-TH-u-ca-gregory-nu-latn", ja: "ja-JP", ko: "ko-KR", zh: "zh-CN" };
  // idioma de los botones de PayPal (los que PayPal no soporta usan inglés)
  var PAYPAL = { es: "es_XC", en: "en_US", pt: "pt_BR", fr: "fr_FR", de: "de_DE", it: "it_IT", nl: "nl_NL", pl: "pl_PL",
    ru: "ru_RU", tr: "tr_TR", ar: "ar_EG", id: "id_ID", th: "th_TH", ja: "ja_JP", ko: "ko_KR", zh: "zh_CN" };

  var lang = "es";
  try { var sv = localStorage.getItem(LS); if (VALID[sv]) lang = sv; } catch (e) {}
  var qs = /[?&]lang=([A-Za-z-]{2,8})/.exec(location.search);
  if (qs) {
    var q = qs[1].toLowerCase().split("-")[0];
    if (VALID[q]) { lang = q; try { localStorage.setItem(LS, lang); } catch (e) {} }
  }

  window.I18N_LANGS = window.I18N_LANGS || {};
  var DIC = window.I18N_DIC || {}, FR = window.I18N_FR || {};
  var NUM = /\d+(?:[.,:\/]\d+)*/g;
  var EXACT, WILD, FRK, construido = false;
  var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };

  // ---- carga del archivo del idioma (lang/xx.js) ----
  var cs = document.currentScript;
  var BASE = cs && cs.src ? cs.src.replace(/[^\/]*$/, "") : "";
  if (lang !== "es" && lang !== "en" && !window.I18N_LANGS[lang]) {
    var url = BASE + "lang/" + lang + ".js";
    if (document.readyState === "loading" && cs && !cs.async && !cs.defer) {
      document.write('<script src="' + url + '"><\/script>');          // se ejecuta antes que app.js, sin parpadeo
    } else {
      var sc = document.createElement("script");
      sc.src = url;
      sc.onload = function () { construido = false; if (document.body) { trNodo(document.body); document.title = t(document.title); } };
      document.head.appendChild(sc);
    }
  }

  function construir() {
    var P = window.I18N_LANGS[lang] || {}, LD = P.d || {}, LF = P.f || {}, k, v;
    var SRC = {}, SF = {};
    for (k in DIC) SRC[k] = DIC[k];
    for (k in LD) { v = LD[k]; if (typeof v === "string" && v) SRC[k] = v; }
    for (k in FR) SF[k] = FR[k];
    for (k in LF) { v = LF[k]; if (typeof v === "string" && v) SF[k] = v; }
    EXACT = Object.create(null); WILD = [];
    Object.keys(SRC).forEach(function (k) {
      var n = k.replace(/\s+/g, " ").trim();
      if (n.indexOf("*") < 0) { EXACT[n] = SRC[k]; return; }
      var re = "^" + n.split(/(#|\*)/).map(function (p) {
        return p === "#" ? "(\\d+(?:[.,:\\/]\\d+)*)" : p === "*" ? "(.+?)" : esc(p);
      }).join("") + "$";
      WILD.push({ re: new RegExp(re), tr: SRC[k], key: n });
    });
    FRK = Object.keys(SF).sort(function (a, b) { return b.length - a.length; }).map(function (k) {
      return { re: new RegExp("(^|[^A-Za-zÁÉÍÓÚáéíóúÑñ])" + esc(k) + "(?=$|[^A-Za-zÁÉÍÓÚáéíóúÑñ])", "g"), tr: SF[k] };
    });
    construido = true;
  }

  function rellenar(tr, vals) { var i = 0; return tr.replace(/#|\*/g, function (m) { return i < vals.length ? vals[i++] : m; }); }

  function t(s) {
    if (lang === "es" || !s) return s;
    if (!construido) construir();
    var lead = /^\s*/.exec(s)[0], trail = /\s*$/.exec(s)[0];
    var core = s.replace(/\s+/g, " ").trim();
    if (!core) return s;
    var nums = core.match(NUM) || [], key = core.replace(NUM, "#");
    if (EXACT[key] !== undefined) return lead + rellenar(EXACT[key], nums) + trail;
    for (var i = 0; i < WILD.length; i++) {
      var m = WILD[i].re.exec(core);
      if (m) return lead + rellenar(WILD[i].tr, m.slice(1)) + trail;
    }
    var out = core, cambio = false;
    FRK.forEach(function (f) { out = out.replace(f.re, function (a, pre) { cambio = true; return pre + f.tr; }); });
    return cambio ? lead + out + trail : s;
  }

  var ORIG = new WeakMap(), ATTRS = ["placeholder", "title", "alt", "aria-label"];
  function trNodo(n) {
    if (n.nodeType === 3) {
      var p = n.parentNode;
      if (!p || /^(SCRIPT|STYLE|TEXTAREA|CODE)$/.test(p.nodeName) || (p.closest && p.closest("[data-noi18n]"))) return;
      var v = n.nodeValue;
      if (!/[A-Za-zÁÉÍÓÚáéíóúñ]/.test(v)) return;
      var o = ORIG.get(n);
      if (o !== undefined && o.tr === v) return;          // ya traducido
      var nuevo = t(v);
      if (nuevo !== v) { ORIG.set(n, { es: v, tr: nuevo }); n.nodeValue = nuevo; }
    } else if (n.nodeType === 1) {
      if (/^(SCRIPT|STYLE)$/.test(n.nodeName) || n.hasAttribute("data-noi18n")) return;
      ATTRS.forEach(function (a) {
        var v = n.getAttribute(a);
        if (v && /[A-Za-zÁÉÍÓÚáéíóúñ]/.test(v)) { var nv = t(v); if (nv !== v) n.setAttribute(a, nv); }
      });
      if ((n.nodeName === "INPUT" && /^(button|submit)$/i.test(n.type)) && n.value) { var nv2 = t(n.value); if (nv2 !== n.value) n.value = nv2; }
      for (var c = n.firstChild; c; c = c.nextSibling) trNodo(c);
    }
  }

  // ---- selector de idioma (botón de globo + menú) ----
  var GLOBE = '<svg class="i18n-g" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19"/><path d="M12 2.5c2.6 2.6 4 5.9 4 9.5s-1.4 6.9-4 9.5c-2.6-2.6-4-5.9-4-9.5s1.4-6.9 4-9.5z"/></svg>';
  var CHEV = '<svg class="i18n-ch" viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>';

  function cerrar(w) {
    var m = w.querySelector(".i18n-m");
    if (m && !m.hidden) { m.hidden = true; w.querySelector(".i18n-b").setAttribute("aria-expanded", "false"); }
  }
  function cerrarTodos(salvo) {
    [].forEach.call(document.querySelectorAll(".i18n"), function (w) { if (w !== salvo) cerrar(w); });
  }
  function elegir(l) {
    if (!VALID[l] || l === lang) { cerrarTodos(); return; }
    try { localStorage.setItem(LS, l); } catch (e) {}
    var u = location.href.replace(/([?&])lang=[^&#]*&?/, "$1").replace(/[?&]$/, "");
    if (u === location.href) location.reload(); else location.href = u;     // recarga en el idioma elegido
  }

  function selector(flota) {
    var w = document.createElement("div");
    w.className = "i18n" + (flota ? " flota" : "");
    w.setAttribute("data-noi18n", "");
    w.innerHTML = '<button type="button" class="i18n-b" aria-haspopup="listbox" aria-expanded="false" aria-label="Idioma / Language" title="Idioma / Language">' +
      GLOBE + '<span class="i18n-c">' + lang.toUpperCase() + '</span>' + CHEV + '</button>' +
      '<div class="i18n-m" role="listbox" aria-label="Idioma / Language" hidden>' +
      LANGS.map(function (l) {
        return '<button type="button" role="option" class="i18n-o' + (l[0] === lang ? " on" : "") + '" data-l="' + l[0] + '" lang="' + l[0] +
          '" aria-selected="' + (l[0] === lang ? "true" : "false") + '"><span>' + l[1] + '</span><small>' + l[0].toUpperCase() + '</small></button>';
      }).join("") + '</div>';
    var btn = w.querySelector(".i18n-b"), menu = w.querySelector(".i18n-m");
    function abrir(v) {
      menu.hidden = !v; btn.setAttribute("aria-expanded", v ? "true" : "false");
      if (v) { var on = menu.querySelector(".on") || menu.firstChild; on.focus(); if (on.scrollIntoView) on.scrollIntoView({ block: "nearest" }); }
    }
    btn.onclick = function (e) { e.stopPropagation(); cerrarTodos(w); abrir(menu.hidden); };
    menu.onclick = function (e) { var o = e.target.closest && e.target.closest(".i18n-o"); if (o) elegir(o.getAttribute("data-l")); };
    w.onkeydown = function (e) {
      var os = [].slice.call(menu.querySelectorAll(".i18n-o")), i = os.indexOf(document.activeElement);
      if (e.key === "Escape" && !menu.hidden) { abrir(false); btn.focus(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); if (menu.hidden) abrir(true); else os[(i + 1) % os.length].focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (!menu.hidden) os[i <= 0 ? os.length - 1 : i - 1].focus(); }
    };
    return w;
  }

  function botones() {
    if (!document.getElementById("i18nStyle")) {
      var st = document.createElement("style");
      st.id = "i18nStyle";
      st.textContent =
        '.i18n{position:relative;display:inline-block;font-family:inherit;z-index:9999;text-align:start}' +
        '.i18n.flota{position:fixed;top:12px;inset-inline-end:12px}' +
        '.i18n-b{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:7px 11px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.22);color:#e7eefb;font:700 12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.04em;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);transition:border-color .15s,color .15s}' +
        '.i18n-b:hover,.i18n-b[aria-expanded="true"]{border-color:rgba(255,201,74,.65);color:#fff}' +
        '.i18n-b:focus-visible,.i18n-o:focus-visible{outline:2px solid #ffd978;outline-offset:2px}' +
        '.i18n-g{flex:none;color:#ffd978}' +
        '.i18n-ch{flex:none;opacity:.7;transition:transform .15s}' +
        '.i18n-b[aria-expanded="true"] .i18n-ch{transform:rotate(180deg)}' +
        '.i18n-m{position:absolute;top:calc(100% + 8px);inset-inline-end:0;min-width:200px;max-height:min(70vh,430px);overflow-y:auto;padding:6px;border-radius:16px;background:rgba(10,16,32,.97);border:1px solid rgba(255,255,255,.25);box-shadow:0 20px 50px -12px rgba(0,0,0,.85);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);display:grid;gap:2px;text-align:start}' +
        '.i18n-m[hidden]{display:none}' +
        '.i18n-o{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:9px 12px;border-radius:10px;color:#dbe5f5;font:600 14px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;white-space:nowrap}' +
        '.i18n-o small{opacity:.55;font-weight:700;font-size:11px;letter-spacing:.05em}' +
        '.i18n-o:hover,.i18n-o:focus-visible{background:rgba(255,255,255,.1);color:#fff}' +
        '.i18n-o.on{background:linear-gradient(180deg,#ffd978,#d9a233);color:#1c1204}' +
        '.i18n-o.on small{opacity:.7}';
      document.head.appendChild(st);
      document.addEventListener("click", function (e) {
        [].forEach.call(document.querySelectorAll(".i18n"), function (w) { if (!w.contains(e.target)) cerrar(w); });
      });
    }
    var slots = [].slice.call(document.querySelectorAll("#i18nSlot,[data-i18n-slot]"));
    slots.forEach(function (s) { if (!s.querySelector(".i18n")) s.appendChild(selector(false)); });
    if (!slots.length && !document.querySelector(".i18n")) document.body.appendChild(selector(true));
  }

  window.I18N = { lang: lang, t: t, langs: LANGS, loc: LOCALE[lang] || "es-CO", pp: PAYPAL[lang] || "en_US", rtl: !!RTL[lang] };
  if (lang !== "es") {
    document.documentElement.lang = lang;
    var c = window.confirm, a = window.alert, pr = window.prompt;
    window.confirm = function (m) { return c.call(window, t(String(m))); };
    window.alert = function (m) { return a.call(window, t(String(m))); };
    window.prompt = function (m, d) { return pr.call(window, t(String(m)), d); };
  }
  if (RTL[lang]) document.documentElement.dir = "rtl";

  function iniciar() {
    botones();
    if (lang === "es") return;
    document.title = t(document.title);
    trNodo(document.body);
    new MutationObserver(function (ms) {
      ms.forEach(function (m) {
        if (m.type === "characterData") trNodo(m.target);
        else if (m.type === "attributes") trNodo(m.target);
        else m.addedNodes.forEach(trNodo);
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
