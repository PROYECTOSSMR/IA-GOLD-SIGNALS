/* Gold Trading Academy · idiomas (ES | EN)
 * - Botón «ES | EN» arriba a la derecha (dentro de #i18nSlot si existe; si no, flotante).
 * - Recuerda el idioma en este navegador (localStorage "gta_lang"). Por defecto: español.
 * - En inglés traduce los textos que aparecen en pantalla (también los que se crean después),
 *   los placeholder/title/alt, el título de la pestaña y los avisos confirm()/alert().
 * - Diccionario en window.I18N_DIC (claves en español: números = "#", "*" = cualquier texto).
 */
(function () {
  "use strict";
  var LS = "gta_lang", lang = "es";
  try { lang = localStorage.getItem(LS) === "en" ? "en" : "es"; } catch (e) {}
  var qs = /[?&]lang=(es|en)\b/.exec(location.search);
  if (qs) { lang = qs[1]; try { localStorage.setItem(LS, lang); } catch (e) {} }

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
  var FRK = Object.keys(FR).sort(function (a, b) { return b.length - a.length; }).map(function (k) {
    return { re: new RegExp("(^|[^A-Za-zÁÉÍÓÚáéíóúÑñ])" + esc(k) + "(?=$|[^A-Za-zÁÉÍÓÚáéíóúÑñ])", "g"), tr: FR[k] };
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

  function boton() {
    if (document.getElementById("i18nBtn")) return;
    var b = document.createElement("div");
    b.id = "i18nBtn"; b.setAttribute("data-noi18n", "");
    b.setAttribute("role", "group"); b.setAttribute("aria-label", "Idioma / Language");
    b.innerHTML = '<button type="button" data-l="es">ES</button><button type="button" data-l="en">EN</button>';
    var st = document.createElement("style");
    st.textContent = '#i18nBtn{display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);font-family:inherit;z-index:9999}' +
      '#i18nBtn.flota{position:fixed;top:12px;right:12px}' +
      '#i18nBtn button{all:unset;cursor:pointer;font:700 12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.04em;padding:6px 10px;border-radius:999px;color:#b9c6d9}' +
      '#i18nBtn button.on{background:linear-gradient(180deg,#ffd978,#d9a233);color:#1c1204;box-shadow:0 0 14px -3px rgba(255,201,74,.8)}' +
      '#i18nBtn button:focus-visible{outline:2px solid #ffd978;outline-offset:2px}';
    document.head.appendChild(st);
    var slot = document.getElementById("i18nSlot");
    if (slot) slot.appendChild(b); else { b.className = "flota"; document.body.appendChild(b); }
    [].forEach.call(b.querySelectorAll("button"), function (x) {
      x.classList.toggle("on", x.getAttribute("data-l") === lang);
      x.setAttribute("aria-pressed", x.getAttribute("data-l") === lang ? "true" : "false");
      x.onclick = function () {
        var l = x.getAttribute("data-l");
        if (l === lang) return;
        try { localStorage.setItem(LS, l); } catch (e) {}
        var u = location.href.replace(/([?&])lang=(es|en)&?/, "$1").replace(/[?&]$/, "");
        location.href = u;                                   // recarga en el idioma elegido
      };
    });
  }

  window.I18N = { lang: lang, t: t };
  if (lang === "en") {
    document.documentElement.lang = "en";
    var c = window.confirm, a = window.alert, pr = window.prompt;
    window.confirm = function (m) { return c.call(window, t(String(m))); };
    window.alert = function (m) { return a.call(window, t(String(m))); };
    window.prompt = function (m, d) { return pr.call(window, t(String(m)), d); };
  }
  function iniciar() {
    boton();
    if (lang !== "en") return;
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
