// What floats on the desktop app's see-through window on Omarchy, readable
// over a busy wallpaper: the bubbles (an agent's and yours), the box you
// write in, every button, the cards, a reply's boxes, the menus wear a dark
// ground there, the terminal's background nearly black (nearly white on a
// light theme), almost solid (app.css, --float-bg), hovered over the same
// ground. Nothing is blurred behind the window but in Glassy: the page tells
// the window so (app/ui.js uiFrost, desktop/src/frost.rs), {"boxes": []} in
// Transparent and Opaque (the wallpaper sharp), {"whole": true} in Glassy,
// again when the mode changes. Opaque: no dark ground. A desktop that can't
// be told: nothing sent, the ground kept. A browser: none of it. Phone and
// wide alike, a dark theme and a light one.
//
//   node test/frost-view.js          both layouts
//   node test/frost-view.js phone    one layout (phone | wide)
//
// Needs what test/today-view.js needs. Exits 0 when every check passed.

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)
const { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures, CHATS, T, NOW } = require("./today-view.js");

const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "frost-view-"));
const ONLY = process.argv[2];

// Omarchy (live) as a dark theme makes it (dark line art behind, as Julian's Mechanoonna).
const DARK = { surface: "#121216", "surface-sunken": "#0c0c0f", "surface-raised": "#1c1c22", text: "#d6d2c8", "text-muted": "#a8a397",
               accent: "#c8553d", "accent-text": "#e07a5f", "on-accent": "#121216", border: "rgb(214 210 200 / 0.2)",
               "term-background": "#121216", "term-foreground": "#d6d2c8" };
const LIGHT = { surface: "#f6eacf", "surface-sunken": "#efe0bf", "surface-raised": "#fbf3e1", text: "#22301a", "text-muted": "#182213",
                accent: "#d8a020", "accent-text": "#805c00", "on-accent": "#22301a", border: "rgb(34 48 26 / 0.2)",
                "term-background": "#f6eacf", "term-foreground": "#22301a" };

const DESKTOP = () => {
  window.amarchyDesktop = Object.freeze({ version: "test", platform: "linux", omarchy: true, gpu: true });
  const on = () => { const r = document.documentElement; if (r) r.classList.add("on-omarchy"); return !!r; };
  if (!on()) new MutationObserver((_, o) => { if (on()) o.disconnect(); }).observe(document, { childList: true });
};
// The window's message handler, as WebKit gives it (frost.rs watch): what the page says, kept.
const HANDLER = () => {
  window.__frost = [];
  window.webkit = { messageHandlers: { amarchyFrost: { postMessage: (s) => window.__frost.push(JSON.parse(s)) } } };
};
// The window telling the mode (glass.rs script), its frost with it.
const TELL = ({ mode, alpha, frost }) => {
  const g = Object.freeze({ mode, alpha, frost });
  window.amarchyDesktopGlass = g;
  const on = () => {
    const r = document.documentElement;
    if (!r) return false;
    r.dataset.omarchyWindows = g.mode;
    if (g.alpha === null) r.style.removeProperty("--omarchy-glass"); else r.style.setProperty("--omarchy-glass", String(g.alpha));
    return true;
  };
  if (!on()) new MutationObserver((_, o) => { if (on()) o.disconnect(); }).observe(document, { childList: true });
  else { if (typeof uiWhole === "function" && document.body) uiWhole(); if (typeof uiFrostSoon === "function") uiFrostSoon(true); }
};

const at = (secAgo) => new Date((NOW - secAgo) * 1000).toISOString();
// An agent's chat: bubbles both sides, the day, a quiet line, a table in one.
const SCOUT = { id: "scout-scout", repo: "scout", name: "scout", task: "Scout", status: "idle", engine: "chat", path: "/tmp/sc",
                assistant: "agent", assistant_name: "Scout", picture: "", chime: "fairy", today: T({}), said: "Both are on my board.", said_at: Math.floor(NOW - 120), unread: 0 };
