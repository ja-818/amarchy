// ---- amarchy's components: what every screen is built from
//
// The phone and the computer are one app: the same home (Agents |
// Projects), the same cards, the same words and actions, only the layout
// adapting to the width. So whatever draws something here draws it with these, never
// markup or styles of its own for the same thing; a component that doesn't
// fit is extended here, and every screen gets the change.
//
// - uiCard: one card for everything (a chat, a task, what a search found):
//   a head (who or what project, its name, a pill), a body, its actions.
//   The whole card opens it.
// - uiPill: where something stands ("Done", "Asks you", "Running · …").
// - uiButton: an action on a card or a section.
// - uiSection: a small head with a count (an action at its end), its cards;
//   folded or not.
// - uiFolds, uiFold: what's long, folded under heads that each say their
//   point (a reply's sections): a tap opens one, the rest stay heads.
// - uiBrief: what something comes to, and a few rows label by label (a
//   reply's briefing). uiActions: what's yours to do, a line each.
// - uiTabs: one of a few (the home's Agents | Projects, a board's columns on a phone), each with what's your move.
// - uiSearch: the search box.
// - uiTool: a tool's icon button in a bar.
// - uiScore: your score in a word or two (the streak's flame, today's
//   missions against your goal, a ring); a tap opens the rest.
// - spinner (app.js, drawn in ui.css): something at work.
// - uiProgress: progress to something (a rank's to the next).
// - uiStepper: a number to pick, with − and + (your daily goal).
// - uiBadges: badges, earned and to earn.
// - uiTiles: a few big numbers, each with its word under it.
// - uiChart: a few days' counts, as bars, the last one lit.
// - uiChatHead: over an open chat, as its card's head: Back, its project
//   and name (a tap: rename), its pill; its menu, Complete.
// - uiPageHead: over a page in the home's place (an agent's board, open):
//   Back, who or what it is, a line under it, its actions.
// - uiKanban: a board's columns, side by side where there's room, else one
//   at a time under their tabs (a swipe sideways goes to the next).
// - uiThread: what was said and done on something (a card's comments), the
//   latest last, yours on the right as a messaging app has them.
// - uiPreview: a chat's live preview, a tap away, on its head and its card
//   (several: Previews, a dropdown of them); uiPreviewSheet, all of one (start,
//   stop, its log); uiPreviewLeft, what Complete found still running.
// - uiAction: a bar's one thing to do (New chat, Complete), outlined.
// - uiBrand: the Ⓐ that opens the Amarchy menu, as Omarchy's own mark does.
// - uiMenu: a menu of things to do: a keyboard's card on a computer (type to
//   find, ↑ ↓ ↵), a sheet on the phone; the same items.
// - uiDropdown: a few things to pick, under the button that opened it (the
//   same on both).
// - uiShot: a picture's thumbnail (in a message, in the box), its label on
//   it (Image 1, as its [Image #1] in the words); a tap: uiPhoto.
// - uiPhoto: pictures full screen, one at a time, ✕ at the top right.
// - uiSlides: slides one at a time over everything (the tour), a bar of
//   where you are on top, Back and Next under it; a slide's words, or a few
//   features (a small picture, a line, what it does).
// - uiPixels, uiPixmap: pixel art in the theme's own colors.
// - uiBurst: confetti in the theme's hues (a mission complete, the tour's end).
// - uiScrollRow: a row that scrolls sideways, square ‹ › beside it, the wheel too.
// - uiWhole: the desktop app's see-through window drawn whole again after a
//   big change (a chat opened or closed, the other tab, a sheet): nothing
//   old left on screen.
// - uiFrost: what the desktop blurs behind that window: all of it in
//   Glassy, else nothing. uiBackdrop: the page's own frost behind its boxes
//   there (a blurred copy of the wallpaper, where it is behind the window).
//
// The two bars (the board's, an open chat's) are one bar (.ui-bar), as
// Omarchy's: where you are on the left (the Ⓐ and Agents | Projects; Back),
// what you look at in the middle (the search; the chat's name), and on the
// right icons in slots of one size, no box, and one outlined action.
//
// Their look is app/ui.css, styled only through its tokens (--card-*,
// --pill-*, --button-*, --tab-*...), which a theme can set: borders, corners
// and colors change everywhere at once. docs/components.md has the list.

"use strict";

const uiState = {
  open: new Map(),      // a section you opened or closed: its key -> open (kept across redraws)
  dropdown: null,       // the dropdown open now (uiDropdown)
  down: 0,              // when a finger (or the mouse button) went down on the page, while it's down
  up: 0,                // when it lifted (or the page last scrolled)
  later: new Map(),     // what waits for it to lift: key -> fn
};

// ---- drawn again only when it changed, and never under your finger
//
// The list comes every second or so while chats work. Drawn again each
// time, what you're about to tap is a new button, or moved: the tap lands
// on the one next to it, or under it. So a box's children are replaced
// only when they'd look different (uiSwap), and what the list's news
// redraws waits while a finger is down and the moment its tap takes, and
// while you write in a card's box (uiWhenStill). What you do yourself is
// drawn at once.

const UI_TAP = 450;     // a finger lifted: its click (and a double tap's second) still to come
const UI_HOLD = 5000;   // a finger down longer (or a lift the page never heard of): drawn anyway

addEventListener("pointerdown", () => { uiState.down = Date.now(); }, true);
// Safari lights :active (a card, a button, pressed) only on a page that
// listens for touches: lit the moment the finger lands.
addEventListener("touchstart", () => {}, { passive: true });
for (const type of ["pointerup", "pointercancel"]) {
  addEventListener(type, () => { uiState.down = 0; uiState.up = Date.now(); uiStillSoon(); }, true);
}
// A list still gliding after the finger's gone counts too: drawn again, it
// would stop under you.
addEventListener("scroll", () => { uiState.up = Date.now(); uiStillSoon(); }, { capture: true, passive: true });
// Out of a box you were writing in: what waited for it, drawn now (once the
// keys have landed where they go).
addEventListener("focusout", () => setTimeout(uiStillSoon), true);

// Writing in a box on a card (a task's Ask Jaken…) counts too: drawn again,
// it would be a new box, the cursor at its end, the phone's keyboard closed.
function uiTyping() {
  const a = document.activeElement;
  // (A box left with the keys in it, nothing typed a while: not typing.)
  return !!a && a.matches("textarea, input") && !!a.closest(".today") && Date.now() - uiState.typed < 30000;
}
addEventListener("input", () => { uiState.typed = Date.now(); }, true);
addEventListener("focusin", () => { uiState.typed = Date.now(); }, true);

function uiTouching() {
  const now = Date.now();
  return (uiState.down && now - uiState.down < UI_HOLD) || now - uiState.up < UI_TAP || uiTyping();
}

// fn now, or once the finger's gone (the last one under key, if more come).
function uiWhenStill(key, fn) {
  if (!uiTouching()) { uiState.later.delete(key); fn(); return; }
  uiState.later.set(key, fn);
  uiStillSoon();
}

let uiStillTimer = 0;
function uiStillSoon() {
  if (!uiState.later.size || uiTyping()) return;      // (out of the box: focusout)
  const now = Date.now();
  const at = Math.max(uiState.up + UI_TAP, uiState.down ? uiState.down + UI_HOLD : 0, now) + 10;
  clearTimeout(uiStillTimer);
  uiStillTimer = setTimeout(uiStill, at - now);
}

function uiStill() {
  if (uiTouching()) return uiStillSoon();
  const fns = [...uiState.later.values()];
  uiState.later.clear();
  for (const fn of fns) fn();
}

// el into sight in its own list (scroller, else the nearest one it's in),
// that list only: the browser's scrollIntoView scrolls every box around it
// too, and Safari the whole page (the chat's box and its last messages went
// off the bottom). block: nearest (moved only as much as it takes), start,
// end, center.
// The button the keys are on inside a card or a message (l / h), lit
// (.ui-in, with keys at hand) whatever the browser makes of its focus:
// Safari doesn't ring one focused by the keys. el null: none, in box.
function uiInner(box, el) {
  for (const x of box.querySelectorAll(".ui-in")) if (x !== el) x.classList.remove("ui-in");
  if (el) el.classList.add("ui-in");
}

// The one lit inside box (.ui-in), if it's still there to go to.
function uiInnerOf(box, among) {
  const el = box && box.querySelector(".ui-in");
  return el && among.includes(el) ? el : null;
}

