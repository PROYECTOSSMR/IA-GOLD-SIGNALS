// IA Gold Signals · app (módulo)
// Evita que la app se cargue dentro de otra página (clickjacking)
if (window.top !== window.self) { try { window.top.location = window.self.location; } catch (e) { document.documentElement.innerHTML = ""; } }
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { createChart, CandlestickSeries, HistogramSeries, LineStyle, createSeriesMarkers } from "./lightweight-charts.mjs";
import { getFirestore, doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, limit, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// ====== CONFIGURACIÓN (mismo proyecto Firebase del Journal) ======
const FB = {
  apiKey: "AIzaSyCXmGNXBVFolxqdeRvTVFg-_6iw-NnDCHc",
  authDomain: "journal-trading-61c9d.firebaseapp.com",
  projectId: "journal-trading-61c9d",
  storageBucket: "journal-trading-61c9d.firebasestorage.app",
  messagingSenderId: "106942864827",
  appId: "1:106942864827:web:abdd6d2ff5193b1a9af89e"
};
const ADMIN_UID = "RzmhYB8ndpbslZ982ufSluTlxNG3";
const WHATSAPP = "573003840905";
const PRECIO = "Señales: 29 USD/mes · 249 USD/año · 999 USD de por vida · Pro: 59 USD/mes · 499 USD/año";
const esVida = d => !!d && d.getFullYear() >= 2090;   // acceso de por vida = vence en 2099
// ---- pagos con PayPal (la activación la hace el servidor de pagos al recibir el aviso de PayPal) ----
const PAYPAL_CLIENT = "BAAmk6dSuJboyaeUmhSWrmyzdcIc8stgWh0SPDtMy4e62XypHPkdMhHQ0RycxNYbtCRJjgtY6LJ4gaWuVM";   // LIVE (dinero real)
const PLANES = {mensual:{usd:"29.00",txt:"Mensual",det:"29 USD · 30 días"},anual:{usd:"249.00",txt:"Anual",det:"249 USD · 12 meses (20,75 USD/mes)"},vida:{usd:"999.00",txt:"De por vida",det:"999 USD · pago único, acceso para siempre"},pmensual:{usd:"59.00",txt:"Pro mensual",det:"59 USD · 30 días"},panual:{usd:"499.00",txt:"Pro anual",det:"499 USD · 12 meses (41,58 USD/mes)"}};
const PAYPAL_ACTIVO = true;    // false = botones ocultos para los clientes (modo prueba); se ven solo con ?prueba_pago=1
const PP_VISIBLE = PAYPAL_ACTIVO || new URLSearchParams(location.search).get("prueba_pago")==="1";
let PLAN_URL = (new URLSearchParams(location.search).get("plan")||"").toLowerCase();
const SERVIDOR = "https://iags-pagos.sanfel0586.workers.dev";            // servidor de pagos (Cloudflare)
const PAGO_WOMPI = new URLSearchParams(location.search).get("pago")==="wompi";   // volvió del checkout de Wompi
if(!PLANES[PLAN_URL])PLAN_URL="";
const DIAS_PRUEBA = 7;
const PREMIO_MES = 7, PREMIO_ANUAL = 30;           // días gratis para quien recomienda, cuando su recomendado paga
const ARCHIVO_EX5 = "IA_Senales_Pro.ex5";          // súbelo a esta misma carpeta del repositorio

const app = initializeApp(FB), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
document.querySelectorAll(".anio").forEach(e => e.textContent = new Date().getFullYear());
const toast = t => { const e = $("toast"); e.textContent = t; e.classList.remove("hide"); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.add("hide"), 2600); };

const ACT = {
  oro:    { nom: "ORO",    sub: "XAU/USD", color: "var(--gold)", u: "pips", dec: 2, acierto: "51%" },
  nasdaq: { nom: "NASDAQ", sub: "USTEC · NAS100", color: "var(--blue)", u: "pts", dec: 1, acierto: "52%" }
};
const NIV = ["MUY TRANQUILA","TRANQUILA","NORMAL","ACTIVA","EXPLOSIVA"];
const NIVB = ["Muy tranquila","Tranquila","Normal","Activa","Explosiva"];
const NIVC = ["var(--l0)","var(--l1)","var(--l2)","var(--l3)","var(--l4)"];
const tvOk = s => /^[A-Za-z0-9_.-]{2,40}$/.test(s);
const hoyNY = () => new Intl.DateTimeFormat("en-CA", {timeZone: "America/New_York"}).format(new Date());
const fmtF = f => { if (!f) return "—"; const [y,m,d] = f.split("-"); return `${d}/${m}/${y}`; };
const n0 = v => Math.round(Number(v) || 0).toLocaleString("es-CO");
const fFecha = f => /^\d{4}-\d{2}-\d{2}$/.test(f||"") ? f.slice(8,10)+"/"+f.slice(5,7)+"/"+f.slice(0,4) : (f||"");

const REF=(()=>{try{const r=(new URLSearchParams(location.search).get("ref")||"").replace(/[^A-Za-zÁÉÍÓÚáéíóúÑñÜü0-9._ -]/g,"");if(r){localStorage.setItem("iags_ref",r.slice(0,40));return r.slice(0,40)}return localStorage.getItem("iags_ref")||""}catch(e){return ""}})();
let uid = null, esAdmin = false, nombre = "", perfil = null, subs = [], tab = "hoy", modo = "in", registrando = false;

// ====== cuentas (mismo formato de usuario que el Journal) ======
function emailDe(u){const s=u.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9._-]/g,"-").replace(/\.{2,}/g,".").replace(/^[.-]+|[.]+$/g,"");return s.length>=3?s+"@journal.app":null}
function msgErr(e){const c=(e&&e.code)||"";return ({
  "auth/email-already-in-use":"Ese usuario ya existe. Si es tuyo (por ejemplo del Journal), usa «Entrar».",
  "auth/invalid-credential":"Usuario o contraseña incorrectos","auth/wrong-password":"Usuario o contraseña incorrectos",
  "auth/user-not-found":"Usuario o contraseña incorrectos","auth/invalid-login-credentials":"Usuario o contraseña incorrectos",
  "auth/weak-password":"La contraseña es muy débil (mínimo 6 caracteres)","auth/too-many-requests":"Demasiados intentos. Espera unos minutos.",
  "auth/network-request-failed":"Sin conexión a internet","auth/unauthorized-domain":"Este dominio no está autorizado en Firebase (Authentication → Configuración → Dominios autorizados)",
  "permission-denied":"Sin permiso: revisa que las reglas de Firestore de IA estén publicadas"}[c]) || ("Error: " + (c || (e && e.message) || "desconocido"));}
function setModo(m){modo=m;$("lTIn").className=m==="in"?"on":"";$("lTNew").className=m==="new"?"on":"";
  $("lNewBox").classList.toggle("hide",m!=="new");$("lBtn").textContent=m==="in"?"Entrar":"Crear mi cuenta";$("lErr").textContent="";}
$("lTIn").onclick=()=>setModo("in");$("lTNew").onclick=()=>setModo("new");
["lUser","lPass","lPass2"].forEach(id=>$(id).onkeydown=e=>{if(e.key==="Enter")login()});
$("lBtn").onclick=login;
if(REF){$("lRef").textContent="🎁 Te invitó "+REF+". Crea tu cuenta y prueba 7 días gratis.";$("lRef").classList.remove("hide");setModo("new")}

function pantalla(p){["cargando","login","espera","app"].forEach(x=>$(x).classList.toggle("hide",x!==p));}

function login(){
  const n=$("lUser").value.trim(),p=$("lPass").value,E=$("lErr");E.textContent="";
  if(!n){E.textContent="Escribe tu usuario";return}
  if(!p){E.textContent="Escribe tu contraseña";return}
  const em=emailDe(n);if(!em){E.textContent="Usuario no válido (mínimo 3 letras o números)";return}
  if(modo==="in"){signInWithEmailAndPassword(auth,em,p).catch(e=>E.textContent=msgErr(e));return}
  if(!/^[A-Za-zÁÉÍÓÚáéíóúÑñÜü0-9._ -]{3,20}$/.test(n)){E.textContent="Usuario: 3 a 20 caracteres (letras, números, espacio, punto o guion)";return}
  if(p.length<8||!/[A-Za-z]/.test(p)||!/[0-9]/.test(p)){E.textContent="La contraseña debe tener al menos 8 caracteres, con letras y números";return}
  if(p.toLowerCase().includes(n.toLowerCase())){E.textContent="La contraseña no puede contener tu usuario";return}
  if(p!==$("lPass2").value){E.textContent="Las contraseñas no coinciden";return}
  const tv=$("lTV").value.trim().replace(/^@/,"");if(tv&&!tvOk(tv)){E.textContent="Usuario de TradingView no válido (letras, números, punto, guion o guion bajo)";return}
  registrando=true;
  createUserWithEmailAndPassword(auth,em,p).then(c=>setDoc(doc(db,"ia_usuarios",c.user.uid),perfilPrueba(n,tv))
    .then(()=>{registrando=false;iniciar(c.user)})).catch(e=>{registrando=false;E.textContent=msgErr(e)});
}
onAuthStateChanged(auth,u=>{if(registrando)return;if(!u){uid=null;pantalla("login");return}iniciar(u)});

function perfilPrueba(n,tv){const p={nombre:n,estado:"activo",prueba:true,vence:Timestamp.fromDate(new Date(Date.now()+DIAS_PRUEBA*864e5)),creado:serverTimestamp()};
  if(REF&&REF.toLowerCase()!==String(n).toLowerCase())p.ref=REF;if(tv)p.tv=tv;return p}
async function iniciar(u){
  uid=u.uid;esAdmin=uid===ADMIN_UID;
  try{
    if(esAdmin){nombre="Administrador";perfil=null;return entrar()}
    const ref=doc(db,"ia_usuarios",uid);let d=await getDoc(ref);
    if(!d.exists()){nombre=(u.email||"usuario").split("@")[0];await setDoc(ref,perfilPrueba(nombre));d=await getDoc(ref)}
    perfil=d.data();nombre=perfil.nombre||"";
    const vence=perfil.vence&&perfil.vence.toDate?perfil.vence.toDate():null;
    if(perfil.estado==="activo"&&vence&&vence>new Date())return entrar();
    espera(perfil.estado==="bloqueado"?"bloqueado":(perfil.estado==="activo"?"vencida":"pendiente"),vence);
  }catch(e){pantalla("login");$("lErr").textContent=msgErr(e)}
}
function espera(est,vence){
  pantalla("espera");
  const T={pendiente:"Suscripción pendiente",vencida:perfil&&perfil.prueba?"Tu prueba gratis terminó":"Suscripción vencida",bloqueado:"Acceso bloqueado"}[est];
  const M={pendiente:`Hola ${nombre}. Tu cuenta está creada. Activa el Indicador IA (${PRECIO}) pagando aquí abajo con PayPal o tarjeta: se activa solo en segundos.`,
    vencida:perfil&&perfil.prueba?`Hola ${nombre}. Tu prueba gratis de ${DIAS_PRUEBA} días terminó. Suscríbete aquí abajo (${PRECIO}) para seguir recibiendo las señales.`
      :`Hola ${nombre}. Tu suscripción venció el ${vence?vence.toLocaleDateString("es-CO"):"—"}. Renuévala aquí abajo (${PRECIO}) para seguir recibiendo las señales.`,
    bloqueado:"Tu acceso fue desactivado. Comunícate por WhatsApp."}[est];
  $("esT").textContent=T;$("esM").textContent=M;
  if(est!=='bloqueado')pagos($("esPago"));else $("esPago").innerHTML='';
  $("esW").textContent=est==="bloqueado"?"Escribir por WhatsApp":"Prefiero pagar por WhatsApp";
  $("esW").href=`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Hola, quiero ${est==="vencida"?"renovar":"activar"} el Indicador IA Gold Signals. Mi usuario es: ${nombre}`)}`;
}
$("esR").onclick=()=>{if(auth.currentUser)iniciar(auth.currentUser)};
$("esS").onclick=()=>signOut(auth).then(()=>location.reload());
$("tSalir").onclick=()=>signOut(auth).then(()=>location.reload());

// ====== app ======
function bannerPrueba(){const bp=$("bPrueba");
  if(!esAdmin&&perfil&&perfil.prueba&&perfil.vence){const d=Math.max(0,Math.ceil((perfil.vence.toDate()-new Date())/864e5));
    bp.innerHTML=`<span><b style="color:var(--gold)">Prueba gratis</b> · te ${d===1?"queda 1 día":"quedan "+d+" días"}</span><button class="btn sm" id="bpPagar">Ver planes y suscribirme</button>`;
    $("bpPagar").onclick=()=>mostrar("cuenta");
    bp.classList.remove("hide")}else bp.classList.add("hide")}
let unsub=[];
function entrar(){
  pantalla("app");
  $("hola").textContent="Gold Trading Academy · "+(esAdmin?"Administrador":`Hola, ${nombre}`);
  $("tAdm").classList.toggle("hide",!esAdmin);
  bannerPrueba();
  unsub.forEach(f=>f());unsub=[];
  Object.keys(G).forEach(k=>{try{G[k].ch.remove()}catch(e){}delete G[k]});
  for(const a of ["oro","nasdaq"]){
    $("c-"+a).innerHTML=`<div id="s-${a}"></div><div class="sep"></div>
      <div class="fila"><div class="cab" id="gt-${a}">Gráfico en vivo · velas ${TFN()} (hora NY)</div><span class="estado" id="gv-${a}"><i style="background:var(--mut)"></i>—</span></div>
      <div class="tfs"><button class="tfb${TF===5?" on":""}" data-tf="5">5 min</button><button class="tfb${TF===15?" on":""}" data-tf="15">15 min</button><button class="tfb${TF===60?" on":""}" data-tf="60">1 hora</button><span class="mut" id="gs-${a}"></span></div>
      <div id="gr-${a}" class="mut" style="font-size:12.5px;margin:6px 0 4px"></div><div class="rec" id="gb-${a}"><i></i></div>
      <div class="graf" id="g-${a}"></div>
      <div class="ley"><span><i style="background:var(--dn)"></i>Techo IA</span><span><i style="background:var(--up)"></i>Piso IA</span><span><i style="background:var(--gold)"></i>Rango medio</span><span><i class="caja"></i>Sesión 9:00–16:00</span></div>`;
    pintar(a,null);
    unsub.push(onSnapshot(doc(db,"senales_ia",a),
      s=>{vivo(true);SEN[a]=s.exists()?s.data():null;pintar(a,SEN[a]);dibujar(a)},
      e=>{vivo(false,e);$("s-"+a).innerHTML=`<p class="mut">${esc(msgErr(e))}</p>`}));
  }
  unsub.push(onSnapshot(doc(db,"senal_9am","_hoy"),
    s=>{const ant=Z9&&Z9.fase;Z9=s.exists()?s.data():null;if(Z9&&Z9.fase!==ant)cargarZ9H();pintar("oro",SEN.oro||null)},()=>{}));
  cargarZ9H();
  subVelas(true);
  if(esAdmin)contarPend();
  mostrar((PLAN_URL||PAGO_WOMPI)&&!esAdmin?"cuenta":"hoy");
  if(PAGO_WOMPI&&!esAdmin){history.replaceState(null,"",location.pathname);toast("Estamos confirmando tu pago con Wompi…");esperarActivacion()}
}

// ====== gráfico en vivo (Lightweight Charts™ de TradingView) ======
// La app de Windows del administrador sube cada minuto las velas M5 a senales_ia_velas/{oro|nasdaq}.
const SEN={}, VEL={}, G={};
let TF=15; try{const v=+localStorage.getItem("iags_tf");if([5,15,60].includes(v))TF=v}catch(e){}
const TFN=()=>TF===60?"de 1 hora":`de ${TF} min`;
// cambiar entre velas de 5 y 15 minutos (se recuerda en este navegador)
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest(".tfb");if(!b)return;
  TF=+b.dataset.tf;try{localStorage.setItem("iags_tf",String(TF))}catch(e){}
  document.querySelectorAll(".tfb").forEach(x=>x.classList.toggle("on",+x.dataset.tf===TF));
  for(const a of ["oro","nasdaq"]){const t=$("gt-"+a);if(t)t.textContent=`Gráfico en vivo · velas ${TFN()} (hora NY)`;if(G[a])G[a].encuadre=false;dibujar(a)}});
// agrupa las velas de 5 min en velas de `tf` minutos
function agrupar(V,tf){
  if(tf===5)return V.t.map((t,i)=>({t,o:V.o[i],h:V.h[i],l:V.l[i],c:V.c[i]}));
  const P=tf*60,out=[];
  V.t.forEach((t,i)=>{const b=t-(t%P),u=out[out.length-1];
    if(u&&u.t===b){u.h=Math.max(u.h,V.h[i]);u.l=Math.min(u.l,V.l[i]);u.c=V.c[i]}
    else out.push({t:b,o:V.o[i],h:V.h[i],l:V.l[i],c:V.c[i]})});
  return out}
const SIM_OK={oro:/XAU|GOLD/i,nasdaq:/NAS|USTEC|US100|NDX|TECH|NQ/i};
let unsubV=[];
function subVelas(on){
  unsubV.forEach(f=>f());unsubV=[];
  if(!on)return;
  for(const a of ["oro","nasdaq"])unsubV.push(onSnapshot(doc(db,"senales_ia_velas",a),s=>{VEL[a]=s.exists()?s.data():null;dibujar(a)},()=>{}));
}
// ahorra lecturas: solo escucha las velas con la app visible y en la pestaña "Señal de hoy"
document.addEventListener("visibilitychange",()=>{if(auth.currentUser&&!$("app").classList.contains("hide"))subVelas(!document.hidden&&tab==="hoy")});
const css=v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function alfa(hex,a){const h=hex.replace("#","");const n=parseInt(h.length===3?h.split("").map(x=>x+x).join(""):h,16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`}
function offNY(t){ // segundos que hay que sumar a un tiempo UTC para mostrar la hora de Nueva York
  const d=new Date(t*1000),p={};new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}).formatToParts(d).forEach(x=>p[x.type]=x.value);
  return (Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second)-d.getTime())/1000}
