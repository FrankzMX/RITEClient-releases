"use strict";

// Registro de fallas (ronda 7): por qué se cayó o se cerró el cliente.
// solo-es-archivo: lo lee el staff de RITE en fallas.log cuando un jugador manda el archivo; el jugador nunca lo ve.
//
// Hasta ahora RITE Client y RITE Light no guardaban nada: si la página de Kirka o
// el proceso de la tarjeta de video se caían, el juego se recargaba (o se cerraba)
// y no quedaba rastro. Esto apunta en <userData>/fallas.log (%APPDATA%\RITE Client
// o %APPDATA%\RITE Light), igual que RITE Rust en %LOCALAPPDATA%\RITE Rust\fallas.log:
//   - una línea al abrir con la versión, la edición y los ajustes de rendimiento;
//   - la página que se cayó o se quedó sin memoria (render-process-gone);
//   - un proceso hijo caído: tarjeta de video, red, audio… (child-process-gone);
//   - la página que deja de responder y cuánto tardó en volver (unresponsive);
//   - si la vez anterior el cliente se cerró de golpe, sin cerrarse normal.
// Solo escucha eventos de Electron: nada por cuadro, sin timers. El archivo no pasa
// de TOPE bytes (se queda la mitad más nueva).
//
// Ronda 7C (D51, Frankz 9-dic-2026: «Necesito que si crashea o le pasa algo al cliente quede registro»):
//   - cada falla lleva versión, dónde estaba (menú, lobby o partida, de fase.js), build de Kirka,
//     funciones prendidas y la PC (CPU, hilos, GPU, RAM, sistema, Hz), sin nombre, cuenta ni rutas;
//   - queda en fallas-pendientes.json (máx. MAX_PENDIENTES) y se manda a rite.lat al abrir la
//     siguiente vez (antes de entrar a una partida) si «enviarFallas» está prendido, o con «Enviar reporte».
//   - `pc` = un id al azar de esta instalación (fallas-id, junto a los ajustes), creado una vez:
//     no sale de la licencia, de Windows ni del equipo, así que no dice de quién es el reporte.
//
// @author FRANKZ

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ARCHIVO = "fallas.log";
const MARCA = "sesion-abierta.json";
const TOPE = 256 * 1024;
const PENDIENTES = "fallas-pendientes.json";
const ID = "fallas-id";
const MAX_PENDIENTES = 20;
const URL_FALLAS = "https://riteweb.up.railway.app/api/client/fallas";
const DONDES = ["menu", "lobby", "partida"];

// Un id al azar por instalación, solo para el límite por PC de rite.lat. Se crea una vez.
function idInstalacion(dir) {
  const archivo = path.join(dir, ID);
  try {
    const t = fs.readFileSync(archivo, "utf8").trim().toLowerCase();
    if (/^[0-9a-f]{64}$/.test(t)) return t;
  } catch {}
  const id = crypto.randomBytes(32).toString("hex");
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(archivo, id);
  } catch {}
  return id;
}

