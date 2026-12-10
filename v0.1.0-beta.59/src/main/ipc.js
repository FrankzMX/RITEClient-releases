"use strict";

const fs = require("node:fs");
const { ipcMain, shell, dialog, app, screen, nativeImage, BrowserWindow } = require("electron");
const { SalaRite, exportDe, juegoDe } = require("./sala-rite");
const { RESTART_REQUIRED } = require("./defaults");
const { isGameOrigin } = require("./navigation");
const { isHubPage } = require("./windows/hub");
const { isGame } = require("./hub");
const { listCustomizations, loadEnabled } = require("./userscripts");
const credits = require("./credits");
const i18n = require("./i18n");
const { listMaps, mapCode } = require("./maps");
const { saveBackup } = require("./editor-backups");
const { listTextures, textureDataUrl } = require("./textures");
const { listSwappers } = require("./swapper");
const { isRoomUrl, isLobbyUrl, isDiscordUrl } = require("./scrims");
const { effectiveSettings } = require("./perf-mode");
const { frameCap } = require("./performance");
const { SERVIDOR } = require("./licencia");
const perfStats = require("./perf-stats");
const { assessPc } = require("./pc-check");
const { tablaKirka } = require("./kirka-nombres");

// Only the top frame of the game window, while it shows a Kirka page, may talk
// to the main process.
function trusted(getWindow, event) {
  const win = getWindow();
  return (
    !!win &&
    event.sender === win.webContents &&
    event.senderFrame === win.webContents.mainFrame &&
    isGameOrigin(event.senderFrame.url)
  );
}

// The hub page (the client's own file) gets its own, smaller set of channels.
function trustedHub(getHub, event) {
  const win = getHub();
  return !!win && event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame && isHubPage(event.senderFrame.url);
}

