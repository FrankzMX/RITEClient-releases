"use strict";

// Registro de fallas en la página (D51, ronda 7C): el aviso de la primera vez, el build de Kirka
// para el registro y la caja «Enviar reporte» del menú → Cliente (RITE Client y RITE Light).
// Nada de esto corre solo: el aviso es una vez, el build se manda una vez al cargar y el reporte
// solo cuando el jugador pulsa el botón.
//
// @author FRANKZ

const { tr } = require("../../main/i18n");
const { buildDe } = require("../../main/kirka-nombres");

const AVISO = "RITE guarda un registro de fallas y lo manda a rite.lat, anónimo, al abrir la siguiente vez. Lo apagas en el menú → Cliente.";

// La primera vez que abre con el envío prendido: una línea, y no vuelve a salir.
function avisarFallas({ settings, api, toast }) {
  if (!settings.enviarFallas || settings.fallasAviso) return false;
  toast.show(AVISO);
  api.setSetting("fallasAviso", true);
  return true;
}

// Kirka (build b36bb0d4, 9-dic-2026): su código está en /assets/js/app.<build>.js.
function mandarKirka(ipcRenderer) {
  const build = buildDe(document.querySelector('script[src*="/app."]')?.src);
  if (build) ipcRenderer.send("fallas:kirka", build);
  return build;
}

// La caja del menú: nota opcional + «Enviar reporte». `h`: el armador del menú.
function cajaReporte({ h, api }) {
  const nota = h("textarea", { spellcheck: "false", maxlength: "1000", placeholder: "Qué pasó (opcional)" });
  const estado = h("span", { className: "hint" });
  const boton = h("button", { className: "btn" }, "Enviar reporte");
  boton.addEventListener("click", async () => {
    boton.disabled = true;
    estado.textContent = tr("Enviando…");
    let r = null;
    try {
      r = await api.sendReport(nota.value.trim());
    } catch {}
    boton.disabled = false;
    if (r?.ok) {
      nota.value = "";
      estado.textContent = tr("Enviado. Gracias: con esto RITE puede arreglarlo.");
    } else estado.textContent = tr("No se pudo enviar. Revisa tu conexión e inténtalo otra vez.");
  });
  return h(
    "div",
    {},
    h("div", { className: "row" }, h("label", {}, "Enviar reporte", h("span", { className: "hint" }, "Manda a RITE tu nota, las fallas guardadas, la versión, dónde estabas y el tipo de PC. Sin tu nombre ni tu cuenta.")), boton),
    nota,
    estado
  );
}

module.exports = { avisarFallas, mandarKirka, cajaReporte, AVISO };
