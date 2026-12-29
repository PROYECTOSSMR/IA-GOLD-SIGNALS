// Página pública de resultados de los robots. Por defecto Zona 9AM (/resultados_9am); ?c=z89 o ?c=fondeo para Zonas89.
(function () {
  "use strict";
  var PROY = "journal-trading-61c9d";
  var C = new URLSearchParams(location.search).get("c") || "9am";
  var COL = C === "fondeo" ? "resultados_z89_fondeo" : C === "z89" ? "resultados_z89" : "resultados_9am";
  var ES9 = COL === "resultados_9am";
  var CFG = ES9 ? {
    titulo: 'Robot <span>Zona 9AM</span> · resultados reales',
    lead: 'Opera oro (XAU/USD) a las 9:00 de Nueva York en la zona 1, 4 o 1-4 (o en la zona 4 nueva que se está formando). SL 20 pips, TP 40; a +30 el guardián asegura +20, a +38 quita el TP y asegura +30, y luego sube el stop cada +20. Cada operación se publica aquí sola, en cuanto se cierra. Sin editar ni borrar nada.',
    horario: 'El robot entra a las 9:00 de Nueva York, días hábiles.',
    prueba: { gana: 49, media: 3.6, mes: 3.7 },
    nota: 'La prueba de referencia es de octubre a diciembre de 2026 con datos reales de MT5 (59 operaciones, con spread). Cuenta demo.',
    doc: 'Zona 9AM · Resultados en vivo · Gold Trading Academy'
  } : {
    titulo: 'Robot <span>Zonas89</span> · resultados reales',
    lead: 'Opera oro (XAU/USD) solo con la regla Zonas89: zonas de 1H y 4H, EMA 50, entrada entre 9:00 y 11:00 de Nueva York, SL 20 pips, break-even a +20, mitad en +30 y cierre a las 16:00. Cada operación se publica aquí sola, en cuanto se cierra. Sin editar ni borrar nada.',
    horario: 'El robot busca entrada de 9:00 a 11:00 de Nueva York, días hábiles.',
    prueba: { gana: 55, media: 5.6, mes: 1.6 },
    nota: 'La prueba de referencia es de 2024 a 2026 con la misma regla y filtros (sin FOMC/IPC/NFP, a favor de la tendencia diaria y sin días muy tranquilos). Cuenta demo.',
    doc: 'Zonas89 · Resultados en vivo · Gold Trading Academy'
  };
  var BASE = "https://firestore.googleapis.com/v1/projects/" + PROY + "/databases/(default)/documents/" + COL;
  var PRUEBA = CFG.prueba;
  var MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function val(f) {
    if (!f) return null;
    if ("stringValue" in f) return f.stringValue;
    if ("doubleValue" in f) return +f.doubleValue;
    if ("integerValue" in f) return +f.integerValue;
    if ("booleanValue" in f) return !!f.booleanValue;
    return null;
  }
  function doc(d) { var o = {}, f = d.fields || {}; for (var k in f) o[k] = val(f[k]); o.id = d.name.split("/").pop(); return o; }
  function sg(x, dec) { x = +x || 0; return (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(dec == null ? 1 : dec); }
  function cls(x) { return x > 0 ? "up" : x < 0 ? "dn" : "mut"; }
  function fecha(s) { if (!s) return ""; var p = s.slice(0, 10).split("-"); return p[2] + " " + MESES[+p[1] - 1] + " " + p[0].slice(2); }

  function leerTodo(token, acc) {
    var url = BASE + "?pageSize=300" + (token ? "&pageToken=" + encodeURIComponent(token) : "");
    return fetch(url).then(function (r) {
      if (r.status === 404) return { documents: [] };
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) {
      acc = acc.concat((j.documents || []).map(doc));
      return j.nextPageToken ? leerTodo(j.nextPageToken, acc) : acc;
    });
  }

  function curva(ops) {
    var W = 640, H = 240, P = 28;
    if (!ops.length) { $("curva").innerHTML = '<div class="vacio">Todavía no hay operaciones cerradas.</div>'; return; }
    var eq = [0], s = 0;
    ops.forEach(function (o) { s += o.r; eq.push(s); });
    var mn = Math.min.apply(null, eq), mx = Math.max.apply(null, eq);
    if (mx - mn < 2) { mx += 1; mn -= 1; }
    var x = function (i) { return P + (W - 2 * P) * i / Math.max(1, eq.length - 1); };
    var y = function (v) { return H - P - (H - 2 * P) * (v - mn) / (mx - mn); };
    var d = eq.map(function (v, i) { return (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); }).join(" ");
    var area = d + " L" + x(eq.length - 1).toFixed(1) + " " + y(mn).toFixed(1) + " L" + x(0) + " " + y(mn).toFixed(1) + " Z";
    var col = s >= 0 ? "#45f5b5" : "#ff7d8a";
    var g = "";
    var paso = Math.max(1, Math.ceil((mx - mn) / 5));
    for (var v = Math.ceil(mn / paso) * paso; v <= mx; v += paso)
      g += '<line x1="' + P + '" x2="' + (W - P) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="rgba(255,255,255,' + (v === 0 ? .35 : .08) + ')"' + (v === 0 ? ' stroke-dasharray="4 4"' : "") + '/>' +
        '<text x="' + (P - 6) + '" y="' + (y(v) + 4) + '" fill="#aab6c8" font-size="11" text-anchor="end" font-family="Space Grotesk">' + v + '</text>';
    $("curva").innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Curva de resultados acumulados en R">' +
      '<defs><linearGradient id="ga" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="' + col + '" stop-opacity=".28"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></linearGradient></defs>' +
      g + '<path d="' + area + '" fill="url(#ga)"/><path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<circle cx="' + x(eq.length - 1) + '" cy="' + y(s) + '" r="4.5" fill="' + col + '"/></svg>';
    $("curvaTxt").textContent = sg(s) + " R";
  }

  function pintar(todo) {
    var vivo = null, ops = [];
    todo.forEach(function (o) { if (o.id === "_vivo") vivo = o; else if (typeof o.r === "number") ops.push(o); });
    ops.sort(function (a, b) { return (a.cierre || a.fecha || "").localeCompare(b.cierre || b.fecha || ""); });
    var n = ops.length, R = 0, pips = 0, gan = 0, pico = 0, caida = 0;
    ops.forEach(function (o) { R += o.r; pips += o.pips; if (o.pips > 0) gan++; pico = Math.max(pico, R); caida = Math.max(caida, pico - R); });
    $("kR").innerHTML = '<span class="' + cls(R) + '">' + sg(R) + " R</span>";
    $("kRs").textContent = "≈ " + sg(R) + " % de la cuenta con 1 % de riesgo";
    $("kN").textContent = n;
    $("kNs").textContent = n ? "desde " + fecha(ops[0].fecha) : "";
    $("kG").textContent = n ? Math.round(gan * 100 / n) + " %" : "—";
    $("kGs").textContent = n ? gan + " de " + n : "";
    $("kP").innerHTML = '<span class="' + cls(pips) + '">' + sg(pips) + "</span>";
    $("kPs").textContent = n ? sg(pips / n) + " por operación" : "";
    $("kD").textContent = n ? "−" + caida.toFixed(1) + " R" : "—";
    curva(ops);

    // por mes
    var m = {}, orden = [];
    ops.forEach(function (o) { var k = (o.fecha || "").slice(0, 7); if (!m[k]) { m[k] = { n: 0, g: 0, r: 0, p: 0 }; orden.push(k); } m[k].n++; m[k].r += o.r; m[k].p += o.pips; if (o.pips > 0) m[k].g++; });
    $("meses").innerHTML = orden.length ? '<table class="cmp"><tr><th>Mes</th><th>Ops</th><th>Ganadoras</th><th>Pips</th><th>R</th></tr>' +
      orden.slice().reverse().map(function (k) { var x = m[k], p = k.split("-"); return "<tr><td>" + MESES[+p[1] - 1] + " " + p[0] + "</td><td>" + x.n + "</td><td>" + Math.round(x.g * 100 / x.n) + ' %</td><td class="' + cls(x.p) + '">' + sg(x.p) + '</td><td class="' + cls(x.r) + '">' + sg(x.r) + "</td></tr>"; }).join("") + "</table>"
      : '<div class="vacio">Sin meses todavía.</div>';

    // real frente a la prueba
    var meses = Math.max(1, orden.length);
    $("prueba").innerHTML = '<table class="cmp"><tr><th></th><th>Real</th><th>Prueba</th></tr>' +
      "<tr><td>Ganadoras</td><td>" + (n ? Math.round(gan * 100 / n) + " %" : "—") + "</td><td>" + PRUEBA.gana + " %</td></tr>" +
      "<tr><td>Pips por operación</td><td class=\"" + cls(pips) + "\">" + (n ? sg(pips / n) : "—") + "</td><td>" + sg(PRUEBA.media) + "</td></tr>" +
      "<tr><td>R por mes</td><td class=\"" + cls(R) + "\">" + (n ? sg(R / meses) : "—") + "</td><td>" + sg(PRUEBA.mes) + "</td></tr></table>" +
      '<p class="mut" style="font-size:12.5px;margin:10px 0 0">Con pocas operaciones la diferencia puede ser grande por azar. Se vuelve confiable a partir de unas 40–50 operaciones.</p>';

    // operaciones
    $("opsTxt").textContent = n ? "más recientes primero" : "";
    $("ops").innerHTML = n ? '<table class="cmp"><tr><th>Fecha</th><th>Lado</th><th>Zona</th><th>Entrada</th><th>Salida</th><th>Resultado</th><th>Pips</th><th>R</th></tr>' +
      ops.slice().reverse().map(function (o) {
        return "<tr><td>" + fecha(o.fecha) + ' <span class="mut">' + esc((o.fecha || "").slice(11)) + "</span></td>" +
          '<td class="' + (o.dir === 1 ? "up" : "dn") + '">' + (o.dir === 1 ? "▲ Compra" : "▼ Venta") + "</td>" +
          "<td>" + esc(o.tipo) + "</td><td>" + (+o.entrada).toFixed(2) + "</td><td>" + (+o.salida).toFixed(2) + "</td>" +
          '<td><span class="chip">' + esc(o.estado) + "</span></td>" +
          '<td class="' + cls(o.pips) + '">' + sg(o.pips) + '</td><td class="' + cls(o.r) + '">' + sg(o.r, 2) + "</td></tr>";
      }).join("") + "</table>" : '<div class="vacio">Las operaciones aparecerán aquí en cuanto el robot cierre la primera.</div>';

    // hoy
    if (!vivo) { $("hoy").innerHTML = '<div class="vacio">Sin datos de hoy todavía.</div>'; }
    else {
      var h = "";
      if (vivo.hay && vivo.dir) {
        h += '<b class="dir ' + (vivo.dir === 1 ? "up" : "dn") + '">' + (vivo.dir === 1 ? "▲ COMPRA" : "▼ VENTA") + "</b>" +
          '<div class="mut" style="margin:2px 0 8px">' + esc(vivo.tipo) + " · " + esc(vivo.paso) + "</div>" +
          '<div class="lin"><span>Entrada</span><b>' + (+vivo.entrada).toFixed(2) + "</b></div>" +
          '<div class="lin"><span>Stop loss</span><b class="dn">' + (vivo.be ? (+vivo.entrada).toFixed(2) + " (en la entrada)" : (+vivo.sl).toFixed(2)) + "</b></div>" +
          '<div class="lin"><span>Estado</span><b>' + esc(vivo.estado) + (vivo.media ? " · ½ cobrada" : "") + "</b></div>" +
          '<div class="lin"><span>Pips</span><b class="' + cls(vivo.pips) + '">' + sg(vivo.pips) + "</b></div>";
      } else {
        h += '<b style="font:700 18px var(--num)">' + esc(vivo.estado || "Sin operación") + "</b>" +
          (vivo.nota ? '<div class="mut" style="margin-top:6px">' + esc(vivo.nota) + "</div>" : "") +
          '<div class="mut" style="margin-top:10px;font-size:13px">' + esc(CFG.horario) + '</div>';
      }
      $("hoy").innerHTML = h;
      $("hoyAct").textContent = vivo.actualizado ? "act. " + vivo.actualizado.slice(11) + " NY" : "";
    }
    var ahora = new Date();
    $("act").textContent = "En vivo · " + ahora.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
  }

  function textos() {
    document.title = CFG.doc;
    $("tit").innerHTML = CFG.titulo;
    $("lead").textContent = CFG.lead;
    $("notaPrueba").textContent = CFG.nota;
  }

  function cargar() {
    leerTodo(null, []).then(pintar).catch(function (e) {
      $("act").textContent = "Sin conexión";
      $("hoy").innerHTML = '<div class="vacio">No se pudieron leer los resultados (' + esc(e.message) + ").</div>";
    });
  }
  textos();
  cargar();
  setInterval(cargar, 60000);
})();