function uiReveal(el, { scroller = null, block = "nearest", smooth = false, pad = 8 } = {}) {
  let box = scroller || el.parentElement;
  while (!scroller && box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  if (!box) return;
  const r = el.getBoundingClientRect(), v = box.getBoundingClientRect();
  const top = r.top - v.top - pad, bottom = r.bottom - v.bottom + pad;
  let by = 0;
  if (block === "start") by = top;
  else if (block === "end") by = bottom;
  else if (block === "center") by = (r.top + r.bottom) / 2 - (v.top + v.bottom) / 2;
  else if (top < 0) by = top;
  else if (bottom > 0) by = Math.min(bottom, top);      // taller than the list: its top
  if (Math.abs(by) >= 1) box.scrollBy({ top: by, behavior: smooth ? "smooth" : "auto" });
}

// A box you write in (a textarea) as tall as its words, up to max px (plus
// extra). Measured with no height of its own for an instant (auto) while
// what holds it keeps the height it has, so nothing around it moves: let go,
// the conversation over the box grew by the box's height for that instant,
// and Safari (no scroll anchoring to put it back) pulled what you read at
// its end up by that much, on every key of a long message. Its words'
// height, measured.
function uiFitField(field, { max = Infinity, extra = 0 } = {}) {
  const around = field.parentElement, held = around ? around.style.minHeight : "";
  if (around) around.style.minHeight = `${around.offsetHeight}px`;
  field.style.height = "auto";
  const tall = field.scrollHeight;
  field.style.height = `${Math.min(tall + extra, max)}px`;
  if (around) around.style.minHeight = held;
  return tall;
}

// box's children made nodes, unless they'd look the same (then it keeps its
// own, under your finger and in focus). True when it changed.
function uiSwap(box, nodes) {
  const next = document.createElement("div");
  next.append(...nodes.filter((n) => n !== null && n !== undefined && n !== false));
  if (next.innerHTML === box.innerHTML) return false;
  const fill = () => box.replaceChildren(...next.childNodes);
  if (typeof keepFocus === "function") keepFocus(box, fill); else fill();
  return true;
}

// box's children made nodes, changing the page no more than it must: a part
// that's the same but for which is on (its classes, aria-pressed) changed
// in place, its buttons kept, so a tap already on one isn't lost to a
// redraw; a part that's different, that part again. (uiSwap: the whole box,
// when anything differs.)
function uiPatch(box, nodes) {
  nodes = nodes.filter((n) => n !== null && n !== undefined && n !== false).map((n) => (n instanceof Node ? n : document.createTextNode(String(n))));
  const was = [...box.childNodes];
  if (was.length !== nodes.length || was.some((n, i) => n.nodeName !== nodes[i].nodeName)) {
    const fill = () => box.replaceChildren(...nodes);
    if (typeof keepFocus === "function") keepFocus(box, fill); else fill();
    return;
  }
  was.forEach((old, i) => uiPatchPart(old, nodes[i]));
}

function uiShape(n) {
  return n.nodeType === 1 ? n.outerHTML.replace(/ (class|aria-pressed)="[^"]*"/g, "") : n.textContent;
}

function uiPatchPart(old, next) {
  if (uiShape(old) === uiShape(next)) {
    if (old.nodeType !== 1) return;
    const olds = [old, ...old.querySelectorAll("*")], nexts = [next, ...next.querySelectorAll("*")];
    olds.forEach((el, i) => {
      const to = nexts[i];
      if (el.className !== to.className && typeof el.className === "string") el.className = to.className;
      const p = to.getAttribute("aria-pressed");
      if (p !== el.getAttribute("aria-pressed")) { if (p === null) el.removeAttribute("aria-pressed"); else el.setAttribute("aria-pressed", p); }
    });
    return;
  }
  const had = old.nodeType === 1 && old.contains(document.activeElement) ? document.activeElement : null;
  old.replaceWith(next);
  if (!had || next.nodeType !== 1) return;
  const name = (x) => x.getAttribute("aria-label") || x.textContent;
  const to = [...next.querySelectorAll("button, input, [tabindex]")].find((x) => name(x) === name(had));
  if (to) to.focus({ preventScroll: true });
}

// A card. head: what opens it (a chat) or opens its text (a task). kind: what
// it is (k-<kind>, for its look); hue: its project's color (ph-<hue>); lead:
// before the chip (an avatar); id: the chat it is, if one (its priority mark,
// data-id for the keys); unseen: a chat that answered and you haven't opened
// it since (lit, so it catches the eye), whatever it asks: by default its
// chat's own (today.js todayUnseen).
// sub: a line under its name (a conversation's: its last message, or what
// it's doing), its pill and count (uiUnread) stacked at its end, as a
// messaging app's list has them.
// on: the chat whose machine a card shows when it isn't the card's own (an
// agent's task: its agent's).
function uiCard({ kind, hue, lead = null, chip = "", title, sub = null, pill = null, count = 0, body = [], actions = [], open, id, label, unseen = null, on = null }) {
  // A chat's priority, when it isn't normal: its mark by its project (the chat's menu sets it).
  // Not your assistant's or an agent's: on top whatever its priority.
  const s = id && typeof rowOf === "function" ? rowOf(id) : null;
  // On a machine that doesn't answer: as last seen, dimmed, "<label> is off";
  // to read, not to act on (its buttons would go nowhere) until it's back.
  const off = s ? uiMachineOff(s) : "";
  if (off) {
    // "Off" by its machine's icon (dimmed), the whole of it in its label. Its
    // buttons stay: what you answer waits for it, and goes once it's back.
    pill = uiPill(/^Update/.test(off) ? "Update needed" : "Off", "quiet", { title: `${off}: what it shows is from when it last answered; what you send goes once it's back` });
  }
  // Moving to another machine: that, and nothing to do to it until it's there;
  // waiting to be free, or one that didn't move: a line saying so (uiMoveNote).
  if (s && !off && uiMoving(s)) {
    pill = uiMovePill(s);
    actions = [];
  }
  const move = s && !off && !uiMoving(s) ? uiMoveNote(s) : null;
  if (move) body = [move, ...body];
  if (unseen === null) unseen = !!s && typeof todayUnseen === "function" && todayUnseen(s);
  const prio = s && !isAgent(s) && s.priority && s.priority !== "normal" ? glyph(s.priority, `prio ${s.priority}`) : null;
  if (prio) prio.title = `${PRIORITY[s.priority]} priority`;
  const name = h("span", { class: "tcard-title" }, typeof title === "string" ? taskText(title) : title);
  const two = sub !== null || count;
  // Its machine (with two or more): on the right, by where it stands (its
  // state, an agent's time), as small as its pill.
  const where = s || on ? uiMachine(s || on) : null;
  const head = h("button", { class: `tcard-head today-go${two ? " two" : ""}`, type: "button", onclick: open, "aria-label": label || null },
    lead, prio, chip ? h("span", { class: "tcard-chip" }, chip) : null,
    two ? h("span", { class: "tcard-main" }, name, sub !== null ? h("span", { class: "tcard-sub" }, sub) : null) : name,
    two ? h("span", { class: "tcard-side" }, where || pill ? h("span", { class: "tcard-side-top" }, where, pill) : null, uiUnread(count))
        : where ? h("span", { class: "tcard-side-one" }, where, pill) : pill);
  // Lit unseen, it breathes a few times as it turns so (or the page opens
  // on it), then holds its glow (uiBreathing).
  const breath = uiBreathing(id, unseen && !off);
  // The whole card opens it (its buttons, links and boxes do their own thing).
  const card = h("article", { class: `tcard k-${kind} ph-${hue}${unseen && !off ? " unseen" : ""}${breath ? " breathe" : ""}${off ? " machine-off" : ""}`, "data-id": id || null,
                              onclick: (e) => { if (!e.target.closest("button, a, input, textarea, select, summary")) open(e); } }, head,
    ...body.filter(Boolean), actions.filter(Boolean).length ? h("div", { class: "tcard-actions" }, ...actions.filter(Boolean)) : null);
  // A chat's: held down on a phone, a right click on a computer (the menu key
  // with the keys): its menu, priority, name, commands, Complete (app.js rowMenu).
  if (s && typeof holdable === "function") holdable(head, () => rowMenu(s));
  // Done breathing at the end of a breath, its glow where it rests.
  if (breath) {
    card.addEventListener("animationiteration", (e) => {
      if (e.target !== card || e.animationName !== "tcard-unseen" || Date.now() < breath.until - 200) return;
      breath.done = true;
      card.classList.remove("breathe");
    });
  }
  return card;
}

// A card lit unseen breathes (ui.css, tcard-unseen) a few times as it turns
// so, or as the page opens on it, then holds its glow: a glow drawn again
// every frame for as long as it waits (hours, a card each) is a core of a
// computer with no GPU, and a phone's battery. Kept by chat, so a redraw
// that makes its card again doesn't make it breathe longer, nor again once
// done ({until, done}; null: it doesn't breathe).
const UI_BREATHS_MS = 3 * 2600;
const uiUnseen = new Map();
function uiBreathing(id, lit) {
  if (!id) return null;
  if (!lit) {
    uiUnseen.delete(id);
    return null;
  }
  let b = uiUnseen.get(id);
  if (!b) uiUnseen.set(id, (b = { until: Date.now() + UI_BREATHS_MS, done: false }));
  // (Past its time, one breath more at most, to the end of the one it's on.)
  return b.done || Date.now() > b.until + 2600 ? null : b;
}

// The machine a chat is on (docs/plan-omarchy-and-machines.md): its icon
// (a server, a laptop...: the one picked for it in Settings → Machines), or
// its name (Show machines as: names), on its card and over its chat, by
// where it stands; its name is its label (a hover says it; a card held, its
// menu). Only when the board has chats from two or more machines: with one
// there's nothing to tell apart.
function uiMachine(s, { head = false } = {}) {
  if (!s || typeof machinesShown !== "function" || machinesShown().length < 2) return null;
  const m = machineOf(s);
  const byName = app.view && app.view.machines_as === "name";
  const off = uiMachineOff(s);
  return h("span", { class: `ui-machine${head ? " head" : ""}${off ? " off" : ""}${byName ? " named" : ""}`, title: off || `On ${m.label}`,
                     role: "img", "aria-label": off || `On ${m.label}`, "data-machine": m.name, "data-icon": m.icon || "desktop" },
    byName ? null : glyph(`m-${m.icon || "desktop"}`), byName ? h("span", { class: "ui-machine-name" }, m.label) : null);
}

// "<label> is off" (or what to update) for a chat on a machine that doesn't answer, else "".
function uiMachineOff(s) { return s && typeof machineOff === "function" ? machineOff(s) : ""; }

// A chat moving to another machine (docs/plan-omarchy-and-machines.md,
// "Moving a chat"), or one that didn't: the same on its card, over its chat
// and in its box's place. Moving now: its pill, and nothing to do to it until
// it's there. Waiting until it's free: a line saying so, with Cancel. One that
// didn't move: why (it's as it was), with OK.
function uiMoving(s) { return s && s.moving && s.moving.when !== "free" ? s.moving : null; }
function uiMovePill(s) {
  const mv = uiMoving(s);
  return mv ? uiPill(`Moving to ${mv.label}…`, "working", { long: true, title: mv.step || "" }) : null;
}
function uiMoveNote(s, { dock = false } = {}) {
  const mv = s && s.moving, err = s && s.move_error;
  if (!mv && !err) return null;
  const cls = (kind) => `ui-move ${kind}${dock ? " dock" : ""}`;
  const tell = (body, said) => (e) => {
    e.stopPropagation();
    const b = e.currentTarget;
    b.disabled = true;
    api(chatPath(s, "/move"), body).then(() => { if (said) toast(said); }).catch((x) => { b.disabled = false; toast(x.message); });
  };
  if (mv && mv.when === "free") {
    const why = mv.step && mv.step.startsWith("Waiting: ") ? mv.step.slice(9) : "";
    return h("div", { class: cls("waiting"), role: "status" }, glyph("machine", "move-mark"),
      h("span", { class: "ui-move-text" }, `Moves to ${mv.label} once it's free`, why ? h("span", { class: "ui-move-why" }, ` · ${why}`) : null),
      h("button", { class: "text-btn", type: "button", onclick: tell({ cancel: true }, `It stays on ${machineOf(s).label}`) }, "Cancel"));
  }
  if (mv) {
    return h("div", { class: cls("moving"), role: "status" }, glyph("machine", "move-mark"),
      h("span", { class: "ui-move-text" }, `Moving to ${mv.label}…`, mv.step ? h("span", { class: "ui-move-why" }, ` ${mv.step}`) : null));
  }
  return h("div", { class: cls("failed"), role: "status" }, glyph("machine", "move-mark"),
    h("span", { class: "ui-move-text" }, `Didn't move to ${err.label}: `, h("span", { class: "ui-move-why" }, String(err.error || "").replace(/[^.…!?]$/, "$&."))),
    h("button", { class: "text-btn", type: "button", onclick: tell({ dismiss: true }) }, "OK"));
}

// How many of a chat's messages you haven't read, as a messaging app counts
// them: a round count, filled (99+ past 99); nothing for none.
function uiUnread(n) {
  n = Math.max(0, Math.floor(Number(n) || 0));
  if (!n) return null;
  return h("span", { class: "ui-unread", "aria-label": `${n} unread message${n === 1 ? "" : "s"}` }, n > 99 ? "99+" : String(n));
}

// When a message came (seconds), as a messaging app's list says it: its
// time today, Yesterday, its weekday this week, else its date.
function uiChatTime(sec, now = new Date()) {
  if (!sec) return "";
  const d = new Date(sec * 1000);
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  if (days <= 0) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString([], { weekday: "long" });
  return d.toLocaleDateString([], { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}

// What your assistant or an agent is up to, as a messaging app says it of
// someone: typing… while it works, that it asks you something; else
// nothing. tone: how it's lit (accent, ask).
function uiPresence(s) {
  if (!s) return null;
  const t = s.today || {};
  const asks = s.status === "waiting" || (s.secret_asks || []).length
    || (s.status !== "working" && (t.asks || []).length && !(typeof todayIsAnswered === "function" && todayIsAnswered(s)));
  if (asks) return { text: (s.secret_asks || []).length ? "asks you for a secret" : s.permission ? "asks your permission" : "asks you something", tone: "ask" };
  if (s.status === "working" || (s.waking && !s.sleeping)) return { text: "typing…", tone: "accent" };
  if (s.status === "running") return { text: "busy", tone: "accent" };
  return null;
}

// A pill: its words in its tone's color (ask, late, done, working, running,
// accent, warn, quiet; new: filled, a dot beating in it). working and running spin. long: words that may not fit, cut
// short with "…" (all of them on hover).
function uiPill(text, tone, { long = false, title = null } = {}) {
  const wheel = tone === "working" || tone === "running" ? spinner() : tone === "new" ? beat("tpill-beat", { "aria-hidden": "true" }) : null;
  return h("span", { class: `tpill t-${tone}${long ? " long" : ""}`, title: title || (long ? text : null) },
    wheel, long ? h("span", { class: "tpill-text" }, text) : text);
}

// A chat's work merged (its row's merged: {at, n, via, url, pr, since}), in
// words: "Merged ✓ 3:42 PM", "Merged ✓ yesterday 9:10 AM", "Merged ✓ ×3 · Fri 6:05 PM".
function uiMergedWords(m) {
  if (!m || !m.at) return "";
  const d = new Date(m.at * 1000), now = new Date();
  const clock = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  const when = days <= 0 ? clock : days === 1 ? `yesterday ${clock}`
    : days < 7 ? `${d.toLocaleDateString([], { weekday: "short" })} ${clock}` : d.toLocaleDateString([], { day: "numeric", month: "short" });
  return `Merged ✓ ${m.n > 1 ? `×${m.n} · ` : ""}${when}`;
}

// A button: primary (filled, the one thing to do), or a class of its own
// (quiet: words only; complete: Complete mission's).
function uiButton(label, act, primary = false, cls = "") {
  return h("button", { class: `tbtn${primary ? " primary" : ""}${cls ? ` ${cls}` : ""}`, type: "button", onclick: act }, label);
}

// A section: its head (a count, folded or not, and an action), its cards.
// fold: null never folds; true / false folds, open / closed at first (then
// as you left it). Nothing in it: nothing drawn.
function uiSection(kind, title, { count = null, fold = null, extra = null } = {}, ...kids) {
  kids = kids.flat().filter(Boolean);
  if (!kids.length) return null;
  const head = h("h2", { class: "tsec-head" }, h("span", { class: "tsec-title" }, title),
    count !== null ? h("span", { class: "tsec-count" }, String(count)) : null, h("span", { class: "tsec-gap" }), extra);
  if (fold === null) return h("section", { class: `tsec today-${kind}` }, head, h("div", { class: "tsec-cards" }, ...kids));
  const isOpen = uiState.open.has(kind) ? uiState.open.get(kind) : fold;
  const d = h("details", { class: `tsec today-${kind}`, ...(isOpen ? { open: true } : {}) },
    h("summary", { "aria-label": `${title}, ${count}` }, head), h("div", { class: "tsec-cards" }, ...kids));
  d.addEventListener("toggle", () => uiState.open.set(kind, d.open));
  return d;
}

// Folds, one under the other in one box (uiFold each).
function uiFolds(...folds) {
  return h("div", { class: "ufolds" }, ...folds.flat().filter(Boolean));
}

// A fold: a head that says the point, what's under it open or folded. title:
// words or a node; toggle(open): told when you open or fold it. set(open)
// on it opens or folds it without telling.
function uiFold(title, { open = false, toggle = null } = {}, ...kids) {
  const body = h("div", { class: "ufold-body" }, ...kids.flat().filter(Boolean));
  const head = h("button", { class: "ufold-head", type: "button" }, h("span", { class: "ufold-title" }, title));
  const el = h("section", { class: "ufold" }, head, body);
  el.set = (on) => {
    el.classList.toggle("open", on);
    head.setAttribute("aria-expanded", String(on));
    body.hidden = !on;
  };
  el.set(open);
  head.onclick = () => {
    el.set(!el.classList.contains("open"));
    if (toggle) toggle(el.classList.contains("open"));
  };
  return el;
}

// A briefing: what it comes to (lead: words or a node), then a few rows,
// label by label. rows: [{label, value (words or a node), tone}]; tone
// "you": your move, lit; "none": nothing to do, quiet.
function uiBrief(rows, { lead = null } = {}) {
  return h("div", { class: "brief" }, lead ? h("div", { class: "brief-lead" }, lead) : null,
    rows.length ? h("dl", { class: "brief-rows" }, ...rows.flatMap((r) => [
      h("dt", { class: r.tone || null }, r.label), h("dd", { class: r.tone || null }, r.value)])) : null);
}

// What's yours to do, a line each. items: [{text (words or a node), due, done}].
function uiActions(items) {
  return h("ul", { class: "acts" }, ...items.map((x) => h("li", { class: x.done ? "done" : null },
    h("span", { class: "act-text" }, x.text), x.due ? h("span", { class: "act-due" }, x.due) : null)));
}

// Tabs: one of a few. items: [{key, label, count, title}]; on: the key
// that's on; pick(key). Each says its count (what's your move there) in a
// badge. Into el if given (drawn again, the keys kept), else a new one.
// scroll: one of many (a new chat's projects), in one row that scrolls
// sideways, the one that's on brought into view when it changes.
function uiTabs(items, on, pick, el = null, label = "", { scroll = false } = {}) {
  const box = el || h("div", { class: `seg ui-tabs${scroll ? " scroll" : ""}`, role: "tablist", "aria-label": label || null });
  const kids = items.map((t) => h("button", { class: `control${t.key === on ? " on" : ""}`, type: "button", role: "tab", "data-tab": t.key,
                                              title: t.title || null, "aria-selected": String(t.key === on), onclick: () => pick(t.key) },
    t.label, t.count ? h("span", { class: "tab-count" }, String(t.count)) : ""));
  uiSwap(box, kids);
  if (box.classList.contains("scroll") && box.dataset.shown !== String(on) && box.clientWidth) {
    const at = box.querySelector(".control.on");
    if (at) {
      const r = at.getBoundingClientRect(), v = box.getBoundingClientRect();
      if (r.left < v.left) box.scrollLeft += r.left - v.left - 8;
      else if (r.right > v.right) box.scrollLeft += r.right - v.right + 8;
      box.dataset.shown = String(on);
    }
  }
  return box;
}

// The search box: its icon, the field, and the key that gets there (a
// computer's; not drawn on the phone). The field's own attributes in input.
function uiSearch({ placeholder = "Search", label = "Search", key = "/", cls = "", input = {} } = {}) {
  const field = h("input", { type: "search", placeholder, "aria-label": label, autocomplete: "off", autocorrect: "off",
                             autocapitalize: "off", spellcheck: "false", enterkeyhint: "search", ...input });
  const box = h("label", { class: `searchbox ui-search${cls ? ` ${cls}` : ""}` }, glyph("search"), field,
    key ? h("kbd", { class: "ui-search-key" }, key) : null);
  box.field = field;
  return box;
}

// The box you write in and send from, as a messaging app's: the field (a
// textarea, with its own keys, made by who uses it) between the buttons
// before it (+) and after it (the mic, Send), on one row, and over that
// row what goes with it (top: the pictures and files). Rounded as the
// theme rounds; its look is the --composer-* tokens. A chat's box
// (chat.js), a terminal's message line (terminal.js).
function uiComposer({ field, before = [], after = [], top = null, cls = "" }) {
  return h("div", { class: `composer ui-composer${cls ? ` ${cls}` : ""}` }, top,
    h("div", { class: "composer-row" }, ...before, field, ...after));
}

// One of the box's round buttons, a finger's size: kind is its class
// (attach, mic, send, stop), content its icon.
function uiComposerButton(kind, label, content, act, extra = {}) {
  return h("button", { class: `cbtn ${kind}`, type: "button", "aria-label": label, onclick: act || null, ...extra }, content);
}

// Gray text after what you've written in a box (field, a textarea): what
// it suggests comes next, as Cursor's Tab and Gmail's Smart Compose show
// it. Tab takes it all (and the next one is asked for at once, already
// fetched when it can be: Tab, Tab, Tab); → at the end (or Ctrl+→,
// Option+→ on a Mac) takes a word; a tap on it takes it all (a phone has no
// Tab). Typing what it says eats it as you go; anything else, moving the
// cursor or leaving the box drops it. Esc stays Claude's: it never
// dismisses one (Esc stops Claude), and Enter sends only what you wrote.
//   ask(text, signal) → {text, id, ahead} | null: what follows text (a
//     fetch the signal cancels when you type on). Asked the moment you
//     finish a word (a space), else once you pause in one (wait() ms), only
//     with the cursor at the end and when on() says so; one asked before for
//     the same text and context (key()) is shown again at once. ahead: the
//     next one may be fetched while this one shows.
//   said(id, outcome, took, waited): what became of one: "tab", "word"
//     (taken a word at a time, at least one), "typed" (written as it said),
//     "gone"; took, how many of its characters ended up in the box; waited,
//     ms from your last key (or the focus) to it on the screen.
//   max(): how tall the box may grow for it.
// Returns {typed(), refresh(), prefetch(text), clear(), shown()}: the box's
// owner calls typed() after every change to the field (typing, dictation, a
// draft put back, sending), refresh() when what it's asked with changed (a
// new reply), prefetch(text) to have one ready before the box is used.
function uiGhost(field, { ask, said = () => {}, on = () => true, key = () => "", wait = () => 150, max = () => Infinity }) {
  const host = field.parentElement;
  host.classList.add("ui-ghost-host");
  const typedEl = h("span", { class: "ui-ghost-typed" });
  const textEl = h("span", { class: "ui-ghost-text" });
  const keyEl = h("kbd", { class: "ui-ghost-key" });
  const box = h("div", { class: "ui-ghost", "aria-hidden": "true", hidden: true }, typedEl, textEl, keyEl);
  field.after(box);
  // shown: {id, whole (the box's text with all of it), text (what's left of
  // it to take), took (taken: Tab, →, a tap), ate (typed as it said), words}.
  // asking: the fetches under way ({text, ctl}): one for text a later text
  // goes on from is kept (its answer may still fit), the rest cancelled.
  let shown = null, timer = 0, asking = [], grew = false, taking = false, lastKey = performance.now();
  const seen = new Map();       // context + text → what it suggested (the latest 40), or its fetch
  const atEnd = () => field.selectionStart === field.value.length && field.selectionEnd === field.value.length;
  const here = () => document.activeElement === field;
  const keyOf = (text) => `${key()}\u0000${text}`;
  const remember = (k, v) => { seen.delete(k); seen.set(k, v); if (seen.size > 40) seen.delete(seen.keys().next().value); };

  function draw() {
    field.classList.toggle("ghosting", !!(shown && shown.text));      // (its placeholder hidden under it)
    if (!shown || !shown.text) {
      if (!box.hidden) {
        box.hidden = true;
        if (grew) { grew = false; uiFitField(field, { max: max() }); }
      }
      return;
    }
    // Laid exactly over the box's own text: its font, its padding, its width
    // without a scrollbar.
    const cs = getComputedStyle(field);
    for (const p of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "wordSpacing",
                     "textTransform", "textIndent", "tabSize", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
                     "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth"]) box.style[p] = cs[p];
    box.style.borderStyle = "solid";
    box.style.borderColor = "transparent";
    box.style.left = `${field.offsetLeft}px`;
    box.style.top = `${field.offsetTop}px`;
    box.style.width = `${field.clientWidth + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth)}px`;
    typedEl.textContent = field.value;
    textEl.textContent = shown.text;
    keyEl.textContent = matchMedia("(pointer: coarse)").matches ? "⇥" : "Tab";
    box.hidden = false;
    // The box a line taller for it, when it wraps past its end (up to its most).
    box.style.height = "auto";
    const need = box.scrollHeight - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth);
    if (need > field.clientHeight + 1 && field.clientHeight < max()) {
      uiFitField(field, { max: max(), extra: Math.max(0, need - field.scrollHeight) });
      grew = true;
    }
    box.style.height = `${field.offsetHeight}px`;
    box.scrollTop = field.scrollTop;
  }

  // The one shown is done with: what became of it said, gone from the box.
  function end(outcome) {
    const was = shown;
    shown = null;
    if (was && was.id) {
      const got = was.took + was.ate;
      said(was.id, outcome || (was.words ? "word" : got && !was.text ? "typed" : "gone"), got, was.waited);
    }
    draw();
  }

  function show(text, s) {
    if (shown) end();
    shown = { id: s.id, whole: text + s.text, text: s.text, took: 0, ate: 0, words: 0,
              waited: Math.max(0, Math.round(performance.now() - lastKey)) };
    const now = field.value;
    if (now.length > text.length) { shown.ate = now.length - text.length; shown.text = shown.whole.slice(now.length); }
    draw();
    // The one after it, fetched meanwhile: Tab shows it at once.
    if (s.ahead) fetchFor(shown.whole).catch(() => {});
  }

  // What follows text: asked for once (the same fetch for both who want it).
  function fetchFor(text, signal) {
    const k = keyOf(text);
    const had = seen.get(k);
    if (had) return had instanceof Promise ? had : Promise.resolve(had);
    const ctl = new AbortController();
    if (signal) signal.addEventListener("abort", () => ctl.abort(), { once: true });
    const p = Promise.resolve(ask(text, ctl.signal)).then((s) => {
      if (s) remember(k, s); else seen.delete(k);
      return s;
    }, (e) => { seen.delete(k); throw e; });
    remember(k, p);
    return p;
  }

  function stop(keep) {
    clearTimeout(timer);
    asking = asking.filter((a) => {
      if (keep !== undefined && keep.startsWith(a.text) && a.text) return true;
      a.ctl.abort();
      return false;
    });
  }

  function schedule(soon) {
    const text = field.value;
    stop(text);
    if (!on() || !atEnd() || !here() || text.trimStart().startsWith("/")) return;
    const had = seen.get(keyOf(text));
    if (had && !(had instanceof Promise)) return show(text, had);
    timer = setTimeout(async () => {
      const a = { text, ctl: new AbortController() };
      asking.push(a);
      let s = null;
      try { s = await fetchFor(text, had ? null : a.ctl.signal); } catch (e) { s = null; }
      asking = asking.filter((x) => x !== a);
      if (a.ctl.signal.aborted || !s || !s.text) return;
      // Written on meanwhile as it says: what's left of it, else nothing.
      const now = field.value;
      if (!on() || !atEnd() || !here() || shown || !(text + s.text).startsWith(now) || (text + s.text).length <= now.length) return;
      show(text, s);
    }, soon || had || !text || /\S\s$/.test(text) ? 0 : wait());     // (a word just finished: at once)
  }

  // The field changed: typed as it says (it shrinks), else asked again.
  function typed() {
    if (taking) return;
    lastKey = performance.now();
    if (shown) {
      const now = field.value, before = shown.whole.length - shown.text.length;
      if (atEnd() && shown.whole.startsWith(now) && now.length >= before) {
        shown.ate += now.length - before;
        shown.text = shown.whole.slice(now.length);
        if (shown.text) return draw();
        end();
        return schedule(true);
      }
      end();
    }
    schedule();
  }

  // Some or all of it into the box, as if typed (Ctrl+Z takes it back).
  function take(n) {
    if (!shown || !shown.text) return;
    const piece = shown.text.slice(0, n);
    taking = true;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
    let put = false;
    try { put = document.execCommand("insertText", false, piece); } catch (e) { put = false; }
    if (!put || !field.value.endsWith(piece)) field.setRangeText(piece, field.value.length, field.value.length, "end");
    shown.took += piece.length;
    shown.text = shown.whole.slice(field.value.length);
    field.dispatchEvent(new Event("input", { bubbles: true }));     // (its owner's typed(): saved, grown; not ours)
    taking = false;
    if (shown && !shown.text) {
      end(shown.words ? "word" : "tab");
      schedule(true);         // Tab, Tab, Tab: the next one
    } else draw();
  }

  field.addEventListener("keydown", (e) => {
    if (!shown || !shown.text || e.isComposing || !atEnd()) return;
    if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      take(shown.text.length);
    } else if (e.key === "ArrowRight" && !e.shiftKey && !e.metaKey && !(e.ctrlKey && e.altKey)) {
      e.preventDefault();
      e.stopPropagation();
      shown.words += 1;
      // A word, with the punctuation before it (", like": not "," alone).
      const m = shown.text.match(/^\s*[^\p{L}\p{N}\s]*\s*[^\s]*/u);
      take(m && m[0].trim() ? m[0].length : shown.text.length);
    }
  });
  // A tap on it: taken, the keyboard staying up (no blur on the way).
  for (const el of [textEl, keyEl]) {
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); });
    el.addEventListener("click", (e) => { e.preventDefault(); if (shown) take(shown.text.length); });
  }
  field.addEventListener("scroll", () => { box.scrollTop = field.scrollTop; });
  field.addEventListener("compositionstart", () => { stop(); end(); });
  field.addEventListener("compositionend", () => schedule());
  field.addEventListener("focus", () => { lastKey = performance.now(); schedule(); });
  field.addEventListener("blur", () => { stop(); end(); });
  // The cursor moved off the end (a click, the arrows, a selection):
  // dropped; back at the end (End, a click there): asked again.
  let wasEnd = true;
  document.addEventListener("selectionchange", () => {
    if (!here() || taking) return;
    const now = atEnd();
    if (!now && shown) end();
    else if (now && !wasEnd && !shown) schedule();
    wasEnd = now;
  });
  window.addEventListener("resize", () => { if (shown) draw(); });
  return {
    typed,
    refresh: () => { if (shown) end(); lastKey = performance.now(); schedule(); },
    prefetch: (text) => { if (on()) fetchFor(text).catch(() => {}); },
    clear: () => { stop(); end(); },
    shown: () => (shown && shown.text ? shown.text : ""),
  };
}