const BUBBLES = [];
for (let i = 0; i < 9; i++) {
  BUBBLES.push({ kind: "user", text: `Anything new on the ${["launch", "deck", "post", "leads", "demo", "call", "site", "board", "plan"][i]}?`, turn: true, key: `u${i}:0`, at: at(3600 - i * 300) });
  BUBBLES.push({ kind: "claude", text: i === 4 ? "By post:\n\n| Post | Likes |\n|---|---|\n| Tasks | 12 |\n| Omarchy | 9 |" : `Yes: ${"two drafts are ready, and one needs your eye. ".repeat(1 + (i % 3))}`, key: `c${i}:0`, at: at(3590 - i * 300) });
}
// A coding chat: what you said, Claude's words on the page, a reply's briefing, sections, code, a block.
const WORK = [
  { kind: "user", text: "Make the cards readable over the wallpaper", turn: true, key: "w1:0", at: at(900) },
  { kind: "claude", text: "Looking at how the window paints its boxes. ".repeat(6), key: "w2:0", at: at(880) },
  { kind: "claude", text: "The boxes float on a darker ground now, frosted behind.\n\n```brief\nChecked: both layouts\nYou: Nothing\n```\n\n```command cwd=\"~/Work/amarchy\"\nnode test/frost-view.js\n```\n\n## The ground is darker\n\nIt reads over any wallpaper.\n\n## The desktop blurs behind them\n\n```js\nuiFrostSoon(true);\n```\n\n```goal state=\"done\"\nReadable cards\n```", key: "w3:0", at: at(860) },
  { kind: "user", text: "Thanks", turn: true, key: "w4:0", at: at(600) },
];

