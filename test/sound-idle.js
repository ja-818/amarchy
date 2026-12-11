// The app's sounds don't keep the audio running between them.
//
// A page whose Web Audio runs keeps a playback stream going all the while:
// on Julian's M5 the desktop app's ("Amarchy", WebKit's) ran all afternoon,
// holding the Bluetooth headset awake, and came and went with the page's
// reloads (Omarchy's shell crashed on one, 2026-12-03). So the audio is
// suspended a moment after the last sound ends (SOUND_IDLE), and started again
// for the next one, without a key or tap once you've used the page.
//
// Checked in the app's own page, with the audio held back as a browser does
// before you've used a page (resume() does nothing until a key or tap; after
// that it starts whenever asked): nothing runs before a sound; a tap starts it
// and it's suspended again a moment on; a sound starts it by itself and it's
// suspended a moment after it ends, kept on between sounds close together,
// and after one stopped half-way; a browser that wants a key or tap again
// gets one, and the next tap starts it.
//
//   node test/sound-idle.js
//
// Needs what test/reply-view.js needs (Chromium, playwright-core). It starts
// its own app server from this checkout's bin/amarchy, with a home and state
// of its own. Takes about half a minute. Exits 0 when every check passed.

"use strict";

const { spawn } = require("child_process");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)

const ROOT = path.resolve(__dirname, "..");
const BIN = path.join(ROOT, "bin", "amarchy");

// The app server mic-first-tap.js starts: the app's handler on 127.0.0.1,
// with the Tailscale login it expects.
const SHIM = `
import importlib.machinery, importlib.util, os, sys, threading, http.server
bin, port, home = sys.argv[1], int(sys.argv[2]), sys.argv[3]
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config")
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", bin)
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)
import sys as _sys; _sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(bin)), "..", "test")); import isolate; isolate.timers(am); isolate.downloads(am)      # (test/isolate.py: none of this machine's automations, nor its big downloads)
am.app_key(); am.migrate()
st = am.AppState(); st.transcriber = None
Handler = am.app_handler(st, ["tester@test"], "127.0.0.1")
class Local(Handler):
    def parse_request(self):
        ok = super().parse_request()
        if ok and not self.headers.get("Tailscale-User-Login"):
            self.headers["Tailscale-User-Login"] = "tester@test"
        if ok and self.headers.get("Origin"):
            self.headers.replace_header("Origin", "https://" + self.headers.get("Host", ""))
        return ok
server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Local)
server.daemon_threads = True
threading.Thread(target=am.app_watch, args=(st,), daemon=True).start()
print("listening", flush=True)
server.serve_forever()
`;

