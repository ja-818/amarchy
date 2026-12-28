// amarchy on your phone: the sessions of the host it's served from (`amarchy
// app`), each one's conversation, what you send it, and its questions as
// buttons. No libraries, no build: the server sends these files as they are.
"use strict";

const root = document.getElementById("root");
const app = { view: null, key: "", user: "", online: true, list: null, session: null, failed: "",
              query: "", organize: null, tab: "today" };     // tab: the phone's home, Today or Chats (today.js)
// running: its turn ended, but something it started still runs (a test run,
// a helper): Claude goes on when that ends (bin/amarchy session_view).
// interrupted: its turn was cut off before it finished (the machine ran out
// of memory, Claude crashed): idle, but not done.
const STATUS = { waiting: "Needs your answer", working: "Working", running: "Running", done: "Done", idle: "Ready", asleep: "Asleep",
                 interrupted: "Interrupted" };
const PRIORITY = { high: "Pinned", normal: "Now", low: "For later" };
const SPINNER_FRAMES = 10;        // drawn in ui.css, a rule each
// Every icon is a drawing (ICONS): it never waits on a font. A Nerd Font's
// glyph is blank, or an empty box, until the font has come, and for good if
// it doesn't (a pinned chat's flag was a box until then). Plain marks only
// for a name with no drawing.
const PLAIN = { waiting: "●", idle: "✓", done: "✔", asleep: "☾", interrupted: "!", high: "▲", low: "▼", check: "✓", close: "✕",
                project: "▤", status: "●", newest: "↓", oldest: "↑", up: "▲", under: "▼", order: "⇅", clock: "◷", next: "›" };
const ICONS = {
  // A machine's icons (machines.js MACHINE_ICONS): its own, picked in Settings → Machines.
  machine: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="12" rx="1.5"/><path d="M9 20h6M12 16.5V20"/></svg>',
  "m-desktop": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="12" rx="1.5"/><path d="M9 20h6M12 16.5V20"/></svg>',
  "m-server": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4" width="17" height="7" rx="1.5"/><rect x="3.5" y="13" width="17" height="7" rx="1.5"/><path d="M7.5 7.5h.01M7.5 16.5h.01M11 7.5h6M11 16.5h6"/></svg>',
  "m-laptop": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M2.5 19h19"/></svg>',
  "m-cloud": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 19h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.6 10.1 4.5 4.5 0 0 0 7.5 19z"/></svg>',
  "m-tower": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="10" height="18" rx="1.5"/><path d="M10 7h4M10 10h4M12 17h.01"/></svg>',
  "m-mini": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="8.5" width="17" height="7" rx="2.5"/><path d="M7.5 12h.01M15 12h2"/></svg>',
  interrupted: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  enter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19 5v6a3 3 0 0 1-3 3H6M10 10l-4 4 4 4"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>',
  organize: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 6h16M4 12h10M4 18h6"/></svg>',
  board: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="7" rx="1"/></svg>',      // an agent's board: its columns
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  brand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><path d="M8.2 16.8 12 7l3.8 9.8M9.6 13.4h4.8"/></svg>',
  keys: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14.5h8"/></svg>',
  image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/></svg>',
  file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
  paste: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h4"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3"/></svg>',
  // A board's card (boards.js): Comment (to its agent) and Edit (in place).
  comment: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 0 1-11.8 7L4 20l1.1-4A8 8 0 1 1 20 12z"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
  select: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 12h9M4 17h12"/><path d="M18 10v10M16 10h4M16 20h4"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>',
  preview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  medal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3l-3 6M16 3l3 6M9 3h6"/><circle cx="12" cy="15" r="6"/><path d="M12 12.5l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z" fill="currentColor" stroke-width="1"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 2L4 13.5h6.5L9.5 22 20 9.5h-6.5z"/></svg>',
  tour: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l5.5-3.5z" fill="currentColor"/></svg>',
  flame: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c.6 3.2 2.4 4.9 4 6.6 1.6 1.7 3 3.5 3 6.1A7 7 0 0 1 5 15.2c0-2.3 1-4.2 2.6-5.6.2 1.7.9 2.9 2.2 3.6-.5-3.9.6-7.6 2.2-10.7z"/></svg>',
  high: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4"/><path d="M6 4h12l-3 4.5 3 4.5H6z" fill="currentColor"/></svg>',
  low: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  under: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  asleep: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
  project: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  status: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  waiting: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="6"/></svg>',
  idle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  done: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></svg>',
  newest: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v13M6 11l6 6 6-6M5 20h14"/></svg>',
  oldest: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V7M6 13l6-6 6 6M5 4h14"/></svg>',
  order: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4"/></svg>',
  revive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
};

// ---- small helpers

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v;      // not an attribute: the page's CSP allows no inline styles
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false)
    el.append(kid instanceof Node ? kid : String(kid));
  return el;
}

// A project as a person reads it: "houston-os" is "Houston Os". The repo's own
// name stays what the CLI, paths, branches and the server use.
function projectName(repo) {
  return String(repo || "").split(/[-_]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
}

// An icon: its drawing, else a plain mark.
function glyph(name, cls) {
  const el = h("span", { class: `glyph${cls ? ` ${cls}` : ""}`, "aria-hidden": "true" });
  // A drawing: it never waits on a font (ICONS).
  if (ICONS[name]) el.innerHTML = ICONS[name];
  else el.textContent = PLAIN[name] || "";
  return el;
}

// A session's state, in its fixed slot: the spinner while it works, a filled
// check in the accent when it finished and you haven't opened it yet.
function stateIcon(s) {
  const st = doneOf(s);
  if (st === "working" || st === "running") return h("span", { class: `state working spin${st === "running" ? " running" : ""}`, title: STATUS[st], "data-f": spin.frame });
  const el = glyph(st, `state ${st}`);
  el.title = STATUS[st];
  return el;
}

// Every spinner (class spin) turns together. They're found as the page has
// them (a live list, not a search of the page every tick), and each turns in
// a box of its own size, so a tick lays out nothing around it.
// Whatever else moves for as long as it's on screen (class beat: three dots
// while it types, the dot beating in a board card's Answered, what runs in the background, a
// streak at risk) moves with them, a step every other tick (its data-b, one
// of BEAT_FRAMES, drawn in CSS): the page draws at most eleven frames a
// second for all of them at once. A CSS animation that never ends draws
// every frame the screen shows, 120 a second on a 120 Hz screen: without a
// GPU (a computer whose driver isn't there yet) that's a core, and every key
// you press waits in line behind its frames.
// In the desktop app on a computer with no GPU to draw with (amarchyDesktop.gpu
// false: each frame tens of milliseconds of a core there), the spinners step
// every other tick too, with the beat: half the frames.
const BEAT_FRAMES = 6;
const spin = { frame: 0, beat: 0, ticks: 0, all: document.getElementsByClassName("spin"), beats: document.getElementsByClassName("beat"),
               every: window.amarchyDesktop && window.amarchyDesktop.gpu === false ? 2 : 1 };
setInterval(() => {
  if (document.visibilityState !== "visible" || (!spin.all.length && !spin.beats.length)) return;
  spin.ticks++;
  if (spin.ticks % spin.every === 0) {
    spin.frame = (spin.frame + 1) % SPINNER_FRAMES;
    for (const el of spin.all) el.setAttribute("data-f", spin.frame);
  }
  if (spin.ticks % 2) return;
  spin.beat = (spin.ticks / 2) % BEAT_FRAMES;
  for (const el of spin.beats) el.setAttribute("data-b", spin.beat);
}, 90);

function spinner() {
  return h("span", { class: "spinner spin", "aria-hidden": "true", "data-f": spin.frame });
}

// Something that moves with the beat (above), made at the step it's on now:
// a redraw that makes it again finds it the same (uiPatch keeps the old one).
function beat(cls, attrs = {}, ...kids) {
  return h("span", { ...attrs, class: `${cls} beat`, "data-b": spin.beat }, ...kids);
}

// What a session is about, the keyword before ": " in bold.
function taskText(task, cls) {
  const el = h("div", { class: `task${cls ? ` ${cls}` : ""}` });
  const i = task.indexOf(": ");
  if (i > 0) el.append(h("b", {}, task.slice(0, i + 1)), " ", task.slice(i + 2));
  else el.append(h("b", {}, task));
  return el;
}

// The look picked (theme.css: the theme, its font, the wallpaper), again
// whenever it changes, on every device; the status bar in its background.
// One stylesheet link, whose href moves to the new look: the browser wears
// the old look until the new theme.css has loaded (no unstyled flash), and a
// quick run of picks can't leave an older sheet in the page to win.
function wearLook(look) {
  const link = document.getElementById("look");
  const stamp = look ? `${look.look || ""}${look.font || ""}` : "";
  if (!link || !stamp) return paintBars();
  if (!link.dataset.stamp) link.dataset.stamp = stamp;     // the page came with this one
  else if (link.dataset.stamp !== stamp) {
    const v = `${(look.look || "").slice(0, 12)}${(look.font || "").slice(0, 12)}`;
    link.dataset.stamp = stamp;
    if (!link.dataset.loads) {
      link.dataset.loads = "1";
      link.addEventListener("load", lookLoaded);
      // A look that didn't come (the network blipped): asked for again, a moment on.
      link.addEventListener("error", () => setTimeout(() => link.setAttribute("href", link.dataset.want), 2000));
    }
    link.dataset.want = `theme.css?v=${v}`;
    link.setAttribute("href", link.dataset.want);
  }
  paintBars();
}

// The new look's sheet is in: the status bar, and the terminals (which
// measure the font, so it's loaded before they do, or a moment's wait).
async function lookLoaded() {
  paintBars();
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font").trim();
  if (family && document.fonts) await Promise.race([
    Promise.all([document.fonts.load(`16px ${family}`), document.fonts.load(`bold 16px ${family}`)]).catch(() => {}),
    new Promise((ok) => setTimeout(ok, 3000))]);
  restyleTerminals();
}

// The real terminals wear it too (desk.js's, the phone's).
function restyleTerminals() {
  if (app.desk) deskRestyle();
  if (app.session && app.session.pane) app.session.pane.restyle();
}

function paintBars() {
  const bg = getComputedStyle(document.documentElement).getPropertyValue("--surface").trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", bg));
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// keepalive: it goes even if the page is put away meanwhile (a link opened on the phone).
async function api(path, body, { keepalive = false } = {}) {
  let res;
  try {
    res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" },
                              body: JSON.stringify(body || {}), ...(keepalive ? { keepalive: true } : {}) });
  } catch (e) {
    throw new Error("Can't reach Amarchy");
  }
  let data = {};
  try { data = await res.json(); } catch (e) { /* no body */ }
  if (!res.ok) throw Object.assign(new Error(data.error || `It didn't work (${res.status})`), { status: res.status, data });
  return data;
}

// ---- machines: every machine's chats on one board
//
// A chat lives on its machine (docs/plan-omarchy-and-machines.md): this
// app's server has its own chats and every paired machine's, each with its
// machine. The app knows a chat by its key: its id for this machine's (so
// what was kept before, a draft, a terminal's tab, keeps working), and
// <machine>:<id> for another's. Everything for a chat goes through chatPath:
// /api/session/<id>/… here, the same through this server for another
// machine's (/api/m/<machine>/api/session/<id>/…).

function machineHere() { return (app.view && app.view.machine) || ""; }

// A key's machine ("" for this one) and its id there.
function keyParts(key) {
  const k = String(key || ""), i = k.indexOf(":");
  if (i < 0) return { machine: "", id: k };
  const machine = k.slice(0, i);
  return { machine: machine === machineHere() ? "" : machine, id: k.slice(i + 1) };
}

// A chat's key as the board has it (this machine's: its id alone).
function chatKeyOf(machine, id) { return machine && machine !== machineHere() ? `${machine}:${id}` : String(id); }
function normKey(key) { const p = keyParts(key); return chatKeyOf(p.machine, p.id); }
function keyOfChat(x) { return typeof x === "string" ? x : (x && x.id) || ""; }
// Another chat a chat names (who sent it something, a reply's session
// block): an id is one on that chat's own machine; <machine>:<id> is as said.
function keyNamed(chat, id) { return String(id).includes(":") ? normKey(id) : chatKeyOf(keyParts(keyOfChat(chat)).machine, id); }

// A path on the machine a chat is on (a chat, or its key): as it is for this
// machine's, through this server for another's.
function machinePath(x, path) {
  const { machine } = keyParts(keyOfChat(x));
  return machine ? `/api/m/${encodeURIComponent(machine)}${path}` : path;
}
function chatPath(x, rest = "") { return machinePath(x, `/api/session/${encodeURIComponent(chatIdOf(x))}${rest}`); }
function archivePath(x, rest = "") { return machinePath(x, `/api/archive/${encodeURIComponent(chatIdOf(x))}${rest}`); }
// A chat's id on its own machine.
function chatIdOf(x) { return keyParts(keyOfChat(x)).id; }

// A chat as the server says it (its machine's id), as the app keys it.
function rowIn(s, here) {
  if (!s || typeof s !== "object") return s;
  here = here === undefined ? machineHere() : here;
  if (s.machine && here && s.machine !== here && !String(s.id).includes(":")) {
    s.sid = s.id;
    s.id = `${s.machine}:${s.id}`;
  }
  return s;
}

// The board as it came: every chat (and every agent's task) keyed.
function boardIn(v) {
  if (!v || !Array.isArray(v.sessions)) return v;
  for (const s of v.sessions) rowIn(s, v.machine);
  for (const t of (v.today && v.today.tasks) || []) {
    if (t.machine && v.machine && t.machine !== v.machine && !String(t.id).includes(":")) {
      t.tid = t.id;
      t.id = `${t.machine}:${t.id}`;
      t.agent = `${t.machine}:${t.agent}`;
    }
  }
  return v;
}

// A chat moved to another machine (docs/plan-omarchy-and-machines.md, "Moving
// a chat"): its old key leads to the one it's under now. The board's moved
// says each machine's, <machine>:<id> to <machine>:<id>, followed to the last.
// One still on the board is where it is.
function movedKey(key) {
  const k = normKey(key);
  if (!k || !app.view || (app.view.sessions || []).some((s) => s.id === k)) return k;
  const p = keyParts(k);
  const to = (app.view.moved || {})[`${p.machine || machineHere()}:${p.id}`];
  return to ? normKey(to) : k;
}

// The list came: what a moved chat had here follows it (the drafts in its
// box and its terminal's message line, the terminal it showed), and one
// that's open goes on where it is now (it was moving as you looked).
function movedFollow() {
  const moved = (app.view && app.view.moved) || {};
  for (const [from, to] of Object.entries(moved)) {
    const a = normKey(from), b = normKey(to);
    if (a === b) continue;
    for (const [x, y] of [[`draft:${a}`, `draft:${b}`], [`term-draft:${a}:claude`, `term-draft:${b}:claude`],
                          [`term-draft:${a}:term`, `term-draft:${b}:term`], [`term-shown:${a}`, `term-shown:${b}`]]) {
      const v = store.get(x);
      if (!v) continue;
      if (!store.get(y)) store.set(y, v);
      store.set(x, "");
    }
  }
  const open = app.desk ? (typeof desk !== "undefined" && desk.current) : app.session && app.session.id;
  if (!open || rowOf(open)) return;
  const to = movedKey(open);
  if (to !== open && rowOf(to)) goInstead(`#/s/${encodeURIComponent(to)}`);
}

// The machines on the board, this one first ([] before the server says).
function machinesAll() { return (app.view && app.view.machines) || []; }
// The ones that have answered (a machine paired but never reached isn't on the board yet).
function machinesShown() { return machinesAll().filter((m) => m.me || m.on || m.seen); }
function machineOf(x) {
  const { machine } = keyParts(keyOfChat(x));
  const name = machine || machineHere();
  return machinesAll().find((m) => m.name === name) || { name, label: name, me: !machine, on: true };
}
// A chat's machine says nothing: "<label> is off" (or what to update), else "".
function machineOff(x) {
  const m = machineOf(x);
  if (m.update) return m.update;
  return m.on === false || (x && typeof x === "object" && x.machine_off) ? `${m.label} is off` : "";
}

// ---- ahead of the server: what you just did, on screen at once
//
// A change to a chat (its priority, its name, asleep or awake, seen) is
// drawn the moment you make it: its row in the list as it will be, kept
// so over each list that comes until the server's says it too (settled),
// or 15 seconds. Should the server not take it: the row as the server
// last had it (no list may come: nothing changed there), and why.

const AHEAD_FOR = 15000;
const ahead = new Map();        // session id -> [{patch, settled(row), until}]

// quiet: a failure isn't said (seen: nothing you asked for).
function aheadOf(id, patch, settled, done, { quiet = false } = {}) {
  const mine = { patch, settled, until: Date.now() + AHEAD_FOR, server: null };
  const was = ahead.get(id) || [];
  const over = was.filter((a) => Object.keys(a.patch).some((k) => k in patch));
  ahead.set(id, [...was.filter((a) => !over.includes(a)), mine]);
  // On its row now (only this one: the others' rows carry theirs already,
  // and only a list from the server can say one is settled), and the row as
  // the server has it kept, for a failure (not one of yours it replaced).
  const s = app.view && app.view.sessions.find((x) => x.id === id);
  if (s) {
    mine.server = Object.assign(Object.fromEntries(Object.keys(patch).map((k) => [k, s[k]])), ...over.map((a) => a.server || {}));
    Object.assign(s, patch);
  }
  // Drawn before the next frame, once what called is done (a chat's screen
  // being made marks it seen: the home isn't drawn over it).
  queueMicrotask(aheadDrawn);
  return done.catch((e) => {
    const left = (ahead.get(id) || []).filter((a) => a !== mine);
    if (left.length) ahead.set(id, left); else ahead.delete(id);
    const row = app.view && app.view.sessions.find((x) => x.id === id);
    if (row && mine.server) Object.assign(row, mine.server);
    if (!quiet) toast(e.message);
    aheadDrawn();
    throw e;
  });
}

// The keys out of what's about to go (a chat closed), now, while the page is
// as it was: a box with the keys taken out of the page has the browser lay
// the whole page out on the spot, and the frame lays it out again.
function letGoOf(el) {
  const a = document.activeElement;
  if (el && a && a !== document.body && el.contains(a)) a.blur();
}

// Only what changed: the rows it changed say how their cards look (todayRowKey),
// so a board drawn with them already (back on it as you sent) isn't drawn again.
function aheadDrawn() {
  if (typeof todayRedraw === "function") todayRedraw(false);
  refresh();
}

// The list as the server sent it, with what you did that it doesn't say yet.
function aheadOn(v) {
  const now = Date.now();
  for (const [id, list] of [...ahead]) {
    const s = (v.sessions || []).find((x) => x.id === id);
    const left = s ? list.filter((a) => a.until > now && !a.settled(s)) : [];
    if (!left.length) { ahead.delete(id); continue; }
    ahead.set(id, left);
    for (const a of left) {
      a.server = Object.fromEntries(Object.keys(a.patch).map((k) => [k, s[k]]));      // as the server has it, for a failure
      Object.assign(s, a.patch);
    }
  }
}

// Sent: the chat is at work at once (its card under At work, awake or
// waking with it), until the server's list says how it stands: working, or
// what you said in its conversation (a turn that was over before a list
// came). A command (/model) starts no turn: it stays where it is.
// Its machine out of reach: kept on this one, sent once it's back (bin/amarchy's outbox): said so.
function waitsSaid(r) {
  if (r && r.waits) toast(`Sends when ${r.waits.label || "its machine"} is back`);
  return r;
}

// after: what was sent before it, still on its way (a chat's messages go in
// the order you sent them): asked for once that's answered; its card at work
// now all the same.
function sendTo(id, body, after = null) {
  const ask = () => api(chatPath(id, "/send"), body).then(waitsSaid);
  const done = after ? after.catch(() => {}).then(ask) : ask();
  const s = app.view && app.view.sessions.find((x) => x.id === id);
  if (!s || s.setup || String((body && body.text) || "").trimStart().startsWith("/")) return done;
  const you = (r) => (r.today || {}).you_at || 0;
  const was = you(s);
  return aheadOf(id, { status: "working", ...(s.sleeping ? { sleeping: false, waking: true } : {}) },
    (r) => r.status !== "idle" || you(r) > was, done, { quiet: true });
}

