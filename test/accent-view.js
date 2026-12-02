// The theme's accent, in a browser, as the Omarchy shell paints it: what
// fills, outlines or marks (a question's first choice, the focus ring, the
// edge of what you said, a dot) wears the theme's accent as it is, with words
// on it in whichever of the theme's text and surface reads (4.5:1); the
// accent as text (a link, inline code, the brief's You, a card's head) is the
// same hue made readable on the surfaces (4.5:1 on each), darker on a light
// theme, never mixed toward the text's own hue. Kokirish Light (gold on
// cream, its text forest green) once wore its accent olive everywhere; its
// gold now fills, a darker gold reads. A dark theme whose accent already reads
// (Kokirish) is as it was; Tokyo Night, app.css's own, too. The named hues
// keep theirs the same way. A choice once chosen (on --success) reads too.
// On a phone and on a wide screen, with screenshots.
//
//   node test/accent-view.js            both layouts
//   node test/accent-view.js phone      one layout (phone | wide)
//
// Needs a Chromium and Playwright's `playwright-core` (PLAYWRIGHT_CORE=<its folder>
// or on NODE_PATH; CHROME=<the chrome binary>, else the one Playwright installed,
// found under ~/.cache/ms-playwright). It starts its own app server from this
// checkout's bin/amarchy, with a home and state of its own, wearing each theme
// as "Omarchy (live)" made from its colors.toml (as an Omarchy desktop sends
// it). Screenshots go to SHOTS (default: a folder under the system's temp
// dir). Exits 0 when every check passed.

"use strict";

const { spawn } = require("child_process");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)

const ROOT = path.resolve(__dirname, "..");
const BIN = path.join(ROOT, "bin", "amarchy");
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "accent-view-"));
const ONLY = process.argv[2];

// The themes: Julian's Kokirish Light (from ~/.config/omarchy/themes on his
// desktop), Kokirish (its dark one: its accent and background; the text a
// light one), and none (app.css's own Tokyo Night).
const THEMES = {
  "kokirish-light": `mode = "light"
accent = "#d8a020"
background = "#f6eacf"
lighter_background = "#fbf3e1"
dark_background = "#efe0bf"
foreground = "#1f2a10"
`,
  "kokirish": `mode = "dark"
accent = "#d08c2c"
background = "#14170c"
foreground = "#d9d2b4"
`,
  "tokyo-night": null,
};

// The app server look-switch.js starts (the app's handler on 127.0.0.1, with
// the Tailscale login and Origin the app expects from its own host), wearing
// the theme given (its colors.toml in THEME_COLORS) as Omarchy (live).
const SHIM = `
import importlib.machinery, importlib.util, json, os, sys, threading, http.server
bin, port, home = sys.argv[1], int(sys.argv[2]), sys.argv[3]
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config")
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", bin)
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)
import sys as _sys; _sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(bin)), "..", "test")); import isolate; isolate.timers(am); isolate.downloads(am)      # (test/isolate.py: none of this machine's automations, nor its big downloads)
am.app_key(); am.migrate()
text = os.environ.get("THEME_COLORS")
if text:
    colors = am.theme_colors(text)
    variables, mode = am.app_look_vars(colors, am.look_shell(colors, {}), 0)
    d = am.CUSTOM / am.OMARCHY_LIVE
    d.mkdir(parents=True, exist_ok=True)
    (d / "theme.json").write_text(json.dumps({"name": am.OMARCHY_LIVE_NAME, "mode": mode, "vars": variables}))
    am.APP_PICK.mkdir(parents=True, exist_ok=True)
    (am.APP_PICK / "choice.json").write_text(json.dumps({"theme": am.OMARCHY_LIVE, "wallpaper": "none"}))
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

function freePort() {
  return new Promise((ok, no) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); });
    s.on("error", no);
  });
}

function startServer(port, home, colors) {
  return new Promise((ok, no) => {
    const env = { ...process.env };
    if (colors) env.THEME_COLORS = colors; else delete env.THEME_COLORS;
    const py = spawn("python3", ["-c", SHIM, BIN, String(port), home], { stdio: ["ignore", "pipe", "pipe"], env });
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

const LAYOUTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1280, height: 800 } },
};

const REPLY = [
  "Gold it is: the accent now matches the shell.",
  "",
  "```brief",
  "Checked: the colors in the page",
  "You: Pick one",
  "```",
  "",
  "```choices question=\"Which accent?\"",
  "- Gold! | Gold, please",
  "- Not yet",
  "```",
  "",
  "## A link and some code read in the accent",
  "",
  "See [the theme](https://example.com/theme) and `inline code` here.",
  "",
  "```goal state=\"waiting\"",
  "Make the accent gold",
  "```",
].join("\n");

