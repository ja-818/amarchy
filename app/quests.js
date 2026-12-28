"use strict";
// Quests: what your agents need from you, as a game beside their chat.
//
// An agent's cards that are yours to deal with (its boards, boards.js), and
// under your assistant the commitments due now, are quests: the agent gives
// them, one is the main quest (a framed card, its buttons, comments and
// edits the board's own), a few more are side quests (a tap makes one the
// main), the rest is on the whole board, never counted here. Clearing one
// (a button or a move that takes it off your side, a commitment's Done)
// earns XP, more the longer it waited (the server's: bin/amarchy
// quests_score); XP makes your level, one across every agent; the day's
// third opens a chest. Nothing is ever lost, timed or late: a day without a
// quest costs nothing.
//
// On a computer they're always there, left of an agent's chat (desk.js);
// on the phone the main one is a strip under the chat's head, and Quests
// opens them all in the chat's place (app.js SessionView).

const QUEST_SIDES = 3;            // the side quests shown, beside the main one
const QUEST_PENDING = 600000;     // one cleared here the server never counted (its press failed quietly): forgotten after this

// main: a chat -> its main quest, the one shown or the one you picked. left:
// a chat -> the main one you just dealt with, the main one again if it comes
// back. gained: the ones cleared here the server hasn't counted yet. flash:
// the XP just earned, as the bar lights it.
const questsUI = { main: new Map(), left: new Map(), gained: [], flash: null };

// ---- its pictures (ui.js uiPixels: the theme's own colors)

const QUEST_ART = {
  bang: ["yyyy", "yyyy", "yyyy", "yyyy", ".yy.", ".yy.", "....", "yyyy", "yyyy"],
  sword: [
    ".........ttt",
    "........ttmt",
    ".......ttmt.",
    "......ttmt..",
    ".....ttmt...",
    "....ttmt....",
    ".o.ttmt.....",
    ".oottt......",
    "..ooo.......",
    ".oyooo......",
    "oyo..o......",
    "oo.........."],
  scroll: [
    ".ooooooooo..",
    "oyoyyyyyyyo.",
    "oooyyyyyyyo.",
    "..oymmmmyyo.",
    "..oyyyyyyyo.",
    "..oymmmyyyo.",
    "..oyyyyyyyo.",
    "..oymmmmyyo.",
    "..oyyyyyyyo.",
    "..ooooooooyo",
    "...oyyyyyyoo",
    "....oooooooo"],
  shield: [
    "..aaaaaaaaaa..",
    ".aakkkkkkkkaa.",
    "aakkkkkkkkkkaa",
    "akkkkkkkkkkkka",
    "akkkkkkkkkkkka",
    "akkkkkkkkkkkka",
    "akkkkkkkkkkkka",
    "akkkkkkkkkkkka",
    "akkkkkkkkkkkka",
    "aakkkkkkkkkkaa",
    ".akkkkkkkkkka.",
    ".aakkkkkkkkaa.",
    "..aakkkkkkaa..",
    "...aaakkaaa...",
    ".....aaaa....."],
  gem: (on, c) => (on
    ? [`..${c}${c}${c}${c}${c}..`, `.${c}tt${c}${c}${c}${c}.`, `${c}tt${c}${c}${c}${c}${c}${c}`, `.${c}${c}${c}${c}${c}${c}${c}.`, `..${c}${c}${c}${c}${c}..`, `...${c}${c}${c}...`, `....${c}....`]
    : ["..xxxxx..", ".x.....x.", "x.......x", ".x.....x.", "..x...x..", "...x.x...", "....x...."]),
  chest: [
    "................",
    "................",
    "...oooooooooo...",
    "..oyoooooooyoo..",
    ".ooyoooooooyooo.",
    ".ooyoooooooyooo.",
    ".yyyyyyttyyyyyy.",
    ".ooyoootyooyooo.",
    ".ooyoooyyooyooo.",
    ".ooyoooooooyooo.",
    ".ooyoooooooyooo.",
    ".oooooooooooooo."],
  chestOpen: [
    "...Y...G....C...",
    "......Y..Y......",
    "..oooooooooooo..",
    ".ooyoooooooyooo.",
    ".oooooooooooooo.",
    ".okYyyYyyYyyYko.",
    ".yyyyyyttyyyyyy.",
    ".ooyoootyooyooo.",
    ".ooyoooyyooyooo.",
    ".ooyoooooooyooo.",
    ".ooyoooooooyooo.",
    ".oooooooooooooo."],
  fire: [
    "......o.....",
    ".....oo.....",
    ".....ooo....",
    "...ooyoo....",
    "...oyyooo...",
    "..ooyyyoo...",
    "..oyytyyoo..",
    "..oyyttyyo..",
    "...oyttyo...",
  ],
  logs: ["mm..mmmm..mm", ".mmmmmmmmmm.", "mm..mmmm..mm"],
};