// The chat this page has on screen, as its machine knows it: while it's there,
// what it writes is seen already (no dot, no notification); told every ten
// seconds, and when it leaves the screen (leftNow). page: this tab's own id
// (another device can have the same chat open), the same after a reload: what
// it says then stands for the page before too, whose goodbye can be lost; n:
// when it said it, so one that another overtook on the way changes nothing.
const onScreen = { id: null, page: tabId(), n: 0 };

function tabId() {
  const id = Math.random().toString(36).slice(2, 12);
  try {
    const had = sessionStorage.getItem("amarchy-tab");
    if (had) return had;
    sessionStorage.setItem("amarchy-tab", id);
  } catch (e) { /* no storage: this page's alone */ }
  return id;
}

function sayOfScreen() {
  onScreen.n = Math.max(Date.now(), onScreen.n + 1);
  return { page: onScreen.page, n: onScreen.n };
}

// Seen: off what's new at once, and your assistant's or an agent's unread
// messages with it (its row's dot, the icon's badge). screen: it's the chat on
// screen; else you looked at it from the list, and what it writes next is new.
function seenNow(id, screen = false) {
  const s = app.view && app.view.sessions.find((x) => x.id === id);
  if (screen && onScreen.id !== id) leftNow();
  if (screen) onScreen.id = id;
  const done = api(chatPath(id, "/seen"), screen ? sayOfScreen() : { glance: true });
  if (s && (s.unseen || s.unread || s.news || s.told)) aheadOf(id, { unseen: false, unread: 0, news: false, told: false }, (r) => !r.unseen && !r.unread && !r.news && !r.told, done, { quiet: true }).catch(() => {});
  else done.catch(() => {});
}

// Off the screen (closed, another in its place, the app put away): what it
// writes from now on is new to you. A machine that doesn't know this yet
// takes it for seen some seconds more.
function leftNow() {
  const id = onScreen.id;
  if (!id) return;
  onScreen.id = null;
  api(chatPath(id, "/left"), sayOfScreen(), { keepalive: true }).catch(() => {});
}
window.addEventListener("pagehide", leftNow);      // (the tab closed)

// ---- sounds: the chimes, Mission complete's, a chime's preview
//
// Played with Web Audio, never an <audio> element: a page that played one is
// the Mac's "Now Playing" app after it, and the keyboard's play/pause (F8)
// plays the chime again instead of your music. Web Audio isn't media to the
// system. A sound it can't decode (Safari and an .oga) plays in an element
// let go once it ends, so it doesn't stay there either.
//
// The desktop app on a computer whose web view can't play sounds (Linux:
// GStreamer without its plugins, where a media element would end the page)
// plays them itself: window.amarchyDesktopMedia (desktop/src/sound.rs).

//
// Between sounds the audio is suspended (SOUND_IDLE after the last one ends),
// not left running: a page whose audio runs keeps a playback stream going all
// the while, which holds the computer's sound (a Bluetooth headset) awake and
// came and went with every reload of the desktop app's page (Omarchy's shell
// crashed on one, 2026-12-03). Started once by your key or tap, it may start
// again by itself for the next sound.
//
// playing: the sounds under way; ran: it has run (you've used the page), so
// it can start again without a key or tap.
const sounds = { ctx: null, buffers: new Map(), playing: 0, idle: null, ran: false };
const SOUND_IDLE = 5000;    // ms the audio stays on after the last sound ends

function soundContext() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!sounds.ctx || sounds.ctx.state === "closed") {
    const ctx = sounds.ctx = new AC();
    sounds.ran = false;
    ctx.addEventListener("statechange", () => {
      if (ctx !== sounds.ctx || ctx.state !== "running") return;
      sounds.ran = true;
      soundsIdle();
    });
    // Not allowed to start until you've used the page: it starts at your first
    // key or tap (and is suspended again a moment on, if nothing plays).
    const wake = () => { if (ctx === sounds.ctx && !sounds.ran && ctx.state === "suspended") ctx.resume().catch(() => {}); };
    for (const ev of ["pointerdown", "keydown", "touchend"]) window.addEventListener(ev, wake, { capture: true, passive: true });
  }
  return sounds.ctx;
}

// No sound under way: the audio suspended in a moment (unless one starts).
function soundsIdle() {
  clearTimeout(sounds.idle);
  if (sounds.playing > 0 || !sounds.ctx) return;
  sounds.idle = setTimeout(() => {
    const ctx = sounds.ctx;
    if (sounds.playing === 0 && ctx && ctx.state === "running") ctx.suspend().catch(() => {});
  }, SOUND_IDLE);
}

// src: the sound's address; rate: faster and higher (1 as it is); volume: 0 to 1.
// Returns a stop().
function playSound(src, { rate = 1, volume = 1 } = {}) {
  const lacks = window.amarchyDesktopMedia;
  if (lacks && !lacks.sounds) return lacks.play(src, { rate, volume });
  const ctx = soundContext();
  let stopped = false, node = null, el = null, held = false;
  // Counted as under way from the ask to its end, so the audio isn't
  // suspended under it.
  const hold = () => { if (!held) { held = true; sounds.playing++; clearTimeout(sounds.idle); } };
  const letGo = () => { if (held) { held = false; sounds.playing--; soundsIdle(); } };
  const stop = () => {
    stopped = true;
    if (node) try { node.stop(); } catch (e) { /* ended */ }
    if (el) releaseAudio(el);
    letGo();
  };
  const viaElement = () => {
    if (stopped) return;
    el = new Audio(src);
    el.volume = volume;
    el.preservesPitch = el.mozPreservesPitch = el.webkitPreservesPitch = false;
    el.playbackRate = rate;
    el.addEventListener("ended", () => releaseAudio(el), { once: true });
    el.play().catch(() => releaseAudio(el));
  };
  if (!ctx) { viaElement(); return stop; }
  hold();
  (async () => {
    let buf = sounds.buffers.get(src);
    if (!buf) {
      const res = await fetch(src);
      if (!res.ok) throw new Error(`no sound (${res.status})`);
      const data = await res.arrayBuffer();
      buf = await new Promise((ok, no) => { const p = ctx.decodeAudioData(data, ok, no); if (p && p.catch) p.catch(no); });
      sounds.buffers.set(src, buf);
    }
    if (stopped) return false;
    // Suspended between sounds: started again (it has run: no key or tap
    // needed, a moment allowed). Not started yet (you haven't used the page):
    // no sound, rather than one late.
    if (ctx.state !== "running") {
      await Promise.race([ctx.resume().catch(() => {}), new Promise((ok) => setTimeout(ok, sounds.ran ? 1500 : 300))]);
    }
    if (ctx.state !== "running") {
      // One that ran and won't start again (the browser wants a key or tap
      // after all): the next key or tap starts it.
      if (sounds.ran && ctx === sounds.ctx) sounds.ran = false;
      return false;
    }
    if (stopped) return false;
    node = ctx.createBufferSource();
    node.buffer = buf;
    node.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    node.connect(gain).connect(ctx.destination);
    node.addEventListener("ended", letGo, { once: true });
    node.start();
    return true;
  })().then((on) => { if (!on) letGo(); }, () => { letGo(); viaElement(); });
  return stop;
}

// An element done with: emptied, so the system forgets it played.
function releaseAudio(el) {
  try { el.pause(); el.removeAttribute("src"); el.load(); } catch (e) { /* gone */ }
}

let toastTimer = null;
// With something to do about it ({label, act}): the whole toast is the tap,
// and it stays long enough to reach.
function toast(text, { label = "", act = null } = {}) {
  document.querySelectorAll(".toast:not(.stay)").forEach((t) => t.remove());
  const t = act ? h("div", { class: "toast act", role: "status", onclick: () => { t.remove(); act(); } }, h("span", {}, text), h("b", {}, label))
                : h("div", { class: "toast", role: "status" }, text);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), act ? 8000 : 3200);
}

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) { /* private mode */ } },
};

// ---- links out: every link in the app (the chat, the terminals) leaves through here
//
// A page can't ask which browser is the default. A Mac's web app (Safari's
// Add to Dock) gives a link to another site to the default browser itself,
// but only one followed in place, as the app going there: one that asks for
// a new window (target="_blank", window.open) gets a Safari window instead.
// So in the Dock app a link out is followed in place; macOS hands it over
// and the app stays where it is. An iPhone's home-screen app shows it in a
// Safari sheet whatever the default is; only an app's own address
// (googlechromes://…) reaches another browser. So on an iPhone or iPad the
// settings can name one, kept on that device.
//
// The Dock app keeps some links for itself, though, however they're followed:
// one that reads like a sign-in page (…/login), and one to a name like the
// app's own (it's at amarchy.<tailnet>.ts.net; a preview is at
// http://amarchy:3471). Those open in the app's window, in its place. A link
// to a plain number address it always hands over. So there every link out
// goes to the host's own (http://100.x.y.z:7398/<token>/<the link, in hex>:
// bin/amarchy's links_handler), which reads like nothing and sends the
// browser on to the link (macDirect).

const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const macApp = !iOS && /Macintosh/.test(navigator.userAgent)
  && (window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true);

const BROWSERS = [
  ["", "As iOS does", null],
  ["safari", "Safari", (u) => `x-safari-${u}`],
  ["chrome", "Chrome", (u) => u.replace(/^http/i, "googlechrome")],
  ["firefox", "Firefox", (u) => `firefox://open-url?url=${encodeURIComponent(u)}`],
  ["edge", "Edge", (u) => `microsoft-edge-${u}`],
  ["brave", "Brave", (u) => `brave://open-url?url=${encodeURIComponent(u)}`],
];

function linkBrowser() {
  const b = iOS && BROWSERS.find(([k]) => k && k === store.get("open-links"));
  return b || null;
}

// A link to somewhere else: http(s), and not this app.
function outward(uri) {
  try {
    const u = new URL(uri, location.href);
    return /^https?:$/.test(u.protocol) && u.origin !== location.origin ? u.href : null;
  } catch (e) { return null; }
}

// In the Dock app, a link out as macOS hands it to the default browser: the
// host's address that sends the browser on to it. Should the host not be
// listening for them, a link to something it serves (a preview) by its number
// address, as the server's preview_direct; any other link as it is.
function macDirect(url) {
  const host = app.host || {};
  if (!macApp) return url;
  try {
    const u = new URL(url);
    if (host.out && /^https?:$/.test(u.protocol) && !u.href.startsWith(host.out))
      return host.out + Array.from(new TextEncoder().encode(u.href), (b) => b.toString(16).padStart(2, "0")).join("");
    const name = String(host.name || "").toLowerCase(), h = u.hostname.toLowerCase();
    if (!host.address || u.protocol !== "http:" || !(h === location.hostname.toLowerCase() || (name && h.split(".")[0] === name))) return url;
    u.hostname = host.address;
    return u.href;
  } catch (e) { return url; }
}

function follow(href, target) {
  const a = h("a", { href, target, rel: "noopener noreferrer" });
  a.style.display = "none";
  document.body.append(a);
  a.click();
  a.remove();
}

// Called from a click (or a key), so the browser lets it open something.
function openLink(uri) {
  const url = outward(uri);
  if (!url) return;
  const b = linkBrowser();
  if (!b) return follow(macDirect(url), macApp ? "_self" : "_blank");
  follow(b[2](url));
  // Nothing answers when the app isn't there: still here a moment later, say so.
  setTimeout(() => {
    if (document.visibilityState === "visible" && document.hasFocus()) toast(`If ${b[1]} didn't open, is it installed? (Settings → Links)`);
  }, 2500);
}

document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest("a[href]");
  if (!a || !a.isConnected || !outward(a.href)) return;
  if (macApp) {                                                                 // in place: macOS gives it to the default browser
    const direct = macDirect(a.href);
    a.removeAttribute("target");
    if (direct !== a.href) {                                                    // by the host's address that sends it on, for this click
      const was = a.getAttribute("href");
      a.setAttribute("href", direct);
      setTimeout(() => a.setAttribute("href", was));
    }
    return;
  }
  if (!linkBrowser()) return;                                                    // the system's way: the link as it is
  e.preventDefault();
  openLink(a.href);
}, true);

function linkSettings() {
  if (!iOS) {
    return [h("div", { class: "section" }, "Links"),
      h("p", {}, /Macintosh/.test(navigator.userAgent)
        ? "Links open in this Mac's default browser when Amarchy is in the Dock (in Safari: File → Add to Dock); in a browser tab, in a new tab."
        : "Links open in this device's default browser, as it opens them.")];
  }
  const now = (linkBrowser() || BROWSERS[0])[0];
  return [h("div", { class: "section" }, "Open links in"),
    h("div", { class: "seg wrap" }, ...BROWSERS.map(([k, label]) =>
      h("button", { class: `control${now === k ? " on" : ""}`, onclick: () => { store.set("open-links", k); openSettings(); } }, label))),
    h("p", {}, now ? `On this ${/iPhone|iPod/.test(navigator.userAgent) ? "iPhone" : "iPad"}, links open in ${(linkBrowser() || [])[1]}, which has to be installed.`
                   : "iOS opens links from a Home Screen app in a Safari sheet, whatever your default browser is: a web page can't ask which it is. Pick one to open them there instead.")];
}

function where(s) {
  const on = machinesShown().length > 1 ? ` · on ${machineOf(s).label}` : "";
  return `${projectName(s.repo)} · ${s.name || s.branch}${on}`;
}
function title(s) { return s.task || s.name; }
function statusOf(s) { return s.status === "asleep" ? "idle" : (s.status || "idle"); }
function stateOf(s) { return s.status || "idle"; }
// As the list shows it: "done" for one that finished and you haven't opened since.
// "interrupted" for one whose turn was cut off.
function doneOf(s) {
  if (stateOf(s) !== "idle") return stateOf(s);
  return s.interrupted === true ? "interrupted" : s.unseen === true ? "done" : "idle";
}
// Asleep: its Claude Code isn't running (its memory freed) until something
// you send wakes it, its conversation kept; waking: Claude on its way back.
function sleepOf(s) { return !s || s.setup ? "" : s.waking ? "waking" : s.sleeping ? "asleep" : ""; }
const SLEEP = { asleep: "Asleep", waking: "Waking…" };
function sleepMark(s) {
  const st = sleepOf(s);
  if (!st) return null;
  const el = glyph("asleep", `sleep ${st}`);
  el.title = st === "waking" ? "Waking up" : "Asleep: its memory is freed until you send it something";
  return el;
}

// A session's state in words, as the list and the chat's header say it,
// and its tone (the color of those words): asleep is quiet, whatever it did
// last, but for a turn cut off: that says so, asleep or not.
function statusTone(s) {
  if (!s.setup && doneOf(s) === "interrupted") return "interrupted";
  return s.setup || sleepOf(s) ? "quiet" : doneOf(s);
}

function statusWords(s) {
  if (s.setup) return "Setting up…";
  if (doneOf(s) === "interrupted") return STATUS.interrupted;
  const sl = sleepOf(s);
  if (sl) return SLEEP[sl];
  return STATUS[doneOf(s)] || "";
}

// The list's: what it's doing too, while it works ("Working · reading app.js"),
// or what runs while it waits on that ("Running · the e2e tests").
function statusLine(s) {
  const words = statusWords(s);
  if (statusTone(s) === "running") return s.running ? `${words} · ${s.running}` : words;
  const d = s.doing;
  if (statusTone(s) !== "working" || !d || !d.tool || typeof stepWords !== "function" || HIDDEN_TOOLS.has(d.tool)) return words;
  const now = stepWords(d.tool, d.input || {}).now;
  return `${words} · ${now.charAt(0).toLowerCase()}${now.slice(1)}`;
}

// A chat whose turn was cut off (interrupted), told to carry on: the same
// words from its card and from the chat. Asleep, it wakes with them.
const RESUME_TEXT = "Carry on where you were cut off";

async function wakeSession(s) {
  try {
    await aheadOf(s.id, { waking: true }, (r) => r.waking || !r.sleeping, api(chatPath(s.id, "/wake")));
  } catch (e) { /* said */ }
}

async function sleepSession(s) {
  try {
    await aheadOf(s.id, { sleeping: true, waking: false }, (r) => r.sleeping, api(chatPath(s.id, "/sleep")));
    toast("Asleep: its memory is freed until you send it something.");
  } catch (e) { /* said */ }
}


// A chat of this machine's in a real Ghostty window on its desktop (amarchy
// ghostty): when the machine has Ghostty and a desktop (the view's ghostty).
// From a chat's menu, on both.
function ghosttyCan(s) {
  return !!(s && !s.setup && app.view && app.view.ghostty && (!s.machine || s.machine === machineHere()));
}

function ghosttyWhere() {
  return (typeof machineOf === "function" && machineOf("").label) || (app.view && app.view.hostname) || "this machine";
}

async function ghosttyOpen(s) {
  if (!s) return;
  if (!ghosttyCan(s)) {
    toast(app.view && app.view.ghostty ? "That chat is on another machine: open it in Ghostty there"
                                       : "Ghostty opens on a machine with a desktop and Ghostty: this one hasn't both");
    return;
  }
  try {
    await api(chatPath(s.id, "/ghostty"), { which: "term" });
    toast(`Its terminal, in Ghostty on ${ghosttyWhere()}`);
  } catch (e) { toast(e.message); }
}

// Wake or sleep, as the session is now.
function sleepButton(s) {
  const st = sleepOf(s);
  if (st === "waking" || s.setup) return null;
  return h("button", { class: "control wide", onclick: () => { closeSheets(); st ? wakeSession(s) : sleepSession(s); } },
    st ? "Wake" : "Put to sleep");
}

// The visible part of the screen: above the keyboard while it's up.
function fitViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  const up = vv.height < window.innerHeight - 120;
  // On the page's own element, for #root and the sheets over it alike.
  document.documentElement.style.setProperty("--vvh", `${vv.height}px`);
  document.documentElement.style.setProperty("--vv-top", `${vv.offsetTop}px`);
  root.style.transform = `translateY(${vv.offsetTop}px)`;
  document.body.classList.toggle("keyboard-up", up);
}
if (window.visualViewport) {
  visualViewport.addEventListener("resize", fitViewport);
  visualViewport.addEventListener("scroll", fitViewport);
}

// ---- the list

// ---- updates: amarchy was updated on the host, and this page loads the new one
// by itself, at a moment that loses nothing. Until then it waits and tries
// again; it never asks. In the desktop app on an Omarchy desktop, the window
// starts again for it instead of loading it in place (desktop/src/main.rs
// renew: in place, the window on Julian's M5 drew nothing more).

const KEPT = "amarchy-kept";        // the page's own state, across the reload (sessionStorage)
const KEPT_FOR = 30000;             // ms it's taken back for, at most
const RELOAD_WAIT = 1500;           // ms between the looks while a reload waits
const NOT_WORDS = ["checkbox", "radio", "hidden", "range", "file", "button", "submit", "reset", "color", "search"];
let kept = null;                    // what the page held before its reload, taken once

function updated() {
  if (app.updating) return;
  app.updating = true;
  // The new service worker first, so the new page is served by it (sw.js).
  if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistration().then((reg) => reg && reg.update()).catch(() => {});
  loadWhenSafe();
}

// Not while you're using it, either (the page would go from under you, as
// you come back to the app above all): out of sight, or a while after you
// last touched it, or two minutes on at most.
const IN_USE = 15000;
const lastUse = { at: Date.now() };
for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, () => { lastUse.at = Date.now(); }, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") lastUse.at = Date.now(); });

function loadWhenSafe() {
  app.updateSince = app.updateSince || Date.now();
  const using = document.visibilityState === "visible" && Date.now() - lastUse.at < IN_USE && Date.now() - app.updateSince < 120000;
  if (reloadWait() || using) return setTimeout(loadWhenSafe, RELOAD_WAIT);
  keepForReload();
  leftNow();      // (before it goes: as the page is put away, the service worker loses it)
  // From the server, not as the service worker kept it (sw.js): the new build.
  location.replace(`${location.pathname}?fresh=${encodeURIComponent((app.view && app.view.build) || "1")}${location.hash}`);
}

// Waits while a dictation is under way, a picture or a file is on its way to a
// message, a card has an answer begun, something done waits out its Undo (an
// answer, a close, a task's button: it would be lost with the page), or a box
// holds words not sent. The composer's and the new chat's words are no
// reason: they're kept as drafts (chat.js, newChat) and come back with the page.
function reloadWait() {
  if (dictationUnderWay()) return true;
  if (document.querySelector(".undo-toast")) return true;
  if ([app.session && app.session.chat, desk.chat].some((c) => c && c.tray.length)) return true;
  if (desk.newChat && desk.newChat.tray().length) return true;      // pictures for a new chat
  if (document.querySelector(".card .chosen, .card .opt.on, .card .q-tab.done, .tcard .today-opt.chosen")) return true;     // an answer picked, not sent
  if (document.querySelector(".sheet-back:not(.share)")) return true;      // a sheet open: you're in it
  return [...document.querySelectorAll("textarea, input")].some((f) =>
    !NOT_WORDS.includes(f.type) && f.value.trim() && !f.closest(".composer-wrap, .start-chat"));
}

