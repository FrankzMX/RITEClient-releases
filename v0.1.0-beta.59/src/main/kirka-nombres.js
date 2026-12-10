"use strict";

// Los nombres internos de Kirka para el lobby RITE (la tabla K de
// src/preload/features/lobby-page.js) como datos firmados: cuando Kirka saca un
// build nuevo y renombra su store, Frankz publica el paquete «kirka-nombres» en
// el servidor de licencias (gratis, para todos) y el cliente lo usa sin sacar
// versión. Formato del paquete (JSON, lo arma scripts/paquete-kirka-nombres.js):
//
//   { "build": "b36bb0d4", "fecha": "2026-12-09", "K": { ...todas las claves de K_CODIGO... } }
//
// La tabla del paquete se usa solo si (1) llegó firmada con la llave de RITE (eso
// lo comprueba licencia.js: con la firma mala, datos() da null), (2) es del build
// de Kirka que está cargado en la página y (3) trae todos los nombres, bien
// formados. Si falla cualquiera, la tabla del código, entera. Nunca algo a medias.
//
// @author FRANKZ

const { K_CODIGO, BUILD_CODIGO } = require("../preload/features/lobby-page");

const ID = "kirka-nombres";
const BUILD = /^[0-9a-f]{6,16}$/;
const NOMBRE = /^[A-Za-z_$][\w$]{0,63}$/;

// El build de Kirka sale del nombre de su app.js: /assets/js/app.<build>.js
// (formato visto en kirka.io el 9-dic-2026: <script type="module" src="/assets/js/app.b36bb0d4.js">).
function buildDe(url) {
  const m = /\/app\.([0-9a-fA-F]{6,16})\.js(?:[?#]|$)/.exec(String(url || ""));
  return m ? m[1].toLowerCase() : "";
}

const copia = (K) => JSON.parse(JSON.stringify(K));

// La tabla del paquete, solo si trae cada clave de la del código con la misma
// forma (texto o lista de textos) y nombres que parecen nombres. Las claves de
// más se ignoran (serían de un cliente más nuevo). Si no, null.
function tablaValida(K, codigo = K_CODIGO) {
  if (!K || typeof K !== "object" || Array.isArray(K)) return null;
  const limpia = {};
  for (const [clave, valor] of Object.entries(codigo)) {
    const v = K[clave];
    if (Array.isArray(valor)) {
      if (!Array.isArray(v) || !v.length || v.length > 20 || !v.every((x) => typeof x === "string" && NOMBRE.test(x))) return null;
      limpia[clave] = [...v];
    } else {
      if (typeof v !== "string" || !NOMBRE.test(v)) return null;
      limpia[clave] = v;
    }
  }
  return limpia;
}

// Qué tabla usar. `paquete` es lo que dio licencia.datos("kirka-nombres") (null si
// no hay, si la firma no cuadra o si no es compatible), `version` la del paquete y
// `build` el de Kirka cargado en la página ("" si no se supo).
function elegirTabla({ paquete, version = "", build = "", codigo = K_CODIGO, buildCodigo = BUILD_CODIGO }) {
  const base = { build, buildCodigo, version: "", paqueteBuild: "" };
  const delCodigo = (motivo) => ({ ...base, fuente: "codigo", motivo, K: copia(codigo) });
  if (!paquete || typeof paquete !== "object") return delCodigo("sin-paquete");
  const paqueteBuild = typeof paquete.build === "string" && BUILD.test(paquete.build) ? paquete.build : "";
  base.version = String(version || "");
  base.paqueteBuild = paqueteBuild;
  if (!paqueteBuild) return delCodigo("paquete-sin-build");
  if (!build) return delCodigo("build-desconocido");
  if (paqueteBuild !== build) return delCodigo("otro-build");
  const K = tablaValida(paquete.K, codigo);
  if (!K) return delCodigo("incompleto");
  return { ...base, fuente: "paquete", motivo: "", K };
}

// Una línea para el log del cliente: qué tabla se usó y por qué.
// solo-es: todo textoLog() va al log (lo lee Frankz), no a la pantalla.
function textoLog(r) {
  const cargado = r.build ? `Kirka cargó el build ${r.build}` : "no sé qué build cargó Kirka";
  if (r.fuente === "paquete") return `nombres de Kirka: paquete ${ID} v${r.version} para el build ${r.paqueteBuild} (${cargado}).`;
  const por = {
    "sin-paquete": `no hay paquete ${ID} válido (no publicado, no bajado, firma mala o cliente viejo para él)`,
    "paquete-sin-build": `el paquete ${ID} v${r.version} no dice de qué build es`,
    "build-desconocido": `hay paquete ${ID} v${r.version} (build ${r.paqueteBuild}), pero no sé qué build cargó Kirka`,
    "otro-build": `el paquete ${ID} v${r.version} es para el build ${r.paqueteBuild}`,
    incompleto: `al paquete ${ID} v${r.version} (build ${r.paqueteBuild}) le falta o trae mal algún nombre`,
  }[r.motivo] || r.motivo;
  const aviso = r.build && r.build !== r.buildCodigo ? ` OJO: la tabla del código es de otro build; si Kirka renombró algo, el lobby RITE no funcionará hasta publicar ${ID}.` : "";
  return `nombres de Kirka: tabla del código (build ${r.buildCodigo}); ${cargado}; ${por}.${aviso}`;
}

// Lo que pide la página: el paquete desde las licencias, la elección y la línea del log.
function tablaKirka({ licencia, build, log = (t) => console.log(`[RITE] ${t}`) }) {
  let paquete = null;
  let version = "";
  try {
    paquete = licencia?.datos?.(ID) ?? null;
    version = (paquete && licencia?.versionDe?.(ID)) || "";
  } catch {
    paquete = null;
  }
  const r = elegirTabla({ paquete, version, build: BUILD.test(String(build || "")) ? String(build) : "" });
  log(textoLog(r));
  return r;
}

module.exports = { ID, buildDe, tablaValida, elegirTabla, textoLog, tablaKirka };