// A tool in a bar: its icon, its name for a screen reader and on hover.
function uiTool(icon, label, act, { title = "", cls = "", extra = {} } = {}) {
  return h("button", { class: `control ui-tool${cls ? ` ${cls}` : ""}`, type: "button", title: title || label, "aria-label": label,
                       onclick: act, ...extra }, glyph(icon));
}

// Your score: the streak (its flame lit; dim and pulsing while today has
// none yet and it's at risk; cooled while chats are stalled), and today's
// missions (a ring filling to your goal, if you have one). flash: a moment's
// pill by it (a fast reply). act: what a tap opens.
function uiScore({ streak = 0, today = 0, goal = 0, risk = false, cool = false, flash = "", title = "", act }) {
  const ring = goal ? h("span", { class: `ui-ring${today >= goal ? " full" : ""}` }) : null;
  if (ring) {
    const f = Math.min(1, today / goal), c = 2 * Math.PI * 6;
    ring.innerHTML = `<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><circle class="on" cx="8" cy="8" r="6" stroke-dasharray="${(f * c).toFixed(2)} ${c.toFixed(2)}"/></svg>`;
  }
  return h("span", { class: "ui-score-box" },
    flash ? h("span", { class: "ui-score-flash" }, glyph("bolt"), flash) : null,
    h("button", { class: `ui-score${risk ? " risk" : ""}${cool ? " cool" : ""}${streak ? "" : " cold"}`, type: "button", title, "aria-label": title, onclick: act },
      risk ? beat("ui-score-streak", {}, glyph("flame"), String(streak)) : h("span", { class: "ui-score-streak" }, glyph("flame"), String(streak)),
      h("span", { class: "ui-score-today" }, ring, h("span", {}, h("b", {}, String(today)), goal ? `/${goal}` : " today"))));
}

// Progress to something: its name, a bar, a note ("12 to Lieutenant").
function uiProgress({ label, value, max, note = "" }) {
  const f = max > 0 ? Math.max(0, Math.min(1, value / max)) : 1;
  return h("div", { class: "ui-progress" },
    h("div", { class: "ui-progress-head" }, h("b", {}, label), note ? h("span", {}, note) : null),
    h("div", { class: "ui-progress-track" }, h("span", { class: "ui-progress-fill", style: `width:${Math.round(f * 100)}%` })));
}

// Steps toward something, in their order (a cloud machine coming up): each
// done (✓, and when), the one under way (it spins, its words under it), one
// that failed (✗, why), the ones to come (dim). items: [{label, state: done
// | now | failed | next, note, at}].
function uiSteps(items) {
  return h("ol", { class: "ui-steps" }, ...items.map((it) => h("li", { class: `ui-step ${it.state || "next"}` },
    h("span", { class: "ui-step-mark", "aria-hidden": "true" },
      it.state === "now" ? spinner() : it.state === "done" ? glyph("check") : it.state === "failed" ? glyph("close") : null),
    h("span", { class: "ui-step-text" }, h("span", { class: "ui-step-label" }, it.label), it.note ? h("small", {}, it.note) : null),
    it.at ? h("span", { class: "ui-step-at" }, it.at) : null)));
}

