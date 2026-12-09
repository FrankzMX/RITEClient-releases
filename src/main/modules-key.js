"use strict";

// Public half of RITE's module signing key (Ed25519, PEM). The private half
// lives only on the author's PC (~/.rite-modulos/llave-privada.pem) and signs
// every module entry (`npm run licencias -- llave` creates both and rewrites this
// file). Empty = RITE modules are off in this build.
//
// DATOS_PUBLIC_KEY: public half of the separate key for DATA packages only
// (ronda 4C, 9-dic-2026). Its private half lives on the server (RITE BOT, on
// Railway) so the bot can publish «kirka-nombres» and «rite-salas» without the
// author's PC. The client accepts it ONLY for those ids and only as «datos»
// (DATOS_IDS); every other module still needs PUBLIC_KEY. `npm run licencias --
// llave-datos` creates both halves and rewrites this line. Empty = off.
const DATOS_PUBLIC_KEY = "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAXBN9p9D3SADamCk/xbRnLgPQk5Q5LgWRKLM6BF17lNE=\n-----END PUBLIC KEY-----";
const DATOS_IDS = ["kirka-nombres", "rite-salas"];
module.exports = { DATOS_PUBLIC_KEY, DATOS_IDS, PUBLIC_KEY: "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA1NW504260fII92kjGuiVj6DJ523nlh/9qSbTlbxwtwc=\n-----END PUBLIC KEY-----" };