function crearGraf(a){
  const el=$("g-"+a);if(!el)return null;
  const ch=createChart(el,{autoSize:true,layout:{background:{color:"transparent"},textColor:css("--mut"),fontSize:12,attributionLogo:true},
    grid:{vertLines:{color:"rgba(255,255,255,.08)"},horzLines:{color:"rgba(255,255,255,.08)"}},
    rightPriceScale:{borderColor:css("--line"),scaleMargins:{top:.12,bottom:.08}},
    timeScale:{borderColor:css("--line"),timeVisible:true,secondsVisible:false,rightOffset:6},
    crosshair:{mode:0},handleScale:{axisPressedMouseMove:true},localization:{locale:"es-CO"}});
  const som=ch.addSeries(HistogramSeries,{priceScaleId:"som",lastValueVisible:false,priceLineVisible:false,base:0});
  ch.priceScale("som").applyOptions({scaleMargins:{top:0,bottom:0},visible:false});
  const vel=ch.addSeries(CandlestickSeries,{upColor:css("--up"),downColor:css("--dn"),borderVisible:false,wickUpColor:css("--up"),wickDownColor:css("--dn"),priceFormat:{type:"price",precision:ACT[a].dec,minMove:a==="oro"?.01:.1}});
  const g=G[a]={ch,som,vel,lineas:[],extra:[],marcas:createSeriesMarkers(vel,[]),encuadre:false};
  // la escala de precios incluye el techo y el piso IA para que siempre se vean
  vel.applyOptions({autoscaleInfoProvider:orig=>{const r=orig();if(!r||!r.priceRange||!g.extra.length)return r;
    return {...r,priceRange:{minValue:Math.min(r.priceRange.minValue,...g.extra),maxValue:Math.max(r.priceRange.maxValue,...g.extra)}}}});
  return g;
}
function dibujar(a){
  const V=VEL[a],S=SEN[a],est=$("gv-"+a),inf=$("gr-"+a),bar=$("gb-"+a);
  if(!est)return;
  const hoy=hoyNY(), fresco=V&&V.fecha===hoy&&V.actualizado&&(Date.now()-V.actualizado.toDate().getTime())<10*60e3;
  est.innerHTML=fresco?`<i style="background:var(--up)"></i>${esc(new Intl.DateTimeFormat("es-CO",{timeZone:"America/New_York",hour:"2-digit",minute:"2-digit",hour12:false}).format(V.actualizado.toDate()))} ET`
    :`<i style="background:var(--mut)"></i>${V&&V.fecha===hoy?"pausado":"sin datos"}`;
  const box=$("g-"+a),hayV=!!(V&&V.t&&V.t.length);box.style.display=hayV?"":"none";bar.style.display=hayV?"":"none";box.nextElementSibling.style.display=hayV?"":"none";
  if(!hayV){inf.textContent="El gráfico se activa los días hábiles de 7:00 a 16:30 ET, cuando la app de IA GOLD SIGNALS envía las velas.";return}
  const g=G[a]||crearGraf(a);if(!g)return;
  const off=offNY(V.t[V.t.length-1]),tt=t=>t+off, D=agrupar(V,TF);
  const sim=$("gs-"+a);if(sim){const ok=!V.simbolo||SIM_OK[a].test(V.simbolo);
    sim.innerHTML=ok?`${esc(V.simbolo||"")}`:`<b style="color:var(--dn)">⚠ llegan datos de ${esc(V.simbolo)}: revisa el símbolo en la app de escritorio</b>`}
  g.vel.setData(D.map(d=>({time:tt(d.t),open:d.o,high:d.h,low:d.l,close:d.c})));
  const sHoy=S&&S.fecha===V.fecha&&S.t_inicio_utc, i0=sHoy?S.t_inicio_utc:null, i1=sHoy?S.t_cierre_utc:null;
  const ni=S?Math.max(0,NIV.indexOf(S.nivel)):2, col=css(["--l0","--l1","--l2","--l3","--l4"][ni]);
  g.som.setData(D.map(d=>({time:tt(d.t),value:(sHoy&&d.t>=i0&&d.t<i1)?1:0,color:alfa(col,.22)})));
  g.lineas.forEach(l=>g.vel.removePriceLine(l));g.lineas=[];g.extra=[];
  const pl=(price,color,title,style=LineStyle.Dashed,w=2)=>(g.extra.push(price),g.lineas.push(g.vel.createPriceLine({price,color,lineWidth:w,lineStyle:style,axisLabelVisible:true,title:window.I18N?I18N.t(title):title})));
  let txt="",pct=0;
  if(sHoy){
    const R=Number(S.rango)||0, idx=V.t.map((t,i)=>t>=i0&&t<i1?i:-1).filter(i=>i>=0);
    const tS=i0-600-((i0-600)%300);
    const tM=tS-(tS%(TF*60));
    g.marcas.setMarkers(D.some(d=>d.t===tM)?[{time:tt(tM),position:"aboveBar",color:col,shape:"arrowDown",text:`IA ${S.hora_senal||"8:50"} · ${window.I18N?I18N.t(NIVB[ni]):NIVB[ni]}`}]:[]);
    if(idx.length){
      const hi=Math.max(...idx.map(i=>V.h[i])),lo=Math.min(...idx.map(i=>V.l[i])),o9=V.o[idx[0]],rec=hi-lo;pct=R?rec/R:0;
      pl(lo+R,css("--dn"),"Techo IA");pl(hi-R,css("--up"),"Piso IA");
      pl(o9+R/2,css("--gold"),"",LineStyle.Dotted,2);pl(o9-R/2,css("--gold"),"",LineStyle.Dotted,2);
      txt=`Recorrido ${n0(rec)} de ≈${n0(R)} ${ACT[a].u} · <b style="color:${pct>=1?css("--dn"):css("--tx")}">${Math.round(pct*100)}% del rango IA</b>`+(pct>=1?" · rango esperado completado":"");
    }else{
      const p0=Number(S.precio)||V.c[V.c.length-1];
      pl(p0+R/2,css("--gold"),"½ rango",LineStyle.Dotted,2);pl(p0-R/2,css("--gold"),"½ rango",LineStyle.Dotted,2);
      txt=`Señal lista · la sesión empieza a las ${esc(S.hora_inicio||"9:00")} ET · rango esperado ≈${n0(R)} ${ACT[a].u}`;
    }
  }else{g.marcas.setMarkers([]);txt="Esperando la señal de hoy (8:50 ET)."}
  inf.innerHTML=txt;bar.firstChild.style.width=Math.min(100,pct*100)+"%";bar.firstChild.style.background=pct>=1?css("--dn"):col;
  if(!g.encuadre){g.ch.timeScale().fitContent();g.encuadre=true}
}


// ====== pagos con PayPal ======
let ppCarga=null;
function sdkPayPal(loc){return new Promise((ok,mal)=>{const s=document.createElement("script");
    s.src=`https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(PAYPAL_CLIENT)}&currency=USD&intent=capture&components=buttons${loc?"&locale="+loc:""}`;
    s.onload=()=>window.paypal?ok(window.paypal):mal(new Error("No se pudo cargar PayPal"));s.onerror=()=>{s.remove();mal(new Error("No se pudo cargar PayPal"))};document.head.appendChild(s)})}