function questArt(name, scale, cls = "") { return uiPixels(QUEST_ART[name], { scale, cls }); }

function questFire() {
  return h("span", { class: "quest-fire", "aria-hidden": "true" }, questArt("fire", 6, "flicker"), questArt("logs", 6));
}

// What clearing one earns, as its tag: "+15 XP" (none from a server that doesn't say).
function questTag(xp) {
  return xp ? h("span", { class: "quest-tag" }, `+${xp} XP`) : null;
}

// ---- the quests an agent has for you

// A board's cards, as new as the app has them: the whole board's once it's
// been read, unless the list has come since with newer ones (nothing reads
// it again until its quests or itself show: the phone's strip doesn't). Then
// the list's first ones, and the others you have on it as they were.
function questCards(b) {
  const got = boardsUI.got.get(b.key), first = b.cards || [];
  if (!got) return first;
  const cards = got.board.cards || [];
  if (got.rev >= (b.rev || 0) && got.board.at === b.at) return cards;     // (at: the same board, not one made again)
  const had = (c) => cards.find((x) => x.id === c.id && x.updated === c.updated) || c;     // (with its whole thread)
  return [...first.map(had), ...(b.yours > first.length ? cards.filter((c) => !first.some((x) => x.id === c.id)) : [])];
}

// Each: {id, gain: what the server counts it as (a card's, without its
// time), title, xp, until, at, when: its pill's words, b, c or l (the
// commitment)}. The ones with a date first, soonest first, then the oldest.
// Not one you just did, or told your assistant about.
function questsOf(s) {
  const v = app.view, out = [];
  if (!v || !s) return out;
  for (const b of boardsOf(s)) {
    if (b.loops) {
      const sent = (v.today && v.today.sent) || {};
      for (const l of b.columns[0].loops) {
        if (sent[l.key] || todayUI.told.has(l.key)) continue;
        const day = l.kind === "due" ? l.due : l.chase || "";
        out.push({ id: `loop:${l.key}`, gain: `quest:loop:${l.key}`, title: l.what, xp: l.xp || 0, until: day ? Date.parse(`${day}T23:59:59`) / 1000 : 0,
                   at: 0, when: day ? todayWhen(day) : "", b, l });
      }
      continue;
    }
    const whole = boardsWhole(b) || b;
    for (const c of questCards(b)) {
      if (!boardsShown(c) || !b.columns.some((x) => x.yours && x.name === c.column)) continue;
      const w = boardsPillWords(whole, c);
      out.push({ id: `card:${b.key}:${c.id}`, gain: `quest:${b.id}:${c.id}:${c.column}:`, title: c.title || "A quest", xp: c.xp || 0, until: c.until || 0,
                 at: c.moved || c.at || 0, when: w ? w.text : "", b: whole, c });
    }
  }
  return out.sort((x, y) => (x.until || Infinity) - (y.until || Infinity) || x.at - y.at);
}

// The main one: the one you picked while it's still there, else the first.
function questMain(s, quests = questsOf(s)) {
  const id = questsUI.main.get(s.id);
  return quests.find((q) => q.id === id) || quests[0] || null;
}

