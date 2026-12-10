"use strict";

// Arranque de humo (ronda 5, problema #2 de la auditoría del 8-dic-2026).
// solo-es-archivo: su reporte solo lo lee quien publica (Frankz) en el RITE Panel; el jugador nunca lo ve.
//
// publicar.js abre el cliente recién compilado (el mismo exe minificado y
// firmado que va dentro del instalador) con RITE_HUMO=<archivo.json>. En ese
// modo el cliente:
//   - usa carpetas propias y vacías (ajustes y Documentos), sin tocar las del
//     jugador ni las de quien publica, y no busca actualizaciones;
//   - abre Kirka, espera a que cargue el menú de RITE, lo abre con su tecla y
//     anota si de verdad se abrió;
//   - junta los errores de la consola: los de RITE (preload, menú, scripts
//     propios, proceso principal) hacen fallar la prueba; los de la página de
//     Kirka (sus anuncios, su CDN) solo se anotan;
//   - escribe el resultado en ese archivo y se cierra (código 0 si pasó).
// Sin RITE_HUMO nada de esto existe: el cliente arranca como siempre.
//
// @author FRANKZ

const fs = require("node:fs");
const path = require("node:path");

const TIEMPO_MS = 120000; // todo el arranque, Kirka incluida
const MENU_MS = 15000; // de la tecla al menú abierto
const CALMA_MS = 4000; // con el menú abierto, por si algo truena después
const MAX_ERRORES = 40;

// RITE_HUMO=<ruta absoluta al .json del resultado>. Cualquier otra cosa = apagado.
function config(env = process.env) {
  const salida = typeof env.RITE_HUMO === "string" ? env.RITE_HUMO.trim() : "";
  if (!salida || !path.isAbsolute(salida) || !salida.toLowerCase().endsWith(".json")) return null;
  const tiempo = Number(env.RITE_HUMO_TIEMPO);
  return { salida, dir: salida.slice(0, -5) + "-datos", tiempoMs: tiempo >= 10000 && tiempo <= 600000 ? tiempo : TIEMPO_MS };
}

// ¿Un mensaje de error de la consola es de RITE? Los de Kirka vienen de su
// página (https://...); los de RITE, del preload (node:, electron/js2c, la ruta
// del app.asar) o del código que el cliente mete en la página (sin URL).
function esDeRite({ sourceId = "", message = "" } = {}) {
  if (/\[RITE\]/.test(String(message))) return true;
  return !/^https?:\/\//i.test(String(sourceId || ""));
}

// El nivel de un console-message: Electron 35+ manda un objeto con level
// "error"; antes mandaba (event, level 0-3, message, line, sourceId).
function leerConsola(args) {
  const [event, level, message, line, sourceId] = args;
  if (event && typeof event.level === "string") return { error: event.level === "error", message: String(event.message || ""), sourceId: String(event.sourceId || ""), line: Number(event.lineNumber) || 0 };
  return { error: level === 3, message: String(message || ""), sourceId: String(sourceId || ""), line: Number(line) || 0 };
}

// El veredicto, separado de Electron para poder probarlo.
function veredicto(estado) {
  const motivos = [];
  if (!estado.kirka) motivos.push("Kirka no terminó de cargar con el menú de RITE");
  else if (!estado.menu) motivos.push("El menú de RITE no se abrió con su tecla");
  if (estado.errores.length) motivos.push(`${estado.errores.length} error(es) de RITE en la consola`);
  if (estado.fallas.length) motivos.push(`${estado.fallas.length} falla(s) del cliente`);
  if (estado.tiempo) motivos.push("Se acabó el tiempo");
  return { ok: motivos.length === 0, motivos };
}

// Antes de pedir el candado de una sola instancia: carpetas propias, sin
// actualizaciones. Las carpetas se crean vacías en cada prueba.
function preparar(app, cfg) {
  fs.rmSync(cfg.dir, { recursive: true, force: true });
  const datos = path.join(cfg.dir, "ajustes");
  const documentos = path.join(cfg.dir, "documentos");
  fs.mkdirSync(datos, { recursive: true });
  fs.mkdirSync(documentos, { recursive: true });
  fs.writeFileSync(path.join(datos, "settings.json"), JSON.stringify({ autoUpdate: false }));
  app.setPath("userData", datos);
  app.setPath("documents", documentos);
}