function cargarPayPal(){
  if(window.paypal)return Promise.resolve(window.paypal);
  if(ppCarga)return ppCarga;
  ppCarga=sdkPayPal(window.I18N&&I18N.lang==="en"?"en_US":"es_XC").catch(()=>sdkPayPal("es_ES")).catch(()=>sdkPayPal("")).catch(e=>{ppCarga=null;throw e});   // botones en español; si falla, en el idioma por defecto
  return ppCarga;
}
function pagos(cont){
  if(!cont||esAdmin)return;
  if(!PP_VISIBLE){cont.innerHTML=`<a class="btn" style="text-decoration:none;display:block;text-align:center" target="_blank" rel="noopener" href="https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Hola, quiero pagar el Indicador IA Gold Signals. Mi usuario es: "+nombre)}">Pagar por WhatsApp</a>`;return}
  let plan=PLAN_URL||(perfil&&perfil.nivel==="pro"?"panual":"anual");
  const esPro=k=>k==="pmensual"||k==="panual";
  let tipo=esPro(plan)?"pro":"senales";
  const KS={senales:["mensual","anual","vida"],pro:["pmensual","panual"]};
  const ETQ={mensual:"Mensual",anual:"Anual",vida:"De por vida",pmensual:"Mensual",panual:"Anual"};
  const EXTRA={anual:"Ahorra 99 USD",vida:"Pago único",panual:"Ahorra 209 USD"};
  const LI=(t,on)=>`<div style="display:flex;gap:7px;font-size:13px;line-height:1.35;color:${on?"var(--tx)":"var(--mut)"}"><span style="color:${on?"var(--up)":"var(--mut)"}">${on?"✓":"—"}</span><span>${t}</span></div>`;
  const tarjeta=(k,tit,precio,sub,items,dest)=>`<button type="button" data-tipo="${k}" style="text-align:left;cursor:pointer;display:grid;gap:8px;padding:14px;border-radius:14px;background:${dest?"linear-gradient(180deg,rgba(255,201,74,.10),rgba(255,201,74,.02))":"rgba(255,255,255,.03)"};border:2px solid ${k===tipo?"var(--gold)":"rgba(255,255,255,.12)"};color:inherit;font:inherit">
      <div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:17px;color:${dest?"var(--gold)":"var(--tx)"}">${tit}</b>${dest?'<span class="pill" style="background:var(--gold);color:#1a1300">Recomendado</span>':""}</div>
      <div><b style="font-size:22px">${precio}</b> <span class="mut" style="font-size:12.5px">${sub}</span></div>
      ${items.map(([x,on])=>LI(x,on)).join("")}</button>`;
  const BASE=[["App con la señal diaria (volatilidad, sesgo y Zona 9AM)",1],["Alertas en Telegram",1],["Panel en MT5: Zona 9AM, plan IA, proyección y niveles",1],["Journal de operaciones",1]];
  cont.innerHTML=`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:12px">
      ${tarjeta("senales","Señales","29 USD","al mes · 249 al año · 999 de por vida",[...BASE,["Robot Zona 9AM (opera solo a las 9:00)",0],["Guardián de tus operaciones",0]],false)}
      ${tarjeta("pro","Pro","59 USD","al mes · o 499 al año",[...BASE,["Robot Zona 9AM: opera solo a las 9:00 en tu cuenta MT5",1],["Guardián: SL 20 · TP 40 · asegura +20 a los +30",1]],true)}
    </div>
    <div class="mut" style="font-size:12.5px;margin-bottom:8px">El robot del plan Pro funciona en <b>una cuenta MT5</b> (la escribes después de pagar). Durante la prueba gratis funciona solo en cuenta demo.</div>
    <div class="planes" id="pPer"></div>
    <div class="ppbox"><div class="mut" style="font-size:13px">Cargando PayPal…</div></div>
    <div class="wbox" hidden><div class="cab" style="margin-bottom:4px">Pagar en pesos colombianos</div>
      <div class="mut" style="font-size:13px" id="wPrecio"></div>
      <button class="btn" id="wPagar" style="width:100%;margin-top:10px">Pagar con PSE, Nequi o tarjeta · Wompi</button>
      <div class="mut" style="font-size:12px;margin-top:6px;text-align:center">PSE · Nequi · Bancolombia · tarjetas · vía Wompi</div></div>
    <div class="mut" style="font-size:12px;margin-top:6px">¿Prefieres pagar de otra forma? <a style="color:var(--gold)" href="https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Hola, quiero pagar el Indicador IA Gold Signals. Mi usuario es: "+nombre)}" target="_blank" rel="noopener">Escríbenos por WhatsApp</a></div>`;
  const pintarPer=()=>{$("pPer").innerHTML=KS[tipo].map(k=>`<button class="plan${k===plan?" sel":""}${k==="vida"?" vida":""}" data-plan="${k}"><b>${ETQ[k]}</b><span>${PLANES[k].det}</span>${EXTRA[k]?`<i>${EXTRA[k]}</i>`:""}</button>`).join("");
    cont.querySelectorAll("[data-plan]").forEach(b=>b.onclick=()=>{plan=b.getAttribute("data-plan");cont.querySelectorAll("[data-plan]").forEach(x=>x.classList.toggle("sel",x===b));pintarCOP()})};
  let precios=null;
  const NOMBRE_PLAN={mensual:"1 mes",anual:"1 año",vida:"De por vida",pmensual:"Pro · 1 mes",panual:"Pro · 1 año"};
  const pintarCOP=()=>{if(!precios)return;
    $("wPrecio").innerHTML=`<div class="wtrm">TRM de hoy: ${precios.trm.toLocaleString("es-CO")} (${esc(precios.fecha)})</div>`+
      KS[tipo].filter(k=>precios.planes[k]).map(k=>`<div class="wfila${k===plan?" sel":""}" data-wp="${k}"><span>${NOMBRE_PLAN[k]}</span><span>${Number(PLANES[k].usd)} USD</span><b>${precios.planes[k].cop.toLocaleString("es-CO")} COP</b></div>`).join("");
    $("wPrecio").querySelectorAll("[data-wp]").forEach(f=>f.onclick=()=>{const bt=cont.querySelector(`[data-plan="${f.getAttribute("data-wp")}"]`);if(bt)bt.click()});
    const enG=window.I18N&&I18N.lang&&I18N.lang!=="es";
    const pc=precios.planes[plan];
    $("wPagar").disabled=!pc;
    $("wPagar").textContent=pc?(enG?`Pay ${{mensual:"1 month",anual:"1 year",vida:"lifetime",pmensual:"Pro 1 month",panual:"Pro 1 year"}[plan]}`:`Pagar ${esPro(plan)?NOMBRE_PLAN[plan]:NOMBRE_PLAN[plan].toLowerCase()}`)+` · ${pc.cop.toLocaleString("es-CO")} COP`:"Pago en pesos no disponible para este plan"};
  cont.querySelectorAll("[data-tipo]").forEach(b=>b.onclick=()=>{tipo=b.getAttribute("data-tipo");
    cont.querySelectorAll("[data-tipo]").forEach(x=>x.style.borderColor=x===b?"var(--gold)":"rgba(255,255,255,.12)");
    if(!KS[tipo].includes(plan))plan=tipo==="pro"?"panual":"anual";pintarPer();pintarCOP()});
  pintarPer();
  // Wompi: aparece solo cuando el servidor tiene las llaves configuradas
  fetch(SERVIDOR+"/wompi/precios").then(r=>r.ok?r.json():null).then(d=>{if(!d||!d.activo)return;precios=d;pintarCOP();cont.querySelector(".wbox").hidden=false}).catch(()=>{});
  cont.querySelector("#wPagar").onclick=async e=>{const b=e.currentTarget;b.disabled=true;const txt=b.textContent;b.textContent="Abriendo Wompi…";
    try{const token=await auth.currentUser.getIdToken();
      const r=await fetch(SERVIDOR+"/wompi/checkout",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({plan,token,vuelta:location.origin+location.pathname+"?pago=wompi"})});
      const d=await r.json();if(!r.ok||!d.url)throw new Error(d.error||"No se pudo abrir Wompi");
      location.href=d.url}
    catch(err){toast(err.message);b.disabled=false;b.textContent=txt}};
  const caja=cont.querySelector(".ppbox");
  cargarPayPal().then(pp=>{caja.innerHTML="";
    pp.Buttons({
      style:{layout:"vertical",color:"gold",shape:"pill",label:"pay",height:45},
      createOrder:(d,actions)=>actions.order.create({intent:"CAPTURE",
        purchase_units:[{reference_id:plan,custom_id:`${uid}|${plan}`,description:`IA Gold Signals · plan ${PLANES[plan].txt.toLowerCase()} · ${nombre}`,
          amount:{currency_code:"USD",value:PLANES[plan].usd}}],
        application_context:{brand_name:"Gold Trading Academy",shipping_preference:"NO_SHIPPING",user_action:"PAY_NOW"}}),
      onApprove:(d,actions)=>actions.order.capture().then(()=>{caja.innerHTML=`<div class="ppok"><b>✓ Pago recibido.</b> Activando tu suscripción… (unos segundos)</div>`;esperarActivacion()}),
      onCancel:()=>toast("Pago cancelado"),
      onError:e=>{console.error(e);toast("PayPal no pudo procesar el pago. Intenta de nuevo o con otra tarjeta.")}
    }).render(caja);
  }).catch(e=>{caja.innerHTML=`<div class="mut" style="font-size:13px">${esc(e.message)}. Revisa tu conexión o paga por WhatsApp.</div>`});
}
function esperarActivacion(){
  const antes=perfil&&perfil.vence&&perfil.vence.toMillis?perfil.vence.toMillis():0;let listo=false;
  const off=onSnapshot(doc(db,"ia_usuarios",uid),s=>{const x=s.data()||{};const v=x.vence&&x.vence.toMillis?x.vence.toMillis():0;
    if(!listo&&x.estado==="activo"&&v>antes&&v>Date.now()){listo=true;off();perfil=x;bannerPrueba();
      toast(esVida(new Date(v))?"¡Acceso de por vida activado! Gracias.":`Suscripción activa hasta ${new Date(v).toLocaleDateString("es-CO")}. ¡Gracias!`);
      if(!$("app").classList.contains("hide")){if(tab==="cuenta")vCuenta()}else iniciar(auth.currentUser)}});
  setTimeout(()=>{if(!listo){off();toast("Tu pago está registrado. Si en unos minutos no se activa, escríbenos por WhatsApp con tu usuario.")}},120000);
}

function vivo(ok,e){$("vivo").innerHTML=ok?'<i style="background:var(--up)"></i><span>En vivo</span>':`<i style="background:var(--dn)"></i><span>${esc(e?msgErr(e):"Sin conexión")}</span>`}
$("tabs").onclick=e=>{const t=e.target.getAttribute("data-t");if(t)mostrar(t)};
function mostrar(t){const antes=tab;tab=t;if((antes==="hoy")!==(t==="hoy"))subVelas(t==="hoy"&&!document.hidden);document.querySelectorAll("#tabs .tab").forEach(b=>b.classList.toggle("on",b.getAttribute("data-t")===t));
  ["hoy","hist","mt5","guia","cuenta","rec","admin"].forEach(x=>$("v-"+x).classList.toggle("hide",x!==t));
  ({hist:vHist,mt5:vMt5,guia:vGuia,cuenta:vCuenta,rec:vRec,admin:vAdmin}[t]||(()=>{}))();}

function pintar(a,s){
  const A=ACT[a],c=$("s-"+a);
  if(!s){c.innerHTML=`<div class="franja" style="background:${A.color}"></div><div class="activo"><span class="punto" style="background:${A.color}"></span>${A.nom}</div><p class="mut" style="margin-top:12px">Todavía no hay señal publicada. Se calcula cada día hábil a las 8:50 ET.</p>${a==="oro"?z9HTML():""}`;return}
  const i=Math.max(0,NIV.indexOf(s.nivel)),hoy=s.fecha===hoyNY();
  const ev=(s.eventos_lista||[]);
  let av="";
  if(s.aviso){const [t,tp,am]=String(s.aviso).split("|");
    av=`<div class="aviso"><b>⚠ DÍA DE ${esc(t)} ET</b><div style="font-weight:800;margin:4px 0">Típico ≈ ${n0(tp)} ${A.u} · amplio ≈ ${n0(am)} ${A.u}</div><div style="font-size:13px;color:#f3b4b4">${esc(s.aviso_texto||"El movimiento fuerte suele llegar después del anuncio. Toma el rango esperado como un mínimo.")}</div></div>`}
  const p=Number(s.prob)||.5,pc=p>=.54?"var(--up)":p<=.46?"var(--dn)":"var(--tx)";
  c.innerHTML=`<div class="franja" style="background:${A.color}"></div>
  <div class="fila"><div class="activo"><span class="punto" style="background:${A.color}"></span>${A.nom}<span class="mut" style="font-size:12px;font-weight:600">${A.sub}</span></div>
    <span class="estado"><i style="background:${hoy?"var(--up)":"var(--mut)"}"></i>${hoy?"Señal de hoy":"Última: "+fmtF(s.fecha)}</span></div>
  ${a==="oro"?z9HTML():""}
  <div class="cab" style="margin-top:14px">Volatilidad · ${esc(s.hora_inicio||"9:00")}–16:00 ET</div>
  <div class="fila"><div class="nivel" style="color:${NIVC[i]}">${NIVB[i]}</div><div class="rango">≈ ${n0(s.rango)} ${A.u}</div></div>
  <div class="gauge">${[0,1,2,3,4].map(k=>`<i style="${k<=i?"background:"+NIVC[i]:""}"></i>`).join("")}</div>
  <div class="mut" style="font-size:13px">ATR diario ${n0(s.atr)} ${A.u} · la sesión suele moverse ${Math.round(100*s.rango/(s.atr||1))}% de eso · precio ${esc(s.hora_senal||"8:50")} ET: ${Number(s.precio||0).toFixed(A.dec)}</div>
  ${av}
  <div class="sep"></div>
  <div class="cab" style="margin-bottom:6px">Eventos de hoy · EE. UU. (hora NY)</div>
  ${ev.length?ev.map(e=>`<div class="ev ${/FOMC|Powell/.test(e)?"fuerte":""}"><i></i>${esc(e)}</div>`).join(""):'<div class="mut">Sin eventos de alto impacto</div>'}
  <div class="sep"></div>
  ${a==="oro"&&z9DirHoy()?z9Sesgo(p):sesgoIA(p,pc,A,s)}
  <div class="mut" style="font-size:12px;margin-top:10px">Calculada ${esc((s.calculado||"").slice(11))} ET · volatilidad con machine learning + red neuronal LSTM</div>
`;
}


function sesgoIA(p,pc,A,s){return `<div class="fila"><div class="cab">Sesgo · experimental</div><div class="mut" style="font-size:12px">acierto histórico ≈ ${A.acierto}</div></div>
  <div class="fila" style="margin-top:4px"><b style="color:${pc};font-size:17px">${p>=.5?Math.round(p*100)+"% alcista":Math.round((1-p)*100)+"% bajista"}</b><span class="mut">${esc(s.sesgo||"")}</span></div>
  <div class="barra"><div class="v" style="${p>=.5?`left:${(1-p)*100}%;width:${(p-.5)*100}%;background:var(--up)`:`left:50%;width:${(.5-p)*100}%;background:var(--dn)`}"></div><div class="m"></div><div class="p" style="left:${(1-p)*100}%"></div></div>
  <div class="fila mut" style="font-size:11px;margin-top:2px"><span>◀ Alcista</span><span>Bajista ▶</span></div>`}
function z9DirHoy(){return !!(Z9&&Z9.fecha===hoyNY()&&+Z9.dir&&["PREVISTA","SENAL","ABIERTA","CERRADA"].includes(Z9.fase))}
function z9Sesgo(p){const d=+Z9.dir;
  return `<div class="fila"><div class="cab" style="color:var(--gold)">Sesgo · robot Zona 9AM</div><div class="mut" style="font-size:12px">${Z9.fase==="PREVISTA"?"previsto":"confirmado a las 9:00 ET"}</div></div>
  <div class="fila" style="margin-top:4px"><b style="color:${d===1?"var(--up)":"var(--dn)"};font-size:19px">${d===1?"▲ Alcista · COMPRA":"▼ Bajista · VENTA"}</b><span class="znivel" style="color:var(--gold)">${esc(Z9.etiqueta||"")}</span></div>
  <div class="mut" style="font-size:12px;margin-top:4px">Lo da el robot con la zona 1, 4 o 1-4 de las 9:00 · modelos IA (referencia): ${p>=.5?Math.round(p*100)+"% alcista":Math.round((1-p)*100)+"% bajista"}</div>`}