// What only this page holds, for the new one to take back: the view (on a
// phone the address stays as it opened, so the view is kept as here() says),
// the scrolls, the search. The drafts are in the store already.
function keepForReload() {
  const chat = (app.session && app.session.chat) || desk.chat;
  const list = board.scroll, search = board.search;
  try {
    sessionStorage.setItem(KEPT, JSON.stringify({
      at: Date.now(), hash: here(),
      list: list ? list.scrollTop : null,
      chat: chat ? { id: chat.id, top: chat.scroller.scrollTop } : null,
      search: search ? search.value : "",
    }));
  } catch (e) { /* no session storage: the page loads as it is */ }
}

function takeKept() {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEPT) || "null");
    sessionStorage.removeItem(KEPT);
    if (d && Date.now() - d.at < KEPT_FOR) kept = d;
  } catch (e) { /* none */ }
}

// The list's scroll, once the list is on screen.
function keptListScroll() {
  if (!kept || kept.list === null) return;
  const el = board.box && (app.desk || !app.session) ? board.scroll : null;
  if (!el || !el.childElementCount) return;
  el.scrollTop = kept.list;
  kept.list = null;
}

// The chat's scroll, once its conversation is drawn (chat.js conversation).
function keptChatScroll(id) {
  if (!kept || !kept.chat || kept.chat.id !== id) return null;
  const top = kept.chat.top;
  kept.chat = null;
  return top;
}

// ---- streams: the list's, a chat's
//
// The server gzips them (a list's news is a few hundred bytes so, not 30 KB).
// Should this browser hold gzipped news back instead of giving each as it
// comes (connected, and nothing a while on), this device asks for them plain
// from then on (plain=1). A stream the host closed (it restarted, a 502 on
// the way) is opened again, a moment on, longer each time.

const STREAM_FIRST = 4000;      // ms a connected stream may take to say anything
const STREAM_PLAIN_FOR = 24 * 3600 * 1000;      // ms plain is kept to, before gzip is tried again
function streamURL(path) {
  return streamsPlain() ? `${path}${path.includes("?") ? "&" : "?"}plain=1` : path;
}
function streamsPlain() { return Date.now() - Number(store.get("streams-plain") || 0) < STREAM_PLAIN_FOR; }

// es: a stream just made; again(): makes it anew (plain, now). Its first word, or plain from now on.
function streamWatch(es, again) {
  let heard = false, timer = 0;
  const said = () => { heard = true; clearTimeout(timer); };
  for (const type of ["list", ...(typeof STREAM_EVENTS !== "undefined" ? STREAM_EVENTS : [])]) es.addEventListener(type, said, { once: true });
  es.addEventListener("open", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (heard || es.readyState !== EventSource.OPEN || streamsPlain()) return;
      store.set("streams-plain", String(Date.now()));
      es.close();
      again();
    }, STREAM_FIRST);
  });
}

let listTries = 0;
function openList() {
  if (app.list) return;
  const es = new EventSource(streamURL("/api/events"));
  app.list = es;
  streamWatch(es, () => { app.list = null; openList(); });
  es.addEventListener("list", (e) => {
    app.view = boardIn(JSON.parse(e.data));
    aheadOn(app.view);
    if (typeof dictationViewed === "function") dictationViewed();      // every mic as dictation stands now (dictate.js)
    movedFollow();
    app.online = true;
    app.failed = "";
    if (app.view.build && app.build && app.view.build !== app.build) updated();
    app.build = app.build || app.view.build;     // the page's own: index.html's (start)
    wearLook(app.view.look);
    badge();
    // Drawn again once your finger's off the page (ui.js): the list comes
    // every second or so, and a card moved under a tap opens the wrong one.
    uiWhenStill("list", () => {
      refresh();
      if (typeof missionsWatch === "function") missionsWatch();     // a badge earned, a fast reply (today.js)
    });
    shareCheck();
  });
  es.addEventListener("open", () => { listTries = 0; if (!app.online) { app.online = true; refresh(); } });
  es.addEventListener("error", () => {
    app.online = false;
    // "Reconnecting…" only once it's been a moment: a restart of the host is over in one.
    clearTimeout(app.offlineTimer);
    app.offlineTimer = setTimeout(() => { if (!app.online) refresh(); }, 1500);
    // Closed for good by the browser (an error page on the way): opened again.
    if (es.readyState === EventSource.CLOSED && app.list === es) {
      app.list = null;
      setTimeout(() => { if (!app.list && document.visibilityState === "visible") openList(); }, [1000, 2000, 5000][Math.min(listTries++, 2)]);
    }
  });
}

// The open chat's bar drawn again (an agent's Board and its count, what
// you just did on its cards: today.js todayRedraw), once your finger's off it.
function chatHeadRedraw() {
  if (app.desk) { if (typeof desk !== "undefined" && desk.current) uiWhenStill("desk-head", deskHead); }
  else if (app.session) uiWhenStill(`head-${app.session.id}`, () => { if (app.session) app.session.renderHeader(); });
}

// The list changed: the board (tasks.js), on a computer under its chat (desk.js).
function refresh() {
  uiPreviewSettle();     // a preview started from here answers, or stopped (ui.js)
  if (app.desk) { deskList(); boardRefresh(); }
  else if (!app.session) renderHome();
  else {
    uiWhenStill(`head-${app.session.id}`, () => { if (app.session) app.session.renderHeader(); });      // its preview, as the list has it
    if (typeof boardPanesDraw === "function") boardPanesDraw();      // an agent's quests, in its chat's place (quests.js)
  }
  // Its machine went off, or came back (machines): its chat says so, and
  // what waited for it there (sent now, or still waiting).
  const open = (app.session && app.session.chat) || (app.desk && typeof desk !== "undefined" && desk.chat);
  if (open && !open.closed && machinesAll().length > 1) uiWhenStill("dock-machine", () => { if (!open.closed) { open.renderDock(); open.outboxSeen(); } });
  cloudLive();      // a cloud machine's sheet, as it comes up (cloud.js)
  keptListScroll();
}

function closeList() {
  if (app.list) app.list.close();
  app.list = null;
}

// What needs you, on the tab and the app's icon (manage.js).
function badge() { markWaiting(); }

// The phone's home: the board (tasks.js), the very one a computer has:
// your agents and your projects, the search, the tools, New chat, the same
// cards. Only its layout fits the phone (today.css). A chat opens over it
// (SessionView); back, it's where you were.
function homeView() {
  if (app.homeEl) return app.homeEl;
  const offline = h("div", { class: "offline" }, "Reconnecting to Amarchy…");
  app.homeEl = h("div", { class: "view home-view" }, offline, boardBuild());
  app.homeEl.offline = offline;
  return app.homeEl;
}

function renderHome() {
  const view = homeView();
  if (!root.contains(view)) {
    root.replaceChildren(view);
    boardShown();
  }
  boardRefresh();
  view.offline.hidden = app.online || !app.view;
}

// A new user's first screen, with no projects yet: what Amarchy is (stop
// babysitting your agents, manage them), in a sentence or two, and the two ways to start: a project of theirs from
// GitHub, or an empty one for something new. added(name): the project
// they added, for the new chat to start in.
function welcome(added) {
  const add = (how) => (app.desk ? (how === "github" ? newProject() : emptyProject("")) : newProjectSheet(added, how));
  return h("div", { class: "welcome" },
    h("div", { class: "welcome-mark", "aria-hidden": "true" }, "Ⓐ"),
    h("h2", {}, "Welcome to Amarchy"),
    h("p", { class: "welcome-pitch" }, "Stop babysitting your agents. Manage them."),
    h("p", {}, "Start as many Claude Code chats as you like. Each works on its own copy of a project; amarchy tells you which one needs you and what for, and you answer with a tap."),
    h("p", { class: "muted" }, "Claude works in a project: a folder of your work. Add one of your GitHub repos, or start an empty folder for something new."),
    h("div", { class: "welcome-actions" },
      h("button", { class: "cta", onclick: () => add("github") }, "Add a project from GitHub"),
      h("button", { class: "cta", onclick: () => add("empty") }, "Start an empty project"),
      uiButton("New here? Take the tour", () => tourShow(), false, "quiet welcome-tour")));
}

// Move a project ("before" or "after" another, "up", "down", "top", "bottom")
// in the order your projects come in, on every phone and browser.
async function moveProject(name, where, other) {
  try {
    const { projects } = await api("/api/projects/move", other ? { name, where, other } : { name, where });
    return projects;
  } catch (e) {
    toast(e.message);
    return null;
  }
}

// The order your projects come in (the picker of
// a new session): each with arrows to move it, the one you came from lit.
function orderProjects(lit) {
  const names = (app.view && app.view.projects || []).map((p) => p.name);
  for (const s of (app.view && app.view.sessions) || []) if (!names.includes(s.repo)) names.push(s.repo);
  const count = Object.fromEntries(((app.view && app.view.projects) || []).map((p) => [p.name, p.sessions || 0]));
  const list = h("div", { class: "menu project-order" });
  // The keys stay on the arrow you pressed, on the project as it moves
  // (on its other arrow at either end).
  const arrowOn = (name, dir) => {
    const moves = Array.from(list.querySelectorAll(".control.move")).filter((b) => b.dataset.name === name);
    const to = moves.find((b) => b.dataset.dir === dir && !b.disabled) || moves.find((b) => !b.disabled);
    if (to) to.focus();
  };
  const draw = () => {
    const was = list.contains(document.activeElement) && document.activeElement.dataset;
    const dir = was && was.dir;
    list.replaceChildren(...rows());
    if (dir) arrowOn(lit, dir);
  };
  const rows = () => names.map((name, i) => h("div", { class: `menu-item${name === lit ? " on" : ""}` },
    h("span", { class: "label" }, glyph("project", "icon"), h("span", { class: "text" }, projectName(name)),
      count[name] ? h("small", {}, String(count[name])) : null),
    h("span", { class: "moves" },
      holdable(h("button", { class: "control move", "aria-label": `Move ${projectName(name)} up (hold, or Shift+Enter: to the top)`, disabled: i === 0,
                             "data-name": name, "data-dir": "up", onclick: () => move(name, "up") },
                 glyph("up")), () => move(name, "top")),
      holdable(h("button", { class: "control move", "aria-label": `Move ${projectName(name)} down (hold, or Shift+Enter: to the bottom)`,
                             disabled: i === names.length - 1, "data-name": name, "data-dir": "down",
                             onclick: () => move(name, "down") }, glyph("under")),
               () => move(name, "bottom")))));
  const move = async (name, where) => {
    lit = name;
    const at = names.indexOf(name);
    names.splice(at, 1);      // at once; amarchy's own order once it answers
    names.splice({ up: at - 1, down: at + 1, top: 0, bottom: names.length }[where], 0, name);
    draw();
    const now = await moveProject(name, where);
    if (now) names.splice(0, names.length, ...now);
    draw();
  };
  list.addEventListener("keydown", (e) => {      // Shift+↵ on an arrow: as holding it
    const b = e.target.dataset;
    if (e.key !== "Enter" || !e.shiftKey || !b.dir) return;
    e.preventDefault();
    move(b.name, b.dir === "up" ? "top" : "bottom");
  });
  draw();
  sheet(sheetHead("Order projects", app.desk ? "Hold an arrow (or Shift+↵ on it): to the top or bottom" : "Hold an arrow: to the top or bottom"), list,
    h("button", { class: "control wide", onclick: closeSheet }, "Done"));
  if (lastInput.keys) arrowOn(lit || names[0], "up");
}

function same(a, b) { return JSON.stringify(a || []) === JSON.stringify(b || []); }

// Held down (as a right click in the wide layout): what you can change about
// it from the list, its priority. With the keys: the menu key, or Shift+F10.
function holdable(el, onHold) {
  el.addEventListener("keydown", (e) => {
    if (e.key !== "ContextMenu" && !(e.shiftKey && e.key === "F10")) return;
    e.preventDefault();
    onHold();
  });
  let timer = null, held = false, x = 0, y = 0;
  const cancel = () => clearTimeout(timer);
  el.addEventListener("pointerdown", (e) => {
    held = false; x = e.clientX; y = e.clientY;
    cancel();
    timer = setTimeout(() => { held = true; onHold(); }, 500);
  });
  el.addEventListener("pointermove", (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) cancel(); });
  for (const end of ["pointerup", "pointercancel", "pointerleave"]) el.addEventListener(end, cancel);
  el.addEventListener("click", (e) => { if (held) { e.stopImmediatePropagation(); held = false; } }, true);
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  return el;
}

// Pinned, Now or For later, the one it is on.
function prioritySeg(s) {
  return h("div", { class: "seg" }, ...["high", "normal", "low"].map((p) =>
    h("button", { class: `control${(s.priority || "normal") === p ? " on" : ""}`,
                  onclick: () => { closeSheets(); priorityNow(s, p).catch(() => {}); } }, PRIORITY[p])));
}

// Its priority, its name: drawn now (aheadOf), told to the server.
function priorityNow(s, level) {
  // A new one put for later: seen, so it goes there (else, new, it stays in Now).
  if (level === "low" && typeof todayUnseen === "function" && todayUnseen(s)) todaySeen(s);
  return aheadOf(s.id, { priority: level }, (r) => (r.priority || "normal") === level,
                 api(chatPath(s.id, "/priority"), { level }));
}

function renameNow(s, t) {
  const title = String(t || "").trim();
  return aheadOf(s.id, { title, task: title || s.claude_title || s.task }, (r) => (r.title || "") === title,
                 api(chatPath(s.id, "/rename"), title ? { title } : { reset: true }));
}

function rowMenu(s) {
  // Your assistant or an agent: on top whatever its priority, and never completed.
  sheet(sheetHead(title(s), where(s)), isAgent(s) ? null : prioritySeg(s),
    h("button", { class: "control wide", onclick: () => { closeSheets(); go(`#/s/${encodeURIComponent(s.id)}`); } },
      "Open"),
    ...sessionActions(s),
    isAgent(s) ? null : closeButton(s));
}

// What else you can do to a session from its menu (manage.js): name it, make
// it an agent or your assistant (or change one).
function sessionActions(s) {
  return [
    h("button", { class: "control wide", onclick: () => renameSheet(s) }, "Rename…"),
    h("button", { class: "control wide", onclick: () => agentSheet(s) }, agentMenuLabel(s)),
    // Its boards: each a tap away (Back: its chat again, when it's open).
    ...boardsOf(s).map((b) => h("button", { class: "control wide", onclick: () => boardsGo(b.key, app.session && app.session.id === s.id ? s.id : null) },
      `${b.title}${boardsYoursOf(b) ? " · something for you" : ""}`)),
    sleepButton(s),
    ...moveButtons(s),      // Move to <machine>… (manage.js)
  ].filter(Boolean);
}

function closeButton(s) {
  return h("button", { class: "control wide danger", onclick: () => confirmClose(s) }, "Complete mission");
}

// Closing, asked first: it removes the worktree, and
// with it any work not committed, which it says in so many words.
async function confirmClose(s, known) {
  let c = known;
  if (!c) {
    try {
      const res = await fetch(chatPath(s.id, "/closing"));
      c = await res.json();
      if (!res.ok) throw new Error(c.error || "Amarchy didn't answer");
    } catch (e) {
      toast(e.message);
      return;
    }
  }
  const n = c.changes || 0;
  let detail = n ? `${n} uncommitted file${n === 1 ? "" : "s"} lost` : "Removes its worktree";
  if (c.amarchy) detail += " · amarchy runs from it, and goes back to its project's checkout";
  // What it runs that hasn't ended (a test run, a helper) stops halfway: said whole.
  const runs = c.running || [];
  const stops = runs.length ? h("p", { class: "close-stops" }, `Stops what's still running: ${runs[0]}${runs.length > 1 ? ` (and ${runs.length - 1} more)` : ""}.`) : null;
  // Its previews stop with it (and are checked gone).
  const ups = (c.previews || []).map(uiPreviewWhere);
  const preview = ups.length ? h("p", { class: "close-stops" }, ups.length > 1 ? `Stops its ${ups.length} previews, ${ups.slice(0, -1).join(", ")} and ${ups[ups.length - 1]}.`
                                                                               : `Stops its preview, ${ups[0]}.`) : null;
  const yes = h("button", { class: "control wide danger", onclick: async () => {
    yes.disabled = true;
    try {
      const res = await fetch(chatPath(s.id, "/close"), {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ discard: n > 0 }) });
      const d = await res.json().catch(() => ({}));
      if (res.status === 409 && d.preview_left) { closeSheets(); return uiPreviewLeft(s, d.preview_left); }     // still running: its Claude stops it first
      if (res.status === 409 && d.changes) return confirmClose(s, d);      // changes since: ask again
      if (!res.ok) throw new Error(d.error || "It didn't close");
      closeSheets();
      // A chat closed is a mission completed (today.js): celebrated.
      if (typeof missionComplete === "function") missionComplete([s], s.task || `${projectName(s.repo)} · ${s.name}`);
      else toast(`Closing ${s.task || `${projectName(s.repo)} · ${s.name}`}`);
      todayLeave(s.id);
    } catch (e) {
      yes.disabled = false;
      toast(e instanceof TypeError ? "Can't reach Amarchy" : e.message);
    }
  } }, n ? "Complete and discard changes" : runs.length ? "Stop it and complete" : "Complete mission ✓");
  sheet({ key: "close" }, sheetHead(`Complete ${s.task || where(s)}?`, `${detail} · ${where(s)}`), stops, preview, yes,
    h("button", { class: "control wide", onclick: closeSheet }, "Cancel"));
}

// ---- a session

class SessionView {
  constructor(id) {
    this.id = id;
    this.row = app.view && app.view.sessions.find((s) => s.id === id) || null;
    this.mode = "chat";
    this.build();
    this.open();
    // Back from its whole board, opened from its quests: its quests again
    // (another chat opened on the way keeps it for when you're back).
    if (typeof boardsUI !== "undefined" && boardsUI.fromBoard === id) {
      boardsUI.fromBoard = null;
      this.setMode("quests");
    }
    this.seen = setInterval(() => this.markSeen(), 10000);
    this.markSeen();
  }

  build() {
    // Its head (ui.js uiChatHead), a computer's open chat's: Back, its name and state, Complete, ⋯.
    this.titleEl = h("header", { class: "chat-head phone-head ui-bar" });
    const bar = this.titleEl;
    // The conversation, its cards and the box you type in (chat.js).
    this.chat = new Chat({
      id: this.id, row: this.row,
      onGoal: () => this.renderHeader(),              // what the chat is for, under its name
      onSession: (row) => { this.row = row; uiWhenStill(`head-${this.id}`, () => this.renderHeader()); },
      onGone: (why) => {
        // Not reachable (the host restarted): again in a moment, as on a computer.
        // Not reachable (the host restarted), while the list still has it: again in a moment, as on a computer.
        if (why && rowOf(this.id)) return setTimeout(() => { if (app.session === this && !this.chat.closed) this.chat.reopen(); }, 2000);
        toast(why ? "Can't open that chat." : "That chat was closed.");
        go("#/");
      },
      // A notification about its card was tapped: the conversation, where the card is.
      onAsk: () => { if (this.mode !== "chat") this.setMode("chat"); },
      // Opened from Today and sent something: back to Today, the next thing in sight.
      onSent: () => {
        if (app.fromToday !== this.id) return;
        app.fromToday = null;
        todayAnswered(this.id);
        go("#/");
        boardSentToast(this.id);
      },
      onUnsent: () => todayUnsent(this.id),     // it didn't go: its card asks again
    });
    // (The terminals open from the menu, ⋯: the chat keeps the whole screen.)
    // (An agent's main quest, a line under the head: quests.js questStrip.)
    this.strip = h("div", { class: "quest-strip-slot", hidden: true });
    this.el = h("div", { class: "view" }, bar, this.strip, this.chat.el);
    root.replaceChildren(this.el);
    this.renderHeader();
  }

