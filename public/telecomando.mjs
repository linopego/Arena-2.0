// Regia Gelsi - telecomando per il telefono.
// Va avviato sul PC regia con Node.js: collega il pannello (nel browser del PC)
// ai telefoni sulla stessa rete Wi-Fi. Non usa internet e non ha dipendenze.
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.PORT ?? 8787);
const PIN = process.env.PIN ?? savedPin();
const MAX_ERRORS = 5;
const LOCK_MS = 60_000;

function savedPin() {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "telecomando-pin.txt");
  try {
    const pin = fs.readFileSync(file, "utf8").trim();
    if (/^\d{4,12}$/.test(pin)) return pin;
  } catch {
    // Primo avvio: il file non c'è ancora.
  }
  const pin = String(crypto.randomInt(100_000, 1_000_000));
  fs.writeFileSync(file, pin);
  return pin;
}

const addresses = () =>
  Object.values(os.networkInterfaces())
    .flat()
    .filter((n) => n.family === "IPv4" && !n.internal)
    .map((n) => `http://${n.address}:${PORT}`);

const phones = new Set();
const panels = []; // l'ultimo collegato è quello che riceve i comandi
let library = null;
let state = null;

const send = (res, message) => res.write(JSON.stringify(message) + "\n");
const toPhones = (message) => phones.forEach((res) => send(res, message));
const toPanels = (message) => panels.forEach((res) => send(res, message));

const errors = new Map();

function access(req) {
  const ip = req.socket.remoteAddress;
  const failed = errors.get(ip);
  if (failed && failed.count >= MAX_ERRORS) {
    if (Date.now() - failed.at < LOCK_MS) return 429;
    errors.delete(ip);
  }
  if (req.headers.authorization === `Bearer ${PIN}`) {
    errors.delete(ip);
    return 200;
  }
  errors.set(ip, { count: (errors.get(ip)?.count ?? 0) + 1, at: Date.now() });
  return 401;
}

const isThisComputer = (req) => /^(::1|(::ffff:)?127\.)/.test(req.socket.remoteAddress ?? "");