// ====== ZONA 9AM: la publica el robot GTA_Zona9AM (MT5) en senal_9am/_hoy y senal_9am/{fecha} ======
let Z9=null, Z9H=[], z9Ver=false;
const Z9_PRUEBA="Prueba con datos reales de MT5 (oct–dic 2026): 59 operaciones · 49 % ganadoras · +212 pips con spread. Resultados pasados no garantizan los futuros.";
async function cargarZ9H(){
  try{const q=await getDocs(query(collection(db,"senal_9am"),orderBy("fecha","desc"),limit(90)));
    Z9H=[];q.forEach(d=>{if(d.id!=="_hoy"&&/^\d{4}-\d{2}-\d{2}$/.test(d.id))Z9H.push({id:d.id,...d.data()})});
    Z9H.sort((a,b)=>a.id<b.id?1:-1);pintar("oro",SEN.oro||null)}catch(e){}
}
function z9Stats(){const ops=Z9H.filter(o=>o.resultado);const g=ops.filter(o=>o.resultado==="GANADA").length,p=ops.filter(o=>o.resultado==="PERDIDA").length;
  const tot=ops.reduce((a,o)=>a+(+o.pips||0),0);return {n:ops.length,g,p,tot,pct:ops.length?Math.round(100*g/ops.length):0,ult:ops.slice(0,12)}}
function z9Falta(){const f=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",hour:"numeric",minute:"numeric",second:"numeric",hour12:false}).formatToParts(new Date());
  const g=t=>+f.find(x=>x.type===t).value;const seg=(9*3600)-(g("hour")%24*3600+g("minute")*60+g("second"));
  if(seg<=0)return "";const h=Math.floor(seg/3600),m=Math.floor(seg%3600/60),s2=seg%60;return (h?h+"h ":"")+String(m).padStart(2,"0")+"m "+String(s2).padStart(2,"0")+"s"}
setInterval(()=>{const e=$("z9cd");if(e)e.textContent=z9Falta()||"ahora"},1000);
function z9HTML(){
  const f2=x=>Number(x||0).toFixed(2),sg=x=>(x>0?"+":"")+Number(x||0).toFixed(1);
  const z=Z9,hoy=hoyNY(),st=z9Stats();
  let h=`<div class="z9"><div class="fila"><div class="cab" style="color:var(--gold)">◆ ZONA 9AM · señal del robot</div>`;
  if(!z){return h+`</div><div class="mut" style="font-size:13px;margin-top:6px">El robot todavía no ha publicado. Se marca cada día hábil desde las 6:00 ET y entra a las 9:00 ET.</div></div><div class="sep"></div>`}
  const esHoy=z.fecha===hoy,fl=z.filtro||"OPERAR";
  const FC={"OPERAR":["var(--up)","✓ HOY SE PUEDE OPERAR"],"PRECAUCION":["var(--l3)","⚠ PRECAUCIÓN"],"NO OPERAR":["var(--dn)","✕ HOY NO OPERAR"]}[fl]||["var(--mut)",fl];
  h+=`<span class="mut" style="font-size:12px">${esHoy?"hoy":"última: "+fmtF(z.fecha)} · ${esc((z.actualizado||"").slice(11))} ET</span></div>`;
  // filtro del dia
  h+=`<div class="z9f" style="border-color:${FC[0]}"><b style="color:${FC[0]}">${FC[1]}</b><div style="font-size:13px;margin-top:2px">${esc(z.motivo||"")}</div>`;
  if(z.noticias)h+=`<div class="mut" style="font-size:12px;margin-top:4px">Noticias (hora NY): ${esc(z.noticias)}</div>`;
  h+=`</div>`;
  // senal
  const d=+z.dir||+z.op_dir||0,fase=z.fase||"",lado=d===1?"▲ COMPRA":d===-1?"▼ VENTA":"";
  const col=d===1?"var(--up)":"var(--dn)",tipo=z.nuevo?"Zona 4 nueva en formación (impulso)":z.dist>0?`a ${Number(z.dist).toFixed(1)} pips de la zona`:"precio dentro de la zona";
  if(fase==="FIN DE SEMANA")h+=`<div style="font-size:14px;margin-top:8px">Fin de semana · el robot vuelve el lunes a las 9:00 ET.</div>`;
  else if(fase==="ESPERA")h+=`<div style="font-size:14px;margin-top:8px">Buscando zona… entrada a las 9:00 ET (faltan <b id="z9cd">${z9Falta()}</b>)</div>`;
  else if(fase==="PREVISTA"){
    h+=`<div class="fila" style="margin-top:8px"><b style="font-size:20px;color:${col}">${lado} <span style="font-size:13px;color:var(--mut)">(prevista)</span></b><span class="znivel" style="color:var(--gold)">${esc(z.etiqueta||"")}</span></div>
      <div class="mut" style="font-size:13px">${tipo} · se confirma al abrir la vela de las 9:00 ET · faltan <b id="z9cd" style="color:var(--tx)">${z9Falta()}</b></div>
      <div class="mut" style="font-size:12px">Zona ${f2(z.zona_lo)} – ${f2(z.zona_hi)}</div>`;
  }else if(fase==="NO OPERA"||!d){
    h+=`<div style="font-size:14px;margin-top:8px">${esc(z.estado||"Hoy el robot no opera")}</div>`;
  }else{
    const hd=Z9H.find(o=>o.id===z.fecha)||{};
    const cerrada=fase==="CERRADA"||!!hd.resultado;
    const ent=+z.entrada||+hd.entrada||0,slA=+z.sl||0,tpA=+z.tp||0;
    h+=`<div class="fila" style="margin-top:8px"><b style="font-size:22px;color:${col}">${lado}</b><span class="znivel" style="color:var(--gold)">${esc(z.etiqueta||"")}</span></div>
      <div class="mut" style="font-size:13px">${tipo} · entrada 9:00 ET${(z.simulada||hd.simulada)?' · <b style="color:var(--blue)">operación simulada</b>':""}</div>`;
    if(ent){
      const slp=slA&&ent?d*(slA-ent):-(+z.sl_pips||20);
      h+=`<div class="zgrid">
        <div><span>Entrada</span><b>${f2(ent)}</b></div>
        <div><span>Stop loss</span><b style="color:${slp>=0?"var(--up)":"var(--dn)"}">${slA?f2(slA):f2(+hd.sl_ini)}</b><i>${slp>=0?"asegura "+sg(slp)+" pips":"−"+(+z.sl_pips||20)+" pips"}</i></div>
        <div><span>Take profit</span><b style="color:var(--up)">${tpA?f2(tpA):cerrada?f2(+hd.tp_ini):"sin TP"}</b><i>${tpA?"+"+(+z.tp_pips||40)+" pips":cerrada?"":"la operación corre"}</i></div>
        <div><span>Zona</span><b style="font-size:14px">${f2(z.zona_lo)} – ${f2(z.zona_hi)}</b></div>
      </div>`;
    }
    if(cerrada&&hd.resultado){const pc=+hd.pips>0?"var(--up)":+hd.pips<0?"var(--dn)":"var(--tx)";
      h+=`<div class="fila" style="margin-top:8px"><b style="color:${pc};font-size:17px">${esc(hd.resultado)} ${sg(hd.pips)} pips</b><span class="mut" style="font-size:12px">cerró por ${esc(hd.como||"")} · ${esc((hd.cierre||"").slice(11))} ET</span></div>`;}
    else if(fase==="ABIERTA"){const pc=+z.pips>0?"var(--up)":+z.pips<0?"var(--dn)":"var(--tx)";
      h+=`<div class="fila" style="margin-top:8px"><b style="color:${pc};font-size:17px">En curso ${sg(z.pips)} pips</b><span class="mut" style="font-size:12px">en vivo</span></div>`;}
    else if(!ent)h+=`<div style="font-size:13px;margin-top:6px">${esc(z.estado||"")}</div>`;
  }
  h+=`<div class="mut" style="font-size:11.5px;margin-top:8px">Guardián: SL 20 · TP 40 · a +30 asegura +20 · a +38 quita el TP y asegura +30 · luego cada +20 sube el SL</div>`;
  // estadisticas reales
  if(st.n){h+=`<div class="z9s"><div><span>Operaciones</span><b>${st.n}</b></div><div><span>Ganadoras</span><b style="color:var(--up)">${st.pct}%</b></div><div><span>Pips</span><b style="color:${st.tot>=0?"var(--up)":"var(--dn)"}">${sg(st.tot)}</b></div></div>
    <div class="z9u">${st.ult.slice().reverse().map(o=>`<i title="${esc(fFecha(o.id))} ${sg(o.pips)}" style="background:${o.resultado==="GANADA"?"var(--up)":o.resultado==="PERDIDA"?"var(--dn)":"var(--mut)"}"></i>`).join("")}<span class="mut">últimas ${st.ult.length} · con precios reales${st.ult.some(o=>o.simulada)?" (simuladas)":""}</span></div>`;}
  h+=`<div class="mut" style="font-size:11.5px;margin-top:6px">${Z9_PRUEBA}</div>`;
  h+=`<a href="resultados.html" style="display:inline-block;margin:8px 0 2px;font-size:13px;font-weight:700;color:var(--gold);text-decoration:none">Ver resultados reales del robot →</a><br>`;
  if(Z9H.length){h+=`<button class="btn sec" id="z9btn" style="margin-top:8px;padding:6px 12px;font-size:12.5px">${z9Ver?"Ocultar":"Ver"} historial 9AM</button>`;
    if(z9Ver)h+=`<div style="overflow-x:auto;margin-top:8px"><table class="z9t"><tr><th>Fecha</th><th>Lado</th><th>Zona</th><th>Filtro</th><th>Resultado</th></tr>${Z9H.slice(0,40).map(o=>{const dd=+o.op_dir||+o.dir||0;
      return `<tr><td>${fFecha(o.id)}</td><td style="color:${dd===1?"var(--up)":dd===-1?"var(--dn)":"var(--mut)"}">${dd===1?"Compra":dd===-1?"Venta":"—"}</td><td>${esc(o.etiqueta||"")}</td><td>${esc(o.filtro||"")}</td><td style="color:${+o.pips>0?"var(--up)":+o.pips<0?"var(--dn)":"var(--mut)"}">${o.resultado?esc(o.resultado)+" "+sg(o.pips):"—"}</td></tr>`}).join("")}</table></div>`;}
  return h+`</div><div class="sep"></div>`;
}
document.addEventListener("click",e=>{if(e.target&&e.target.id==="z9btn"){z9Ver=!z9Ver;pintar("oro",SEN.oro||null)}});

// ====== DIRECCIÓN ZONAS89 (la calcula la app de escritorio de 8:00 a 11:00 NY y la sigue hasta las 16:00) ======
function zonasHTML(s){
  const f2=x=>Number(x||0).toFixed(2),sg=x=>(x>0?"+":"")+Number(x||0).toFixed(1);
  let h=`<div class="sep"></div><div class="fila"><div class="cab">Dirección · ZONAS89</div>`;
  if(!s.z_fecha){return h+`</div><div class="mut" style="font-size:13px;margin-top:6px">Se calcula los días hábiles de 8:00 a 11:00 ET.</div>`}
  const hoy=s.z_fecha===hoyNY(),d=+s.z_dir||0,nv=s.z_nivel||"";
  const NC={"CONFIRMADA":"var(--up)","NORMAL":"var(--gold)","DÉBIL":"var(--l3)","NO OPERAR":"var(--dn)"};
  h+=`${hoy?"":`<div class="mut" style="font-size:12px">Última: ${fmtF(s.z_fecha)}</div>`}</div>`;
  h+=`<div class="fila" style="margin-top:4px"><b style="font-size:20px;color:${d===1?"var(--up)":d===-1?"var(--dn)":nv==="NO OPERAR"?"var(--dn)":"var(--tx)"}">${d===1?"▲ COMPRA":d===-1?"▼ VENTA":nv==="NO OPERAR"?"NO OPERAR":"Sin dirección"}</b>${d&&nv?`<span class="znivel" style="color:${NC[nv]||"var(--tx)"};border-color:${NC[nv]||"var(--line)"}">${esc(nv)}</span>`:""}</div>`;
  if(s.z_gana)h+=`<div class="mut" style="font-size:12px;margin-top:2px">Históricamente ${s.z_gana}% ganadoras · ${sg(s.z_media)} pips por operación</div>`;
  if(+s.z_entrada){
    const be=!!s.z_be_ok,mi=!!s.z_mitad_ok,pc=s.z_pips>0?"var(--up)":s.z_pips<0?"var(--dn)":"var(--tx)";
    h+=`<div class="mut" style="font-size:13px;margin-top:2px">${esc(s.z_tipo||"")} · ${esc(s.z_paso||"")}${/9:00/.test(s.z_paso||"")?"":" · "+esc(s.z_hora||"")+" ET"}</div>
    <div class="zgrid">
      <div><span>Entrada</span><b>${f2(s.z_entrada)}</b></div>
      <div><span>Stop loss</span><b style="color:var(--dn)">${f2(be?s.z_entrada:s.z_sl)}</b>${be?'<i>en la entrada</i>':""}</div>
      <div><span>Break-even (+20)</span><b>${f2(s.z_be)}</b>${be?'<i style="color:var(--up)">✓ hecho</i>':""}</div>
      <div><span>Mitad (+30)</span><b style="color:var(--up)">${f2(s.z_mitad)}</b>${mi?'<i style="color:var(--up)">✓ cobrada</i>':""}</div>
    </div>
    <div class="fila" style="margin-top:8px"><b style="color:${pc};font-size:16px">${s.z_viva?"En curso "+sg(s.z_pips)+" pips":esc(s.z_salida||s.z_estado||"")+" · "+sg(s.z_pips)+" pips"}</b><span class="mut" style="font-size:12px">cierre 16:00 ET</span></div>`;
  }else{
    h+=`<div style="font-size:14px;margin-top:4px">${esc(s.z_estado||"")}</div>`;
  }
  if(s.z_nota)h+=`<div class="mut" style="font-size:12px;margin-top:4px">${esc(s.z_nota)}</div>`;
  const ch=[];
  if(d||nv){ch.push(["Sin FOMC/IPC/NFP",!s.z_f_evento]);
    if(d){ch.push(["Tendencia diaria",[0,d].includes(+s.z_f_tend||0)]);
      if(+s.z_f_rango>=0)ch.push(["Día con movimiento",+s.z_f_rango>=.63]);
      if(+s.z_f_sesgo)ch.push(["Sesgo IA de acuerdo",+s.z_f_sesgo===1]);}}
  if(ch.length)h+=`<div class="zchk">${ch.map(([t,ok])=>`<span class="${ok?"ok":"no"}">${ok?"✓":"✗"} ${t}</span>`).join("")}</div>`;
  h+=`<a href="resultados.html" style="display:inline-block;margin-top:10px;font-size:13px;font-weight:700;color:var(--gold);text-decoration:none">Ver resultados reales del robot →</a>`;
  return h;
}