  // The session's terminals (terminal.js): the project's, and Claude's
  // classic one; made the first time one shows.
  get terminal() {
    if (!this._terminal) {
      this._terminal = new SessionTerminal({ id: this.id, phone: true,
        onBack: () => this.setMode("chat") });
      this.el.append(this._terminal.el);
    }
    return this._terminal;
  }

  // What restyleTerminals() wears the look again on.
  get pane() { return this._terminal || null; }

  // An agent's quests, in the chat's place (quests.js QuestPane): made the first time they show.
  get quests() {
    if (!this._quests) {
      this._quests = new QuestPane();
      this._quests.el.hidden = true;
      this.el.append(this._quests.el);
    }
    return this._quests;
  }

  open() {
    this.chat.open();
    // On a computer, the keys in its box (or its card), to write; on a
    // phone's touch, none: its keyboard would come up over the chat.
    if (lastInput.keys || matchMedia("(hover: hover) and (pointer: fine)").matches) this.chat.takeKeys();
  }

  close() {
    this.chat.close();
    this.closed = true;
    if (this._terminal) this._terminal.close();
    if (this._quests) { this._quests.close(); questPanes.delete(this._quests); }
    clearInterval(this.seen);
    if (onScreen.id === this.id) leftNow();
  }

  // Back from the background: everything from scratch.
  reopen() {
    this.chat.reopen();
    this.closed = false;
    if (this.mode === "terminal") this.terminal.open(this.id);
    if (this.mode === "quests") { questPanes.add(this.quests); this.quests.open(this.id); }
    this.seen = setInterval(() => this.markSeen(), 10000);
    this.markSeen();
  }

  markSeen() {
    if (document.visibilityState === "visible") seenNow(this.id, true);
  }

  // Over the chat: its head (ui.js uiChatHead), as a computer's. Back: from a
  // terminal or an agent's quests to the chat, from the chat to the board.
  renderHeader() {
    // Its previews as the list has them: one started from its button says so
    // ahead of the server (ui.js uiPreviewStart), and of the chat's own word.
    const listed = rowOf(this.id);
    const r = { ...(this.row || { id: this.id, repo: "", task: "…" }), ...(listed ? { previews: listed.previews } : {}) };
    if (this.row) this.chat.setPlaceholder(composerPlaceholder(r));
    uiSwap(this.titleEl, uiChatHead(r, {
      back: () => { if (this.mode !== "chat") this.setMode("chat"); else go("#/"); },
      rename: () => { if (this.row) renameSheet(this.row); },
      complete: this.row ? () => todayComplete(this.row) : null,
      more: () => this.menu(),
      // An agent's quests in the chat's place; again, the chat.
      quests: { on: this.mode === "quests", toggle: () => this.setMode(this.mode === "quests" ? "chat" : "quests") } }));
    const strip = this.mode === "chat" ? questStrip(r, () => this.setMode("quests")) : null;
    this.strip.hidden = !strip;
    uiSwap(this.strip, strip ? [strip] : []);
  }

  // The conversation, the session's terminals (the project's, or Claude's
  // classic one: terminal.js, its keys under it), or an agent's quests
  // (quests.js QuestPane: every card of yours, their buttons).
  setMode(mode, which) {
    const was = this.mode;
    if (mode === "quests" && !isAgent(rowOf(this.id) || this.row || {})) mode = "chat";
    this.mode = mode;
    this.el.classList.toggle("terminal", mode === "terminal");
    const term = mode === "terminal";
    if (!term && this._terminal) this._terminal.close();
    this.chat.el.hidden = mode !== "chat";
    if (this._terminal) this._terminal.el.hidden = !term;
    if (mode === "quests") { this.quests.el.hidden = false; this.quests.open(this.id); }
    else if (this._quests) { this._quests.el.hidden = true; this._quests.close(); }
    if (was !== mode) { uiWhole(); this.renderHeader(); }
    if (term) {
      const t = this.terminal;
      t.el.hidden = false;
      if (which === "classic") t.classic();
      else t.open(this.id).then(() => { if (which) t.show(which); });
    }
  }

  menu() {
    const row = this.row || { id: this.id };
    const seg = prioritySeg(row);
    const item = (on, label, act) =>
      h("button", { class: `menu-item${on ? " on" : ""}`, onclick: () => { closeSheets(); act(); } },
        label, on ? glyph("check", "val") : null);
    const t = this._terminal;
    const shownTerm = this.mode === "terminal" && t && t.which() === "term";
    const shownClassic = this.mode === "terminal" && t && t.which() === "claude";
    // With Show terminals off, they're here still, under Advanced (the classic
    // terminal only when Show terminals is on: it's for what the chat can't do).
    const classicOk = !!(app.view && app.view.show_terminals);
    const terminals = h("div", { class: "menu" },
      ...(this.mode === "terminal" ? [item(false, "Back to the chat", () => this.setMode("chat"))] : []),
      item(shownTerm, "Open terminal", () => this.setMode("terminal", "term")),
      ...(classicOk ? [item(shownClassic, `Open ${agentWord(row)}'s classic terminal`, () => this.setMode("terminal", "classic"))] : []),
      ...(ghosttyCan(row) ? [item(false, `Open in Ghostty on ${ghosttyWhere()}`, () => ghosttyOpen({ ...row, id: this.id }))] : []));
    const agent = isAgent(row);
    sheet(sheetHead(title(row), where(row)),
      agent ? null : h("div", { class: "section" }, "Priority"), agent ? null : seg,
      h("div", { class: "section" }, "Chat"),
      h("button", { class: "control wide", onclick: () => { closeSheets(); this.chat.openMenu("add"); } }, "Add a picture or a file…"),
      h("button", { class: "control wide", onclick: () => addSecretSheet({ project: row.repo, on: row.id }) }, "Add a secret…"),
      uiPreviews(row).length ? h("button", { class: "control wide", onclick: () => { closeSheets(); uiPreviewManage({ ...row, id: this.id }); } },
                                 uiPreviews(row).length > 1 ? "Previews…" : "Preview…") : null,
      ...sessionActions({ ...row, id: this.id }),
      agent ? null : closeButton({ ...row, id: this.id }),
      h("div", { class: "section" }, terminalsShown() ? "Terminals" : "Advanced"), terminals);
  }
}

// ---- an archived mission (read-only transcript, with Revive)

class ArchiveView {
  constructor(id) {
    this.id = id;
    this.item = typeof archiveFind === "function" ? archiveFind(id) : null;
    this.build();
    this.open();
  }

  build() {
    this.titleEl = h("header", { class: "chat-head phone-head ui-bar" });
    this.chat = new Chat({
      id: this.id, row: this.item, archived: true,
      onItem: (item) => { this.item = item; this.renderHeader(); },
      onRevive: () => { if (typeof archiveRevive === "function") archiveRevive(this.item || { id: this.id }); },
      onGone: () => { toast("That archived mission is gone."); go("#/"); },
    });
    this.el = h("div", { class: "view" }, this.titleEl, this.chat.el);
    root.replaceChildren(this.el);
    this.renderHeader();
  }

  open() { this.chat.open(); }
  close() { this.chat.close(); this.closed = true; }
  reopen() { this.chat.reopen(); this.closed = false; }

  renderHeader() {
    const item = this.item || (typeof archiveFind === "function" ? archiveFind(this.id) : null) || { id: this.id, repo: "", task: "Archived mission" };
    const reviving = typeof archiveUI !== "undefined" && archiveUI.reviving.has(this.id);
    uiSwap(this.titleEl, uiChatHead(item, {
      back: () => go("#/"),
      archived: true,
      reviving,
      revive: () => { if (typeof archiveRevive === "function") archiveRevive(item); },
    }));
  }
}

// The text size of the terminals on the phone (A−/A+ there).
function phoneSize() {
  const n = parseFloat(store.get("phone-size") || "");
  return n >= 7 && n <= 24 ? n : 12;
}

function wearPhoneSize() {
  document.documentElement.style.setProperty("--screen-size", `${phoneSize()}px`);
}

// ---- the microphone, while dictating
//
// iOS asks again whether Amarchy may use it once the page has gone a minute
// without it (WebKit's rule; and each time the app starts). So once it's
// allowed it's kept a little after a dictation: its track off (nothing is
// heard) and the audio stopped, and holding the button again turns them back
// on, unasked and at once. But kept, the browser still has the microphone
// (a Mac shows it in use, and the music you're playing goes quieter), so
// MIC_KEEP after the last dictation, or as soon as the app is out of sight,
// it's let go entirely; the next dictation opens it anew.
//
// What's kept can die meanwhile, and iOS doesn't say so: a call, Siri or the
// app in the background interrupts the audio (and resuming it may never
// finish), and a track turned back on can stay silent. So it's looked at
// each time: what's interrupted or ended is made anew, what doesn't start is
// given up on rather than waited for, and a microphone that hears nothing
// at all (not a sample but 0) once held is opened afresh, there and then.

const mic = { stream: null, ctx: null, ready: null, source: null, node: null, take: null,
              pieces: 0, loud: 0, watch: null, fresh: false, gen: 0, hears: null, idle: null };
const MIC_KEEP = 30000;   // ms the microphone is kept, off, after a dictation: then let go
const MIC_TAIL = 500;     // ms the microphone stays on after you let go: the end of the last word
const MIC_START = 3000;   // ms the phone's audio may take to start
const MIC_DEAD = 1200;    // ms held before the microphone is looked at: dead, it's opened afresh
const MIC_SILENT = 40;    // pieces (20 ms) of nothing but 0 in a row that only a dead microphone gives

// retry: the microphone opened afresh while held (see micWatch), not a new hold.
//
// Called in the touch itself, and nothing is awaited before both asks are
// made: the microphone first (the phone asks whether Amarchy may use it,
// there and then), and the audio. On an iPhone a touch only lets the audio
// start once the finger lifts (pointerdown isn't a gesture for it; pointerup
// is), so the audio isn't waited for before the microphone is asked for:
// micNudge, from the lift, starts it then.
async function micOpen(retry) {
  const gen = ++mic.gen;
  clearTimeout(mic.idle);
  if (!retry) mic.fresh = false;
  if (mic.ctx && mic.ctx.state !== "running" && mic.ctx.state !== "suspended") micReset();
  const kept = mic.stream && mic.stream.getAudioTracks().some((t) => t.readyState === "live" && !t.muted);
  let asked = null;
  if (!kept) {
    micClose();       // what's left of one that ended (a phone call took it, say)
    asked = navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  }
  if (!mic.ctx) {
    mic.ctx = new AudioContext();
    mic.ready = mic.ctx.audioWorklet ? mic.ctx.audioWorklet.addModule("voice.js") : Promise.resolve();
    // (A microphone refused at once closes the audio while voice.js still loads:
    // that load's failure is nobody's then. Waited for below, it still fails there.)
    mic.ready.catch(() => {});
  }
  const ctx = mic.ctx;
  ctx.resume().catch(() => {});
  let stream = null;
  try {
    if (asked) stream = await within(asked, 60000, "the phone didn't answer about the microphone");
    // Asked just now, the answer took a while: the lift that would have
    // started the audio came before it, so it's asked again.
    if (ctx.state !== "running") ctx.resume().catch(() => {});
    await within(Promise.all([mic.ready, micRunning(ctx)]), MIC_START, "the phone's audio didn't start");
  } catch (e) {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (gen === mic.gen) micReset();       // the next hold makes it all anew
    throw e;
  }
  if (gen !== mic.gen || mic.ctx !== ctx) {      // another hold took over meanwhile
    if (stream) stream.getTracks().forEach((t) => t.stop());
    return;
  }
  if (!stream) {
    if (mic.node && mic.node.port) mic.node.port.postMessage("reset");
    mic.stream.getTracks().forEach((t) => { t.enabled = true; });
    micWatch();
    return;
  }
  mic.stream = stream;
  stream.getTracks().forEach((t) => t.addEventListener("ended", () => { if (mic.stream === stream) micClose(); }));
  mic.source = mic.ctx.createMediaStreamSource(stream);
  if (mic.ctx.audioWorklet) {
    mic.node = new AudioWorkletNode(mic.ctx, "amarchy-mic");
    mic.node.port.onmessage = (e) => micHeard(e.data);
  } else {        // an older phone: the same, on the page itself (see voice.js)
    const down = downsampler(mic.ctx.sampleRate, micHeard);
    mic.node = mic.ctx.createScriptProcessor(4096, 1, 1);
    mic.node.onaudioprocess = (e) => down(e.inputBuffer.getChannelData(0));
  }
  const mute = mic.ctx.createGain();    // through to the speaker, silently: some browsers only run what reaches it
  mute.gain.value = 0;
  mic.source.connect(mic.node).connect(mute).connect(mic.ctx.destination);
  micWatch();
}

// Once the audio runs, whichever ask started it (a resume() iOS turned down
// can stay pending for good, so its promise isn't what's waited for).
function micRunning(ctx) {
  if (ctx.state === "running") return Promise.resolve();
  return new Promise((ok) => {
    const seen = () => {
      if (ctx.state !== "running") return;
      ctx.removeEventListener("statechange", seen);
      ok();
    };
    ctx.addEventListener("statechange", seen);
  });
}

// The finger lifted off the mic: a gesture the phone starts the audio in.
function micNudge() {
  if (mic.ctx && mic.ctx.state !== "running" && mic.ctx.state !== "closed") mic.ctx.resume().catch(() => {});
}

// A promise, or why not if it takes longer than ms.
function within(promise, ms, why) {
  let timer;
  return Promise.race([promise, new Promise((ok, no) => { timer = setTimeout(() => no(new Error(why)), ms); })])
    .finally(() => clearTimeout(timer));
}

// 20 ms of what the microphone hears, to whoever takes it (a dictation).
function micHeard(pcm) {
  mic.pieces++;
  if (new Int16Array(pcm).some((x) => x !== 0)) {
    mic.loud = mic.pieces;
    // Hearing at last (a phone's microphone takes a moment to come on): say so.
    if (mic.hears && mic.take) {
      const hears = mic.hears;
      mic.hears = null;
      hears();
    }
  }
  if (mic.take) mic.take(pcm);
}

// Held a moment and not a sound (no audio at all, or lately nothing but 0,
// which a real microphone never gives: what came first may be the last
// dictation's end): it's dead, so it's opened afresh, once, the dictation
// going on with the new one.
function micWatch() {
  clearTimeout(mic.watch);
  mic.pieces = mic.loud = 0;
  mic.watch = setTimeout(async () => {
    if (!mic.take || mic.fresh || (mic.pieces && mic.pieces - mic.loud < MIC_SILENT)) return;
    console.warn(`amarchy: the microphone gave ${mic.pieces ? "only silence" : "nothing"}; opening it afresh`);
    mic.fresh = true;
    micReset();
    try {
      await micOpen(true);
    } catch (e) {
      return;     // the server says no sound came
    }
    if (!mic.take) micRelease();      // let go meanwhile
  }, MIC_DEAD);
}

// What voice.js does, for a phone without AudioWorklet: the microphone's
// samples down to 16 kHz 16-bit, each the average of those it stands for,
// handed on 20 ms at a time.
function downsampler(rate, take) {
  const step = rate / 16000;
  let pos = 0, acc = 0, count = 0, out = new Int16Array(320), n = 0;
  return (ch) => {
    for (let i = 0; i < ch.length; i++) {
      acc += ch[i];
      count++;
      if (++pos >= step) {
        pos -= step;
        const v = Math.max(-1, Math.min(1, acc / count));
        out[n++] = v < 0 ? v * 0x8000 : v * 0x7fff;
        acc = count = 0;
        if (n === out.length) {
          take(out.buffer);
          out = new Int16Array(320);
          n = 0;
        }
      }
    }
  };
}

// Done dictating: off, but kept for the next time (see above).
function micRelease() {
  mic.take = mic.hears = null;
  clearTimeout(mic.watch);
  if (mic.stream) mic.stream.getTracks().forEach((t) => { t.enabled = false; });
  if (mic.ctx) mic.ctx.suspend().catch(() => {});
  clearTimeout(mic.idle);
  mic.idle = setTimeout(micLetGo, MIC_KEEP);
}

// Not dictating: the microphone and the audio let go entirely.
function micLetGo() {
  clearTimeout(mic.idle);
  if (mic.take || !(mic.stream || mic.ctx)) return;
  mic.gen++;        // an opening under way gives back what it gets
  micReset();
}

// Out of sight (another app, another tab, the phone locked): let it go.
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") micLetGo(); });
window.addEventListener("pagehide", micLetGo);

function micClose() {
  clearTimeout(mic.watch);
  if (mic.stream) mic.stream.getTracks().forEach((t) => t.stop());
  if (mic.source) mic.source.disconnect();
  if (mic.node) mic.node.disconnect();
  mic.stream = mic.source = mic.node = null;
}

// All of it gone, the audio too: the next time makes it anew.
function micReset() {
  micClose();
  if (mic.ctx) mic.ctx.close().catch(() => {});
  mic.ctx = mic.ready = null;
}

// ---- the keys in a menu
//
// A sheet, the group & sort menu, Claude's question, the phone's list: ↑/↓
// go from line to line (buttons side by side, as High · Normal · Low, are
// one line, ←/→ go along it), Home/End to the first and the last, ↵ or Space
// picks, Esc closes. One opened with the keys has its cursor on its first
// line (or the one that's on) at once; one opened with a tap or a click,
// once you press an arrow.

const lastInput = { keys: false };
window.addEventListener("keydown", (e) => { if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) lastInput.keys = true; }, true);
window.addEventListener("pointerdown", () => { lastInput.keys = false; }, true);

// Keys at hand (a computer's, or once a key is pressed): the board's card
// and the chat's message they're on lit (.keyed: ui.css, chat.css). On a
// phone's touch, no ring on what nobody's keys are on.
function keyedOn(on) { document.documentElement.classList.toggle("keyed", on); }
window.addEventListener("keydown", (e) => { if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) keyedOn(true); }, true);
window.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" && !app.desk) keyedOn(false); }, true);

// What the cursor can be on in a menu (fields too: Tab goes to them).
function menuItems(box, fields) {
  const sel = fields ? "button, [tabindex='0'], textarea, input" : "button, [tabindex='0']";
  // A menu's ✕ is Tab's, not the arrows': they start on what it's for.
  return Array.from(box.querySelectorAll(sel)).filter((el) => !el.disabled && el.getClientRects().length
    && (fields || !el.matches(".sheet-close, .menu-close, .ui-scroll-go")));
}

// The line an item is on: its row of buttons side by side, or itself.
function menuLine(box, el) {
  const line = el.closest(".seg, .moves, .row-btns");
  return line && box.contains(line) && line !== box ? line : el;
}

// Where the cursor goes on a line: the button that's on, else its first.
function lineStart(items, line) {
  const on = items.filter((el) => line.contains(el));
  return on.find((el) => el.classList.contains("on")) || on[0];
}

// Where the cursor starts: what's on in a list of choices, else the first line.
function menuStart(box) {
  const items = menuItems(box);
  const on = items.find((el) => el.classList.contains("on") && el.closest(".menu, [role=menu]"));
  return on || (items[0] && lineStart(items, menuLine(box, items[0])));
}

// The keys, for a menu in box. close: what Esc does (none, Esc does
// nothing). trap: Tab stays inside it (a sheet over the page).
function menuKeys(box, { close, trap } = {}) {
  box.addEventListener("keydown", (e) => {
    if ((e.ctrlKey && e.altKey) || e.metaKey || e.defaultPrevented) return;
    const typing = e.target.matches("input, textarea");
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === "Escape") {
      if (typing) { stop(); (menuStart(box) || box).focus(); return; }      // out of the field, into the menu
      if (close) { stop(); close(); }
      return;
    }
    if (e.key === "Tab" && trap) {
      const all = menuItems(box, true);
      if (!all.length) return;
      const at = all.indexOf(document.activeElement);
      const to = at < 0 ? (e.shiftKey ? all.length - 1 : 0) : (at + (e.shiftKey ? -1 : 1) + all.length) % all.length;
      stop();
      all[to].focus();
      return;
    }
    if (typing || e.altKey || e.ctrlKey) return;
    const items = menuItems(box);
    if (!items.length) return;
    const cur = items.indexOf(document.activeElement);
    const lines = [];
    for (const el of items) { const l = menuLine(box, el); if (!lines.includes(l)) lines.push(l); }
    let to = null;
    if (cur < 0) {      // on the menu itself: the first arrow starts it
      if (["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft", "Home"].includes(e.key)) to = menuStart(box);
      else if (e.key === "End") to = lineStart(items, lines[lines.length - 1]);
    } else {
      const line = menuLine(box, items[cur]);
      const at = lines.indexOf(line);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const next = lines[at + (e.key === "ArrowDown" ? 1 : -1)];
        if (next) to = lineStart(items, next);
        else { stop(); return; }
      } else if (e.key === "Home") to = lineStart(items, lines[0]);
      else if (e.key === "End") to = lineStart(items, lines[lines.length - 1]);
      else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && line !== items[cur]) {
        const along = items.filter((el) => line.contains(el));
        to = along[along.indexOf(items[cur]) + (e.key === "ArrowRight" ? 1 : -1)];
        if (!to) { stop(); return; }
      }
    }
    if (!to) return;
    stop();
    to.focus();
  });
}

