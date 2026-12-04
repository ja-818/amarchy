// A light theme's ground, in a browser (app.css --ground-alpha): the page's
// see-through ground over the wallpaper (the phone's glass, #root; a
// computer's panes: the board, a chat, the side panel) covers less of it on
// a light theme (bin/amarchy GROUND_LIGHT), a pale ground at 88% (or the terminals' 92%) being
// a fog over the picture, not glass. A dark theme's is as it was (88%; the
// terminals' alpha), the cards 88% on both (ui.css --box-alpha: only the
// ground thins), and a theme that sets --ground-alpha itself wears its own.
// Every light theme of amarchy's (themes/) and Tokyo Night, each over its
// first wallpaper of Omarchy's when this machine has it (WALLS, else
// ~/.local/state/amarchy/wallpapers; else one drawn here), on the phone and
// a computer. Screenshots of the board and a chat, and for a light theme the
// same as it was (its ground at 88% / the terminals') beside it. LOOKS_TOO
// adds themes of yours (their app/custom/<key> folders, a comma between),
// as the one your Omarchy desktop sent.
//
//   node test/ground-view.js          both layouts
//   node test/ground-view.js phone    one layout (phone | wide)
//   LOOKS_TOO=~/.local/state/amarchy/app/custom/omarchy-live node test/ground-view.js
//
// Needs what test/today-view.js needs, and ImageMagick for the pictures side
// by side (skipped without it). Exits 0 when every check passed.

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)
const { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures, CHATS, NOW } = require("./today-view.js");

const ROOT = path.resolve(__dirname, "..");
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "ground-view-"));
const ONLY = process.argv[2];
const WALLS = process.env.WALLS || path.join(os.homedir(), ".local/state/amarchy/wallpapers");
const MAGICK = ["magick", "convert"].find((t) => { try { execFileSync(t, ["-version"], { stdio: "ignore" }); return true; } catch (e) { return false; } });

// amarchy's themes as the app wears them (bin/amarchy app_look_vars): Tokyo
// Night and every light one, their terminals' alpha, their first wallpaper's cuts.
const GROUND_LIGHT = Number(fs.readFileSync(path.join(__dirname, "../bin/amarchy"), "utf8").match(/^GROUND_LIGHT = ([\d.]+)/m)[1]);      // a light theme's ground (bin/amarchy, theme.css)
const LOOKS = JSON.parse(execFileSync("python3", ["-c", `
import importlib.machinery, importlib.util, json, sys
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", sys.argv[1])
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)
out = []
for key, t in am.look_themes().items():
    if key != "tokyo-night" and t["mode"] != "light":
        continue
    rounding = t["meta"].get("rounding", 0)
    variables, mode = am.app_look_vars(t["colors"], am.look_shell(t["colors"], t["meta"]), int(rounding) if isinstance(rounding, (int, float)) else 0)
    alpha = t["meta"].get("terminal-alpha")
    bgs = am.omarchy_backgrounds().get(key) or []
    out.append({"key": key, "name": t["name"], "mode": mode, "vars": variables,
                "terminal": {"alpha": alpha} if isinstance(alpha, (int, float)) else {},
                "wall": bgs[0]["file"].rsplit(".", 1)[0] if bgs else None})
print(json.dumps(out))
`, path.join(ROOT, "bin", "amarchy")]).toString());

// A light theme that sets its own ground (a theme's vars may): it wears that.
const OWN = { key: "own-ground", name: "Own ground", mode: "light", terminal: {}, wall: null,
              vars: { ...LOOKS.find((l) => l.mode === "light").vars, "ground-alpha": "0.8" } };
// Themes of yours, as they are (LOOKS_TOO): their folders copied whole.
const TOO = (process.env.LOOKS_TOO || "").split(",").filter(Boolean).map((dir) => {
  const t = JSON.parse(fs.readFileSync(path.join(dir, "theme.json"), "utf8"));
  return { key: path.basename(dir), name: t.name, mode: t.mode === "light" ? "light" : "dark", vars: t.vars, terminal: t.terminal || {}, dir };
});