// One of a few, a row each: its words (a badge by them: Recommended), a line
// under them, what's at its end (a price), the one picked lit and checked.
// items: [{key, label, detail, aside, badge, lead, dim, disabled}]; pick(key).
function uiPick(items, { on = null, pick, label = "" } = {}) {
  return h("div", { class: "ui-pick", role: "radiogroup", "aria-label": label }, ...items.map((it) =>
    h("button", { class: `ui-pick-row${it.key === on ? " on" : ""}${it.dim ? " dim" : ""}`, type: "button", role: "radio",
                  "aria-checked": String(it.key === on), disabled: !!it.disabled, "data-key": it.key, onclick: () => pick(it.key) },
      it.lead || null,
      h("span", { class: "ui-pick-text" },
        h("span", { class: "ui-pick-label" }, it.label, it.badge ? h("span", { class: "ui-pick-badge" }, it.badge) : null),
        it.detail ? h("small", {}, it.detail) : null),
      it.aside ? h("span", { class: "ui-pick-aside" }, it.aside) : null,
      h("span", { class: "ui-pick-check" }, it.key === on ? glyph("check") : null))));
}

// A price as people read it: €5.99, $48, 12.99 GBP (as bin/amarchy's cloud_money).
function uiMoney(amount, currency) {
  if (amount === null || amount === undefined || amount === "") return "";
  const n = Number(amount);
  const text = Number.isInteger(n) ? String(n) : n.toFixed(2);
  const sign = { EUR: "€", USD: "$", GBP: "£" }[String(currency || "").toUpperCase()];
  return sign ? `${sign}${text}` : `${text} ${currency || ""}`.trim();
}

// A number to pick, with − and +: its label, what it shows (show(n)), set(n).
function uiStepper({ label, value, min = 0, max = 99, show = String, set }) {
  return h("div", { class: "ui-stepper" }, h("span", { class: "ui-stepper-label" }, label),
    h("button", { class: "tbtn", type: "button", "aria-label": `Less: ${label}`, disabled: value <= min || null, onclick: () => set(value - 1) }, "−"),
    h("b", { class: "ui-stepper-value" }, show(value)),
    h("button", { class: "tbtn", type: "button", "aria-label": `More: ${label}`, disabled: value >= max || null, onclick: () => set(value + 1) }, "+"));
}

// Badges: [{name, about, on, when}], the earned lit, the rest to earn, dim.
function uiBadges(items) {
  return h("div", { class: "ui-badges" }, ...items.map((b) =>
    h("div", { class: `ui-badge${b.on ? " on" : ""}`, title: b.about },
      glyph("medal"), h("b", {}, b.name), h("span", {}, b.on ? b.when || b.about : b.about))));
}

// Big numbers: [{n, label, on}], each its word under it (on: lit, a record), in one row.
function uiTiles(items) {
  return h("div", { class: "ui-tiles", style: `--tiles:${items.length}` }, ...items.map((t) =>
    h("div", { class: `ui-tile${t.on ? " on" : ""}` }, h("b", {}, String(t.n)), h("span", {}, t.label))));
}

// Bars: [{n, label}], scaled to the biggest; the last is lit (today).
function uiChart(items) {
  const top = Math.max(1, ...items.map((b) => b.n));
  return h("div", { class: "ui-chart", role: "img", "aria-label": items.map((b) => `${b.label} ${b.n}`).join(", ") },
    ...items.map((b, i) => h("div", { class: `ui-chart-bar${i === items.length - 1 ? " on" : ""}` },
      h("span", { class: "ui-chart-n" }, b.n ? String(b.n) : ""),
      h("span", { class: "ui-chart-fill", style: `height:${Math.round((b.n / top) * 100)}%` }),
      h("span", { class: "ui-chart-label" }, b.label))));
}

// Your assistant's or an agent's picture (session_view "assistant": "main"
// or "agent"): yours (amarchy assistant --picture, amarchy agents <id>
// --picture), by its hash; else amarchy's own (app/assistant.svg) for your
// assistant, and for an agent its initial on its project's color, so two of
// them never look alike. The 192 one is what the lists show (about 70 KB, not
// the 512's 420 KB, and every row's picture is drawn again each time the list
// changes); the big one only where it's shown big. cls: its size (ui.css
// --avatar-*): small (in a button), list (its line in Chats), head (over
// its chat), big; on any card, the card's (--avatar-card) but list.
function avatar(s, cls) {
  const size = cls === "big" ? 512 : 192;
  const own = /^[0-9a-f]{12}$/.test(s.picture || "");
  if (!own && s.assistant === "agent") {
    const NS = "http://www.w3.org/2000/svg";
    const el = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
    const svg = el("svg", { viewBox: "0 0 100 100", class: `avatar letter ph-${todayHue(s.repo)}${cls ? ` ${cls}` : ""}`, "aria-hidden": "true" });
    const t = el("text", { x: "50", y: "50", "text-anchor": "middle", "dominant-baseline": "central" });
    t.textContent = (Array.from(String(s.assistant_name || s.task || projectName(s.repo) || "?").trim())[0] || "?").toUpperCase();
    svg.append(el("circle", { cx: "50", cy: "50", r: "50" }), t);
    return svg;
  }
  const src = own ? machinePath(s, `/picture/${s.picture}-${size}.png`) : "/assistant.svg";
  return h("img", { class: `avatar${cls ? ` ${cls}` : ""}`, src, alt: "", draggable: "false" });
}

// Your assistant or one of your agents: a chat that lives on, never a
// mission to complete (no Complete, no Stalled, no priority: on top).
function isAgent(s) { return !!s && (s.assistant === "main" || s.assistant === "agent"); }

// What a chat's box says before you type: your assistant or an agent by its name.
function composerPlaceholder(s) { return isAgent(s) ? `Message ${s.assistant_name || "Assistant"}` : "Message Claude"; }

// Over an open chat, on the phone as on a computer: one row of boxes of
// one height, neutral: Back (‹); its project (or your assistant's
// picture) and its name (a tap: rename); where it stands (its tone a dot);
// ⋯ (its menu: the Terminal, Changes and Details, its name, its
// priority…); its Preview (in a tab); an agent's Board (board: {on,
// toggle()}: its board beside the chat, lit while it shows; else it opens
// in the home's place); Complete, last. Returns the children, for the head
// to hold.
// Your assistant's or an agent's: its picture and name, what it's up to
// under the name (uiPresence: typing…), as a messaging app's head has them,
// and no state box.
function uiChatHead(s, { back, rename, complete, more, backTitle = "Back", board = null } = {}) {
  const main = isAgent(s);
  const now = main ? uiPresence(s) : null;
  return [
    h("button", { class: "control ui-action board-back", type: "button", title: backTitle, "aria-label": "Back", onclick: back }, glyph("back")),
    h("button", { class: `head-title${main ? " who" : ""}`, type: "button", title: `${where(s)} · rename`, onclick: rename },
      main ? avatar(s, "head") : h("span", { class: `tcard-chip ph-${todayHue(s.repo)}` }, todayChip(s)),
      main ? h("span", { class: "head-name" }, taskText(s.assistant_name || "Assistant"),
               now ? h("span", { class: `head-sub t-${now.tone}`, role: "status" }, now.text) : null)
        : taskText(s.task || "New chat", s.task ? "" : "untitled")),
    h("div", { class: "head-btns" },
      // Its machine, then where it stands (a box as the buttons are, its tone a dot in it): as on its card.
      uiMachine(s, { head: true }),
      main ? null : h("span", { class: "head-state", role: "status" }, todayStatePill(s), sleepMark(s)),
      h("button", { class: "control ui-action more", type: "button", title: "This chat: its terminal, changes, details…", "aria-label": "This chat",
                    "aria-haspopup": "menu", onclick: more }, glyph("more")),
      uiPreview(s, { head: true }),
      main ? uiBoardButton(s, board) : null,
      main || !complete ? null : h("button", { class: "control ui-action complete", type: "button", title: "Complete mission: it reached its goal, close it (Ctrl+Alt+W)",
                                               "aria-label": "Complete mission", onclick: complete }, glyph("check"), h("span", { class: "label" }, "Complete"))),
  ];
}

// An agent's boards, on its chat's bar, with how many cards wait on you
// there: beside the chat (board: {on, toggle()}: the side panel's Board, the
// phone's Chat | Board; lit while it shows), else open in the home's place
// (boards.js boardsPick: Boards, a dropdown, for several; Back: the chat).
function uiBoardButton(s, board = null) {
  const bs = typeof boardsOf === "function" ? boardsOf(s) : [];
  if (!bs.length) return null;
  const yours = bs.reduce((n, b) => n + boardsYoursOf(b), 0);
  const on = !!(board && board.on);
  return h("button", { class: `control ui-action head-board${on ? " on" : ""}`, type: "button", "aria-pressed": board ? String(on) : null,
                       "aria-haspopup": !board && bs.length > 1 ? "menu" : null,
                       title: on ? "Back to the chat" : bs.length > 1 ? `${s.assistant_name || "Its"} boards` : `${bs[0].title}: ${s.assistant_name || "its"} board`,
                       onclick: (e) => (board ? board.toggle() : boardsPick(s, e.currentTarget)) },
    glyph("board"), h("span", { class: "label" }, bs.length > 1 ? "Boards" : "Board"), yours ? h("span", { class: "tab-count" }, String(yours)) : null);
}

// A chat's live previews (amarchy preview): the same on its head and its
// card, there as soon as its Claude registers one. Answering, a tap opens
// it. Not running, a tap starts it where you are (the server runs its
// command, no message to Claude, nothing opens): the button turns and says
// Starting… until it answers, then a toast says it's ready (a tap on it opens
// it) and the button is Preview. Starting, a tap opens its sheet (what it
// writes). Failed, a tap opens its sheet (what it wrote, Try again, Ask
// Claude to fix it). One registered as an address only (from before),
// nothing answering: a tap asks its Claude to start it, and to register it,
// as a message (once a minute at most). A chat with several (an app and its
// admin, a storybook) has one button, Previews: a dropdown of them by name,
// each doing what its own button would.
const uiPreviewAsked = new Map();     // chat + key -> when: asked, for the moment it takes
const uiPreviewStarted = new Map();   // chat + key -> {id, key}: started from here, until it answers or stops

const UI_PREVIEW_WORDS = { up: "Preview", starting: "Starting…", stopped: "Start preview", failed: "Preview failed", down: "Restart preview" };
// Each in the dropdown: where it stands, and what a tap does.
const UI_PREVIEW_ROW = { up: "Open", starting: "Starting…", stopped: "Not running: start it", failed: "Failed: see why", down: "Not answering: ask Claude" };

// A chat's previews, as the list has them: [{key, name, label, url, run, state}].
function uiPreviews(s) { return (s && s.previews) || []; }
function uiPreviewAt(id, p) { return `${id}\n${(p && p.key) || ""}`; }
function uiPreviewFind(s, key) { return uiPreviews(s).find((p) => (p.key || "") === (key || "")) || null; }

