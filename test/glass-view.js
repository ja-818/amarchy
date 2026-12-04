// The desktop app's window on an Omarchy desktop, painted as a terminal in
// each of Omarchy's window modes (Appearance › Windows › Window Opacity): the
// window tells its page the mode (desktop/src/glass.rs: <html
// data-omarchy-windows>, and --omarchy-glass in Opaque and Glassy) and the
// page paints the terminal's background, no wallpaper (app.css). Opaque:
// solid. Transparent: see-through by itself at 80%, as a terminal with a
// see-through background (Hyprland's fade over that), a light theme's panes
// thinner (app.css --ground-alpha, bin/amarchy GROUND_LIGHT), its terminals' boxes still at
// 80%. Glassy: as see-through as their backgrounds (0.65, as
// Glassy writes them in; 0.75, as it fades every window now), the window
// unfaded, its text solid. The phone layout's glass
// (#root) and the wide one's panes (the board, a chat, the side panel, a
// terminal's box) alike; a mode changed live (the window tells it again)
// changes them at once; Settings → Look says the mode and where to change
// it; a browser (no desktop app) never wears it. In
// Omarchy (live) as Kokirish Light, the light surface over a pale wallpaper
// where a see-through is subtlest. Screenshots: the page alone (what it lets
// through, in its alpha) and over a wallpaper (what you'd see).
//
//   node test/glass-view.js          both layouts
//   node test/glass-view.js phone    one layout (phone | wide)
//
// Needs what test/today-view.js needs, and ImageMagick for the pictures over
// a wallpaper (skipped without it). Exits 0 when every check passed.

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)
const { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures } = require("./today-view.js");

const GROUND_LIGHT = Number(fs.readFileSync(path.join(__dirname, "../bin/amarchy"), "utf8").match(/^GROUND_LIGHT = ([\d.]+)/m)[1]);      // a light theme's ground (bin/amarchy, theme.css)
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "glass-view-"));
const ONLY = process.argv[2];
const MAGICK = ["magick", "convert"].find((t) => { try { execFileSync(t, ["-version"], { stdio: "ignore" }); return true; } catch (e) { return false; } });

// Omarchy (live) as Kokirish Light makes it (its colors, as amarchy's look code turns them into tokens).
const KOKIRISH = { surface: "#f6eacf", "surface-sunken": "#efe0bf", "surface-raised": "#fbf3e1", text: "#22301a", "text-muted": "#182213",
                   accent: "#d8a020", "accent-text": "#805c00", "on-accent": "#22301a", border: "rgb(34 48 26 / 0.2)",
                   "term-background": "#f6eacf", "term-foreground": "#22301a" };

// The modes, as the window tells them (glass.rs script): the mode, and how much of it the panes cover.
const MODES = [
  { mode: "transparent", alpha: null },
  { mode: "opaque", alpha: 1 },
  { mode: "glassy", alpha: 0.65 },
  { mode: "glassy", alpha: 0.75 },
];
const TELL = ({ mode, alpha }) => {
  const g = Object.freeze({ mode, alpha });
  window.amarchyDesktopGlass = g;
  const on = () => {
    const r = document.documentElement;
    if (!r) return false;
    r.dataset.omarchyWindows = g.mode;
    if (g.alpha === null) r.style.removeProperty("--omarchy-glass"); else r.style.setProperty("--omarchy-glass", String(g.alpha));
    return true;
  };
  if (!on()) new MutationObserver((_, o) => { if (on()) o.disconnect(); }).observe(document, { childList: true });
  else if (typeof uiWhole === "function" && document.body) uiWhole();
};
const DESKTOP = () => {
  window.amarchyDesktop = Object.freeze({ version: "test", platform: "linux", omarchy: true, gpu: true });
  const on = () => { const r = document.documentElement; if (r) r.classList.add("on-omarchy"); return !!r; };
  if (!on()) new MutationObserver((_, o) => { if (on()) o.disconnect(); }).observe(document, { childList: true });
};

// A background color's alpha (rgba(), color(srgb ... / a), or none: 1).
const alphaOf = (c) => {
  if (!c || c === "transparent") return 0;
  const m = c.match(/\/\s*([\d.]+)\s*\)$/) || c.match(/^rgba\([^)]*,\s*([\d.]+)\)$/);
  return m ? Number(m[1]) : 1;
};
const near = (a, b) => Math.abs(a - b) < 0.012;