// Puts the cursor in a menu just opened: on its first line when you opened
// it with the keys, else on the menu itself, for an arrow to start it.
function menuFocus(box) {
  const start = lastInput.keys && menuStart(box);
  if (start) start.focus();
  else box.focus({ preventScroll: true });
}

// Draws a menu anew with the cursor kept where it was: on the same thing
// (the same chat's card and the same button on it, the same group's head),
// or the same words, or else the same place.
// Only the one it lands on is measured (in sight?): a redraw doesn't lay
// out the whole page (the board's, every second while chats work).
const FOCUSABLE = "button, [tabindex='0'], textarea, input, summary, a[href]";
function keepFocus(box, fill) {
  const el = document.activeElement;
  // The keys aren't in it: nothing to keep.
  if (!el || el === box || !box.contains(el) || !el.matches(FOCUSABLE)) return fill();
  const items = () => Array.from(box.querySelectorAll(FOCUSABLE)).filter((x) => !x.disabled);
  const was = items();
  const at = was.indexOf(el);
  const where = (x) => {
    // What it's on (a chat's card, a group), and which of its kind there:
    // a card's pill says "5m ago" now and "Working" later, its place moves.
    const on = x.closest("[data-id], details, section");
    const scope = on && box.contains(on) ? on : box;
    const same = [...scope.querySelectorAll(x.tagName)].filter((y) => y.className === x.className);
    return `${scope === box ? "" : scope.dataset.id ? `#${scope.dataset.id}` : scope.className}|${x.tagName}|${x.className}|${same.indexOf(x)}`;
  };
  const key = where(el);
  fill();
  const can = (x) => x.getClientRects().length;
  const now = items();
  const text = (x) => x.getAttribute("aria-label") || x.textContent;
  const to = [now.find((x) => where(x) === key),
              now.find((x) => x.className === el.className && text(x) === text(el)),
              now[Math.min(at, now.length - 1)]].find((x) => x && can(x)) || now.find(can);
  if (to) to.focus({ preventScroll: true });
  else if (box.tabIndex === -1) box.focus({ preventScroll: true });
}

// ---- sheets
//
// A sheet over the page, with the keys of a menu, and four ways out that
// work on a phone as on a computer: its ✕ (at its top right, kept there as
// it scrolls), a tap on the shade around it, Esc, and (on a phone) a swipe
// down. A sheet opened from another is laid over it: closing it goes back to
// the one under it (closeSheet), what finishes the job closes them all
// (closeSheets). One with the key of one already open (the same sheet drawn
// anew, or gone back to) takes its place, and whatever was over it goes.
//
// On a phone it's a card in from the bottom that leaves a band of the shade
// under the status bar, however tall it is: that band is the shade you tap
// to close it (the status bar's own taps are iOS's).
function sheet(...kids) {
  const opts = kids[0] && !(kids[0] instanceof Node) && typeof kids[0] === "object" ? kids.shift() : {};
  const open = Array.from(document.querySelectorAll(".sheet-back"));
  const same = opts.key ? open.findIndex((s) => s.key === opts.key) : -1;
  const below = same < 0 ? open : open.slice(0, same);
  const under = below[below.length - 1] || null;
  const now = document.activeElement;
  // Back to where the keys were when it's gone: in the sheet under it, what
  // opened it; over the page, a field, or what they'd got to (on a
  // computer, not what a click left them on, as a row you right-clicked).
  const returnTo = same >= 0 ? open[same].returnTo
    : under ? (under.contains(now) ? now : null)
    : now && (now.matches("input, textarea, :focus-visible") || !app.desk) ? now : null;
  for (const s of open.slice(below.length)) s.remove();
  if (under) under.hidden = true;
  const close = h("button", { class: "sheet-close", "aria-label": "Close", title: "Close (Esc)", onclick: () => closeSheet() }, glyph("close"));
  const head = kids[0] && kids[0].classList && kids[0].classList.contains("head") ? kids[0] : h("div", { class: "head" });
  head.append(close);
  const card = h("div", { class: "sheet", role: "dialog", "aria-modal": "true", tabindex: "-1" }, head, ...kids.filter((k) => k !== head));
  const heading = head.querySelector("h2");
  if (heading) card.setAttribute("aria-label", heading.textContent);
  // The shade closes it: a tap that began on it as well as ended there (not
  // the end of the long press that opened it, nor a swipe out of the card).
  let downOnShade = false;
  const back = h("div", { class: `sheet-back${opts.cls ? ` ${opts.cls}` : ""}${same >= 0 ? " again" : under ? " over" : ""}`,
                          onpointerdown: (e) => { downOnShade = e.target === back; },
                          onclick: (e) => { if (e.target === back && downOnShade) closeSheet(); downOnShade = false; } }, card);
  // A finger moving on the shade moves nothing: not the page under it (in
  // the home-screen app the page is a little taller than the screen), which
  // would swallow the tap as a scroll.
  back.addEventListener("touchmove", (e) => { if (e.target === back) e.preventDefault(); }, { passive: false });
  back.key = opts.key || null;
  back.returnTo = returnTo;
  menuKeys(card, { close: closeSheet, trap: true });
  swipeToClose(back, card);
  document.body.append(back);
  menuFocus(card);
  return back;
}

// A sheet's title, with a small-caps line under it.
function sheetHead(text, meta) {
  return h("div", { class: "head" }, h("h2", {}, text), meta ? h("div", { class: "meta" }, meta) : null);
}

// The sheet on top goes, and the one under it (if any) is back, drawn anew
// (what you changed over it shows), the keys where they were in it.
function closeSheet() {
  const open = Array.from(document.querySelectorAll(".sheet-back"));
  const top = open.pop();
  if (!top) return;
  const had = top.contains(document.activeElement) || document.activeElement === document.body;
  top.remove();
  const under = open.pop();
  if (under) {
    under.hidden = false;
    under.classList.add("again");
    if (under.redraw) under.redraw();
  }
  if (!had) return;
  const to = top.returnTo;
  if (under) {
    if (to && under.contains(to) && (app.desk || lastInput.keys)) to.focus({ preventScroll: true });
    else under.querySelector(".sheet").focus({ preventScroll: true });
    return;
  }
  if (!(app.desk || lastInput.keys)) return;
  if (to && to !== document.body && to.isConnected) to.focus({ preventScroll: true });
  else if (app.desk) deskRefocus();     // desk.js: the chat, or the terminal you were in
}

// Every sheet goes: what you did in them is done.
function closeSheets() {
  while (document.querySelector(".sheet-back")) closeSheet();
}

// On a phone, a sheet follows a finger that pulls it down (from its top, or
// anywhere once it's scrolled to the top), and goes when let go far enough
// down or fast; else it's back in place.
function swipeToClose(back, card) {
  let from = null, dragging = false, dy = 0;
  const skip = ".crop-frame, input, textarea, .seg.wrap, .keys, .theme-grid";
  card.addEventListener("touchstart", (e) => {
    if (app.desk || e.touches.length !== 1 || e.target.closest(skip)) { from = null; return; }
    const t = e.touches[0];
    from = { x: t.clientX, y: t.clientY, at: e.timeStamp, head: !!e.target.closest(".head") };
    dragging = false;
    dy = 0;
  }, { passive: true });
  card.addEventListener("touchmove", (e) => {
    if (!from) return;
    const t = e.touches[0];
    const dx = t.clientX - from.x;
    dy = t.clientY - from.y;
    if (!dragging) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { from = null; return; }      // sideways: not this
      if (dy < 8) { if (dy < -8) from = null; return; }
      if (!from.head && card.scrollTop > 0) { from = null; return; }      // the card scrolls up first
      dragging = true;
      card.classList.add("dragging");
    }
    e.preventDefault();
    card.style.transform = `translateY(${Math.max(0, dy)}px)`;
  }, { passive: false });
  const end = (e) => {
    if (!from || !dragging) { from = null; return; }
    const fast = dy / Math.max(1, e.timeStamp - from.at) > 0.6;
    from = null;
    dragging = false;
    card.classList.remove("dragging");
    if (dy > Math.min(140, card.offsetHeight / 3) || (fast && dy > 30)) {
      card.style.transform = "translateY(100%)";
      back.classList.add("leaving");
      setTimeout(() => { if (back.isConnected && !back.nextElementSibling?.matches(".sheet-back")) closeSheet(); }, 160);
    } else card.style.transform = "";
  };
  card.addEventListener("touchend", end);
  card.addEventListener("touchcancel", end);
}

