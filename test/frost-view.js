// The frost behind what floats on the desktop app's see-through window on
// Omarchy (Transparent), drawn by the page itself (app/ui.js uiBackdrop):
// the window gives it the wallpaper, blurred, and where it is on the screen
// (desktop/src/backdrop.rs: amarchyDeskWall, amarchyDeskAt); a layer under
// everything shows that copy where the wallpaper is, only inside the boxes
// (the bubbles, the box you write in, buttons with a box, cards, a reply's
// boxes), each once, round corners and all, not behind a bare icon, Claude's
// words or what a sheet covers; again as the chat scrolls and the window
// moves. The boxes keep their own colors, a little see-through; the panes
// paint nothing. Glassy (Hyprland frosts it all: the page tells the window,
// uiFrost) and Opaque: no layer. A browser: none of it. Phone and wide, a
// dark theme and a light one; screenshots (the page as drawn, its layer in).
//
//   node test/frost-view.js          both layouts
//   node test/frost-view.js phone    one layout (phone | wide)
//
// Needs what test/today-view.js needs, and ImageMagick (the wallpaper).
// Exits 0 when every check passed.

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

// The window telling where it is and the wallpaper (backdrop.rs tell).
const WALL = ({ src, x, y }) => {
  window.amarchyDeskWall = Object.freeze({ src, w: screen.width, h: screen.height });
  window.amarchyDeskAt = Object.freeze({ x, y, w: innerWidth + x, h: innerHeight + y });
};

// What the layer shows: its clip's boxes [x, y, w, h], and whether a point is inside one.
const LAYER = () => {
  const l = document.querySelector(".ui-backdrop");
  if (!l) return null;
  const clip = l.style.clipPath || "";
  const n = "\\s*([\\d.-]+)", sep = "[\\s,]*";
  const boxes = [...clip.matchAll(new RegExp(`M${n}${sep}${n}\\s*h${n}\\s*v${n}`, "g"))].map((m) => m.slice(1, 5).map(Number));
  const round = [...clip.matchAll(new RegExp(`M${n}${sep}${n}\\s*h${n}\\s*a${n}${sep}[\\d.-]+${sep}0${sep}0${sep}1${sep}[\\d.-]+${sep}[\\d.-]+\\s*v${n}`, "g"))]
    .map((m) => { const [x, y, w, r, v] = m.slice(1, 6).map(Number); return [x - r, y, w + 2 * r, v + 2 * r]; });
  return { boxes: boxes.concat(round), bg: l.style.backgroundImage.includes("url(\"data:image") ? "url(\"data:image" : l.style.backgroundImage.slice(0, 80), pos: l.style.backgroundPosition, on: document.documentElement.classList.contains("frost-backdrop") };
};
const inside = (boxes, el) => { if (!el) return false; const r = el.getBoundingClientRect(); const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
  return boxes.some(([bx, by, bw, bh]) => x >= bx - 1 && x <= bx + bw + 1 && y >= by - 1 && y <= by + bh + 1); };