// What the page lets through where it's drawn: a screenshot with no
// background of its own (Chromium's, as the see-through window's), its
// pixels' alpha in a box (min, max), read back in the page.
async function seen(p, file, boxes) {
  const shot = await p.screenshot({ path: file, omitBackground: true });
  return p.evaluate(async ({ b64, boxes }) => {
    const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = `data:image/png;base64,${b64}`; });
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const g = c.getContext("2d"); g.drawImage(img, 0, 0);
    const out = {};
    for (const [name, [x, y, w, h]] of Object.entries(boxes)) {
      const d = g.getImageData(x, y, w, h).data;
      let lo = 255, hi = 0;
      for (let i = 3; i < d.length; i += 4) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); }
      out[name] = [lo / 255, hi / 255];
    }
    return out;
  }, { b64: shot.toString("base64"), boxes });
}

// The app's own glass, as a browser has it: the phone's (app.css
// --surface-glass, 88%), a computer's panes (the look's terminals' alpha),
// a light theme's no more than its ground (--ground-alpha, GROUND_LIGHT).
const own = (p) => p.evaluate(() => {
  const v = (n) => Number(getComputedStyle(document.documentElement).getPropertyValue(n));
  return Math.min(app.desk ? v("--term-alpha") : 0.88, v("--ground-alpha"));
});
const GROUND = (p) => p.evaluate(() => Number(getComputedStyle(document.documentElement).getPropertyValue("--ground-alpha")));

// Where it's empty pane (nothing drawn on it but the pane), and where a
// card's words are: boxes in the page, found in it.
const BOXES = () => {
  const box = (el, pad = 0) => { const r = el.getBoundingClientRect(); return [Math.round(r.x + pad), Math.round(r.y + pad), Math.max(1, Math.round(r.width - 2 * pad)), Math.max(1, Math.round(r.height - 2 * pad))]; };
  const out = {};
  // Empty: the bottom of the window, under the last card (the board's pane, or the phone's glass).
  out.empty = [20, innerHeight - 40, Math.min(200, innerWidth - 40), 16];
  const card = [...document.querySelectorAll(".tcard[data-id]")].find((c) => c.offsetParent);
  const title = card && (card.querySelector(".tcard-title, .title, b, strong") || card);
  if (title) out.words = box(title);
  return out;
};