function questPick(s, q) {
  questsUI.main.set(s.id, q.id);
  questsUI.left.delete(s.id);
  todayRedraw();
  for (const p of questPanes) if (p.id === s.id) p.el.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

// A quest dealt with (its id): the next one takes its place. Returns how to
// put it back as the main one (Undo, or its press failed), unless you've
// picked another since, or cleared the next one too.
function questLeaves(id) {
  const chats = [...questsUI.main].filter(([, main]) => main === id).map(([chat]) => chat);
  for (const chat of chats) questsUI.left.set(chat, id);
  return () => {
    for (const chat of chats) if (questsUI.left.get(chat) === id) { questsUI.main.set(chat, id); questsUI.left.delete(chat); }
  };
}

// ---- your level

// Your quests' score: the server's, and what you cleared here since it said
// so. {xp, n: cleared today, trio, bonus, level, name, into, size: how far
// into the level and how big it is}; null when the server has none.
function questsScore() {
  const q = ((app.view || {}).missions || {}).quests;
  if (!q || !(q.levels || []).length) return null;
  const today = q.today || [];
  const seen = (gain) => today.filter((x) => (gain.endsWith(":") ? x.id.startsWith(gain) : x.id === gain)).length;
  questsUI.gained = questsUI.gained.filter((g) => Date.now() - g.at < QUEST_PENDING && seen(g.gain) <= g.had);
  const n = today.length + questsUI.gained.length;
  let xp = q.xp + questsUI.gained.reduce((sum, g) => sum + g.xp, 0);
  if (today.length < q.trio && n >= q.trio) xp += q.bonus;
  return { xp, n, trio: q.trio, bonus: q.bonus, seen, ...questLevel(xp, q.levels) };
}

function questLevel(xp, levels) {
  let i = 0;
  while (i + 1 < levels.length && xp >= levels[i + 1].at) i++;
  const next = levels[i + 1];
  return { level: i + 1, name: levels[i].name, into: xp - levels[i].at, size: next ? next.at - levels[i].at : 0 };
}

// One cleared, as you press it: your XP at once (the server's own count
// takes its place), "+15 XP" flying off its card, a note higher for each
// today; a new level, or the day's third, has its moment. from: its card on
// screen. Returns how to take it back (Undo, or it failed).
function questGain({ id, gain, title, xp, from = null }) {
  const again = questLeaves(id), was = questsScore();
  if (!was || !xp) return again;
  const g = { gain, xp, at: Date.now(), had: was.seen(gain) };
  questsUI.gained.push(g);
  const now = questsScore();
  questsUI.flash = { from: was.level === now.level ? was.into : 0, until: Date.now() + 1600 };
  setTimeout(() => boardPanesDraw(), 1700);
  questFly(xp, from);
  // Seen first, heard a moment later: starting a machine's audio can hold the
  // page. A timer, not a frame: Safari still counts it as your tap's.
  setTimeout(() => missionSound(2 ** (Math.min(now.n - 1, 6) * 2 / 12)), 40);
  if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) { /* not here */ }
  const chest = was.n < now.trio && now.n >= now.trio;
  let moment = null;
  if (now.level > was.level || chest) {
    const up = now.level > was.level;
    moment = missionMoment({ cls: "quest-moment", mark: h("div", { class: "quest-prize" }, up ? questBadge(now, 6) : questArt("chestOpen", 8)), kicker: up ? "Level up" : "Chest open",
      title: up ? `Level ${now.level} · ${now.name}` : `${now.trio} quests today`,
      earned: [uiPill(`+${xp} XP`, "accent"), chest ? uiPill(`+${now.bonus} XP bonus`, "warn") : null].filter(Boolean),
      extra: up && chest ? questArt("chestOpen", 5) : null,
      stats: chest ? "Done for today. The rest can wait." : title, next: "Keep going →" });
  }
  return () => {
    again();
    questsUI.gained = questsUI.gained.filter((x) => x !== g);
    questsUI.flash = null;
    if (moment) moment.remove();
    todayRedraw();
  };
}