// Its address, short: amarchy:5180/app (not https://, nor the tailnet's
// name amarchy serves it over HTTPS at: amarchy.tail1234.ts.net).
function uiPreviewWhere(url) {
  return String(url || "").replace(/^https?:\/\//, "").replace(/^([^.:/]+)\.[^.:/]+\.ts\.net(?=[:/]|$)/i, "$1").replace(/\/$/, "");
}

function uiPreviewOf(p) {
  return (p && p.state) || (p && p.run ? "stopped" : "down");
}

// What it's called in a toast: the chat's preview, or (of several) its name.
function uiPreviewName(s, p) {
  const several = uiPreviews(s).length > 1 && p && p.label;
  if (several) return s && s.task ? `${s.task}'s ${p.label}` : p.label;
  return s && s.task ? `${s.task}'s preview` : "The preview";
}

// Start it, in the background: its button says so at once (ahead of the
// server's list, app.js aheadOf), and nothing opens.
function uiPreviewStart(s, p) {
  const id = s.id, key = p.key || "", at = uiPreviewAt(id, p);
  if (uiPreviewStarted.has(at)) return;
  uiPreviewStarted.set(at, { id, key });
  const done = api(chatPath(id, "/preview"), { action: "start", key });
  done.catch(() => uiPreviewStarted.delete(at));      // it didn't start: aheadOf says why
  const previews = uiPreviews(rowOf(id) || s).map((x) => ((x.key || "") === key ? { ...x, state: "starting" } : x));
  aheadOf(id, { previews }, (r) => { const q = uiPreviewFind(r, key); return !q || q.state !== "stopped"; }, done).catch(() => {});
  uiDropdownRedraw();
}

// With each list (app.js refresh): one started from here answers, or stopped.
function uiPreviewSettle() {
  for (const [at, { id, key }] of [...uiPreviewStarted]) {
    const s = rowOf(id);
    const p = uiPreviewFind(s, key);
    const state = p ? uiPreviewOf(p) : "";
    if (state === "starting") continue;
    uiPreviewStarted.delete(at);
    if (!state) continue;
    const name = uiPreviewName(s, p);
    if (state === "up") toast(`${name} is ready`, { label: "Open", act: () => openLink(p.url) });
    else toast(state === "failed" ? `${name} didn't start` : `${name} stopped on its own`, { label: "See why", act: () => uiPreviewSheet(s, p) });
  }
  uiDropdownRedraw();
}

// Open it (or start it, or say why it can't): one of a chat's previews; with
// none named and several, the one you pick (under the button you tapped, or a
// menu from the keys).
function uiPreviewGo(s, p = null, anchor = null) {
  const ps = uiPreviews(s);
  if (!ps.length) return toast("No preview in this chat yet");
  if (!p && ps.length > 1) {
    // From the keys: under its Previews button when it's on screen (the chat's head, its card), else a menu.
    anchor = anchor || [...document.querySelectorAll(`[data-dropdown="previews:${CSS.escape(s.id)}"]`)].find((b) => b.offsetParent) || null;
    return anchor ? uiPreviewDropdown(s, anchor) : uiMenu("Previews", uiPreviewItems(s, (q) => uiPreviewGo(s, q)));
  }
  p = p || ps[0];
  const state = uiPreviewOf(p);
  if (state === "up") return openLink(p.url);
  if (state === "failed" || state === "starting") return uiPreviewSheet(s, p);
  if (state === "stopped") return uiPreviewStart(s, p);
  const at = uiPreviewAt(s.id, p);
  const asked = uiPreviewAsked.get(at);
  if (asked && Date.now() - asked < 60000) return;
  uiPreviewAsked.set(at, Date.now());
  const named = p.name ? ` --name '${p.name.replace(/'/g, "")}'` : "";
  sendTo(s.id, { text: `The preview at ${p.url} isn't answering: start it again, and register it (amarchy preview --run '<command>' ${p.url}${named}) so its Preview button starts it from now on.` })
    .then(() => toast(ps.length > 1 ? `Asked it to start ${p.label} again` : "Asked it to start the preview again"))
    .catch((e) => { uiPreviewAsked.delete(at); toast(e.message); });
  uiDropdownRedraw();
}

// Asked to start one again, a moment ago: it waits.
function uiPreviewAsking(s, p) {
  return uiPreviewOf(p) === "down" && Date.now() - (uiPreviewAsked.get(uiPreviewAt(s.id, p)) || 0) < 60000;
}

// A chat's previews as a menu's items (the dropdown, uiMenu): each by its
// name, where it stands under it; act(p) when it's picked.
function uiPreviewItems(s, act) {
  return uiPreviews(s).map((p) => {
    const state = uiPreviewOf(p);
    const asked = uiPreviewAsking(s, p);
    return { label: p.label || p.url, detail: asked ? "Asked Claude…" : `${UI_PREVIEW_ROW[state]} · ${uiPreviewWhere(p.url)}`,
             icon: state === "starting" ? "" : "preview", lead: state === "starting" ? spinner() : null, bad: state === "failed",
             tone: state, disabled: asked, act: () => act(p) };
  });
}

// Previews, its dropdown: a tap on one does what its own button would.
function uiPreviewDropdown(s, anchor) {
  const id = s.id;
  return uiDropdown(anchor, () => uiPreviewItems(rowOf(id) || s, (p) => uiPreviewGo(rowOf(id) || s, p)),
                    { label: "Previews", key: `previews:${id}` });
}

function uiPreview(s, { head = false } = {}) {
  const ps = uiPreviews(s);
  if (!ps.length) return null;
  if (ps.length > 1) return uiPreviewsButton(s, ps, head);
  const p = ps[0];
  const state = uiPreviewOf(p);
  if (state !== "down") uiPreviewAsked.delete(uiPreviewAt(s.id, p));
  const asked = uiPreviewAsking(s, p);
  const words = asked ? "Restarting…" : UI_PREVIEW_WORDS[state];
  const title = { up: `Open ${p.url}`, starting: `${p.url} is starting: see what it writes`,
                  stopped: `Start ${p.url}`, failed: `${p.url} stopped with an error: see why`,
                  down: `${p.url} isn't answering: ask its Claude to start it again` }[state];
  const go = (e) => {
    e.stopPropagation();
    e.preventDefault();
    uiPreviewGo(s, p);
    if (state === "down") {
      const b = e.currentTarget;
      b.disabled = true;
      (b.querySelector(".label") || b).textContent = "Restarting…";
    }
  };
  const busy = state === "starting";
  const cls = `ui-preview${state === "failed" ? " bad" : ""}${busy ? " busy" : ""}`;
  if (head) return h("button", { class: `control ui-action ${cls}`, type: "button", title, "aria-label": words, "aria-busy": busy ? "true" : null,
                                 disabled: asked || null, onclick: go }, busy ? spinner() : glyph("preview"), h("span", { class: "label" }, words));
  if (state === "up") return h("a", { class: `tbtn ${cls}`, href: p.url, target: "_blank", rel: "noopener", title, onclick: go }, glyph("preview"), words);
  return h("button", { class: `tbtn ${cls}`, type: "button", title, "aria-busy": busy ? "true" : null, disabled: asked || null, onclick: go }, busy ? spinner() : null, words);
}

// Several: Previews, and a tap opens the dropdown of them. It turns while
// one starts, and says when one failed.
function uiPreviewsButton(s, ps, head) {
  const states = ps.map(uiPreviewOf);
  const busy = states.includes("starting"), bad = states.includes("failed");
  const title = `${ps.length} previews: ${ps.map((p) => p.label).join(", ")}`;
  const open = (e) => {
    e.stopPropagation();
    e.preventDefault();
    const b = e.currentTarget;
    if (uiDropdownOpen(`previews:${s.id}`, b)) return uiDropdownClose();
    uiPreviewDropdown(s, b);
  };
  const cls = `ui-preview ui-previews${bad ? " bad" : ""}${busy ? " busy" : ""}`;
  const attrs = { type: "button", title, "aria-label": "Previews", "aria-haspopup": "menu", "aria-expanded": "false",
                  "aria-busy": busy ? "true" : null, "data-dropdown": `previews:${s.id}`, onclick: open };
  if (head) return h("button", { class: `control ui-action ${cls}`, ...attrs }, busy ? spinner() : glyph("preview"),
                     h("span", { class: "label" }, "Previews"), glyph("down", "ui-drop-mark"));
  return h("button", { class: `tbtn ${cls}`, ...attrs }, busy ? spinner() : null, "Previews", glyph("down", "ui-drop-mark"));
}

// Its size, as said: 412 MB, 1.4 GB.
function uiBytes(n) {
  return n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`;
}

// Where a chat's preview stands, in words (its sheet, Details, Automations).
function uiPreviewStatus(p) {
  const since = (t) => (t ? new Date(t * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "");
  const why = { idle: `unused for ${Math.round((p.idle || 10800) / 3600 * 10) / 10} h`, closed: "the chat was completed", changed: "its command changed", cleared: "taken off" };
  const mem = p.memory ? ` · ${uiBytes(p.memory)} of ${p.memory_max}` : "";
  switch (p.state) {
    case "up": return p.run ? `Running${mem}${p.since ? ` · since ${since(p.since)}` : ""}` : "Answering";
    case "starting": return `Starting${mem}`;
    case "failed": return "Stopped with an error";
    case "stopped": return p.why && why[p.why] ? `Stopped: ${why[p.why]}` : "Not running";
    default: return "Not answering";
  }
}

// Manage one of a chat's previews (the chat's menu, Details): its sheet; of
// several, the one you pick first.
function uiPreviewManage(s) {
  const ps = uiPreviews(s);
  if (ps.length > 1) return uiMenu("Previews", uiPreviewItems(s, (p) => uiPreviewSheet(s, p)));
  return uiPreviewSheet(s, ps[0] || null);
}

// One of a chat's previews, whole: where it stands, what runs it, what it
// wrote, and Open, Start, Restart, Stop (Ask Claude to fix it, when it
// failed): started here, it says so as it comes up, and Open it once it
// answers. Its sheet, on the phone and the computer; the chat's menu opens
// it. Of several, its name heads it.
async function uiPreviewSheet(s, which = null) {
  const id = s.id;
  const key = which ? which.key || "" : null;
  const several = uiPreviews(rowOf(id) || s).length > 1;
  const body = h("div", { class: "preview-one" }, h("p", { class: "hint" }, "…"));
  const back = sheet({ key: "preview" }, sheetHead(several && which ? which.label || "Preview" : "Preview", s.task || ""), body);
  let p = null, busy = "";
  const act = async (action) => {
    busy = action;
    draw();
    try {
      const d = await api(chatPath(id, "/preview"), { action, key: p.key || "" });
      p = d.preview || p;
    } catch (e) {
      toast(e.message);
      if (e.data && e.data.preview) p = e.data.preview;
    }
    busy = "";
    draw();
  };
  const fix = () => {
    const log = (p.log || "").split("\n").slice(-15).join("\n");
    const again = p.name && several ? ` --name '${p.name.replace(/'/g, "")}'` : "";
    sendTo(id, { text: `The preview${several ? ` ${p.label}` : ""} (${p.run}) stopped with an error. Its log ends:\n\n${log}\n\nFix it and start it again (amarchy preview restart${again}).` })
      .then(() => { toast("Asked Claude to fix it"); closeSheet(); }, (e) => toast(e.message));
  };
  const item = (label, value) => (value ? h("div", { class: "kv" }, h("span", { class: "k" }, label), h("span", { class: "v" }, value)) : null);
  const draw = () => {
    if (!p) return;
    const running = p.state === "up" || p.state === "starting";
    const button = (label, action, primary) => h("button", { class: `control wide${primary ? " primary" : ""}`, type: "button", disabled: !!busy || null,
                                                       onclick: () => act(action) }, busy === action ? `${label}…` : label);
    const kids = [
      h("p", { class: `preview-state ${p.state}` }, uiPreviewStatus(p)),
      h("div", { class: "details" },
        item("Address", h("code", {}, p.url)),
        item("Command", p.run ? h("code", {}, p.run) : "None: an address only"),
        item("Stops with", p.stop ? h("code", {}, p.stop) : null),
        item("Ports", (p.ports || []).length ? p.ports.join(", ") : null),
        item("Limits", p.run ? `${p.memory_max} of memory · stops after ${Math.round(p.idle / 360) / 10} h unused` : null)),
      p.state === "up" ? h("button", { class: "control wide primary", type: "button", onclick: () => openLink(p.url) }, "Open it") : null,
      p.run && !running ? button(p.state === "failed" ? "Try again" : "Start it", "start", p.state !== "up") : null,
      p.run && running ? button("Restart", "restart") : null,
      p.run && running ? button("Stop", "stop") : null,
      p.state === "failed" ? h("button", { class: "control wide", type: "button", onclick: fix }, "Ask Claude to fix it") : null,
      p.log ? h("div", { class: "section" }, "What it wrote") : null,
      p.log ? h("pre", { class: "auto-log preview-log", role: "log" }, p.log) : null,
    ];
    keepFocus(body.parentNode || body, () => body.replaceChildren(...kids.filter(Boolean)));
  };
  const load = async () => {
    try {
      const r = await fetch(chatPath(id, `/preview${key !== null ? `?key=${encodeURIComponent(key)}` : ""}`));
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Couldn't read it");
      p = d;
      draw();
    } catch (e) {
      if (!p) body.replaceChildren(h("p", {}, e instanceof TypeError ? "Can't reach Amarchy" : e.message));
    }
  };
  back.redraw = load;
  await load();
  const tick = setInterval(() => {
    if (!back.isConnected) return clearInterval(tick);
    if (!back.hidden && document.visibilityState === "visible" && !busy) load();
  }, 2000);
}

// Complete stopped its previews, and something of one is still there (a
// process on its port, what its stop command didn't stop): the chat stays
// until it's gone. Its Claude is asked to stop it; you complete it after.
function uiPreviewLeft(s, left) {
  const ask = () => sendTo(s.id, {
    text: `I want to complete this chat, but its preview is still running after amarchy stopped it:\n${left.map((x) => `- ${x}`).join("\n")}\n\nStop it (and whatever started it), check its ports are free, then tell me it's done so I can complete the chat. If it isn't this chat's, run amarchy preview --clear.` })
    .then(() => { toast("Asked Claude to stop it"); closeSheets(); }, (e) => toast(e.message));
  sheet({ key: "preview-left" }, sheetHead("Its preview is still running", "Complete it once that's stopped"),
    h("ul", { class: "close-stops" }, ...left.map((x) => h("li", {}, x))),
    h("button", { class: "control wide primary", type: "button", onclick: ask }, "Ask Claude to stop it"),
    h("button", { class: "control wide", type: "button", onclick: closeSheet }, "Cancel"));
}

// A bar's one thing to do, outlined (not filled): an icon, its words (an
// icon alone on a phone), the key that does it on a computer.
function uiAction(icon, label, act, { title = "", key = "", cls = "" } = {}) {
  return h("button", { class: `control ui-action${cls ? ` ${cls}` : ""}`, type: "button", title: title || label, "aria-label": label, onclick: act },
    glyph(icon), h("span", { class: "label" }, label), key ? h("kbd", { class: "ui-key" }, key) : null);
}

// The Ⓐ: the Amarchy menu (everything you can do, the keys for what has
// one, any chat by its name), as Omarchy's mark opens its own. Its dot: an automation that failed.
function uiBrand(act, title = "Amarchy menu (Ctrl+Alt+M)") {
  return h("button", { class: "control ui-action ui-brand auto-btn", type: "button", title, "aria-label": "Amarchy menu", "aria-haspopup": "menu",
                       onclick: act, oncontextmenu: (e) => { e.preventDefault(); act(); } },
    glyph("brand", "ui-brand-mark"), h("span", { class: "auto-dot", "aria-hidden": "true" }));
}

// A menu: items [{label, detail, icon, key, act, group: () => ({title,
// items}), desk: only on a computer, on: the one lit (the keys start on
// it), always: shown whatever you look for, typed: only once you look for
// it}]. On a computer the keyboard's
// card (desk.js picker); on the phone a sheet, a group opening one of its
// own. search: a box over it that narrows it (its placeholder), on both.
function uiMenu(title, items, { search = "" } = {}) {
  items = items.filter((it) => it && (app.desk || !it.desk));
  if (app.desk && typeof picker === "function") return picker({ title, items, placeholder: search || undefined });
  const row = (it) => h("button", { class: `menu-item${it.danger ? " danger" : ""}${it.on ? " on" : ""}`, type: "button", onclick: async () => {
    if (it.group) { const g = await it.group(); return uiMenu(g.title, g.items); }
    closeSheets();
    if (it.act) it.act("");
  } }, h("span", { class: "label" }, it.icon ? glyph(it.icon, "icon") : null,
         h("span", { class: "ui-menu-text" }, it.label, it.detail ? h("small", {}, it.detail) : null)),
    it.group ? h("span", { class: "val" }, "›") : null);
  // (typed: a row only once you type, and it fits: a chat in the menu.)
  const rows = items.filter((it) => search || !it.typed).map((it) => Object.assign(row(it), { item: it, hidden: !!it.typed }));
  const menu = h("div", { class: "menu ui-menu" }, ...rows);
  if (!search) return sheet(sheetHead(title), menu);
  // What you type narrows it; Enter picks the first one left.
  const box = uiSearch({ placeholder: search, label: search, key: "", cls: "ui-menu-search", input: { enterkeyhint: "go" } });
  const shown = () => rows.filter((r) => !r.hidden);
  box.field.addEventListener("input", () => {
    const q = box.field.value.trim().toLowerCase();
    const fits = (it) => `${it.label} ${it.detail || ""}`.toLowerCase().includes(q);
    for (const r of rows) r.hidden = r.item.typed ? !q || !fits(r.item) : !!q && !r.item.always && !fits(r.item);
  });
  box.field.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    const first = shown()[0];
    if (first) first.click();
  });
  const back = sheet(sheetHead(title), box, menu);
  const on = rows.find((r) => r.item.on);
  if (on) requestAnimationFrame(() => uiReveal(on, { scroller: back.querySelector(".sheet"), block: "center" }));
  return back;
}