const failures = [];
function check(where, ok, what) {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${where}: ${what}`);
  if (!ok) failures.push(`${where}: ${what}`);
}

function freePort() {
  return new Promise((ok, no) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); });
    s.on("error", no);
  });
}

function startServer(port, home) {
  return new Promise((ok, no) => {
    const py = spawn("python3", ["-c", SHIM, BIN, String(port), home], { stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    py.stderr.on("data", (d) => { err += d; });
    py.stdout.once("data", () => ok(py));
    py.on("exit", (code) => no(new Error(`the app server stopped (${code}): ${err.slice(-400)}`)));
  });
}

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const base = path.join(os.homedir(), ".cache", "ms-playwright");
  const dirs = fs.existsSync(base) ? fs.readdirSync(base).filter((d) => d.startsWith("chromium-")).sort().reverse() : [];
  for (const d of dirs) for (const sub of ["chrome-linux64", "chrome-linux"]) {
    const bin = path.join(base, d, sub, "chrome");
    if (fs.existsSync(bin)) return bin;
  }
  return undefined;
}

function loadPlaywright() {
  for (const id of [process.env.PLAYWRIGHT_CORE, "playwright-core", "playwright"]) {
    if (!id) continue;
    try { return require(id); } catch (err) { /* the next one */ }
  }
  console.error("playwright-core not found: set PLAYWRIGHT_CORE to its folder");
  process.exit(2);
}

// The audio as a browser holds it back: an AudioContext starts suspended, and
// resume() does nothing (its promise never settles) until a key or a press has
// been made (window.__allowed); after that it starts whenever asked. Every
// state it goes through is kept, with when (window.__states).
function heldBack() {
  window.__allowed = false;
  window.__states = [];
  for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, () => { window.__allowed = true; }, true);
  const Real = window.AudioContext;
  window.AudioContext = class extends Real {
    constructor(...a) {
      super(...a);
      Real.prototype.suspend.call(this);
      window.__contexts = (window.__contexts || 0) + 1;
      this.addEventListener("statechange", () => window.__states.push([Math.round(performance.now()), this.state]));
    }
    resume() { return window.__allowed ? Real.prototype.resume.call(this) : new Promise(() => {}); }
  };
}

const IDLE = 5000;          // app.js SOUND_IDLE
const SLACK = 1200;         // ms allowed around it

async function run(browser, port) {
  const where = "sounds";
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, baseURL: `http://127.0.0.1:${port}` });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(heldBack);
  await page.goto("/");
  await page.waitForFunction(() => typeof playSound === "function" && document.readyState === "complete");
  // Somewhere to tap that does nothing.
  await page.evaluate(() => {
    const pad = document.createElement("div");
    pad.id = "test-pad";
    pad.style.cssText = "position:fixed;right:0;bottom:0;width:60px;height:60px;z-index:99999";
    document.body.append(pad);
  });
  const tap = () => page.click("#test-pad");
  const state = () => page.evaluate(() => ({ ctx: sounds.ctx ? sounds.ctx.state : null, playing: sounds.playing, ran: sounds.ran,
                                              contexts: window.__contexts || 0 }));
  const until = (fn, ms) => page.waitForFunction(fn, null, { timeout: ms, polling: 50 }).then(() => true, () => false);
  const at = () => page.evaluate(() => Math.round(performance.now()));

  let s = await state();
  check(where, s.ctx === null && s.contexts === 0, `nothing runs before a sound (${JSON.stringify(s)})`);

  // A sound before you've used the page: none, rather than one late; nothing left running or counted.
  await page.evaluate(() => { window.__stop0 = playSound("/sound/kalimba"); });
  await page.waitForTimeout(800);
  s = await state();
  check(where, s.ctx === "suspended" && s.playing === 0 && !s.ran, `a sound before any key or tap: none, nothing counted (${JSON.stringify(s)})`);

  // Your first tap starts it (so later sounds can play), and a moment on it's suspended again.
  await tap();
  let t0 = await at();
  check(where, await until(() => sounds.ctx.state === "running", 3000), "your first tap starts the audio");
  check(where, await until(() => sounds.ctx.state === "suspended", IDLE + SLACK + 1000), "and it's suspended again a moment on, nothing playing");
  let took = (await at()) - t0;
  check(where, took >= IDLE - 300 && took <= IDLE + SLACK + 1000, `after about ${IDLE} ms (${took} ms)`);

  // A sound, no key or tap: it starts by itself, plays, and is suspended a moment after it ends.
  t0 = await at();
  await page.evaluate(() => { window.__stop1 = playSound("/sound/kalimba"); });
  check(where, await until(() => sounds.ctx.state === "running" && sounds.playing === 1, 2000), "a sound starts it again by itself, counted while it plays");
  check(where, await until(() => sounds.playing === 0, 4000), "and stops being counted once it ends");
  const duration = await page.evaluate(() => sounds.buffers.get("/sound/kalimba").duration * 1000);
  s = await state();
  check(where, s.ctx === "running", `still on just after it ends (${JSON.stringify(s)})`);
  check(where, await until(() => sounds.ctx.state === "suspended", IDLE + SLACK), "suspended a moment after it ends");
  took = (await at()) - t0;
  check(where, took >= duration + IDLE - 300 && took <= duration + IDLE + SLACK + 1500, `after the sound and about ${IDLE} ms (${took} ms)`);

  // Two close together: on between them, suspended once, after the last.
  const states = (await page.evaluate(() => window.__states.length));
  await page.evaluate(() => { playSound("/sound/kalimba"); });
  await page.waitForTimeout(3000);
  await page.evaluate(() => { playSound("/sound/tine"); });
  await until(() => sounds.playing === 0, 5000);
  await until(() => sounds.ctx.state === "suspended", IDLE + SLACK);
  const seen = await page.evaluate((n) => window.__states.slice(n).map((x) => x[1]), states);
  check(where, JSON.stringify(seen) === JSON.stringify(["running", "suspended"]),
        `two sounds close together: on once, suspended once after the last (${JSON.stringify(seen)})`);

  // One stopped half-way (a chime's preview, when the next one starts): let go of, suspended a moment on.
  await page.evaluate(() => { window.__stop2 = playSound("/sound/vibraphone"); });
  await until(() => sounds.ctx.state === "running" && sounds.playing === 1, 2000);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__stop2());
  s = await state();
  check(where, s.playing === 0, `a sound stopped half-way isn't counted any more (${JSON.stringify(s)})`);
  check(where, await until(() => sounds.ctx.state === "suspended", IDLE + SLACK), "and the audio is suspended a moment on");

  // A browser that wants a key or tap again (it won't start by itself): no sound, and your next tap starts it.
  await page.evaluate(() => { window.__allowed = false; playSound("/sound/kalimba"); });
  await until(() => sounds.playing === 0, 3000);
  s = await state();
  check(where, s.ctx === "suspended" && s.playing === 0 && !s.ran, `one that won't start again: no sound, nothing counted (${JSON.stringify(s)})`);
  await page.keyboard.press("Shift");
  check(where, await until(() => sounds.ctx.state === "running", 3000), "and your next key starts it");
  check(where, await until(() => sounds.ctx.state === "suspended", IDLE + SLACK), "then suspended again a moment on");

  // Keys and taps after that start nothing (it isn't kept running by your typing).
  for (let i = 0; i < 3; i++) { await tap(); await page.keyboard.press("Shift"); }
  await page.waitForTimeout(500);
  s = await state();
  check(where, s.ctx === "suspended", `keys and taps don't start it again for nothing (${JSON.stringify(s)})`);
  check(where, s.contexts === 1, `one audio all along, never made anew (${s.contexts})`);
  check(where, !errors.length, `no page errors (${errors.join("; ")})`);
  await ctx.close();
}

(async () => {
  const pw = loadPlaywright();
  const home = homes.home("sound-idle");
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome(), args: ["--autoplay-policy=no-user-gesture-required"] });
  try {
    await run(browser, port).catch((e) => check("sounds", false, `crashed: ${e.stack}`));
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : "\nAll passed.");
  process.exit(failures.length ? 1 : 0);
})();