// A coding chat: what you said, Claude's words on the page, a reply's briefing, sections.
const at = (secAgo) => new Date((NOW - secAgo) * 1000).toISOString();
const WORK = [
  { kind: "user", text: "The background on light themes feels milky", turn: true, key: "w1:0", at: at(900) },
  { kind: "claude", text: "Looking at how the page's ground covers the wallpaper. ".repeat(4), key: "w2:0", at: at(880) },
  { kind: "claude", text: "The ground is thinner on light themes now, the cards as they were.\n\n```brief\nChecked: every light theme, both layouts\nYou: Nothing\n```\n\n## The wallpaper comes through\n\nThinner than 88%.\n\n## The cards stand out\n\nThey keep 88%.\n\n```goal state=\"done\"\nCrisper light themes\n```", key: "w3:0", at: at(860) },
  { kind: "user", text: "Thanks", turn: true, key: "w4:0", at: at(600) },
];
const sse = (events) => `retry: 600000\n\n${events.map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`).join("")}`;

// A color's alpha (rgba(), color(srgb ... / a), or none: 1).
const alphaOf = (c) => {
  if (!c || c === "transparent") return 0;
  const m = c.match(/\/\s*([\d.]+)\s*\)$/) || c.match(/^rgba\([^)]*,\s*([\d.]+)\)$/);
  return m ? Number(m[1]) : 1;
};
const near = (a, b) => Math.abs(a - b) < 0.012;

// What the page's ground and a card are, and the tokens they come from.
const seen = (p) => p.evaluate(() => {
  const v = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const ground = app.desk ? document.querySelector(".tasks-board") || document.querySelector(".desk-root") : document.getElementById("root");
  const card = [...document.querySelectorAll(".tcard[data-id]")].find((c) => c.offsetParent);
  return { ground: getComputedStyle(ground).backgroundColor, card: card ? getComputedStyle(card).backgroundColor : "",
           groundAlpha: Number(v("--ground-alpha")), termAlpha: Number(v("--term-alpha")), scheme: v("color-scheme") };
});

// The same, as it was: the ground as solid as before (88%; the terminals').
const BEFORE = ":root { --ground-alpha: 1 !important; }";

async function shoot(p, file, before) {
  await p.screenshot({ path: path.join(SHOTS, `${file}.png`) });
  if (!before) return;
  const tag = await p.addStyleTag({ content: BEFORE });
  await sleep(150);
  await p.screenshot({ path: path.join(SHOTS, `${file}-before.png`) });
  await tag.evaluate((t) => t.remove());
  await sleep(150);
  if (MAGICK) execFileSync(MAGICK, [path.join(SHOTS, `${file}-before.png`), path.join(SHOTS, `${file}.png`), "+append", path.join(SHOTS, `${file}-compare.png`)]);
}

async function run(browser, port, layout, look) {
  const where = `${layout}, ${look.name}`;
  const p = await page(browser, layout, port);
  await p.route("**/api/session/proj-fresh/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream",
    body: sse([["session", CHATS[5]], ["conversation", { reset: true, start: 0, items: WORK }], ["live", { state: "idle", pending: [], queue: [] }]]) }));
  await p.goto("/#/today");      // (the board: the bare address is New chat)
  await ready(p);
  await until(p, (s) => getComputedStyle(document.documentElement).getPropertyValue("--surface").trim() === s, look.vars.surface);
  check(where, await until(p, () => !!document.querySelector(".tcard[data-id]")), "the board");
  await p.addStyleTag({ content: ".spin, .beat, .spinner { visibility: hidden !important; } *, *::before, *::after { animation: none !important; transition: none !important; }" });
  await sleep(400);

  const s = await seen(p);
  const light = look.mode === "light";
  const own = Number(look.vars["ground-alpha"]) || null;
  const solid = layout === "wide" ? s.termAlpha : 0.88;      // as solid as it's made: the phone's glass, a computer's panes
  const want = Math.min(solid, own || (light ? GROUND_LIGHT : 1));
  check(where, s.scheme === look.mode, `it wears ${look.mode} (${s.scheme})`);
  check(where, s.groundAlpha === (own || (light ? GROUND_LIGHT : 1)),
        own ? `the theme's own ground, ${own} (--ground-alpha ${s.groundAlpha})` : light ? `a light theme's ground: ${GROUND_LIGHT} at most (--ground-alpha ${s.groundAlpha})` : `a dark theme's: no cap (--ground-alpha ${s.groundAlpha})`);
  check(where, near(alphaOf(s.ground), want), `the ${layout === "wide" ? "board's pane" : "glass"} covers ${want} of the wallpaper (${s.ground})`);
  check(where, near(alphaOf(s.card), 0.88), `its cards 0.88, as on every theme (${s.card})`);
  await shoot(p, `${layout}-${look.key}-board`, light);

  // A chat open: its pane too (a computer's), the side panel beside it.
  await p.evaluate(() => boardOpen("proj-fresh"));
  check(where, await until(p, () => [...document.querySelectorAll(".chat")].some((c) => c.offsetParent && c.querySelector(".msg"))), "a chat open");
  if (layout === "wide") {
    await p.evaluate(() => sideToggle("details"));
    await until(p, () => sideTab() === "details" && !!document.querySelector(".sidepanel"));
    await sleep(300);
    const panes = await p.evaluate(() => [".column", ".sidepanel"].map((q) => getComputedStyle(document.querySelector(q)).backgroundColor));
    check(where, panes.every((c) => near(alphaOf(c), want)), `the chat's pane and the side panel: ${want} each (${panes.join(" | ")})`);
  } else {
    const glass = await p.evaluate(() => getComputedStyle(document.getElementById("root")).backgroundColor);
    check(where, near(alphaOf(glass), want), `the chat on the same glass, ${want} (${glass})`);
  }
  await sleep(400);
  await shoot(p, `${layout}-${look.key}-chat`, light);
  check(where, p.errors.length === 0, `no page errors (${p.errors.join(" | ").slice(0, 300)})`);
  await p.context().close();
}

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("ground-view");
  const custom = path.join(home, "state/amarchy/app/custom");
  // Each look a theme of yours (app/custom/<key>: its colors as the app makes them, its
  // wallpaper Omarchy's own when it's here, else a picture with color in it to see through to).
  const drawn = path.join(home, "drawn.png");
  if (MAGICK) execFileSync(MAGICK, ["-size", "1280x900", "gradient:#2f6f8f-#e8b04a", "(", "-size", "1280x900", "xc:none", "-fill", "#a9432e",
                                    "-draw", "circle 300,300 300,120", "-fill", "#347103", "-draw", "rectangle 600,420 1000,760", ")", "-composite", drawn]);
  const looks = [...LOOKS, OWN, ...TOO].map((l) => {
    const key = `g-${l.key}`;
    const dir = path.join(custom, key);
    if (l.dir) { fs.cpSync(l.dir, dir, { recursive: true }); return { ...l, key }; }
    fs.mkdirSync(dir, { recursive: true });
    const cut = (w) => l.wall && path.join(WALLS, l.key, `${l.wall}.${w}2.webp`);
    let wallpaper = null;
    if (cut("phone") && fs.existsSync(cut("phone")) && fs.existsSync(cut("wide"))) {
      fs.copyFileSync(cut("phone"), path.join(dir, "wallpaper.webp"));
      fs.copyFileSync(cut("wide"), path.join(dir, "wallpaper-wide.webp"));
      wallpaper = { phone: "wallpaper.webp", wide: "wallpaper-wide.webp" };
    } else if (MAGICK) {
      fs.copyFileSync(drawn, path.join(dir, "wallpaper.png"));
      fs.copyFileSync(drawn, path.join(dir, "wallpaper-wide.png"));
      wallpaper = { phone: "wallpaper.png", wide: "wallpaper-wide.png" };
    }
    fs.writeFileSync(path.join(dir, "theme.json"), JSON.stringify({ name: l.name, mode: l.mode, vars: l.vars, terminal: l.terminal, font: null, wallpaper }));
    return { ...l, key };
  });
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    for (const look of looks) {
      const r = await fetch(`http://127.0.0.1:${port}/api/look`, { method: "POST", headers: { "Content-Type": "application/json", Origin: `http://127.0.0.1:${port}` },
                                                                   body: JSON.stringify({ theme: look.key, wallpaper: "theme" }) });
      if (!r.ok) throw new Error(`wearing ${look.name}: ${r.status} ${await r.text()}`);
      for (const layout of ["phone", "wide"]) {
        if (ONLY && ONLY !== layout) continue;
        console.log(`${layout}, ${look.name}`);
        await run(browser, port, layout, look).catch((e) => check(`${layout}, ${look.name}`, false, `crashed: ${e.stack}`));
      }
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