// ====== JOURNAL DE OPERACIONES (como el Gold Journal): el admin anota, los clientes solo leen ======
// Firestore: senales_ia_journal/config y senales_ia_journal/{op}  ·  capturas en senales_ia_journal/{op}/capturas/{n}
let jAct="oro",jOps=[],jSes=[],jVer=12,jSen={},jCfg={capital_oro:1000,capital_nasdaq:1000,contrato_oro:100,contrato_nasdaq:1};
const fmtU=(n,d)=>n==null||isNaN(n)?"-":(n<0?"-":"")+"$"+Math.abs(n).toLocaleString("en-US",{minimumFractionDigits:d==null?2:d,maximumFractionDigits:d==null?2:d});
const clsU=n=>n>0?"var(--up)":n<0?"var(--dn)":"var(--tx)";
const contrato=a=>+jCfg["contrato_"+a]||(a==="oro"?100:1), capIni=a=>+jCfg["capital_"+a]||0;
const pts=o=>o.ent!=null&&o.sal!=null?(o.dir==="BUY"?o.sal-o.ent:o.ent-o.sal):null;
function calcPL(o){const d=pts(o);return d==null?null:Math.round(d*o.lotes*contrato(o.activo)*100)/100}
function estad(ops){const v=ops.map(o=>+o.pl||0),w=v.filter(x=>x>0),l=v.filter(x=>x<0),gw=w.reduce((a,b)=>a+b,0),gl=l.reduce((a,b)=>a+b,0);
  return {n:v.length,tot:gw+gl,w:w.length,l:l.length,wr:v.length?w.length/v.length*100:0,pf:gl?gw/Math.abs(gl):(gw?Infinity:0),avgW:w.length?gw/w.length:0,avgL:l.length?gl/l.length:0,
    best:v.length?Math.max(...v):0,worst:v.length?Math.min(...v):0}}
function stCard(t,v,c,sub){return `<div class="card" style="padding:14px;background:var(--card2)"><div class="cab">${t}</div><div style="font-size:23px;font-weight:800;color:${c||"var(--tx)"};margin:4px 0 2px">${v}</div><div class="mut" style="font-size:12px">${sub}</div></div>`}
function curvaSVG(ops,ini){
  if(!ops.length)return '<p class="mut" style="text-align:center;padding:26px 0">Aún no hay operaciones.</p>';
  const pt=[ini];let b=ini;ops.forEach(o=>{b+=+o.pl||0;pt.push(b)});
  const W=900,H=220,P=46,mx=Math.max(...pt),mn=Math.min(...pt),r=(mx-mn)||1,x=i=>P+(W-P-12)*i/(pt.length-1||1),y=v=>12+(H-34)*(1-(v-mn)/r);
  const c=b>=ini?"#26c68c":"#ef5350",dd=pt.map((v,i)=>(i?"L":"M")+x(i).toFixed(1)+" "+y(v).toFixed(1)).join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Curva de capital"><line x1="${P}" x2="${W-12}" y1="${y(ini)}" y2="${y(ini)}" stroke="#2a313c" stroke-dasharray="4 4"/>
    <path d="${dd} L${x(pt.length-1)} ${H-22} L${P} ${H-22}Z" fill="${c}" opacity=".08"/><path d="${dd}" fill="none" stroke="${c}" stroke-width="2.5"/><circle cx="${x(pt.length-1)}" cy="${y(b)}" r="4" fill="${c}"/>
    <text x="4" y="${y(mx)+4}" fill="#8b93a7" font-size="11">${Math.round(mx)}</text><text x="4" y="${y(mn)+4}" fill="#8b93a7" font-size="11">${Math.round(mn)}</text></svg>`}

async function vHist(){
  const v=$("v-hist");v.innerHTML='<div class="card mut">Cargando journal…</div>';
  try{
    const [qo,qs]=await Promise.all([getDocs(collection(db,"senales_ia_journal")),getDocs(query(collection(db,"senales_ia_hist"),orderBy("fecha","desc"),limit(400)))]);
    jOps=[];jSes=[];qo.forEach(d=>{if(d.id==="config")Object.assign(jCfg,d.data());else if(d.data().tipo==="sesion")jSes.push({id:d.id,...d.data()});else jOps.push({id:d.id,...d.data()})});
    jSen={};qs.forEach(d=>{jSen[d.id]=d.data()});
    pintarJournal();
  }catch(e){v.innerHTML=`<div class="card mut">${esc(msgErr(e))}</div>`}
}
function pintarJournal(){
  const v=$("v-hist"),A=ACT[jAct],ops=jOps.filter(o=>o.activo===jAct).sort((a,b)=>(a.fecha+(a.hora||"")).localeCompare(b.fecha+(b.hora||"")));
  const s=estad(ops),ini=capIni(jAct),u=jAct==="oro"?"pips":"pts";
  // resultado según el nivel de la IA de ese día
  const porNiv=NIV.map((n,i)=>{const o=ops.filter(x=>(jSen[`${x.fecha}_${jAct}`]||{}).nivel===n);return {i,n,...estad(o)}}).filter(x=>x.n);
  v.innerHTML=`<div class="card" style="margin-bottom:14px">
    <div class="fila" style="flex-wrap:wrap;gap:10px">
      <div class="seg" style="width:270px">${["oro","nasdaq"].map(k=>`<button type="button" data-j="${k}" class="${k===jAct?"on":""}">Journal ${ACT[k].nom}</button>`).join("")}</div>
      ${esAdmin?`<div style="display:flex;gap:8px"><button class="btn sec sm" id="jAj">⚙ Ajustes</button><button class="btn sm" id="jNuevo">+ Nueva operación</button></div>`:`<span class="mut" style="font-size:13px">Operaciones reales del equipo con el Indicador IA · solo lectura</span>`}
    </div></div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px">
    ${stCard("Balance",fmtU(ini+s.tot),clsU(s.tot),"Capital inicial "+fmtU(ini,0))}
    ${stCard("Resultado total",fmtU(s.tot),clsU(s.tot),s.n+" operaciones")}
    ${stCard("% de acierto",s.wr.toFixed(1)+"%","",s.w+" ganadas · "+s.l+" perdidas")}
    ${stCard("Factor de beneficio",s.pf===Infinity?"∞":s.pf.toFixed(2),"","ganancias / pérdidas")}
    ${stCard("Ganancia media",fmtU(s.avgW),"var(--up)","por operación ganadora")}
    ${stCard("Pérdida media",fmtU(s.avgL),"var(--dn)","por operación perdedora")}
  </div>
  <div class="card" style="margin-bottom:14px"><div class="cab" style="margin-bottom:8px">Curva de capital</div>${curvaSVG(ops,ini)}</div>
  ${porNiv.length?`<div class="card" style="margin-bottom:14px"><div class="cab" style="margin-bottom:8px">Resultado según la señal IA del día</div><div class="tw"><table><thead><tr><th>Nivel de la IA</th><th>Operaciones</th><th>% acierto</th><th>Resultado</th></tr></thead><tbody>${
    porNiv.map(x=>`<tr><td style="color:${NIVC[x.i]};font-weight:700">${NIVB[x.i]}</td><td>${x.n}</td><td>${x.wr.toFixed(0)}%</td><td style="color:${clsU(x.tot)};font-weight:700">${fmtU(x.tot)}</td></tr>`).join("")}</tbody></table></div></div>`:""}
  ${(()=>{const todas=jSes.filter(x=>x.activo===jAct).sort((a,b)=>b.fecha.localeCompare(a.fecha)),ss=todas.slice(0,jVer);if(!ss.length)return "";
    return `<div class="card" style="margin-bottom:14px" id="jSesC"><div class="fila"><div class="cab">Cierre de sesión · capturas automáticas</div><span class="mut" style="font-size:12px">${todas.length} sesion${todas.length===1?"":"es"} · se suben solas a las 16:05 ET</span></div>
    <div class="sesg">${ss.map(x=>{const ni=Math.max(0,NIV.indexOf(x.nivel)),pc=x.rango_prev&&x.rango_real?Math.round(x.rango_real/x.rango_prev*100):null;
      return `<div class="sesi"><img data-ses="${esc(x.id)}" alt="Gráfico de la sesión ${esc(fFecha(x.fecha))}"><div class="fila" style="margin-top:6px"><b>${esc(fFecha(x.fecha))}</b>${x.nivel?`<span style="color:${NIVC[ni]};font-weight:700;font-size:12.5px">${NIVB[ni]}</span>`:""}</div>
        ${x.rango_prev?`<div class="mut" style="font-size:12px">Previsto ≈${n0(x.rango_prev)} · real ${x.rango_real!=null?n0(x.rango_real)+" "+esc(x.unidad||"")+(pc!=null?` (${pc}%)`:""):"—"}</div>`:""}
        ${esAdmin?`<button class="btn sec sm" data-bses="${esc(x.id)}" style="margin-top:6px;padding:4px 10px;font-size:12px">Borrar</button>`:""}</div>`}).join("")}</div>
    ${todas.length>ss.length?`<div style="text-align:center;margin-top:12px"><button class="btn sec sm" id="jMas">Ver más sesiones (${todas.length-ss.length} restantes)</button></div>`:""}</div>`})()}
  <div class="card"><div class="cab" style="margin-bottom:8px">Operaciones</div>
    ${ops.length?`<div class="jl">${ops.slice().reverse().map(o=>{const c=celOp(o,u);return `<div class="jitem" data-v="${esc(o.id)}" style="cursor:pointer">
        <div class="fila"><b>${c.fecha}</b>${c.res}</div><div class="fila"><span>${c.tipo} · ${esc(o.lotes)} lotes</span><span>${c.pts}</span></div>
        <div class="fila"><span class="mut">Señal IA</span><span>${c.sen}</span></div>${o.estr?`<div class="mut" style="font-size:13px">${esc(o.estr)}</div>`:""}
        <div class="fila"><span class="mut">${o.ncap?"📷 "+o.ncap+" captura"+(o.ncap>1?"s":""):""}</span><span class="mut" style="font-size:12px">Ver detalle ›</span></div></div>`}).join("")}</div>
    <div class="tw jt"><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Lotes</th><th>Entrada</th><th>SL</th><th>TP</th><th>Salida</th><th>${u}</th><th>Resultado</th><th>Señal IA del día</th><th>Setup</th><th></th></tr></thead><tbody>${
      ops.slice().reverse().map(o=>{const c=celOp(o,u);return `<tr data-v="${esc(o.id)}" style="cursor:pointer"><td>${c.fecha}</td><td>${c.tipo}</td><td>${esc(o.lotes)}</td><td>${o.ent??"-"}</td><td>${o.sl??"-"}</td><td>${o.tp??"-"}</td><td>${o.sal??"-"}</td><td>${c.pts}</td><td>${c.res}</td><td>${c.sen}</td><td class="mut" style="white-space:normal;min-width:120px">${esc(o.estr||"")}</td><td class="mut">${o.ncap?"📷 "+o.ncap:""}</td></tr>`}).join("")
    }</tbody></table></div>`:'<p class="mut">Todavía no hay operaciones en este journal.</p>'}
    <p class="nota" style="text-align:left">Toca una operación para ver el detalle y las capturas. Resultados pasados no garantizan resultados futuros.${esAdmin?" Solo tú puedes agregar, editar o borrar; tus clientes lo ven en modo lectura.":""}</p></div>`;
  v.querySelectorAll("[data-j]").forEach(b=>b.onclick=()=>{jAct=b.getAttribute("data-j");jVer=12;pintarJournal()});
  v.querySelectorAll("[data-v]").forEach(b=>b.onclick=()=>verOp(jOps.find(o=>o.id===b.getAttribute("data-v"))));
  // cada foto se descarga solo cuando aparece en pantalla (ahorra datos y lecturas con cientos de sesiones)
  const cargaFoto=async im=>{if(im.dataset.ok)return;im.dataset.ok=1;try{const x=await getDoc(doc(db,"senales_ia_journal",im.dataset.ses,"capturas","0"));
    if(x.exists()&&imgOk(x.data().imagen)){im.src=x.data().imagen;im.onclick=()=>verImg(im.src)}}catch(e){}};
  const obs="IntersectionObserver" in window?new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){obs.unobserve(e.target);cargaFoto(e.target)}}),{rootMargin:"300px"}):null;
  v.querySelectorAll("img[data-ses]").forEach(im=>obs?obs.observe(im):cargaFoto(im));
  const bm=v.querySelector("#jMas");if(bm)bm.onclick=()=>{const y=window.scrollY;jVer+=12;pintarJournal();window.scrollTo(0,y)};
  v.querySelectorAll("[data-bses]").forEach(b=>b.onclick=async()=>{if(!confirm("¿Borrar esta captura de sesión?"))return;const id=b.dataset.bses;
    try{await deleteDoc(doc(db,"senales_ia_journal",id,"capturas","0")).catch(()=>{});await deleteDoc(doc(db,"senales_ia_journal",id));toast("Captura borrada");vHist()}catch(e){toast(msgErr(e))}});
  if(esAdmin){$("jNuevo").onclick=()=>editarOp(null);$("jAj").onclick=ajustesJ}
}
function celOp(o,u){const sen=jSen[`${o.fecha}_${o.activo}`],i=sen?Math.max(0,NIV.indexOf(sen.nivel)):0,d=pts(o);
  return {fecha:fmtF(o.fecha)+(o.hora?` <span class="mut">${esc(o.hora)}</span>`:""),
    tipo:o.dir==="BUY"?'<b style="color:var(--up)">COMPRA</b>':'<b style="color:var(--dn)">VENTA</b>',
    pts:d==null?"-":`<span style="color:${clsU(d)}">${d>0?"+":""}${(Math.round(d*10)/10).toLocaleString("es-CO")}${u==="pips"?"":""} ${u}</span>`,
    res:`<b style="color:${clsU(+o.pl)}">${fmtU(+o.pl)}</b>`,
    sen:sen?`<span style="color:${NIVC[i]};font-weight:700">${NIVB[i]}</span> <span class="mut">≈ ${n0(sen.rango)} ${ACT[o.activo].u}</span>`:'<span class="mut">—</span>'}}

function modal(html,ancho){const d=document.createElement("div");
  d.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:70;display:flex;align-items:center;justify-content:center;padding:14px";
  d.innerHTML=`<div class="card" style="width:100%;max-width:${ancho||520}px;display:grid;gap:12px;max-height:94vh;overflow:auto">${html}</div>`;
  document.body.appendChild(d);d.onclick=e=>{if(e.target===d)d.remove()};const x=d.querySelector("[data-x]");if(x)x.onclick=()=>d.remove();return d}

async function verOp(o){
  if(!o)return;const A=ACT[o.activo],u=o.activo==="oro"?"pips":"pts",c=celOp(o,u),sen=jSen[`${o.fecha}_${o.activo}`];
  const rr=o.ent!=null&&o.sl!=null&&o.tp!=null&&Math.abs(o.ent-o.sl)?(Math.abs(o.tp-o.ent)/Math.abs(o.ent-o.sl)).toFixed(2):null;
  const d=modal(`<div class="fila"><b style="font-size:17px">${A.nom} · ${fmtF(o.fecha)} ${esc(o.hora||"")}</b><button class="btn sec sm" data-x>✕</button></div>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:10px">${stCard("Resultado",fmtU(+o.pl),clsU(+o.pl),esc(o.lotes)+" lotes · "+(o.dir==="BUY"?"Compra":"Venta"))}${stCard("Entrada → Salida",(o.ent??"-")+" → "+(o.sal??"-"),"",c.pts.replace(/<[^>]+>/g,""))}</div>
    <div class="fila"><span class="mut">Stop Loss / Take Profit</span><b>${o.sl??"-"} / ${o.tp??"-"}${rr?` <span class="mut">(R:R 1:${rr})</span>`:""}</b></div>
    <div class="fila"><span class="mut">Señal IA del día</span><span>${c.sen}</span></div>
    ${sen&&sen.eventos_lista&&sen.eventos_lista.length?`<div class="fila"><span class="mut">Eventos</span><span style="text-align:right">${esc(sen.eventos_lista.join(", "))}</span></div>`:""}
    ${o.estr?`<div class="fila"><span class="mut">Estrategia / setup</span><b>${esc(o.estr)}</b></div>`:""}
    ${o.emo?`<div class="fila"><span class="mut">Emoción</span><span>${esc(o.emo)}</span></div>`:""}
    ${o.plan?`<div class="fila"><span class="mut">¿Seguí mi plan?</span><b style="color:${o.plan==="Sí"?"var(--up)":"var(--dn)"}">${esc(o.plan)}</b></div>`:""}
    ${o.notas?`<div><div class="cab" style="margin-bottom:4px">Notas</div><div style="white-space:pre-wrap">${esc(o.notas)}</div></div>`:""}
    <div id="vCaps">${o.ncap?'<span class="mut">Cargando capturas…</span>':""}</div>
    ${esAdmin?`<div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn dng sm" id="vB">Borrar</button><button class="btn sm" id="vE">Editar</button></div>`:""}`,640);
  if(esAdmin){d.querySelector("#vE").onclick=()=>{d.remove();editarOp(o)};
    d.querySelector("#vB").onclick=async()=>{if(!confirm("¿Borrar esta operación del journal?"))return;
      try{for(let k=0;k<(o.ncap||0);k++)await deleteDoc(doc(db,"senales_ia_journal",o.id,"capturas",String(k))).catch(()=>{});
        await deleteDoc(doc(db,"senales_ia_journal",o.id));d.remove();toast("Operación borrada");vHist()}catch(e){toast(msgErr(e))}}}
  if(o.ncap||jSes.some(x=>x.fecha===o.fecha&&x.activo===o.activo)){const caps=await cargarCaps(o,true);const z=d.querySelector("#vCaps");
    z.innerHTML=caps.length?`<div class="cab" style="margin-bottom:6px">Capturas</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px">${caps.map((c,k)=>`<img src="${c}" data-k="${k}" style="width:100%;border-radius:8px;border:1px solid var(--line);cursor:zoom-in">`).join("")}</div>`:"";
    z.querySelectorAll("img").forEach(im=>im.onclick=()=>{const g=document.createElement("div");g.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.9);z-index:90;display:flex;align-items:center;justify-content:center;cursor:zoom-out";
      g.innerHTML=`<img src="${im.src}" style="max-width:96vw;max-height:94vh;border-radius:8px">`;g.onclick=()=>g.remove();document.body.appendChild(g)})}
}
const imgOk=u=>typeof u==="string"&&/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(u)&&u.length<1100000;
async function cargarCaps(o,conSesion){const out=[];for(let k=0;k<(o.ncap||0);k++){try{const x=await getDoc(doc(db,"senales_ia_journal",o.id,"capturas",String(k)));if(x.exists()&&imgOk(x.data().imagen))out.push(x.data().imagen)}catch(e){}}
  // añade la captura automática de la sesión de ese día
  const ss=conSesion&&jSes.find(x=>x.fecha===o.fecha&&x.activo===o.activo);
  if(ss){try{const x=await getDoc(doc(db,"senales_ia_journal",ss.id,"capturas","0"));if(x.exists()&&imgOk(x.data().imagen))out.push(x.data().imagen)}catch(e){}}
  return out}