// The new chat, a screen of its own (tasks.js boardCompose, #/new), as a
// chat that hasn't begun: "What do you want to do?", the box (a chat's,
// uiComposer: a picture, the mic, Send), and under it what it starts with,
// each a tap to change: the project (the one you pick, else the last one
// you used, never one guessed from what you write; in the box, Tab opens
// your projects, the keys in its search: type a few letters, Enter; Esc
// closes it), where it runs (with two or more machines), the model (the
// host's for every new chat: Opus until you pick another here, for this
// chat and the ones after, on every device) and how hard it thinks. With a
// keyboard Enter starts it (Shift+Enter, a new line); Esc leaves, to the
// board on Agents (Ctrl+Alt+←: the board where you were), what you wrote
// kept for the next time (no Claude here to stop: tasks.js boardKeys); on a
// phone its return is a new line, the arrow starts it. wide: a computer's
// layout (keys, the middle of the window). Started, it isn't opened: you're
// on the board's Projects, its card at work there, as after sending any
// chat something.
// started(job): it's on its way (the box empties at once); starting(job,
// on): its card while the server sets it up, off once it's up or it
// failed; failed(): it didn't start, called while you're still on the
// board (else its words wait in New chat's draft, and a toast says so).
function newChat({ wide = false, started = null, starting = null, failed = null } = {}) {
  let repo = store.get("last-project");
  // A keyboard's: Enter starts it (the chat's box does the same, chat.js).
  const keys = () => wide || matchMedia("(hover: hover) and (pointer: fine)").matches;
  // The project, first under the box: a tap, your projects in your order
  // (and New project…).
  const projectLabel = h("b", { class: "name" });
  const projectPick = h("button", { class: "pick project", type: "button", "aria-label": "Project: where Claude works on it", "aria-haspopup": "menu",
                                    onclick: () => pickProject() }, glyph("project", "project"), projectLabel, glyph("down"));
  const modelLabel = h("b", { class: "name" });
  const modelPick = h("button", { class: "pick model", type: "button", "aria-label": "Model: which model answers", "aria-haspopup": "menu",
                                  onclick: () => pickModel() }, h("span", { class: "in" }, "on"), modelLabel, glyph("down"));
  const effortLabel = h("b", { class: "name" });
  const effortPick = h("button", { class: "pick effort", type: "button", "aria-label": "Effort: how hard Claude thinks", "aria-haspopup": "menu",
                                   onclick: () => pickEffort() }, effortLabel, glyph("down"));
  // Where it runs (machines.js), with two or more machines: the last one
  // used for the project first; one without the project clones it first.
  let where = null, wherePicked = false;
  const whereLabel = h("b", { class: "name" });
  const wherePickEl = h("button", { class: "pick where", type: "button", "aria-label": "Where: the machine it runs on", "aria-haspopup": "menu", hidden: true,
                                    onclick: () => wherePick(repo, where, (m) => { where = m; wherePicked = true; update(); field.focus({ preventScroll: true }); }) },
    glyph("machine", "machine"), whereLabel, glyph("down"));
  const whereNote = h("span", { class: "why where-note", hidden: true });
  const field = h("textarea", { rows: 1, placeholder: "Describe the task", enterkeyhint: keys() ? "go" : "enter",
                                "aria-label": "What do you want to do?",
                                oninput: () => { store.set("draft:new", field.value); grow(); buttons(); },
                                onkeydown: (e) => {
                                  // Dictating: Enter or Escape stops it, the words stay here (dictate.js), unsent.
                                  if (dictate.keyStops(e)) { e.preventDefault(); e.stopPropagation(); return; }
                                  if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
                                  // Tab (Shift+Tab too): your projects, the keys in their search, to type one's name.
                                  if (e.key === "Tab") {
                                    e.preventDefault(); e.stopPropagation();
                                    return pickProject({ typing: true });
                                  }
                                  // A keyboard's: Enter starts it (Shift+Enter, a new line).
                                  if (e.key === "Enter" && !e.shiftKey && keys()) { e.preventDefault(); start(); }
                                } });
  field.value = renumberImages(store.get("draft:new") || "", null);      // (its pictures aren't kept: nor their names)
  // Pictures that go with it (a screenshot pasted, dropped, or picked): its
  // first message's, as a chat's tray has them (chat.js).
  let tray = [];
  const trayEl = h("div", { class: "tray", hidden: true });
  const drawTray = () => {
    trayEl.hidden = !tray.length;
    const shots = () => tray.filter((x) => x.url).map((x) => ({ src: x.url, label: imageLabel(x.n) }));
    trayEl.replaceChildren(...tray.map((a) => h("div", { class: `att image${a.url ? "" : " busy"}`, title: imageLabel(a.n) },
      a.url ? uiShot({ src: a.url, label: imageLabel(a.n), alt: a.name, shots }) : spinner(),
      h("button", { class: "att-x", type: "button", "aria-label": `Take ${imageLabel(a.n)} off`, title: "Take it off",
                    onclick: () => { takeOff(a); field.focus(); } },
        icon("failed")))));
    buttons();
  };
  // Named where you type ([Image #1]), as in a chat's box; one taken off:
  // its name out of the words, the ones after it counted again.
  const named = () => { store.set("draft:new", field.value); grow(); buttons(); };
  const takeOff = (a) => {
    a.removed = true;
    tray = tray.filter((x) => x !== a);
    if (a.url) URL.revokeObjectURL(a.url);
    const map = new Map([[a.n, null]]);
    tray.forEach((x, i) => { if (x.n !== i + 1) map.set(x.n, i + 1); x.n = i + 1; });
    field.value = renumberImages(field.value, map);
    named();
    drawTray();
  };
  const addFiles = (files) => {
    for (const f of files) {
      if (!f) continue;
      if (!/^image\//.test(f.type) || /svg/.test(f.type)) { toast(`${f.name || "That file"}: only pictures go with a new chat (files, once it's started)`); continue; }
      if (tray.length >= IMAGES_MAX) { toast(`${IMAGES_MAX} pictures at most`); break; }
      const a = { name: f.name || "image" };
      tray.push(a);
      a.n = tray.length;
      placeImageName(field, a.n);
      named();
      claudeImage(f).then(async (img) => {
        if (a.removed) return;
        Object.assign(a, { type: img.type, data: await base64Of(img), url: URL.createObjectURL(img) });
        drawTray();
      }).catch(() => { if (!a.removed) takeOff(a); toast(`This browser can't read ${a.name}`); });
    }
    drawTray();
  };
  // Pasted: a picture goes with it (text pasted is text, even when an image of it comes along).
  field.addEventListener("paste", (e) => {
    const d = e.clipboardData;
    const files = d ? Array.from(d.files || []) : [];
    if (!files.length || (d.getData("text/plain") || "").trim()) return;
    e.preventDefault();
    addFiles(files);
  });
  const imgBtn = uiComposerButton("pic", "Add a picture", glyph("image"),
    async () => { const f = await pickFiles("image/*", { multiple: true }); if (f.length) addFiles(f); field.focus(); },
    { title: "Add a picture (or paste one, or drop it here)" });
  const send = uiComposerButton("send", "Start the chat", glyph("send"), () => start(), { title: keys() ? "Start (Enter)" : null });
  const micBtn = uiComposerButton("mic", "Dictate (hold, or tap and tap again)", glyph("mic"), null, { hidden: true });
  // What you say, into the box (dictate.js).
  let saying = null;
  const dictate = new Dictate({ field, button: micBtn,
                                changed: () => { store.set("draft:new", field.value); grow(); buttons(); },
                                state: (text) => { saying = text; buttons(); } });
  const box = uiComposer({ field, top: trayEl, before: [imgBtn], after: [micBtn, send], cls: "new" });
  const under = h("div", { class: "new-under" }, projectPick, wherePickEl, whereNote, modelPick, effortPick);
  const el = h("div", { class: `start-chat${wide ? " wide" : ""}` },
    h("h1", { class: "new-title" }, "What do you want to do?"), box, under);
  // Dropped on it: the pictures go with it too.
  const files = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
  el.addEventListener("dragover", (e) => { if (files(e)) { e.preventDefault(); el.classList.add("dropping"); } });
  el.addEventListener("dragleave", (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove("dropping"); });
  el.addEventListener("drop", (e) => {
    el.classList.remove("dropping");
    if (!files(e)) return;
    e.preventDefault();
    addFiles(Array.from(e.dataTransfer.files || []));
    field.focus();
  });
  const projects = () => whereProjects();       // every machine's (machines.js); this one's alone with one
  const grow = () => uiFitField(field, { max: window.innerHeight * 0.4, extra: 2 });
  const buttons = () => {
    const none = !projects().length;
    send.disabled = none || !field.value.trim() || dictate.on() || tray.some((a) => !a.data);
    imgBtn.hidden = none;
    under.hidden = !app.view;
    // No project yet: under the box only the way to add one.
    for (const b of [wherePickEl, modelPick, effortPick]) b.classList.toggle("none", none);
    micBtn.hidden = none;
    dictate.draw();
    micBtn.classList.toggle("on", dictate.on() && dictate.run.held);
    box.classList.toggle("listening", saying !== null);
    field.placeholder = none ? (app.view ? "Add a project first" : "Connecting…") : saying !== null ? saying : "Describe the task";
  };
  const update = () => {
    const ps = projects();
    if (added && ps.some((p) => p.name === added)) added = null;      // the list has it now
    if (ps.length && !added && !ps.some((p) => p.name === repo)) repo = ps[0].name;
    const on = ps.find((p) => p.name === repo);
    projectLabel.textContent = ps.length && repo ? projectName(repo) : "Add a project";
    projectPick.title = `Where Claude works on it${on && on.sessions ? ` (${on.sessions} chat${on.sessions === 1 ? "" : "s"} there now)` : ""}: a tap for another${keys() ? ", or Tab in the box" : ""}`;
    // Where: shown with two or more machines that answer.
    const ms = whereMachines();
    if (!wherePicked || !ms.some((m) => where && m.name === where.name)) { where = whereFor(repo); wherePicked = false; }
    // On a Gemini or Codex model, where that agent is: a machine that has it, unless you picked one.
    const gemini = /^gemini-/.test(model());
    const codex = CODEX_MODEL_RE.test(model());
    if (gemini && !wherePicked && !geminiAt(where).length && geminiMachine()) where = geminiMachine();
    if (codex && !wherePicked && !codexAt(where).length && codexMachine()) where = codexMachine();
    wherePickEl.hidden = !whereShown();
    whereLabel.textContent = where ? where.label : "";
    wherePickEl.title = "Where it runs: the machine its worktree, Claude and terminal are on";
    const clones = !wherePickEl.hidden && where && repo && !machineHas(where, repo);
    const noGemini = gemini && !wherePickEl.hidden && where && !geminiAt(where).length;
    const noCodex = codex && !wherePickEl.hidden && where && !codexAt(where).length;
    whereNote.hidden = !clones && !noGemini && !noCodex;
    whereNote.textContent = noGemini ? `Gemini isn't set up on ${where.label}`
      : noCodex ? `Codex isn't set up on ${where.label}`
      : clones ? `cloned on ${where.label} first` : "";
    modelLabel.textContent = modelName(model(), models()) || model();
    modelPick.title = "Which model answers: every new chat starts on it, until you pick another";
    effortPick.hidden = !effortsOf(modelOf(model(), models())).length;
    effortLabel.textContent = effortName(effort()) || "Auto";
    effortPick.title = `How hard ${modelAgent()} thinks: every new chat starts on it, until you pick another`;
    buttons();
  };
  // The models Claude said there are (the newest Claude's), else the short
  // list; then Gemini's, then Codex's (bin/amarchy "Gemini", "Codex").
  const models = () => {
    const all = (app.view && app.view.models) || [];
    const claude = all.filter((x) => x.harness !== "gemini" && x.harness !== "codex");
    return [...(claude.length ? claude : FALLBACK_MODELS), ...geminiModels(), ...codexModels()];
  };
  // Gemini's and Codex's models: the machine the chat runs on's (set up there),
  // else those of another machine of yours that has it, each saying where (picked,
  // the chat runs there).
  const geminiAt = (m) => (!m || m.me ? ((app.view && app.view.models) || []).filter((x) => x.harness === "gemini") : geminiOf(m));
  const geminiModels = () => {
    const here = geminiAt(where);
    if (here.length) return here;
    const other = geminiMachine();
    return other ? geminiOf(other).map((x) => ({ ...x, machine: other.name,
                                                 description: `On ${other.label}${x.description ? ` · ${x.description}` : ""}` })) : [];
  };
  const codexAt = (m) => (!m || m.me ? ((app.view && app.view.models) || []).filter((x) => x.harness === "codex") : codexOf(m));
  const codexModels = () => {
    const here = codexAt(where);
    if (here.length) return here;
    const other = codexMachine();
    return other ? codexOf(other).map((x) => ({ ...x, machine: other.name,
                                                description: `On ${other.label}${x.description ? ` · ${x.description}` : ""}` })) : [];
  };
  // Who answers on the model picked: Gemini, Codex, or Claude.
  const modelAgent = () => {
    const m = modelOf(model(), models());
    if ((m && m.harness === "gemini") || /^gemini-/.test(model())) return "Gemini";
    if ((m && m.harness === "codex") || CODEX_MODEL_RE.test(model())) return "Codex";
    return "Claude";
  };
  const model = () => (app.view && app.view.new_model) || "opus";
  // How hard it thinks: the one picked for new chats, else the model's own
  // (auto: as Claude was last seen on it), else unknown ("").
  const newEffort = () => (app.view && app.view.new_effort) || "auto";
  const effort = () => {
    if (newEffort() !== "auto") return newEffort();
    const m = modelOf(model(), models());
    return ((app.view && app.view.default_efforts) || {})[(m && m.resolvedModel) || model()] || "";
  };
  const setEffort = async (e) => {
    const was = newEffort();
    if (app.view) app.view.new_effort = e;
    update();
    field.focus({ preventScroll: true });
    if (e === was) return;
    try {
      await api("/api/new/effort", { effort: e });
      toast(e === "auto" ? `New chats think as ${modelAgent()} picks for the model` : `New chats think at ${effortName(e)}`);
    } catch (err) {
      if (app.view) app.view.new_effort = was;
      update();
      toast(err.message);
    }
  };
  const setModel = async (m) => {
    const was = model();
    if (app.view) app.view.new_model = m.value;
    // A Gemini only another machine has: the chat runs there.
    const there = m.machine && whereMachines().find((x) => x.name === m.machine);
    if (there) { where = there; wherePicked = true; }
    update();
    field.focus({ preventScroll: true });
    if (m.value === was) return;
    try {
      await api("/api/new/model", { model: m.value });
      toast(`New chats start on ${m.displayName || m.value}`);
    } catch (e) {
      if (app.view) app.view.new_model = was;
      update();
      toast(e.message);
    }
  };
  // The main ones (opus, sonnet...: each its latest), the dated versions under "Other versions…".
  const pickModel = () => {
    const list = models(), on = modelOf(model(), list);
    const main = list.filter(mainModel);
    const others = list.filter((x) => !main.includes(x));
    const row = (x) => ({ label: x.displayName || x.value, detail: x.description || "", icon: on && on.value === x.value ? "check" : "",
                          act: () => setModel(x) });
    if (app.desk) return picker({ title: "Which model answers? New chats start on it", placeholder: "Model", items: [
      ...(main.length ? main : list).map(row),
      ...(main.length && others.length ? [{ label: "Other versions…", always: true, group: () => ({ title: "Other versions", items: others.map(row) }) }] : [])] });
    const item = (x) => h("button", { class: `menu-item${on && on.value === x.value ? " on" : ""}`, onclick: () => { closeSheets(); setModel(x); } },
      h("span", { class: "label" }, x.displayName || x.value, x.description ? h("small", {}, x.description) : null),
      on && on.value === x.value ? glyph("check", "val") : null);
    const rest = h("div", { class: "menu", hidden: true }, ...others.map(item));
    sheet(sheetHead("Model", "Which model answers: new chats start on it"),
      h("div", { class: "menu" }, ...(main.length ? main : list).map(item)),
      main.length && others.length ? h("button", { class: "control wide", onclick: (e) => { rest.hidden = false; e.currentTarget.remove(); } }, "Other versions…") : null,
      main.length && others.length ? rest : null);
  };
  // How hard it thinks: the levels the model takes, and Auto (the model's own).
  const pickEffort = () => {
    const levels = [...effortsOf(modelOf(model(), models())), "auto"];
    const now = newEffort();
    if (app.desk) return picker({ title: `How hard ${modelAgent()} thinks? New chats start on it`, placeholder: "Effort",
      items: levels.map((e) => ({ label: EFFORT_WORDS[e].label, detail: e === "auto" ? `What ${modelAgent()} picks for the model` : EFFORT_WORDS[e].about,
                                  icon: now === e ? "check" : "", on: now === e,
                                  act: () => setEffort(e) })) });
    sheet(sheetHead("Effort", `How hard ${modelAgent()} thinks: new chats start on it`),
      h("div", { class: "menu" }, ...levels.map((e) => h("button", { class: `menu-item${now === e ? " on" : ""}`, onclick: () => { closeSheets(); setEffort(e); } },
        h("span", { class: "label" }, EFFORT_WORDS[e].label, h("small", {}, e === "auto" ? `What ${modelAgent()} picks for the model` : EFFORT_WORDS[e].about)),
        now === e ? glyph("check", "val") : null))));
  };
  const choose = (p) => { repo = p; store.set("last-project", repo); update(); field.focus({ preventScroll: true }); };
  // Your projects, in your order, the one it starts in lit; New project… at
  // the end. typing (Tab in the box): the keys in its search, on the phone's
  // layout too (a computer's picker always has them there).
  const pickProject = ({ typing = false } = {}) => {
    const ps = projects();
    if (!ps.length) return app.desk ? newProject() : newProjectSheet(use);
    uiMenu("Which project?", [
      ...ps.map((p) => ({ label: projectName(p.name), icon: "project", on: p.name === repo,
                          detail: p.sessions ? `${p.sessions} chat${p.sessions === 1 ? "" : "s"}` : "",
                          act: () => choose(p.name) })),
      { label: "New project…", icon: "plus", always: true, act: () => (app.desk ? newProject() : newProjectSheet(use)) }],
    { search: "Project", typing });
  };
  // A project just added: the next chat starts there (once the list has it).
  let added = null;
  const use = (project) => {
    repo = added = project;
    store.set("last-project", project);
    update();
    field.focus();
  };
  // Started the moment you start it: the box empties and goes, its card
  // ("Starting…") is on the board while the server makes its worktree, and
  // the chat's own card takes its place once it's up. You stay where you
  // were, on with the rest. Should it not start: why, and your words (and
  // pictures) back in the box.
  const start = async () => {
    if (!field.value.trim() || !repo) return;
    if (tray.some((a) => !a.data)) return toast("A picture is still on its way: a moment");
    const job = { repo, text: field.value, pics: tray.slice(), model: model(), effort: newEffort(), where: whereShown() ? where : null };
    const images = job.pics.map((a) => ({ type: a.type, data: a.data }));
    tray = [];
    drawTray();
    field.value = "";
    store.set("draft:new", "");
    store.set("last-project", repo);
    if (job.where) store.set(WHERE_KEY(repo), job.where.name);      // this project's next chat: there too
    wherePicked = false;
    grow();
    update();
    field.blur();
    if (starting) starting(job, true);
    if (started) started(job);
    // It didn't start: your words (and pictures) back in the box, with what
    // you wrote there since; the box open again if you're still on the board
    // (not over a chat you opened meanwhile: kept for your next New chat).
    const back = (why) => {
      if (starting) starting(job, false);
      // Its pictures first: the tray's now counted after them, in the words too.
      const map = new Map();
      for (const x of tray) { map.set(x.n, x.n + job.pics.length); x.n += job.pics.length; }
      const now = renumberImages(field.value.trim(), map);
      field.value = now ? `${job.text}\n${now}` : job.text;
      store.set("draft:new", field.value);
      tray = [...job.pics, ...tray];
      repo = job.repo;
      drawTray();
      grow();
      update();
      const home = !app.session && !(typeof desk !== "undefined" && desk.current);
      if (home && failed) failed(job);
      toast(`${why}. ${home ? "Your words are back in the box" : "Your words wait in New chat"}`);
    };
    // Up: its row in the list, set up (its worktree made). False: gone from
    // the list instead (it couldn't be set up: the server let it go), or not
    // in it within a minute of being online.
    const up = (id) => new Promise((done) => {
      let seen = false, until = Date.now() + 60000;
      const look = () => {
        const s = app.view && app.view.sessions.find((x) => x.id === id);
        if (s && !s.setup) return done(true);
        if (s) seen = true;
        if (!app.online) until = Date.now() + 60000;
        if (!s && (seen || Date.now() > until)) return done(false);
        setTimeout(look, 200);
      };
      look();
    });
    const on = job.where && !job.where.me ? ` on ${job.where.label}` : "";
    try {
      job.id = await whereStart(job.where, { repo: job.repo, prompt: job.text.replace(/\s+$/, ""), model: job.model, effort: job.effort, ...(images.length ? { images } : {}) },
                                (words) => toast(words));
    } catch (e) {
      return back(`Didn't start${on}: ${e.message}`);
    }
    // Its card says Starting… until the chat's own is there (board: boardStarting).
    toast(`Started in ${projectName(job.repo)}${on}: it shows under At work`);
    if (job.id && !(await up(job.id))) return back(`Didn't start in ${projectName(job.repo)}: it couldn't be set up`);
    for (const a of job.pics) if (a.url) URL.revokeObjectURL(a.url);
    if (starting) starting(job, false);
  };
  requestAnimationFrame(() => { grow(); update(); });
  return { el, update, use, dictate, focus: () => field.focus({ preventScroll: true }), field, addFiles, tray: () => tray, repo: () => repo };
}

// ---- what you shared into amarchy (bin/amarchy's "sharing into amarchy")
//
// A screenshot shared from the phone's share sheet (an iPhone's Shortcut,
// Android's own) waits on the host until a chat takes it, and shows here on
// every screen of yours: "Send" on a chat sends it as it is; the chat itself
// opens with it in the box (Chat.takeShare), to say more first. Closed
// without either, it's let go.

let shareInbox = null;      // {id: the chat's, files, text}: for that chat's box (Chat.takeShare)
let shareShown = null;      // the share whose sheet this page showed

function shareCheck() {
  const s = app.view && app.view.share;
  const open = document.querySelector(".sheet-back.share");
  if (open && (!s || open.shareId !== s.id)) {       // taken on another screen, or another came
    open.taken = true;
    if (open === Array.from(document.querySelectorAll(".sheet-back")).pop()) closeSheet();
    else open.remove();
  }
  // More of the same share came (a second picture, the words with them): its sheet again, with all of it.
  if (s && open && open.shareId === s.id && !open.taken && !open.classList.contains("busy") && (open.sharePictures !== s.pictures || open.shareText !== (s.text || "")) && app.view.sessions) {
    open.taken = true;      // (not let go on the host: it's the same share)
    open.remove();
    shareShown = null;
  }
  if (s && s.id !== shareShown && app.view.sessions) shareSheet(s);
}

function shareSheet(s) {
  shareShown = s.id;
  const pics = Array.from({ length: s.pictures }, (_, i) => `/api/share/${i}?id=${encodeURIComponent(s.id)}`);
  const chats = app.view.sessions.filter((x) => !x.setup);
  let busy = false;
  const take = async (x, send) => {
    if (busy) return;
    busy = true;
    back.classList.add("busy");
    try {
      const files = await Promise.all(pics.map(async (src, i) => {
        const r = await fetch(src);
        if (!r.ok) throw new Error("It's gone: share it again");
        const b = await r.blob();
        return new File([b], `shared-${i + 1}.${(b.type.split("/")[1] || "png").replace("jpeg", "jpg")}`, { type: b.type });
      }));
      if (send) {
        const images = [];
        for (const f of files) {
          const img = await claudeImage(f).catch(() => { throw new Error("This browser can't read that picture: open the chat on the phone"); });
          images.push({ type: img.type, data: await base64Of(img) });
        }
        const r = await sendTo(x.id, { text: s.text || "", ...(images.length ? { images } : {}) });
        toast(r.waking ? "Sent: waking Claude with it…" : `Sent to ${x.task || "the chat"}`);
      } else {
        shareInbox = { id: x.id, files, text: s.text || "" };
      }
      back.taken = true;
      api("/api/share/clear", { id: s.id }).catch(() => {});
      closeSheets();
      go(`#/s/${encodeURIComponent(x.id)}`);
      // Already open: it takes it now (else as it opens).
      const chat = app.desk ? desk.chat : app.session && app.session.chat;
      if (!send && chat && chat.id === x.id) chat.takeShare();
    } catch (e) {
      toast(e.message);
    }
    busy = false;
    back.classList.remove("busy");
  };
  const row = (x) => h("div", { class: "share-row" },
    h("button", { class: "share-open", title: "Open it with this in the box, to say more", onclick: () => take(x, false) },
      taskText(x.task || "New chat", x.task ? "" : "untitled"),
      h("small", {}, [projectName(x.repo), statusLine(x)].filter(Boolean).join(" · "))),
    h("button", { class: "control share-send", onclick: () => take(x, true) }, "Send"));
  const n = s.pictures;
  const back = sheet({ key: "share" },
    sheetHead(n > 1 ? `Send these ${n} pictures to a chat` : n ? "Send this picture to a chat" : "Send this to a chat",
              "Send it, or tap a chat to say more"),
    h("div", { class: "share-preview" }, ...pics.map((src) => h("img", { src, alt: "What you shared" })),
      s.text ? h("p", { class: "share-text" }, s.text) : null),
    chats.length ? h("div", { class: "share-list" }, ...chats.map(row))
      : h("p", { class: "note" }, "No chats yet: start one, then share it again."),
    h("button", { class: "control wide", onclick: () => closeSheet() }, "Don't send it"));
  back.classList.add("share");
  back.shareId = s.id;
  back.sharePictures = s.pictures;
  back.shareText = s.text || "";
  // Gone without a chat taking it (closed, swiped away): let go on the host.
  new MutationObserver((_, obs) => {
    if (back.isConnected) return;
    obs.disconnect();
    if (!back.taken) api("/api/share/clear", { id: s.id }).catch(() => {});
  }).observe(document.body, { childList: true });
}

// Settings → Share to Amarchy: how to put it in the phone's share sheet.
function shareSettings() {
  if (phoneApp) {
    return [h("div", { class: "section" }, "Share to Amarchy"),
      h("p", {}, "A screenshot, a photo, a link or some text, from the share sheet to a chat: Amarchy is in your phone's share sheet.")];
  }
  return [h("div", { class: "section" }, "Share to Amarchy"),
    h("p", {}, "A screenshot or photo, from the share sheet to a chat: sent as it is, or with more to say."),
    h("button", { class: "control wide", onclick: () => shareSetup() }, "Put Amarchy in the share sheet…")];
}

// On a phone's browser (not in the app): the phone app, opened on this
// machine (amarchy://open, phone/README.md).
function phoneAppSettings() {
  if (phoneApp || desktopApp || app.desk || !(iOS || /Android/.test(navigator.userAgent))) return [];
  const link = `amarchy://open?server=${encodeURIComponent(location.origin)}`;
  return [h("div", { class: "section" }, "The phone app"),
    h("p", {}, "Notifications you answer from the lock screen (Allow, Deny, Ship it), the share sheet, a widget. Installed? Open this machine in it."),
    h("button", { class: "control wide", onclick: () => follow(link) }, "Open in the app")];
}

async function shareSetup() {
  const url = h("code", { class: "share-url" }, "…");
  const copy = h("button", { class: "control wide accent", disabled: true }, "Copy the address");
  const step = (...kids) => h("li", {}, ...kids);
  sheet(sheetHead("Share to Amarchy", "In the share sheet, like any app"),
    h("div", { class: "section" }, "iPhone, iPad and Mac: a Shortcut"),
    h("p", {}, "A web app can't be in Apple's share sheet itself; a Shortcut can, and hands what you share to Amarchy."),
    h("ol", { class: "share-steps" },
      step("Copy this address (it has your share key: keep it to yourself):", url, copy),
      step("In the Shortcuts app, tap +. Name it Amarchy (tap its name at the top)."),
      step("Add the action Get Contents of URL, and paste the address as its URL. Tap the arrow by it: Method POST, Request Body File, and for the file, Shortcut Input."),
      step("Tap ⓘ at the bottom (or the name's menu, Details): turn on Show in Share Sheet. At the top it then says Receive: set it to Images (and Screenshots)."),
      step("Done. Share a screenshot (Share, then Amarchy), open Amarchy: pick the chat.")),
    h("p", {}, "Several pictures at once: put the action in a Repeat with Each (of Shortcut Input), with Repeat Item as the file. Your Mac's share menu has the Shortcut too, through iCloud."),
    h("div", { class: "section" }, "Android"),
    h("p", {}, "Add Amarchy to the Home screen from Chrome (installed again, if it was before): it's in the share sheet itself."));
  try {
    const r = await fetch("/api/share/key");
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || "");
    url.textContent = d.url;
    copy.disabled = false;
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(d.url); toast("Copied: paste it in the Shortcut"); }
      catch (e) { toast("Couldn't copy it: hold the address to copy it"); }
    };
  } catch (e) {
    url.textContent = "Couldn't get it: try again in a moment";
  }
}

// ---- notifications

// In amarchy's phone app (phone/, which sets it before this runs): always the
// home-screen app, its notifications the app's own, through amarchy's push
// relay (the contract's "The phone apps and the push relay").
const phoneApp = window.amarchyPhone || null;
const standalone = !!phoneApp || window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
// In amarchy's desktop app (desktop/, which sets it before this runs): its
// notifications are the app's own, not this page's (the contract's "The
// desktop app").
const desktopApp = window.amarchyDesktop || null;

function keyBytes(b64) {
  const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - b64.length % 4) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

function sameKey(a, b) {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

async function pushState() {
  if (phoneApp) return phoneApp.call("push.state");
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  // Not there when its service worker couldn't start (then it never is).
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((ok) => setTimeout(() => ok(null), 4000))]);
  if (!reg) return "unsupported";
  const sub = await reg.pushManager.getSubscription();
  if (sub) return "on";
  return Notification.permission === "denied" ? "denied" : "off";
}

// Said when they're turned on. In the phone app: the home-screen web app,
// if this phone has it on too, would tell you each one twice.
const PUSH_ON_SAID = () => phoneApp ? "Notifications on. Had Amarchy on the home screen as a web app? Remove it, or you'll be told twice." : "Notifications on.";

// What this device was last known to want (PUSH_WANT): "on" (notifications
// were on here), "no" (turned off or dismissed here), nothing (never decided).
// Off without a "no": the home says so, with one tap to turn them on (pushNotice).
const PUSH_WANT = "amarchy-push";
const PUSH_AGAIN = 10 * 60 * 1000;      // ms between two checks when you come back to the app
const push = { state: null, at: 0, busy: false };

// A subscription the server takes: this device's, or a new one when its push
// service ended the one it had (the server says gone).
async function pushSubscribe(reg, fresh = false) {
  // The phone app's: made by the app (its keys, the relay's address), sent
  // here as a browser's is.
  if (phoneApp) {
    if (fresh) await phoneApp.call("push.unsubscribe").catch(() => null);
    const r = await api("/api/push", await phoneApp.call("push.subscribe", { key: app.key }));
    if (r.gone && !fresh) return pushSubscribe(reg, true);
    if (r.gone) throw new Error("Notifications couldn't be turned on: try again in a moment.");
    return;
  }
  const key = keyBytes(app.key);
  let sub = await reg.pushManager.getSubscription();
  if (sub && (fresh || !sameKey(sub.options.applicationServerKey, key))) {
    await sub.unsubscribe();
    sub = null;
  }
  sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const r = await api("/api/push", sub.toJSON());
  if (r.gone && !fresh) return pushSubscribe(reg, true);
  if (r.gone) throw new Error("Notifications couldn't be turned on: try again in a moment.");
}