// A dropdown: a few things to pick, under the button that opened it (over
// it when there's no room under), the same on the phone and the computer.
// items() (drawn again with uiDropdownRedraw, as what they say changes):
// [{label, detail, icon (a glyph's name), lead (a node instead), bad,
// disabled, on (the one picked: lit, checked at its end), act}]. A tap picks one; ↑ ↓ (j k) move, ↵ picks, Esc, Tab or a
// tap outside close it. Its button says it's open (aria-expanded); key: which
// one it is, to find its button again when the list draws it anew.
function uiDropdown(anchor, items, { label = "", key = "" } = {}) {
  uiDropdownClose();
  const list = typeof items === "function" ? items : () => items;
  const menu = h("div", { class: "ui-dropdown", role: "menu", "aria-label": label || null });
  const dd = { el: menu, anchor, key, redraw: null, close: null, keyed: !!(lastInput && lastInput.keys) };
  const rows = () => [...menu.querySelectorAll(".ui-drop-row:not(:disabled)")];
  // Drawn again only when what it says changed, and never under a finger
  // (uiWhenStill): the row you're tapping stays the row you tap.
  const sig = (all) => JSON.stringify(all.map((it) => [it.label, it.detail, it.icon, !!it.lead, it.bad, it.tone, it.disabled, !!it.on]));
  const draw = (all = list()) => {
    dd.sig = sig(all);
    const had = rows().indexOf(document.activeElement);
    const picks = all.some((it) => "on" in it);
    menu.replaceChildren(...all.map((it) => h("button", {
      class: `ui-drop-row${it.bad ? " bad" : ""}${it.tone ? ` t-${it.tone}` : ""}${it.on ? " on" : ""}`, type: "button",
      role: picks ? "menuitemradio" : "menuitem", "aria-checked": picks ? String(!!it.on) : null, disabled: it.disabled || null,
      onclick: (e) => { e.stopPropagation(); close(); if (it.act) it.act(); } },
    it.lead || (it.icon ? glyph(it.icon, "ui-drop-icon") : h("span", { class: "ui-drop-icon" })),
    h("span", { class: "ui-drop-text" }, h("b", {}, it.label), it.detail ? h("small", {}, it.detail) : null),
    it.on ? glyph("check", "ui-drop-on") : null)));
    if (had >= 0 && rows()[had]) rows()[had].focus({ preventScroll: true });
  };
  // Under its button, its right edge on the button's when that's on the
  // right half of the screen (the head's), else its left; over it when
  // there's no room under; never off the screen.
  const place = () => {
    if (!dd.anchor.isConnected) {
      const again = key && [...document.querySelectorAll(`[data-dropdown="${CSS.escape(key)}"]`)].find((b) => b.offsetParent);
      if (!again) return close();
      dd.anchor = again;
      again.setAttribute("aria-expanded", "true");
    }
    const r = dd.anchor.getBoundingClientRect(), pad = 8, gap = 6;
    menu.style.minWidth = `${Math.round(Math.max(r.width, 220))}px`;
    const w = menu.offsetWidth, ht = menu.offsetHeight;
    let left = r.left + r.width / 2 > innerWidth / 2 ? r.right - w : r.left;
    left = Math.max(pad, Math.min(left, innerWidth - w - pad));
    let top = r.bottom + gap;
    if (top + ht > innerHeight - pad && r.top - gap - ht >= pad) top = r.top - gap - ht;
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(Math.max(pad, top))}px`;
  };
  // A tap outside closes it, and only that: what's under it isn't pressed too
  // (a card would open), as a menu of the system's.
  const outside = (e) => {
    if (menu.contains(e.target) || dd.anchor.contains(e.target)) return;
    close();
    const swallow = (c) => { c.preventDefault(); c.stopPropagation(); };
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", swallow, true), 600);
  };
  const keys = (e) => {
    if (e.ctrlKey && e.altKey) return close();      // amarchy's keys: it closes, they go on
    const all = rows(), at = all.indexOf(document.activeElement);
    const to = (i) => { if (all.length) all[(i + all.length) % all.length].focus({ preventScroll: true }); };
    const k = e.key;
    // Writing in a box (the chat's, still focused): the keys are its own, but Esc closes it.
    const box = document.activeElement && !menu.contains(document.activeElement) && document.activeElement.closest("textarea, input, select, [contenteditable]");
    if (box && k !== "Escape") return;
    if (k === "Escape" || k === "Tab") {
      if (k === "Escape") e.preventDefault();
      e.stopPropagation();
      const back = dd.anchor;
      close();
      if (k === "Escape" && back.isConnected) back.focus({ preventScroll: true });
    } else if (k === "ArrowDown" || k === "j") { e.preventDefault(); e.stopPropagation(); to(at + 1); }
    else if (k === "ArrowUp" || k === "k") { e.preventDefault(); e.stopPropagation(); to(at < 0 ? -1 : at - 1); }
    else if (k === "Home") { e.preventDefault(); e.stopPropagation(); to(0); }
    else if (k === "End") { e.preventDefault(); e.stopPropagation(); to(-1); }
    else if ((k === "Enter" || k === " ") && at >= 0) { e.preventDefault(); e.stopPropagation(); all[at].click(); }
  };
  const moved = (e) => { if (!menu.contains(e.target)) place(); };
  const close = () => {
    if (!menu.isConnected) return;
    menu.remove();
    if (uiState.dropdown === dd) uiState.dropdown = null;
    document.removeEventListener("pointerdown", outside, true);
    window.removeEventListener("keydown", keys, true);
    window.removeEventListener("resize", place);
    document.removeEventListener("scroll", moved, true);
    for (const b of document.querySelectorAll(`[aria-expanded="true"][data-dropdown]`)) b.setAttribute("aria-expanded", "false");
  };
  dd.redraw = () => {
    if (!menu.isConnected) return;
    const all = list();
    if (sig(all) === dd.sig) return place();
    uiWhenStill("dropdown", () => { if (menu.isConnected) { draw(); place(); } });
  };
  dd.close = close;
  draw();
  document.body.append(menu);
  anchor.setAttribute("aria-expanded", "true");
  place();
  uiState.dropdown = dd;
  document.addEventListener("pointerdown", outside, true);
  window.addEventListener("keydown", keys, true);
  window.addEventListener("resize", place);
  document.addEventListener("scroll", moved, true);
  // Opened from the keys: they're on the one picked, else its first.
  if (dd.keyed) { const first = menu.querySelector(".ui-drop-row.on:not(:disabled)") || rows()[0]; if (first) first.focus({ preventScroll: true }); }
  return menu;
}

// The dropdown open now, drawn again (what its items say changed); closed.
function uiDropdownRedraw() { if (uiState.dropdown) uiState.dropdown.redraw(); }
function uiDropdownClose() { if (uiState.dropdown) uiState.dropdown.close(); }
// Whether that one is open (its button tapped again: it closes).
function uiDropdownOpen(key) { return !!(uiState.dropdown && uiState.dropdown.key === key && uiState.dropdown.el.isConnected); }

// ---- a page in the board's place, a board's columns, a thread

// A page's head, under the bar (an agent's board, open): Back, its picture
// (lead), what it is (title), a line under it (sub), its actions (extra).
function uiPageHead({ back, backLabel = "Back", lead = null, title, sub = "", extra = [] }) {
  return h("div", { class: "ui-page-head" },
    uiTool("back", backLabel, back, { cls: "ui-page-back", title: `${backLabel} (Ctrl+Alt+←)` }),
    lead, h("div", { class: "ui-page-name" }, h("h2", { class: "ui-page-title" }, title), sub ? h("div", { class: "ui-page-sub" }, sub) : null),
    ...[extra].flat().filter(Boolean));
}

// A board's columns: [{key, label, count, yours, kids}]. Wide, side by side
// (each scrolls with the page); narrow, the one that's on (on), under the
// columns' tabs, each with its count (a column of yours: its count in the
// badge, your move), and a swipe sideways goes to the next or the one before:
// pick(key). id: what it shows (a different board is drawn anew).
function uiKanban(columns, on, pick, { id = "", label = "Columns" } = {}) {
  const tabs = uiTabs(columns.map((c) => ({ key: c.key, label: c.label, count: c.yours ? c.count : 0,
                                            title: `${c.label}: ${c.count}` })), on, pick, null, label, { scroll: true });
  tabs.classList.add("ui-kanban-tabs");
  const cols = h("div", { class: "ui-kanban-cols" }, ...columns.map((c) =>
    h("section", { class: `ui-kanban-col${c.key === on ? " on" : ""}${c.yours ? " yours" : ""}`, "data-col": c.key, "aria-label": c.label },
      h("h3", { class: "ui-kanban-head" }, h("span", { class: "ui-kanban-name" }, c.label), h("span", { class: "tsec-count" }, String(c.count))),
      h("div", { class: "ui-kanban-cards" }, ...[c.kids].flat().filter(Boolean)))));
  const box = h("div", { class: "ui-kanban", "data-kanban": id }, tabs, cols);
  // The swipe reads where it is from the page (drawn again, what's kept of
  // it is still this board's).
  let from = null;
  cols.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    from = e.touches.length === 1 && !e.target.closest("textarea, input, .ui-scroll-row, .xpost-media, .ui-kanban-tabs")
      ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  cols.addEventListener("touchend", (e) => {
    if (!from || getComputedStyle(tabs).display === "none") return;
    const t = e.changedTouches[0], dx = t.clientX - from.x, dy = t.clientY - from.y;
    from = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
    const all = [...cols.children], at = all.findIndex((c) => c.classList.contains("on"));
    const next = all[at + (dx < 0 ? 1 : -1)];
    if (next) pick(next.dataset.col);
  }, { passive: true });
  return box;
}

// What was said and done on something: items [{who: "you" | another, name,
// at, text (what was said: words or a node), event (what was done, a line),
// more (a node: what was there before, folded)}], the oldest first. earlier:
// how many came before them, and what shows them (a node).
function uiThread(items, { earlier = null } = {}) {
  if (!items.length && !earlier) return null;
  return h("ol", { class: "ui-thread" }, earlier ? h("li", { class: "ui-thread-earlier" }, earlier) : null,
    ...items.map((x) => h("li", { class: `ui-thread-item${x.who === "you" ? " you" : ""}${x.event ? " event" : ""}` },
      h("div", { class: "ui-thread-meta" }, h("b", {}, x.name), x.at ? h("span", {}, ` · ${uiThreadWhen(x.at)}`) : null),
      x.event ? h("div", { class: "ui-thread-event" }, x.event) : null,
      x.text ? (typeof x.text === "string" ? h("div", { class: "ui-thread-text", html: inline(x.text) }) : x.text) : null,
      x.more || null)));
}

// When something on a thread was, short: now, 5m, 3h, Tue, 12 Nov.
function uiThreadWhen(sec) {
  const s = Date.now() / 1000 - sec;
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  const d = new Date(sec * 1000);
  if (s < 6 * 86400) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

// ---- pictures: a thumbnail (uiShot) and full screen (uiPhoto)
//
// A thumbnail of a picture, its label on it ("Image 1": what the words call
// it, [Image #1]), and a tap opens it full screen with the others of its
// group (shots(): [{src, label}], as they are then, and which one this is).
function uiShot({ src, label = "", alt = "", cls = "", shots = null, lazy = false }) {
  const b = h("button", { class: `ui-shot${cls ? ` ${cls}` : ""}`, type: "button", "data-src": src, onclick: (e) => {
    e.stopPropagation();
    const all = shots ? shots() : [{ src, label: b.dataset.label }];
    uiPhoto(all, Math.max(0, all.findIndex((x) => x.src === src)));
  } }, h("img", { src, alt: alt || label || "A picture", ...(lazy ? { loading: "lazy" } : {}), draggable: "false" }));
  uiShotLabel(b, label);
  return b;
}

// A thumbnail's label, now (Image 2, once the words say so).
function uiShotLabel(b, label) {
  b.dataset.label = label || "";
  b.title = label ? `${label}: show it` : "Show the picture";
  b.setAttribute("aria-label", label ? `Show ${label}` : "Show the picture");
  let tag = b.querySelector(".ui-shot-label");
  if (!label) { if (tag) tag.remove(); return; }
  if (!tag) b.append(tag = h("span", { class: "ui-shot-label", "aria-hidden": "true" }));
  tag.textContent = label;
}

// Pictures full screen ([{src, label}], from the one at at): fit to the
// screen on black, its label at the top, the ✕ at the top right. It goes as
// a sheet does (✕, Esc, a tap around the picture, a swipe down on the
// phone); several: ‹ ›, the arrow keys, or a swipe sideways between them.
function uiPhoto(shots, at = 0) {
  shots = (shots || []).filter((x) => x && x.src);
  if (!shots.length) return null;
  let i = Math.min(Math.max(0, at), shots.length - 1);
  const img = h("img", { class: "ui-photo-img", alt: "", draggable: "false" });
  const label = h("div", { class: "ui-photo-label" });
  const many = shots.length > 1;
  const show = (to) => {
    i = (to + shots.length) % shots.length;
    img.src = shots[i].src;
    img.alt = shots[i].label || "A picture";
    label.textContent = [shots[i].label, many ? `${i + 1} of ${shots.length}` : ""].filter(Boolean).join(" · ");
    label.hidden = !label.textContent;
  };
  const step = (by) => (e) => { if (e) e.stopPropagation(); show(i + by); };
  const prev = many ? h("button", { class: "ui-photo-go prev", type: "button", "aria-label": "The picture before", title: "Before (←)", onclick: step(-1) }, "‹") : null;
  const next = many ? h("button", { class: "ui-photo-go next", type: "button", "aria-label": "The next picture", title: "Next (→)", onclick: step(1) }, "›") : null;
  const stage = h("div", { class: "ui-photo-stage" }, img);
  const back = sheet({ key: "photo", cls: "photo" }, h("div", { class: "head" }, label), stage, prev, next);
  const card = back.querySelector(".sheet");
  card.setAttribute("aria-label", "Picture");
  // Around the picture is the shade: a tap there closes it (the picture
  // fills the screen as it fits: beside it is still around it).
  const onPicture = (e) => {
    const r = img.getBoundingClientRect();
    const k = Math.min(r.width / (img.naturalWidth || r.width), r.height / (img.naturalHeight || r.height));
    const w = (img.naturalWidth || r.width) * k, ht = (img.naturalHeight || r.height) * k;
    const x = e.clientX - r.left - (r.width - w) / 2, y = e.clientY - r.top - (r.height - ht) / 2;
    return x >= 0 && y >= 0 && x <= w && y <= ht;
  };
  card.addEventListener("click", (e) => {
    if (e.target === card || e.target === stage || (e.target === img && !onPicture(e))) closeSheet();
  });
  // ← →: the one before, the next (before the sheet's keys move between its buttons).
  back.addEventListener("keydown", (e) => {
    if (!many || e.altKey || e.ctrlKey || e.metaKey || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    show(i + (e.key === "ArrowRight" ? 1 : -1));
  }, true);
  // A swipe sideways: the next or the one before (down closes it: the sheet's).
  let from = null;
  stage.addEventListener("touchstart", (e) => { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    if (!from || !many) return;
    const t = e.changedTouches[0], dx = t.clientX - from.x, dy = t.clientY - from.y;
    from = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) show(i + (dx < 0 ? 1 : -1));
  }, { passive: true });
  show(i);
  return back;
}

// ---- a row that scrolls sideways (uiScrollRow)
//
// A row wider than its room (a slide's themes), with ‹ › beside it (square,
// outside the row): each a page of it along, shown only while there's more
// that way. A mouse's
// wheel scrolls it sideways too (a trackpad's sideways swipe already does;
// at its end, the wheel scrolls the page again), and the keys move along it
// as in any row of buttons. row: the row itself (it scrolls); its box, with
// the arrows either side, is what's returned (box.update(): the arrows
// again, after its contents changed by other means than a redraw).
function uiScrollRow(row, { label = "" } = {}) {
  row.classList.add("ui-scroll-row");
  const page = (dir) => () => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollBy({ left: dir * Math.max(120, row.clientWidth * 0.8), behavior: calm ? "auto" : "smooth" });
  };
  const arrow = (dir) => h("button", { class: `ui-scroll-go ${dir < 0 ? "prev" : "next"}`, type: "button", tabindex: "-1",
                                      "aria-label": `${dir < 0 ? "Back" : "More"}${label ? `: ${label}` : ""}`, title: dir < 0 ? "Back" : "More",
                                      onclick: page(dir) }, glyph(dir < 0 ? "back" : "next"));
  const prev = arrow(-1), next = arrow(1);
  const box = h("div", { class: "ui-scroll" }, prev, row, next);
  const update = () => {
    const max = row.scrollWidth - row.clientWidth;
    // (A few pixels from an end is at it: a card snapped to the row's padding.)
    // Gone, its place kept: the row never moves.
    for (const [b, off] of [[prev, row.scrollLeft <= 4], [next, row.scrollLeft >= max - 4]]) {
      b.classList.toggle("off", off);
      b.setAttribute("aria-hidden", String(off));
    }
  };
  row.addEventListener("scroll", update, { passive: true });
  row.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;      // sideways already: the row's own
    const max = row.scrollWidth - row.clientWidth;
    const by = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? row.clientWidth : 1);
    const to = Math.max(0, Math.min(max, row.scrollLeft + by));
    if (max <= 0 || Math.abs(to - row.scrollLeft) < 1) return;      // nothing that way: the page scrolls
    e.preventDefault();
    row.scrollLeft = to;
  }, { passive: false });
  new ResizeObserver(update).observe(row);
  new MutationObserver(() => requestAnimationFrame(update)).observe(row, { childList: true });
  box.update = update;
  requestAnimationFrame(update);
  return box;
}

// ---- pixel art (uiPixels), confetti (uiBurst) and slides (uiSlides)
//
// Pixel art in the theme's own colors: a picture is rows of letters, one a
// pixel ("." none; a accent, t text, m muted, k the sunken surface, s the
// raised one, x a rule, r o y g c b p the theme's hues). A capital letter
// is the same color, blinking (each letter at its own beat). Drawn as an
// SVG of crisp squares, so a theme changes every picture with the rest.
// rows: [strings], or a picture made with uiPixmap. scale: a pixel's size
// in CSS pixels. cls: its own classes (bob: it bobs; d1-d3: a beat later).
const UI_PX = "atmksxroygcbp";
function uiPixels(rows, { scale = 6, cls = "", label = "" } = {}) {
  if (rows && rows.rows) rows = rows.rows();
  const w = Math.max(...rows.map((r) => r.length)), ht = rows.length;
  let rects = "";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const c = row[x];
      let run = 1;
      while (row[x + run] === c) run++;
      if (UI_PX.includes(c.toLowerCase())) rects += `<rect x="${x}" y="${y}" width="${run}" height="1" class="px-${c.toLowerCase()}${c === c.toUpperCase() ? ` px-blink px-${c}` : ""}"/>`;
      x += run;
    }
  });
  const el = h("span", { class: `ui-px${cls ? ` ${cls}` : ""}`, ...(label ? { role: "img", "aria-label": label } : { "aria-hidden": "true" }) });
  el.innerHTML = `<svg viewBox="0 0 ${w} ${ht}" width="${w * scale}" height="${ht * scale}" shape-rendering="crispEdges">${rects}</svg>`;
  return el;
}

// A picture drawn with lines and boxes rather than typed (uiPixels takes
// it): set(x, y, c), line(x0, y0, x1, y1, c) (straight or at 45°),
// box(x, y, w, h, c), frame(x, y, w, h, c), put(x, y, rows) (a small
// picture over it, its dots see-through), rows().
function uiPixmap(w, ht) {
  const grid = Array.from({ length: ht }, () => Array(w).fill("."));
  const m = {
    set(x, y, c) { if (x >= 0 && y >= 0 && x < w && y < ht) grid[y][x] = c; return m; },
    line(x0, y0, x1, y1, c) {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= n; i++) m.set(x0 + Math.sign(x1 - x0) * i, y0 + Math.sign(y1 - y0) * i, c);
      return m;
    },
    box(x, y, bw, bh, c) { for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) m.set(x + i, y + j, c); return m; },
    frame(x, y, bw, bh, c) { m.line(x, y, x + bw - 1, y, c).line(x, y + bh - 1, x + bw - 1, y + bh - 1, c); return m.line(x, y, x, y + bh - 1, c).line(x + bw - 1, y, x + bw - 1, y + bh - 1, c); },
    put(x, y, rows) { rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== ".") m.set(x + i, y + j, c); })); return m; },
    rows: () => grid.map((r) => r.join("")),
  };
  return m;
}

// Confetti in the theme's own hues, flying out from the middle of what it's
// put in (it fills it, and lets every click through). bits: how many; far:
// how far they fly (in the screen's widths, %). None when the system asks
// for less motion.
const UI_HUES = ["--red", "--yellow", "--green", "--blue", "--magenta", "--cyan", "--orange", "--accent"];
function uiBurst({ bits = 90, far = 42 } = {}) {
  const burst = h("div", { class: "ui-burst", "aria-hidden": "true" });
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return burst;
  for (let i = 0; i < bits; i++) {
    const bit = h("i");
    const angle = Math.random() * Math.PI * 2, d = 18 + Math.random() * far;
    bit.style.setProperty("--dx", `${Math.cos(angle) * d}vw`);
    bit.style.setProperty("--dy", `${Math.sin(angle) * d * 0.8 + 12 + Math.random() * 20}vh`);
    bit.style.setProperty("--rot", `${Math.round(Math.random() * 1080 - 540)}deg`);
    bit.style.setProperty("--d", `${1.1 + Math.random() * (far > 42 ? 1.4 : 0.9)}s`);
    bit.style.setProperty("--c", `var(${UI_HUES[i % UI_HUES.length]})`);
    if (i % 3 === 0) bit.classList.add("round");
    burst.append(bit);
  }
  return burst;
}

// Slides, one at a time, over everything (a tour). slides: [{kicker, title,
// art, body: [lines: words, or nodes], features, extra, actions, burst}],
// each drawn when it comes (art, body, features, extra and actions may be
// functions that make them then). A line's words take **bold** and `code`.
// features: [{art, title, text}], a few to a slide, a row each: its small
// picture, then what it is in a line (the joke) and what it does under it.
// At the top, a bar of segments: where you are (a tap goes to that one) and
// the ✕; at the bottom Back, n of all, and Next (the last one's: done, which
// closes it). → / ← (Space, Shift+Space; PageDown, PageUp), a swipe
// sideways, or the buttons go along (not in a row that scrolls sideways:
// uiScrollRow, or a part marked .ui-slides-own-keys; those take their own);
// Esc, the ✕, the shade or a swipe down close it, as any sheet. burst: confetti as that one comes.
// opts: key (the sheet's), label, start (the first one shown), done (the
// last one's button), shown(i) (told as each comes), closed(i, finished).
function uiSlides(slides, { key = "slides", label = "Slides", start = 0, done = "Done", shown = null, closed = null } = {}) {
  let at = -1, finished = false;
  const made = (x) => (typeof x === "function" ? x() : x);
  const words = (text) => {
    const out = h("span", {});
    for (const part of String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/)) {
      if (!part) continue;
      if (part.startsWith("**")) out.append(h("b", {}, part.slice(2, -2)));
      else if (part.startsWith("`")) out.append(h("code", {}, part.slice(1, -1)));
      else out.append(part);
    }
    return out;
  };
  const segs = slides.map((s, n) => h("button", { class: "ui-slides-seg", type: "button", "aria-label": `${n + 1} of ${slides.length}: ${s.kicker || s.title}`,
                                                  onclick: () => go(n) }, h("i")));
  const bar = h("div", { class: "ui-slides-bar" }, ...segs);
  const stage = h("div", { class: "ui-slides-stage", "aria-live": "polite" });
  const count = h("span", { class: "ui-slides-count" });
  const back = uiButton("Back", () => go(at - 1), false, "quiet ui-slides-back");
  const next = uiButton("Next", () => (at < slides.length - 1 ? go(at + 1) : finish()), true, "ui-slides-next");
  const foot = h("div", { class: "ui-slides-foot" }, back, count, next);
  const el = sheet({ key, cls: "slides" }, h("div", { class: "head" }, h("h2", { class: "ui-slides-label" }, label), bar), stage, foot);
  const card = el.querySelector(".sheet");
  const finish = () => { finished = true; closeSheet(); };
  const go = (n) => {
    n = Math.max(0, Math.min(slides.length - 1, n));
    if (n === at) return;
    const forward = n > at;
    at = n;
    const s = slides[n];
    const body = (made(s.body) || []).filter(Boolean).map((line) => (line instanceof Node ? line : h("p", { class: "ui-slide-line" }, words(line))));
    const slide = h("article", { class: `ui-slide${s.cls ? ` ${s.cls}` : ""} ${forward ? "fwd" : "bwd"}` },
      s.art ? h("div", { class: "ui-slide-art" }, made(s.art)) : null,
      s.kicker ? h("div", { class: "ui-slide-kicker" }, s.kicker) : null,
      h("h3", { class: "ui-slide-title" }, s.title),
      ...body,
      s.features ? h("div", { class: "ui-slide-feats" }, ...(made(s.features) || []).filter(Boolean).map((f) => h("div", { class: "ui-slide-feat" },
        h("div", { class: "ui-slide-feat-art" }, made(f.art) || null),
        h("div", { class: "ui-slide-feat-words" },
          h("h4", { class: "ui-slide-feat-title" }, words(f.title)),
          f.text ? h("p", { class: "ui-slide-feat-text" }, words(f.text)) : null)))) : null,
      made(s.extra) || null,
      s.actions ? h("div", { class: "ui-slide-actions" }, ...(made(s.actions) || []).filter(Boolean)) : null);
    stage.replaceChildren(slide);
    if (s.burst) stage.append(uiBurst({ bits: 120, far: 50 }));
    stage.scrollTop = 0;
    segs.forEach((b, i) => {
      b.classList.toggle("on", i === n);
      b.classList.toggle("past", i < n);
      if (i === n) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
    });
    count.textContent = `${n + 1} / ${slides.length}`;
    back.disabled = n === 0;
    next.textContent = n === slides.length - 1 ? done : "Next";
    next.classList.toggle("primary", !(n === slides.length - 1 && s.actions));      // the last one's own action is the one thing to do
    if (shown) shown(n);
  };
  // The keys: along the slides (not in a box you type in, nor a row that
  // takes its own arrows: a slide's themes). Wherever the keys are while
  // it's the one on top (the page under it, after a click that left them
  // there): Esc closes it there too, as its own keys would.
  const keys = (e) => {
    if (!el.isConnected) return window.removeEventListener("keydown", keys, true);
    if (el.hidden || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.target.matches("input, textarea")) return;
    const inside = el.contains(e.target);
    if (!inside && [...document.querySelectorAll(".sheet-back:not([hidden]), .picker-back")].pop() !== el) return;      // another over it has them
    if (!inside && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return closeSheet(); }
    const by = { ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1 }[e.key]
      ?? (e.key === " " && !e.target.matches("button") ? (e.shiftKey ? -1 : 1) : 0);
    if (!by || (e.key.startsWith("Arrow") && e.target.closest(".ui-slides-own-keys, .ui-scroll"))) return;
    e.preventDefault();
    e.stopPropagation();
    if (by > 0 && at === slides.length - 1) return finish();
    go(at + by);
  };
  window.addEventListener("keydown", keys, true);
  // A swipe sideways: the next one, or the one before (down: the sheet's, it closes).
  let from = null;
  stage.addEventListener("touchstart", (e) => {
    from = e.touches.length === 1 && !e.target.closest(".ui-slides-own-keys, .ui-scroll") ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    if (!from) return;
    const t = e.changedTouches[0], dx = t.clientX - from.x, dy = t.clientY - from.y;
    from = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(at + (dx < 0 ? 1 : -1));
  }, { passive: true });
  // Gone (however it went): said, with where it was and whether it got to its end.
  new MutationObserver((_, obs) => {
    if (el.isConnected) return;
    obs.disconnect();
    if (closed) closed(at, finished);
  }).observe(document.body, { childList: true });
  go(start);
  if (app.desk || lastInput.keys) next.focus({ preventScroll: true });
  card.setAttribute("aria-label", label);
  el.go = go;
  el.at = () => at;
  return el;
}