const PAUSA = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Mira la ventana de Kirka hasta que el menú existe, lo abre y espera.
// `esJuego(url)`: true para kirka.io; `menuKey`: la tecla del menú (e.code).
function vigilar(app, cfg, { edicion, esJuego, menuKey, ahora = () => Date.now() }) {
  const estado = { version: app.getVersion(), edicion, empezo: new Date(ahora()).toISOString(), kirka: false, menu: false, tiempo: false, errores: [], kirka_errores: [], fallas: [] };
  let terminado = false;
  let probando = false;
  const anotar = (lista, cosa) => lista.length < MAX_ERRORES && lista.push(cosa);

  const terminar = () => {
    if (terminado) return;
    terminado = true;
    const { ok, motivos } = veredicto(estado);
    const salida = { ...estado, ok, motivos, termino: new Date(ahora()).toISOString() };
    try {
      fs.writeFileSync(cfg.salida, JSON.stringify(salida, null, 2));
    } catch (error) {
      console.error(`[RITE] humo: no pude escribir ${cfg.salida}: ${error.message}`);
    }
    console.log(`[RITE] humo: ${ok ? "pasó" : "no pasó"}; cerrando.`);
    app.exit(ok ? 0 : 1);
    // Por si algo detiene la salida (visto en Linux con xvfb): el proceso se cierra igual.
    setTimeout(() => process.exit(ok ? 0 : 1), 3000);
  };

  process.on("uncaughtException", (error) => anotar(estado.fallas, `proceso principal: ${error?.stack || error}`));
  process.on("unhandledRejection", (error) => anotar(estado.fallas, `promesa sin atrapar: ${error?.stack || error}`));
  setTimeout(() => {
    estado.tiempo = true;
    terminar();
  }, cfg.tiempoMs).unref?.();

  async function probarMenu(wc) {
    if (probando) return;
    probando = true;
    const js = (code) => wc.executeJavaScript(code, false);
    const fin = ahora() + cfg.tiempoMs;
    // El preload pone [data-rite-menu] cuando el menú ya existe.
    while (!terminado && ahora() < fin) {
      if (wc.isDestroyed()) return terminar();
      if (await js(`Boolean(document.querySelector("[data-rite-menu]"))`).catch(() => false)) break;
      await PAUSA(500);
    }
    if (terminado) return;
    estado.kirka = true;
    const tecla = JSON.stringify(String(menuKey() || "ShiftRight"));
    await js(`window.dispatchEvent(new KeyboardEvent("keydown", { code: ${tecla}, bubbles: true, cancelable: true }))`).catch(() => {});
    const hasta = ahora() + MENU_MS;
    while (!terminado && ahora() < hasta) {
      if (wc.isDestroyed()) return terminar();
      if ((await js(`document.querySelector("[data-rite-menu]")?.getAttribute("data-rite-menu") || ""`).catch(() => "")) === "abierto") {
        estado.menu = true;
        break;
      }
      await PAUSA(300);
    }
    await PAUSA(CALMA_MS);
    terminar();
  }

  app.on("web-contents-created", (_event, wc) => {
    wc.on("console-message", (...args) => {
      const m = leerConsola(args);
      if (!m.error) return;
      const linea = `${m.message} (${m.sourceId || "sin origen"}${m.line ? `:${m.line}` : ""})`.slice(0, 600);
      anotar(esDeRite(m) ? estado.errores : estado.kirka_errores, linea);
    });
    wc.on("preload-error", (_e, archivo, error) => anotar(estado.fallas, `preload ${path.basename(String(archivo))}: ${error?.stack || error}`));
    wc.on("render-process-gone", (_e, detalles) => anotar(estado.fallas, `la página se cayó: ${detalles?.reason || "?"}`));
    wc.on("did-fail-load", (_e, codigo, descripcion, url, principal) => {
      // -3 = navegación cancelada (Kirka redirige sola): no es falla.
      if (principal && codigo !== -3) anotar(estado.fallas, `no cargó ${url}: ${descripcion} (${codigo})`);
    });
    wc.on("did-finish-load", () => {
      if (esJuego(wc.getURL())) probarMenu(wc);
    });
  });
  return estado;
}

module.exports = { config, esDeRite, leerConsola, veredicto, preparar, vigilar };