async function pushOn() {
  if (phoneApp) {           // (the app asks the phone first, itself)
    await pushSubscribe(null);
    store.set(PUSH_WANT, "on");
    return pushShow("on");
  }
  const asked = Notification.requestPermission();      // first, while it's still your tap
  if ((await asked) !== "granted") throw new Error("Notifications weren't allowed (Settings → Notifications → Amarchy).");
  await pushSubscribe(await navigator.serviceWorker.ready);
  store.set(PUSH_WANT, "on");
  pushShow("on");
}

async function pushOff() {
  if (phoneApp) {
    const dropped = await phoneApp.call("push.unsubscribe").catch(() => null);
    if (dropped && dropped.endpoint) await api("/api/push/remove", { endpoint: dropped.endpoint }).catch(() => {});
    store.set(PUSH_WANT, "no");
    return pushShow("off");
  }
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    await api("/api/push/remove", { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe();
  }
  store.set(PUSH_WANT, "no");
  pushShow("off");
}

// Whether notifications reach this device, checked when the app starts and
// when you come back to it: on, the server is told again (a new key, a
// reinstall, a subscription its push service ended: a new one is made);
// off when they were on, the home says so (pushNotice).
async function pushRefresh(force = false) {
  if (push.busy || (!force && Date.now() - push.at < PUSH_AGAIN)) return;
  push.busy = true;
  push.at = Date.now();
  try {
    let state = await pushState();
    if (state === "on") {
      try {
        await pushSubscribe(phoneApp ? null : await navigator.serviceWorker.ready);
        store.set(PUSH_WANT, "on");
      } catch (e) {
        state = await pushState().catch(() => state);      // (the server out of reach: still on, told next time)
      }
    }
    pushShow(state);
  } catch (e) { /* next time */ }
  push.busy = false;
}

function pushShow(state) {
  if (push.state === state) return;
  push.state = state;
  if (typeof todayRedraw === "function") todayRedraw();
}

// On the home, above your chats: notifications don't reach this device, and
// it never said it didn't want them. Off: one tap turns them on. Blocked in
// the system's settings (only said when they were on here): where to allow them.
function pushNotice() {
  const want = store.get(PUSH_WANT);
  const off = push.state === "off" && want !== "no", blocked = push.state === "denied" && want === "on";
  if (!(off || blocked) || !(standalone || app.desk)) return null;
  const later = () => { store.set(PUSH_WANT, "no"); todayRedraw(); };
  const card = uiCard({ kind: "notice", hue: "none", title: "Notifications are off",
    pill: uiPill(blocked ? "Blocked" : "Off", "warn"), open: () => openSettings(), label: "Notifications are off on this device: Settings",
    body: [h("p", { class: "tcard-text muted" }, blocked
      ? (phoneApp ? "This device blocks them for Amarchy: allow them in its Settings → Notifications."
        : app.desk ? "This device blocks them for Amarchy: allow them in this browser's settings, or in System Settings → Notifications."
                  : "This device blocks them for Amarchy: allow them in the phone's Settings → Notifications.")
      : "This device isn't told when a chat needs you or is done.")],
    actions: [uiButton(blocked ? "Dismiss" : "Not now", later, false, "quiet"),
      blocked ? null : uiButton("Turn on", async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try { await pushOn(); toast(PUSH_ON_SAID()); }
        catch (err) { toast(err.message); b.disabled = false; pushRefresh(true); }
      }, true)] });
  card.todayData = `push|${push.state}|${want}`;
  return card;
}

document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && app.key) pushRefresh(); });

// When a session you're not using sleeps (amarchy sleep --after): its
// Claude Code exits, freeing its memory, and comes back when you send it
// something. Not using it: idle, and open on no phone or browser.
function sleepSettings(draw) {
  const after = app.view ? app.view.sleep_after : 1;
  const choices = [[1, "1m"], [5, "5m"], [15, "15m"], [60, "1h"], ["off", "Never"]];
  if (after !== undefined && !choices.some(([v]) => v === after)) choices.splice(-1, 0, [after, `${after}m`]);
  // Each machine's own (its memory): said so, with two or more (the rest of what's yours is the same on all).
  const own = machinesShown().length > 1 ? h("p", { class: "hint" }, `For the chats on ${machineOf("").label}: each machine sleeps its own.`) : null;
  return [h("div", { class: "section" }, "Sleep"), own,
    h("div", { class: "seg" }, ...choices.map(([value, label]) =>
      h("button", { class: `control${after === value ? " on" : ""}`, onclick: async () => {
        try { await api("/api/sleep", { after: value }); app.view.sleep_after = value; draw(); }
        catch (err) { toast(err.message); }
      } }, label))),
    h("p", {}, after === "off" ? "Chats stay awake until you put one to sleep (its menu)."
      : `A chat idle for ${after === 1 ? "a minute" : `${after} minutes`} and open nowhere sleeps: its Claude Code exits and frees its memory, the conversation stays, and what you send it wakes it. Never while it works, asks you something or runs something in the background.`),
    h("button", { class: "control wide", onclick: async (e) => {
      e.currentTarget.disabled = true;
      try {
        const r = await api("/api/sleep", { all: true });
        toast(`${r.slept} asleep${r.kept ? `, ${r.kept} kept awake (busy)` : ""}`);
      } catch (err) { toast(err.message); }
      draw();
    } }, "Put idle chats to sleep now")];
}

// Settings → Suggestions: once Claude has replied, what you'd likely answer,
// in gray in the chat's empty box (Tab or a tap takes it: ui.js uiGhost).
// Each phone and browser its own; off until you turn it on.
function suggestionsOn() { return store.get("suggest") === "on"; }
function suggestSettings(draw) {
  const on = suggestionsOn();
  return [h("div", { class: "section", "data-section": "suggestions" }, "Suggestions"),
    h("div", { class: "seg" }, ...[[true, "On"], [false, "Off"]].map(([value, label]) =>
      h("button", { class: `control${on === value ? " on" : ""}`, onclick: () => { store.set("suggest", value ? "on" : ""); draw(); } }, label))),
    h("p", {}, on ? `Once Claude has replied, what you'd likely answer shows in gray in the empty box: ${app.desk ? "Tab takes it, → a word" : "tap it to take it"}. `
                  + "Haiku writes it from the chat and how you write, on your Claude subscription: nothing more to pay."
                : "Your likely answer to Claude's reply, in gray in the empty box, a Tab away. On this device only.")];
}

// The chat engine's check (the protocol test) failed on this Claude Code:
// said once, in Settings, only then.
// Gemini beside Claude (bin/amarchy "Gemini"): whether a new chat can be on it here.
function geminiSettings() {
  const g = (app.view && app.view.gemini) || {};
  const host = (machineOf("").label) || (app.view && app.view.hostname) || "this machine";
  return [h("div", { class: "section" }, "Gemini"),
    h("p", {}, g.ready ? `Ready on ${host}. Pick a Gemini model in a new chat's model picker: that chat runs on Gemini (Google's Antigravity CLI) instead of Claude.`
      : g.installed ? `Installed on ${host}, not ready yet: ${g.why}.`
      : `Not set up on ${host}. For chats on Gemini too, run amarchy gemini install there, then sign it in (amarchy gemini says how).`)];
}

// Codex beside Claude and Gemini (bin/amarchy "Codex"): whether a new chat can be on it here.
function codexSettings() {
  const c = (app.view && app.view.codex) || {};
  const host = (machineOf("").label) || (app.view && app.view.hostname) || "this machine";
  return [h("div", { class: "section" }, "Codex"),
    h("p", {}, c.ready ? `Ready on ${host}. Pick an OpenAI model in a new chat's model picker: that chat runs on Codex (OpenAI's Codex CLI) instead of Claude.`
      : c.installed ? `Installed on ${host}, not ready yet: ${c.why}.`
      : `Not set up on ${host}. For chats on Codex too, run amarchy codex install there, then sign in to OpenAI from Settings → Machines.`)];
}

function engineSettings() {
  const problem = app.view && app.view.engine_problem;
  return problem ? [h("p", { class: "note" }, `Amarchy's check of the chat with this Claude Code failed: ${problem}.`)] : [];
}

// The desktop app on a computer that lacks GStreamer's plugins (sound.rs):
// what that means here, and the command that installs them.
function mediaLacking() {
  const l = window.amarchyDesktopMedia;
  if (!l) return [];
  // Turned off by a crash, nothing found missing: no command to give.
  if (!l.packages) return [h("p", { class: "note", "data-lacks": "" }, "The app plays its sounds itself here: playing one ended its page.")];
  const [it, there] = l.packages.includes(" and ") ? ["them", "they're"] : ["it", "it's"];
  const means = !l.sounds && l.native ? `The app plays its sounds itself meanwhile${l.dictation ? "" : `; dictation waits on ${it}`}.`
    : !l.sounds ? `No sounds${l.dictation ? "" : " or dictation"} until ${there} installed.` : `Dictation waits on ${it}.`;
  return [h("p", { class: "note", "data-lacks": l.packages }, `This computer lacks ${l.packages}. ${means}`),
    h("button", { class: "control wide", onclick: () => copyText(l.fix).then(() => toast(`Copied: ${l.fix}`)) }, "Copy the command")];
}

// at: a section to show first (its data-section: "dictation").
async function openSettings({ at = "" } = {}) {
  const open = document.querySelector(".sheet-back.settings");
  if (open) return open.redraw();      // changed from inside it: drawn again where it is, the keys where they were
  const body = h("div", {});
  // Drawn at once, the notifications' part once it's known whether they're on.
  const draw = async (known) => {
    const state = known || await pushState().catch(() => "unsupported");
    const kids = [h("div", { class: "section" }, "Notifications")];
    if (state === "checking") {
      kids.push(h("p", {}, "…"));
    } else if (desktopApp) {
      kids.push(h("p", {}, "On: this desktop app tells you when a chat needs you or is done, its window closed too (it stays in the tray). Answer from the notification, or click it to open the chat."),
        h("button", { class: "control wide", onclick: async () => {
          try { const r = await api("/api/push/test"); toast(r.sent ? "Sent. It should arrive in a moment." : "It couldn't be sent."); }
          catch (err) { toast(err.message); }
        } }, "Send a test"));
    } else if (!standalone && !app.desk) {
      kids.push(h("p", {}, "To get notifications, add Amarchy to your Home Screen: tap Share, then “Add to Home Screen”, and open it from there."));
    } else if (state === "unsupported" && phoneApp) {
      kids.push(h("p", {}, "This build of the app has no way to send notifications (no push relay is set in it)."));
    } else if (state === "unsupported") {
      kids.push(h("p", {}, app.desk ? "This browser can't get notifications (in Safari, add Amarchy to the Dock first: File → Add to Dock)."
                                    : "This browser can't get notifications (on iPhone they need iOS 16.4 or newer)."));
    } else if (state === "denied") {
      kids.push(h("p", {}, phoneApp ? "Notifications are turned off for Amarchy in this device's Settings → Notifications."
                           : app.desk ? "Notifications are turned off for Amarchy in this browser's settings (and System Settings → Notifications)."
                                    : "Notifications are turned off for Amarchy in the phone's Settings → Notifications."));
    } else if (state === "off") {
      kids.push(h("p", {}, "Get a notification when a chat needs you or is done."),
        h("button", { class: "control wide accent", onclick: async (e) => {
          e.currentTarget.disabled = true;
          try { await pushOn(); toast(PUSH_ON_SAID()); } catch (err) { toast(err.message); }
          draw();
        } }, "Turn on notifications"));
    } else {
      kids.push(h("p", {}, phoneApp ? "On: you're told when a chat needs you or is done, unless you're looking at it. Answer from the notification itself: Allow, Deny, an answer, Ship it."
                                     : "On: you're told when a chat needs you or is done, unless you're looking at it."),
        h("button", { class: "control wide", onclick: async () => {
          try { const r = await api("/api/push/test"); toast(r.sent ? "Sent. It should arrive in a moment." : "It couldn't be sent."); }
          catch (err) { toast(err.message); }
        } }, "Send a test"),
        h("button", { class: "control wide", onclick: async () => { await pushOff(); draw(); } }, "Turn off"));
    }
    // What the sessions tell you about (amarchy alerts), on every phone and browser.
    const alerts = (app.view && app.view.alerts) || "needs-you";
    const team = agentsOf(app.view);
    const name = team.length > 1 ? "Agents" : (team[0] || {}).assistant_name;
    const names = team.map((x) => x.assistant_name || "Assistant");
    const said = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
    kids.push(h("div", { class: "section" }, "Tell me"),
      h("div", { class: "seg" }, ...[["all", "All"], ["needs-you", "Needs me"], ["assistant", `${name || "Assistant"} only`]]
        .map(([value, label]) => h("button", { class: `control${alerts === value ? " on" : ""}`, onclick: async () => {
          try { await api("/api/alerts", { alerts: value }); app.view.alerts = value; draw(); }
          catch (err) { toast(err.message); }
        } }, label))),
      h("p", {}, alerts === "all" ? "Every chat, when it needs you and when it's done."
               : alerts === "needs-you" ? "A chat that asks you something, or needs your permission. One that's done is just marked done in the list."
               : "Nothing from the chats; their list still says how they are."),
      h("p", {}, team.length > 1 ? `${said}, your agents, always tell you: each under its own name and picture, with its own chime.`
               : team.length ? `${said}, your ${team[0].assistant === "main" ? "assistant" : "agent"}, always tells you: under its own name and picture, with its own chime.`
               : "Your assistant and agents, once you have them (a chat's menu), always tell you."));
    // The chimes, your assistant and agents, and your projects (manage.js), as
    // amarchy sound, assistant, agents and add set them on the host.
    const helper = mainAssistant();
    const label = (n) => (n === "off" ? "off" : n ? n.charAt(0).toUpperCase() + n.slice(1) : "");
    kids.push(h("div", { class: "section" }, "Sound"),
      h("button", { class: "control wide", onclick: () => soundSheet(null) },
        `Chime: ${label(app.view && app.view.sound)}${team.map((x) => ` · ${x.assistant_name || "Assistant"}'s: ${label(agentChime(x))}`).join("")}`),
      h("p", {}, desktopApp ? "Rings with this desktop app's notifications, its window closed too."
                 : app.desk ? "Rings in this browser when a chat needs you or is done, unless you're looking at it."
                          : "Rings in a computer's browser; the phone's notifications ring with its own sound."),
      ...mediaLacking(),
      h("div", { class: "section" }, "Agents"),
      ...team.map((x) => h("button", { class: "control wide", onclick: () => agentSheet(x) }, avatar(x, "small"),
        h("span", {}, `${x.assistant_name || "Assistant"}: who it is, picture, chime…`))),
      h("button", { class: "control wide", onclick: () => newAgentSheet() }, "New agent…"),
      h("p", {}, team.length ? `Chats that live on rather than finish, on top of the list${helper ? `; ${helper.assistant_name || "your assistant"} is your assistant, and your tasks go to it` : ""}. `
                               + "New agent… makes another; a chat's menu (⋯, or hold it in the list) makes it one."
                             : "None yet: New agent… makes one, or a chat's menu (⋯, or hold it in the list) makes it your assistant, or an agent."),
      h("div", { class: "section" }, "Projects"),
      h("button", { class: "control wide", onclick: () => newProjectSheet((p) => { newChatIn(p); }) }, "New project…"),
      h("button", { class: "control wide", onclick: () => orderProjects() }, "Order projects…"));
    kids.push(...machinesSettings());      // machines.js
    kids.push(...shareSettings(), ...phoneAppSettings());
    kids.push(...sleepSettings(draw));
    kids.push(...dictationSettings(draw));
    kids.push(...suggestSettings(draw));
    kids.push(...engineSettings(), ...geminiSettings(), ...codexSettings());
    kids.push(...todaySettings());      // today.js
    kids.push(...terminalSettings(draw), ...secretsSettings(), ...automationsSettings());     // terminal.js, secrets.js, automations.js
    const look = (app.view && app.view.look) || {};
    kids.push(h("div", { class: "section" }, "Look"),
      h("p", {}, `${look.name || "Tokyo Night"}, on every phone and browser of yours.`),
      h("button", { class: "control wide", onclick: () => openLook() }, "Theme, font, wallpaper…"),
      h("div", { class: "section" }, "Help"),
      h("button", { class: "control wide", onclick: () => tourShow() }, "Take the tour: amarchy in 100 seconds"),
      h("div", { class: "section" }, "Host"),
      h("p", {}, `${(machineOf("").label) || (app.view && app.view.hostname) || location.hostname}, as ${app.user || "you"}. ` +
                 (location.hostname === "127.0.0.1" ? "The desktop app on this machine." : "Reachable only on your tailnet.")),
      ...tailscaleSettings());      // tailscale.js
    kids.push(...linkSettings());
    if (app.desk) kids.push(...deskSettings());
    else if (store.get("layout")) kids.push(...layoutSettings());
    // (Not what a part left out: replaceChildren would write a null as "null".)
    keepFocus(body.parentNode || body, () => body.replaceChildren(...kids.filter((k) => k !== null && k !== undefined && k !== false)));
  };
  const back = sheet(sheetHead("Settings", phoneApp && app.desk ? "Amarchy on your tablet" : app.desk ? "Amarchy in this browser" : "Amarchy on your phone"), body);
  back.classList.add("settings");
  back.redraw = () => draw();
  draw("checking");
  if (body.parentNode === document.activeElement) menuFocus(body.parentNode);      // opened with the keys: now there's a first line
  // The section asked for, just under the sheet's head (it stays on top as the sheet scrolls).
  const section = at && body.querySelector(`[data-section="${at}"]`);
  const scroller = section && section.closest(".sheet"), head = scroller && scroller.querySelector(".head");
  if (scroller) scroller.scrollTop += section.getBoundingClientRect().top - (head ? head.getBoundingClientRect().bottom : scroller.getBoundingClientRect().top) - 8;
  draw();
}

// ---- the look
//
// The theme (amarchy's: Omarchy's palettes), the font and the wallpaper
// (Omarchy's own for the theme, which the host fetches from Omarchy's
// repository: one drawn for it until then), picked here for every phone and
// browser of yours: they're kept on the host (amarchy theme there does the
// same).

// The look the host now has (/api/look's answer), worn here at once; every
// other device takes it from the list in a moment.
function lookWorn(info) {
  if (app.view) app.view.look = info.look;
  wearLook(info.look);
  refresh();
}

// A theme as a card in its own colors (/api/look's themes: {key, name,
// colors, wallpaper}): its wallpaper, its hues as dots, its name. on: the
// one worn; act(click): picking it.
function themeCard(t, on, act) {
  const el = h("button", { class: `theme-card${on ? " on" : ""}`, type: "button", "aria-label": t.name, "aria-pressed": on ? "true" : "false", onclick: act },
    h("span", { class: "thumb" }),
    h("span", { class: "dots" }, ...t.colors.slice(2).map((c) => {
      const d = h("i", {});
      d.style.setProperty("--dot", c);
      return d;
    })),
    h("span", { class: "name" }, t.name));
  el.style.setProperty("--card-bg", t.colors[0]);
  el.style.setProperty("--card-fg", t.colors[1]);
  if (t.wallpaper) el.style.setProperty("--thumb", `url("${t.wallpaper}")`);
  return el;
}

async function openLook() {
  const body = h("div", {}, h("p", {}, "…"));
  const back = sheet(sheetHead("Look", "On every phone and browser of yours"), body);
  back.classList.add("look");
  let info, polling = null;
  // While the host fetches Omarchy's wallpapers: how far, every moment, and
  // each one as it comes (the one worn too).
  const poll = () => {
    clearTimeout(polling);
    if (!info.fetch || !info.fetch.running) return;
    polling = setTimeout(async () => {
      if (!back.isConnected) return;
      const asked = picks;
      try {
        const res = await fetch("/api/look");
        if (!res.ok) throw new Error();
        const fresh = await res.json();
        // Read before a pick of yours was answered: that's the older look.
        if (asked === picks) {
          const was = info.look && info.look.look;
          info = fresh;
          if (info.look && info.look.look !== was) wearIt();
        }
      } catch (err) { /* the next one, then */ }
      if (back.isConnected) draw();
    }, 1500);
  };
  // The picks go to the host one after another, so the last one tapped is
  // the one kept (and worn), however quickly they're tapped.
  // What you tapped is lit at once (want), before the host has it.
  let picks = 0, picking = Promise.resolve(), want = {}, waiting = 0;
  const pick = (change, el) => {
    if (el) el.classList.add("busy");
    want = { ...want, ...change };
    waiting++;
    draw();
    picking = picking.then(async () => {
      try {
        info = await api("/api/look", change);
        picks++;
        wearIt();
      } catch (err) { toast(err.message); }
      if (el) el.classList.remove("busy");
      if (!--waiting) want = {};
      draw();
    }).catch((err) => console.error(err));     // one that failed doesn't hold up the next
  };
  // As it will be: what you tapped, else as the host has it.
  const now = (k) => (k in want ? want[k] : info[k]);
  // Your own picture, picked: one input for the sheet (its parts are drawn again on their own: uiPatch).
  const file = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async () => {
    const f = file.files[0];
    if (!f) return;
    toast("Cutting it to size…");
    try {
      const [phone, wide] = await Promise.all([cutPicture(f, false), cutPicture(f, true)]);
      info = await api("/api/look/wallpaper", { phone, wide });
      wearIt();
      toast("Your wallpaper is on.");
    } catch (err) { toast(err.message); }
    file.value = "";
    draw();
  } });
  // Worn here at once; every other device takes it from the list in a moment.
  const wearIt = () => lookWorn(info);
  const draw = () => {
    const card = (t) => themeCard(t, t.key === now("theme"), (e) => { if (t.key !== now("theme")) pick({ theme: t.key }, e.currentTarget); });
    const fonts = info.fonts.map((f) => h("button", { class: `control${f.key === now("font") ? " on" : ""}`,
      onclick: (e) => pick({ font: f.key }, e.currentTarget) }, f.name));
    // The wallpapers: Omarchy's for the theme worn (a theme of yours, its
    // own), your own picture, none. Each a little picture of itself.
    const worn = info.themes.find((t) => t.key === info.theme) || { colors: [], backgrounds: [] };
    // (As the host has it when tapped: a tile kept from an earlier draw asks it then, uiPatch.)
    const wornNow = () => info.themes.find((t) => t.key === info.theme) || worn;
    const tile = (label, isOn, thumb, act, note) => {
      const on = isOn();
      const el = h("button", { class: `theme-card wall-card${on ? " on" : ""}${note ? " pending" : ""}`,
                               "aria-pressed": on ? "true" : "false", "aria-label": note ? `${label}, ${note}` : label,
                               onclick: (e) => { if (!isOn()) act(e.currentTarget); } },
        h("span", { class: "thumb" }, note ? h("small", {}, note) : null),
        h("span", { class: "name" }, label));
      el.style.setProperty("--card-bg", worn.colors[0] || "var(--surface)");
      el.style.setProperty("--card-fg", worn.colors[1] || "var(--text)");
      if (thumb) el.style.setProperty("--thumb", `url("${thumb}")`);
      return el;
    };
    const notes = { fetching: "Downloading…", waiting: "Waiting to download", failed: "Not downloaded", missing: "Not downloaded" };
    // (A background picked is the theme's wallpaper, that one.)
    const wall = () => ("background" in want && !("wallpaper" in want) ? "theme" : now("wallpaper"));
    const walls = (worn.backgrounds || []).length
      ? worn.backgrounds.map((b) => tile(b.name, () => wall() === "theme" && b.key === ("background" in want ? want.background : wornNow().background),
          b.thumb || worn.drawn, (el) => pick({ background: b.key }, el), b.state === "here" ? "" : notes[b.state]))
      : [tile("The theme's", () => wall() === "theme", worn.wallpaper, (el) => pick({ wallpaper: "theme" }, el))];
    walls.push(tile("Your own", () => wall() === "own", info.own,
                    (el) => (info.own ? pick({ wallpaper: "own" }, el) : file.click()), info.own ? "" : "Choose a picture"),
               tile("None", () => wall() === "none", "", (el) => pick({ wallpaper: "none" }, el)));
    // How far the host is with Omarchy's wallpapers, when they aren't all there.
    const f = info.fetch || {};
    const mb = (n) => Math.round((n || 0) / 1e6);
    let fetching = null;
    if (f.total && f.running) {
      const bar = h("span", { class: "wall-bar" }, h("i", {}));
      bar.firstChild.style.width = `${Math.round(100 * (f.got || 0) / (f.size || 1))}%`;
      fetching = h("div", { class: "wall-fetch", role: "status" },
        h("p", {}, `Downloading Omarchy's wallpapers to your host: ${f.have} of ${f.total} (${mb(f.got)} of ${mb(f.size)} MB). ` +
                   "A wallpaper drawn for the theme stands in until each one is there."), bar);
    } else if (f.total && f.have < f.total) {
      const why = f.error || f.why;
      fetching = h("div", { class: "wall-fetch" },
        h("p", {}, `${f.total - f.have} of Omarchy's ${f.total} wallpapers aren't on your host` +
                   (why ? ` (${why})` : "") + ": those show one drawn for the theme instead."),
        h("button", { class: "control wide", onclick: async (e) => {
          e.currentTarget.classList.add("busy");
          try { info = await api("/api/look/fetch", {}); } catch (err) { toast(err.message); }
          draw();
        } }, "Download them again"));
    }
    uiPatch(body, [
      h("div", { class: "section" }, "Theme"),
      themeGrid(info.themes.map(card)),
      h("div", { class: "section" }, "Font"),
      h("div", { class: "seg wrap" }, ...fonts),
      h("div", { class: "section" }, "Wallpaper"),
      wallGrid(walls),
      fetching,
      // The desktop app on an Omarchy desktop: as a terminal, in Omarchy's
      // window mode, whatever the wallpaper (app.css, desktop/src/glass.rs).
      desktopApp && desktopApp.omarchy
        ? h("p", { class: "look-glass" }, "In this window, none: it looks as your terminals do (Omarchy's " +
            `${{ opaque: "Opaque", glassy: "Glassy" }[(window.amarchyDesktopGlass || {}).mode] || "Transparent"} Windows: ` +
            "Appearance › Windows › Window Opacity).") : null,
      h("p", {}, (worn.backgrounds || []).length
        ? `${worn.name}'s are Omarchy's own, downloaded to your host from Omarchy's repository. Your own: ` +
          (info.own ? "the picture you chose." : "choose a picture.")
        : info.own ? "Your own: the picture you chose." : "Choose a picture to have one of your own."),
      h("button", { class: "control wide", onclick: () => file.click() }, info.own ? "Choose another picture…" : "Choose a picture…"),
      file]);
    poll();
  };
  try {
    const res = await fetch("/api/look");
    info = await res.json();
    if (!res.ok) throw new Error(info.error || `It didn't work (${res.status})`);
  } catch (err) {
    body.replaceChildren(h("p", {}, err.message));
    return;
  }
  draw();
  if (back.firstChild === document.activeElement) menuFocus(back.firstChild);
}