function registerIpc({ getWindow, getHub = () => null, settings, paths, swapper, scrims, pack, restart, updates, badges, prices, ear, hub, licencia = null, startup = null, clipsViewer = null, swapperMaker = null, clips = null, light = false, importFull = null, openLight = null, openRust = null, fallas = null }) {
  const handle = (channel, fn) =>
    ipcMain.handle(channel, (event, ...args) => {
      if (!trusted(getWindow, event)) throw new Error("Untrusted sender");
      return fn(...args);
    });
  const handleHub = (channel, fn) =>
    ipcMain.handle(channel, (event, ...args) => {
      if (!trustedHub(getHub, event)) throw new Error("Untrusted sender");
      return fn(...args);
    });

  // Hub (src/hub): pick a game, remember the choice, open RITE's links.
  handleHub("hub:info", () => ({ version: app.getVersion(), settings: settings.getAll(), links: credits.community, update: updates.state, scrims: scrims.state }));
  handleHub("hub:play", (game) => {
    if (!isGame(game)) throw new Error("Juego inválido");
    return hub.play(game);
  });
  handleHub("hub:set", (key, value) => {
    // The hub only touches its own settings.
    if (!["startGame", "hubLayout", "hubFolded"].includes(key)) throw new Error("Ajuste inválido");
    return settings.set(key, value);
  });
  handleHub("hub:open-link", (url) => {
    const link = credits.links.find((item) => item.url === url);
    if (link) shell.openExternal(link.url);
    // «Comparar clientes» del consejo para PCs bajas.
    else if (url === "https://rite.lat/jugar") shell.openExternal(url);
  });
  handleHub("hub:update-install", () => updates.install());
  // «RITE Light» in the hub: the same program, light (src/main/edition.js).
  handleHub("hub:light", () => (openLight ? openLight() : false));
  // «RITE Rust» in the hub: the light Rust client, its own program (src/main/rust.js).
  handleHub("hub:rust", () => (openRust ? openRust() : false));

  // Kirka: "Volver al hub" in the client menu.
  handle("app:hub", () => hub.back("kirka"));

  handle("settings:get", () => settings.getAll());

  // Registro de fallas (src/main/fallas.js, D51): dónde está el jugador y el build de Kirka, y «Enviar reporte».
  ipcMain.on("fallas:donde", (event, donde) => trusted(getWindow, event) && fallas?.contexto({ donde }));
  ipcMain.on("fallas:kirka", (event, kirka) => trusted(getWindow, event) && fallas?.contexto({ kirka }));
  handle("fallas:reporte", (nota) => (fallas ? fallas.mandar({ nota: String(nota ?? "").slice(0, 1000) }) : { ok: false }));

  // Synchronous variant for the preload, which needs settings before the page's
  // own scripts run (e.g. to set the block texture before Kirka reads it).
  // Refresh rate of the monitor the game is on (for the "auto" FPS limit).
  ipcMain.on("display:hz-sync", (event) => {
    const win = getWindow();
    const hz = win && trusted(getWindow, event) ? screen.getDisplayMatching(win.getBounds()).displayFrequency : 0;
    event.returnValue = hz >= 30 && hz <= 1000 ? Math.round(hz) : 60;
  });

  // The page's frame cap, from the settings the client was started with (the
  // profile decides vsync, which only changes on restart).
  ipcMain.on("display:frame-cap-sync", (event) => {
    const win = getWindow();
    if (!win || !trusted(getWindow, event)) return (event.returnValue = null);
    const hz = screen.getDisplayMatching(win.getBounds()).displayFrequency;
    const run = startup || effectiveSettings(settings.getAll());
    event.returnValue = { limit: frameCap(run, hz >= 30 && hz <= 1000 ? Math.round(hz) : 60) };
  });

  ipcMain.on("settings:get-sync", (event) => {
    event.returnValue = trusted(getWindow, event) ? settings.getAll() : null;
  });

  handle("settings:set", (key, value) => {
    const ok = settings.set(String(key), value);
    return { ok, restart: ok && RESTART_REQUIRED.includes(key) };
  });

  handle("settings:reset", () => {
    settings.reset();
    restart();
  });

  handle("settings:export", async () => {
    const { canceled, filePath } = await dialog.showSaveDialog(getWindow(), {
      title: i18n.tr("Exportar ajustes de RITE Client"),
      defaultPath: "rite-settings.json",
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (canceled || !filePath) return false;
    await fs.promises.writeFile(filePath, settings.export(), "utf8");
    return true;
  });

  handle("settings:import", async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), {
      title: i18n.tr("Importar ajustes de RITE Client"),
      filters: [{ name: "JSON", extensions: ["json"] }],
      properties: ["openFile"],
    });
    if (canceled || !filePaths[0]) return false;
    settings.import(await fs.promises.readFile(filePaths[0], "utf8"));
    return true;
  });

  handle("custom:list", () => listCustomizations(paths, settings.getAll()));

  // Userscripts are read before the page runs, so they can hook the game early
  // and still see DOMContentLoaded, like in other clients.
  // RITE modules (src/main/licencia.js) go first; before answering, the server
  // is asked again (at most ~2.5 s, then the cache), so a module the author
  // turned off, or a revoked license, is gone on the next refresh. The page
  // waits for this answer, so it always gets one.
  ipcMain.on("custom:scripts-sync", async (event) => {
    let scripts = [];
    try {
      if (trusted(getWindow, event) && !settings.get("tournamentMode")) {
        if (settings.get("remoteModules") && licencia) await licencia.fresh();
        const all = settings.getAll();
        const remote = licencia ? licencia.scripts(all) : { scripts: [], replaces: [] };
        const replaced = new Set(remote.replaces.map((name) => name.toLowerCase()));
        scripts = [...remote.scripts, ...loadEnabled(paths, all).scripts.filter((s) => !replaced.has(s.name.toLowerCase()))];
      }
    } catch (error) {
      console.error("[RITE] scripts:", error);
    } finally {
      event.returnValue = scripts;
    }
  });

  // The menu's list: the modules of the player's license first, then the open ones.
  const listModules = () => {
    const all = settings.getAll();
    const list = licencia ? licencia.list(all) : [];
    const status = licencia ? licencia.status() : { available: false };
    return { modules: [...list.filter((m) => m.privado), ...list.filter((m) => !m.privado)], status: { ...status, licencia: licencia ? status : null } };
  };
  handle("modules:list", listModules);
  handle("modules:check", async () => {
    await licencia?.refresh();
    return listModules();
  });
  handle("licencia:activar", (code) => (licencia ? licencia.activar(String(code || "").slice(0, 60)) : { ok: false, error: "no-disponible", message: "Esta versión del cliente no trae licencias" }));
  handle("licencia:quitar", () => {
    licencia?.quitar();
    return true;
  });
  // The RITE lobby's table of Kirka's internal names (src/main/kirka-nombres.js):
  // the signed «kirka-nombres» package if it is for the build the page loaded,
  // otherwise the one in the code. The choice goes to the client's log.
  handle("kirka:nombres", (build) => {
    const r = tablaKirka({ licencia, build: String(build || "").slice(0, 20) });
    return { K: r.K, fuente: r.fuente, version: r.version, build: r.build };
  });

  handle("custom:load", () => {
    const all = settings.getAll();
    if (all.tournamentMode) return { scripts: [], styles: [] };
    return loadEnabled(paths, all);
  });

  handle("swapper:reload", () => swapper.reload());
  // Swappers in Documentos/RITEClient/swappers/<nombre>/ (pick one in the menu).
  handle("swapper:list", () => listSwappers(paths.swappers));
  handle("swapper:maker", () => {
    swapperMaker?.show();
    return Boolean(swapperMaker);
  });

  // Block textures saved in Documentos/RITEClient/texturas (src/main/textures.js).
  handle("textures:list", () => listTextures(paths.textures, nativeImage));
  handle("textures:data", (name) => textureDataUrl(paths.textures, name, nativeImage));
  // The preload sets Kirka's block texture before the page runs, so it needs the image right away.
  ipcMain.on("textures:data-sync", (event, name) => {
    event.returnValue = trusted(getWindow, event) ? textureDataUrl(paths.textures, name, nativeImage) : null;
  });
  handle("pack:note", (entries) => pack?.note(entries));
  handle("pack:decoded", (out) => pack?.decoded(out));

  handle("folder:open", (name) => {
    const folders = { clips: paths.clips, performance: paths.performance, swapper: swapper.dir, swappers: paths.swappers, scripts: paths.scripts, styles: paths.styles, screenshots: paths.screenshots, maps: paths.maps, editorBackups: paths.editorBackups, textures: paths.textures };
    if (folders[name]) shell.openPath(folders[name]);
  });

  handle("app:info", () => ({ version: app.getVersion(), credits, light }));
  // RITE Light: «Traer ajustes de RITE Client» (src/main/light-import.js).
  handle("light:import-full", () => (importFull ? importFull() : { taken: 0, found: false }));

  // RITE Bench (src/main/perf-stats.js): matches measured on this PC.
  const perfStore = paths.performance ? new perfStats.PerfStore(paths.performance) : null;
  let hardware = null;
  const metricsNow = () => perfStats.processMetrics(app.getAppMetrics());
  const displayHz = () => {
    try {
      const win = getWindow();
      return Math.round((win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay()).displayFrequency) || null;
    } catch {
      return null;
    }
  };
  handle("perf:metrics", () => metricsNow());
  handle("clips:auto", (reason) => {
    if (!clips || !settings.get("clipsEnabled") || !settings.get("clipsAuto")) return false;
    clips.save(String(reason || "racha").slice(0, 40));
    return true;
  });
  handle("clips:viewer", () => {
    clipsViewer?.open();
    return Boolean(clipsViewer);
  });
  // The first time on a modest PC: what to offer (null = nothing).
  handle("pc:check", async () => {
    if (settings.get("pcCheck") !== "pending") return null;
    if (settings.get("performanceMode")) {
      settings.set("pcCheck", "done");
      return null;
    }
    hardware ??= await perfStats.hardwareInfo(app);
    const result = assessPc(hardware);
    if (!result.modest) settings.set("pcCheck", "done");
    return result.modest ? { reasons: result.reasons, suggest: result.suggest, kirka: result.kirka } : null;
  });
  handle("pc:answer", async (yes) => {
    if (settings.get("pcCheck") !== "pending") return false;
    settings.set("pcCheck", "done");
    if (yes !== true) return false;
    hardware ??= await perfStats.hardwareInfo(app);
    const { suggest } = assessPc(hardware);
    for (const [key, value] of Object.entries(suggest)) settings.set(key, value);
    return { restart: "fpsLimit" in suggest && settings.get("fpsLimit") !== (startup?.fpsLimit ?? null) };
  });
  // Anonymous, only with perfShare "yes"; a failure is just dropped.
  let lastSession = null;
  const share = (session) =>
    session &&
    require("electron")
      .net.fetch(`${SERVIDOR}/rendimiento`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(perfStats.shareable(session)) })
      .catch(() => {});
  handle("perf:share", (answer) => {
    if (!["yes", "no"].includes(answer)) return false;
    settings.set("perfShare", answer);
    if (answer === "yes") share(lastSession);
    lastSession = null;
    return true;
  });
  handle("perf:session", async (input) => {
    const now = effectiveSettings(settings.getAll());
    if (!perfStore || !settings.get("perfStats")) return false;
    const session = perfStats.readSession(input);
    if (!session) return false;
    hardware ??= await perfStats.hardwareInfo(app);
    const saved = {
      at: new Date().toISOString(),
      client: app.getVersion(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      config: { ...perfStats.configOf(startup || now), clips: perfStats.clipsOf(now), kirka: perfStats.kirkaOf(session.kirka) },
      extras: perfStats.pick(now, perfStats.EXTRA_KEYS),
      hardware,
      ...session,
      hz: displayHz() ?? session.hz,
    };
    perfStore.add(saved);
    const answer = settings.get("perfShare");
    if (answer === "yes") share(saved);
    else if (answer === "ask") {
      lastSession = saved;
      return { saved: true, ask: true };
    }
    return { saved: true };
  });
  handle("perf:list", () => {
    const sessions = perfStore ? perfStore.list() : [];
    return { sessions: sessions.slice(-30).reverse(), compare: perfStats.compare(sessions), running: perfStats.configLabel(perfStats.configOf(startup || effectiveSettings(settings.getAll()))), metrics: metricsNow() };
  });
  handle("perf:clear", () => {
    perfStore?.clear();
    return true;
  });

  handle("app:restart", () => restart());

  // RITE scrims, validated once and offered to both the Kirka page and the hub.
  const scrimsApi = {
    get: () => scrims.state,
    pair: () => scrims.pair(),
    ready: (checkId, ok) => scrims.ready(checkId, ok),
    unlink: () => scrims.unlink(),
    queue: (action, game, mode) => {
      if (action === "leave") return scrims.queue({ action });
      if (action === "join" && typeof game === "string" && typeof mode === "string" && game.length < 20 && mode.length < 20)
        return scrims.queue({ action, game, mode });
      throw new Error("Acción inválida");
    },
    // A vote in the map vote of the player's match; the bot counts it with the thread's.
    vote: (matchId, pick) => {
      if (!Number.isInteger(matchId) || matchId < 1 || !Number.isInteger(pick) || pick < 0 || pick > 9) throw new Error("Voto inválido");
      return scrims.queue({ action: "vote", matchId, pick });
    },
    register: (form) => {
      const pick = (key, max) => (typeof form?.[key] === "string" ? form[key].trim().slice(0, max) : "");
      const data = { name: pick("name", 24), region: pick("region", 2), kirka: pick("kirka", 48) };
      if (data.name.length < 2) throw new Error("Escribe tu gamer tag (mínimo 2 caracteres)");
      if (!["EU", "NA", "SA"].includes(data.region)) throw new Error("Elige tu región");
      return scrims.register(data);
    },
    open: (url) => {
      if (isDiscordUrl(url)) shell.openExternal(url);
    },
    // The game of the player's match, from the other game's panel: opens that
    // game (on the match's room when there is one), which closes this window.
    switch: (game, url) => {
      const link = typeof url === "string" && url.length <= 300 ? url : "";
      if (game === "kirka" && (!link || isRoomUrl(link) || isLobbyUrl(link))) return hub.play("kirka", link || undefined);
      throw new Error("Juego o sala inválidos");
    },
  };
  handle("scrims:switch", scrimsApi.switch);
  handle("scrims:get", scrimsApi.get);
  handle("scrims:pair", scrimsApi.pair);
  handle("scrims:ready", scrimsApi.ready);
  handle("scrims:unlink", scrimsApi.unlink);
  handle("scrims:queue", scrimsApi.queue);
  handle("scrims:vote", scrimsApi.vote);
  handleHub("hub:scrims-get", scrimsApi.get);
  handleHub("hub:scrims-pair", scrimsApi.pair);
  handleHub("hub:scrims-ready", scrimsApi.ready);
  handleHub("hub:scrims-unlink", scrimsApi.unlink);
  handleHub("hub:scrims-queue", scrimsApi.queue);
  handleHub("hub:scrims-vote", scrimsApi.vote);
  handleHub("hub:scrims-register", scrimsApi.register);
  handleHub("hub:scrims-open", scrimsApi.open);
  // Community chat, only from the hub.
  handleHub("hub:chat-get", (after) => scrims.chat(Number.isInteger(after) && after >= 0 ? after : 0));
  handleHub("hub:chat-say", (text) => {
    const clean = typeof text === "string" ? text.replace(/\s+/g, " ").trim().slice(0, 300) : "";
    if (!clean) throw new Error("Escribe algo");
    return scrims.say(clean);
  });
  // "Entrar a la sala" from the hub: opens the game of the match on that room.
  // Only Kirka room links are followed.
  handleHub("hub:scrims-join", (url) => {
    if (isRoomUrl(url)) return hub.play("kirka", url);
    return false;
  });
  handle("update:get", () => updates.state);
  handle("update:install", () => updates.install());

  // The page asks once it is ready; later changes arrive as "rite:badges".
  handle("badges:get", () => badges());

  // Shares the Kirka room this window is in with the player's open match.
  handle("scrims:share-room", () => {
    const url = getWindow()?.webContents.getURL();
    if (!isRoomUrl(url)) throw new Error("Primero entra a tu sala de Kirka");
    return scrims.queue({ action: "room", url });
  });
  // The party lobby the RITE lobby set up for the player's match.
  // Trade Helper: reference prices of the skins (KirkaTrades), only while it is on.
  handle("trade:prices", () => (prices && settings.get("tradeHelper") && !settings.get("tournamentMode") ? prices.get() : { ok: false, list: [] }));
  handle("trade:history", () => (prices && settings.get("tradeHelper") && !settings.get("tournamentMode") ? prices.history() : { ok: false, list: [] }));
  // The live chat: its state, and the ear's window (the backup) shown or hidden.
  handle("trade:ear", (action) => {
    if (!ear) return { on: false };
    if (action === "show") ear.show();
    else if (action === "hide") ear.hide();
    // A game page that just loaded: the state and the lines it missed.
    if (action === "recent") return { ...ear.state, lines: ear.recent ? ear.recent() : [] };
    return ear.state;
  });
  handle("maps:list", () => listMaps(paths.maps));
  handle("maps:code", (name) => mapCode(paths.maps, String(name || "").slice(0, 80)));
  handle("editor:backup", (text) => {
    try {
      return saveBackup(paths.editorBackups, text) ? true : false;
    } catch (error) {
      console.error("[RITE] editor backup:", error);
      return false;
    }
  });

  // Sala RITE de respaldo (src/main/sala-rite.js): cuando el árbitro no arma el scrim,
  // el cliente crea su misma sala (mapa competitivo + RITE Competitivo) en una ventana
  // escondida, la comparte con la partida y, al final, manda el marcador del script.
  let salaRite = null;
  handle("scrims:sala-rite", async (opts) => {
    const m = scrims.state?.me?.match;
    if (!m || m.game !== "kirka" || m.status !== "abierta") throw new Error("No tienes una partida de Kirka abierta");
    if (m.roomUrl) throw new Error("Tu partida ya tiene sala");
    if (m.arbitro) throw new Error("Esta partida la arma el árbitro de RITE: el link sale solo");
    if (m.vote) throw new Error("Espera a que termine la votación de mapa");
    if (salaRite?.abierta) throw new Error("Ya estás creando una sala RITE");
    const paquete = licencia?.datos?.("rite-salas");
    if (!paquete) throw new Error("Las salas RITE no están disponibles: revisa que los módulos RITE estén prendidos");
    const exportJson = exportDe(paquete, m.map);
    if (!exportJson) throw new Error(`RITE todavía no tiene ${m.map || "ese mapa"} para salas`);
    const juego = juegoDe(m.mode, paquete.metas?.[m.mode]);
    if (!juego) throw new Error("Ese modo no tiene sala RITE");
    const region = ["NA", "SA", "EU"].includes(opts?.region) ? opts.region : "NA";
    const matchId = m.id;
    salaRite = new SalaRite({ BrowserWindow, userAgent: getWindow()?.webContents.getUserAgent() || "", log: (...a) => console.log("[RITE] sala RITE:", ...a) });
    const sala = salaRite;
    const link = await sala.crear({
      exportJson,
      region,
      juego,
      alFinal: async (r) => {
        if (r.rojo === r.azul || scrims.state?.me?.match?.id !== matchId) return;
        await scrims
          .result({ red: r.rojo, blue: r.azul, mine: "", redText: r.rojos.join("\n"), blueText: r.azules.join("\n"), image: "" })
          .catch((error) => console.error("[RITE] sala RITE, marcador:", error?.message || error));
        setTimeout(() => sala.cerrar(), 60000);
      },
    });
    await scrims.queue({ action: "room", url: link }).catch((error) => {
      sala.cerrar();
      throw error;
    });
    return link;
  });
  app.on("before-quit", () => salaRite?.cerrar());

  handle("scrims:share-lobby", (url) => {
    if (!isLobbyUrl(url)) throw new Error("Ese no es un link de lobby de Kirka");
    return scrims.queue({ action: "room", url });
  });
  // The final score the page read, with a picture of the end screen as evidence.
  handle("scrims:result", async (result) => {
    const score = (v) => (Number.isInteger(v) && v >= 0 && v <= 999 ? v : null);
    const text = (v) => (typeof v === "string" ? v.slice(0, 600) : "");
    const red = score(result?.red);
    const blue = score(result?.blue);
    if (red === null || blue === null || red === blue) throw new Error("Marcador inválido");
    let image = "";
    try {
      const shot = await getWindow()?.webContents.capturePage();
      if (shot && !shot.isEmpty()) {
        const { width } = shot.getSize();
        image = (width > 960 ? shot.resize({ width: 960 }) : shot).toJPEG(60).toString("base64");
      }
    } catch {}
    const mine = ["red", "blue"].includes(result?.mine) ? result.mine : "";
    return scrims.result({ red, blue, mine, redText: text(result?.redText), blueText: text(result?.blueText), image });
  });
  // Only Kirka room links (from RITE WEB) and Discord channels are followed.
  handle("scrims:join", (url) => {
    if (!isRoomUrl(url)) return false;
    getWindow()?.loadURL(url);
    return true;
  });
  handle("scrims:open", scrimsApi.open);

  handle("app:open-link", (url) => {
    const link = credits.links.find((item) => item.url === url);
    if (link) shell.openExternal(link.url);
  });

  // The Comunidad of rite.lat (src/main/comunidad.js and src/preload/comunidad/),
  // in RITE Light and RITE Client alike. Free userscripts go to the scripts folder.
  {
    const comunidad = require("./comunidad");
    const getText = async (url) => {
      const answer = await require("electron").net.fetch(url, { cache: "no-store" });
      return answer.ok ? answer.text() : null;
    };
    // Only code in the list of approved scripts that rite.lat signs with the
    // Community key (src/main/comunidad-lista.js).
    const aprobados = () =>
      require("./comunidad-lista").bajarAprobados({
        fetch: (url, options) => require("electron").net.fetch(url, options),
        publicKey: require("./modules-key").COMUNIDAD_PUBLIC_KEY,
      });
    handle("comunidad:instalar", (id, pc) => comunidad.install(paths.scripts, id, pc, getText, aprobados).catch(() => null));
    // «Uploaded by X · Approved by Y», from the same signed list.
    handle("comunidad:firmas", () => aprobados().then((mapa) => require("./comunidad-lista").firmasDe(mapa)).catch(() => ({})));
    handle("comunidad:quitar", (id) => comunidad.remove(paths.scripts, id).length);
    handle("comunidad:activar", (file, on) => comunidad.setEnabled(settings, file, Boolean(on)));
    handle("comunidad:abrir", (url) => {
      if (comunidad.validLink(url)) shell.openExternal(url);
    });
  }
}

module.exports = { registerIpc };