const sse = (events) => `retry: 600000\n\n${events.map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`).join("")}`;

// A color's alpha (rgba(), color(srgb ... / a), or none: 1).
const alphaOf = (c) => {
  if (!c || c === "transparent") return 0;
  const m = c.match(/\/\s*([\d.]+)\s*\)$/) || c.match(/^rgba\([^)]*,\s*([\d.]+)\)$/);
  return m ? Number(m[1]) : 1;
};
const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, b] = c.startsWith("color(") ? m.slice(0, 3).map((x) => x * 255) : m.slice(0, 3); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

async function told(p) { return p.evaluate(() => (window.__frost || []).slice(-1)[0] || null); }

// A chat opened from the board (its own: an agent's in bubbles, a coding one not).
async function open(p, id) {
  await p.evaluate((id) => boardOpen(id), id);
  const bubbles = id === "scout-scout";
  return until(p, (bubbles) => [...document.querySelectorAll(".chat")].some((c) => c.offsetParent && c.classList.contains("bubbles") === bubbles && c.querySelector(".msg")), bubbles);
}

async function newPage(browser, port, layout, glass, { desktop = true, handler = true } = {}) {
  const p = await page(browser, layout, port, { chats: [...CHATS, SCOUT] });
  await p.route("**/api/session/scout-scout/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream",
    body: sse([["session", SCOUT], ["conversation", { reset: true, start: 0, items: BUBBLES }], ["live", { state: "idle", pending: [], queue: [] }]]) }));
  await p.route("**/api/session/proj-fresh/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream",
    body: sse([["session", CHATS[5]], ["conversation", { reset: true, start: 0, items: WORK }], ["live", { state: "idle", pending: [], queue: [] }]]) }));
  if (desktop) await p.addInitScript(DESKTOP);
  if (handler) await p.addInitScript(HANDLER);
  if (glass) await p.addInitScript(TELL, glass);
  await p.goto("/#/today");
  await ready(p);
  await p.addStyleTag({ content: ".spin, .beat, .spinner { visibility: hidden !important; } *, *::before, *::after { animation: none !important; transition: none !important; }" });
  return p;
}

async function run(browser, port, layout, look) {
  const where = (m) => `${layout}, ${look}, ${m}`;

  // ---- Transparent (Omarchy's default; ja's): the boxes' dark ground, nothing blurred.
  let p = await newPage(browser, port, layout, { mode: "transparent", alpha: null, frost: true });
  await until(p, () => !!document.querySelector(".tcard[data-id]"));
  await sleep(300);
  const tok = await p.evaluate(() => {
    const probe = document.createElement("div"); document.body.append(probe);
    const bg = (v) => { probe.style.background = `var(${v})`; return getComputedStyle(probe).backgroundColor; };
    const out = { float: bg("--float-bg"), term: bg("--term-background"), card: getComputedStyle(document.querySelector(".tcard[data-id]")).backgroundColor,
                  hover: bg("--control-hover"), search: getComputedStyle(document.querySelector(".searchbox")).backgroundColor };
    probe.remove();
    return out;
  });
  check(where("transparent"), Math.abs(alphaOf(tok.float) - 0.98) < 0.01 && alphaOf(tok.card) > 0.95 && alphaOf(tok.search) > 0.95,
        `a card and the search box on the dark ground: nearly solid (${tok.card} | ${tok.search})`);
  check(where("transparent"), look === "dark" ? lum(tok.float) < 0.05 && lum(tok.float) < lum(tok.term) : lum(tok.float) > lum(tok.term) + 0.03,
        `${look === "dark" ? "nearly black" : "nearly white"}, standing off the window's own ground (${tok.float} on ${tok.term})`);
  check(where("transparent"), alphaOf(tok.hover) > 0.95, `hovered, over the same ground, not the page through it (${tok.hover})`);
  const ink = await p.evaluate(() => { const probe = document.createElement("div"); document.body.append(probe);
    const c = (v) => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; }; const out = [c("--text"), c("--term-foreground")]; probe.remove(); return out; });
  check(where("transparent"), look === "dark" ? lum(ink[0]) > lum(ink[1]) + 0.05 : lum(ink[0]) < lum(ink[1]) - 0.03,
        `the text a step ${look === "dark" ? "brighter" : "darker"} than the terminal's (${ink[0]} from ${ink[1]})`);
  check(where("transparent"), await until(p, () => (window.__frost || []).length > 0), "the page tells the window what to blur");
  const t = await told(p);
  check(where("transparent"), t && Array.isArray(t.boxes) && t.boxes.length === 0, `nothing: the wallpaper sharp behind the whole window (${JSON.stringify(t)})`);

  // An agent's chat: its bubbles and yours, the box you write in, on the ground.
  check(where("an agent's chat"), await open(p, "scout-scout"), "its chat open");
  await sleep(500);
  const chat = await p.evaluate(() => {
    const them = document.querySelector(".chat.bubbles .chat-conv > .msg.claude"), you = document.querySelector(".chat.bubbles .msg.user .bubble");
    return { them: them ? getComputedStyle(them).backgroundColor : "", you: you ? getComputedStyle(you).backgroundColor : "",
             composer: getComputedStyle(document.querySelector(".composer")).backgroundColor, said: window.__frost.length };
  });
  check(where("an agent's chat"), [chat.them, chat.you, chat.composer].every((c) => alphaOf(c) > 0.95),
        `its bubbles, yours and the box you write in, on the dark ground (${chat.them} | ${chat.you} | ${chat.composer})`);
  check(where("an agent's chat"), chat.said === 1, `and nothing more told as it changes (${chat.said} said)`);
  await p.screenshot({ path: path.join(SHOTS, `${layout}-${look}-agent.png`) });
  await p.evaluate(() => boardBack());
  await sleep(400);
  check(where("a coding chat"), await open(p, "proj-fresh"), "its chat open");
  await sleep(500);
  const work = await p.evaluate(() => [".brief", ".ufolds", ".composer", ".msg.user .bubble"].map((q) => {
    const el = [...document.querySelectorAll(q)].find((e) => e.offsetParent); return el ? getComputedStyle(el).backgroundColor : "none"; }));
  check(where("a coding chat"), work.every((c) => alphaOf(c) > 0.95), `a reply's briefing and sections, your bubble and the box, on the ground (${work.join(" | ")})`);
  await p.screenshot({ path: path.join(SHOTS, `${layout}-${look}-work.png`) });

  // ---- The mode changed live (Omarchy switched it): Glassy, all of it frosted; Opaque, nothing, no ground.
  await p.evaluate(TELL, { mode: "glassy", alpha: 0.75, frost: true });
  await sleep(200);
  const glassy = await told(p);
  check(where("glassy"), glassy && glassy.whole === true, `switched to Glassy: all of the window frosted, as Glassy's terminals (${JSON.stringify(glassy)})`);
  await p.evaluate(TELL, { mode: "opaque", alpha: 1, frost: true });
  await sleep(200);
  const opaque = await told(p);
  const opaqueCard = await p.evaluate(() => getComputedStyle(document.querySelector(".composer")).backgroundColor);
  check(where("opaque"), opaque && Array.isArray(opaque.boxes) && opaque.boxes.length === 0, `switched to Opaque: nothing blurred (${JSON.stringify(opaque)})`);
  check(where("opaque"), alphaOf(opaqueCard) < 0.5, `and no dark ground: the box as everywhere else (${opaqueCard})`);
  check(where("transparent"), p.errors.length === 0, `no page errors (${p.errors.join(" | ").slice(0, 300)})`);
  await p.context().close();

  // ---- A desktop that can't be told (X11, another compositor): nothing sent, the ground kept.
  p = await newPage(browser, port, layout, { mode: "transparent", alpha: null, frost: false });
  await until(p, () => !!document.querySelector(".tcard[data-id]"));
  await sleep(500);
  const none = await p.evaluate(() => ({ said: window.__frost.length, card: getComputedStyle(document.querySelector(".tcard[data-id]")).backgroundColor }));
  check(where("no frost"), none.said === 0 && alphaOf(none.card) > 0.95, `nothing told, its cards on the dark ground all the same (${JSON.stringify(none)})`);
  await p.context().close();

  // ---- A browser (no desktop app): none of it.
  p = await newPage(browser, port, layout, null, { desktop: false });
  await until(p, () => !!document.querySelector(".tcard[data-id]"));
  await sleep(500);
  const browserSaw = await p.evaluate(() => ({ said: window.__frost.length, card: getComputedStyle(document.querySelector(".tcard[data-id]")).backgroundColor }));
  check(where("a browser"), browserSaw.said === 0 && Math.abs(alphaOf(browserSaw.card) - 0.98) > 0.005, `a browser: nothing told, its cards as they were (${JSON.stringify(browserSaw)})`);
  await p.context().close();
}

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("frost-view");
  const live = path.join(home, "state/amarchy/app/custom/omarchy-live");
  fs.mkdirSync(live, { recursive: true });
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    for (const [look, vars, mode] of [["dark", DARK, "dark"], ["light", LIGHT, "light"]]) {
      fs.writeFileSync(path.join(live, "theme.json"), JSON.stringify({
        name: "Omarchy (live)", mode, vars, terminal: {}, font: null, wallpaper: null, from: `a ${look} theme on ja`, omarchy: { theme: look, machine: "ja" } }));
      const r = await fetch(`http://127.0.0.1:${port}/api/look`, { method: "POST", headers: { "Content-Type": "application/json", Origin: `http://127.0.0.1:${port}` },
                                                                   body: JSON.stringify({ theme: "omarchy-live", wallpaper: "none" }) });
      if (!r.ok) throw new Error(`wearing Omarchy (live): ${r.status} ${await r.text()}`);
      for (const layout of ["phone", "wide"]) {
        if (ONLY && ONLY !== layout) continue;
        console.log(`${layout}, ${look}`);
        await run(browser, port, layout, look).catch((e) => check(`${layout}, ${look}`, false, `crashed: ${e.stack}`));
      }
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
