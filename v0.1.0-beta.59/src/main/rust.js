"use strict";

// «RITE Rust» in the hub: opens the light Rust client (its own program, from
// FrankzMX/RITE-Rust-releases) and RITE Client closes, like RITE Light.
// RITE Rust is a single portable exe; the first time it is downloaded to
// %LOCALAPPDATA%\RITE Rust\RITE Rust.exe (next to its settings) after checking
// its sha256 against latest.json. From then on it updates itself.
//
// Ronda 5 (#18): the sha256 comes from the same repo as the exe, so it only
// proves the download is whole. The exe must also carry FRANKZ's Windows
// signature (the Certum certificate, the same CN as publisherName in
// electron-builder.yml) before it is kept or opened; one that is already there
// is checked again each time, and downloaded again if it lost the signature.
//
// @author FRANKZ

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const LATEST = "https://github.com/FrankzMX/RITE-Rust-releases/releases/latest/download/latest.json";
// The signer's CN (checked against RITE Rust.exe, 9-dic-2026).
const FIRMANTE = "Open Source Developer Frankz Xavier Garcia y Garcia"; // i18n-ok: nombre del firmante del certificado, no se traduce
const SIN_FIRMA = "RITE Rust no trae la firma de FRANKZ: no se abre. Avísale al staff de RITE.";
const RELEASES = "https://github.com/FrankzMX/RITE-Rust-releases/releases/download/";
const EXE = "RITE Rust.exe";

// Where RITE Rust lives on this PC, or null outside Windows.
function rustPaths(env = process.env, platform = process.platform) {
  if (platform !== "win32" || !env.LOCALAPPDATA) return null;
  const dir = path.join(env.LOCALAPPDATA, "RITE Rust");
  return { dir, exe: path.join(dir, EXE) };
}

// The download from latest.json, only from RITE Rust's own releases.
function pickDownload(info) {
  const url = info && typeof info.exe === "string" ? info.exe : "";
  const sha = info && typeof info.exe_sha256 === "string" ? info.exe_sha256.toLowerCase() : "";
  if (!url.startsWith(RELEASES) || !/^[0-9a-f]{64}$/.test(sha)) return null;
  return { url, sha, version: typeof info.version === "string" ? info.version : "" };
}

// Windows' own check of the exe's signature (Get-AuthenticodeSignature): valid,
// and signed by FRANKZ. Anything else (no PowerShell, a timeout) is a no.
function firmaWindows(exe) {
  const { execFile } = require("node:child_process");
  const ruta = String(exe).replace(/'/g, "''");
  const cmd = `$s = Get-AuthenticodeSignature -LiteralPath '${ruta}'; [pscustomobject]@{ estado = [string]$s.Status; firmante = [string]$s.SignerCertificate.Subject } | ConvertTo-Json -Compress`;
  return new Promise((resolve) => {
    execFile("powershell", ["-NoProfile", "-NonInteractive", "-Command", cmd], { timeout: 20000, windowsHide: true }, (error, stdout) => {
      if (error) return resolve({ ok: false, estado: "error" });
      try {
        const r = JSON.parse(String(stdout).trim());
        resolve({ ok: r.estado === "Valid" && cnDe(r.firmante) === FIRMANTE, estado: r.estado });
      } catch {
        resolve({ ok: false, estado: "error" });
      }
    });
  });
}
const cnDe = (subject) => (/(?:^|,\s*)CN=("?)([^,"]+)\1/.exec(String(subject || "")) || [])[2] || "";

function lanzarExe(exe, dir) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, [], { cwd: dir, detached: true, stdio: "ignore", windowsHide: false });
    child.once("error", () => reject(new Error("No pude abrir RITE Rust.")));
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

async function download(fetch, paths, firma) {
  const res = await fetch(LATEST, { cache: "no-store" });
  if (!res.ok) throw new Error("No pude revisar la última versión de RITE Rust.");
  const pick = pickDownload(await res.json());
  if (!pick) throw new Error("La versión publicada de RITE Rust no es válida.");
  const bin = await fetch(pick.url);
  if (!bin.ok) throw new Error("No pude bajar RITE Rust.");
  const bytes = Buffer.from(await bin.arrayBuffer());
  if (crypto.createHash("sha256").update(bytes).digest("hex") !== pick.sha) throw new Error("La descarga de RITE Rust llegó dañada. Intenta otra vez.");
  fs.mkdirSync(paths.dir, { recursive: true });
  // Ends in .exe so Windows reads its signature like any program.
  const part = path.join(paths.dir, "RITE Rust.descarga.exe");
  fs.writeFileSync(part, bytes);
  // The signature is checked on the file, before it takes RITE Rust's place.
  if (!(await firma(part)).ok) {
    fs.rmSync(part, { force: true });
    throw new Error(SIN_FIRMA);
  }
  fs.renameSync(part, paths.exe);
}

// Downloads RITE Rust when it is not there yet and starts it, on its own.
// Returns true once it is running; `quit` then closes RITE Client.
// `firma(exe)` and `lanzar(exe, dir)` are there for the tests.
async function openRust({ fetch, quit, env, platform, firma = firmaWindows, lanzar = lanzarExe } = {}) {
  const paths = rustPaths(env, platform);
  if (!paths) throw new Error("RITE Rust solo funciona en Windows.");
  // An exe that is there but lost the signature (changed by someone) is replaced.
  if (!fs.existsSync(paths.exe) || !(await firma(paths.exe)).ok) await download(fetch, paths, firma);
  await lanzar(paths.exe, paths.dir);
  if (quit) setTimeout(quit, 300);
  return true;
}

module.exports = { openRust, rustPaths, pickDownload, cnDe, LATEST, FIRMANTE };