// Quita la carpeta del usuario (Windows, macOS, Linux) y correos de un texto.
function sinUsuario(texto) {
  return String(texto ?? "")
    .replace(/([A-Za-z]:[\\/]+(?:Users|Usuarios|Documents and Settings)[\\/]+)[^\\/\n"'<>|:]+/gi, "$1…")
    .replace(/(\/(?:home|Users)\/)[^/\n"'<>|:]+/g, "$1…")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "…@…");
}

// Las funciones prendidas, en nombres cortos (los mismos que agrupa Admin → Fallas).
const PRENDIDAS = [
  ["fpsCounter", "contador"], ["perfStats", "bench"], ["clipsEnabled", "clips"], ["crosshairEnabled", "mira"],
  ["riteTheme", "tema"], ["texturePanel", "panel-texturas"], ["healthColors", "colores-vida"], ["matchStats", "stats"],
  ["swapperEnabled", "swapper"], ["userscriptsEnabled", "scripts"], ["userstylesEnabled", "estilos"], ["remoteModules", "modulos"],
  ["scrimsEnabled", "scrims"], ["riteBadges", "insignias"], ["tradeHelper", "trade"], ["tradeEar", "trade-oido"],
  ["discordRpc", "discord"], ["tournamentMode", "torneo"], ["performanceMode", "modo-rendimiento"], ["highPriority", "prioridad-alta"],
];
function funcionesDe(a = {}) {
  const f = PRENDIDAS.filter(([k]) => a[k] === true).map(([, n]) => n);
  if (typeof a.customCss === "string" && a.customCss.trim()) f.push("css");
  if (a.ritePack && a.ritePack !== "off") f.push("pack");
  if (a.blockTexture && a.blockTexture !== "kirka") f.push("textura-propia");
  for (const [k, n] of [["performanceProfile", "perfil"], ["angleBackend", "motor"], ["fpsLimit", "limite"], ["frameHook", "cuadros"]]) {
    if (/^[0-9A-Za-z._-]{1,20}$/.test(String(a[k] ?? ""))) f.push(`${n}-${a[k]}`);
  }
  return f;
}

// La PC en una línea: «i3-6100 · 4 hilos · HD 530 · 8 GB · win32 10.0.19045 · 60 Hz».
function pcTexto(e = {}) {
  return [e.cpu, e.hilos && `${e.hilos} hilos`, e.gpu, e.ramGb && `${e.ramGb} GB`, e.so, e.hz && `${e.hz} Hz`].filter(Boolean).join(" · ") || "?";
}

// CPU, hilos, GPU, RAM, sistema y Hz del monitor principal (perf-stats.hardwareInfo: sin nombres ni ids).
async function equipoDe(app, screen) {
  const hw = await require("./perf-stats").hardwareInfo(app);
  let hz = 0;
  try {
    hz = Math.round(screen.getPrimaryDisplay().displayFrequency) || 0;
  } catch {}
  return { cpu: sinUsuario(hw.cpu), hilos: hw.cores, gpu: sinUsuario(hw.gpu), ramGb: hw.ramGB, so: hw.os, hz };
}

function hora(fecha = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${fecha.getFullYear()}-${p(fecha.getMonth() + 1)}-${p(fecha.getDate())} ${p(fecha.getHours())}:${p(fecha.getMinutes())}:${p(fecha.getSeconds())}`;
}

// Qué ventana es, sin datos del jugador: solo el host y la primera parte de la ruta.
function donde(webContents) {
  try {
    const u = new URL(webContents.getURL());
    if (u.protocol === "file:") return path.basename(u.pathname) || "archivo local";
    const parte = u.pathname.split("/").filter(Boolean)[0];
    return u.host + (parte ? `/${parte}` : "");
  } catch {
    return "?";
  }
}

// `dir`: carpeta de datos del cliente. `ahora`: reloj (para las pruebas). `fetch`: el de Electron (net.fetch).
function crearRegistro({ dir, ahora = () => new Date(), fetch = globalThis.fetch }) {
  const archivo = path.join(dir, ARCHIVO);
  const marca = path.join(dir, MARCA);
  const pend = path.join(dir, PENDIENTES);
  const inicio = ahora();
  // Lo de esta sesión que va en cada línea y en cada envío.
  const ctx = { version: "?", cliente: "client", donde: "menu", kirka: "", funciones: [], equipo: {} };
  let abierta = false;

  const guardarMarca = () => {
    if (!abierta) return;
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(marca, JSON.stringify({ version: ctx.version, inicio: hora(inicio), donde: ctx.donde, kirka: ctx.kirka, funciones: ctx.funciones, equipo: ctx.equipo }));
    } catch {}
  };
  const leerPendientes = () => {
    try {
      const l = JSON.parse(fs.readFileSync(pend, "utf8"));
      return Array.isArray(l) ? l : [];
    } catch {
      return [];
    }
  };

  // Una falla: su línea con todo el contexto en fallas.log y su entrada para mandar a rite.lat.
  function anotarFalla(tipo, texto, c = ctx) {
    const detalle = sinUsuario(texto);
    const fun = c.funciones?.length ? c.funciones.join(" ") : "-";
    anotar(`v${c.version} ${tipo} (${c.donde} · Kirka ${c.kirka || "?"} · ${fun}) ${detalle} · PC: ${pcTexto(c.equipo)}`);
    try {
      const lista = leerPendientes();
      lista.push({ tipo, donde: c.donde, cuando: ahora().toISOString(), detalle, version: c.version, kirka: c.kirka, funciones: c.funciones, equipo: c.equipo });
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(pend, JSON.stringify(lista.slice(-MAX_PENDIENTES)));
    } catch {}
  }

  function anotar(texto) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      try {
        if (fs.statSync(archivo).size > TOPE) {
          const viejo = fs.readFileSync(archivo, "utf8");
          const resto = viejo.slice(viejo.length - TOPE / 2);
          fs.writeFileSync(archivo, resto.slice(resto.indexOf("\n") + 1));
        }
      } catch {}
      fs.appendFileSync(archivo, `${hora(ahora())} ${texto}\n`);
    } catch {}
  }

  const minutos = () => Math.round((ahora() - inicio) / 6000) / 10;

  const registro = {
    archivo,
    anotar,
    anotarFalla,
    // Al abrir: si quedó la marca de la vez anterior, esa vez no se cerró normal.
    abrir({ version, edicion, cliente, ajustes = {} }) {
      ctx.version = version;
      ctx.cliente = cliente || (/light/i.test(edicion || "") ? "light" : "client");
      ctx.funciones = funcionesDe(ajustes);
      try {
        const antes = JSON.parse(fs.readFileSync(marca, "utf8"));
        // Se apunta con lo que tenía esa vez (versión, dónde estaba, Kirka, funciones, PC).
        const c = {
          version: antes.version || "?",
          donde: DONDES.includes(antes.donde) ? antes.donde : "?",
          kirka: typeof antes.kirka === "string" ? antes.kirka : "",
          funciones: Array.isArray(antes.funciones) ? antes.funciones : [],
          equipo: antes.equipo && typeof antes.equipo === "object" ? antes.equipo : {},
        };
        anotarFalla("cierre", `la vez anterior (${c.version}, abrió ${antes.inicio || "?"}) se cerró de golpe: no llegó a cerrarse normal`, c);
      } catch {}
      anotar(
        `--- abrió ${edicion} ${version} · perfil ${ajustes.performanceProfile || "?"} · límite ${ajustes.fpsLimit ?? "?"} · cuadros ${ajustes.frameHook || "?"} · motor ${ajustes.angleBackend || "?"} · modo rendimiento ${ajustes.performanceMode ? "sí" : "no"}`
      );
      abierta = true;
      guardarMarca();
    },
    // Dónde está el jugador (fase.js), el build de Kirka y la PC. Solo se acepta lo conocido.
    contexto({ donde, kirka, equipo } = {}) {
      let cambio = false;
      if (DONDES.includes(donde) && donde !== ctx.donde) (ctx.donde = donde), (cambio = true);
      if (typeof kirka === "string" && /^[0-9A-Za-z._-]{1,40}$/.test(kirka) && kirka !== ctx.kirka) (ctx.kirka = kirka), (cambio = true);
      if (equipo && typeof equipo === "object") (ctx.equipo = equipo), (cambio = true);
      // Una escritura chiquita al cambiar de fase (no hay reloj): si se cierra de golpe, se sabe dónde estaba.
      if (cambio) guardarMarca();
    },
    // Manda lo pendiente a rite.lat (al abrir) o el reporte del jugador con su nota (botón del menú).
    // 200 o 400 (rite.lat no lo acepta) = se borra; sin red o 429/500 = se queda para la próxima.
    async mandar({ nota } = {}) {
      const lista = leerPendientes();
      const boton = typeof nota === "string";
      if (!lista.length && !boton) return { ok: true, n: 0 };
      const ultima = lista.at(-1);
      const cuerpo = {
        pc: idInstalacion(dir),
        origen: boton ? "boton" : "auto",
        cliente: ctx.cliente,
        version: ultima?.version && ultima.version !== "?" ? ultima.version : ctx.version,
        kirka: ultima?.kirka || ctx.kirka || undefined,
        funciones: ultima?.funciones?.length ? ultima.funciones : ctx.funciones,
        equipo: ultima?.equipo && Object.keys(ultima.equipo).length ? ultima.equipo : ctx.equipo,
        fallas: lista.map(({ tipo, donde: d, cuando, detalle }) => ({ tipo, donde: d, cuando, detalle })),
      };
      if (boton) {
        cuerpo.nota = sinUsuario(nota).slice(0, 1000);
        cuerpo.donde = ctx.donde;
      }
      try {
        const r = await fetch(URL_FALLAS, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
        if (r.status !== 200 && r.status !== 400) return { ok: false, estado: r.status };
        fs.rmSync(pend, { force: true });
        return { ok: true, n: lista.length };
      } catch {
        return { ok: false, estado: 0 };
      }
    },
    // Después de app.whenReady: la PC (async) y, si el jugador lo deja, lo pendiente de la vez anterior.
    // Va al abrir, antes de que el jugador llegue a una partida.
    async alAbrir({ app, screen, enviar }) {
      try {
        registro.contexto({ equipo: await equipoDe(app, screen) });
      } catch {}
      return enviar() ? registro.mandar() : { ok: true, n: 0 };
    },
    // Cierre normal (también antes de reiniciar o de cambiar a Light o Rust, que no pasan por will-quit).
    cerrarBien() {
      try {
        fs.rmSync(marca, { force: true });
      } catch {}
    },
    // `app`: el de Electron. Escucha las caídas de todas las ventanas y procesos.
    escuchar(app) {
      app.on("render-process-gone", (_event, webContents, detalles = {}) => {
        if (detalles.reason === "clean-exit") return;
        anotarFalla("pagina", `página caída (${donde(webContents)}): ${detalles.reason || "?"}, código ${detalles.exitCode ?? "?"} · a los ${minutos()} min`);
      });
      app.on("child-process-gone", (_event, detalles = {}) => {
        if (detalles.reason === "clean-exit") return;
        const que = detalles.type === "GPU" ? "tarjeta de video (GPU)" : `${detalles.type || "?"}${detalles.name ? ` ${detalles.name}` : ""}`;
        anotarFalla(detalles.type === "GPU" ? "gpu" : "navegador", `proceso caído: ${que}: ${detalles.reason || "?"}, código ${detalles.exitCode ?? "?"} · a los ${minutos()} min`);
      });
      app.on("web-contents-created", (_event, webContents) => {
        let desde = 0;
        webContents.on("unresponsive", () => {
          desde = Date.now();
          anotarFalla("sin-responder", `página sin responder (${donde(webContents)}) · a los ${minutos()} min`);
        });
        webContents.on("responsive", () => {
          if (!desde) return;
          anotar(`  volvió a responder tras ${Math.round((Date.now() - desde) / 100) / 10} s`);
          desde = 0;
        });
      });
      app.on("will-quit", () => registro.cerrarBien());
    },
  };
  return registro;
}

module.exports = { crearRegistro, hora, donde, idInstalacion, sinUsuario, funcionesDe, pcTexto, equipoDe, ARCHIVO, MARCA, TOPE, PENDIENTES, ID, MAX_PENDIENTES, URL_FALLAS };