async function run(browser, port, layout) {
  for (const m of MODES) {
    const name = `${layout}-${m.mode}${m.alpha && m.alpha < 1 ? `-${Math.round(m.alpha * 100)}` : ""}`;
    const where = `${layout}, ${m.mode}${m.alpha && m.alpha < 1 ? ` ${m.alpha}` : ""}`;
    const p = await page(browser, layout, port);
    await p.addInitScript(DESKTOP);
    await p.addInitScript(TELL, m);
    await p.goto("/#/today");      // (the board: the bare address is New chat)
    await ready(p);
    await until(p, () => getComputedStyle(document.documentElement).getPropertyValue("--surface").trim() === "#f6eacf");
    check(where, await until(p, () => !!document.querySelector(".tcard[data-id]")), "the board, wearing Omarchy (live)");
    await p.addStyleTag({ content: ".spin, .beat, .spinner { visibility: hidden !important; } *, *::before, *::after { animation: none !important; transition: none !important; }" });
    await sleep(400);
    const told = await p.evaluate(() => [document.documentElement.dataset.omarchyWindows, document.documentElement.style.getPropertyValue("--omarchy-glass")]);
    check(where, told[0] === m.mode && told[1] === (m.alpha === null ? "" : String(m.alpha)), `the page told the mode before its first paint (${told})`);

    // What covers the window where it's empty: the phone's glass (#root), the board's pane on a computer.
    // (Transparent: see-through by itself, as a terminal with a see-through background, at 80%; a
    // light theme's, as Kokirish, thinner: its ground, GROUND_LIGHT. Glassy: Omarchy's own number, a light one's too.)
    const ground = await GROUND(p);
    check(where, ground === GROUND_LIGHT, `a light theme's ground covers ${GROUND_LIGHT} at most (--ground-alpha ${ground})`);
    const want = m.mode === "glassy" ? m.alpha : m.mode === "transparent" ? Math.min(0.8, ground) : 1;
    const term = m.mode === "transparent" ? 0.8 : want;      // a terminal's box: the terminals' own
    const bg = await p.evaluate(() => {
      const el = app.desk ? document.querySelector(".tasks-board") || document.querySelector(".desk-root") : document.getElementById("root");
      return [el ? getComputedStyle(el).backgroundColor : "", getComputedStyle(document.body, "::before").backgroundColor];
    });
    check(where, near(alphaOf(bg[0]), want), `its ${layout === "wide" ? "board's pane" : "glass"} covers ${want} (${bg[0]})`);
    check(where, m.mode === "opaque" ? alphaOf(bg[1]) === 1 : alphaOf(bg[1]) === 0,
          m.mode === "opaque" ? `solid under it too: nothing of the desktop through (${bg[1]})`
                              : `nothing painted under it: the desktop behind, as behind a see-through terminal (${bg[1]})`);
    const boxes = await p.evaluate(BOXES);
    const px = await seen(p, path.join(SHOTS, `${name}-alone.png`), boxes);
    check(where, near(px.empty[0], want) && near(px.empty[1], want), `in its pixels: the empty pane lets ${Math.round((1 - want) * 100)}% through (${px.empty.map((a) => a.toFixed(3))})`);
    if (px.words) check(where, px.words[1] === 1, `a card's words solid, whatever the mode (${px.words.map((a) => a.toFixed(3))})`);

    if (layout === "wide") {
      // A chat open, the side panel beside it: their panes too; a terminal's box.
      await p.evaluate(() => boardOpen("proj-fresh"));
      await until(p, () => desk.current === "proj-fresh" && !!document.querySelector(".column"));
      await p.evaluate(() => sideToggle("details"));
      await until(p, () => sideTab() === "details" && !!document.querySelector(".sidepanel"));
      await sleep(400);
      const panes = await p.evaluate(() => {
        const t = document.createElement("div"); t.className = "term-box"; document.querySelector(".desk-root").append(t);
        const got = [".column", ".sidepanel", ".term-box"].map((s) => getComputedStyle(document.querySelector(s)).backgroundColor);
        t.remove();
        return got;
      });
      check(where, near(alphaOf(panes[0]), want) && near(alphaOf(panes[1]), want) && near(alphaOf(panes[2]), term),
            `a chat's pane and the side panel ${want}, a terminal's box ${term} (${panes.join(" | ")})`);
      const chat = await seen(p, path.join(SHOTS, `${name}-chat-alone.png`), { pane: [600, 760, 120, 12] });
      check(where, near(chat.pane[0], want), `in its pixels: the chat's pane lets ${Math.round((1 - want) * 100)}% through (${chat.pane.map((a) => a.toFixed(3))})`);
      await p.evaluate(() => { sideToggle(null); boardBack(); });
      await until(p, () => !desk.current);
    }

    // Settings → Look says it, and where to change it (the same words on the phone and a computer).
    await p.evaluate(() => openLook());
    const said = await until(p, () => !!document.querySelector(".sheet .look-glass")) && await p.evaluate(() => document.querySelector(".sheet .look-glass").textContent);
    const word = { opaque: "Opaque", glassy: "Glassy", transparent: "Transparent" }[m.mode];
    check(where, said === `In this window, none: it looks as your terminals do (Omarchy's ${word} Windows: Appearance › Windows › Window Opacity).`,
          `Settings → Look says so, and where to change it (${said})`);
    await p.evaluate(() => closeSheets());
    await sleep(300);

    // The mode changed live (Omarchy switched it; the window tells the page again): at once, and drawn whole.
    const next = m.mode === "glassy" ? { mode: "opaque", alpha: 1 } : { mode: "glassy", alpha: 0.65 };
    const veils = await p.evaluate(() => document.querySelectorAll(".ui-whole").length);
    await p.evaluate(TELL, next);
    const after = await p.evaluate(() => [
      getComputedStyle(app.desk ? document.querySelector(".tasks-board") || document.querySelector(".desk-root") : document.getElementById("root")).backgroundColor,
      !!document.querySelector(".ui-whole")]);
    check(where, near(alphaOf(after[0]), next.alpha) && (after[1] || veils > 0), `switched to ${next.mode} live: ${next.alpha} at once, its whole window drawn again (${after})`);
    check(where, p.errors.length === 0, `no page errors (${p.errors.join(" | ").slice(0, 300)})`);
    await p.context().close();
  }

  // A browser on the same machine: none of it (no desktop app to tell it).
  const p = await page(browser, layout, port);
  await p.addInitScript(TELL, { mode: "glassy", alpha: 0.65 });     // (as if told: a browser isn't on-omarchy)
  await p.goto("/#/today");      // (the board: the bare address is New chat)
  await ready(p);
  await until(p, () => getComputedStyle(document.documentElement).getPropertyValue("--surface").trim() === "#f6eacf");
  const bg = await p.evaluate(() => getComputedStyle(app.desk ? document.querySelector(".tasks-board") || document.querySelector(".desk-root") : document.getElementById("root")).backgroundColor);
  const mine = await own(p);
  check(`${layout}, a browser`, near(alphaOf(bg), mine) && near(mine, GROUND_LIGHT), `a browser: the app's own glass, a light theme's ground at ${GROUND_LIGHT}, whatever Omarchy's mode (${bg})`);
  await p.evaluate(() => openLook());
  await until(p, () => !!document.querySelector(".sheet .section"));
  check(`${layout}, a browser`, !(await p.evaluate(() => !!document.querySelector(".sheet .look-glass"))), "and its Look says nothing of Omarchy's windows");
  await p.context().close();
}

