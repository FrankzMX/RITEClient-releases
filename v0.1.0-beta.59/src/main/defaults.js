"use strict";

// Every setting the client knows about. The settings store drops unknown keys
// and replaces values whose type does not match the default.
const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: 4,

  // Game
  baseUrl: "https://kirka.io/",

  // "Modo rendimiento" (see perf-mode.js): everything light at once.
  performanceMode: false,
  performanceModeSwapper: false, // the mode also turns off the swapper
  // On a modest PC the client offers the mode once (src/main/pc-check.js).
  pcCheck: "pending", // pending | done
  // "Mis perfiles" (src/main/profiles.js): JSON text, a list of { name, settings, kirka }.
  savedProfiles: "[]",

  // Performance (applied at startup, require a restart)
  // balanced: the monitor's Hz and Chromium's own GPU choices, light on weak
  // PCs. competitive: no FPS cap, no vsync and forced GPU flags.
  // pure: only "no limit, no vsync", like Helium (no forced GPU flags, the
  // window slows down when hidden), to compare which part makes the difference.
  performanceProfile: "balanced", // competitive | pure | balanced | quality
  angleBackend: "default", // default | d3d11 | d3d9 | gl | vulkan | metal
  // "auto" = the monitor's refresh rate, like a browser; "0" = no limit. Uncapped
  // FPS keeps the CPU at 100% and slow PCs then lag behind on the game's packets.
  fpsLimit: "auto",
  highPriority: false,
  // frameHook: how the page's frames are hooked (src/preload/features/frame-hook.js):
  // auto (hop through the task queue only when the server's messages are
  // waiting) | normal (hop before every frame) | nohop | off (no hook: no FPS
  // counter or RITE Bench).
  frameHook: "auto",

  // Window
  autoFullscreen: true,
  devToolsShortcut: false,

  // Overlay
  fpsCounter: false,
  fpsCounterSize: 13,
  // RITE Bench (src/main/perf-stats.js): FPS, 1 % low and stutters of every
  // match, kept on this PC with the settings they ran with (sent only with perfShare).
  perfStats: true,
  fpsCounterDetail: false, // the FPS counter also shows 1 % low, stutters and RAM
  // Sending each measured match to RITE, anonymous (see shareable in
  // perf-stats.js): "ask" = asked once after the first match measured.
  perfShare: "ask", // ask | yes | no
  // RITE Clips (src/main/clips.js): F8 saves the last seconds of the game as an .mp4.
  clipsEnabled: false,
  clipsSeconds: "30", // 15 | 30 | 60
  clipsQuality: "1080", // 720 | 1080 | 1440 (height, never above the window's)
  clipsFps: "60", // 30 | 60
  clipsOnlyMatch: true, // films only during a match (/games/…), not in the lobby
  clipsAudio: true, // the PC's sound (Windows records all of it, Discord too)
  clipsAuto: true, // a kill streak saves a clip by itself (features/autoclip.js)
  clipsAutoKills: "3", // 2 | 3 | 4 | 5
  clipsAutoWindow: "10", // seconds those kills fit in: 5 | 10 | 15 | 30 (never more than the clip)
  crosshairEnabled: false,
  crosshairStyle: "cross", // cross | dot | circle | cross-dot
  crosshairColor: "#00ff88",
  crosshairSize: 8,
  crosshairThickness: 2,
  crosshairDotSize: 2, // screen pixels (styles "dot" and "cross-dot")
  crosshairGap: 4,
  crosshairOutline: true,
  crosshairOpacity: 100,

  // Look
  riteTheme: true,
  blockTexture: "kirka", // kirka | rite-dark | custom | file
  blockTextureFile: "", // an image in Documentos/RITEClient/texturas (blockTexture "file")
  texturePanel: true, // floating block-texture picker when the game is paused (ESC)
  ritePack: "off", // off | weapons | all (RITE colors on weapons, and characters)
  customTextureUrl: "",

  // Health colors (own health bar, optionally the crosshair)
  healthColors: false,
  healthCrosshair: false,
  healthHighColor: "#3ddc84",
  healthMidColor: "#f3d48a",
  healthLowColor: "#ff4d5e",
  healthHighMin: 70,
  healthMidMin: 40,

  // Match stats (K/D, assists, points and HS% next to the kill counter)
  matchStats: true,

  // Customization
  swapperEnabled: true,
  swapperActivo: "", // "" = the classic swapper/ folder; otherwise a folder inside swappers/
  userscriptsEnabled: false,
  enabledScripts: [],
  userstylesEnabled: true,
  enabledStyles: [],
  customCss: "",
  // RITE modules (page scripts published by RITE, see src/main/modules.js)
  remoteModules: true,
  remoteModulesOff: [],

  // RITE scrims (live queues, ready check and match room from the RITE bot)
  scrimsEnabled: true,
  scrimsSound: true,
  scrimsPanel: true,
  scrimsPanelInGame: true,
  scrimsQueueAlert: true,
  scrimsAutoResult: true,
  scrimsAutoLobby: true,
  scrimsRoomRegion: "NA",
  scrimsRoomMinutes: "15",
  riteBadges: true,

  // Trade Helper: a panel in Kirka's menu with the chat's trade lines (offers
  // the server sends you, people selling, buying or trading), and an alert when
  // someone names a skin of tradeWatch (comma separated). It only reads.
  // Off by default (Frankz, 9-dic-2026, ronda 7: «El trade helper si apagalo»):
  // when on, it listens to Kirka's global chat the whole time, matches included.
  tradeHelper: false,
  tradeWatch: "",
  // The live chat comes from Kirka's chat socket (src/main/trade-chat.js). The
  // "ear", a hidden Kirka window on Servers, is only its backup when the socket
  // can't connect, and only if the player turns it on.
  tradeEar: false,

  // Integrations
  discordRpc: true,
  // Registro de fallas (D51, ronda 7C): manda las fallas a rite.lat, anónimas, al abrir la siguiente
  // vez (nunca en partida). Prendido de fábrica (Frankz, D51); se avisa una vez (fallasAviso).
  enviarFallas: true,
  fallasAviso: false,
  autoUpdate: true,
  betaUpdates: false,

  // Client menu
  menuKey: "ShiftRight",
  // Language of the menu and notices: "auto" follows Windows (src/main/i18n.js).
  language: "auto",
  tournamentMode: false,

  // Hub: what opens when the client starts. "hub" shows the hub; "kirka"
  // skips it (the hub is still there behind "Volver al hub").
  startGame: "hub", // hub | kirka
  // Where each panel of the hub sits (JSON, see src/hub/layout.js); "" = default.
  hubLayout: "",
  // Games folded in the hub's Scrims RITE panel, comma separated ("kirka").
  hubFolded: "",
});