// The wallpapers in rows, smaller than the themes.
function wallGrid(tiles) {
  const grid = themeGrid(tiles);
  grid.classList.add("wall-grid");
  return grid;
}

// The themes in rows: the arrows go along them, and up and down a row.
function themeGrid(cards) {
  const grid = h("div", { class: "theme-grid row-btns" }, ...cards);
  grid.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    const at = cards.indexOf(document.activeElement);
    if (at < 0) return;
    const cols = cards.filter((c) => c.offsetTop === cards[0].offsetTop).length;
    const to = cards[at + (e.key === "ArrowDown" ? cols : -cols)];
    if (!to) return;            // off the grid: the menu's own keys take it to the line above or below
    e.preventDefault();
    to.focus({ preventScroll: true });
    uiReveal(to);
  });
  return grid;
}

// A picture of yours cut as the app shows a wallpaper (as the host would):
// a phone's screen, the middle of it; or a computer's, the whole of it at
// most a laptop's screen in size. A JPEG, in base64.
async function cutPicture(file, wide) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new Error("That picture can't be read here."));
      i.src = url;
    });
    const [w, h0] = [img.naturalWidth, img.naturalHeight];
    let cw, ch, sx = 0, sy = 0, sw = w, sh = h0;
    if (wide) {
      const k = Math.min(1, 2880 / w, 1800 / h0);
      [cw, ch] = [Math.round(w * k), Math.round(h0 * k)];
    } else {
      [cw, ch] = [1290, 2796];
      const k = Math.max(cw / w, ch / h0);
      [sw, sh] = [cw / k, ch / k];
      [sx, sy] = [(w - sw) / 2, (h0 - sh) / 2];
    }
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [cw, ch];
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
    const blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.82));
    if (!blob) throw new Error("That picture can't be read here.");
    const data = await new Promise((ok) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(",")[1] || "");
      r.readAsDataURL(blob);
    });
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---- going between views
//
// In a Safari tab the view is in the address (#/s/<id>), so the browser's
// back goes back. On the home screen there's no address bar, and there iOS
// forgets that the microphone was allowed whenever the address changes
// (WebKit bug 215884): the address stays as the app opened, the view goes
// where it's told.

const routed = { hash: location.hash };

function go(hash) {
  if (!standalone) {
    // The address there already (the view didn't follow it): no hashchange
    // would come, so it's gone to all the same.
    if (location.hash === hash) return route();
    location.hash = hash;
    return;
  }
  routed.hash = hash;
  route();
}

function here() { return standalone ? routed.hash : location.hash; }

// Where you are, said again without a step back to it (a chat that moved: its
// new key in place of its old one).
function goInstead(hash) {
  if (standalone) routed.hash = hash;
  else history.replaceState(history.state, "", hash);
  route();
}

// A chat's route, as it is now: <this machine>:<id> is <id>, and a chat that
// moved to another machine is there (movedKey), the address said again.
function routeKey(raw) {
  const id = movedKey(decodeURIComponent(raw));
  if (id !== normKey(decodeURIComponent(raw))) {
    const hash = `#/s/${encodeURIComponent(id)}`;
    if (standalone) routed.hash = hash;
    else history.replaceState(history.state, "", hash);
  }
  return id;
}

// A chat that can't be closed or opened (an error in it) mustn't leave every
// chat unopenable (Julian's M5, 2026-11-23: no chat opened, by a click or
// by Enter, until the app started again): it's said (the desktop app keeps
// it in its log), the open one let go, and it's tried once more; failing
// still, the page loads again (once a minute at most).
function route() {
  try {
    routeNow();
  } catch (e) {
    console.error(`Couldn't go to ${here()}:`, e);
    routeLetGo();
    try {
      routeNow();
    } catch (again) {
      console.error(`Couldn't go to ${here()}, again:`, again);
      routeReload();
    }
  }
}

// The chat open, let go of (closed if it can be).
function routeLetGo() {
  const open = [app.session, app.archive, typeof desk !== "undefined" ? desk.chat : null].filter(Boolean);
  app.session = null;
  app.archive = null;
  if (typeof desk !== "undefined") { desk.chat = null; desk.current = null; desk.archived = null; desk.archivedItem = null; }
  leftNow();
  for (const c of open) try { c.close(); } catch (e) { /* let go of all the same */ }
}

function routeReload() {
  const key = "amarchy-route-reload";
  try {
    if (Date.now() - Number(sessionStorage.getItem(key) || 0) < 60000) return;
    sessionStorage.setItem(key, String(Date.now()));
  } catch (e) { /* no storage: loaded again all the same */ }
  keepForReload();
  leftNow();
  location.reload();
}

function routeNow() {
  if (app.desk) return deskRoute();
  closeSheets();
  const am = here().match(/^#\/a\/(.+)$/);
  const archId = am ? normKey(decodeURIComponent(am[1])) : null;
  const m = !archId ? here().match(/^#\/s\/(.+)$/) : null;
  if (m) boardsUI.route = here();      // (a chat opened from a board: back from it, the board)
  const id = m ? routeKey(m[1]) : null;      // <this machine>:<id> is <id>; a moved chat, where it is
  if (id !== app.fromToday) app.fromToday = null;      // only the chat Today opened goes back there on send
  if (app.session && app.session.id !== id) {
    letGoOf(app.session.el);
    app.session.close();
    app.session = null;
  }
  if (app.archive && app.archive.id !== archId) {
    letGoOf(app.archive.el);
    app.archive.close();
    app.archive = null;
  }
  if (archId) {
    if (!app.archive) app.archive = new ArchiveView(archId);
  } else if (id) {
    if (!app.session) app.session = new SessionView(id);
  } else {
    renderHome();
    boardRoutedNew(here());      // #/new: New chat's screen (tasks.js)
    if (here() === "#/tasks") boardTasks();
    else boardsRouted(here());
  }
}

// Opening the app is for something new, as ChatGPT's: launched (not
// reloaded), the New chat screen (start); on the phone, back after a while
// away (AWAY), New chat again rather than the chat or the list you left;
// the desktop app's window closed and opened again, New chat (its
// amarchy-closed, desktop/src/main.rs). A tapped notification still goes
// to its chat, and a chat with something unsent (reloadWait) stays.
const AWAY = 10 * 60 * 1000;        // ms in the background before the phone comes back to New chat
const away = { since: 0, told: 0 };   // hidden since; a notification's go, last (start's message)

document.addEventListener("visibilitychange", () => {
  if (app.desk) return;       // a computer's: its terminals stay as they are
  if (document.visibilityState === "hidden") {
    away.since = Date.now();
    keepPlace();
    if (app.updating) loadWhenSafe();      // a new build waiting: loaded now, out of sight
    closeList();
    if (app.session) app.session.close();
    if (app.archive) app.archive.close();
  } else {
    openList();
    if (backFromAway()) newChatAgain();
    else if (app.session) app.session.reopen();
    else if (app.archive) app.archive.reopen();
  }
});

// The desktop app's window, closed (to its tray): New chat now, so it's
// what shows when it's opened again; not over words unsent in a chat.
window.addEventListener("amarchy-closed", () => {
  if (!reloadWait() && !unsent()) newChatAgain();
});

// Back to New chat, by itself (not a tap: no keyboard opened on a phone).
function newChatAgain() {
  if (here() === "#/new" && board.composing) return;
  go("#/new");
}

function backFromAway() {
  return !!away.since && Date.now() - away.since >= AWAY && away.told < away.since && !reloadWait() && !unsent();
}

// Words written in the open chat's box and not sent, a message on its way,
// pictures for it: the chat stays (its draft is kept anyway, but you were
// in the middle of it).
function unsent() {
  const c = (app.session && app.session.chat) || desk.chat;
  return !!c && (!!c.input.value.trim() || c.tray.length > 0 || c.outbox.length > 0);
}

// Where the phone was, kept as it goes to the background: iOS may end the
// app there, and launched again a moment on, it's where you left it (AWAY).
const PLACE = "amarchy-place";
function keepPlace() {
  try { localStorage.setItem(PLACE, JSON.stringify({ at: Date.now(), hash: here() })); } catch (e) { /* private mode */ }
}
function placeLeft() {
  try {
    const p = JSON.parse(localStorage.getItem(PLACE) || "null");
    return p && Date.now() - p.at < AWAY && /^#\/s\//.test(p.hash || "") ? p.hash : null;
  } catch (e) { return null; }
}

// Launched, not reloaded: a reload (or the page after an update, kept)
// stays where it was.
function launched() {
  const nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
  return !kept && !(nav && nav.type === "reload");
}

const DESK_FITS = "(min-width: 1000px) and (hover: hover) and (pointer: fine)";      // a computer's window wide enough for the wide layout

// On a computer's wide screen, the wide layout (desk.js): the list, Claude's
// terminal and the session's beside it; on a phone, the list and the
// conversation. The settings can say which.
function wantsDesk() {
  const layout = store.get("layout");
  if (layout) return layout === "wide" || layout === "desktop";      // desktop: what it was called before
  return window.matchMedia(DESK_FITS).matches;
}

// The wide layout once the window is wide enough for it, when the page began
// narrower and no layout was picked by hand: the desktop app's window, sized
// by the desktop a moment after its page started (or opened from the tray at
// the size it last had), a browser's window made wider. In place, where it
// was: the phone layout's chat let go, the wide one built (desk.js deskStart,
// the board moved into it as it is) on the same address; nothing loaded
// again (a reload in place is what left the desktop app's window blank on
// Julian's M5). Julian's M5, 2026-12-04: after an update its window kept the
// phone layout at 1728 px, a chat's head the whole width, no side panel.
// Never back: the wide layout fits a narrow window itself (the side panel
// over the chat), and a phone (a finger, no pointer) never gets it.
function layoutFollow() {
  if (app.desk || store.get("layout") || !wantsDesk()) return;
  app.desk = true;
  if (app.session) {
    letGoOf(app.session.el);
    app.session.close();
    app.session = null;
  }
  closeSheets();
  keyedOn(true);
  deskStart();
}

async function start() {
  app.desk = wantsDesk();
  if (!app.desk) matchMedia(DESK_FITS).addEventListener("change", (e) => { if (e.matches) layoutFollow(); });
  keyedOn(app.desk || matchMedia("(pointer: fine)").matches);
  wearPhoneSize();
  fitViewport();
  // A notification tapped (the service worker's message; the phone app's
  // amarchy-open, a chat's link too), or something shared from the phone app.
  const opened = (d) => {
    if (d && d.go) {
      away.told = Date.now();
      go(new URL(d.go, location.href).hash || "#/");
    }
    // A notification about a card: the session's chat shows it (chat.js).
    if (d && d.ask) window.dispatchEvent(new CustomEvent("amarchy-ask", { detail: { id: normKey(d.ask) } }));
    if (d && d.share) {       // (its sheet comes with the next list, every second or so)
      openList();
      shareCheck();
    }
  };
  window.addEventListener("amarchy-open", (e) => opened(e.detail));
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
    navigator.serviceWorker.addEventListener("message", (e) => opened(e.data));
  }
  try {
    const res = await fetch("/api/state");
    const d = await res.json();
    if (!res.ok) throw new Error(d.error === "not yours"
      ? "This Amarchy belongs to someone else on the tailnet."
      : d.error || "Amarchy didn't answer.");
    app.key = d.key;
    app.user = d.user;
    app.host = d.host || null;
    if (d.sessions) app.view = boardIn(d);
  } catch (e) {
    app.failed = e.message.includes("Amarchy") ? e.message
      : "Can't reach Amarchy. Is Tailscale on, on this phone?";
  }
  window.addEventListener("hashchange", () => {
    routed.hash = location.hash;
    route();
  });
  // Started by tapping a notification about a card (sw.js): that card, once
  // the session's chat is up; the address without it, for a reload.
  const asked = new URLSearchParams(location.search).get("ask");
  // Android's share sheet brought something the host didn't take (bin/amarchy's share_in).
  const shareError = new URLSearchParams(location.search).get("share-error");
  const fresh = new URLSearchParams(location.search).has("fresh");     // the page after an update (loadWhenSafe)
  if (asked || shareError || fresh) history.replaceState(null, "", location.pathname + location.hash);
  // The page after an update: the view it had (on a phone's home screen the
  // address never shows it, so it's kept), and the build it is.
  takeKept();
  if (kept && standalone && kept.hash) routed.hash = kept.hash;
  // Ended by iOS in the background a moment ago (not a notification's): back in the chat you were in.
  else if (standalone && !app.desk && !asked && !/^#\/(s\/|tasks$)/.test(routed.hash || "") && placeLeft()) routed.hash = placeLeft();
  // Launched on the bare address (the app opened: its icon, the desktop
  // app, a tab of it), nothing asked for (a chat, a board, a card, the home
  // itself, #/today): New chat, as ChatGPT opens on a new one; not the last
  // chat. (With no project yet it shows the welcome, to add one: tasks.js
  // boardComposeShow.)
  if (launched() && !asked && /^(#\/?)?$/.test(here() || "")) {
    routed.hash = "#/new";
    if (!standalone) history.replaceState(null, "", location.pathname + location.search + "#/new");
  }
  app.build = (document.querySelector('meta[name="app-build"]') || {}).content || null;
  if (app.desk) deskStart();
  else route();
  if (asked) window.dispatchEvent(new CustomEvent("amarchy-ask", { detail: { id: normKey(asked) } }));
  if (shareError) toast(`Couldn't share that: ${shareError}`);
  shareCheck();     // something you shared, waiting for a chat
  openList();
  if (app.key) pushRefresh(true);
}

start();