const items = () => [
  { kind: "user", text: "Why is amarchy olive?", turn: true, key: "11111111-aaaa-4aaa-8aaa-000000000001:0", at: "" },
  { kind: "claude", text: REPLY, key: "c1:0", at: "" },
];

const failures = [];
function check(where, ok, what) {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${where}: ${what}`);
  if (!ok) failures.push(`${where}: ${what}`);
}

// What the page wears: a color as #rrggbb, contrasts and hues (OKLCH),
// worked out in the page from computed styles.
async function measure(page) {
  return page.evaluate(() => {
    const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const hex = (s) => "#" + rgb(s).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
    const lum = (c) => { const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2]); };
    const contrast = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const hue = (s) => { const [r, g, b] = rgb(s).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
        q = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * q, B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * q;
      return { h: (Math.atan2(B, A) * 180 / Math.PI + 360) % 360, c: Math.hypot(A, B) }; };
    // A token as the page resolves it (a var() of a var()), as a color.
    const probe = document.createElement("i");
    document.body.append(probe);
    const token = (name) => { probe.style.color = `var(${name})`; return getComputedStyle(probe).color; };
    const t = Object.fromEntries(["--accent", "--accent-text", "--on-accent", "--surface", "--surface-raised", "--surface-sunken", "--text",
      "--focus-ring", "--bubble-user-edge", "--primary-bg", "--primary-text", "--link", "--code-text", "--brief-you", "--success", "--on-hue",
      "--red", "--yellow", "--green", "--blue", "--magenta", "--cyan", "--orange"].map((k) => [k, token(k)]));
    probe.remove();
    const surfaces = [t["--surface"], t["--surface-raised"], t["--surface-sunken"]];
    const last = [...document.querySelectorAll(".chat-conv > .msg.claude")].at(-1);
    const first = last.querySelector(".choices .bq-opt.primary");
    const link = last.querySelector(".md a[href]");
    const code = last.querySelector(".md code");
    const you = last.querySelector(".brief dt.you, .brief-rows dt.you");
    const cs = (el) => el && getComputedStyle(el);
    const hues = Object.fromEntries(["--red", "--yellow", "--green", "--blue", "--magenta", "--cyan", "--orange"].map((k) =>
      [k, Math.min(...surfaces.map((s) => contrast(t[k], s)))]));
    return {
      hex: Object.fromEntries(Object.entries(t).map(([k, v]) => [k, hex(v)])),
      accentHue: hue(t["--accent"]), textHue: hue(t["--accent-text"]),
      textReads: Math.min(...surfaces.map((s) => contrast(t["--accent-text"], s))),
      onAccent: contrast(t["--on-accent"], t["--accent"]),
      onHue: contrast(t["--on-hue"], t["--success"]),
      hues,
      button: first && { bg: hex(cs(first).backgroundColor), fg: hex(cs(first).color), border: hex(cs(first).borderTopColor),
        reads: contrast(cs(first).color, cs(first).backgroundColor), text: first.textContent },
      link: link && hex(cs(link).color), code: code && hex(cs(code).color), you: you && hex(cs(you).color),
    };
  });
}

async function mount(page, list) {
  await page.evaluate(({ list }) => {
    document.body.innerHTML = "";
    const box = document.createElement("div");
    box.style.cssText = "height:100vh;height:100dvh;display:flex;flex-direction:column;background:var(--surface)";
    document.body.append(box);
    window.__chat = new Chat({ id: "fake-accent",
      row: { id: "fake-accent", engine: "chat", status: "idle", sleeping: false, awake: true, repo: "r", name: "n", path: "/tmp" },
      onSession() {}, onScreen() {}, onGone() {} });
    box.append(window.__chat.el);
    window.__chat.conversation({ reset: true, start: 0, items: list });
  }, { list });
}

async function run(browser, base, theme, layout) {
  const where = `${theme} ${layout}`;
  console.log(`\n${where}`);
  const ctx = await browser.newContext({ ...LAYOUTS[layout], extraHTTPHeaders: { "Tailscale-User-Login": "tester@test" } });
  await ctx.addInitScript(() => localStorage.setItem("tour", "1"));      // (the tour opens by itself over an empty board)
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/session/fake-accent/*", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await page.goto(base);
  await page.waitForSelector("#look", { state: "attached" });
  await page.evaluate(() => document.fonts.ready);
  await mount(page, items());
  await page.waitForTimeout(300);
  const m = await measure(page);
  const x = m.hex;
  const hueGap = Math.abs(((m.accentHue.h - m.textHue.h + 540) % 360) - 180);

  if (theme === "kokirish-light") {
    check(where, x["--accent"] === "#d8a020", `the accent is the theme's own gold (${x["--accent"]})`);
    check(where, m.button && m.button.bg === "#d8a020" && m.button.border === "#d8a020",
      `"${m.button && m.button.text}", the first choice, is filled in that gold (${JSON.stringify(m.button)})`);
    check(where, m.button && m.button.fg === "#1f2a10" && m.button.reads >= 4.5,
      `its words are the theme's text, which reads on gold (${m.button && m.button.fg}, ${m.button && m.button.reads.toFixed(2)}:1)`);
    check(where, x["--focus-ring"] === "#d8a020" && x["--bubble-user-edge"] === "#d8a020",
      `the focus ring and the edge of what you said are the gold too (${x["--focus-ring"]}, ${x["--bubble-user-edge"]})`);
    check(where, x["--accent-text"] !== x["--accent"] && hueGap < 8 && m.textHue.c > 0.08,
      `as text it's a darker gold, its hue kept, not olive (${x["--accent-text"]}: hue ${m.textHue.h.toFixed(0)}° vs ${m.accentHue.h.toFixed(0)}°, chroma ${m.textHue.c.toFixed(3)})`);
  } else {
    // A dark theme whose accent already reads: the one color, everywhere, as before.
    const own = theme === "kokirish" ? "#d08c2c" : "#7aa2f7";
    check(where, x["--accent"] === own && x["--accent-text"] === own && m.button && m.button.bg === own,
      `the accent is the theme's (${own}), as fill and as text (${x["--accent"]}, ${x["--accent-text"]}, button ${m.button && m.button.bg})`);
    check(where, x["--on-accent"] === x["--surface"] && m.button && m.button.fg === x["--surface"],
      `words on it are the surface, as before (${x["--on-accent"]}, button ${m.button && m.button.fg})`);
  }
  check(where, m.textReads >= 4.5, `the accent as text reads on every surface (${m.textReads.toFixed(2)}:1)`);
  check(where, m.onAccent >= 4.5, `words on the accent read (${m.onAccent.toFixed(2)}:1)`);
  check(where, m.link === x["--accent-text"] && m.code === x["--accent-text"] && m.you === x["--accent-text"],
    `a link, inline code and the brief's You are the accent as text (${m.link}, ${m.code}, ${m.you})`);
  const weak = Object.entries(m.hues).filter(([, c]) => c < 4.5);
  check(where, weak.length === 0, `each named hue reads on every surface (${weak.map(([k, c]) => `${k} ${c.toFixed(2)}`).join(", ") || "all"})`);
  await page.screenshot({ path: path.join(SHOTS, `${theme}-${layout}.png`), fullPage: false });

  // Chosen: the choice on --success, its words still read.
  await page.evaluate(() => [...document.querySelectorAll(".chat-conv > .msg.claude")].at(-1).querySelector(".choices .bq-opt.primary").click());
  await page.waitForTimeout(300);
  const chosen = await page.evaluate(() => {
    const b = [...document.querySelectorAll(".chat-conv > .msg.claude")].at(-1).querySelector(".choices .bq-opt.chosen");
    if (!b) return null;
    const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const lum = (c) => { const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2]); };
    const cs = getComputedStyle(b);
    const [p, q] = [lum(rgb(cs.color)), lum(rgb(cs.backgroundColor))].sort((a, z) => z - a);
    return { reads: (p + 0.05) / (q + 0.05), fg: cs.color, bg: cs.backgroundColor };
  });
  check(where, chosen && chosen.reads >= 4.5, `chosen, its words read on the success color (${chosen ? `${chosen.reads.toFixed(2)}:1` : "not chosen"})`);
  await page.screenshot({ path: path.join(SHOTS, `${theme}-${layout}-chosen.png`), fullPage: false });
  check(where, errors.length === 0, `no page errors (${errors.join("; ") || "none"})`);
  await ctx.close();
}

(async () => {
  const pw = loadPlaywright();
  const browser = await pw.chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
  try {
    for (const [theme, colors] of Object.entries(THEMES)) {
      const port = await freePort();
      const home = homes.home(`accent-view-${theme}`);
      const server = await startServer(port, home, colors);
      try {
        for (const layout of Object.keys(LAYOUTS)) {
          if (ONLY && ONLY !== layout) continue;
          await run(browser, `http://127.0.0.1:${port}/`, theme, layout);
        }
      } finally {
        server.kill();
      }
    }
  } finally {
    await browser.close();
  }
  console.log(`\nscreenshots: ${SHOTS}`);
  if (failures.length) {
    console.log(`\n${failures.length} check(s) failed:\n  ${failures.join("\n  ")}`);
    process.exit(1);
  }
  console.log("\nall checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