const ENUMS = Object.freeze({
  language: ["auto", "es", "en"],
  performanceProfile: ["competitive", "pure", "balanced", "quality"],
  angleBackend: ["default", "d3d11", "d3d9", "gl", "vulkan", "metal"],
  crosshairStyle: ["cross", "dot", "circle", "cross-dot"],
  blockTexture: ["kirka", "rite-dark", "custom", "file"],
  ritePack: ["off", "weapons", "all"],
  fpsLimit: ["auto", "0", "60", "120", "144", "165", "240", "360"],
  scrimsRoomRegion: ["NA", "SA", "EU"],
  scrimsRoomMinutes: ["4", "8", "15", "30", "60"],
  startGame: ["hub", "kirka"],
  perfShare: ["ask", "yes", "no"],
  pcCheck: ["pending", "done"],
  frameHook: ["auto", "normal", "nohop", "off"],
  clipsSeconds: ["15", "30", "60"],
  clipsQuality: ["720", "1080", "1440"],
  clipsFps: ["30", "60"],
  clipsAutoKills: ["2", "3", "4", "5"],
  clipsAutoWindow: ["5", "10", "15", "30"],
});

const RANGES = Object.freeze({
  crosshairSize: [1, 64],
  crosshairThickness: [1, 16],
  crosshairDotSize: [1, 16],
  crosshairGap: [0, 64],
  crosshairOpacity: [0, 100],
  healthHighMin: [2, 100],
  healthMidMin: [1, 99],
  fpsCounterSize: [9, 40],
});

// Settings that only take effect after restarting the client.
const RESTART_REQUIRED = Object.freeze([
  "performanceProfile",
  "angleBackend",
  "highPriority",
  "fpsLimit",
  "frameHook",
  "baseUrl",
]);

// Kirka and its official mirrors. The game window refuses to load anything else
// as its base URL.
const GAME_HOSTS = Object.freeze([
  "kirka.io",
  "snipers.io",
  "ask101math.com",
  "fpsiogame.com",
  "cloudconverts.com",
]);

// Login providers that must open inside the game window for OAuth to work.
// Kirka logs in through Xsolla: Discord and Facebook first go to
// login.xsolla.com/api/oauth2/social/<provider>/..., which then redirects to the
// provider. If Xsolla is missing, that first step goes to the system browser and
// the account never reaches the client.
const LOGIN_HOSTS = Object.freeze([
  "xsolla.com",
  "accounts.google.com",
  "facebook.com",
  "appleid.apple.com",
  "www.twitch.tv",
  "id.twitch.tv",
  "discord.com",
  "discordapp.com",
  "id.vk.com",
  "id.vk.ru",
  "oauth.vk.com",
]);

module.exports = {
  DEFAULT_SETTINGS,
  ENUMS,
  RANGES,
  RESTART_REQUIRED,
  GAME_HOSTS,
  LOGIN_HOSTS,
};
