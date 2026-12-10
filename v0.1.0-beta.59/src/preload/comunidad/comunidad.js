// RITE Comunidad: el núcleo compartido de la pestaña Comunidad de rite.lat.
// Es el mismo archivo en todos los clientes RITE (RITE Rust, RITE Light y la
// extensión): lista, ficha, choques, gratis → Premium, avisos de versión nueva,
// instalar, actualizar y quitar. Cada cliente solo pone su «puerto»: cómo guarda
// un script y cómo saca un Premium. La fuente es la de RITE Rust (src/comunidad.js);
// los demás clientes la copian tal cual.
//
// Puerto (lo que el núcleo pide con ctx.send y lo que el cliente contesta):
//   { t: "script", accion: "instalar", id, pc }  → baja el script de rite.lat y lo
//       guarda; contesta window.__riteScriptListo(id, archivo | null).
//   { t: "script", accion: "quitar", id }        → lo borra.
//   { t: "premium", accion: "instalar" | "quitar", id } → Premium con licencia;
//       contesta window.__ritePremiumListo(id, ok, estado) y, al revisar la
//       licencia, window.__ritePremium(estado, reiniciar).
//   { t: "reiniciar" } y { t: "abrir", url }.
// Miras, skyboxes, ajustes, CSS, hitmarkers e íconos de kill no necesitan puerto:
// viven en el localStorage de Kirka.
//
// R.ext (la extensión): solo gratis. Todo Premium sale con candado y lleva a
// RITE Rust, y no se ofrece Auto Misiones (reglas de las tiendas y de Kirka).
// R.light (RITE Light): por ahora también solo gratis (Premium con candado que
// lleva a RITE Rust), y sin hitmarkers ni íconos de kill (Light no los tiene).
//
// Uso: var com = window.__RITE_COMUNIDAD__(ctx) desde el menú de cada cliente.
// @author FRANKZ
(function () {
  if (window.top !== window) return;
  window.__RITE_COMUNIDAD__ = function (ctx) {
  delete window.__RITE_COMUNIDAD__;
  // Lo que pone el menú del cliente. Las funciones se piden al momento de usarlas
  // porque varias se definen después en el menú.
  var R = ctx.R, A = ctx.A, send = ctx.send, save = ctx.save, CSS_MAX = ctx.CSS_MAX;
  var idioma = ctx.idioma;
  var tr = function () { return ctx.tr.apply(null, arguments); };
  var el = function () { return ctx.el.apply(null, arguments); };
  var pintarMira = function () { return ctx.pintarMira(); };
  var pintarHitKill = function () { return ctx.pintarHitKill(); };
  var refrescarMiraHK = function () { return ctx.refrescarMiraHK(); };
  var ponerCss = function () { return ctx.ponerCss(); };
  // Quién subió y quién aprobó cada script, sacado de la lista firmada de rite.lat.
  // Solo la dan los clientes que la revisan (ctx.firmas: promesa de { id: { subio, aprobo } }).
  var FIRMAS = {};
  function lineaFirma(id) {
    var f = id && FIRMAS[id];
    if (!f || !f.subio || !f.aprobo) return null;
    var d = el("div", { class: "com-firma" });
    d.textContent = tr("Subido por {s} · Aprobado por {a}", { s: f.subio, a: f.aprobo });
    return d;
  }

  // ---------- Comunidad: lo instalado ----------
  // Se guarda en el localStorage de Kirka: { id: { tipo, nombre, version, css | puesto + respaldo } }.
  // Miras, skyboxes y ajustes son llaves del propio Kirka: al instalar se guarda
  // lo que había (respaldo) y al quitar se regresa, si nadie lo cambió después.
  var COM_LLAVE = "rite-comunidad";
  var NOMBRES_PREMIUM = "rite-premium-nombres";
  // Id anónimo de esta PC (al azar, no sale de nada tuyo) para que rite.lat cuente
  // cada instalación de la Comunidad una sola vez por PC.
  var PC = (function () {
    var v = "";
    try { v = localStorage.getItem("rite-pc") || ""; } catch (e) {}
    if (!/^[a-f0-9]{32}$/.test(v)) {
      var b = new Uint8Array(16); crypto.getRandomValues(b);
      v = Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
      try { localStorage.setItem("rite-pc", v); } catch (e) {}
    }
    return v;
  })();
  function instalados() {
    try { var v = JSON.parse(localStorage.getItem(COM_LLAVE) || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; }
  }
  function guardarInstalados(v) { try { localStorage.setItem(COM_LLAVE, JSON.stringify(v)); } catch (e) {} }

  // Nombre y descripción de un item de Comunidad en el idioma del menú (vacío en inglés = el de español).
  var nombreDe = function (it) { return (idioma() === "en" && it.nombreEn) || it.nombre; };
  var descDe = function (it) { return (idioma() === "en" && it.descripcionEn) || it.descripcion || ""; };
  // La imagen en inglés si la hay (rite.lat la manda en previewEn); si no, la de español.
  var fotoDe = function (it) { return it ? (idioma() === "en" && it.previewEn) || it.preview || "" : ""; };
  // Licencia RITE de esta PC (la maneja main.rs; aquí solo nombre y qué módulos abre, nunca el pase).
  // abiertos: los premium que el servidor dice que abre esta licencia (al revisarla). Manda sobre
  // «modulos», porque «*» no abre los de licencia especial (RITE Minimapa, RITE Replay).
  var LIC = { licencia: R.licencia || null, abiertos: null, alCambiar: [] };
  // gratisAuto: la licencia gratis que el cliente saca solo (no abre los Premium de paga).
  var P0 = R.premium && !Array.isArray(R.premium) ? R.premium : null;
  LIC.gratisAuto = !!(R.gratisAuto || (P0 && P0.gratisAuto));
  var licGratis = function (est) { if (est && est.gratisAuto !== undefined) LIC.gratisAuto = !!est.gratisAuto; };
  var licAbiertos = function (est) { if (est && Array.isArray(est.abiertos)) LIC.abiertos = est.abiertos.map(function (a) { return a && a.id; }); };
  if (!Array.isArray(A.premium)) A.premium = [];
  var licAbre = function (id) {
    if (!LIC.licencia) return false;
    if (LIC.abiertos) return LIC.abiertos.indexOf(id) >= 0;
    var m = LIC.licencia.modulos;
    return !!(m && (m.indexOf("*") >= 0 || m.indexOf(id) >= 0));
  };
  var licCambio = function () { LIC.alCambiar.forEach(function (f) { try { f(); } catch (e) {} }); };
  var ERR_LIC = {
    "licencia-invalida": "Esa licencia no existe. Revisa que la copiaste completa.",
    "revocada": "Esa licencia fue revocada.",
    "otra-pc": "Esa licencia ya está activada en otra PC. Pide que la liberen.",
    "limite": "Demasiados intentos. Espera unos minutos.",
    "sin-conexion": "No hay conexión con el servidor de licencias.",
  };

  // ---------- Comunidad: la pestaña ----------
  var RITE = "https://rite.lat";
  // Qué cliente es, para rite.lat: cada item dice en cuáles funciona (campo «necesita»).
  var CLIENTE = R.ext ? "ext" : R.light ? "light" : "rust";
  var NOMBRE_TIPO = { mira: "Mira", skybox: "Skybox", ajustes: "Ajustes", css: "CSS", script: "Script", hitmarker: "Hitmarker", kill: "Kill" };
  // Hitmarkers e íconos de kill de Comunidad: la imagen va a Mira → Hitmarker / Ícono de kill.
  var esHK = function (t) { return t === "hitmarker" || t === "kill"; };
  var URL_HK = /^https:\/\/rite\.lat\/api\/comunidad\/img\/[0-9a-f]{40}\.(png|webp)$/;
  // Secciones de Comunidad. Ya no hay «Todo»: se entra por la portada y cada tipo tiene su lugar.
  var SECCIONES = [["inicio", "Inicio"], ["script", "Scripts"], ["mira", "Miras"], ["skybox", "Skyboxes"], ["ajustes", "Ajustes"], ["css", "CSS"], ["hitmarker", "Hitmarkers"], ["kill", "Íconos de kill"], ["instalado", "Instalado"]];
  // Grupos de ajustes de Kirka que se comparten de cada tipo (igual que en rite.lat).
  var GRUPOS = { mira: ["CROSSHAIR", "SNIPER", "HITMARKER"], skybox: ["SKYBOX"], ajustes: null };
  var LLAVE_KIRKA = /^SETTINGS___SETTING\/([A-Z0-9_]+)___SETTING\/[A-Z0-9_]+___SETTING$/;
  if (R.light) SECCIONES = SECCIONES.filter(function (s) { return !esHK(s[0]); });
  var esAjustes = function (t) { return t === "mira" || t === "skybox" || t === "ajustes"; };
  // Categorías de los scripts (las pone el autor en rite.lat), cada una con su color.
  var CATEGORIAS = [["utilidad", "Utilidad"], ["combate", "Combate"], ["visual", "Visual"], ["stream", "Stream y cast"]];
  var COLOR_CAT = { utilidad: "#3fd0b6", combate: "#ff6b5e", visual: "#a98bff", stream: "#4fb7ff" };
  var COLOR_TIPO = { mira: "#ff6b5e", skybox: "#4fb7ff", ajustes: "#3fd0b6", css: "#a98bff", script: "#8b9099", hitmarker: "#e0a06a", kill: "#f2c14e" };
  // Mientras un script de RITE no tenga categoría en rite.lat, se usa esta.
  var CAT_RESPALDO = {
    "rust-custom-skin-link": "visual", "rust-estelas-balas": "visual", "rust-numeros-dano": "visual",
    "rust-teclas-mouse": "stream", "rust-minimapa-cast": "stream", "rust-rite-replay": "stream",
    "rust-auto-misiones": "utilidad", "rust-rite-modos": "utilidad",
  };
  var nombreCat = function (c) { for (var i = 0; i < CATEGORIAS.length; i++) if (CATEGORIAS[i][0] === c) return tr(CATEGORIAS[i][1]); return ""; };
  var ICONO_REJILLA = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="1.5" y="1.5" width="5" height="5" rx="1"/><rect x="9.5" y="1.5" width="5" height="5" rx="1"/><rect x="1.5" y="9.5" width="5" height="5" rx="1"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/></svg>';
  var ICONO_LISTA = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="2.5" cy="3.5" r="1.2"/><circle cx="2.5" cy="8" r="1.2"/><circle cx="2.5" cy="12.5" r="1.2"/><path d="M6 3.5h8.5M6 8h8.5M6 12.5h8.5"/></svg>';
  // Link para apoyar a RITE (Ko-fi, Buy Me a Coffee…). Vacío = la tarjeta dice «Muy pronto».
  var DONAR = "https://ko-fi.com/ritelat";
  // Scripts que tocan lo mismo y no conviene tener prendidos a la vez. Las claves son
  // el id del Premium (la versión gratis de ese script cuenta igual). Revisado el 17-nov-2026.
  var CHOQUES = [
    { a: "rust-rite-cast", b: "rust-minimapa-cast", por: "Los dos ponen un minimapa en modo espectador: RITE Cast ya trae el RITE Minimapa." },
    { a: "rust-royale-hud", b: "rust-brujula-reloj", por: "Los dos ponen una brújula arriba al centro en RITE: Royale." },
  ];
  // Scripts puestos a mano en Documentos\RITEClient\scripts que son uno de estos (por el nombre del archivo).
  var ARCHIVOS = { "rust-minimapa-cast": /minimapa/i, "rust-rite-cast": /rite.?cast/i, "rust-royale-hud": /royale.?hud/i, "rust-brujula-reloj": /br[uú]jula/i };
  // Al pasar de gratis a Premium, sus opciones se copian a la Premium (solo si la Premium
  // todavía no tiene las suyas). La llave de la gratis no se borra: si vuelves, ahí siguen.
  // Arma y Estelas guardan otra forma de opciones en cada edición y no se copian.
  var MIGRAR = {
    "rust-vida-baja": ["rite-vida-baja-gratis", "rite-vida-baja-premium"],
    "rust-teclas-mouse": ["rite-teclas-mouse-gratis", "rite-teclas-mouse"],
    "rust-numeros-dano": ["rite-numeros-dano-gratis", "rite-numeros-comic"],
    "rust-brujula-reloj": ["rite-brujula-reloj-gratis", "rite-brujula-reloj-premium"],
    "rust-buscador-salas": ["rite-buscador-salas-gratis", "rite-buscador-salas-premium"],
    "rust-modo-streamer": ["rite-modo-streamer-gratis", "rite-modo-streamer-premium"],
    "rust-salida-rapida": ["rite-salida-rapida-gratis", "rite-salida-rapida-premium"],
    "rust-sin-espera-esc": ["rite-sin-espera-esc-gratis", "rite-sin-espera-esc-premium"],
    "rust-stats-sesion": ["rite-stats-sesion-gratis", "rite-stats-sesion-premium"],
    "rust-auto-misiones": ["rite-auto-misiones-gratis", "rite-auto-misiones"],
    "rust-abrir-cofres": ["rite-abrir-cofres-gratis", "rite-abrir-cofres-premium"],
  };

  function exportar(tipo) {
    var out = {}, n = 0;
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i), m = LLAVE_KIRKA.exec(k || "");
      if (!m) continue;
      var g = GRUPOS[tipo];
      if (g ? g.indexOf(m[1]) < 0 : m[1] === "MOBILE") continue;
      try { out[k] = JSON.parse(localStorage.getItem(k)); n++; } catch (e) {}
    }
    return n ? JSON.stringify(out) : "";
  }


  // La mira de Kirka dibujada con sus ajustes (la misma cuenta que miraSvg en rite.lat).
  function miraSvg(a) {
    var L = 160, c = L / 2;
    var g = function (k, d) { var v = a["SETTINGS___SETTING/CROSSHAIR___SETTING/" + k + "___SETTING"]; return v === undefined ? d : v; };
    var n = function (k, d) { return Math.max(0, Math.min(64, Number(g(k, d)) || 0)); };
    var limpio = function (v) { return String(v).replace(/[^#0-9a-zA-Z(),.% ]/g, ""); };
    var fondo = '<rect width="160" height="160" fill="#3d5a73"/><rect y="99" width="160" height="61" fill="#4f6b3a"/>';
    var url = String(g("STATIC_URL", ""));
    if (/^https:\/\//.test(url) && String(g("STATIC_MODE", "custom")) !== "custom")
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">' + fondo + '<image href="' + url.replace(/["<>]/g, "") + '" x="48" y="48" width="64" height="64"/></svg>';
    var color = limpio(g("CUSTOM_COLOR", "#ffffff"));
    var borde = Number(g("CUSTOM_OUTLINE", 0)) ? limpio(g("CUSTOM_OUTLINE_COLOR", "#000000")) : "";
    var bw = n("CUSTOM_OUTLINE_THICKNESS", 1) * 2;
    var s = n("CUSTOM_SIZE", 5) * 2, gap = n("CUSTOM_GAP", 3) * 2, t = Math.max(1, n("CUSTOM_THICKNESS", 2)) * 2;
    var b = [];
    if (Number(g("CUSTOM_TOP", 1))) b.push([c - t / 2, c - gap - s, t, s]);
    if (Number(g("CUSTOM_BOTTOM", 1))) b.push([c - t / 2, c + gap, t, s]);
    if (Number(g("CUSTOM_LEFT", 1))) b.push([c - gap - s, c - t / 2, s, t]);
    if (Number(g("CUSTOM_RIGHT", 1))) b.push([c + gap, c - t / 2, s, t]);
    if (Number(g("CUSTOM_DOT", 0))) { var d = Math.max(1, n("CUSTOM_DOT_SIZE", 1)) * 2; b.push([c - d / 2, c - d / 2, d, d]); }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">' + fondo + b.map(function (r) {
      return '<rect x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '" fill="' + color + '"' +
        (borde ? ' stroke="' + borde + '" stroke-width="' + bw + '" paint-order="stroke"' : "") + "/>";
    }).join("") + "</svg>";
  }

  function construirComunidad(alCambiarScripts, alHaberNuevas, irALicencia) {
    var items = [], cargando = false, cargado = false;
    var leer = function (k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
    var anotar = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
    var seccion = leer("rite-comunidad-seccion", "inicio");
    if (!SECCIONES.some(function (s) { return s[0] === seccion; })) seccion = "inicio";
    // Cuadrícula o lista: lo elige cada quien y se recuerda.
    var modo = leer("rite-comunidad-vista", "rejilla") === "lista" ? "lista" : "rejilla";
    var busca = "", cat = "", edicion = "", orden = "populares";
    // Cada script con su edición gratis y su Premium juntos (una sola tarjeta por script).
    var familias = [], famDe = {};
    var sinPremium = function (s) { return String(s || "").replace(/\s*premium\s*$/i, ""); };
    var base = function (s) { return sinPremium(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); };
    function armar() {
      familias = []; famDe = {};
      var scripts = items.filter(function (i) { return i.tipo === "script"; });
      scripts.forEach(function (p) { if (p.premium) familias.push({ clave: p.premium, premium: p, gratis: null }); });
      scripts.forEach(function (g) {
        if (g.premium) return;
        var f = null;
        for (var k = 0; k < familias.length && !f; k++) {
          var x = familias[k];
          if (x.gratis || !x.premium) continue;
          if (g.par === x.clave || base(g.nombre) === base(x.premium.nombre) || (g.nombreEn && x.premium.nombreEn && base(g.nombreEn) === base(x.premium.nombreEn))) f = x;
        }
        if (f) f.gratis = g; else familias.push({ clave: "g:" + g.id, premium: null, gratis: g });
      });
      familias.forEach(function (f) {
        if (f.gratis) famDe[f.gratis.id] = f;
        if (f.premium) famDe[f.premium.id] = f;
        f.cat = (f.gratis && f.gratis.categoria) || (f.premium && f.premium.categoria) || CAT_RESPALDO[f.clave] || "";
        f.descargas = (f.gratis ? Math.max(0, f.gratis.descargas) : 0) + (f.premium ? Math.max(0, f.premium.descargas) : 0);
      });
      // Nombres de los Premium, para el menú de Scripts cuando alguno no cargó.
      var nombres = {};
      familias.forEach(function (f) { if (f.premium) nombres[f.clave] = { es: f.premium.nombre, en: f.premium.nombreEn || "" }; });
      try { localStorage.setItem(NOMBRES_PREMIUM, JSON.stringify(nombres)); } catch (e) {}
    }
    var famNombre = function (f) { return sinPremium(nombreDe(f.gratis || f.premium)); };
    var famDesc = function (f) { return descDe(f.gratis || f.premium); };
    var famVista = function (f) { return fotoDe(f.premium) || fotoDe(f.gratis); };
    var esOficial = function (it) { return it.oficial !== undefined ? !!it.oficial : /^(FRANKZ|RITE)$/i.test(it.autor || ""); };
    var premPuesta = function (f) { return !!(f.premium && A.premium.indexOf(f.clave) >= 0); };
    var gratPuesta = function (f, inst) { return !!(f.gratis && inst[f.gratis.id]); };
    var nombreClave = function (k) { for (var i = 0; i < familias.length; i++) if (familias[i].clave === k) return famNombre(familias[i]); return k; };
    var esPremiumDePaga = function () { return !!LIC.licencia && !LIC.gratisAuto && LIC.licencia.nombre !== "Gratis"; };

    // Lo instalado que tiene versión nueva en rite.lat (el autor la editó y el staff la aprobó).
    // Al actualizar, el script se baja otra vez y sus opciones se quedan (viven en el navegador).
    var nuevas = function () {
      var inst = instalados();
      return items.filter(function (i) { return !i.premium && inst[i.id] && inst[i.id].version !== i.version; }).length;
    };

    // ---- Choques: lo que está puesto y lo que pisaría a qué ----
    function clavesPuestas() {
      var inst = instalados(), out = {};
      A.premium.forEach(function (m) { out[m] = nombreClave(m); });
      Object.keys(inst).forEach(function (id) {
        var f = famDe[id];
        if (f) out[f.clave] = famNombre(f); else out[inst[id].tipo + ":" + id] = nombreDe(inst[id]);
      });
      (A.scripts || []).forEach(function (a) {
        for (var k in ARCHIVOS) if (ARCHIVOS[k].test(a) && !out[k]) out[k] = a.replace(/\.user\.js$|\.js$/i, "");
      });
      if (A.mira && A.mira.on) out["rite-mira"] = tr("Mira de RITE Rust");
      return out;
    }
    function choquesCon(clave, tipo, puestas, item) {
      var res = [], visto = {};
      var add = function (k, por, sobra) {
        if (k === clave || !puestas[k] || visto[k]) return;
        visto[k] = 1; res.push({ clave: k, nombre: puestas[k], por: por, sobra: sobra });
      };
      // En CHOQUES, «b» es el que sobra cuando están los dos (p. ej. RITE Cast ya trae el minimapa).
      CHOQUES.forEach(function (c) { if (c.a === clave) add(c.b, tr(c.por), c.b); else if (c.b === clave) add(c.a, tr(c.por), c.b); });
      // rite.lat puede mandar en cada item con qué choca (claves).
      if (item && Array.isArray(item.choques)) item.choques.forEach(function (k) { add(k, tr("Los dos cambian lo mismo en el juego.")); });
      if (tipo === "mira") add("rite-mira", tr("Con las dos prendidas vas a ver dos miras encima."));
      if (tipo === "css") Object.keys(puestas).forEach(function (k) {
        if (k.indexOf("css:") === 0) add(k, tr("Los dos cambian cómo se ve Kirka. Si tocan lo mismo, gana el último que instalaste."));
      });
      return res;
    }
    function choquesPuestos(puestas) {
      var ks = Object.keys(puestas), res = [];
      ks.forEach(function (k, i) {
        var tipo = k.indexOf(":") > 0 ? k.split(":")[0] : "script";
        var f = null; for (var j = 0; j < familias.length; j++) if (familias[j].clave === k) f = familias[j];
        choquesCon(k, tipo, puestas, f && (f.premium || f.gratis)).forEach(function (c) {
          var q = c.sobra || c.clave;
          if (ks.indexOf(c.clave) > i) res.push({ a: puestas[k], b: c.nombre, por: c.por, quitar: q, quitarNombre: puestas[q] });
        });
      });
      return res;
    }

    // ---- Ventanita de Comunidad: preguntas y ficha de cada script ----
    var dlg = el("div", { class: "com-dlg" });
    dlg.hidden = true;
    dlg.addEventListener("mousedown", function (e) { if (e.target === dlg) cerrarDlg(); });
    function cerrarDlg() { if (dlg.hidden) return false; dlg.hidden = true; dlg.textContent = ""; return true; }
    function abrirDlg(nodos, ancho) {
      dlg.textContent = "";
      var caja = el("div", { class: "com-dlg-caja" + (ancho ? " ancha" : ""), role: "dialog", "aria-modal": "true" }, nodos);
      dlg.appendChild(caja);
      dlg.hidden = false;
      var b = caja.querySelector(".com-dlg-bot button, .com-ed button, button.x");
      if (b) b.focus();
    }
    // opciones: [[texto, clase, función]]; la primera es la que se recomienda.
    function preguntar(titulo, texto, opciones) {
      var tit = el("b", { class: "com-dlg-tit" }); tit.textContent = titulo;
      var p = el("p"); p.textContent = texto;
      var bot = el("div", { class: "com-dlg-bot" });
      opciones.forEach(function (o) {
        var b = el("button", { class: "com-b " + o[1] });
        b.textContent = o[0];
        b.addEventListener("click", function () { cerrarDlg(); if (o[2]) o[2](); });
        bot.appendChild(b);
      });
      abrirDlg([tit, p, bot]);
    }
    // Uno por uno: quitar el que choca e instalar, instalar los dos o cancelar.
    function confirmarChoques(nombre, ch, seguir) {
      if (!ch.length) { seguir(); return; }
      var c = ch[0];
      var quitarlo = [tr("Quitar «{b}» e instalar", { b: c.nombre }), "claro", function () { quitarClave(c.clave); confirmarChoques(nombre, ch.slice(1), seguir); }];
      var cancelar = [tr("Cancelar"), "borde", function () { pintar(); }];
      // Si lo que ya tienes trae lo mismo y más (c.sobra no es el otro), lo que se recomienda es no instalar.
      var sobraElNuevo = c.sobra && c.sobra !== c.clave;
      if (sobraElNuevo) { cancelar[1] = "claro"; quitarlo[1] = "borde"; }
      var ops = sobraElNuevo ? [cancelar, [tr("Instalar los dos"), "borde", function () { confirmarChoques(nombre, ch.slice(1), seguir); }], quitarlo]
        : [quitarlo, [tr("Instalar los dos"), "borde", function () { confirmarChoques(nombre, ch.slice(1), seguir); }], cancelar];
      preguntar(tr("«{a}» choca con «{b}»", { a: nombre, b: c.nombre }), c.por, ops);
    }

    var estado = el("div", { class: "nota com-estado" });
    // Aviso de qué hacer para que se note: nada (CSS), recargar Kirka o reiniciar el cliente.
    var avisoTxt = el("span", { style: "flex:1" });
    var avisoBtn = el("button", { class: "prim" });
    var aviso = el("div", { class: "aviso com-aviso" }, [avisoTxt, avisoBtn]);
    var pendiente = ""; // "recargar" | "reiniciar"
    var avisar = function (efecto, nombre) {
      if (efecto === "reiniciar" || pendiente === "reiniciar") {
        var varios = pendiente && (pendiente !== "reiniciar" || efecto !== "reiniciar");
        pendiente = "reiniciar";
        avisoTxt.textContent = varios ? tr("Reinicia el cliente para que tus cambios surtan efecto.") : tr("Reinicia el cliente para que «{n}» surta efecto.", { n: nombre });
        avisoBtn.textContent = tr("Reiniciar cliente");
        avisoBtn.onclick = function () { save(); send({ t: "reiniciar" }); };
      } else if (efecto === "recargar") {
        pendiente = "recargar";
        avisoTxt.textContent = tr("Recarga Kirka para que «{n}» surta efecto.", { n: nombre }) + (/^\/games/.test(location.pathname) ? tr(" Te saca de la partida.") : "");
        avisoBtn.textContent = tr("Recargar");
        avisoBtn.onclick = function () { location.reload(); };
      } else {
        if (pendiente) return; // no tapar un aviso que sigue haciendo falta
        avisoTxt.textContent = tr("«{n}» ya se aplicó.", { n: nombre });
        avisoBtn.textContent = "OK";
        avisoBtn.onclick = function () { aviso.classList.remove("si"); };
      }
      aviso.classList.add("si");
    };
    var efectoDe = function (tipo) { return tipo === "css" || esHK(tipo) ? "nada" : tipo === "script" ? "reiniciar" : "recargar"; };
    // Hitmarker o ícono de kill: si en Mira pusiste otra imagen (o la quitaste), ya no cuenta como instalado.
    var limpiarHK = function () {
      var inst = instalados(), cambio = false;
      Object.keys(inst).forEach(function (id) {
        var hk = inst[id].hk;
        if (hk && A.hitkill[hk.campo] !== hk.url) { delete inst[id]; cambio = true; }
      });
      if (cambio) guardarInstalados(inst);
    };

    var quitar = function (id, callado) {
      var inst = instalados(), it = inst[id];
      if (!it) return;
      if (it.puesto) {
        for (var k in it.puesto) {
          // Solo se regresa si sigue como lo dejamos (si lo cambiaste en Kirka, se respeta).
          if (localStorage.getItem(k) !== it.puesto[k]) continue;
          if (it.respaldo[k] === null || it.respaldo[k] === undefined) localStorage.removeItem(k);
          else localStorage.setItem(k, it.respaldo[k]);
        }
      }
      // Hitmarker o ícono de kill: vuelve lo que tenías antes, si sigue puesto el nuestro.
      if (it.hk && A.hitkill[it.hk.campo] === it.hk.url) {
        A.hitkill[it.hk.campo] = typeof it.hk.respaldo === "string" ? it.hk.respaldo : "";
        save(); pintarHitKill(); refrescarMiraHK();
      }
      // Un script se quita, pero sus opciones y datos (en el localStorage) se quedan.
      if (it.tipo === "script") {
        send({ t: "script", accion: "quitar", id: id });
        alCambiarScripts(it.archivo, false);
      }
      delete inst[id];
      guardarInstalados(inst);
      if (it.tipo === "css") ponerCss();
      if (!callado) avisar(efectoDe(it.tipo), nombreDe(it));
      // Lo que se instaló con él en paquete (p. ej. el script de un tema) se va con él.
      var resto = instalados();
      Object.keys(resto).forEach(function (o) { if (resto[o].paquete === id) quitar(o, callado); });
    };
    // Paquete: rite.lat puede mandar en un item otros que se instalan con él (un tema CSS y su script).
    var delPaquete = function (item) {
      var ids = Array.isArray(item.paquete) ? item.paquete : [];
      return items.filter(function (i) { return i.id !== item.id && ids.indexOf(i.id) >= 0 && !i.premium; });
    };
    var quitarPremium = function (mod, nombre) {
      A.premium = A.premium.filter(function (m) { return m !== mod; });
      send({ t: "premium", accion: "quitar", id: mod });
      save(); avisar("reiniciar", nombre);
    };
    // Quita lo que sea que esté puesto con esa clave (Premium, gratis, item de otro tipo o archivo suelto).
    function quitarClave(k) {
      if (k === "rite-mira") { A.mira.on = false; pintarMira(); save(); return; }
      if (A.premium.indexOf(k) >= 0) quitarPremium(k, nombreClave(k));
      var inst = instalados();
      Object.keys(inst).forEach(function (id) {
        var f = famDe[id];
        if ((f && f.clave === k) || inst[id].tipo + ":" + id === k) quitar(id);
      });
      (A.scripts || []).slice().forEach(function (a) {
        if (ARCHIVOS[k] && ARCHIVOS[k].test(a)) { alCambiarScripts(a, false); avisar("reiniciar", a); }
      });
    }

    // Los userscripts los baja el cliente (main.rs) y contesta aquí.
    var esperando = {};
    window.__riteScriptListo = function (id, archivo) {
      var it = esperando[id]; delete esperando[id];
      if (!it) return;
      if (!archivo) { estado.textContent = tr("No se pudo instalar «{n}». Intenta otra vez.", { n: nombreDe(it) }); pintar(); return; }
      var inst = instalados();
      var paq = it.porPaquete || (inst[id] && inst[id].paquete);
      inst[id] = { tipo: "script", nombre: it.nombre, nombreEn: it.nombreEn || "", version: it.version, archivo: archivo };
      if (paq) inst[id].paquete = paq;
      guardarInstalados(inst);
      alCambiarScripts(archivo, true);
      avisar("reiniciar", nombreDe(it));
      pintar();
      if (alHaberNuevas) alHaberNuevas(nuevas());
    };

    var instalar = function (item) {
      estado.textContent = "";
      if (item.tipo === "script") {
        esperando[item.id] = item;
        send({ t: "script", accion: "instalar", id: item.id, pc: PC });
        pintar();
        return;
      }
      esperando[item.id] = item;
      pintar();
      fetch(RITE + "/api/comunidad/item/" + item.id + "?instalar=1&pc=" + PC).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
        var inst = instalados();
        var paq = item.porPaquete || (inst[d.id] && inst[d.id].paquete);
        // Una sola mira, un solo skybox y un solo juego de ajustes a la vez; la anterior se quita.
        if (d.tipo !== "css") for (var otro in inst) if (inst[otro].tipo === d.tipo && otro !== d.id) quitar(otro, true);
        if (inst[d.id]) quitar(d.id, true);
        inst = instalados();
        var nuevo = { tipo: d.tipo, nombre: d.nombre, nombreEn: d.nombreEn || "", version: d.version };
        if (paq) nuevo.paquete = paq;
        if (d.tipo === "css") {
          nuevo.css = String(d.contenido || "").slice(0, CSS_MAX);
        } else if (esHK(d.tipo)) {
          // La imagen va a Mira (hitmarker o ícono de kill) y se guarda lo que había para regresarlo al quitar.
          var url = d.contenido && String(d.contenido.url || "");
          if (!URL_HK.test(url)) throw 0;
          var campo = d.tipo === "kill" ? "kill" : "hit";
          nuevo.hk = { campo: campo, url: url, respaldo: String(A.hitkill[campo] || "") };
          A.hitkill[campo] = url; A.hitkill.on = true;
          save(); pintarHitKill(); refrescarMiraHK();
        } else if (esAjustes(d.tipo)) {
          nuevo.puesto = {}; nuevo.respaldo = {};
          for (var k in d.contenido) {
            if (!LLAVE_KIRKA.test(k)) continue;
            var v = JSON.stringify(d.contenido[k]);
            nuevo.respaldo[k] = localStorage.getItem(k);
            nuevo.puesto[k] = v;
            localStorage.setItem(k, v);
          }
        } else throw 0;
        inst[d.id] = nuevo;
        guardarInstalados(inst);
        if (d.tipo === "css") ponerCss();
        avisar(efectoDe(d.tipo), nombreDe(d));
        if (alHaberNuevas) alHaberNuevas(nuevas());
      }).catch(function () {
        estado.textContent = tr("No se pudo bajar «{n}». Revisa tu conexión.", { n: nombreDe(item) });
      }).then(function () { delete esperando[item.id]; pintar(); });
    };
    // Antes de instalar: ¿choca con algo que ya tienes?
    function pedirInstalar(item) {
      var f = famDe[item.id];
      var clave = f ? f.clave : item.tipo + ":" + item.id;
      confirmarChoques(f ? famNombre(f) : nombreDe(item), choquesCon(clave, item.tipo, clavesPuestas(), item), function () {
        instalar(item);
        var inst = instalados();
        delPaquete(item).forEach(function (c) { if (!inst[c.id]) instalar(Object.assign({}, c, { porPaquete: item.id })); });
      });
    }
    var lineaPaquete = function (item) {
      var c = delPaquete(item);
      if (!c.length) return null;
      var d = el("div", { class: "com-paquete" });
      d.textContent = tr("Paquete: también instala «{n}»").split("{n}").join(c.map(nombreDe).join("», «"));
      return d;
    };

    // Scripts premium: el código lo baja main.rs del servidor de licencias (nunca de rite.lat).
    var esperandoP = {}, reemplazo = {};
    var migrar = function (mod) {
      var m = MIGRAR[mod];
      if (!m) return;
      try { var v = localStorage.getItem(m[0]); if (v !== null && localStorage.getItem(m[1]) === null) localStorage.setItem(m[1], v); } catch (e) {}
    };
    // Si tienes la gratis puesta, primero se pregunta: la gratis se desinstala (sus opciones se quedan).
    function pedirPremium(f) {
      var inst = instalados();
      var seguir = function () {
        confirmarChoques(famNombre(f), choquesCon(f.clave, "script", clavesPuestas(), f.premium), function () {
          esperandoP[f.clave] = f.premium;
          reemplazo[f.clave] = gratPuesta(f, instalados()) ? f.gratis.id : null;
          estado.textContent = "";
          send({ t: "premium", accion: "instalar", id: f.clave });
          pintar();
        });
      };
      if (!gratPuesta(f, inst)) { seguir(); return; }
      preguntar(tr("Pasar a {n} Premium", { n: famNombre(f) }),
        tr("Esto desinstalará «{n}» (la versión gratis). Tu configuración y tus datos se quedan guardados. ¿Deseas continuar?", { n: nombreDe(f.gratis) }),
        [[tr("Continuar"), "oro", seguir], [tr("Cancelar"), "borde", null]]);
    }
    function pedirLicencia(f) {
      var n = famNombre(f);
      if (R.ext || R.light) { preguntar(tr("«{n}» es de RITE Rust", { n: n }), R.light ? tr("Por ahora los scripts Premium están en RITE Rust. En RITE Light puedes usar su versión gratis.") : tr("Los scripts Premium están en RITE Rust para Windows. En el navegador puedes usar su versión gratis."), [[tr("Conocer RITE Rust"), "oro", function () { send({ t: "abrir", url: RITE + "/" }); }], [tr("Cerrar"), "borde", null]]); return; }
      var ops = [];
      if (DONAR && !esPremiumDePaga()) ops.push([tr("Conseguir Premium"), "oro", function () { send({ t: "abrir", url: DONAR }); }]);
      ops.push([tr("Activar mi licencia"), ops.length ? "borde" : "oro", irALicencia], [tr("Cerrar"), "borde", null]);
      preguntar(tr("{n} es Premium", { n: n }), esPremiumDePaga()
        ? tr("Tu licencia no abre «{n}». Algunos scripts, como RITE Cast, piden una licencia especial.", { n: n })
        : tr("Para usarlo necesitas una licencia RITE Premium. Si ya tienes una, actívala en Configuración."), ops);
    }
    window.__ritePremiumListo = function (mod, ok, est) {
      var item = esperandoP[mod]; delete esperandoP[mod];
      if (est && est.licencia !== undefined) { LIC.licencia = est.licencia; }
      licGratis(est); licAbiertos(est);
      var g = reemplazo[mod]; delete reemplazo[mod];
      if (!item) { pintar(); return; }
      if (ok) {
        if (A.premium.indexOf(mod) < 0) A.premium.push(mod);
        if (g) { migrar(mod); quitar(g, true); }
        save();
        fetch(RITE + "/api/comunidad/item/" + item.id + "?instalar=1&pc=" + PC).catch(function () {});
        avisar("reiniciar", sinPremium(nombreDe(item)) + " Premium");
        if (g) estado.textContent = tr("Se desinstaló la versión gratis. Tu configuración se quedó guardada.");
      } else estado.textContent = (est && ERR_LIC[est.error] ? tr(ERR_LIC[est.error]) : tr("No se pudo instalar «{n}». Intenta otra vez.", { n: nombreDe(item) }));
      licCambio();
    };
    LIC.alCambiar.push(function () { pintar(); });

    // ---- Piezas ----
    var iniciales = function (s) { return String(s || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join("").toUpperCase(); };
    function vista(src, tipo, item, nombre) {
      var b = el("button", { class: "com-vista" + (esHK(tipo) ? " hk " + tipo : ""), "aria-label": nombre || "" });
      if (tipo === "skybox" && src) {
        // La vista de un skybox es la cruz con las 6 caras: se enseña la tira del medio.
        var s = el("span", { class: "sky" }); s.style.backgroundImage = 'url("' + RITE + src + '")'; b.appendChild(s);
      } else if (src) b.appendChild(el("img", { src: RITE + src, alt: "", loading: "lazy" }));
      else if (tipo === "mira" && item && item.vista) b.innerHTML = miraSvg(item.vista);
      else { var g = el("span", { class: "com-genera" }); g.textContent = iniciales(nombre); b.appendChild(g); }
      return b;
    }
    var boton = function (texto, clase, fn) {
      var b = el("button", { class: "com-b " + clase });
      b.textContent = texto;
      if (fn) b.addEventListener("click", fn); else b.disabled = true;
      return b;
    };
    var ok = function (texto, clase) { var s = el("span", { class: "com-ok " + (clase || "") }); s.textContent = texto; return s; };
    // antes: se llama primero en cada botón (la ficha se cierra antes de seguir).
    function botonesGratis(f, inst, cont, antes, solo) {
      var g = f.gratis;
      var ir = function (fn) { return function () { if (antes) antes(); fn(); }; };
      if (premPuesta(f)) { if (solo) cont.appendChild(ok(tr("Incluida en tu Premium"))); return; }
      if (esperando[g.id]) { cont.appendChild(boton(tr("Instalando…"), "claro crece")); return; }
      var puesto = inst[g.id];
      if (puesto) {
        if (puesto.version !== g.version) {
          var act = boton(tr("Actualizar"), "claro", ir(function () { instalar(g); }));
          act.title = tr("Hay versión nueva. Tus opciones se quedan.");
          cont.appendChild(act);
        } else cont.appendChild(ok(f.premium ? tr("✓ Gratis") : tr("✓ Instalado")));
        cont.appendChild(boton(tr("Quitar"), "borde", ir(function () { quitar(g.id); pintar(); })));
      } else cont.appendChild(boton(f.premium && !solo ? tr("Instalar gratis") : tr("Instalar"), "claro crece", ir(function () { pedirInstalar(g); })));
    }
    function botonesPrem(f, inst, cont, antes) {
      var ir = function (fn) { return function () { if (antes) antes(); fn(); }; };
      if (esperandoP[f.clave]) { cont.appendChild(boton(tr("Instalando…"), "oro crece")); return; }
      if (premPuesta(f)) {
        cont.appendChild(ok(tr("✓ Premium"), "oro"));
        cont.appendChild(boton(tr("Quitar"), "borde", ir(function () { quitarPremium(f.clave, famNombre(f) + " Premium"); pintar(); })));
      } else if (!licAbre(f.clave)) {
        cont.appendChild(boton("🔒 " + tr("Premium"), "candado crece", ir(function () { pedirLicencia(f); })));
      } else {
        cont.appendChild(boton(gratPuesta(f, inst) ? tr("Pasar a Premium") : f.gratis ? tr("Instalar Premium") : tr("Instalar"), "oro crece", ir(function () { pedirPremium(f); })));
      }
    }
    var lineaChoque = function (ch, puesto) {
      if (!ch.length) return null;
      var d = el("div", { class: "com-choca" });
      d.textContent = (puesto ? tr("Choca con «{b}»") : tr("Choca con «{b}», que ya tienes")).split("{b}").join(ch.map(function (c) { return c.nombre; }).join("», «"));
      d.title = ch[0].por;
      return d;
    };
    function meta(cat, descargas, autor, oficial) {
      var m = el("div", { class: "com-meta" });
      if (cat) { var c = el("span", { class: "cat", style: "--c:" + (COLOR_CAT[cat] || "#8b9099") }); c.textContent = nombreCat(cat); m.appendChild(c); }
      if (oficial) m.appendChild(el("span", { class: "of", text: "Oficial RITE" }));
      else if (autor) { var a = el("span"); a.textContent = tr("de {a}", { a: autor }); m.appendChild(a); }
      var n = el("span");
      n.textContent = descargas >= 0 ? tr(descargas === 1 ? "{n} instalación" : "{n} instalaciones", { n: descargas }) : tr("Ya no está en rite.lat");
      m.appendChild(n);
      return m;
    }
    function tarjetaFam(f, inst, puestas) {
      var p = premPuesta(f), g = gratPuesta(f, inst);
      var t = el("article", { class: "com-tarjeta" + (f.premium ? " es-premium" : "") + (p || g ? " puesto" : ""), style: "--c:" + (COLOR_CAT[f.cat] || "#8b9099") });
      var v = vista(famVista(f), "script", null, famNombre(f));
      v.addEventListener("click", function () { ficha(f); });
      var sellos = el("span", { class: "com-sellos" });
      if (f.gratis) sellos.appendChild(el("span", { class: "com-sello verde", text: "Gratis" }));
      if (f.premium) sellos.appendChild(el("span", { class: "com-sello oro", text: "Premium" }));
      v.appendChild(sellos);
      var nom = el("button", { class: "com-nombre" });
      nom.textContent = famNombre(f); nom.title = famNombre(f);
      nom.addEventListener("click", function () { ficha(f); });
      var desc = el("div", { class: "com-desc" }); desc.textContent = famDesc(f);
      var bot = el("div", { class: "com-botones" });
      if (f.gratis) botonesGratis(f, inst, bot);
      if (f.premium) botonesPrem(f, inst, bot);
      var it = f.premium || f.gratis;
      t.append(v, el("div", { class: "com-info" }, [nom, desc, meta(f.cat, f.descargas, it.autor, esOficial(it)), lineaFirma(f.gratis && f.gratis.id), lineaChoque(choquesCon(f.clave, "script", puestas, it), p || g)]), bot);
      return t;
    }
    function tarjetaItem(item, inst, puestas) {
      var puesto = inst[item.id];
      var t = el("article", { class: "com-tarjeta" + (puesto ? " puesto" : ""), style: "--c:" + (COLOR_TIPO[item.tipo] || "#8b9099") });
      var v = vista(fotoDe(item), item.tipo, item, nombreDe(item));
      v.tabIndex = -1;
      v.appendChild(el("span", { class: "com-sellos" }, [el("span", { class: "com-sello", text: NOMBRE_TIPO[item.tipo] || item.tipo })]));
      var nom = el("b", { class: "com-nombre" }); nom.textContent = nombreDe(item); nom.title = nombreDe(item);
      var desc = el("div", { class: "com-desc" }); desc.textContent = descDe(item);
      var bot = el("div", { class: "com-botones" });
      if (esperando[item.id]) bot.appendChild(boton(tr("Instalando…"), "claro crece"));
      else if (puesto) {
        if (puesto.version !== item.version && !item.fuera) bot.appendChild(boton(tr("Actualizar"), "claro", function () { instalar(item); }));
        else bot.appendChild(ok(tr("✓ Instalado")));
        bot.appendChild(boton(tr("Quitar"), "borde", function () { quitar(item.id); pintar(); }));
      } else bot.appendChild(boton(tr("Instalar"), "claro crece", function () { pedirInstalar(item); }));
      t.append(v, el("div", { class: "com-info" }, [nom, desc, meta("", item.descargas, item.autor, !item.fuera && esOficial(item)),
        lineaPaquete(item), lineaChoque(choquesCon(item.tipo + ":" + item.id, item.tipo, puestas, item), !!puesto)]), bot);
      return t;
    }
    // Ficha de un script: imagen grande y las dos ediciones lado a lado.
    function ficha(f) {
      var inst = instalados();
      var img = el("div", { class: "com-ficha-img", style: "--c:" + (COLOR_CAT[f.cat] || "#8b9099") });
      var src = famVista(f);
      if (src) img.appendChild(el("img", { src: RITE + src, alt: "" }));
      else { var gg = el("span", { class: "com-genera" }); gg.textContent = iniciales(famNombre(f)); img.appendChild(gg); }
      var h = el("h4"); h.textContent = famNombre(f);
      var d = el("p", { class: "com-ficha-desc" }); d.textContent = famDesc(f);
      var it = f.premium || f.gratis;
      var ed = el("div", { class: "com-ed" + (f.gratis && f.premium ? "" : " una") });
      var col = function (clase, titulo, item, fn) {
        var p = el("p"); p.textContent = descDe(item);
        var bot = el("div", { class: "com-botones" });
        fn(bot);
        return el("div", { class: clase }, [el("b", { text: titulo }), p, bot]);
      };
      if (f.gratis) ed.appendChild(col("grat", "Gratis", f.gratis, function (b) { botonesGratis(f, inst, b, cerrarDlg, true); }));
      if (f.premium) ed.appendChild(col("prem", "Premium", f.premium, function (b) { botonesPrem(f, inst, b, cerrarDlg); }));
      var ch = lineaChoque(choquesCon(f.clave, "script", clavesPuestas(), it), premPuesta(f) || gratPuesta(f, inst));
      abrirDlg([el("button", { class: "x com-cerrar", text: "✕", title: "Cerrar (Esc)", onclick: cerrarDlg }),
        el("div", { class: "com-ficha-cab" }, [img, el("div", { class: "com-ficha-cuerpo" }, [h, meta(f.cat, f.descargas, it.autor, esOficial(it)), lineaFirma(f.gratis && f.gratis.id), d, ch])]), ed], true);
    }

    // ---- Barra de arriba: secciones y filtros ----
    var nav = el("div", { class: "com-nav", role: "tablist" });
    var filtros = el("div", { class: "com-filtros" });
    var cuerpo = el("div", { class: "com-cuerpo" });
    var buscar = el("input", { type: "search", class: "com-buscar", placeholder: "Buscar…", spellcheck: "false", "aria-label": tr("Buscar…") });
    ["keydown", "keyup", "keypress"].forEach(function (t) { buscar.addEventListener(t, function (e) { if (e.key !== "Escape") e.stopPropagation(); }); });
    buscar.addEventListener("input", function () { busca = buscar.value.trim().toLowerCase(); pintarCuerpo(); });
    var ir = function (s, opciones) {
      seccion = s; anotar("rite-comunidad-seccion", s);
      if (opciones) { if (opciones.edicion !== undefined) edicion = opciones.edicion; if (opciones.cat !== undefined) cat = opciones.cat; }
      pintar();
      pan.scrollTop = 0;
    };
    var coincide = function (textos) { return !busca || textos.join(" ").toLowerCase().indexOf(busca) >= 0; };
    var textosDe = function (it) { return it ? [it.nombre, it.nombreEn, it.descripcion, it.descripcionEn, it.autor] : []; };
    var ordenar = function (lista, nombre, descargas) {
      return lista.sort(function (a, b) {
        return orden === "az" ? nombre(a).localeCompare(nombre(b)) : (descargas(b) - descargas(a)) || nombre(a).localeCompare(nombre(b));
      });
    };
    var cuantosPuestos = function () {
      var inst = instalados(), n = A.premium.length;
      Object.keys(inst).forEach(function (id) { var f = famDe[id]; if (!f || !premPuesta(f)) n++; });
      return n;
    };

    function pintarNav() {
      nav.textContent = "";
      var nNuevas = nuevas();
      SECCIONES.forEach(function (s) {
        var n = s[0] === "script" ? familias.length : s[0] === "instalado" ? cuantosPuestos() : s[0] === "inicio" ? -1 : items.filter(function (i) { return i.tipo === s[0]; }).length;
        // Un tipo sin nada todavía no se enseña (pero lo instalado sí sale en Instalado).
        if (cargado && n === 0 && s[0] !== "instalado") { if (seccion === s[0]) seccion = "inicio"; return; }
        var b = el("button", { class: "com-sec" + (seccion === s[0] ? " on" : ""), role: "tab", "aria-selected": String(seccion === s[0]), onclick: function () { ir(s[0]); } },
          [el("span", { text: s[1] })]);
        if (s[0] === "instalado" && nNuevas) { var nu = el("i", { class: "nuevo", title: tr(nNuevas === 1 ? "{n} actualización en Comunidad" : "{n} actualizaciones en Comunidad", { n: nNuevas }) }); nu.textContent = "↑" + nNuevas; b.appendChild(nu); }
        else if (n > 0) b.appendChild(el("i", { text: String(n) }));
        nav.appendChild(b);
      });
    }
    function pintarFiltros() {
      filtros.textContent = "";
      filtros.hidden = seccion === "inicio";
      if (seccion === "inicio") return;
      if (seccion !== "instalado") filtros.appendChild(buscar);
      if (seccion === "script") {
        var cats = el("div", { class: "com-cats" });
        [["", "Todas"]].concat(CATEGORIAS).forEach(function (c) {
          cats.appendChild(el("button", { class: "com-cat" + (cat === c[0] ? " on" : ""), text: c[1], style: "--c:" + (COLOR_CAT[c[0]] || "#c9cdd4"), "aria-pressed": String(cat === c[0]),
            onclick: function () { cat = c[0]; pintarFiltros(); pintarCuerpo(); } }));
        });
        var seg = el("div", { class: "com-seg" });
        [["", "Todas", ""], ["gratis", "Gratis", "verde"], ["premium", "Premium", "oro"]].forEach(function (e) {
          seg.appendChild(el("button", { class: e[2] + (edicion === e[0] ? " on" : ""), text: e[1], "aria-pressed": String(edicion === e[0]),
            onclick: function () { edicion = e[0]; pintarFiltros(); pintarCuerpo(); } }));
        });
        filtros.append(cats, seg);
      }
      var der = el("span", { class: "com-der" });
      if (seccion !== "instalado") {
        var sel = el("select", { class: "com-orden", "aria-label": tr("Ordenar") });
        [["populares", "Más instalados"], ["az", "A–Z"]].forEach(function (o) { sel.appendChild(el("option", { value: o[0], text: o[1] })); });
        sel.value = orden;
        sel.addEventListener("change", function () { orden = sel.value; pintarCuerpo(); });
        der.appendChild(sel);
      }
      var modos = el("span", { class: "com-modos" });
      [["rejilla", "Cuadrícula", ICONO_REJILLA], ["lista", "Lista", ICONO_LISTA]].forEach(function (m) {
        var b = el("button", { class: "com-modo" + (modo === m[0] ? " on" : ""), title: m[1], "aria-label": tr(m[1]) });
        b.innerHTML = m[2];
        b.addEventListener("click", function () { modo = m[0]; anotar("rite-comunidad-vista", m[0]); pintarFiltros(); pintarCuerpo(); });
        modos.appendChild(b);
      });
      der.appendChild(modos);
      filtros.appendChild(der);
    }
    var rejilla = function (nodos) { return el("div", { class: "com-rejilla" + (modo === "lista" ? " lista" : "") }, nodos); };
    var vacio = function (texto, accion, fn) {
      return el("div", { class: "com-vacio" }, [el("p", { text: texto }), accion ? boton(tr(accion), "borde", fn) : null]);
    };

    function portada(inst, puestas) {
      var prem = familias.filter(function (f) { return f.premium; }).sort(function (a, b) { return b.descargas - a.descargas; });
      var grat = familias.filter(function (f) { return f.gratis; }).sort(function (a, b) { return b.gratis.descargas - a.gratis.descargas; });
      var fotos = el("div", { class: "com-hero-fotos", "aria-hidden": "true" });
      prem.filter(function (f) { return f.premium.preview; }).slice(0, 3).forEach(function (f) { fotos.appendChild(el("img", { src: RITE + fotoDe(f.premium), alt: "" })); });
      var estadoLic = el("p", { class: "com-hero-lic" });
      if (R.ext || R.light) estadoLic.hidden = true;
      else if (esPremiumDePaga()) estadoLic.textContent = tr("Tu licencia Premium está activa: {n}.", { n: String(LIC.licencia.nombre || "") });
      else if (LIC.licencia) estadoLic.textContent = tr("Ya tienes la licencia gratis de RITE en esta PC.");
      var acc = el("div", { class: "com-hero-acc" }, [boton(tr("Ver los Premium"), "oro grande", function () { ir("script", { edicion: "premium", cat: "" }); })]);
      if (!esPremiumDePaga() && !R.light) acc.appendChild(boton(tr("Ya tengo licencia"), "borde grande", irALicencia));
      var hero = el("section", { class: "com-hero" }, [
        el("div", { class: "com-hero-txt" }, [
          el("h3", { text: R.ext || R.light ? "Premium está en RITE Rust" : "Juega Kirka con todo desbloqueado" }),
          R.light ? el("p", { text: "En RITE Light tienes gratis toda la Comunidad. Los scripts Premium de RITE, con todas sus opciones, están por ahora en RITE Rust." }) : R.ext ? el("p", { text: "En el navegador tienes gratis la Comunidad y Arma Sets. Los scripts Premium de RITE, con todas sus opciones, están en RITE Rust para Windows." }) : el("p", { text: "Los scripts Premium de RITE traen todas las opciones: más estilos, colores por equipo, historial y lo nuevo primero. Tus ajustes de la versión gratis se quedan." }),
          acc, estadoLic,
        ]),
        fotos,
      ]);
      var bloque = function (titulo, sub, nodos, verMas) {
        if (!nodos.length) return null;
        var cab = el("div", { class: "com-bloque-cab" }, [el("h3", { text: titulo }), sub ? el("small", { text: sub }) : null]);
        if (verMas) cab.appendChild(el("button", { class: "com-vermas", text: "Ver todos", onclick: verMas }));
        return el("section", { class: "com-bloque" }, [cab, el("div", { class: "com-carril" }, nodos)]);
      };
      var copiar = function (tipo, texto) { return boton(tr(texto), "borde", function () { compartir(tipo); }); };
      var donar = el("div", { class: "com-panel donar" }, [
        el("h3", { text: "Apoya a RITE" }),
        el("p", { text: "RITE lo hace un equipo chico. Con tu apoyo salen más scripts, mapas y torneos, y te llevas la insignia oficial de donante." }),
        DONAR ? boton(tr("Donar"), "rosa", function () { send({ t: "abrir", url: DONAR }); }) : boton(tr("Muy pronto"), "rosa"),
      ]);
      var subir = el("div", { class: "com-panel" }, [
        el("h3", { text: "Comparte lo tuyo" }),
        el("p", { text: "Copia el código, pégalo en rite.lat/comunidad con una imagen y lo revisamos antes de que salga para todos. CSS y userscripts se suben directo allá." }),
        el("div", { class: "com-botones", style: "padding:0" }, [copiar("mira", "Copiar mi mira"), copiar("skybox", "Copiar mi skybox"), copiar("ajustes", "Copiar mis ajustes"),
          boton(tr("Subir en rite.lat"), "claro", function () { send({ t: "abrir", url: RITE + "/comunidad" }); })]),
        copiado,
      ]);
      return [hero,
        bloque("Scripts Premium", "Todas las opciones, con licencia RITE", prem.slice(0, 10).map(function (f) { return tarjetaFam(f, inst, puestas); }), function () { ir("script", { edicion: "premium", cat: "" }); }),
        bloque("Gratis para empezar", "", grat.slice(0, 10).map(function (f) { return tarjetaFam(f, inst, puestas); }), function () { ir("script", { edicion: "gratis", cat: "" }); }),
        bloque("Skyboxes", "", items.filter(function (i) { return i.tipo === "skybox"; }).slice(0, 10).map(function (i) { return tarjetaItem(i, inst, puestas); }), function () { ir("skybox"); }),
        bloque("Hitmarkers e íconos de kill", "Un clic y se ponen en Mira", items.filter(function (i) { return esHK(i.tipo); }).slice(0, 10).map(function (i) { return tarjetaItem(i, inst, puestas); }), function () { ir("kill"); }),
        el("div", { class: "com-dos" }, [donar, subir]),
      ];
    }

    function pintarCuerpo() {
      limpiarHK();
      cuerpo.textContent = "";
      cuerpo.append(aviso, estado);
      var inst = instalados(), puestas = clavesPuestas();
      // Lo instalado que ya no está en rite.lat (lo bajaron) se puede quitar igual.
      var fuera = cargado ? Object.keys(inst).filter(function (id) { return !items.some(function (i) { return i.id === id; }); }).map(function (id) {
        return { id: id, tipo: inst[id].tipo, nombre: inst[id].nombre, nombreEn: inst[id].nombreEn || "", autor: "", descargas: -1, version: inst[id].version, fuera: true };
      }) : [];
      if (!cargado && seccion !== "instalado") return;
      var nodos = [];
      if (seccion === "inicio") { cuerpo.append.apply(cuerpo, portada(inst, puestas).filter(Boolean)); return; }
      if (seccion === "script") {
        var fams = familias.filter(function (f) {
          return (!cat || f.cat === cat) && (!edicion || (edicion === "premium" ? f.premium : f.gratis)) && coincide(textosDe(f.gratis).concat(textosDe(f.premium)));
        });
        ordenar(fams, famNombre, function (f) { return f.descargas; }).forEach(function (f) { nodos.push(tarjetaFam(f, inst, puestas)); });
        cuerpo.appendChild(nodos.length ? rejilla(nodos) : vacio("No hay scripts con esos filtros.", "Quitar filtros", function () { cat = ""; edicion = ""; busca = ""; buscar.value = ""; pintarFiltros(); pintarCuerpo(); }));
        return;
      }
      if (seccion === "instalado") {
        var ch = choquesPuestos(puestas);
        if (ch.length) {
          var caja = el("div", { class: "com-choques" }, [el("b", { text: "Esto choca entre sí" })]);
          ch.forEach(function (c) {
            var p = el("p"); p.textContent = tr("«{a}» y «{b}»: {p}", { a: c.a, b: c.b, p: c.por });
            caja.appendChild(el("div", { class: "fila-choque" }, [p, boton(tr("Quitar «{b}»", { b: c.quitarNombre }), "borde", function () { quitarClave(c.quitar); pintar(); })]));
          });
          cuerpo.appendChild(caja);
        }
        familias.forEach(function (f) { if (premPuesta(f) || gratPuesta(f, inst)) nodos.push(tarjetaFam(f, inst, puestas)); });
        items.forEach(function (i) { if (i.tipo !== "script" && inst[i.id]) nodos.push(tarjetaItem(i, inst, puestas)); });
        fuera.forEach(function (i) { nodos.push(tarjetaItem(i, inst, puestas)); });
        cuerpo.appendChild(nodos.length ? rejilla(nodos) : vacio("Todavía no instalas nada de Comunidad.", "Ver la portada", function () { ir("inicio"); }));
        return;
      }
      var lista = items.filter(function (i) { return i.tipo === seccion && coincide(textosDe(i)); });
      ordenar(lista, nombreDe, function (i) { return i.descargas; }).forEach(function (i) { nodos.push(tarjetaItem(i, inst, puestas)); });
      cuerpo.appendChild(nodos.length ? rejilla(nodos) : vacio("No hay nada con esa búsqueda.", "", null));
    }
    function pintar() { pintarNav(); pintarFiltros(); pintarCuerpo(); }

    // Lo que ya tenías instalado antes de que rite.lat contara por PC se cuenta una vez
    // (rite.lat ignora una PC repetida; aquí solo se evita volver a preguntar).
    function contarLoQueYaTienes() {
      var hechos = {};
      try { hechos = JSON.parse(localStorage.getItem("rite-com-contados") || "{}") || {}; } catch (e) {}
      var inst = instalados(), ids = Object.keys(inst);
      items.forEach(function (it) { if (it.premium && A.premium.indexOf(it.premium) >= 0) ids.push(it.id); });
      ids.forEach(function (id) {
        if (hechos[id] || !items.some(function (it) { return it.id === id; })) return;
        hechos[id] = 1;
        fetch(RITE + "/api/comunidad/item/" + id + "?instalar=1&pc=" + PC).catch(function () {});
      });
      try { localStorage.setItem("rite-com-contados", JSON.stringify(hechos)); } catch (e) {}
    }
    var cargar = function () {
      if (cargando) return;
      cargando = true;
      estado.textContent = cargado ? "" : tr("Cargando…");
      // Hitmarkers e íconos de kill van en su propia lista (los RITE Rust de antes no los conocen).
      var hk = fetch(RITE + "/api/comunidad/hitkill").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
        return (Array.isArray(d.items) ? d.items : []).filter(function (i) { return esHK(i.tipo) && URL_HK.test(String(i.url || "")); }).map(function (i) {
          i.preview = "/api/comunidad/preview/" + i.id + "?v=" + i.version;
          return i;
        });
      }).catch(function () { return []; });
      var firmas = typeof ctx.firmas === "function" ? Promise.resolve().then(ctx.firmas).catch(function () { return null; }) : Promise.resolve(null);
      fetch(RITE + "/api/comunidad/lista?cliente=" + CLIENTE).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
        return hk.then(function (extra) { d.items = (Array.isArray(d.items) ? d.items : []).concat(extra); return firmas; }).then(function (f) {
          FIRMAS = f && typeof f === "object" ? f : {};
          return d;
        });
      }).then(function (d) {
        items = Array.isArray(d.items) ? d.items : [];
        // Lo que no funciona en este cliente (lo marca el staff en rite.lat) no sale.
        items = items.filter(function (it) { return !Array.isArray(it.necesita) || !it.necesita.length || it.necesita.indexOf(CLIENTE) >= 0; });
        if (R.light) items = items.filter(function (it) { return !esHK(it.tipo); });
        if (R.ext) items = items.filter(function (it) { return !/auto[\s_-]*(misi|quest)/i.test([it.id, it.premium, it.nombre, it.nombreEn].join(" ")); });
        armar();
        contarLoQueYaTienes();
        cargado = true; estado.textContent = "";
        pintar();
        if (alHaberNuevas) alHaberNuevas(nuevas());
      }).catch(function () {
        estado.textContent = tr("No se pudo abrir la Comunidad. Revisa tu conexión.");
        pintar();
      }).then(function () { cargando = false; });
    };

    var copiado = el("span", { class: "nota com-copiado" });
    var compartir = function (tipo) {
      var codigo = exportar(tipo);
      if (!codigo) { copiado.textContent = tr("No encontré ajustes de Kirka para copiar."); return; }
      var listo = function () { copiado.textContent = tr("Código copiado. Pégalo en rite.lat/comunidad."); };
      var fallo = function () { copiado.textContent = tr("No se pudo copiar."); };
      try { navigator.clipboard.writeText(codigo).then(listo, fallo); } catch (e) { fallo(); }
    };
    var pan = el("div", { class: "pan com" }, [el("div", { class: "com-top" }, [nav, filtros]), cuerpo, dlg]);
    pintar();
    return { pan: pan, cargar: cargar, cerrarDialogo: cerrarDlg };
  }

  // Inglés de los textos de Comunidad (el español es la llave). El menú de cada
  // cliente los junta con los suyos.
  var EN = {
    // La extensión y RITE Light (solo gratis por ahora).
    "Premium está en RITE Rust": "Premium is in RITE Rust", "«{n}» es de RITE Rust": "«{n}» is from RITE Rust", "Conocer RITE Rust": "Meet RITE Rust",
    "Los scripts Premium están en RITE Rust para Windows. En el navegador puedes usar su versión gratis.": "Premium scripts are in RITE Rust for Windows. In the browser you can use their free version.",
    "En el navegador tienes gratis la Comunidad y Arma Sets. Los scripts Premium de RITE, con todas sus opciones, están en RITE Rust para Windows.": "In the browser you get the Community and Weapon Sets for free. RITE's Premium scripts, with all their options, are in RITE Rust for Windows.",
    "Por ahora los scripts Premium están en RITE Rust. En RITE Light puedes usar su versión gratis.": "For now, Premium scripts are in RITE Rust. In RITE Light you can use their free version.",
    "En RITE Light tienes gratis toda la Comunidad. Los scripts Premium de RITE, con todas sus opciones, están por ahora en RITE Rust.": "In RITE Light the whole Community is free. RITE's Premium scripts, with all their options, are in RITE Rust for now.",
    "Mira": "Crosshair", "Ajustes": "Kirka settings",
    "Subido por {s} · Aprobado por {a}": "Uploaded by {s} · Approved by {a}",
    "Reinicia el cliente para que tus cambios surtan efecto.": "Restart the client for your changes to take effect.",
    "Reinicia el cliente para que «{n}» surta efecto.": "Restart the client for “{n}” to take effect.", "Reiniciar cliente": "Restart client",
    "Recarga Kirka para que «{n}» surta efecto.": "Reload Kirka for “{n}” to take effect.",
    "Paquete: también instala «{n}»": "Bundle: also installs “{n}”", " Te saca de la partida.": " It takes you out of the match.",
    "Recargar": "Reload", "«{n}» ya se aplicó.": "“{n}” is already applied.",
    "No se pudo instalar «{n}». Intenta otra vez.": "Couldn't install “{n}”. Try again.", "Instalando…": "Installing…",
    "No se pudo bajar «{n}». Revisa tu conexión.": "Couldn't download “{n}”. Check your connection.", "Actualizar": "Update",
    "✓ Instalado": "✓ Installed", "Quitar": "Remove", "Instalar": "Install", "de {a}": "by {a}", "{n} instalación": "{n} install",
    "{n} instalaciones": "{n} installs", "Ya no está en rite.lat": "No longer on rite.lat", "Cargando…": "Loading…",
    "No se pudo abrir la Comunidad. Revisa tu conexión.": "Couldn't open Community. Check your connection.",
    "No encontré ajustes de Kirka para copiar.": "No Kirka settings found to copy.",
    "Código copiado. Pégalo en rite.lat/comunidad.": "Code copied. Paste it at rite.lat/comunidad.", "No se pudo copiar.": "Couldn't copy.",
    "Copiar mi mira": "Copy my crosshair", "Copiar mi skybox": "Copy my skybox", "Copiar mis ajustes": "Copy my settings",
    "Subir en rite.lat": "Upload on rite.lat",
    "Copia el código, pégalo en rite.lat/comunidad con una imagen y lo revisamos antes de que salga para todos. CSS y userscripts se suben directo allá.":
      "Copy the code, paste it at rite.lat/comunidad with an image and we review it before it goes out to everyone. CSS and userscripts are uploaded right there.",
    "Hitmarkers": "Hitmarkers", "Íconos de kill": "Kill icons", "Kill": "Kill", "Hitmarkers e íconos de kill": "Hitmarkers & kill icons",
    "Un clic y se ponen en Mira": "One click and they go into Crosshair", "{n} actualización en Comunidad": "{n} update in Community",
    "Utilidad": "Utility", "Combate": "Combat", "Stream y cast": "Stream & cast", "Todas": "All", "Cuadrícula": "Grid", "Lista": "List",
    "{n} actualizaciones en Comunidad": "{n} updates in Community",
    "Hay versión nueva. Tus opciones se quedan.": "There's a new version. Your options are kept.", "Cerrar (Esc)": "Close (Esc)", "Inicio": "Home",
    "Premium": "Premium", "Esa licencia no existe. Revisa que la copiaste completa.": "That license doesn't exist. Check you copied all of it.",
    "Esa licencia fue revocada.": "That license was revoked.",
    "Esa licencia ya está activada en otra PC. Pide que la liberen.": "That license is already active on another PC. Ask for it to be released.",
    "Demasiados intentos. Espera unos minutos.": "Too many attempts. Wait a few minutes.",
    "No hay conexión con el servidor de licencias.": "Can't reach the license server.", "Inicio": "Home", "Scripts": "Scripts",
    "Miras": "Crosshairs", "Skyboxes": "Skyboxes", "Instalado": "Installed", "Script": "Script", "Mira de RITE Rust": "RITE Rust crosshair",
    "Buscar…": "Search…", "Ordenar": "Sort", "Más instalados": "Most installed", "A–Z": "A–Z", "Gratis": "Free", "Instalar gratis": "Install free",
    "Instalar Premium": "Install Premium", "Pasar a Premium": "Upgrade to Premium", "✓ Gratis": "✓ Free", "✓ Premium": "✓ Premium",
    "Incluida en tu Premium": "Included in your Premium", "Oficial RITE": "RITE official",
    "Los dos ponen un minimapa en modo espectador: RITE Cast ya trae el RITE Minimapa.": "Both draw a minimap in spectator mode: RITE Cast already includes RITE Minimap.",
    "Los dos ponen una brújula arriba al centro en RITE: Royale.": "Both put a compass at the top center in RITE: Royale.",
    "Los dos cambian lo mismo en el juego.": "Both change the same thing in the game.",
    "Con las dos prendidas vas a ver dos miras encima.": "With both on you'll see two crosshairs on top of each other.",
    "Los dos cambian cómo se ve Kirka. Si tocan lo mismo, gana el último que instalaste.": "Both change how Kirka looks. If they touch the same thing, the last one you installed wins.",
    "«{a}» choca con «{b}»": "“{a}” clashes with “{b}”", "Quitar «{b}» e instalar": "Remove “{b}” and install", "Instalar los dos": "Install both",
    "Cancelar": "Cancel", "Choca con «{b}»": "Clashes with “{b}”", "Choca con «{b}», que ya tienes": "Clashes with “{b}”, which you already have",
    "Pasar a {n} Premium": "Upgrade to {n} Premium",
    "Esto desinstalará «{n}» (la versión gratis). Tu configuración y tus datos se quedan guardados. ¿Deseas continuar?": "This will uninstall “{n}” (the free version). Your settings and data stay saved. Do you want to continue?",
    "Continuar": "Continue",
    "Se desinstaló la versión gratis. Tu configuración se quedó guardada.": "The free version was uninstalled. Your settings were kept.",
    "Conseguir Premium": "Get Premium", "Activar mi licencia": "Activate my license", "Cerrar": "Close", "{n} es Premium": "{n} is Premium",
    "Tu licencia no abre «{n}». Algunos scripts, como RITE Cast, piden una licencia especial.": "Your license doesn't unlock “{n}”. Some scripts, like RITE Cast, need a special license.",
    "Para usarlo necesitas una licencia RITE Premium. Si ya tienes una, actívala en Configuración.": "You need a RITE Premium license to use it. If you already have one, activate it in Settings.",
    "Tu licencia Premium está activa: {n}.": "Your Premium license is active: {n}.",
    "Ya tienes la licencia gratis de RITE en esta PC.": "You already have the free RITE license on this PC.",
    "Ver los Premium": "See Premium scripts", "Ya tengo licencia": "I have a license",
    "Juega Kirka con todo desbloqueado": "Play Kirka with everything unlocked",
    "Los scripts Premium de RITE traen todas las opciones: más estilos, colores por equipo, historial y lo nuevo primero. Tus ajustes de la versión gratis se quedan.":
      "RITE Premium scripts come with every option: more styles, team colors, history and new things first. Your free-version settings carry over.",
    "Ver todos": "See all", "Scripts Premium": "Premium scripts", "Todas las opciones, con licencia RITE": "Every option, with a RITE license",
    "Gratis para empezar": "Free to get started", "Apoya a RITE": "Support RITE",
    "RITE lo hace un equipo chico. Con tu apoyo salen más scripts, mapas y torneos, y te llevas la insignia oficial de donante.":
      "RITE is made by a small team. Your support means more scripts, maps and tournaments, and you get the official supporter badge.",
    "Donar": "Donate", "Muy pronto": "Coming soon", "Comparte lo tuyo": "Share yours",
    "No hay scripts con esos filtros.": "No scripts match those filters.", "Quitar filtros": "Clear filters",
    "Esto choca entre sí": "These clash with each other", "«{a}» y «{b}»: {p}": "“{a}” and “{b}”: {p}", "Quitar «{b}»": "Remove “{b}”",
    "Todavía no instalas nada de Comunidad.": "You haven't installed anything from Community yet.", "Ver la portada": "Go to Home",
    "No hay nada con esa búsqueda.": "Nothing matches that search.",
  };

  // CSS de la pestaña: cada cliente lo pone dentro de su propia ventana del menú.
  // p = { V: paleta del menú, AC, ACA, AC_CLARO, AC_GRAD: el acento del cliente }.
  function css(p) {
    var V = p.V, AC = p.AC, ACA = p.ACA, AC_CLARO = p.AC_CLARO, AC_GRAD = p.AC_GRAD;
    return (
      // Comunidad. Bronce = RITE Rust; oro = Premium; verde = gratis/instalado; un color por categoría.
      ".fondo{--bronce:" + AC + ";--oro:#f2c14e;--oro2:#ffdd85;--verde:#5be08a;--rojo:#ff6b5e;--rosa:#ff7aa8;--sup:#121318;--linea:" + V.linea + ";--tenue:" + V.tenue + ";--disp:Bahnschrift,'Segoe UI',system-ui,sans-serif}" +
          ".pan.com{padding:0;scrollbar-width:thin;scrollbar-color:" + V.borde + " transparent}" +
      ".com-top{position:sticky;top:0;z-index:3;background:" + V.fondo + ";padding:10px 20px 0;border-bottom:1px solid var(--linea)}" +
      ".com-nav{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none}" +
      "button.com-sec{all:unset;cursor:pointer;display:flex;align-items:center;gap:7px;padding:8px 12px 11px;margin-bottom:-1px;border-bottom:2px solid transparent;color:#9aa0a9;font:600 14px/1 var(--disp);white-space:nowrap}" +
      "button.com-sec:hover{color:#fff}button.com-sec.on{color:#fff;border-bottom-color:var(--bronce)}button.com-sec:focus-visible{outline:2px solid var(--oro2);outline-offset:-2px;border-radius:6px}" +
      "button.com-sec i{font-style:normal;font:600 11px/1 " + V.fuente + ";color:var(--tenue);background:#1d1f25;border-radius:9px;padding:3px 7px}button.com-sec i.nuevo{background:var(--bronce);color:#140c06}" +
      ".com-filtros{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 0 12px}.com-filtros[hidden]{display:none}" +
      "input.com-buscar{-webkit-appearance:none;appearance:none;flex:1 1 170px;min-width:140px;max-width:260px;box-sizing:border-box;height:30px;padding:0 10px 0 30px;border:1px solid var(--linea);border-radius:8px;color:#eee;font:13px " + V.fuente + ";" +
      "background:#15161a url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' fill='none' stroke='%238b9099' stroke-width='1.8'%3E%3Ccircle cx='6' cy='6' r='4.5'/%3E%3Cpath d='M9.5 9.5 13 13'/%3E%3C/svg%3E\") no-repeat 9px 50%}" +
      "input.com-buscar:focus{outline:none;border-color:#6b7079}input.com-buscar::placeholder{color:#6b7079}" +
      ".com-cats{display:flex;flex-wrap:wrap;gap:6px}" +
      "button.com-cat{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 11px;border:1px solid var(--linea);border-radius:999px;color:#b9bdc5;font-size:12px;font-weight:600}" +
      "button.com-cat:before{content:'';width:7px;height:7px;border-radius:50%;background:var(--c)}button.com-cat:hover{color:#fff;border-color:#3a3d46}" +
      "button.com-cat.on{color:#fff;border-color:var(--c);background:color-mix(in srgb,var(--c) 16%,transparent)}" +
      ".com-seg{display:inline-flex;border:1px solid var(--linea);border-radius:8px;overflow:hidden}" +
      ".com-seg button{all:unset;cursor:pointer;height:28px;line-height:28px;padding:0 11px;font-size:12px;font-weight:600;color:#9aa0a9}.com-seg button:hover{color:#fff}" +
      ".com-seg button.on{background:#23262d;color:#fff}.com-seg button.on.verde{background:rgba(91,224,138,.14);color:var(--verde)}.com-seg button.on.oro{background:rgba(242,193,78,.16);color:var(--oro2)}" +
      "select.com-orden{width:auto;height:30px;padding:0 8px}.com-der{display:flex;align-items:center;gap:8px;margin-left:auto}.com-modos{display:flex;gap:4px}" +
      "button.com-modo{all:unset;cursor:pointer;display:grid;place-items:center;width:28px;height:28px;border:1px solid var(--linea);border-radius:7px;color:" + V.tenue + "}button.com-modo:hover{color:#fff}button.com-modo.on{color:#fff;border-color:#4a4d55;background:#1d1f25}" +
      ".com-cuerpo{padding:16px 20px 22px}.com-estado:empty{display:none}.com-estado{margin:0 0 10px}" +
      ".com-aviso{box-sizing:border-box;margin-bottom:12px;padding:8px 10px;border:1px solid var(--bronce);border-radius:9px;background:rgba(" + ACA + ",.08)}.com-copiado{display:block;min-height:1em;margin-top:2px}" +
      // Tarjetas
      ".com-rejilla{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}" +
      ".com-tarjeta{position:relative;display:flex;flex-direction:column;min-width:0;background:var(--sup);border:1px solid var(--linea);border-radius:12px;overflow:hidden}" +
      ".com-tarjeta:hover{border-color:#3a3d46}.com-tarjeta.puesto{border-color:rgba(91,224,138,.45)}.com-tarjeta.es-premium.puesto{border-color:rgba(242,193,78,.55)}" +
      "button.com-vista{all:unset;cursor:pointer;position:relative;display:block;aspect-ratio:16/10;background:#16171c;overflow:hidden}" +
      ".com-vista:after{content:'';position:absolute;left:0;right:0;bottom:0;height:3px;background:var(--c)}" +
      ".com-vista img{width:100%;height:100%;object-fit:cover;object-position:50% 46%;display:block}.com-vista svg{width:100%;height:100%;display:block}" +
      ".com-vista.hk{background-color:#15131c;background-image:conic-gradient(rgba(255,255,255,.06) 25%,transparent 0 50%,rgba(255,255,255,.06) 0 75%,transparent 0);background-size:18px 18px}" +
      ".com-vista.hk img{object-fit:contain;padding:10%;box-sizing:border-box}.com-vista.hk.hitmarker img{padding:22%}" +
      ".com-vista .sky{position:absolute;inset:0;background-size:250% auto;background-position:29.2% 50%;background-repeat:no-repeat}" +
      "button.com-vista:focus-visible{outline:2px solid var(--oro2);outline-offset:-2px}" +
      ".com-genera{position:absolute;inset:0;display:grid;place-items:center;background:radial-gradient(110% 90% at 25% 15%,color-mix(in srgb,var(--c) 38%,transparent),transparent 62%),#14151a;font:700 38px/1 var(--disp);letter-spacing:.02em;color:color-mix(in srgb,var(--c) 65%,#fff)}" +
      ".com-sellos{position:absolute;top:8px;right:8px;display:flex;gap:5px}" +
      ".com-sello{padding:3px 8px;border-radius:6px;font-size:11px;font-weight:700;line-height:1.2;background:rgba(8,8,10,.82);color:#dfe2e7}" +
      ".com-sello.verde{color:var(--verde)}.com-sello.oro{background:linear-gradient(135deg,var(--oro2),var(--oro));color:#2a1d00}" +
      ".com-info{display:flex;flex-direction:column;gap:5px;padding:11px 12px 0;min-width:0}" +
      ".com-nombre{all:unset;cursor:pointer;font:600 16px/1.2 var(--disp);color:#f4f5f7;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}b.com-nombre{cursor:default}.com-nombre:hover{color:#fff}" +
      ".com-desc{color:#a3a8b1;font-size:12px;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:2.8em}.com-desc:empty{display:none}" +
      ".com-meta{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;color:var(--tenue);font-size:11px}" +
      ".com-meta .cat{display:inline-flex;align-items:center;gap:5px;color:var(--c);font-weight:600}.com-meta .cat:before{content:'';width:6px;height:6px;border-radius:50%;background:var(--c)}.com-meta .of{color:#e39a5f;font-weight:600}" +
      ".com-choca{font-size:11px;font-weight:600;color:#ffb3aa;cursor:help}" +
      ".com-firma{font-size:11px;color:var(--tenue)}" +
      ".com-paquete{font-size:11px;font-weight:600;color:var(--oro)}" +
      ".com-botones{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:11px 12px 12px;margin-top:auto}" +
      "button.com-b{all:unset;cursor:pointer;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 12px;border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap}" +
      "button.com-b.crece{flex:1}button.com-b.grande{height:36px;padding:0 18px;font-size:13px}button.com-b:disabled{opacity:.6;cursor:default}button.com-b:focus-visible{outline:2px solid var(--oro2);outline-offset:2px}" +
      "button.com-b.claro{background:#eceef2;color:#121318}button.com-b.claro:hover:not(:disabled){background:#fff}" +
      "button.com-b.oro{background:linear-gradient(135deg,var(--oro2),var(--oro) 55%,#dc9b2c);color:#2a1d00}button.com-b.oro:hover:not(:disabled){filter:brightness(1.08)}" +
      "button.com-b.borde{border:1px solid #33363f;color:#c9cdd4}button.com-b.borde:hover:not(:disabled){border-color:#4a4d55;color:#fff}" +
      "button.com-b.candado{border:1px solid rgba(242,193,78,.4);color:var(--oro2)}button.com-b.candado:hover{background:rgba(242,193,78,.1)}" +
      "button.com-b.rosa{background:var(--rosa);color:#2a0614}" +
      ".com-ok{font-size:12px;font-weight:700;color:var(--verde);margin-right:auto}.com-ok.oro{color:var(--oro2)}" +
      ".com-rejilla.lista{grid-template-columns:1fr;gap:8px}.com-rejilla.lista .com-tarjeta{flex-direction:row;align-items:center}" +
      ".com-rejilla.lista button.com-vista{flex:none;width:120px;margin:8px;border-radius:8px}.com-rejilla.lista .com-sellos{top:5px;right:5px}.com-rejilla.lista .com-sello{font-size:9px;padding:2px 5px}" +
      ".com-rejilla.lista .com-info{flex:1;padding:8px 4px}.com-rejilla.lista .com-desc{-webkit-line-clamp:1;min-height:0}.com-rejilla.lista .com-botones{margin:0;padding:8px 12px;flex-wrap:nowrap}" +
      ".com-vacio{padding:40px 0;text-align:center;color:var(--tenue)}.com-vacio p{margin:0 0 12px}" +
      // Portada
      ".com-hero{position:relative;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);min-height:250px;border-radius:16px;overflow:hidden;border:1px solid rgba(242,193,78,.28);" +
      "background:radial-gradient(80% 130% at 100% 0%,rgba(242,193,78,.24),transparent 58%),radial-gradient(70% 100% at 0% 100%,rgba(" + ACA + ",.22),transparent 62%),#111216}" +
      ".com-hero-txt{position:relative;z-index:1;display:flex;flex-direction:column;align-items:flex-start;gap:12px;padding:28px 30px}" +
      ".com-hero h3{margin:0;max-width:13ch;font:700 36px/1.02 'Bahnschrift SemiBold Condensed',var(--disp);font-stretch:condensed;letter-spacing:.005em;color:#fff}" +
      ".com-hero p{margin:0;max-width:44ch;color:#c6cad1;font-size:13px;line-height:1.55}.com-hero-acc{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}p.com-hero-lic{font-size:12px;color:var(--tenue)}p.com-hero-lic:empty{display:none}" +
      ".com-hero-fotos{position:relative;min-height:220px}" +
      ".com-hero-fotos img{position:absolute;height:74%;aspect-ratio:1;object-fit:cover;border-radius:14px;border:1px solid rgba(255,255,255,.1);box-shadow:0 22px 44px rgba(0,0,0,.6);animation:comAbanico .7s cubic-bezier(.2,.8,.2,1) both}" +
      ".com-hero-fotos img:nth-child(1){left:0;top:20%;--r:-9deg;transform:rotate(-9deg)}.com-hero-fotos img:nth-child(2){left:24%;top:8%;z-index:2;--r:2deg;transform:rotate(2deg);animation-delay:.08s}.com-hero-fotos img:nth-child(3){left:50%;top:24%;--r:10deg;transform:rotate(10deg);animation-delay:.16s}" +
      "@keyframes comAbanico{from{opacity:0;transform:translateY(18px) rotate(0)}to{opacity:1;transform:rotate(var(--r))}}" +
      "@media (prefers-reduced-motion:reduce){.com-hero-fotos img{animation:none}}" +
      ".com-bloque{margin-top:26px}.com-bloque-cab{display:flex;align-items:baseline;gap:12px;margin-bottom:10px}.com-bloque-cab h3,.com-panel h3{margin:0;font:600 18px/1.2 var(--disp);color:#f4f5f7}.com-bloque-cab small{color:var(--tenue);font-size:12px}" +
      "button.com-vermas{all:unset;cursor:pointer;margin-left:auto;color:#c9cdd4;font-size:12px;font-weight:600}button.com-vermas:hover{color:#fff;text-decoration:underline}" +
      ".com-carril{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(210px,calc((100% - 36px)/4));gap:12px;overflow-x:auto;padding-bottom:8px;scroll-snap-type:x mandatory;scrollbar-width:thin;scrollbar-color:" + V.borde + " transparent}.com-carril>*{scroll-snap-align:start}" +
      ".com-dos{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:26px}" +
      ".com-panel{display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:18px 20px;border-radius:14px;background:var(--sup);border:1px solid var(--linea)}.com-panel p{margin:0;color:#a3a8b1;font-size:12px;line-height:1.5}" +
      ".com-panel.donar{border-color:rgba(255,122,168,.32);background:radial-gradient(90% 120% at 100% 0%,rgba(255,122,168,.16),transparent 60%),var(--sup)}" +
      // Choques y ventanita
      ".com-choques{margin-bottom:14px;padding:12px 14px;border:1px solid rgba(255,107,94,.4);border-radius:10px;background:rgba(255,107,94,.07);color:#ffd0ca}.com-choques b{display:block;margin-bottom:6px;font:600 15px var(--disp);color:#fff}" +
      ".fila-choque{display:flex;align-items:center;gap:12px;padding:5px 0}.fila-choque p{flex:1;margin:0;font-size:12px;line-height:1.45}" +
      ".com-dlg{position:fixed;inset:0;z-index:6;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6)}.com-dlg[hidden]{display:none}" +
      ".com-dlg-caja{box-sizing:border-box;width:min(440px,92vw);max-height:88vh;overflow:auto;padding:20px 22px;background:#0f1013;border:1px solid #2c2e36;border-radius:14px;box-shadow:0 24px 70px rgba(0,0,0,.75)}" +
      ".com-dlg-caja.ancha{width:min(760px,94vw)}.com-dlg-tit{display:block;margin-bottom:8px;font:600 18px/1.25 var(--disp);color:#fff}" +
      ".com-dlg-caja>p{margin:0 0 18px;color:#b9bdc5;line-height:1.55}.com-dlg-bot{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}" +
      ".com-dlg-caja.ancha{position:relative;padding:22px}button.x.com-cerrar{position:absolute;top:12px;right:12px}" +
      ".com-ficha-cab{display:grid;grid-template-columns:220px minmax(0,1fr);gap:20px;align-items:start}" +
      ".com-ficha-img{position:relative;aspect-ratio:1;border-radius:12px;overflow:hidden;background:#16171c;box-shadow:0 0 0 1px var(--linea),0 3px 0 var(--c)}.com-ficha-img img{width:100%;height:100%;object-fit:cover;display:block}" +
      ".com-ficha-desc{margin:4px 0 0;color:#c6cad1;font-size:13px;line-height:1.55;max-width:52ch}" +
      ".com-ficha-cuerpo{display:flex;flex-direction:column;gap:8px;padding:6px 28px 0 0}.com-ficha-cuerpo h4{margin:0;font:700 28px/1.05 'Bahnschrift SemiBold Condensed',var(--disp);font-stretch:condensed;color:#fff}" +
      ".com-ed{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:18px}.com-ed.una{grid-template-columns:1fr}" +
      ".com-ed>div{display:flex;flex-direction:column;gap:8px;padding:14px;border:1px solid var(--linea);border-radius:12px}.com-ed>div>b{font:600 15px var(--disp)}.com-ed .grat>b{color:var(--verde)}.com-ed .prem>b{color:var(--oro2)}" +
      ".com-ed .prem{border-color:rgba(242,193,78,.42);background:linear-gradient(180deg,rgba(242,193,78,.07),transparent 70%)}.com-ed p{flex:1;margin:0;color:#b9bdc5;font-size:12px;line-height:1.55}.com-ed .com-botones{padding:4px 0 0}" +
      ""
    );
  }
  return {
    RITE: RITE, PC: PC, NOMBRES_PREMIUM: NOMBRES_PREMIUM, LLAVE_KIRKA: LLAVE_KIRKA,
    instalados: instalados, LIC: LIC, licGratis: licGratis, licAbiertos: licAbiertos,
    licCambio: licCambio, ERR_LIC: ERR_LIC, construir: construirComunidad,
    EN: EN, css: css,
  };
  };
})();
