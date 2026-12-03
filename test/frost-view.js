// What floats on the desktop app's see-through window on Omarchy, readable
// over a busy wallpaper: the bubbles (an agent's and yours), the box you
// write in, every button, the cards, a reply's boxes, the menus. Each wears
// a darker ground of the terminal's background there (lighter on a light
// theme), nearly solid (app.css, --float-bg), hovered over the same ground;
// and the page tells the window where each one is (app/ui.js uiFrost), so
// the desktop blurs what's behind them alone (desktop/src/frost.rs), the
// rest of the window as see-through as before, the wallpaper sharp behind
// Claude's words. Every box with that ground in sight is told, inside its
// edges, once (a button in a card is the card's); one scrolled out of sight
// or under a sheet is not, a sheet is; told again as the chat scrolls, as a
// sheet comes, as the mode changes. Glassy: all of the window (as Glassy's
// terminals). Opaque: nothing, and no darker ground. A desktop that can't
// blur: nothing told, the darker ground kept. A browser: none of it. Phone
// and wide alike. Pictures: the page over a busy wallpaper as Hyprland would
// show it (faded 0.86, the boxes' backdrop blurred), next to what it was.
//
//   node test/frost-view.js          both layouts
//   node test/frost-view.js phone    one layout (phone | wide)
//
// Needs what test/today-view.js needs, and ImageMagick for the pictures
// (skipped without it). Exits 0 when every check passed.

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)
const { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures, CHATS, T, NOW } = require("./today-view.js");

const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "frost-view-"));
const ONLY = process.argv[2];
const MAGICK = ["magick", "convert"].find((t) => { try { execFileSync(t, ["-version"], { stdio: "ignore" }); return true; } catch (e) { return false; } });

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

// A color's alpha (rgba(), color(srgb ... / a), or none: 1), and its lightness (0 to 1).
const alphaOf = (c) => {
  if (!c || c === "transparent") return 0;
  const m = c.match(/\/\s*([\d.]+)\s*\)$/) || c.match(/^rgba\([^)]*,\s*([\d.]+)\)$/);
  return m ? Number(m[1]) : 1;
};

// In the page: the boxes painted with the floating ground (alpha .85 to
// just under 1: the panes are solid or as see-through as the window), in
// sight, and whether each is inside what the page told last.
const AUDIT = () => {
  const said = (window.__frost || []).slice(-1)[0] || null;
  const boxes = (said && said.boxes) || [];
  const inside = (x, y) => boxes.some(([bx, by, bw, bh]) => x >= bx - 0.6 && x <= bx + bw + 0.6 && y >= by - 0.6 && y <= by + bh + 0.6);
  const alpha = (c) => { const m = c.match(/\/\s*([\d.]+)\s*\)$/) || c.match(/^rgba\([^)]*,\s*([\d.]+)\)$/); return c === "transparent" ? 0 : m ? Number(m[1]) : 1; };
  const floating = [], missed = [];
  for (const el of document.querySelectorAll("body *")) {
    const a = alpha(getComputedStyle(el).backgroundColor);
    if (a < 0.85 || a >= 0.999) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const cx = Math.min(Math.max((r.left + r.right) / 2, 1), innerWidth - 1), cy = Math.min(Math.max((r.top + r.bottom) / 2, 1), innerHeight - 1);
    const hit = document.elementFromPoint(cx, cy);
    if (!hit || !(hit === el || el.contains(hit))) continue;      // (covered, or scrolled under a bar)
    const name = `${el.tagName.toLowerCase()}.${[...el.classList].join(".")}`;
    floating.push(name);
    if (!inside(cx, cy)) missed.push(name);
  }
  return { said, floating, missed, n: boxes.length };
};

async function told(p) { return p.evaluate(() => (window.__frost || []).slice(-1)[0] || null); }

// A chat opened from the board (its own: an agent's in bubbles, a coding one not).
async function open(p, id) {
  await p.evaluate((id) => boardOpen(id), id);
  const bubbles = id === "scout-scout";
  return until(p, (bubbles) => [...document.querySelectorAll(".chat")].some((c) => c.offsetParent && c.classList.contains("bubbles") === bubbles && c.querySelector(".msg")), bubbles);
}