// ---- the desktop app's see-through window, drawn whole after a big change
//
// WebKit draws a frame's changes only (its "damage") into buffers it takes
// turns with, and tells the window under it only that part changed; so do
// the window and the desktop. In the desktop app's see-through window on
// Omarchy, with no GPU (Julian's M5, 2026-11-23), a screen that changed all
// over left one of those buffers behind: back from a chat, the board's bar
// and the chat's head took turns on screen, many times a second. Drawing
// every frame whole costs a computer with no GPU three or four times the
// CPU (desktop/src/platform.rs whole_frames, AMARCHY_DESKTOP_WHOLE_FRAMES).
// So after a big change (a chat opened or closed, a view put in another's
// place, the other tab, a sheet, a menu or a toast come or gone), its whole
// window changes for a few frames, too little to see (a veil over all of
// it, black at 1 or 2 of 255): each frame is drawn whole, through
// every buffer there is, then only what changes again. Its color changes,
// not its opacity: WebKit counts an opacity that changed as nothing drawn,
// and draws the rest as it was. Anywhere else (a browser, the phones, a
// window with a background of its own): nothing.
const UI_WHOLE_FRAMES = 8;          // frames drawn whole: WebKit's buffers (up to 4) and the desktop's, twice
const UI_WHOLE_VEILS = ["rgba(0, 0, 0, 0.004)", "rgba(0, 0, 0, 0.008)"];      // black at 1 and 2 of 255: there to WebKit, not to you
const uiWholeState = { el: null, left: 0 };