// "+15 XP" off the card, up and away (nothing moves when the system asks for less motion).
function questFly(xp, from) {
  const box = from && from.getBoundingClientRect();
  if (!box || !box.width || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const el = h("div", { class: "quest-fly", "aria-hidden": "true" }, `+${xp} XP`, uiBurst({ bits: 16, far: 1 }));
  el.style.left = `${Math.round(box.left + box.width / 2)}px`;
  el.style.top = `${Math.round(Math.max(60, Math.min(box.top + box.height / 2, window.innerHeight - 80)))}px`;
  document.body.append(el);
  setTimeout(() => el.remove(), 1300);
}

// ---- how it looks

// Your level on a shield.
function questBadge(score, scale = 3) {
  return h("span", { class: "quest-badge", style: `font-size:${scale * 5}px`, "aria-hidden": "true" }, questArt("shield", scale), h("b", {}, String(score.level)));
}

// Your level, its name, and the way to the next as a bar of blocks.
const QUEST_BLOCKS = 12;
function questPlayer(score) {
  const f = score.size ? score.into / score.size : 1;
  const on = Math.max(score.into > 0 ? 1 : 0, Math.floor(f * QUEST_BLOCKS));
  const flash = questsUI.flash && questsUI.flash.until > Date.now() ? questsUI.flash : null;
  const old = flash ? Math.floor((score.size ? flash.from / score.size : 0) * QUEST_BLOCKS) : on;
  const words = score.size ? `${score.into} / ${score.size} XP` : `${score.xp} XP`;
  return h("div", { class: "quest-player", role: "img", "aria-label": `Level ${score.level}, ${score.name}: ${words}` },
    questBadge(score),
    h("div", { class: "quest-level" },
      h("div", { class: "quest-level-head" }, h("b", {}, score.name), h("span", { class: flash ? "flash" : "" }, words)),
      h("div", { class: "quest-bar" }, ...Array.from({ length: QUEST_BLOCKS }, (_, i) => h("i", { class: i < on ? (i >= old ? "on new" : "on") : "" })))));
}

// Today's three: a gem lit for each cleared, and their chest.
function questTrio(score) {
  const full = score.n >= score.trio, left = score.trio - score.n;
  const words = full ? "Done for today. The rest can wait." : score.n ? `${left} more and it opens: +${score.bonus} XP` : `Clear ${score.trio} today: +${score.bonus} XP`;
  return h("div", { class: `quest-trio${full ? " full" : ""}`, role: "img", "aria-label": `Today: ${Math.min(score.n, score.trio)} of ${score.trio}. ${words}` },
    h("span", { class: "quest-gems" }, ...Array.from({ length: score.trio }, (_, i) => uiPixels(QUEST_ART.gem(i < score.n, "cpg"[i % 3]), { scale: 2 }))),
    h("span", { class: "quest-trio-words" }, words),
    questArt(full ? "chestOpen" : "chest", 2));
}

// Who gives them: its face, a ! over it while it has one.
function questGiver(s, any) {
  const name = s.assistant_name || "Your agent";
  return h("div", { class: "quest-giver" },
    h("span", { class: "quest-face" }, avatar(s, "head"), any ? questArt("bang", 2, "bob quest-bang") : null),
    h("h2", {}, any ? `${name} has a quest for you` : `Quests from ${name}`));
}

// The main quest: its card as its board has it (every button, comment and
// edit), in a frame.
function questMainNode(q) {
  const card = q.l ? todayLoop(q.l, app.view) : boardsCard(q.b, q.c);
  if (q.l) card.todayData = JSON.stringify([q.l, (app.view.today.sent || {})[q.l.key] || null, (app.view.today.assistant || {}).name]);
  return h("section", { class: "quest-main", "aria-label": "Main quest" },
    h("div", { class: "quest-frame" }, h("div", { class: "quest-in" },
      h("div", { class: "quest-kicker" }, questArt("sword", 2), h("span", {}, "Main quest"), questTag(q.xp)),
      card)));
}

function questSide(s, q) {
  const node = h("button", { class: "quest-side", type: "button", title: "Make it the main quest", onclick: () => questPick(s, q) },
    questArt("scroll", 2), h("span", { class: "quest-side-title" }, h("span", {}, q.title), q.when ? h("small", {}, q.when) : null), questTag(q.xp));
  node.dataset.quest = q.c ? q.c.id : q.l.key;
  node.todayData = JSON.stringify([q.id, q.title, q.xp, q.when]);
  return node;
}

// What a pane shows of a chat: your level, today's three, who gives them,
// the main quest, a few side quests, and its boards whole.
function questNodes(s) {
  const quests = questsOf(s), main = questMain(s, quests), score = questsScore();
  // (It stays the main one while you're on it, whatever comes: never swapped under your thumb.)
  if (main) questsUI.main.set(s.id, main.id);
  const name = s.assistant_name || "your agent";
  const sides = quests.filter((q) => q !== main).slice(0, QUEST_SIDES);
  const boards = boardsOf(s);
  return [
    score ? questPlayer(score) : null,
    score ? questTrio(score) : null,
    questGiver(s, !!main),
    main ? questMainNode(main) : h("div", { class: "quest-none" }, questFire(),
      h("b", {}, "No quests"), h("p", {}, `Rest by the fire. When ${name} needs you, it shows here.`)),
    sides.length ? h("section", { class: "quest-sides", "aria-label": "Side quests" }, h("h3", {}, "Side quests"), ...sides.map((q) => questSide(s, q))) : null,
    boards.length ? h("div", { class: "quest-boards" }, ...boards.map((b) => {
      const go = h("button", { class: "tbtn quiet quest-board", type: "button", title: `${b.title}, every column`, onclick: () => boardsGo(b.key, s.id) },
        glyph("board"), boards.length > 1 ? b.title : "See the whole board");
      go.todayData = JSON.stringify([b.key, b.title, boards.length > 1]);
      return go;
    })) : null,
  ].filter(Boolean);
}

// ---- the panel

const questPanes = new Set();

class QuestPane {
  constructor() {
    this.id = null;         // the chat whose quests it shows
    this.key = null;        // what it last drew
    this.box = h("div", { class: "board-pane-in" });
    this.el = h("div", { class: "board-pane quests", role: "region", "aria-label": "Quests" }, this.box);
    questPanes.add(this);
  }

  open(id) {
    if (id !== this.id) { this.key = null; this.box.replaceChildren(); this.el.scrollTop = 0; questsUI.main.delete(id); }
    this.id = id;
    this.draw();
  }

  close() {
    this.id = null;
    this.key = null;
    this.box.replaceChildren();
  }

  draw() {
    if (!this.id || !this.el.isConnected) return;
    if (boardsTyping(this.box)) { this.key = null; return; }       // (a post's text being written: drawn once you're done)
    const v = app.view, s = rowOf(this.id);
    const bs = s ? boardsOf(s) : [];
    for (const b of bs) if (!b.loops) boardsFetch(b);       // every card of yours, not the first three the list has
    const flash = !!questsUI.flash && questsUI.flash.until > Date.now();
    const key = JSON.stringify([this.id, todayUI.version, boardsKey(), (v && v.today) || null, questsScore(), flash, questsUI.main.get(this.id) || "",
      bs.map((b) => [b.key, b.rev, boardsYoursOf(b), (boardsUI.got.get(b.key) || {}).rev || 0, (boardsUI.failed.get(b.key) || {}).why || ""]),
      s ? [s.assistant_name, s.picture, s.repo] : null]);
    if (key === this.key) return;
    this.key = key;
    const nodes = s ? questNodes(s) : [h("p", { class: "today-note" }, "That chat is gone.")];
    if (!todayPatch(this.box, nodes)) keepFocus(this.box, () => this.box.replaceChildren(...nodes));
  }
}

// Every pane showing a chat's quests, drawn again where it changed.
function boardPanesDraw() {
  for (const p of questPanes) p.draw();
}

// ---- on the chat's head, and under it on the phone

// Quests, on an agent's chat's bar: shows them beside the chat (on the
// phone, in its place), or puts them away; a ! while they're out of sight
// and it has one for you.
function questButton(s, { on, toggle }) {
  const any = !on && questsOf(s).length > 0;
  return h("button", { class: `control ui-action head-quests${on ? " on" : ""}`, type: "button", "aria-pressed": String(on),
                       title: on ? (app.desk ? "Hide the quests" : "Back to the chat") : `${s.assistant_name || "Its"} quests`, onclick: toggle },
    questArt("scroll", 1.5), h("span", { class: "label" }, "Quests"), any ? uiNews("A quest for you") : null);
}

// The phone's strip under the chat's head: the main quest in a line, your
// level; a tap opens them all. None without a quest.
function questStrip(s, open) {
  const q = s && isAgent(s) ? questMain(s) : null;
  if (!q) return null;
  const score = questsScore();
  return h("button", { class: "quest-strip", type: "button", "aria-label": `Quest: ${q.title}${q.xp ? `, ${q.xp} XP` : ""}`, onclick: open },
    questArt("bang", 2, "bob"), h("span", { class: "quest-strip-title" }, h("small", {}, "Main quest"), h("span", {}, q.title)), questTag(q.xp),
    score ? questBadge(score, 2) : null);
}
