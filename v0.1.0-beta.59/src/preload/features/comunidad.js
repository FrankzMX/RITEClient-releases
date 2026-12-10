"use strict";

// RITE Light and RITE Client: the Comunidad of rite.lat. Its core (src/preload/comunidad/comunidad.js)
// is RITE Rust's own file, copied as is (npm run traer-comunidad); Light's
// side (src/preload/comunidad/light.js) runs next to it and talks to the
// client through `window.riteComunidadLight`. The section in the menu is a
// <slot> where it draws (`box`).
//
// Ronda 5 (#11 of the 8-dic-2026 audit): the Comunidad installs and turns on
// scripts only after a click of the player in RITE's menu, never from Kirka's page:
//   - the core and the bridge live in an isolated world of their own (MUNDO),
//     not in Kirka's: the page's scripts can't see `riteComunidadLight` nor
//     call it, and the panel is drawn in a closed shadow root;
//   - install, remove, turn on, restart and open a link only go through within
//     a few seconds of a real (isTrusted) click or key inside the Comunidad
//     box; a script installed by that click may then be turned on;
//   - the main process only saves code in the signed list (src/main/comunidad-lista.js).
//
// @author FRANKZ

const fs = require("node:fs");
const path = require("node:path");
const i18n = require("../../main/i18n");

const DIR = path.join(__dirname, "../comunidad");
// The isolated world of the Comunidad (not Electron's 999 nor Kirka's 0).
const MUNDO = 1010;
// How long after a click in the Comunidad its action may go through.
const GESTO_MS = 8000;

// The gate: the time of the last real click or key in the Comunidad, and the
// files that click installed (they may be turned on when the download ends).
function crearCompuerta({ ahora = () => Date.now(), ventanaMs = GESTO_MS } = {}) {
  let ultimo = -Infinity;
  const instalados = new Set();
  return {
    gesto: () => (ultimo = ahora()),
    vale: () => ahora() - ultimo <= ventanaMs,
    instalado: (file) => typeof file === "string" && file && instalados.add(file),
    puedeActivar(file, on) {
      if (this.vale()) return true;
      // Turning off is always fine; turning on, only what a click just installed.
      if (!on) return true;
      return instalados.delete(file);
    },
  };
}

// A real click or key (isTrusted) whose path goes through the Comunidad box.
function esGestoEn(event, box) {
  if (!event || event.isTrusted !== true || !box) return false;
  if (event.type === "keydown" && event.key !== "Enter" && event.key !== " ") return false;
  const ruta = typeof event.composedPath === "function" ? event.composedPath() : [];
  return ruta.includes(box);
}

// Called while the preload runs (contextBridge only works then).
function setupComunidad({ contextBridge, ipcRenderer, webFrame, settings: initial, edition = "light", fase = null }) {
  let settings = initial;
  const box = document.createElement("div");
  box.id = "rite-comunidad";
  const compuerta = crearCompuerta();
  // Listened to from this (the preload's) world: the page can't fake isTrusted.
  // Not in a match (D51): the menu isn't open there.
  const gesto = (e) => esGestoEn(e, box) && compuerta.gesto();
  const oir = (on) => {
    for (const tipo of ["pointerdown", "click", "keydown"]) (on ? document.addEventListener : document.removeEventListener).call(document, tipo, gesto, true);
  };
  if (fase) fase.al((p) => oir(!p));
  else oir(true);
  const sinClic = (que) => {
    console.warn(`[RITE] Comunidad: «${que}» sin un clic en el menú; no se hace.`);
    return Promise.resolve(null);
  };
  contextBridge.exposeInIsolatedWorld(
    MUNDO,
    "riteComunidadLight",
    Object.freeze({
      ajustes: () => ({
        idioma: i18n.resolveLanguage(settings.language, navigator.language),
        edicion: edition,
        scripts: Array.isArray(settings.enabledScripts) ? [...settings.enabledScripts] : [],
      }),
      instalar: (id, pc) => {
        if (!compuerta.vale()) return sinClic("instalar");
        return ipcRenderer.invoke("comunidad:instalar", String(id), String(pc || "")).then((file) => {
          compuerta.instalado(file);
          return file;
        });
      },
      quitar: (id) => (compuerta.vale() ? ipcRenderer.invoke("comunidad:quitar", String(id)) : sinClic("quitar")),
      activar: (file, on) => (compuerta.puedeActivar(String(file), Boolean(on)) ? ipcRenderer.invoke("comunidad:activar", String(file), Boolean(on)) : sinClic("activar")),
      abrir: (url) => (compuerta.vale() ? ipcRenderer.invoke("comunidad:abrir", String(url)) : sinClic("abrir")),
      reiniciar: () => (compuerta.vale() ? ipcRenderer.invoke("app:restart") : sinClic("reiniciar")),
      // Who uploaded and who approved each script, from rite.lat's signed list (read only).
      firmas: () => ipcRenderer.invoke("comunidad:firmas").then((f) => (f && typeof f === "object" ? f : {})),
    })
  );
  try {
    const source = ["comunidad.js", "light.js"].map((name) => fs.readFileSync(path.join(DIR, name), "utf8")).join("\n;\n");
    webFrame.executeJavaScriptInIsolatedWorld(MUNDO, [{ code: source }]).catch((error) => console.error("[RITE] Comunidad:", error));
  } catch (error) {
    console.error("[RITE] Comunidad:", error);
  }
  return {
    box,
    open: () => window.dispatchEvent(new Event("rite-comunidad")),
    update(next) {
      settings = next;
    },
  };
}

module.exports = { setupComunidad, crearCompuerta, esGestoEn, MUNDO };