function verImg(src){const g=document.createElement("div");g.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.9);z-index:90;display:flex;align-items:center;justify-content:center;cursor:zoom-out";
  g.innerHTML=`<img src="${src}" style="max-width:96vw;max-height:94vh;border-radius:8px">`;g.onclick=()=>g.remove();document.body.appendChild(g)}

async function editarOp(o){
  const nuevo=!o,a=o?o.activo:jAct,A=ACT[a],ahora=new Date(),p2=n=>String(n).padStart(2,"0");
  o=o||{activo:a,fecha:hoyNY(),hora:p2(ahora.getHours())+":"+p2(ahora.getMinutes()),sim:a==="oro"?"XAUUSD":"USTEC",dir:"BUY",lotes:a==="oro"?0.05:0.1};
  const sel=(id,ops,val)=>`<select id="${id}" style="width:100%;background:var(--card2);border:1px solid var(--line);border-radius:11px;padding:11px;color:var(--tx)">${ops.map(x=>`<option ${x===(val||"")?"selected":""}>${x}</option>`).join("")}</select>`;
  const inp=(id,lab,val,t)=>`<div><label>${lab}</label><input id="${id}" type="${t||"number"}" step="any" value="${val??""}"></div>`;
  const d=modal(`<div class="fila"><b style="font-size:17px">${nuevo?"Nueva operación":"Editar operación"} · ${A.nom}</b><button class="btn sec sm" data-x>✕</button></div>
    <div class="grid" style="grid-template-columns:repeat(3,1fr);gap:8px">${inp("oF","Fecha",o.fecha,"date")}${inp("oH","Hora",o.hora,"time")}${inp("oS","Símbolo",esc(o.sim),"text")}</div>
    <div><label>Dirección</label><div class="seg"><button type="button" id="oB" class="${o.dir==="BUY"?"on":""}">COMPRA</button><button type="button" id="oV" class="${o.dir!=="BUY"?"on":""}">VENTA</button></div></div>
    <div class="grid" style="grid-template-columns:repeat(3,1fr);gap:8px">${inp("oL","Lotes",o.lotes)}${inp("oE","Precio de entrada",o.ent)}${inp("oSL","Stop Loss",o.sl)}${inp("oTP","Take Profit",o.tp)}${inp("oX","Precio de salida",o.sal)}${inp("oP","Resultado $ (vacío = se calcula)",o.auto?"":o.pl)}</div>
    <div><label>Estrategia / setup</label><input id="oEs" maxlength="80" placeholder="Ej: Zona 1 mitigada + señal IA Explosiva" value="${esc(o.estr||"")}"></div>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:8px"><div><label>Emoción</label>${sel("oEm",["","Tranquilo","Confiado","Dudoso","Ansioso","Con miedo","Euforia","Venganza / revenge","Aburrido"],o.emo)}</div>
      <div><label>¿Seguí mi plan?</label>${sel("oPl",["","Sí","No"],o.plan)}</div></div>
    <div><label>Capturas de pantalla (hasta 6)</label>
      <div id="oCz" style="border:1px dashed var(--line);border-radius:11px;padding:12px;display:grid;gap:8px">
        <div id="oCl" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(90px,1fr));gap:6px"></div>
        <label class="btn sec sm" style="margin:0;cursor:pointer;justify-self:center">📷 Elegir imágenes<input type="file" id="oCf" accept="image/*" multiple class="hide"></label>
        <div class="mut" id="oCm" style="font-size:12px;text-align:center">O toma la captura con Windows+Shift+S y pégala aquí con Ctrl+V.</div></div></div>
    <div><label>Notas (por qué entré, qué aprendí)</label><textarea id="oN" rows="3" maxlength="1500" style="width:100%;background:var(--card2);border:1px solid var(--line);border-radius:11px;padding:11px;color:var(--tx);font:inherit;resize:vertical">${esc(o.notas||"")}</textarea></div>
    <div class="err" id="oErr"></div><button class="btn" id="oG">Guardar operación</button>`,720);
  let dir=o.dir||"BUY";const sb=x=>{dir=x;d.querySelector("#oB").className=x==="BUY"?"on":"";d.querySelector("#oV").className=x==="SELL"?"on":""};
  d.querySelector("#oB").onclick=()=>sb("BUY");d.querySelector("#oV").onclick=()=>sb("SELL");
  let caps=o.ncap?await cargarCaps(o):[];
  const pintaCaps=()=>{d.querySelector("#oCl").innerHTML=caps.map((c,k)=>`<div style="position:relative"><img src="${c}" style="width:100%;height:70px;object-fit:cover;border-radius:6px"><button type="button" data-q="${k}" class="btn dng sm" style="position:absolute;top:3px;right:3px;padding:1px 6px">✕</button></div>`).join("");
    d.querySelectorAll("[data-q]").forEach(b=>b.onclick=()=>{caps.splice(+b.getAttribute("data-q"),1);pintaCaps()})};
  pintaCaps();
  const agregar=async fs=>{for(const f of fs){if(caps.length>=6){d.querySelector("#oCm").textContent="Máximo 6 capturas.";break}
    if(!/^image\//.test(f.type))continue;try{caps.push(await comprimir(f));pintaCaps()}catch(e){d.querySelector("#oCm").textContent="No se pudo leer una imagen"}}};
  d.querySelector("#oCf").onchange=e=>agregar([...e.target.files]);
  const alPegar=e=>{const fs=[...((e.clipboardData||{}).items||[])].filter(x=>x.type&&x.type.startsWith("image/")).map(x=>x.getAsFile());if(fs.length){e.preventDefault();agregar(fs)}};
  document.addEventListener("paste",alPegar);
  const cerrar=()=>{document.removeEventListener("paste",alPegar);d.remove()};
  d.querySelector("[data-x]").onclick=cerrar;d.onclick=e=>{if(e.target===d)cerrar()};
  d.querySelector("#oG").onclick=async()=>{
    const n=id=>{const x=d.querySelector("#"+id).value;if(x==="")return null;const v=parseFloat(String(x).replace(",","."));return isFinite(v)?v:null};
    const r={activo:a,fecha:d.querySelector("#oF").value,hora:d.querySelector("#oH").value,sim:d.querySelector("#oS").value.trim()||(a==="oro"?"XAUUSD":"USTEC"),dir,
      lotes:n("oL"),ent:n("oE"),sl:n("oSL"),tp:n("oTP"),sal:n("oX"),estr:d.querySelector("#oEs").value.trim(),emo:d.querySelector("#oEm").value,plan:d.querySelector("#oPl").value,
      notas:d.querySelector("#oN").value.trim(),ncap:caps.length,editado:serverTimestamp()};
    const E=d.querySelector("#oErr");
    if(!/^\d{4}-\d{2}-\d{2}$/.test(r.fecha)){E.textContent="Elige la fecha";return}
    if(!(r.lotes>0)){E.textContent="Escribe los lotes";return}
    const plMan=n("oP");
    if(plMan!=null){r.pl=plMan;r.auto=false}
    else{if(r.ent==null||r.sal==null){E.textContent="Pon entrada y salida, o escribe el resultado en $";return}r.pl=calcPL(r);r.auto=true}
    const id=o.id||("op"+Date.now().toString(36)+Math.random().toString(36).slice(2,5));
    d.querySelector("#oG").disabled=true;E.textContent="";
    try{
      for(let k=0;k<6;k++){if(k<caps.length)await setDoc(doc(db,"senales_ia_journal",id,"capturas",String(k)),{imagen:caps[k]});
        else if(k<(o.ncap||0))await deleteDoc(doc(db,"senales_ia_journal",id,"capturas",String(k))).catch(()=>{})}
      if(nuevo)r.creado=serverTimestamp();
      await setDoc(doc(db,"senales_ia_journal",id),r,{merge:true});cerrar();toast("Operación guardada");vHist()}
    catch(e){E.textContent=msgErr(e);d.querySelector("#oG").disabled=false}
  };
}
function ajustesJ(){
  const d=modal(`<div class="fila"><b style="font-size:17px">Ajustes de los journals</b><button class="btn sec sm" data-x>✕</button></div>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:8px">
      <div><label>Capital inicial ORO ($)</label><input id="aCo" type="number" step="any" value="${capIni("oro")}"></div>
      <div><label>Tamaño del contrato ORO (oro = 100)</label><input id="aKo" type="number" step="any" value="${contrato("oro")}"></div>
      <div><label>Capital inicial NASDAQ ($)</label><input id="aCn" type="number" step="any" value="${capIni("nasdaq")}"></div>
      <div><label>Valor por punto de 1 lote NASDAQ ($)</label><input id="aKn" type="number" step="any" value="${contrato("nasdaq")}"></div></div>
    <p class="mut" style="font-size:12.5px">El resultado se calcula como (salida − entrada) × lotes × tamaño del contrato. En el Nasdaq revisa en tu MT5 cuánto vale 1 punto con 1 lote (en muchos brokers es 1 USD; en otros, 10 o 20).</p>
    <div class="err" id="aE"></div><button class="btn" id="aG">Guardar ajustes</button>`,520);
  d.querySelector("#aG").onclick=async()=>{const n=id=>parseFloat(d.querySelector("#"+id).value)||0;
    const c={capital_oro:n("aCo"),contrato_oro:n("aKo")||100,capital_nasdaq:n("aCn"),contrato_nasdaq:n("aKn")||1};
    try{await setDoc(doc(db,"senales_ia_journal","config"),c,{merge:true});Object.assign(jCfg,c);d.remove();toast("Ajustes guardados");pintarJournal()}
    catch(e){d.querySelector("#aE").textContent=msgErr(e)}};
}

// reduce la captura a JPEG de hasta 1600 px y menos de ~700 KB (cabe en un documento de Firestore)
function comprimir(f){return new Promise((ok,mal)=>{const u=URL.createObjectURL(f),im=new Image();
  im.onload=()=>{let w=im.naturalWidth,h=im.naturalHeight,k=Math.min(1,1600/w);let q=.8,out="";
    for(let n=0;n<8;n++){const c=document.createElement("canvas");c.width=Math.round(w*k);c.height=Math.round(h*k);
      const g=c.getContext("2d");g.fillStyle="#000";g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);
      out=c.toDataURL("image/jpeg",q);if(out.length<930000)break;if(q>.55)q-=.1;else k*=.8}
    URL.revokeObjectURL(u);out.length<1000000?ok(out):mal(new Error("muy grande"))};
  im.onerror=()=>mal(new Error("imagen"));im.src=u})}

function vMt5(){
  $("v-mt5").innerHTML=`<div class="card"><div class="cab">IA Gold Signals en MetaTrader 5</div>
  <p style="margin-top:8px"><b>IA Gold Signals Pro</b> pone en tu gráfico el panel con la señal del día (volatilidad, eventos, sesgo y Zona 9AM), el plan IA con stop y objetivos, la proyección hasta las 16:00 y los niveles con probabilidad. Funciona en el oro (XAUUSD) y en el Nasdaq (USTEC / NAS100 / US100); el robot y el guardián, solo en el oro.</p>
  <div class="zgrid" style="margin:10px 0">
    <div><span>Plan Señales</span><b>Solo visual</b><i>no abre operaciones</i></div>
    <div><span>Plan Pro</span><b style="color:var(--gold)">Robot Zona 9AM</b><i>opera solo a las 9:00 en tu cuenta MT5 · con guardián</i></div>
  </div>
  <ol class="pasos">
    <li>Descarga <a href="${ARCHIVO_EX5}" download style="color:var(--gold)">${ARCHIVO_EX5}</a>.</li>
    <li>En MT5: <b>Archivo → Abrir carpeta de datos → MQL5 → Experts</b> y pega el archivo ahí. En el Navegador: <b>Asesores Expertos → clic derecho → Actualizar</b>.</li>
    <li>En MT5: <b>Herramientas → Opciones → Asesores Expertos</b>, marca <b>«Permitir WebRequest para las siguientes URL»</b> y agrega estas dos:<br>
      <code>https://identitytoolkit.googleapis.com</code><br><code>https://firestore.googleapis.com</code></li>
    <li>Abre un gráfico del oro (M15 recomendado) y arrastra <b>IA_Senales_Pro</b>. En <b>Común</b> marca <b>«Permitir trading algorítmico»</b> (y «Permitir importar DLL» si quieres los avisos con voz). En <b>Parámetros de entrada</b> escribe tu <b>usuario</b> y <b>contraseña</b> de esta app y pulsa Aceptar.</li>
    <li>Arriba a la derecha están los <b>interruptores</b> (Plan IA, Proyección, Niveles, Banda, Panel, Voz). Con el plan <b>Pro</b> también <b>OPERAR</b> y <b>GUARDIÁN</b>: toca OPERAR para que el robot entre a las 9:00 de Nueva York.</li>
    <li>Plan Pro: escribe tu <b>número de cuenta MT5</b> en <b>Mi suscripción</b> (una sola vez). El robot opera solo en esa cuenta y viene en <b>cuenta demo</b> por defecto: para real, cambia «Operar SOLO en demo» a false.</li>
    <li>Si ya usas otro Asesor Experto (un copiador u otro robot), pon IA Gold Signals Pro en <b>otro gráfico</b>: MT5 permite un solo Asesor por gráfico.</li>
  </ol>
  <p class="nota" style="text-align:left">El robot es una herramienta: opera según su regla y puede perder. Empieza en demo y usa un riesgo bajo (0,5 % por operación por defecto). Resultados pasados no garantizan resultados futuros.</p></div>`;
}
function vGuia(){
  $("v-guia").innerHTML=`<div class="card"><div class="cab">Cómo leer la señal</div>
  <ul class="pasos">
    <li><b>Nivel y rango:</b> cuánto se espera que se mueva el precio de punta a punta entre las 9:00 y las 16:00 de Nueva York. Error típico ±25 %. Lo calculan dos modelos juntos: un modelo de machine learning (gradient boosting) y una <b>red neuronal LSTM</b> que lee las últimas 96 velas de 15 minutos antes de la apertura.</li>
    <li><b>ATR:</b> lo que se mueve un día completo en promedio (14 sesiones). Sirve de referencia.</li>
    <li><b>Eventos:</b> noticias de EE. UU.; en rojo las de mayor impacto (FOMC, Powell).</li>
    <li><b>Aviso FOMC:</b> en días de tasas de la Fed el movimiento suele ser mayor y llega después del anuncio; usa el «típico» y el «amplio».</li>
    <li><b>Zona 9AM (solo oro):</b> la señal del robot. A las 9:00 de Nueva York entra a favor de la zona 1, 4 o 1-4 que el precio está tocando, o de la zona 4 nueva que se está formando. Desde las 6:00 ves la dirección <i>prevista</i>; a las 9:00 se confirma. El filtro del día avisa si hay festivos o noticias fuertes (FOMC, IPC, NFP).</li>
    <li><b>Guardián:</b> SL 20 pips y TP 40. A +30 asegura +20 y deja el TP; a +38 quita el TP y asegura +30; luego cada +20 pips sube el stop otros 20. Los viernes cierra a las 16:00 de Nueva York.</li>
    <li><b>Horario:</b> todo va en hora de Nueva York (ET). Entre marzo y noviembre (verano en EE. UU.) las 9:00 de Nueva York son las 8:00 en Colombia; el resto del año, las 9:00.</li>
    <li><b>Planes en MT5:</b> con <b>Señales</b> ves el panel, el plan IA y la proyección; con <b>Pro</b>, además, el robot opera solo a las 9:00 en tu cuenta MT5 y el guardián cuida tus operaciones. En la prueba gratis el robot funciona solo en cuenta demo.</li>
    <li><b>Sesgo (alcista o bajista):</b> experimental. Muestra hacia dónde se inclina la IA y con qué probabilidad (por ejemplo «56 % bajista»). En las pruebas 2018–2026 la dirección acertó ≈51 %, como una moneda. No la uses para decidir compra o venta.</li>
    <li><b>Úsala para</b> ajustar tus objetivos y tu riesgo: take profit realista, stop acorde a la volatilidad, menos lote en días explosivos, no forzar en días muy tranquilos.</li>
  </ul>
  <p class="nota" style="text-align:left">Validación fuera de muestra, año por año (2018–2026): al agregar la red neuronal LSTM, la correlación con el rango real subió de 0,41 a 0,42 en oro y de 0,42 a 0,45 en Nasdaq, y mejoró en 7 de cada 8 años. Herramienta de análisis; no es recomendación de inversión. Operar con apalancamiento puede hacerte perder rápidamente todo el capital invertido.</p></div>`;
}
function vCuenta(){
  if(esAdmin){$("v-cuenta").innerHTML='<div class="card">Eres el administrador: tienes acceso permanente.</div>';return}
  const v=perfil&&perfil.vence&&perfil.vence.toDate?perfil.vence.toDate():null,dias=v?Math.ceil((v-new Date())/864e5):0,vida=esVida(v)&&!(perfil&&perfil.prueba);
  $("v-cuenta").innerHTML=`<div class="card" style="display:grid;gap:10px;max-width:520px"><div class="cab">Mi suscripción</div>
  <div class="fila"><span class="mut">Usuario</span><b>${esc(nombre)}</b></div>
  <div class="fila"><span class="mut">Estado</span><b style="color:var(--up)">${perfil&&perfil.prueba?"Prueba gratis":vida?"Activa · de por vida":"Activa"}</b></div>
  <div class="fila"><span class="mut">Plan en MT5</span><b style="color:${perfil&&perfil.nivel==="pro"?"var(--gold)":"var(--tx)"}">${perfil&&perfil.nivel==="pro"?"Pro · robot Zona 9AM":perfil&&perfil.prueba?"Prueba gratis · robot solo en cuenta demo":"Señales"}</b></div>
  ${perfil&&perfil.nivel==="pro"?(perfil.cuenta_mt5?`<div class="fila"><span class="mut">Cuenta MT5 del robot</span><b>${esc(perfil.cuenta_mt5)}</b></div><div class="mut" style="font-size:12px">¿Cambiar de cuenta? Escríbenos por WhatsApp.</div>`:`<div class="aviso" style="border-color:var(--gold);margin-top:0"><b style="color:var(--gold)">Activa tu robot:</b> escribe el número de tu cuenta MT5 (solo una vez; para cambiarla después, escríbenos).<div style="display:flex;gap:8px;margin-top:8px"><input id="cMT5" inputmode="numeric" maxlength="14" placeholder="Número de cuenta MT5"><button class="btn sm" id="cMT5g" style="white-space:nowrap">Guardar</button></div></div>`):""}
  <div class="fila"><span class="mut">Precio</span><b>${PRECIO}</b></div>
  <div class="fila"><span class="mut">Vence</span><b>${vida?"Nunca ♾":(v?v.toLocaleDateString("es-CO"):"—")+` (${dias} días)`}</b></div>
  ${vida?'<div class="aviso" style="border-color:var(--gold);margin-top:0"><b style="color:var(--gold)">Tienes acceso de por vida.</b> No tienes que renovar nunca. ¡Gracias por tu confianza!</div>':`<div class="sep"></div><div class="cab">${perfil&&perfil.prueba?"Suscribirme":"Renovar o cambiar de plan"}</div>
  <div class="mut" style="font-size:13px">Los días se suman a los que ya tienes. ${PP_VISIBLE?"Pago seguro con PayPal o tarjeta; se activa solo en segundos.":"Escríbenos por WhatsApp y te activamos en breve."} El plan de por vida no vence nunca.</div>
  <div id="cPago"></div>`}
${perfil&&perfil.ultimo_pago?`<div class="mut" style="font-size:12.5px">Último pago: ${esc(perfil.ultimo_pago.plan)} · ${Number(perfil.ultimo_pago.monto||0)} USD · ${perfil.ultimo_pago.fecha&&perfil.ultimo_pago.fecha.toDate?perfil.ultimo_pago.fecha.toDate().toLocaleDateString("es-CO"):""}</div>`:""}
  <div class="sep"></div><div class="cab">Indicador en TradingView</div>
  <div class="mut" style="font-size:13px">Escribe tu usuario de TradingView (el que aparece en tu perfil). Te daremos acceso al indicador «IA GOLD SIGNALS» y lo encontrarás en Indicadores → Solo por invitación.</div>
  <div style="display:flex;gap:8px"><input id="cTV" maxlength="40" placeholder="Tu usuario de TradingView" value="${esc(perfil&&perfil.tv||"")}" autocapitalize="none" spellcheck="false"><button class="btn sm" id="cTVg" style="white-space:nowrap">Guardar</button></div>
  <div class="mut" style="font-size:12.5px" id="cTVe">${perfil&&perfil.tv?(perfil.tv_dado===perfil.tv?'<span style="color:var(--up)">✓ Acceso activo en TradingView</span>':'Acceso en trámite: lo activamos en breve.'):""}</div>
  </div>`;
  if(!vida)pagos($("cPago"));
  if($("cMT5g"))$("cMT5g").onclick=async()=>{const c=$("cMT5").value.replace(/\D/g,"");
    if(c.length<4){toast("Escribe tu número de cuenta MT5");return}
    if(!confirm(`¿Tu cuenta MT5 es ${c}? El robot solo funcionará en esa cuenta.`))return;
    try{await updateDoc(doc(db,"ia_usuarios",uid),{cuenta_mt5:c});perfil.cuenta_mt5=c;toast("Cuenta guardada: el robot ya puede operar en "+c);vCuenta()}
    catch(e){toast(msgErr(e))}};
  $("cTVg").onclick=async()=>{const t=$("cTV").value.trim().replace(/^@/,"");
    if(!tvOk(t)){toast("Usuario de TradingView no válido");return}
    try{await updateDoc(doc(db,"ia_usuarios",uid),{tv:t});perfil.tv=t;toast("Usuario de TradingView guardado");vCuenta()}catch(e){toast(msgErr(e))}};
}

// ====== recomendar ======
function vRec(){
  const base=location.origin+location.pathname,usu=esAdmin?"":nombre,link=usu?`${base}?ref=${encodeURIComponent(usu)}`:base;
  const msg=(window.I18N?I18N.t:x=>x)(`Te recomiendo IA Gold Signals de Gold Trading Academy: cada día a las 8:50 a. m. (hora de Nueva York) te dice cuánto se van a mover el oro y el Nasdaq en la sesión. Tienes 7 días de prueba gratis, sin tarjeta 👉 ${link}`);
  $("v-rec").innerHTML=`<div class="card" style="max-width:620px;display:grid;gap:12px">
    <div class="cab">🎁 Recomienda IA Gold Signals</div>
    <p>Comparte tu enlace con amigos y compañeros de trading. Al registrarse con él reciben <b>7 días de prueba gratis</b>${usu?" y quedan registrados como recomendados por ti":""}.</p>
    <div><label>${usu?"Tu enlace personal":"Enlace de la app"}</label><div style="display:flex;gap:8px"><input id="rL" readonly value="${esc(link)}"><button class="btn sec" id="rC" style="white-space:nowrap">Copiar</button></div></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">
      <a class="btn" style="text-decoration:none;text-align:center;background:#25d366;color:#06200f" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">WhatsApp</a>
      <a class="btn" style="text-decoration:none;text-align:center;background:#2aa4e0;color:#051a26" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(msg.replace(" 👉 "+link,""))}">Telegram</a>
      <button class="btn sec" id="rS">Más opciones…</button></div>
    <div class="mut" style="font-size:12.5px">Mensaje que se envía:<br><span style="color:var(--tx)">${esc(msg)}</span></div>
    ${usu?`<div class="card" style="background:var(--card2);border-color:var(--gold);padding:14px"><b style="color:var(--gold)">Tu premio</b>
      <div style="margin-top:6px">Por cada amigo que se suscriba con tu enlace ganas <b>${PREMIO_MES} días gratis</b> si paga el plan mensual, o <b>${PREMIO_ANUAL} días gratis</b> si paga el plan anual. Se suman solos a tu suscripción.</div></div>`:`<p class="mut" style="font-size:12.5px">Como administrador compartes el enlace general. En la pestaña Clientes ves quién recomendó a cada usuario.</p>`}
  </div>`;
  $("rC").onclick=()=>{const i=$("rL");i.select();(navigator.clipboard?navigator.clipboard.writeText(link):Promise.reject()).then(()=>toast("Enlace copiado")).catch(()=>{document.execCommand("copy");toast("Enlace copiado")})};
  $("rS").onclick=()=>{if(navigator.share)navigator.share({title:"IA Gold Signals",text:msg.replace(" 👉 "+link,""),url:link}).catch(()=>{});else $("rC").click()};
}

// ====== administrador: clientes ======
async function contarPend(){try{const q=await getDocs(collection(db,"ia_usuarios"));let n=0;q.forEach(d=>{if(d.data().estado==="pendiente")n++});$("tAdm").textContent=n?`Clientes (${n})`:"Clientes"}catch(e){}}
async function vAdmin(){
  const v=$("v-admin");v.innerHTML='<div class="card mut">Cargando clientes…</div>';
  try{
    const q=await getDocs(collection(db,"ia_usuarios"));subs=[];
    q.forEach(d=>{const x=d.data();subs.push({id:d.id,nombre:x.nombre,ref:x.ref||"",ref_premiado:!!x.ref_premiado,premios:x.premios||0,tv:x.tv||"",tv_dado:x.tv_dado||"",nivel:x.nivel==="pro"?"pro":"senales",cuenta:x.cuenta_mt5||"",pago:x.ultimo_pago||null,estado:x.estado,prueba:!!x.prueba,vence:x.vence&&x.vence.toDate?x.vence.toDate():null,t:x.creado&&x.creado.toMillis?x.creado.toMillis():0})});
    const ahora=new Date(),est=x=>x.estado==="activo"?(x.vence&&x.vence>ahora?(x.prueba?"prueba":"activa"):(x.prueba?"prueba terminada":"vencida")):x.estado;
    const ord={pendiente:0,"prueba terminada":1,vencida:2,prueba:3,activa:4,bloqueado:5};
    subs.sort((a,b)=>(ord[est(a)]-ord[est(b)])||((a.vence||0)-(b.vence||0)));
    const col={activa:"var(--up)",prueba:"var(--l1)","prueba terminada":"var(--mut)",vencida:"var(--l3)",pendiente:"var(--gold)",bloqueado:"var(--dn)"};
    const act=subs.filter(x=>est(x)==="activa").length,pru=subs.filter(x=>est(x)==="prueba").length;
    const refs={};subs.forEach(x=>{if(x.ref){refs[x.ref]=refs[x.ref]||{n:0,p:0};refs[x.ref].n++;if(est(x)==="activa")refs[x.ref].p++}});
    const topRef=Object.entries(refs).sort((a,b)=>b[1].n-a[1].n);
    v.innerHTML=`<div class="card"><div class="fila" style="margin-bottom:10px"><div class="cab">Clientes del Indicador IA</div><div class="mut" style="font-size:13px">${act} pagando · ${pru} en prueba · ${subs.length} en total</div></div>
    ${(()=>{const dar=subs.filter(x=>["activa","prueba"].includes(est(x))&&x.tv&&x.tv_dado!==x.tv).length,qui=subs.filter(x=>!["activa","prueba"].includes(est(x))&&x.tv_dado).length;return dar||qui?`<div class="aviso" style="margin:0 0 12px;border-color:var(--gold)"><b>TradingView:</b> ${dar?`${dar} por dar acceso`:""}${dar&&qui?" · ":""}${qui?`${qui} por quitar acceso`:""}. Hazlo en la página del script → «Manage access», y luego márcalo aquí.</div>`:""})()}
    <div class="tw"><table><thead><tr><th>Usuario</th><th>Estado</th><th>Vence</th><th>Plan MT5</th><th>TradingView</th><th>Registro</th><th>Recomendado por</th><th></th></tr></thead><tbody>${
      subs.map(x=>{const e=est(x),d=x.vence?Math.ceil((x.vence-ahora)/864e5):null;
        return `<tr><td><b>${esc(x.nombre)}</b></td><td><span class="pill" style="background:#1e222d;color:${col[e]}">${e}</span></td>
        <td>${esVida(x.vence)&&!x.prueba?'<b style="color:var(--gold)">De por vida ♾</b>':x.vence?x.vence.toLocaleDateString("es-CO")+(d!==null?` <span class="mut">(${d} d)</span>`:""):"—"}${x.pago?`<div class="mut" style="font-size:11.5px">💳 ${esc(x.pago.medio||"")} · ${esc(x.pago.plan||"")} · ${x.pago.fecha&&x.pago.fecha.toDate?x.pago.fecha.toDate().toLocaleDateString("es-CO"):""}</div>`:""}</td><td>${planCelda(x)}</td><td>${tvCelda(x,e)}</td><td class="mut">${x.t?new Date(x.t).toLocaleDateString("es-CO"):"—"}</td><td>${x.ref?`🎁 ${esc(x.ref)}`:'<span class="mut">—</span>'}</td>
        <td><button class="btn sm" data-u="${x.id}" data-d="30">+30 días</button> <button class="btn sm" data-u="${x.id}" data-d="365">+1 año</button> <button class="btn sec sm" data-u="${x.id}" data-d="7">+7</button> ${e!=="bloqueado"?`<button class="btn dng sm" data-u="${x.id}" data-b="1">Bloquear</button>`:""}</td></tr>`}).join("")
    }</tbody></table></div>
    ${topRef.length?`<div class="sep"></div><div class="cab" style="margin-bottom:6px">🎁 Recomendaciones</div><div class="tw"><table><thead><tr><th>Usuario que recomendó</th><th>Registrados</th><th>Ya pagan</th><th>Días ganados</th></tr></thead><tbody>${topRef.map(([k,v])=>{const q=subs.find(s=>String(s.nombre).toLowerCase()===k.toLowerCase());return `<tr><td><b>${esc(k)}</b></td><td>${v.n}</td><td style="color:var(--up);font-weight:700">${v.p}</td><td>${q&&q.premios?"+"+q.premios:"—"}</td></tr>`}).join("")}</tbody></table></div>`:""}
    <p class="nota" style="text-align:left">Premio por recomendar: cuando actives con «+30 días» o «+1 año» a alguien que llegó recomendado, la app te preguntará si das ${PREMIO_MES} o ${PREMIO_ANUAL} días a quien lo recomendó (solo la primera vez que paga). Cada cuenta nueva recibe 7 días de prueba gratis. «+30 días» (mensual) o «+1 año» (anual) activan la suscripción pagada y suman desde hoy, o desde el vencimiento si aún está vigente (así no pierde los días de prueba que le queden). Al vencer, pierde el acceso solo, en la app y en MT5.</p></div>`;
    v.querySelectorAll("button[data-u]").forEach(b=>b.onclick=()=>accion(b));
    v.querySelectorAll("button[data-tv]").forEach(b=>b.onclick=()=>accionTV(b));
    v.querySelectorAll("button[data-plan]").forEach(b=>b.onclick=()=>guardarPlan(b));
  }catch(e){v.innerHTML=`<div class="card mut">${esc(msgErr(e))}</div>`}
}
// Plan MT5: Señales (solo visual) o Pro (robot Zona 9AM + guardián en UNA cuenta MT5 que registras tú)
function planCelda(x){
  return `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
    <select data-pn="${x.id}" style="width:auto;padding:4px 6px"><option value="senales"${x.nivel!=="pro"?" selected":""}>Señales</option><option value="pro"${x.nivel==="pro"?" selected":""}>Pro</option></select>
    <input data-pc="${x.id}" value="${esc(x.cuenta)}" placeholder="Cuenta MT5" inputmode="numeric" maxlength="14" style="width:110px;padding:4px 6px">
    <button class="btn sm" data-plan="${x.id}">Guardar</button></div>
    ${x.nivel==="pro"?(x.cuenta?`<div style="font-size:11.5px;color:var(--up)">Robot activo en ${esc(x.cuenta)}</div>`:'<div style="font-size:11.5px;color:var(--gold)">Falta la cuenta MT5</div>'):""}`}
async function guardarPlan(b){
  const id=b.getAttribute("data-plan"),x=subs.find(s=>s.id===id);
  const nivel=document.querySelector(`[data-pn="${id}"]`).value,cuenta=document.querySelector(`[data-pc="${id}"]`).value.replace(/\D/g,"");
  if(nivel==="pro"&&!cuenta&&!confirm(`${x.nombre} queda en plan Pro sin cuenta MT5: el robot no operará hasta que la escribas. ¿Guardar así?`))return;
  b.disabled=true;
  try{await updateDoc(doc(db,"ia_usuarios",id),{nivel,cuenta_mt5:cuenta,actualizado:serverTimestamp()});
    toast(`${x.nombre}: plan ${nivel==="pro"?"Pro":"Señales"}${cuenta?" · cuenta "+cuenta:""}`);vAdmin()}
  catch(e){toast(msgErr(e));b.disabled=false}}
// TradingView: tú das o quitas el acceso en la página del script (botón «Manage access») y aquí lo marcas
function tvCelda(x,e){
  const vig=e==="activa"||e==="prueba";
  if(!x.tv&&!x.tv_dado)return '<span class="mut">—</span>';
  let h=x.tv?`<b>${esc(x.tv)}</b> <button class="btn sec sm" data-tv="${x.id}" data-k="copiar" title="Copiar">⧉</button>`:"";
  if(vig&&x.tv&&x.tv_dado!==x.tv)h+=`<div><button class="btn sm" data-tv="${x.id}" data-k="dar">Marcar acceso dado</button>${x.tv_dado?` <span class="mut" style="font-size:12px">· quitar a ${esc(x.tv_dado)}</span>`:""}</div>`;
  else if(!vig&&x.tv_dado)h+=`<div><span class="pill" style="background:#3a1d1f;color:#ff9a9a">quitar acceso</span> <button class="btn dng sm" data-tv="${x.id}" data-k="quitar">Marcar quitado</button></div>`;
  else if(x.tv_dado)h+=` <span style="color:var(--up)" title="Acceso dado">✓</span>`;
  return h}
async function accionTV(b){
  const id=b.getAttribute("data-tv"),k=b.getAttribute("data-k"),x=subs.find(s=>s.id===id);
  if(k==="copiar"){try{await navigator.clipboard.writeText(x.tv);toast(`Copiado: ${x.tv}`)}catch(e){toast(x.tv)}return}
  b.disabled=true;
  try{await updateDoc(doc(db,"ia_usuarios",id),{tv_dado:k==="dar"?x.tv:""});toast(k==="dar"?`${x.tv}: marcado con acceso`:`${x.nombre}: acceso quitado`);vAdmin()}
  catch(e){toast(msgErr(e));b.disabled=false}}
async function accion(b){
  const id=b.getAttribute("data-u"),x=subs.find(s=>s.id===id);b.disabled=true;
  try{
    if(b.getAttribute("data-b")){await updateDoc(doc(db,"ia_usuarios",id),{estado:"bloqueado"});toast(`${x.nombre}: bloqueado`)}
    else{const dias=+b.getAttribute("data-d"),base=x.vence&&x.vence>new Date()&&x.estado==="activo"?x.vence:new Date();
      const nv=new Date(base.getTime()+dias*864e5);
      await updateDoc(doc(db,"ia_usuarios",id),{estado:"activo",prueba:dias===7&&x.prueba,vence:Timestamp.fromDate(nv),actualizado:serverTimestamp()});
      let msg=`${x.nombre}: activo hasta ${nv.toLocaleDateString("es-CO")}`;
      // premio por recomendar: la primera vez que el recomendado paga (+7 días mensual, +30 días anual)
      if(dias>=30&&x.ref&&!x.ref_premiado){
        const pr=dias>=365?PREMIO_ANUAL:PREMIO_MES,q=subs.find(s=>String(s.nombre).toLowerCase()===String(x.ref).toLowerCase());
        if(q&&q.estado!=="bloqueado"&&confirm(`${x.nombre} fue recomendado por ${q.nombre}.\n¿Darle a ${q.nombre} ${pr} días gratis de premio?`)){
          const bq=q.vence&&q.vence>new Date()&&q.estado==="activo"?q.vence:new Date(),nq=new Date(bq.getTime()+pr*864e5);
          await updateDoc(doc(db,"ia_usuarios",q.id),{estado:"activo",vence:Timestamp.fromDate(nq),premios:(q.premios||0)+pr,actualizado:serverTimestamp()});
          await updateDoc(doc(db,"ia_usuarios",id),{ref_premiado:true});
          msg+=` · premio a ${q.nombre}: +${pr} días`}
      }
      toast(msg)}
    vAdmin();contarPend();
  }catch(e){toast(msgErr(e));b.disabled=false}
}

if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