async function run(browser, port, layout, look, src) {
  const where = (m) => `${layout}, ${look}, ${m}`;
  const layer = (p) => p.evaluate(LAYER);
  const told = async (p, sel) => p.evaluate(({ sel, LAYER_SRC }) => {
    const l = eval(LAYER_SRC)(); const el = [...document.querySelectorAll(sel)].find((e) => e.offsetParent && e.getBoundingClientRect().top >= 0 && e.getBoundingClientRect().bottom <= innerHeight);
    if (!l || !el) return null; const r = el.getBoundingClientRect(); const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
    return l.boxes.some(([bx, by, bw, bh]) => x >= bx - 1 && x <= bx + bw + 1 && y >= by - 1 && y <= by + bh + 1);
  }, { sel, LAYER_SRC: `(${LAYER})` });

  // ---- Transparent: the layer, behind the boxes only.
  let p = await newPage(browser, port, layout, { mode: "transparent", alpha: null, frost: true });
  await p.evaluate(WALL, { src, x: 40, y: 30 });
  await p.evaluate(() => uiBackdropSoon(true));
  await until(p, () => !!document.querySelector(".tcard[data-id]") && !!document.querySelector(".ui-backdrop"));
  await sleep(500);
  let l = await layer(p);
  check(where("the board"), l && l.on && l.boxes.length > 2 && /url\("data:image/.test(l.bg) && l.pos.includes("-40px -30px"),
        `a layer of the wallpaper's copy, placed where the wallpaper is behind the window, shown in ${l && l.boxes.length} boxes (${l && l.pos})`);
  check(where("the board"), await told(p, ".tcard[data-id]") && await told(p, ".searchbox"), "behind the cards and the search box");
  const bare = await p.evaluate(({ LAYER_SRC }) => { const l = eval(LAYER_SRC)(); const icon = [...document.querySelectorAll(".ui-tool")].find((e) => e.offsetParent);
    if (!icon) return null; const r = icon.getBoundingClientRect(); return l.boxes.some(([x, y, w, h]) => r.left + r.width / 2 > x && r.left + r.width / 2 < x + w && r.top + r.height / 2 > y && r.top + r.height / 2 < y + h); }, { LAYER_SRC: `(${LAYER})` });
  check(where("the board"), bare !== true, `not behind a bare icon of the bar (${bare})`);
  const grounds = await p.evaluate(() => [getComputedStyle(document.querySelector(".tcard[data-id]")).backgroundColor,
    getComputedStyle(document.querySelector(".tasks-board") || document.querySelector("#root")).backgroundColor,
    getComputedStyle(document.body, "::before").backgroundColor, getComputedStyle(document.body).color,
    (() => { const d = document.createElement("div"); d.style.color = "var(--term-foreground)"; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; })()]);
  check(where("the board"), alphaOf(grounds[0]) > 0.2 && alphaOf(grounds[0]) < 0.6 && alphaOf(grounds[1]) === 0,
        `a card in its own color, a little see-through; the pane paints nothing (${grounds.slice(0, 2).join(" | ")})`);
  check(where("the board"), Math.abs(alphaOf(grounds[2]) - 0.8) < 0.01 && grounds[3] === grounds[4],
        `see-through by itself, as a terminal: its ground at 0.8, the text the terminal's own color, solid (${grounds.slice(2).join(" | ")})`);
  await p.screenshot({ path: path.join(SHOTS, `${layout}-${look}-board.png`) });

  // An agent's chat: its bubbles, yours, the box you write in.
  check(where("an agent's chat"), await open(p, "scout-scout"), "its chat open");
  await sleep(600);
  check(where("an agent's chat"), await told(p, ".chat.bubbles .chat-conv > .msg.claude") && await told(p, ".chat.bubbles .msg.user .bubble") && await told(p, ".composer"),
        "behind its bubbles, yours and the box you write in");
  await p.screenshot({ path: path.join(SHOTS, `${layout}-${look}-agent.png`) });
  // Scrolled: where they are now.
  const before = (await layer(p)).boxes.map((b) => b.join()).join(";");
  await p.evaluate(async () => { const s = [...document.querySelectorAll(".chat-scroll")].find((x) => x.offsetParent); s.scrollTop = Math.max(0, s.scrollTop - 200);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
  await sleep(300);
  const after = (await layer(p)).boxes.map((b) => b.join()).join(";");
  check(where("scrolled"), before !== after && await told(p, ".chat.bubbles .chat-conv > .msg.claude"), "scrolled: the frost where the bubbles are now");
  // The window moved on its screen: the copy moves with it.
  await p.evaluate(WALL, { src, x: 300, y: 10 });
  await p.evaluate(() => uiBackdropSoon());
  await sleep(200);
  check(where("moved"), (await layer(p)).pos.includes("-300px -10px"), `the window moved: the copy placed again (${(await layer(p)).pos})`);
  await p.evaluate(() => boardBack());
  await sleep(400);
  check(where("a coding chat"), await open(p, "proj-fresh"), "its chat open");
  await sleep(600);
  check(where("a coding chat"), await told(p, ".brief") && await told(p, ".composer"), "behind a reply's briefing and the box you write in");
  const words = await p.evaluate(({ LAYER_SRC }) => { const l = eval(LAYER_SRC)(); const s = [...document.querySelectorAll(".chat-scroll")].find((x) => x.offsetParent);
    const para = [...document.querySelectorAll(".chat .msg.claude p")].find((x) => !x.closest(".brief, .ufolds, .artifacts") && x.getBoundingClientRect().top > 60 && x.getBoundingClientRect().bottom < innerHeight - 100);
    if (!para) return null; const r = para.getBoundingClientRect(); const x = r.left + 20, y = (r.top + r.bottom) / 2;
    return l.boxes.some(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y >= by && y <= by + bh); }, { LAYER_SRC: `(${LAYER})` });
  check(where("a coding chat"), words !== true, `not behind Claude's words on the page (${words})`);
  await p.screenshot({ path: path.join(SHOTS, `${layout}-${look}-work.png`) });

  // ---- Glassy (Hyprland frosts all of it) and Opaque: no layer; Transparent again: back.
  await p.evaluate(TELL, { mode: "glassy", alpha: 0.75, frost: true });
  await sleep(200);
  check(where("glassy"), !(await layer(p)) && !(await p.evaluate(() => document.documentElement.classList.contains("frost-backdrop"))), "Glassy: no layer (Hyprland frosts it all)");
  await p.evaluate(TELL, { mode: "opaque", alpha: 1, frost: true });
  await sleep(200);
  check(where("opaque"), !(await layer(p)), "Opaque: no layer");
  await p.evaluate(TELL, { mode: "transparent", alpha: null, frost: true });
  await sleep(300);
  check(where("transparent again"), !!(await layer(p)), "back to Transparent: the layer again");
  check(where("transparent"), p.errors.length === 0, `no page errors (${p.errors.join(" | ").slice(0, 300)})`);
  await p.context().close();

  // ---- A browser (no desktop app): none of it.
  p = await newPage(browser, port, layout, null, { desktop: false });
  await until(p, () => !!document.querySelector(".tcard[data-id]"));
  await sleep(500);
  check(where("a browser"), !(await layer(p)), "a browser: no layer");
  await p.context().close();
}

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("frost-view");
  const live = path.join(home, "state/amarchy/app/custom/omarchy-live");
  fs.mkdirSync(live, { recursive: true });
  // A busy wallpaper, blurred, as backdrop.rs makes it (dark line art, as Mechanoonna's).
  const lines = [];
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 300; i++) lines.push("-draw", `line ${Math.round(rnd() * 1440)},${Math.round(rnd() * 900)} ${Math.round(rnd() * 1440)},${Math.round(rnd() * 900)}`);
  const jpeg = require("child_process").execFileSync("magick", ["-size", "1440x900", "gradient:#3b3f4a-#1d1f26", "-stroke", "#e8e1cf", "-strokewidth", "2", ...lines,
    "-stroke", "#c8553d", "-strokewidth", "6", "-fill", "none", "-draw", "circle 400,300 400,120", "-resize", "10%", "-resize", "1000%", "-modulate", "75", "jpeg:-"]);
  const src = `data:image/jpeg;base64,${jpeg.toString("base64")}`;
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
        await run(browser, port, layout, look, src).catch((e) => check(`${layout}, ${look}`, false, `crashed: ${e.stack}`));
      }
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