async function back(p) {
  await p.evaluate(() => boardBack());
  await sleep(500);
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

// The page alone (no background of its own, as the see-through window's), and
// over a busy wallpaper as Hyprland would show it: what it told blurred
// behind, the window faded as Calcifer fades it on ja (0.86).
async function picture(p, name, wall, boxes, fade = 0.86) {
  const alone = path.join(SHOTS, `${name}-alone.png`);
  await p.screenshot({ path: alone, omitBackground: true });
  if (!MAGICK || !wall) return;
  const im = (args) => execFileSync(MAGICK, args);
  const size = execFileSync(MAGICK === "magick" ? "magick" : "identify", MAGICK === "magick" ? ["identify", "-format", "%wx%h", alone] : ["-format", "%wx%h", alone]).toString().trim();
  const [w, h] = size.split("x").map(Number);
  const scale = w / (await p.evaluate(() => innerWidth));
  const crisp = path.join(SHOTS, `${name}-wall.png`), blurred = path.join(SHOTS, `${name}-wall-blur.png`), mask = path.join(SHOTS, `${name}-mask.png`);
  im([wall, "-resize", `${size}^`, "-gravity", "center", "-extent", size, crisp]);
  im([crisp, "-blur", "0x10", "-modulate", "75", blurred]);       // (Hyprland's: size 4, 2 passes, brightness 0.75)
  const draw = boxes.flatMap(([x, y, bw, bh]) => ["-draw", `rectangle ${Math.round(x * scale)},${Math.round(y * scale)},${Math.round((x + bw) * scale)},${Math.round((y + bh) * scale)}`]);
  im(["-size", size, "xc:black", "-fill", "white", ...draw, mask]);
  const back = path.join(SHOTS, `${name}-backdrop.png`);
  im([crisp, blurred, mask, "-composite", back]);
  // The window faded as a whole (text too), over that.
  im([back, "(", alone, "-alpha", "on", "-channel", "A", "-evaluate", "multiply", String(fade), "+channel", ")", "-composite", path.join(SHOTS, `${name}.png`)]);
  // And as it was: the same page with no darker ground, nothing blurred.
  return { w, h };
}

async function run(browser, port, layout, wall, look) {
  const where = (m) => `${layout}, ${look}, ${m}`;

  // ---- Transparent (Omarchy's default; ja's): the boxes' darker ground, frosted behind.
  let p = await newPage(browser, port, layout, { mode: "transparent", alpha: null, frost: true });
  await until(p, () => !!document.querySelector(".tcard[data-id]"));
  await sleep(300);
  const tok = await p.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    const probe = document.createElement("div"); document.body.append(probe);
    const bg = (v) => { probe.style.background = `var(${v})`; return getComputedStyle(probe).backgroundColor; };
    const out = { float: bg("--float-bg"), term: bg("--term-background"), card: getComputedStyle(document.querySelector(".tcard[data-id]")).backgroundColor,
                  hover: bg("--control-hover"), scheme: s.colorScheme };
    probe.remove();
    return out;
  });
  const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, b] = c.startsWith("color(") ? m.slice(0, 3).map((x) => x * 255) : m.slice(0, 3); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
  check(where("transparent"), Math.abs(alphaOf(tok.float) - 0.92) < 0.01 && alphaOf(tok.card) > 0.9, `a card on the floating ground: nearly solid (${tok.card})`);
  check(where("transparent"), look === "dark" ? lum(tok.float) < lum(tok.term) - 0.01 : lum(tok.float) > lum(tok.term) + 0.01,
        `${look === "dark" ? "darker" : "lighter"} than the window's own ground, so it stands off it (${tok.float} on ${tok.term})`);
  check(where("transparent"), alphaOf(tok.hover) > 0.9, `hovered, over the same ground, not the page through it (${tok.hover})`);

  // The board: every card, the tabs, the search, the buttons told; nothing else.
  await until(p, () => (window.__frost || []).length > 0);
  await sleep(300);
  let a = await p.evaluate(AUDIT);
  check(where("transparent, the board"), a.n > 0 && a.floating.length > 0 && a.missed.length === 0,
        `every box on the floating ground in sight is told (${a.floating.length} of them in ${a.n} boxes${a.missed.length ? `; missed: ${[...new Set(a.missed)].join(", ")}` : ""})`);
  const boardSaid = a.said;
  const once = await p.evaluate(() => {
    const said = window.__frost.slice(-1)[0].boxes;
    const card = [...document.querySelectorAll(".tcard[data-id]")].find((c) => c.querySelector(".tbtn") && c.getBoundingClientRect().top >= 0 && c.getBoundingClientRect().bottom <= innerHeight);
    if (!card) return null;
    const b = card.querySelector(".tbtn").getBoundingClientRect(), r = card.getBoundingClientRect();
    const has = (q) => said.some(([x, y, w, h]) => Math.abs(x - q.left) < 1 && Math.abs(y - q.top) < 1 && Math.abs(w - q.width) < 1 && Math.abs(h - q.height) < 1);
    return { card: has(r), button: has(b) };
  });
  check(where("transparent, the board"), !once || (once.card && !once.button), `a card told once, its buttons as part of it (${JSON.stringify(once)})`);
  await p.screenshot({ path: path.join(SHOTS, `${layout}-${look}-board-page.png`) });
  if (look === "dark") await picture(p, `${layout}-${look}-board`, wall, boardSaid.boxes);

  // An agent's chat: its bubbles and yours, the day, the box you write in.
  check(where("transparent, an agent's chat"), await open(p, "scout-scout"), "its chat open");
  await until(p, () => !!document.querySelector(".chat.bubbles .msg.claude"));
  await sleep(500);
  a = await p.evaluate(AUDIT);
  const kinds = await p.evaluate(() => {
    const said = window.__frost.slice(-1)[0].boxes;
    const told = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
      return said.some(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y >= by && y <= by + bh); };
    const seen = (els) => [...els].filter((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.height > 0; });
    const them = seen(document.querySelectorAll(".chat.bubbles .chat-conv > .msg.claude")), you = seen(document.querySelectorAll(".chat.bubbles .msg.user .bubble"));
    return { them: them.length, you: you.length, themTold: them.every(told), youTold: you.every(told), composer: told(document.querySelector(".composer")),
             themBg: them[0] ? getComputedStyle(them[0]).backgroundColor : "", youBg: you[0] ? getComputedStyle(you[0]).backgroundColor : "" };
  });
  check(where("transparent, an agent's chat"), kinds.them > 0 && kinds.you > 0 && kinds.themTold && kinds.youTold && kinds.composer,
        `its bubbles, yours and the box you write in, each told (${JSON.stringify(kinds)})`);
  check(where("transparent, an agent's chat"), alphaOf(kinds.themBg) > 0.9 && alphaOf(kinds.youBg) > 0.9, `its bubbles and yours on the floating ground (${kinds.themBg} | ${kinds.youBg})`);
  check(where("transparent, an agent's chat"), a.missed.length === 0, `nothing on the floating ground left out (${a.floating.length}${a.missed.length ? `; missed: ${[...new Set(a.missed)].join(", ")}` : ""})`);
  if (look === "dark") await picture(p, `${layout}-${look}-agent`, wall, a.said.boxes);

  // Scrolled: told again, where they are now; what went out of sight, not.
  const before = await told(p);
  const moved = await p.evaluate(async () => {
    const s = [...document.querySelectorAll(".chat-scroll")].find((x) => x.offsetParent);
    const top = s.scrollTop;
    s.scrollTop = Math.max(0, top - 220);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return top - s.scrollTop;
  });
  await sleep(200);
  const after = await told(p);
  a = await p.evaluate(AUDIT);
  check(where("transparent, scrolled"), moved > 50 && JSON.stringify(after) !== JSON.stringify(before) && a.missed.length === 0,
        `scrolled ${moved}px: told again, every box where it is now (${a.n} boxes${a.missed.length ? `; missed ${a.missed.join(", ")}` : ""})`);
  // What the chat scrolls is cut at its edges: a box whose middle is in it stays in it.
  const clipped = await p.evaluate(() => {
    const s = [...document.querySelectorAll(".chat-scroll")].find((x) => x.offsetParent).getBoundingClientRect();
    const inS = ([x, y, w, h]) => x + w / 2 > s.left && x + w / 2 < s.right && y + h / 2 > s.top && y + h / 2 < s.bottom;
    const boxes = window.__frost.slice(-1)[0].boxes.filter(inS);
    return { in: boxes.length, past: boxes.filter(([x, y, w, h]) => y < s.top - 1 || y + h > s.bottom + 1).length };
  });
  check(where("transparent, scrolled"), clipped.in > 0 && clipped.past === 0, `none past the chat's edges: cut at them (${JSON.stringify(clipped)})`);

  // A sheet over it: the sheet told, what it covers not.
  await p.evaluate(() => openLook());
  await until(p, () => !!document.querySelector(".sheet"));
  await sleep(400);
  const sheet = await p.evaluate(() => {
    const said = window.__frost.slice(-1)[0].boxes, r = document.querySelector(".sheet").getBoundingClientRect();
    const covered = [...document.querySelectorAll(".chat.bubbles .chat-conv > .msg.claude")].filter((m) => {
      const q = m.getBoundingClientRect(); const x = (q.left + q.right) / 2, y = (q.top + q.bottom) / 2;
      const top = document.elementFromPoint(x, y); return q.height > 0 && y > 0 && y < innerHeight && top && !m.contains(top);
    });
    const told = (q) => said.some(([x, y, w, h]) => Math.abs(x - Math.max(q.left, 0)) < 1.5 && Math.abs(y - Math.max(q.top, 0)) < 1.5);
    const inSaid = (q) => { const x = (q.left + q.right) / 2, y = (q.top + q.bottom) / 2; return said.some(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y >= by && y <= by + bh); };
    return { sheet: told(r), covered: covered.length, coveredTold: covered.filter((m) => {
      const q = m.getBoundingClientRect(); return said.some(([x, y, w, h]) => Math.abs(x - q.left) < 1 && Math.abs(y - q.top) < 1 && Math.abs(w - q.width) < 1); }).length };
  });
  check(where("transparent, a sheet"), sheet.sheet && sheet.coveredTold === 0, `the sheet told, the bubbles under its shade not (${JSON.stringify(sheet)})`);
  await p.evaluate(() => closeSheets());
  await sleep(300);
  await back(p);

  // A coding chat: Claude's words on the page, its sharp backdrop behind them; a reply's boxes frosted.
  check(where("transparent, a coding chat"), await open(p, "proj-fresh"), "its chat open");
  await until(p, () => !!document.querySelector(".chat .msg.claude .ufolds, .chat .msg.claude .brief"));
  await sleep(500);
  a = await p.evaluate(AUDIT);
  const words = await p.evaluate(async () => {
    const s = [...document.querySelectorAll(".chat-scroll")].find((x) => x.offsetParent);
    s.scrollTop = 0;
    await new Promise((r) => setTimeout(r, 250));
    const said = window.__frost.slice(-1)[0].boxes;
    const p = [...document.querySelectorAll(".chat .msg.claude p")].find((x) => { const r = x.getBoundingClientRect(); return !x.closest(".brief, .ufolds, .artifacts") && r.top > 0 && r.bottom < innerHeight; });
    if (!p) return null;
    const r = p.getBoundingClientRect(), x = r.left + 20, y = (r.top + r.bottom) / 2;
    return { told: said.some(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y >= by && y <= by + bh), at: [Math.round(x), Math.round(y)] };
  });
  check(where("transparent, a coding chat"), a.missed.length === 0 && a.floating.length > 3, `a reply's briefing, sections, blocks, your bubble and the box all told (${a.floating.length}${a.missed.length ? `; missed ${[...new Set(a.missed)].join(", ")}` : ""})`);
  check(where("transparent, a coding chat"), words && !words.told, `Claude's words on the page: not frosted, the wallpaper sharp behind them (${JSON.stringify(words)})`);
  if (look === "dark") await picture(p, `${layout}-${look}-work`, wall, a.said.boxes);

  // ---- The mode changed live (Omarchy switched it): Glassy, all of it; Opaque, nothing.
  await p.evaluate(TELL, { mode: "glassy", alpha: 0.75, frost: true });
  await sleep(200);
  const glassy = await told(p);
  check(where("glassy"), glassy && glassy.whole === true, `switched to Glassy: all of the window frosted, as Glassy's terminals (${JSON.stringify(glassy)})`);
  const glassyCard = await p.evaluate(() => { const c = document.querySelector(".composer"); return c ? getComputedStyle(c).backgroundColor : ""; });
  check(where("glassy"), alphaOf(glassyCard) > 0.9, `the box you write in still on its ground over the 75% pane (${glassyCard})`);
  await p.evaluate(TELL, { mode: "opaque", alpha: 1, frost: true });
  await sleep(200);
  const opaque = await told(p);
  const opaqueCard = await p.evaluate(() => getComputedStyle(document.querySelector(".composer")).backgroundColor);
  check(where("opaque"), opaque && Array.isArray(opaque.boxes) && opaque.boxes.length === 0, `switched to Opaque: nothing frosted (${JSON.stringify(opaque)})`);
  check(where("opaque"), alphaOf(opaqueCard) < 0.5, `and no darker ground: the box as everywhere else (${opaqueCard})`);
  await p.evaluate(TELL, { mode: "transparent", alpha: null, frost: true });
  await sleep(300);
  const againT = await told(p);
  check(where("transparent again"), againT && againT.boxes && againT.boxes.length > 0, `back to Transparent: its boxes told again (${againT && againT.boxes && againT.boxes.length})`);
  check(where("transparent"), p.errors.length === 0, `no page errors (${p.errors.join(" | ").slice(0, 300)})`);
  await p.context().close();

  // ---- A desktop that can't blur (X11, another compositor): nothing told, the ground kept.
  p = await newPage(browser, port, layout, { mode: "transparent", alpha: null, frost: false });
  await until(p, () => !!document.querySelector(".tcard[data-id]"));
  await sleep(500);
  const none = await p.evaluate(() => ({ said: window.__frost.length, card: getComputedStyle(document.querySelector(".tcard[data-id]")).backgroundColor }));
  check(where("no frost"), none.said === 0 && alphaOf(none.card) > 0.9, `nothing told, its cards on the darker ground all the same (${JSON.stringify(none)})`);
  await p.context().close();

  // ---- A browser (no desktop app): none of it.
  p = await newPage(browser, port, layout, null, { desktop: false });
  await until(p, () => !!document.querySelector(".tcard[data-id]"));
  await sleep(500);
  const browserSaw = await p.evaluate(() => ({ said: window.__frost.length, card: getComputedStyle(document.querySelector(".tcard[data-id]")).backgroundColor }));
  check(where("a browser"), browserSaw.said === 0 && alphaOf(browserSaw.card) !== 0.92, `a browser: nothing told, its cards as they were (${JSON.stringify(browserSaw)})`);
  await p.context().close();
}

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("frost-view");
  const live = path.join(home, "state/amarchy/app/custom/omarchy-live");
  fs.mkdirSync(live, { recursive: true });
  // A busy wallpaper: dark line art, as Mechanoonna's.
  const wall = path.join(home, "wall.png");
  if (MAGICK) {
    const lines = [];
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 420; i++) lines.push("-draw", `line ${Math.round(rnd() * 1400)},${Math.round(rnd() * 900)} ${Math.round(rnd() * 1400)},${Math.round(rnd() * 900)}`);
    execFileSync(MAGICK, ["-size", "1400x900", "gradient:#3b3f4a-#1d1f26", "-stroke", "#e8e1cf", "-strokewidth", "2", ...lines,
                          "-stroke", "#c8553d", "-strokewidth", "3", "-fill", "none", "-draw", "circle 400,300 400,120", "-draw", "circle 1000,600 1000,380", wall]);
  }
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
        await run(browser, port, layout, MAGICK ? wall : null, look).catch((e) => check(`${layout}, ${look}`, false, `crashed: ${e.stack}`));
      }
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
