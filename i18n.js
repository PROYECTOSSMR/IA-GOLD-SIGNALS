/* Gold Trading Academy · idiomas (ES | EN)
 * - Botón «ES | EN» arriba a la derecha (dentro de #i18nSlot si existe; si no, flotante).
 * - Recuerda el idioma en este navegador (localStorage "gta_lang"). Por defecto: español.
 * - En inglés traduce los textos que aparecen en pantalla (también los que se crean después),
 *   los placeholder/title/alt, el título de la pestaña y los avisos confirm()/alert().
 * - Diccionario en window.I18N_DIC (claves en español: números = "#", "*" = cualquier texto).
 */
(function () {
  "use strict";
  // Idiomas con traducción revisada a mano (es, en) y con traducción automática (desde el inglés revisado).
  var REVISADOS = [["es", "🇪🇸", "Español"], ["en", "🇬🇧", "English"]];
  var AUTO = [["pt", "🇧🇷", "Português"], ["fr", "🇫🇷", "Français"], ["de", "🇩🇪", "Deutsch"], ["it", "🇮🇹", "Italiano"],
    ["nl", "🇳🇱", "Nederlands"], ["pl", "🇵🇱", "Polski"], ["ru", "🇷🇺", "Русский"], ["uk", "🇺🇦", "Українська"],
    ["tr", "🇹🇷", "Türkçe"], ["ar", "🇸🇦", "العربية"], ["fa", "🇮🇷", "فارسی"], ["hi", "🇮🇳", "हिन्दी"],
    ["zh-CN", "🇨🇳", "中文 (简体)"], ["zh-TW", "🇹🇼", "中文 (繁體)"], ["ja", "🇯🇵", "日本語"], ["ko", "🇰🇷", "한국어"],
    ["id", "🇮🇩", "Bahasa Indonesia"], ["ms", "🇲🇾", "Bahasa Melayu"], ["vi", "🇻🇳", "Tiếng Việt"], ["th", "🇹🇭", "ไทย"],
    ["fil", "🇵🇭", "Filipino"], ["sw", "🇰🇪", "Kiswahili"], ["he", "🇮🇱", "עברית"], ["el", "🇬🇷", "Ελληνικά"],
    ["ro", "🇷🇴", "Română"], ["cs", "🇨🇿", "Čeština"], ["sv", "🇸🇪", "Svenska"], ["hu", "🇭🇺", "Magyar"]];
  var TODOS = REVISADOS.concat(AUTO), CODIGOS = TODOS.map(function (x) { return x[0]; });
  var LS = "gta_lang", elegido = "es";
  try { var g = localStorage.getItem(LS); if (CODIGOS.indexOf(g) >= 0) elegido = g; } catch (e) {}
  var qs = /[?&]lang=([a-zA-Z-]+)/.exec(location.search);
  if (qs && CODIGOS.indexOf(qs[1]) >= 0) { elegido = qs[1]; try { localStorage.setItem(LS, elegido); } catch (e) {} }
  var auto = elegido !== "es" && elegido !== "en";        // traducción automática a otro idioma
  var lang = elegido === "es" ? "es" : "en";               // base revisada sobre la que trabaja

  var DIC = window.I18N_DIC || {}, FR = window.I18N_FR || {};
  var NUM = /\d+(?:[.,:\/]\d+)*/g;
  var EXACT = Object.create(null), WILD = [];
  var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
  Object.keys(DIC).forEach(function (k) {
    var n = k.replace(/\s+/g, " ").trim();
    if (n.indexOf("*") < 0) { EXACT[n] = DIC[k]; return; }
    var re = "^" + n.split(/(#|\*)/).map(function (p) {
      return p === "#" ? "(\\d+(?:[.,:\\/]\\d+)*)" : p === "*" ? "(.+?)" : esc(p);
    }).join("") + "$";
    WILD.push({ re: new RegExp(re), tr: DIC[k], key: n });
  });
  // Trozos: para textos armados con varias piezas (p. ej. "Suscríbete por " + precio + " USD al mes o …")
  // se traducen por partes, de la más larga a la más corta. Incluye las claves del diccionario de 5+ letras.
  var trozos = {};
  Object.keys(DIC).forEach(function (k) {
    var n = k.replace(/\s+/g, " ").trim();
    if (n.indexOf("*") < 0 && n.replace(/[^A-Za-zÁÉÍÓÚáéíóúÑñ]/g, "").length >= 5) trozos[n] = DIC[k];
  });
  Object.keys(FR).forEach(function (k) { trozos[k] = FR[k]; });
  var L = "A-Za-zÁÉÍÓÚáéíóúÑñ";
  var FRK = Object.keys(trozos).sort(function (a, b) { return b.length - a.length; }).map(function (k) {
    var cuerpo = k.split("#").map(esc).join("(\\d+(?:[.,:\\/]\\d+)*)");
    var ini = /^[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(k) ? "(^|[^" + L + "])" : "()";
    var fin = /[A-Za-zÁÉÍÓÚáéíóúÑñ]$/.test(k) ? "(?=$|[^" + L + "])" : "";
    return { re: new RegExp(ini + cuerpo + fin, "g"), tr: trozos[k] };
  });

  function rellenar(tr, vals) { var i = 0; return tr.replace(/#|\*/g, function (m) { return i < vals.length ? vals[i++] : m; }); }

  function t(s) {
    if (lang !== "en" || !s) return s;
    var lead = /^\s*/.exec(s)[0], trail = /\s*$/.exec(s)[0];
    var core = s.replace(/\s+/g, " ").trim();
    if (!core) return s;
    var nums = core.match(NUM) || [], key = core.replace(NUM, "#");
    if (EXACT[key] !== undefined) return lead + rellenar(EXACT[key], nums) + trail;
    for (var i = 0; i < WILD.length; i++) {
      var m = WILD[i].re.exec(core);
      if (m) return lead + rellenar(WILD[i].tr, m.slice(1)) + trail;
    }
    if (!/[áéíóúñÁÉÍÓÚÑ¿¡]|\b(el|la|los|las|de|del|que|en|tu|con|por|para|sin|y|es|se|al|un|una|día|días)\b/i.test(core) && !/[A-Za-z]{3,}/.test(core)) return s;
    var out = core, cambio = false;
    FRK.forEach(function (f) {
      out = out.replace(f.re, function () {
        var g = [].slice.call(arguments, 1, -2), pre = g.shift();
        cambio = true; return pre + rellenar(f.tr, g);
      });
    });
    return cambio ? lead + out + trail : s;
  }

  var ORIG = new WeakMap(), ATTRS = ["placeholder", "title", "alt", "aria-label"];
  function trNodo(n) {
    if (n.nodeType === 3) {
      var p = n.parentNode;
      if (!p || /^(SCRIPT|STYLE|TEXTAREA|CODE)$/.test(p.nodeName) || (p.closest && p.closest("[data-noi18n]"))) return;
      if (auto && p.closest && p.closest("font")) return;            // texto ya traducido por Google
      var v = n.nodeValue;
      if (!/[A-Za-zÁÉÍÓÚáéíóúñ]/.test(v)) return;
      var o = ORIG.get(n);
      if (o !== undefined && o.tr === v) return;          // ya traducido
      var nuevo = t(v);
      if (nuevo !== v) { ORIG.set(n, { es: v, tr: nuevo }); n.nodeValue = nuevo; }
    } else if (n.nodeType === 1) {
      if (/^(SCRIPT|STYLE)$/.test(n.nodeName) || n.hasAttribute("data-noi18n")) return;
      if (n.hasAttribute("data-en")) { n.innerHTML = n.getAttribute("data-en"); n.removeAttribute("data-en"); n.setAttribute("data-noi18n", ""); return; }  // frase con otro orden en inglés
      ATTRS.forEach(function (a) {
        var v = n.getAttribute(a);
        if (v && /[A-Za-zÁÉÍÓÚáéíóúñ]/.test(v)) { var nv = t(v); if (nv !== v) n.setAttribute(a, nv); }
      });
      if ((n.nodeName === "INPUT" && /^(button|submit)$/i.test(n.type)) && n.value) { var nv2 = t(n.value); if (nv2 !== n.value) n.value = nv2; }
      for (var c = n.firstChild; c; c = c.nextSibling) trNodo(c);
    }
  }

  function info(c) { for (var i = 0; i < TODOS.length; i++) if (TODOS[i][0] === c) return TODOS[i]; return TODOS[0]; }
  function cambiar(c) {
    if (c === elegido) return;
    try { localStorage.setItem(LS, c); } catch (e) {}
    borrarCookieGoogle();
    location.href = location.href.replace(/([?&])lang=[a-zA-Z-]+&?/, "$1").replace(/[?&]$/, "");
  }
  function boton() {
    if (document.getElementById("i18nBtn")) return;
    var yo = info(elegido);
    var b = document.createElement("div");
    b.id = "i18nBtn"; b.setAttribute("data-noi18n", ""); b.setAttribute("translate", "no"); b.className = "notranslate";
    var lista = function (arr) { return arr.map(function (x) {
      return '<li role="option" tabindex="-1" data-l="' + x[0] + '" aria-selected="' + (x[0] === elegido) + '"' + (x[0] === elegido ? ' class="on"' : "") +
        '><span class="f">' + x[1] + '</span><span>' + x[2] + '</span></li>'; }).join(""); };
    b.innerHTML = '<button type="button" class="i18nAbre" aria-haspopup="listbox" aria-expanded="false" aria-label="Idioma / Language">🌐 <b>' +
      (elegido.length > 3 ? elegido.slice(0, 2) : elegido).toUpperCase() + '</b> <span aria-hidden="true">▾</span></button>' +
      '<div class="i18nMenu" hidden><div class="t">✓ Revisada · Reviewed</div><ul role="listbox">' + lista(REVISADOS) +
      '</ul><div class="t">⚡ Automática · Auto</div><ul role="listbox">' + lista(AUTO) + '</ul></div>';
    var st = document.createElement("style");
    st.textContent = '#i18nBtn{position:relative;display:inline-block;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;z-index:9999}' +
      '#i18nBtn.flota{position:fixed;top:12px;right:12px}' +
      '#i18nBtn .i18nAbre{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:5px;font:600 12.5px/1 inherit;padding:7px 11px;border-radius:999px;color:inherit;' +
      'background:rgba(128,128,128,.14);border:1px solid rgba(128,128,128,.38);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}' +
      '#i18nBtn .i18nAbre b{letter-spacing:.04em}#i18nBtn .i18nAbre:focus-visible{outline:2px solid #ffd978;outline-offset:2px}' +
      '#i18nBtn .i18nMenu{position:absolute;right:0;top:calc(100% + 6px);width:240px;max-height:min(70vh,460px);overflow:auto;padding:6px;border-radius:14px;' +
      'background:#141a26;color:#eef2f8;border:1px solid rgba(255,255,255,.16);box-shadow:0 18px 50px -10px rgba(0,0,0,.7)}' +
      '#i18nBtn .t{font:700 10.5px/1 inherit;letter-spacing:.06em;text-transform:uppercase;color:#8fa0b8;padding:9px 10px 5px}' +
      '#i18nBtn ul{list-style:none;margin:0;padding:0}#i18nBtn li{display:flex;gap:9px;align-items:center;padding:8px 10px;border-radius:9px;cursor:pointer;font-size:13.5px}' +
      '#i18nBtn li:hover,#i18nBtn li:focus{background:rgba(255,255,255,.08);outline:none}#i18nBtn li.on{background:linear-gradient(180deg,#ffd978,#d9a233);color:#1c1204;font-weight:700}' +
      '#i18nBtn .f{font-size:16px;line-height:1}' +
      '.goog-te-banner-frame,#goog-gt-tt,.goog-te-balloon-frame,.skiptranslate>iframe{display:none!important}body{top:0!important}' +
      '.goog-text-highlight{background:none!important;box-shadow:none!important}';
    document.head.appendChild(st);
    var slot = document.getElementById("i18nSlot");
    if (slot) slot.appendChild(b); else { b.classList.add("flota"); document.body.appendChild(b); }
    var abre = b.querySelector(".i18nAbre"), menu = b.querySelector(".i18nMenu");
    var cerrar = function () { menu.hidden = true; abre.setAttribute("aria-expanded", "false"); };
    abre.onclick = function (e) { e.stopPropagation(); menu.hidden = !menu.hidden; abre.setAttribute("aria-expanded", String(!menu.hidden));
      if (!menu.hidden) { var o = menu.querySelector("li.on") || menu.querySelector("li"); o.focus(); o.scrollIntoView({ block: "nearest" }); } };
    document.addEventListener("click", function (e) { if (!b.contains(e.target)) cerrar(); });
    menu.addEventListener("keydown", function (e) {
      var items = [].slice.call(menu.querySelectorAll("li")), k = items.indexOf(document.activeElement);
      if (e.key === "Escape") { cerrar(); abre.focus(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); items[Math.min(items.length - 1, k + 1)].focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); items[Math.max(0, k - 1)].focus(); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (k >= 0) cambiar(items[k].getAttribute("data-l")); }
    });
    [].forEach.call(menu.querySelectorAll("li"), function (li) { li.onclick = function () { cambiar(li.getAttribute("data-l")); }; });
  }

  // ---- traducción automática con Google Translate (parte del inglés ya revisado)
  function borrarCookieGoogle() {
    var h = location.hostname, d = h.split(".").slice(-2).join(".");
    ["", "; domain=" + h, "; domain=." + h, "; domain=." + d].forEach(function (x) {
      document.cookie = "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/" + x; });
  }
  function iniciarAuto() {
    var h = location.hostname;
    document.cookie = "googtrans=/en/" + elegido + "; path=/";
    if (h.indexOf(".") > 0) document.cookie = "googtrans=/en/" + elegido + "; path=/; domain=." + h;
    document.documentElement.removeAttribute("translate");
    [].forEach.call(document.querySelectorAll('meta[name="google"][content="notranslate"]'), function (m) { m.remove(); });
    if (/^(ar|fa|he)$/.test(elegido)) document.documentElement.dir = "rtl";
    var d = document.createElement("div"); d.id = "google_translate_element"; d.style.display = "none"; document.body.appendChild(d);
    window.gtaTradInit = function () {
      try { new google.translate.TranslateElement({ pageLanguage: "en", includedLanguages: CODIGOS.filter(function (c) { return c !== "es"; }).join(","), autoDisplay: false }, "google_translate_element"); } catch (e) {}
    };
    var sc = document.createElement("script");
    sc.src = "https://translate.google.com/translate_a/element.js?cb=gtaTradInit";
    sc.onerror = function () {                                   // sin conexión con Google: queda en inglés
      var a = document.createElement("div"); a.className = "notranslate"; a.setAttribute("translate", "no"); a.setAttribute("data-noi18n", "");
      a.textContent = "Automatic translation is not available right now. Showing English.";
      a.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);background:#141a26;color:#eef2f8;padding:10px 14px;border-radius:10px;font:13px system-ui;z-index:9999;border:1px solid rgba(255,255,255,.2)";
      document.body.appendChild(a); setTimeout(function () { a.remove(); }, 6000);
    };
    document.head.appendChild(sc);
  }

  window.I18N = { lang: lang, elegido: elegido, auto: auto, t: t };
  if (lang === "en") {
    document.documentElement.lang = auto ? elegido : "en";
    var c = window.confirm, a = window.alert, pr = window.prompt;
    window.confirm = function (m) { return c.call(window, t(String(m))); };
    window.alert = function (m) { return a.call(window, t(String(m))); };
    window.prompt = function (m, d) { return pr.call(window, t(String(m)), d); };
  }
  function iniciar() {
    boton();
    if (lang !== "en") { borrarCookieGoogle(); return; }
    if (auto) iniciarAuto(); else borrarCookieGoogle();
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
