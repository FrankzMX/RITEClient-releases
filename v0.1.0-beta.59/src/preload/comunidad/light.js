// RITE Light: el «puerto» de la Comunidad de rite.lat. El núcleo
// (comunidad.js, junto a este archivo) es el mismo de RITE Rust y de la
// extensión; aquí solo va lo de Light:
//   - los scripts gratis los baja y guarda el cliente (src/main/comunidad.js),
//     por el puente que pone el preload (window.riteComunidadLight);
//   - la pestaña se ve dentro del menú de Light, en la sección Comunidad
//     (un <slot> del menú; este archivo dibuja dentro de #rite-comunidad);
//   - Premium por ahora está en RITE Rust (R.light) y no hay hitmarkers ni
//     íconos de kill (Light no los tiene).
// Corre en la página. Hasta que abres la sección no dibuja ni pide nada; lo
// único que hace al cargar es poner el CSS que instalaste desde Comunidad.
//
// @author FRANKZ
(function () {
  if (window.top !== window || typeof window.__RITE_COMUNIDAD__ !== "function") return;
  var puente = window.riteComunidadLight;
  if (!puente) return;

  var aj = puente.ajustes() || {};
  var idioma = aj.idioma === "en" ? "en" : "es";
  // RITE Client (el completo) usa este mismo puerto: los textos del núcleo que
  // nombran a RITE Light dicen RITE Client ahí. Ante rite.lat se presenta igual
  // («light»): es el mismo motor y lo que funciona en uno funciona en el otro.
  var NOMBRE = aj.edicion === "client" ? "RITE Client" : "RITE Light";
  var R = { light: true };
  var A = { premium: [], scripts: Array.isArray(aj.scripts) ? aj.scripts.slice() : [], mira: { on: false }, hitkill: {} };
  var nada = function () {};

  var EN = {};
  function tr(es, vars) {
    var t = idioma === "en" && EN.hasOwnProperty(es) ? EN[es] : es;
    if (NOMBRE !== "RITE Light") t = t.split("RITE Light").join(NOMBRE);
    for (var k in vars || {}) t = t.split("{" + k + "}").join(vars[k]);
    return t;
  }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) {
      if (k === "text") e.textContent = tr(attrs[k]);
      else if (k === "title" || k === "placeholder") e.setAttribute(k, tr(attrs[k]));
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }

  // El CSS instalado desde Comunidad (temas de rite.lat incluidos), en su propia hoja.
  var hoja = document.createElement("style");
  hoja.id = "rite-comunidad-css";
  function ponerCss() {
    var inst = COM.instalados();
    hoja.textContent = Object.keys(inst).filter(function (id) { return inst[id].tipo === "css"; })
      .map(function (id) { return "/* " + String(inst[id].nombre).replace(/\*\//g, "") + " */\n" + (inst[id].css || ""); }).join("\n");
    var padre = document.head || document.documentElement;
    if (padre && hoja.parentNode !== padre) padre.appendChild(hoja);
  }

  // Lo que el núcleo le pide al cliente.
  function send(m) {
    if (!m) return;
    if (m.t === "script" && m.accion === "instalar") {
      puente.instalar(m.id, m.pc).then(function (archivo) {
        if (archivo) A.scripts = A.scripts.filter(function (n) { return n !== archivo; }).concat([archivo]);
        window.__riteScriptListo(m.id, archivo || null);
      }, function () { window.__riteScriptListo(m.id, null); });
    } else if (m.t === "script" && m.accion === "quitar") puente.quitar(m.id);
    else if (m.t === "reiniciar") puente.reiniciar();
    else if (m.t === "abrir") puente.abrir(String(m.url || ""));
  }

  var COM = window.__RITE_COMUNIDAD__({
    R: R, A: A, send: send, save: nada, CSS_MAX: 200000,
    idioma: function () { return idioma; },
    tr: tr, el: el,
    pintarMira: nada, pintarHitKill: nada, refrescarMiraHK: nada,
    ponerCss: function () { ponerCss(); },
    // «Subido por X · Aprobado por Y», de la lista firmada de rite.lat.
    firmas: function () { return puente.firmas ? puente.firmas() : null; },
  });
  EN = COM.EN;
  if (document.head) ponerCss();
  else document.addEventListener("DOMContentLoaded", ponerCss, { once: true });

  // El mismo negro del menú.
  var V = {
    fondo: "#0e0f12", sup: "#15161a", sup2: "#1b1c21", borde: "#34363d", linea: "#26282e",
    texto: "#eef0f3", tenue: "#9a9ca3", fuente: "Outfit,ui-sans-serif,system-ui,'Segoe UI',sans-serif",
  };
  // Plateado en Light; dorado en RITE Client, como el resto de su menú.
  var ORO = NOMBRE === "RITE Client";
  var ACA = ORO ? "224,179,74" : "185,190,199", AC = "rgb(" + ACA + ")", AC_CLARO = ORO ? "#f3d48a" : "#e4e7ec";
  var AC_GRAD = "linear-gradient(135deg," + AC + "," + AC_CLARO + ")";
  var BASE =
    ":host{all:initial;display:block;height:100%}" +
    ".fondo{height:100%;font:13px/1.4 " + V.fuente + ";color:" + V.texto + ";-webkit-user-select:none;user-select:none;cursor:default}" +
    ".pan{height:100%;overflow:auto;box-sizing:border-box;min-height:0}" +
    "h2{font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:" + V.tenue + ";margin:0 0 10px}" +
    "input,textarea{-webkit-user-select:text;user-select:text}" +
    "select{background:" + V.sup + ";color:#eee;border:1px solid " + V.borde + ";border-radius:6px;padding:4px 8px;width:110px;font:inherit}" +
    "select{color-scheme:dark}select option,select optgroup{background:#16171b;color:#e7e8ea}select option:checked{background:#3a3d44;color:#fff}" +
    "input[type=text]{background:" + V.sup + ";color:#eee;border:1px solid " + V.borde + ";border-radius:6px;padding:6px 8px;font:13px ui-monospace,Consolas,monospace}input[type=text]:focus{outline:none;border-color:" + AC + "}" +
    "button.bt{all:unset;cursor:pointer;padding:6px 12px;border-radius:7px;background:" + V.sup2 + ";border:1px solid " + V.borde + "}button.bt:hover{background:#2b2f36}" +
    ".nota{color:" + V.tenue + ";font-size:12px;margin-top:10px}" +
    ".aviso{display:none;align-items:center;gap:12px;color:#e4e7ec;width:100%}.aviso.si{display:flex}.aviso button{margin-left:auto;white-space:nowrap}" +
    "button.x{all:unset;cursor:pointer;width:26px;height:26px;border-radius:6px;display:grid;place-items:center;color:#9aa0a9;font-size:16px}button.x:hover{background:#1f2127;color:#fff}" +
    "button.prim:disabled{opacity:.6;cursor:default}" +
    "button.prim{all:unset;cursor:pointer;padding:5px 12px;border-radius:7px;background:" + AC_GRAD + ";color:#111;font-weight:600}button.prim:hover{background:" + AC_CLARO + "}";

  // La sección: se arma la primera vez que la abres (y otra vez si cambiaste el idioma).
  var raiz = null, fondo = null, panel = null, hecha = "";
  function abrir() {
    var caja = document.getElementById("rite-comunidad");
    if (!caja) return;
    var a = puente.ajustes() || {};
    idioma = a.idioma === "en" ? "en" : "es";
    if (Array.isArray(a.scripts)) A.scripts = a.scripts.slice();
    if (!raiz) {
      raiz = caja.attachShadow({ mode: "closed" });
      var estilo = document.createElement("style");
      estilo.textContent = BASE + COM.css({ V: V, AC: AC, ACA: ACA, AC_CLARO: AC_CLARO, AC_GRAD: AC_GRAD });
      raiz.appendChild(estilo);
    }
    if (!panel || hecha !== idioma) {
      if (fondo) fondo.remove();
      panel = COM.construir(function (archivo, on) {
        if (!archivo) return;
        A.scripts = A.scripts.filter(function (n) { return n !== archivo; });
        if (on) A.scripts.push(archivo);
        puente.activar(archivo, !!on);
      }, null, nada);
      hecha = idioma;
      fondo = el("div", { class: "fondo" }, [panel.pan]);
      raiz.appendChild(fondo);
      // Con una ventanita de Comunidad abierta, Esc la cierra a ella y no al menú.
      new MutationObserver(function () {
        caja.toggleAttribute("data-rite-encima-del-menu", !!fondo.querySelector(".com-dlg:not([hidden])"));
      }).observe(fondo, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
    }
    panel.cargar();
  }
  window.addEventListener("rite-comunidad", abrir);
  // Esc para las ventanitas de Comunidad: solo después de abrirla y nunca en partida (D51; Kirka b36bb0d4:
  // la partida es /games/…; «rite-ruta» lo avisa src/preload/features/fase.js).
  var esc = function (e) { if (e.code === "Escape" && panel && panel.cerrarDialogo()) e.preventDefault(); }, escOn = false;
  var oirEsc = function () {
    var on = !!panel && !/^\/games\//.test(location.pathname);
    if (on === escOn) return;
    escOn = on;
    (on ? window.addEventListener : window.removeEventListener).call(window, "keydown", esc, true);
  };
  window.addEventListener("rite-comunidad", oirEsc);
  window.addEventListener("rite-ruta", oirEsc);
  window.addEventListener("popstate", oirEsc);
})();
