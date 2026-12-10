"use strict";

// Fase de la página: menú, lobby o partida (ronda 7C, D51). Frankz, 9-dic-2026: «entrando a partida, lo
// que está afuera no debe afectar nada… lo del menú (los previews y todo) se queda en el menú, no debe
// consumir nada».
// Sin reloj: Kirka cambia de ruta con history.pushState / replaceState (su router) y popstate. Eso pasa
// en el mundo de la página, así que un pedacito ahí avisa con el evento «rite-ruta» en window (los
// eventos del DOM sí cruzan al mundo del preload, como «rite-fps»).
// Kirka (build b36bb0d4, 9-dic-2026): la partida vive en /games/<sala>; el lobby es «/»; lo demás
// (/inventory, /store, /hub/…, /profile/…) son menús.
// Cada parte que trabaja fuera de la partida se apunta con `al(fn)` y se apaga al entrar:
//   fase.al((enPartida) => …)  (se llama al apuntarse y en cada entrada o salida de la partida)
//
// @author FRANKZ

const PAGE_SOURCE = `(function () {
  if (window.top !== window || window.__riteRuta) return;
  window.__riteRuta = true;
  var avisar = function () { try { window.dispatchEvent(new Event("rite-ruta")); } catch (e) {} };
  ["pushState", "replaceState"].forEach(function (n) {
    var orig = history[n];
    if (typeof orig !== "function") return;
    history[n] = function () { var r = orig.apply(this, arguments); avisar(); return r; };
  });
})();
//# sourceURL=rite-fase.js`;

function dondeDe(pathname) {
  const p = pathname || "/";
  return /^\/games\//.test(p) ? "partida" : p === "/" ? "lobby" : "menu";
}

// `webFrame`: para poner el pedacito en la página. `onDonde(donde)`: cada vez que cambia (registro de fallas).
function createFase({ webFrame, onDonde = () => {} } = {}) {
  const subs = [];
  let actual = null;
  const revisar = () => {
    const d = dondeDe(location.pathname);
    if (d === actual) return;
    const antes = actual;
    actual = d;
    try {
      onDonde(d);
    } catch {}
    if (antes === null || (antes === "partida") !== (d === "partida")) {
      for (const fn of subs) {
        try {
          fn(d === "partida");
        } catch (error) {
          console.error("[RITE] fase:", error);
        }
      }
    }
  };
  if (webFrame) webFrame.executeJavaScript(PAGE_SOURCE).catch(() => {});
  window.addEventListener("rite-ruta", revisar);
  window.addEventListener("popstate", revisar);
  revisar();
  return {
    enPartida: () => actual === "partida",
    donde: () => actual || dondeDe(location.pathname),
    al(fn) {
      subs.push(fn);
      try {
        fn(actual === "partida");
      } catch (error) {
        console.error("[RITE] fase:", error);
      }
    },
  };
}

module.exports = { createFase, dondeDe, PAGE_SOURCE };