async function readJson(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error("troppo grande");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function stream(req, res, isPanel) {
  res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
  if (isPanel) {
    panels.push(res);
    send(res, { t: "hello", addresses: addresses(), phones: phones.size });
    toPhones({ t: "panel", on: true });
  } else {
    phones.add(res);
    if (library) send(res, { t: "library", library });
    if (state) send(res, { t: "state", state });
    send(res, { t: "panel", on: panels.length > 0 });
    toPanels({ t: "phones", count: phones.size });
  }
  const beat = setInterval(() => send(res, { t: "beat" }), 4000);
  res.on("close", () => {
    clearInterval(beat);
    if (isPanel) {
      panels.splice(panels.indexOf(res), 1);
      toPhones({ t: "panel", on: panels.length > 0 });
    } else {
      phones.delete(res);
      toPanels({ t: "phones", count: phones.size });
    }
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  // Il pannello arriva da un altro indirizzo (Vercel): serve il permesso esplicito. L'accesso lo dà il PIN.
  res.setHeader("access-control-allow-origin", req.headers.origin ?? "*");
  res.setHeader("access-control-allow-headers", "authorization, content-type");
  res.setHeader("access-control-allow-private-network", "true");
  res.setHeader("vary", "origin");
  const end = (code) => res.writeHead(code).end();

  if (req.method === "OPTIONS") return end(204);
  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    return res.end(PAGE);
  }

  const code = access(req);
  if (code !== 200) return end(code);

  const forPanel = url.pathname === "/panel" || url.pathname === "/state" || url.pathname === "/library";
  if (forPanel && !isThisComputer(req)) return end(403);

  try {
    if (req.method === "GET" && url.pathname === "/panel") return stream(req, res, true);
    if (req.method === "GET" && url.pathname === "/phone") return stream(req, res, false);
    if (req.method !== "POST") return end(404);
    if (url.pathname === "/state") {
      state = await readJson(req, 100_000);
      toPhones({ t: "state", state });
      return end(204);
    }
    if (url.pathname === "/library") {
      library = await readJson(req, 50_000_000);
      toPhones({ t: "library", library });
      return end(204);
    }
    if (url.pathname === "/cmd") {
      const cmd = await readJson(req, 10_000);
      if (panels.length === 0) return end(503);
      send(panels.at(-1), { t: "cmd", cmd });
      return end(204);
    }
    return end(404);
  } catch {
    if (!res.headersSent) end(400);
  }
});

server.on("error", (error) => {
  console.error(error.code === "EADDRINUSE" ? "Il telecomando è già avviato in un'altra finestra." : error.message);
  process.exit(1);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("\n  TELECOMANDO REGIA GELSI\n");
  console.log(`  PIN: ${PIN}\n`);
  console.log("  1. Nel pannello sul PC premi Telefono e scrivi il PIN.");
  console.log("  2. Sul telefono, collegato allo stesso Wi-Fi, apri:");
  for (const address of addresses()) console.log(`       ${address}`);
  console.log("\n  Lascia aperta questa finestra durante la serata.\n");
});

const PAGE = String.raw`<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0a0a0a">
<title>Regia Gelsi</title>
<style>
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  [hidden] { display: none !important; }
  body { margin: 0; background: #0a0a0a; color: #f5f5f5; font: 16px system-ui, sans-serif; touch-action: manipulation; }
  button, input { font: inherit; color: inherit; }
  button { border: 1px solid #404040; border-radius: 12px; background: #1c1c1c; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
  #login { max-width: 320px; margin: 18vh auto 0; padding: 0 20px; display: grid; gap: 14px; }
  #login input { padding: 16px; border-radius: 12px; border: 1px solid #525252; background: #171717; font-size: 28px; text-align: center; letter-spacing: .2em; width: 100%; }
  #login button { padding: 16px; background: #b91c1c; border-color: #b91c1c; font-weight: 600; }
  #error { color: #fca5a5; min-height: 1.3em; margin: 0; }
  #app { display: flex; flex-direction: column; height: 100dvh; }
  #warning { margin: 0; padding: 10px 16px; background: #78350f; }
  #banks { display: flex; gap: 8px; overflow-x: auto; padding: 12px; flex: none; }
  #banks button { padding: 10px 16px; white-space: nowrap; }
  #banks button[aria-pressed=true] { background: #f5f5f5; color: #0a0a0a; border-color: #f5f5f5; }
  #clips { flex: 1; overflow-y: auto; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; padding: 0 12px 12px; align-content: start; }
  #clips button { padding: 0; overflow: hidden; border-width: 2px; text-align: left; min-width: 0; }
  #clips button[aria-pressed=true] { border-color: #ef4444; background: #7f1d1d; }
  #clips img, #clips i { display: block; width: 100%; height: 64px; object-fit: contain; background: #000; }
  #clips span { display: block; padding: 8px; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #clips p { grid-column: 1 / -1; color: #a3a3a3; text-align: center; padding: 40px 0; }
  footer { flex: none; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 12px 12px calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid #262626; }
  footer label { grid-column: 1 / -1; display: flex; align-items: center; gap: 12px; }
  footer input { flex: 1; height: 44px; accent-color: #ef4444; min-width: 0; }
  footer output { width: 3.2em; text-align: right; font-variant-numeric: tabular-nums; }
  footer button { min-height: 72px; font-size: 18px; font-weight: 600; }
  #blackout[aria-pressed=true] { background: #dc2626; border-color: #dc2626; }
  #tap:active { background: #404040; }
  #tap small { display: block; font-weight: 400; color: #a3a3a3; }
  #stop { grid-column: 1 / -1; min-height: 48px; font-size: 16px; font-weight: 400; }
</style>
</head>
<body>
<form id="login" hidden>
  <label for="pin">PIN del telecomando</label>
  <input id="pin" inputmode="numeric" autocomplete="off" required>
  <button>Entra</button>
  <p id="error" role="alert"></p>
</form>
<div id="app" hidden>
  <p id="warning" role="status" hidden></p>
  <nav id="banks"></nav>
  <main id="clips"></main>
  <footer>
    <label>Luminosità <input id="dimmer" type="range" min="0" max="100"><output id="level"></output></label>
    <button id="blackout">Blackout</button>
    <button id="tap">Tap <small id="bpm"></small></button>
    <button id="stop">Togli tutto</button>
  </footer>
</div>
<script>
const $ = (id) => document.getElementById(id);
let pin = localStorage.getItem("pin");
let bank = Number(localStorage.getItem("bank")) || 0;
let library = { banks: [], clips: [] };
let state = null;
let online = false, panelOn = false, sliding = 0;
let attempt = null;

const headers = () => ({ authorization: "Bearer " + pin });

function command(cmd) {
  return fetch("/cmd", { method: "POST", headers: { ...headers(), "content-type": "application/json" }, body: JSON.stringify(cmd) }).catch(() => {});
}

function login(message) {
  attempt?.abort();
  attempt = null;
  pin = null;
  localStorage.removeItem("pin");
  $("app").hidden = true;
  $("login").hidden = false;
  $("error").textContent = message || "";
}

async function connect() {
  attempt?.abort();
  const mine = attempt = new AbortController();
  let watchdog = 0;
  // Senza segnali per 10 secondi (telefono in tasca, Wi-Fi perso) si ricollega.
  const alive = () => { clearTimeout(watchdog); watchdog = setTimeout(() => mine.abort(), 10000); };
  try {
    alive();
    const res = await fetch("/phone", { headers: headers(), signal: mine.signal });
    if (res.status === 401) return login("PIN sbagliato.");
    if (res.status === 429) return login("Troppi tentativi. Riprova tra un minuto.");
    if (!res.ok) throw new Error();
    localStorage.setItem("pin", pin);
    $("login").hidden = true;
    $("app").hidden = false;
    online = true;
    status();
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      text += decoder.decode(value, { stream: true });
      const lines = text.split("\n");
      text = lines.pop();
      for (const line of lines) if (line) receive(JSON.parse(line));
    }
  } catch {}
  clearTimeout(watchdog);
  if (attempt !== mine) return;
  online = false;
  status();
  setTimeout(() => { if (attempt === mine) connect(); }, 1000);
}

function receive(message) {
  if (message.t === "library") { library = message.library; drawLibrary(); }
  if (message.t === "state") { state = message.state; drawState(); }
  if (message.t === "panel") { panelOn = message.on; status(); }
}

function status() {
  const text = !online ? "Collegamento perso, riprovo." : !panelOn ? "Il pannello sul PC non è aperto." : "";
  $("warning").textContent = text;
  $("warning").hidden = !text;
}

function drawLibrary() {
  if (bank >= library.banks.length) bank = 0;
  $("banks").replaceChildren(...library.banks.map((name, i) => {
    const b = document.createElement("button");
    b.textContent = name;
    b.setAttribute("aria-pressed", i === bank);
    b.onclick = () => { bank = i; localStorage.setItem("bank", i); drawLibrary(); };
    return b;
  }));
  const clips = library.clips.filter((c) => c.bank === bank).sort((a, b) => a.slot - b.slot);
  $("clips").replaceChildren(...clips.map((c) => {
    const b = document.createElement("button");
    b.dataset.id = c.id;
    const picture = document.createElement(c.thumb ? "img" : "i");
    if (c.thumb) { picture.src = c.thumb; picture.alt = ""; }
    const name = document.createElement("span");
    name.textContent = c.name;
    b.append(picture, name);
    b.onclick = () => command({ k: "toggle", id: c.id });
    return b;
  }));
  if (!clips.length) {
    const p = document.createElement("p");
    p.textContent = "Nessuna grafica in questo bank.";
    $("clips").append(p);
  }
  drawState();
}

function drawState() {
  if (!state) return;
  for (const b of $("clips").querySelectorAll("button")) b.setAttribute("aria-pressed", state.onAir.includes(b.dataset.id));
  $("blackout").setAttribute("aria-pressed", state.blackout);
  $("blackout").textContent = state.blackout ? "Blackout attivo" : "Blackout";
  $("bpm").textContent = state.bpm + " BPM";
  if (Date.now() - sliding > 800) showLevel(Math.round(state.dimmer * 100));
}

function showLevel(value) { $("dimmer").value = value; $("level").textContent = value + "%"; }

// Un invio alla volta: mentre si trascina conta solo l'ultimo valore.
let sending = false, pending = null;
async function sendLevel(value) {
  pending = value;
  if (sending) return;
  sending = true;
  while (pending !== null) { const v = pending; pending = null; await command({ k: "dimmer", value: v / 100 }); }
  sending = false;
}
$("dimmer").oninput = (e) => { sliding = Date.now(); $("level").textContent = e.target.value + "%"; sendLevel(Number(e.target.value)); };
$("blackout").onclick = () => state && command({ k: "blackout", on: !state.blackout });
$("stop").onclick = () => command({ k: "stop" });
// Il tempo si misura sul telefono: i ritardi del Wi-Fi non lo falsano.
$("tap").onpointerdown = () => command({ k: "tap", at: performance.now() });
$("login").onsubmit = (e) => { e.preventDefault(); pin = $("pin").value.trim(); connect(); };
document.addEventListener("visibilitychange", () => { if (!document.hidden && pin && !$("app").hidden) connect(); });

if (pin) connect(); else login();
</script>
</body>
</html>`;