// Each picture of the page alone, over a wallpaper: what you'd see on the desktop.
function over(wall) {
  if (!MAGICK) return;
  for (const f of fs.readdirSync(SHOTS).filter((f) => f.endsWith("-alone.png"))) {
    const shot = path.join(SHOTS, f);
    const size = execFileSync(MAGICK === "magick" ? "magick" : "identify", MAGICK === "magick" ? ["identify", "-format", "%wx%h", shot] : ["-format", "%wx%h", shot]).toString().trim();
    execFileSync(MAGICK, [wall, "-resize", `${size}^`, "-gravity", "center", "-extent", size, shot, "-composite", path.join(SHOTS, f.replace("-alone", ""))]);
  }
}

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("glass-view");
  const live = path.join(home, "state/amarchy/app/custom/omarchy-live");
  fs.mkdirSync(live, { recursive: true });
  // A pale wallpaper, as Kokirish's are, with color in it to see through to.
  const wall = path.join(home, "wall.png");
  if (MAGICK) {
    execFileSync(MAGICK, ["-size", "1280x900", "gradient:#f3e6b0-#9fc7a0", "(", "-size", "1280x900", "xc:none", "-fill", "#2f6f8f",
                          "-draw", "circle 300,300 300,120", "-fill", "#a9432e", "-draw", "circle 900,600 900,420", "-fill", "#347103",
                          "-draw", "rectangle 500,80 760,240", ")", "-composite", "-blur", "0x2", wall]);
    for (const f of ["wallpaper.png", "wallpaper-wide.png"]) fs.copyFileSync(wall, path.join(live, f));
  }
  fs.writeFileSync(path.join(live, "theme.json"), JSON.stringify({
    name: "Omarchy (live)", mode: "light", vars: KOKIRISH, terminal: {}, font: null,
    wallpaper: MAGICK ? { phone: "wallpaper.png", wide: "wallpaper-wide.png" } : null,
    from: "Kokirish Light on ja", omarchy: { theme: "Kokirish Light", machine: "ja" } }));
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    // Omarchy (live) worn, its wallpaper the theme's (the desktop's own, behind the window).
    const r = await fetch(`http://127.0.0.1:${port}/api/look`, { method: "POST", headers: { "Content-Type": "application/json", Origin: `http://127.0.0.1:${port}` },
                                                                 body: JSON.stringify({ theme: "omarchy-live", wallpaper: "theme" }) });
    if (!r.ok) throw new Error(`wearing Omarchy (live): ${r.status} ${await r.text()}`);
    for (const layout of ["phone", "wide"]) {
      if (ONLY && ONLY !== layout) continue;
      console.log(layout);
      await run(browser, port, layout).catch((e) => check(layout, false, `crashed: ${e.stack}`));
    }
    over(process.env.WALL || wall);
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
