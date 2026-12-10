"use strict";

// Discord Rich Presence, using RITE's Discord application
// (package.json "rite.discordClientId"). Without an ID it stays off.

const credits = require("./credits");
const i18n = require("./i18n");

// RITE Client's gold logo lives on rite.lat (not in the Discord app): swapping the
// image there changes the logo in Discord without a new version. RITE Rust uses
// its bronze one from the same folder.
const LOGO = "https://rite.lat/rite/discord/rite-client.png";

const STATES = [
  [/^\/games\//, "En partida"],
  [/^\/servers\//, "Buscando servidor"],
  [/^\/hub\/ranked/, "Viendo ranked"],
  [/^\/hub\/leaderboard/, "Viendo el leaderboard"],
  [/^\/hub\/clans/, "Viendo clanes"],
  [/^\/hub\/market/, "En el market"],
  [/^\/profile\//, "Viendo un perfil"],
  [/^\/inventory/, "En el inventario"],
  [/^\/store/, "En la tienda"],
  [/^\/friends/, "Viendo amigos"],
  [/^\/quests/, "Viendo misiones"],
];

// `inGame`: the page shows the game itself (ranked matches stay on /hub/ranked).
function stateForUrl(value, inGame = false) {
  if (inGame === true) return "En partida";
  try {
    const { pathname } = new URL(value);
    for (const [pattern, state] of STATES) if (pattern.test(pathname)) return state;
  } catch {}
  return "En el lobby";
}

class DiscordPresence {
  constructor({ clientId, version }) {
    this.clientId = clientId;
    this.version = version;
    this.client = null;
    this.ready = false;
    this.state = "En el lobby";
    this.startTimestamp = Date.now();
    this.retryTimer = null;
  }

  start() {
    if (!this.clientId || this.client) return;
    const { Client } = require("discord-rpc");
    this.client = new Client({ transport: "ipc" });
    this.client.on("ready", () => {
      this.ready = true;
      this.update();
    });
    this.client.on("disconnected", () => {
      this.ready = false;
      this.scheduleRetry();
    });
    this.client.login({ clientId: this.clientId }).catch(() => this.scheduleRetry());
  }

  scheduleRetry() {
    if (this.retryTimer || !this.client) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.stop();
      this.start();
    }, 30_000);
  }

  stop() {
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (this.client) this.client.destroy().catch(() => {});
    this.client = null;
    this.ready = false;
  }

  setUrl(url, inGame = false) {
    this.setState(stateForUrl(url, inGame));
  }

  // Where the player is: the hub or Kirka (then setUrl refines it).
  setGame(game) {
    this.setState(game === "hub" ? "En el hub de RITE" : "En el lobby");
  }

  setState(state) {
    if (state === this.state) return;
    this.state = state;
    this.update();
  }

  update() {
    if (!this.ready) return;
    this.client
      .setActivity({
        // In the player's language (src/main/index.js sets it).
        state: i18n.tr(this.state),
        startTimestamp: this.startTimestamp,
        largeImageKey: LOGO,
        largeImageText: `RITE Client v${this.version}`,
        instance: false,
        buttons: credits.community.map(({ name, url }) => ({ label: name, url })),
      })
      .catch(() => {});
  }
}

module.exports = { DiscordPresence, stateForUrl };
