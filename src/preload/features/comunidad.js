"use strict";

// RITE Light and RITE Client: the Comunidad of rite.lat. Its core (src/preload/comunidad/comunidad.js)
// is RITE Rust's own file, copied as is (npm run traer-comunidad); Light's
// side (src/preload/comunidad/light.js) runs in the page next to it and talks
// to the client through `window.riteComunidadLight`. The section in the menu
// is a <slot> where the page draws (`box`).
//
// @author FRANKZ

const fs = require("node:fs");
const path = require("node:path");
const i18n = require("../../main/i18n");

const DIR = path.join(__dirname, "../comunidad");

// Called while the preload runs (contextBridge only works then).
function setupComunidad({ contextBridge, ipcRenderer, webFrame, settings: initial, edition = "light" }) {
  let settings = initial;
  const box = document.createElement("div");
  box.id = "rite-comunidad";
  contextBridge.exposeInMainWorld(
    "riteComunidadLight",
    Object.freeze({
      ajustes: () => ({
        idioma: i18n.resolveLanguage(settings.language, navigator.language),
        edicion: edition,
        scripts: Array.isArray(settings.enabledScripts) ? [...settings.enabledScripts] : [],
      }),
      instalar: (id, pc) => ipcRenderer.invoke("comunidad:instalar", String(id), String(pc || "")),
      quitar: (id) => ipcRenderer.invoke("comunidad:quitar", String(id)),
      activar: (file, on) => ipcRenderer.invoke("comunidad:activar", String(file), Boolean(on)),
      abrir: (url) => ipcRenderer.invoke("comunidad:abrir", String(url)),
      reiniciar: () => ipcRenderer.invoke("app:restart"),
    })
  );
  try {
    const source = ["comunidad.js", "light.js"].map((name) => fs.readFileSync(path.join(DIR, name), "utf8")).join("\n;\n");
    webFrame.executeJavaScript(source).catch((error) => console.error("[RITE] Comunidad:", error));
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

module.exports = { setupComunidad };
