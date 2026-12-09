"use strict";

// La lista firmada de scripts aprobados de la Comunidad (ronda 5, problema #11
// de la auditoría del 8-dic-2026; cambio de Frankz del 9-dic).
//
// Un script de la Comunidad de rite.lat solo se instala si su código es, byte
// por byte, el que aprobó el staff de RITE. La aprobación no depende de la PC de
// Frankz: al aprobar, editar, quitar o rechazar un script, rite.lat firma la
// lista { id: { sha256, subio, aprobo, fecha } } con la LLAVE DE LA COMUNIDAD
// (la privada vive en RITE WEB, Railway: RITE_COMUNIDAD_LLAVE) y la sirve en
// /api/comunidad/aprobados como { lista: "<texto JSON>", firma: "<base64>" }.
//
// - Solo cuenta COMUNIDAD_PUBLIC_KEY (src/main/modules-key.js). Ni la llave de los
//   módulos (la del autor) ni la de datos de la ronda 4C abren esta lista, y la
//   de la Comunidad no abre módulos ni paquetes de datos (licencia.js no la conoce).
// - Se pide al momento de instalar (un clic del jugador). Sin conexión con
//   rite.lat no se instala nada nuevo; lo ya instalado sigue igual.
// - «Subido por X · Aprobado por Y» en la Comunidad sale de esta misma lista.
//
// @author FRANKZ

const crypto = require("node:crypto");

const ID = "comunidad-aprobados";
const URL_LISTA = "https://rite.lat/api/comunidad/aprobados";
const ID_SCRIPT = /^c[a-z0-9]{10}$/;
const SHA = /^[a-f0-9]{64}$/;
const MAX_SCRIPTS = 2000;
const MAX_TEXTO = 2 * 1024 * 1024;

const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");
const nombre = (v) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40) : "");

// El texto de la lista, ya revisado: Map(id → { sha256, subio, aprobo, fecha }) o null.
function leerLista(texto) {
  let data;
  try {
    data = JSON.parse(texto);
  } catch {
    return null;
  }
  if (!data || data.tipo !== ID || !data.scripts || typeof data.scripts !== "object") return null;
  const mapa = new Map();
  for (const [id, s] of Object.entries(data.scripts).slice(0, MAX_SCRIPTS)) {
    if (!ID_SCRIPT.test(id) || !s || typeof s !== "object" || typeof s.sha256 !== "string" || !SHA.test(s.sha256)) continue;
    mapa.set(id, { sha256: s.sha256, subio: nombre(s.subio), aprobo: nombre(s.aprobo), fecha: typeof s.fecha === "string" ? s.fecha.slice(0, 40) : "" });
  }
  return mapa;
}

// { lista, firma } de rite.lat → Map o null. La firma es sobre el texto exacto de `lista`.
function verificarLista(cuerpo, publicKey) {
  if (!publicKey || !cuerpo || typeof cuerpo.lista !== "string" || typeof cuerpo.firma !== "string") return null;
  if (cuerpo.lista.length > MAX_TEXTO) return null;
  try {
    const ok = crypto.verify(null, Buffer.from(cuerpo.lista, "utf8"), crypto.createPublicKey(publicKey), Buffer.from(cuerpo.firma, "base64"));
    return ok ? leerLista(cuerpo.lista) : null;
  } catch {
    return null;
  }
}

// Pide la lista a rite.lat y la revisa. Map o null.
async function bajarAprobados({ fetch, publicKey, url = URL_LISTA, timeoutMs = 8000 }) {
  if (!publicKey) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: "no-store", signal: controller.signal });
    if (!res.ok) return null;
    return verificarLista(JSON.parse(await res.text()), publicKey);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ¿Este código es el que se aprobó para ese id?
function aprobado(mapa, id, codigo) {
  const s = mapa && mapa.get(id);
  return Boolean(s && s.sha256 === sha256(Buffer.from(String(codigo), "utf8")));
}

// Para la Comunidad del menú: { id: { subio, aprobo } }.
function firmasDe(mapa) {
  const out = {};
  for (const [id, s] of mapa || []) if (s.subio && s.aprobo) out[id] = { subio: s.subio, aprobo: s.aprobo };
  return out;
}

module.exports = { ID, URL_LISTA, leerLista, verificarLista, bajarAprobados, aprobado, firmasDe, sha256 };
