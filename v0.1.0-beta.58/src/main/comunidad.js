"use strict";

// RITE Light's side of the Comunidad of rite.lat (src/preload/comunidad/):
// the free userscripts are downloaded here and saved as
// "<name> [<id>].js" in the scripts folder, the same as RITE Rust does, so a
// player who moves between both clients sees the same files. Premium is not
// installed here (for now it lives in RITE Rust). Crosshairs, skyboxes, Kirka
// settings and CSS need nothing from this side: they live in Kirka's
// localStorage.
//
// @author FRANKZ

const fs = require("node:fs");
const path = require("node:path");

const RITE = "https://rite.lat";
const MAX_SIZE = 2 * 1024 * 1024;
// Links the Comunidad may open: rite.lat and Ko-fi (donations), nothing else.
const LINKS = /^https:\/\/(rite\.lat|ko-fi\.com)(\/[^\s]*)?$/;

const validId = (id) => typeof id === "string" && /^c[a-z0-9]{10}$/.test(id);
const validPc = (pc) => typeof pc === "string" && /^[a-f0-9]{32}$/.test(pc);
const suffix = (id) => `[${id}].js`;
const validLink = (url) => typeof url === "string" && url.length < 500 && LINKS.test(url);

// "<name> [<id>].js": letters and digits of any language, spaces, - and _,
// at most 40, like RITE Rust (src/main.rs, mod comunidad).
function fileName(name, id) {
  const clean = Array.from(String(name || ""))
    .filter((c) => /[\p{L}\p{N} _-]/u.test(c))
    .slice(0, 40)
    .join("")
    .trim();
  return clean ? `${clean} ${suffix(id)}` : suffix(id);
}

// What rite.lat answers for an item, if it's a free, approved userscript.
function scriptOf(item, id) {
  if (!item || item.tipo !== "script" || item.estado !== "aprobado" || item.id !== id) return null;
  if (typeof item.premium === "string" && item.premium) return null;
  const code = typeof item.contenido === "string" ? item.contenido : "";
  if (!code.trim() || Buffer.byteLength(code) > MAX_SIZE) return null;
  return { file: fileName(item.nombre, id), code };
}

// Deletes that userscript's file (only the ones the Comunidad saved).
function remove(dir, id) {
  if (!validId(id)) return [];
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const removed = [];
  for (const name of names.filter((n) => n.endsWith(suffix(id)))) {
    try {
      fs.rmSync(path.join(dir, name), { force: true });
      removed.push(name);
    } catch {}
  }
  return removed;
}

// Downloads and saves a free userscript. Returns the file's name, or null.
// `getText(url)` returns the body of a 200 answer, or null.
// `aprobados()` gives the signed list of approved scripts (src/main/comunidad-lista.js):
// only code whose sha256 is in it for that id is saved (ronda 5, #11). No list = nothing.
async function install(dir, id, pc, getText, aprobados = async () => null) {
  if (!validId(id)) return null;
  const url = `${RITE}/api/comunidad/item/${id}?instalar=1${validPc(pc) ? `&pc=${pc}` : ""}`;
  let item = null;
  try {
    item = JSON.parse((await getText(url)) || "null");
  } catch {
    return null;
  }
  const script = scriptOf(item, id);
  if (!script) return null;
  const lista = await aprobados().catch(() => null);
  if (!lista) {
    console.warn("[RITE] Comunidad: sin la lista firmada de scripts aprobados; no se instala nada.");
    return null;
  }
  if (!require("./comunidad-lista").aprobado(lista, id, script.code)) {
    console.warn(`[RITE] Comunidad: el script ${id} no está aprobado con ese código; no se instala.`);
    return null;
  }
  remove(dir, id);
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, script.file), script.code, "utf8");
  } catch {
    return null;
  }
  return script.file;
}

// Turns a script on or off in the settings, the way «Scripts y estilos» does.
// Installing one also turns userscripts on: that's what the player asked for.
function setEnabled(settings, file, on) {
  if (typeof file !== "string" || !file.endsWith(".js") || /[\\/]/.test(file)) return false;
  const list = (settings.get("enabledScripts") || []).filter((name) => name !== file);
  if (on) list.push(file);
  settings.set("enabledScripts", list);
  if (on && !settings.get("userscriptsEnabled")) settings.set("userscriptsEnabled", true);
  return true;
}

module.exports = { install, remove, setEnabled, fileName, scriptOf, validId, validLink, RITE };