function uiWholeHere() {
  const d = window.amarchyDesktop;
  return !!(d && d.omarchy);
}

function uiWhole() {
  if (!uiWholeHere()) return;
  const was = uiWholeState.left;
  uiWholeState.left = UI_WHOLE_FRAMES;
  if (was) return;      // (at it already: from the start again)
  const el = uiWholeState.el || (uiWholeState.el = h("div", { class: "ui-whole", "aria-hidden": "true" }));
  document.documentElement.append(el);      // (outside the body: what watches the body's own isn't told)
  const step = () => {
    if (uiWholeState.left <= 0) { el.remove(); return; }
    el.style.backgroundColor = UI_WHOLE_VEILS[uiWholeState.left-- % 2];
    requestAnimationFrame(step);
  };
  step();
}

// ---- uiFrost: what the desktop blurs behind the desktop app's window
//
// On an Omarchy desktop the window tells Hyprland what to blur behind it
// (desktop/src/frost.rs: Wayland's ext-background-effect-v1): in Glassy all
// of it, as Glassy's terminals are; else nothing, the wallpaper sharp behind
// the whole window, as behind a terminal there (left to itself Hyprland
// blurs a see-through window whole). What floats on it reads on its dark
// ground (app.css). Said again when Omarchy's mode changes (glass.rs). The
// window says first whether the desktop can (amarchyDesktopGlass.frost);
// anywhere else this does nothing.
const uiFrostState = { sent: "" };

function uiFrostHere() {
  const d = window.amarchyDesktop, g = window.amarchyDesktopGlass;
  return !!(d && d.omarchy && g && g.frost && window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.amarchyFrost);
}

function uiFrostSoon() {
  uiBackdropSoon(true);      // (the page's own frost follows the mode too)
  if (!uiFrostHere()) return;
  const s = JSON.stringify(window.amarchyDesktopGlass.mode === "glassy" ? { whole: true } : { boxes: [] });
  if (s === uiFrostState.sent) return;
  uiFrostState.sent = s;
  try { window.webkit.messageHandlers.amarchyFrost.postMessage(s); } catch (e) { /* the window's gone */ }
}


// ---- uiBackdrop: the frost behind what floats on the desktop app's window
//
// On an Omarchy desktop the window can be see-through, and a busy wallpaper
// behind it makes the boxes on it (bubbles, the box you write in, buttons,
// cards) hard to read. Omarchy's Hyprland blurs nothing (its blur is off but
// in Glassy) and amarchy changes none of its settings, so the page frosts
// them itself: the window gives it the wallpaper, blurred, and where the
// window is on the screen (desktop/src/backdrop.rs: amarchyDeskWall,
// amarchyDeskAt), and a layer under everything shows that copy where the
// wallpaper is, half veiled in the window's own ground, only inside the
// boxes (its clip: their rectangles, round corners and all, in sight,
// clipped by what scrolls them, under nothing that covers them). The boxes
// keep their own colors, a little see-through there (app.css,
// html.frost-backdrop). Hyprland's fade lets some of the sharp wallpaper
// through over it: about half a blur. Measured again on the frame after
// anything moves, only what's in sight. In Transparent only: Glassy is
// frosted by Hyprland (uiFrost), Opaque shows nothing behind.
const UI_BACKDROP = [
  // What's said: bubbles (yours; an agent's), the day between them, quiet lines.
  ".chat .msg.user .bubble", ".queued",
  ".chat.bubbles :is(.chat-conv, .chat-tail, .stream-msgs) > .msg.claude", ".chat.bubbles .msg.day span",
  ".chat.bubbles .msg.note.auto summary", ".chat.bubbles .msg.note.auto .auto-body",
  ".chat.bubbles .work > .work-head", ".chat.bubbles .work.open > .work-body",
  // A reply's boxes: its briefing, its sections, its blocks, code, tables, steps, the checklist, a card asking.
  ".brief", ".ufolds", ".artifacts", ".choices .bq-opt", ".code", ".rtable", ".todo", ".bg-strip",
  ".fold-head", ".step-head", ".review-row", ".card", ".done-strip", ".chat .earlier",
  // Cards, the box you write in, the search box, and every button with a box.
  ".tcard", ".composer", ".searchbox", ".pill", ".control", ".cta", ".opt", ".tbtn", ".text-btn", ".art-btn",
  ".head-btn", ".side-tab", ".ui-score", ".tile", ".ui-pick > *",
].join(", ");
const uiBackdropState = { on: false, raf: 0, dirty: true, els: [], clips: new WeakMap(), round: new WeakMap(), boxed: new WeakMap(),
                          tick: 0, io: null, watched: new Set(), near: new Set(), fresh: new Set(), layer: null, clip: "", place: "" };

// Whether it's on: the desktop app on Omarchy, its window Transparent, the wallpaper and where it is told.
function uiBackdropHere() {
  const d = window.amarchyDesktop, g = window.amarchyDesktopGlass;
  return !!(d && d.omarchy && g && g.mode === "transparent" && window.amarchyDeskWall && window.amarchyDeskAt);
}

// Drawn again on the next frame (all: what floats looked for again, not just measured).
function uiBackdropSoon(all = false) {
  const st = uiBackdropState;
  if (!uiBackdropHere()) {
    if (st.layer) { st.layer.remove(); st.layer = null; st.clip = st.place = ""; document.documentElement.classList.remove("frost-backdrop"); }
    return;
  }
  uiBackdropStart();
  if (all) st.dirty = true;
  if (!st.raf) st.raf = requestAnimationFrame(uiBackdropNow);
}

function uiBackdropNow() {
  const st = uiBackdropState;
  st.raf = 0;
  if (!uiBackdropHere()) return uiBackdropSoon();
  // The layer: the wallpaper's copy where the wallpaper is behind the window, half veiled.
  if (!st.layer) {
    st.layer = h("div", { class: "ui-backdrop", "aria-hidden": "true" });
    document.body.append(st.layer);
    document.documentElement.classList.add("frost-backdrop");
    st.clip = st.place = "";
  }
  const wall = window.amarchyDeskWall, at = window.amarchyDeskAt;
  const place = `${wall.src.length}:${at.x},${at.y},${at.w},${at.h}`;
  if (place !== st.place) {
    st.place = place;
    st.layer.style.backgroundImage = `linear-gradient(var(--backdrop-veil), var(--backdrop-veil)), url("${wall.src}")`;
    st.layer.style.backgroundSize = `auto, ${at.w}px ${at.h}px`;
    st.layer.style.backgroundPosition = `0 0, ${-at.x}px ${-at.y}px`;
  }
  if (st.dirty) {
    st.dirty = false;
    // Each box once: one inside another is the outer one's. (In the page's
    // order, a box's own come right after it: one pass, the outer ones kept.)
    const els = [], outer = [];
    for (const el of document.querySelectorAll(UI_BACKDROP)) {
      while (outer.length && !outer[outer.length - 1].contains(el)) outer.pop();
      if (!outer.length) els.push(el);
      outer.push(el);
    }
    st.els = els;
    st.boxed = new WeakMap();
    uiBackdropWatch(els);
  }
  // Only what's in sight is measured (a long chat has hundreds of boxes).
  const boxes = uiBackdropBoxes(st.io ? new Set([...st.near, ...st.fresh]) : st.els);
  const clip = boxes.length ? `path("${boxes.map(uiBackdropPath).join(" ")}")` : "polygon(0 0, 0 0, 0 0)";
  if (clip !== st.clip) { st.clip = clip; st.layer.style.clipPath = clip; }
}

// One box as a path: its rectangle, its corners round as it is.
function uiBackdropPath([x, y, w, h, r]) {
  r = Math.min(r, w / 2, h / 2);
  if (r < 1) return `M${x} ${y}h${w}v${h}h${-w}Z`;
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
}

// Whether it's a box at all where it stands: a ground or a rule of its own
// (a bar's icon is neither till you point at it: no frost behind it).
function uiBackdropBoxed(el) {
  let b = uiBackdropState.boxed.get(el);
  if (b === undefined) {
    const s = getComputedStyle(el);
    const seen = (c) => c && c !== "transparent" && !/,\s*0\)$|\/\s*0\)$/.test(c);
    b = seen(s.backgroundColor) || s.backgroundImage !== "none" || (parseFloat(s.borderTopWidth) > 0 && seen(s.borderTopColor));
    uiBackdropState.boxed.set(el, b);
  }
  return b;
}

// The browser asked to say which boxes come into sight and go (a box
// that comes in is measured from then on; till it has said, it is anyway).
function uiBackdropWatch(els) {
  if (typeof IntersectionObserver !== "function") return;
  const st = uiBackdropState;
  const io = st.io || (st.io = new IntersectionObserver((seen) => {
    for (const e of seen) {
      st.fresh.delete(e.target);
      if (e.isIntersecting) st.near.add(e.target); else st.near.delete(e.target);
    }
    uiBackdropSoon();
  }));
  const now = new Set(els);
  for (const el of st.watched) if (!now.has(el)) { io.unobserve(el); st.near.delete(el); st.fresh.delete(el); }
  for (const el of els) if (!st.watched.has(el)) { io.observe(el); st.fresh.add(el); }
  st.watched = now;
}

// What clips a box: the boxes around it that scroll or hide what's past
// their edges, up to one fixed on the screen (nothing above clips it).
function uiBackdropClips(el) {
  let c = uiBackdropState.clips.get(el);
  if (c) return c;
  c = [];
  if (getComputedStyle(el).position !== "fixed") {
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.overflowX !== "visible" || s.overflowY !== "visible") c.push(a);
      if (s.position === "fixed") break;
    }
  }
  uiBackdropState.clips.set(el, c);
  return c;
}

function uiBackdropRadius(el) {
  let r = uiBackdropState.round.get(el);
  if (r === undefined) {
    const s = getComputedStyle(el);
    r = Math.min(...["borderTopLeftRadius", "borderTopRightRadius", "borderBottomLeftRadius", "borderBottomRightRadius"].map((k) => parseFloat(s[k]) || 0));
    uiBackdropState.round.set(el, r);
  }
  return r;
}

// Whether any of it is in sight: the top of the page there is the box or
// what's in it (not a pane or a sheet's shade over it).
function uiBackdropSeen(el, x0, y0, x1, y1) {
  const m = 3, pts = [[(x0 + x1) / 2, (y0 + y1) / 2], [x0 + m, y0 + m], [x1 - m, y0 + m], [x0 + m, y1 - m], [x1 - m, y1 - m]];
  for (const [x, y] of pts) {
    const hit = document.elementFromPoint(x, y);
    if (hit && (hit === el || el.contains(hit))) return true;
  }
  return false;
}

function uiBackdropBoxes(els) {
  const W = innerWidth, H = innerHeight, out = [];
  const tenth = (v) => Math.round(v * 10) / 10;
  // What clips them, measured once a frame (a long chat's boxes share one).
  const inner = new Map();
  const within = (c) => {
    let q = inner.get(c);
    if (!q) {
      const b = c.getBoundingClientRect();
      q = [b.left + c.clientLeft, b.top + c.clientTop, b.left + c.clientLeft + c.clientWidth, b.top + c.clientTop + c.clientHeight];
      inner.set(c, q);
    }
    return q;
  };
  for (const el of els) {
    if (!el.isConnected) continue;
    const r = el.getBoundingClientRect();
    // (Out of the window: nothing more to ask of it.)
    if (r.width < 1 || r.height < 1 || r.right <= 0 || r.bottom <= 0 || r.left >= W || r.top >= H) continue;
    let x0 = Math.max(r.left, 0), y0 = Math.max(r.top, 0), x1 = Math.min(r.right, W), y1 = Math.min(r.bottom, H);
    for (const c of uiBackdropClips(el)) {
      const q = within(c);
      x0 = Math.max(x0, q[0]); y0 = Math.max(y0, q[1]); x1 = Math.min(x1, q[2]); y1 = Math.min(y1, q[3]);
      if (x1 - x0 < 1 || y1 - y0 < 1) break;
    }
    if (x1 - x0 < 1 || y1 - y0 < 1) continue;
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    if (!uiBackdropBoxed(el)) continue;
    if (!uiBackdropSeen(el, x0, y0, x1, y1)) continue;
    out.push([tenth(x0), tenth(y0), tenth(x1 - x0), tenth(y1 - y0), tenth(uiBackdropRadius(el))]);
  }
  return out;
}

// Watched once there's something to say: what moves, what's drawn, what comes in.
function uiBackdropStart() {
  if (uiBackdropState.on) return;
  uiBackdropState.on = true;
  const soon = () => uiBackdropSoon(), all = () => uiBackdropSoon(true);
  addEventListener("scroll", soon, { capture: true, passive: true });
  addEventListener("resize", soon);
  for (const e of ["animationend", "transitionend", "load", "toggle"]) document.addEventListener(e, soon, true);
  document.addEventListener("visibilitychange", soon);
  if (document.fonts) document.fonts.addEventListener("loadingdone", soon);
  const drawn = new MutationObserver((records) => {
    let some = false, kids = false;
    for (const m of records) {
      if (m.target === uiWholeState.el) continue;      // (the veil drawing the window whole)
      some = true;
      if (m.type === "childList" || m.attributeName === "class" || m.attributeName === "hidden") kids = true;
    }
    if (some) uiBackdropSoon(kids);
  });
  // The look changed (theme.css again): corners and what clips measured afresh.
  const look = new MutationObserver(() => { uiBackdropState.clips = new WeakMap(); uiBackdropState.round = new WeakMap(); uiBackdropState.boxed = new WeakMap(); all(); });
  const watch = () => {
    drawn.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["class", "style", "hidden", "open"] });
    look.observe(document.head, { childList: true, subtree: true, attributes: true });
    all();
  };
  if (document.body) watch(); else addEventListener("DOMContentLoaded", watch, { once: true });
  // What moves without saying (a box that grows in a transition): looked at once a second.
  uiBackdropState.tick = setInterval(() => { if (!document.hidden && uiBackdropState.layer) soon(); }, 1000);
}

uiFrostSoon();      // (the window told, and the page's own frost: uiBackdropSoon)

// What comes and goes over the page (a sheet, a menu, a toast, the keys'
// card) and a view in another's place (the phone layout's chat or board):
// drawn whole again. The rest calls uiWhole itself (desk.js show, tasks.js
// boardPart, boards.js).
if (uiWholeHere()) {
  const big = new MutationObserver(() => uiWhole());
  const watch = () => {
    big.observe(document.body, { childList: true });
    const root = document.getElementById("root");
    if (root) big.observe(root, { childList: true });
  };
  if (document.body) watch(); else addEventListener("DOMContentLoaded", watch, { once: true });
}
