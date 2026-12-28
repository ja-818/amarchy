// ---- your agents' boards
//
// A board is an agent's (bin/amarchy "boards"): its columns the agent's,
// its cards what depends on you. They're beside the agent's chat (BoardPane,
// below), open with it, and not on the home: a new one is a dot on its
// agent's row, which says how many are for you. Your commitments (your
// loops file, kept by your assistant) are a board of their own, your
// assistant's. A board opens in the home's place
// (#/b/<board>, from its agent's chat or a notification): its columns side by
// side where there's room, one at a time on a phone (their tabs, a swipe),
// every card in them. Back is where you came from.
//
// A card: its title, its block (an xpost as X shows it; any block a reply
// draws: chat.js blockParts), its note, its links, its thread (what you
// said, what the agent answered, what was done), then its buttons (its
// column's and its own: a message to its agent, a column to move it to,
// words asked of you first), Comment, Edit (its text in place: a post's
// right there in the post, a tap in it and you write, X's count live; any
// other's in a box with its title) and its menu (Move to, Rename, Take
// down). What you do goes after a few seconds of Undo (todayUndo), as a
// task's always has; what you write never waits.

"use strict";

const boardsUI = {
  open: null,           // the board open in the home's place: its key ("<machine>:<id>" for another machine's), else none
  focus: null,          // a card to bring into sight once its board is open
  got: new Map(),       // key -> {rev, board}: a board whole, as its server last said (/api/boards/<id>)
  loading: new Map(),   // key -> its fetch under way
  failed: new Map(),    // key -> {why, rev, at}: it couldn't be read (asked again when it changes, or in a while)
  seeing: false,        // telling its server you're looking at it (boardsSeen)
  col: new Map(),       // key -> the column a narrow screen shows
  edit: null,           // {key, card, title, body}: the card you edit (not a post: its box, boardsEditor), as you've written it so far
  posts: new Map(),     // "<board key>|<card id>" -> a post's text edited in place (boardsPostText): {state, field, was, base, ...}
  rename: new Set(),    // cards whose Rename box is open (a post's: its title, apart from its text)
  talk: new Map(),      // card id -> what you're writing in its comment box (open while it's here)
  ask: null,            // {card, n}: a button that asks you first, its box open
  threads: new Set(),   // cards whose whole thread you opened
  pending: new Map(),   // card id -> {from, at}: pressed or moved out of its column, or taken down, until its board says so
                        // (ticking: the words of the tick still on it, there till that's over, whatever comes meanwhile)
  said: new Map(),      // card id -> [{text, at}]: comments on their way
  boxes: new Map(),     // card id -> a box you write in, kept as it is across redraws (its words, its mic)
  route: "",            // the address last gone to (boardsRouted: back from a board, or from a chat opened on it)
  pushed: false,        // the board's address is one this page put in the browser's history (its Back goes back)
  from: null,           // the chat it was opened from (its agent's, Board on its bar): Back goes there
  fromBoard: null,      // ...from the phone's Chat | Board: Back is its board again
  version: 0,
};

// ---- the boards, as the view has them

// A board's key: its id here, <machine>:<id> on another machine.
function boardsKeyOf(b) { return chatKeyOf(b.machine || "", b.id); }

// Every board in sight (this machine's and the others'), each agent's in its order.
function boardsList(v = app.view) {
  return ((v && v.today && v.today.boards) || []).map((b) => ({ ...b, key: boardsKeyOf(b) }));
}

// A board by its key: as the view has it, or (open) whole as its server said.
function boardsFind(key, v = app.view) {
  if (key === "commitments") return boardsLoops(v);
  return boardsList(v).find((b) => b.key === key) || null;
}

function boardsWhole(b) {
  const got = boardsUI.got.get(b.key);
  return got ? { ...b, ...got.board, key: b.key, machine: b.machine } : null;
}

// What's yours on a board now: its count, less what you just did there.
function boardsYours(b) {
  // What you just did there, off it: the cards you pressed or moved that the
  // list (b.yours) still counts. Read from the board as new as the list (the
  // whole one once it's read again, else the list's own first cards): a
  // whole board read before the list came still has them where they were,
  // and they'd be taken off twice.
  const got = boardsUI.got.get(b.key);
  const cards = (got && got.rev === b.rev ? boardsWhole(b) : b).cards || [];
  const gone = cards.filter((c) => !boardsShown(c) && b.columns.some((x) => x.yours && x.name === c.column)).length;
  return Math.max(0, (b.yours || 0) - gone);
}

// Every board's cards of yours (the Agents tab counts them: today.js todayCount).
function boardsCount(v = app.view) {
  return boardsList(v).reduce((n, b) => n + boardsYours(b), 0);
}

// Whether a card says how long it has left (the home draws itself again each minute then).
function boardsTimed(v = app.view) {
  return boardsList(v).some((b) => ((boardsWhole(b) || b).cards || []).some((c) => c.until));
}

// What the boards' cards draw depends on, besides the view (todayKey).
function boardsKey() {
  const open = boardsUI.open ? boardsUI.got.get(boardsUI.open) : null;
  return JSON.stringify([boardsUI.version, boardsUI.open, open ? open.rev : null, (boardsUI.failed.get(boardsUI.open) || {}).why || "",
    boardsUI.col.get(boardsUI.open) || "", [...boardsUI.pending].filter(([, p]) => !p.ticking).map(([id]) => id), [...boardsUI.said.entries()].map(([k, v]) => [k, v.length])]);
}

// The board open, whole, read again whenever the view says it changed.
function boardsFetch(b) {
  if (!b || b.key === "commitments" || b.legacy) return null;
  const had = boardsUI.got.get(b.key);
  if (had && had.rev === b.rev) return had.board;
  if (boardsUI.loading.has(b.key)) return null;
  // It couldn't be read: not again at once (each redraw would), only once it changed or in a while.
  const failed = boardsUI.failed.get(b.key);
  if (failed && failed.rev === b.rev && Date.now() - failed.at < 15000) return had ? had.board : null;
  const at = machinePath(b.key, `/api/boards/${encodeURIComponent(b.id)}`);
  boardsUI.loading.set(b.key, fetch(at, { headers: { Accept: "application/json" } })
    .then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Can't read that board");
      boardsUI.got.set(b.key, { rev: d.rev, board: d });
      boardsUI.failed.delete(b.key);
      // What you just did there, done: its cards where the board says.
      for (const [id, p] of boardsUI.pending) {
        const c = (d.cards || []).find((x) => x.id === id);
        if (!c || c.column !== p.from || Date.now() - p.at > 20000) boardsUI.pending.delete(id);
      }
    })
    .catch((e) => boardsUI.failed.set(b.key, { why: e.message || "Can't read that board", rev: b.rev, at: Date.now() }))
    .finally(() => { boardsUI.loading.delete(b.key); todayRedraw(false); }));      // (the board's rev is in its key: drawn; the home's cards kept)
  return had ? had.board : null;
}

// The board open in the home's place, on your screen now: its agent's
// notification and its row's dot are seen (what it wrote isn't: that's in its
// chat). Said once, and again only if it didn't get there.
function boardsSeen() {
  if (!boardsUI.open || boardsUI.seeing || document.visibilityState !== "visible") return;
  const b = boardsFind(boardsUI.open);
  if (!b || b.loops || b.legacy || ![...document.querySelectorAll(".board-today .ui-kanban")].some((n) => n.offsetParent)) return;
  const lead = boardsLeadRow(b);
  if (!lead.told && (!lead.news || lead.unread)) return;
  boardsUI.seeing = true;
  api(machinePath(b.key, "/api/boards/seen"), { board: b.id }).catch(() => {})
    .finally(() => setTimeout(() => { boardsUI.seeing = false; }, 3000));
}
document.addEventListener("visibilitychange", () => boardsSeen());

// What you just did is drawn (and the board read again, as it is now).
function boardsRedraw() {
  boardsUI.version++;
  todayRedraw();
}

// A card in sight: not one you just acted on, not past its time.
function boardsShown(c) {
  let p = boardsUI.pending.get(c.id);
  if (p && Date.now() - p.at > 20000) { boardsUI.pending.delete(c.id); p = null; }     // (done by now: the board says where it is)
  return (!p || p.ticking) && (!c.until || c.until > Date.now() / 1000);
}

// Your comments on a card still on their way: not yet on its thread as the
// board has it (a while at most).
function boardsSaying(c) {
  const mine = (c.thread || []).filter((x) => x.who === "you" && x.kind === "comment").map((x) => x.text);
  const left = (boardsUI.said.get(c.id) || []).filter((x) => !mine.includes(x.text) && Date.now() - x.at < 30000);
  if (left.length) boardsUI.said.set(c.id, left); else boardsUI.said.delete(c.id);
  return left;
}

// A card's agent: its chat's row (its picture and name), wherever it is.
function boardsAgent(b, c) {
  const key = chatKeyOf(b.machine || "", c.agent || b.lead);
  return rowOf(key) || { id: key, repo: "", assistant: "agent", assistant_name: c.agent_name || b.lead_name };
}

function boardsLeadRow(b) {
  const key = chatKeyOf(b.machine || "", b.lead);
  return rowOf(key) || { id: key, repo: "", assistant: "agent", assistant_name: b.lead_name };
}

// ---- your commitments, as a board: your loops file, kept by your assistant

function boardsLoops(v = app.view) {
  if (!v || !v.today || (!v.today.source && !(v.today.loops || []).length)) return null;
  const p = todayParts(v);
  const name = (v.today.assistant || {}).name || "your assistant";
  const cols = [["Now", [...p.chaseNow, ...p.dueNow], true], ["Waiting on others", p.waiting], ["This week", p.week],
                ["Further out", p.later], ["Someday", p.someday]];
  return { key: "commitments", id: "commitments", loops: true, title: "Commitments", lead_name: name,
           lead: (v.today.assistant || {}).id || "", yours: [...p.chaseNow, ...p.dueNow].filter((l) => !todayLoopDone(v, l)).length,      // (not one you said is Done)
           columns: cols.map(([n, ls, yours]) => ({ name: n, yours: !!yours, count: ls.length, loops: ls })) };
}

// "9 more on Posts" (words, else that): the rest of what's yours on a
// board, under its first card on the home; a tap opens the board (from: the
// chat it's beside, Back goes there).
function boardsMore(b, n, words = "", from = null) {
  const node = h("button", { class: "tbtn quiet bsec-more", type: "button", onclick: () => (from ? boardsGo(b.key, from) : boardsOpen(b.key)) },
    words || `${n} more on ${b.title}`, glyph("next"));
  node.todayData = JSON.stringify(["more", b.key, n, words, b.title, from]);
  return node;
}

// ---- a board, open: its columns and every card

function boardsOpen(key, card = null) {
  boardsUI.open = key;
  boardsUI.focus = card;
  boardsUI.edit = null;
  boardsUI.ask = null;
  boardsUI.from = null;
  const hash = `#/b/${encodeURIComponent(key)}`;
  if (board.query) { board.search.value = ""; boardSearch(""); }      // (opened from what a search found: the board, not the search)
  if (here() !== hash) {
    if (standalone) routed.hash = hash;
    else { history.pushState(null, "", `${location.pathname}${location.search}${hash}`); boardsUI.pushed = true; }
  }
  boardsUI.route = hash;
  board.scroll.scrollTop = 0;
  // (Another page: drawn as it is. Not boardsRedraw: the home's cards stay
  // as they were, kept for Back, todayFill.)
  todayRedraw(false);
  uiWhole();      // the board's all of it new: drawn whole a moment (ui.js)
  boardRefocus();
}

// Back from a board: where you came from. Its address one this page put in
// the browser's history (opened from the home, or from its agent's chat):
// the browser goes back (to the home, boardsRouted closes it then). Opened
// from its agent's chat on the phone's app: that chat again. Else the home,
// at its agent.
function boardsClose() {
  if (!boardsUI.open) return;
  const from = boardsUI.from && rowOf(boardsUI.from) ? boardsUI.from : null;
  const back = !standalone && /^#\/b\//.test(location.hash) && (boardsUI.pushed || !!boardsUI.from);
  boardsUI.pushed = false;
  boardsUI.from = null;
  const was = boardsUI.open;
  const lead = boardsLeadKey(boardsFind(was));
  // Back to the chat that opened it: the board closed now (not there again
  // once you're back home from that chat).
  if (from) {
    boardsUI.open = null;
    boardsUI.edit = null;
    boardsUI.ask = null;
  }
  if (!from) boardsUI.fromBoard = null;      // (not back to a chat: its Chat | Board forgotten)
  if (back) { history.back(); return; }
  if (from) { go(`#/s/${encodeURIComponent(from)}`); return; }
  boardsUI.open = null;
  boardsUI.edit = null;
  boardsUI.ask = null;
  if (/^#\/b\//.test(here())) {
    if (standalone) routed.hash = "#/today";
    else history.replaceState(null, "", `${location.pathname}${location.search}#/today`);
  }
  boardsUI.route = here();
  todayRedraw(false);      // the home as it was (todayFill keeps it), unless something changed meanwhile
  uiWhole();
  // Its agent's row, in sight on the home.
  const group = lead && board.box.querySelector(`.home-agents .tcard[data-id="${CSS.escape(lead)}"]`);
  if (group) uiReveal(group, { scroller: board.scroll, block: "start" });
  boardRefocus();
}

// Off the board open, at once, back to the home (a tab tapped, a search):
// its address the home's again, where it was opened from let go.
function boardsLeave() {
  boardsUI.fromBoard = null;
  if (!boardsUI.open) return;
  boardsUI.open = null;
  boardsUI.edit = null;
  boardsUI.ask = null;
  boardsUI.from = null;
  boardsUI.pushed = false;
  if (/^#\/b\//.test(here())) {
    if (standalone) routed.hash = "#/today";
    else history.replaceState(null, "", `${location.pathname}${location.search}#/today`);
  }
  boardsUI.route = here();
}

// A board's agent (its key), or "" (your commitments: your assistant).
function boardsLeadKey(b) {
  if (!b) return "";
  if (b.loops) { const main = ((app.view && app.view.sessions) || []).find((s) => s.assistant === "main"); return main ? main.id : ""; }
  return chatKeyOf(b.machine || "", b.lead);
}

// Gone somewhere (app.js routeNow, desk.js deskRoute): a board's address
// opens it; back from a board (the browser's Back) is the home again; back
// from a chat opened on it, the board as it was.
function boardsRouted(hash) {
  const was = boardsUI.route;
  boardsUI.route = hash;
  if (boardsRoute(hash) || !boardsUI.open || hash === "#/new") return;
  if (/^#\/b\//.test(was || "")) { boardsUI.pushed = false; boardsUI.from = null; boardsClose(); }
}

// #/b/<key> (a card's notification, a link, its agent's chat): that board,
// open in the home's place.
function boardsRoute(hash) {
  const m = String(hash || "").match(/^#\/b\/(.+)$/);
  if (!m) return false;
  const key = normKey(decodeURIComponent(m[1]));
  if (boardsUI.open !== key) {
    boardsUI.open = key;
    boardsUI.edit = null;
    boardsUI.ask = null;
    if (board.scroll) board.scroll.scrollTop = 0;
    uiWhole();
  }
  todayRedraw(false);
  return true;
}

// The open board's cards: its head (Back, its lead, its name), then its
// columns (uiKanban), each card where it is.
function boardsOpenNodes(v, key) {
  const b = boardsFind(key, v);
  const back = () => boardsClose();
  if (!b) {
    return [uiPageHead({ back, title: "That board is gone" }),
            h("p", { class: "today-note" }, v ? "Its agent took it down, or it isn't one of your agents' any more." : "Connecting…")];
  }
  const lead = b.loops ? (v.sessions || []).find((s) => s.assistant === "main") : boardsLeadRow(b);
  const yours = b.loops ? b.yours : boardsYours(b);
  const whose = b.loops ? `Kept by ${b.lead_name}` : b.title === b.lead_name ? "" : `${b.lead_name}'s`;
  const sub = [whose, yours ? `${yours} for you` : "nothing waits on you"].filter(Boolean).join(" · ");
  // Its agent's chat a tap away (back from it: the board again).
  const chat = lead && lead.task !== undefined ? h("button", { class: "tbtn quiet bpage-chat", type: "button", title: `Message ${b.lead_name}`,
    "aria-label": `Message ${b.lead_name}`, onclick: () => boardOpen(lead.id) }, glyph("comment"), h("span", { class: "label" }, `Message ${b.lead_name}`)) : null;
  const head = uiPageHead({ back, lead: lead ? avatar(lead, "small") : null, title: b.title, sub, extra: chat });
  if (b.loops) {
    const loop = (l) => { const n = todayLoop(l, v); n.todayData = JSON.stringify([l, (v.today.sent || {})[l.key] || null]); return n; };
    const on = boardsColumn(b);
    return [head, uiKanban(b.columns.map((c) => ({ key: c.name, label: c.name, count: c.count, yours: c.yours,
      kids: c.loops.length ? c.loops.map(loop) : [h("p", { class: "ui-kanban-empty" }, "Nothing here")] })), on, (k) => boardsPickColumn(b, k), { id: key })];
  }
  boardsFetch(b);       // (read again when the view says it changed)
  const whole = boardsWhole(b);
  if (!whole) {
    const why = (boardsUI.failed.get(b.key) || {}).why;
    return [head, h("p", { class: why ? "today-note bad" : "today-note" }, why || "Opening the board…")];
  }
  const on = boardsColumn(whole);
  const cards = (whole.cards || []).filter(boardsShown);
  const cols = whole.columns.map((col) => {
    const mine = cards.filter((c) => c.column === col.name);
    const kids = mine.map((c) => boardsCard(whole, c));
    if (!mine.length) kids.push(h("p", { class: "ui-kanban-empty" }, col.yours ? "Nothing waits on you here" : "Nothing here"));
    if (!col.approval && !col.done && (col.yours || col === whole.columns[0])) kids.push(boardsAddBox(whole, col));
    return { key: col.name, label: col.name, count: mine.length, yours: col.yours, kids };
  });
  const node = uiKanban(cols, on, (k) => boardsPickColumn(whole, k), { id: key });
  // A card asked for (its notification, its first card on the home): in sight, once.
  if (boardsUI.focus) {
    const id = boardsUI.focus;
    const c = cards.find((x) => x.id === id);
    if (c && c.column !== on) { boardsUI.col.set(key, c.column); boardsUI.focus = id; setTimeout(boardsRedraw); }
    else {
      boardsUI.focus = null;
      setTimeout(() => {
        const el = board.box.querySelector(`.tcard[data-card="${CSS.escape(id)}"]`);
        if (el) { uiReveal(el, { scroller: board.scroll, block: "center" }); el.classList.add("next"); setTimeout(() => el.classList.remove("next"), 2400); }
      });
    }
  }
  return [head, node];
}

// The column a narrow screen shows: the one you picked, else the first of
// yours with something in it, else the first.
function boardsColumn(b) {
  const picked = boardsUI.col.get(b.key);
  if (picked && b.columns.some((c) => c.name === picked)) return picked;
  const count = (c) => (b.cards ? b.cards.filter((x) => x.column === c.name).length : c.count || 0);
  return (b.columns.find((c) => c.yours && count(c)) || b.columns.find((c) => count(c)) || b.columns[0] || {}).name;
}

function boardsPickColumn(b, name) {
  boardsUI.col.set(b.key, name);
  boardsRedraw();
}

// ---- a card

// A card, wherever it is (on the home, under its agent: list): its block,
// note, thread and what you can do with it. Its head opens it: on its
// board, in sight (from the home); there, its whole thread.
function boardsCard(b, c, { list = false } = {}) {
  const who = boardsAgent(b, c);
  const name = c.agent_name || who.assistant_name || "your agent";
  const editing = boardsUI.edit && boardsUI.edit.card === c.id && boardsUI.edit.key === b.key;
  const post = boardsPostOf(b, c);      // a post edited in place: its state (its text's box kept as it is)
  const links = (c.links || []).map((l, i) => h("a", { class: `tbtn task-link${i === 0 ? " primary" : ""}`, href: l.url, target: "_blank", rel: "noopener",
    title: l.url, onclick: (e) => { e.stopPropagation(); if (typeof openLink === "function") { e.preventDefault(); openLink(l.url); } } }, glyph("preview"), l.label));
  const buttons = (c.buttons || []).map((x, i) => {
    const btn = uiButton(x.label, () => boardsPress(b, c, i), i === 0 && !links.length, "today-opt bcard-btn");
    btn.title = [x.send ? `Sends ${name}: ${x.send}` : "", x.to && x.to !== c.column ? `Moves it to ${x.to}` : "", x.asks ? `Asks you first: ${x.asks}` : ""]
      .filter(Boolean).join(" · ") || x.label;
    return btn;
  });
  const legacy = !!b.legacy;
  const canEdit = !legacy && boardsEditable(c);
  const inPlace = canEdit && boardsInPlace(c);
  const more = legacy ? null : uiTool("more", "More", (e) => boardsMenu(b, c, e.currentTarget), { cls: "bcard-tool bcard-more", extra: { "aria-haspopup": "menu" } });
  // Its tools, icons after its buttons, together (on their row, else the next).
  const tools = legacy ? [] : [
    uiTool("comment", `Comment for ${name}`, () => boardsTalkOpen(b, c), { cls: `bcard-tool bcard-comment${boardsUI.talk.has(c.id) ? " on" : ""}`, title: `Comment: tell ${name}` }),
    inPlace ? uiTool("edit", "Edit its text", () => boardsPostFocus(b, c), { cls: `bcard-tool bcard-edit-btn${post && post.state !== "saved" ? " on" : ""}`, title: "Edit its text: or tap in it" })
      : canEdit ? uiTool("edit", "Edit", () => boardsEditOpen(b, c), { cls: "bcard-tool bcard-edit-btn", title: "Edit it" }) : null, more].filter(Boolean);
  const actions = editing ? [] : [...links, ...buttons, tools.length ? h("span", { class: "bcard-tools" }, ...tools) : null];
  const body = editing ? [boardsEditor(b, c)] : [
    c.block ? boardsBlock(b, c) : null,
    c.note ? h("div", { class: `tcard-text bcard-note${c.block ? " muted" : ""}`, html: c.block ? inline(c.note) : md(c.note) }) : null,
    boardsRenameBox(b, c),
    boardsThread(b, c, list),
    boardsAskBox(b, c),
    boardsTalkBox(b, c)];
  const multi = list && (b.columns || []).filter((x) => x.yours).length > 1;
  const card = uiCard({ kind: "bcard", hue: todayHue(who.repo || ""), chip: multi ? c.column : "", title: c.title || "A card",
    label: `${b.title}: ${c.title}`, pill: boardsPill(b, c), id: null, unseen: !!c.answered,
    open: () => (list ? boardsOpen(b.key, c.id) : boardsThreadToggle(c)), body, actions });
  card.dataset.card = c.id;
  card.dataset.board = b.key;
  if (c.agent || b.lead) card.dataset.chat = chatKeyOf(b.machine || "", c.agent || b.lead);
  if (c.block) card.classList.add(`bcard-${c.block.kind}`);
  card.todayData = JSON.stringify([b.key, c, list, multi, editing, post ? [post.state, post.why, post.state === "saved" ? post.body : ""] : null,
    boardsUI.rename.has(c.id), boardsUI.threads.has(c.id), boardsUI.talk.has(c.id),
    boardsUI.ask && boardsUI.ask.card === c.id ? boardsUI.ask.n : null, boardsSaying(c).length,
    boardsPillWords(b, c), who.picture, who.repo]);
  const p = boardsUI.pending.get(c.id);
  if (p && p.ticking) boardsTick(card, p.ticking);      // (just pressed, drawn again meanwhile)
  return card;
}

// Where a card stands, in its pill: the agent answered you, how long it has
// left, approved by you.
function boardsPillWords(b, c) {
  if (c.answered) return { text: ((c.thread || []).slice(-1)[0] || {}).kind === "revise" ? "Revised" : "Answered", tone: "new" };
  if (c.until || c.task) return todayTaskWhen(c);       // (a task with no time: how old it is)
  if (c.approved) return { text: "Approved ✓", tone: "done" };
  return null;
}

function boardsPill(b, c) {
  const w = boardsPillWords(b, c);
  return w ? uiPill(w.text, w.tone) : null;
}

// Whether you can edit a card's text in place: its block's (one of words:
// a post, a message, a note), else its note.
function boardsEditable(c) {
  if (!c.block) return true;
  const shape = ((BLOCKS.get(c.block.kind) || {}).body || {}).shape || "text";
  return shape === "text" || shape === "code" || shape === "todos" || shape === "fields";
}

// Whether a card's text is edited where it's drawn (a post's, in the post:
// boardsPostText), not in Edit's box.
function boardsInPlace(c) {
  return !!(c.block && c.block.kind === "xpost");
}

// A card's block, open, drawn as a reply draws it (chat.js blockParts): a
// post as X shows it, with Copy text, Copy image and Save video under it;
// its text the one you edit, right there (boardsPostText), the bar for that
// under the post (boardsPostBar).
function boardsBlock(b, c) {
  const blk = c.block || {};
  const shape = ((BLOCKS.get(blk.kind) || {}).body || {}).shape || "text";
  const inPlace = !b.legacy && boardsEditable(c) && boardsInPlace(c);
  const post = inPlace ? boardsPostOf(b, c) : null;
  // (Edited in place: what you wrote, until the board has it.)
  const text = post ? (post.state === "saved" ? post.body : post.field.value) : blk.body || "";
  const a = { kind: blk.kind, attrs: blk.attrs || {}, body: text, ...blockBody(shape, text) };
  const chat = chatKeyOf(b.machine || "", c.agent || b.lead);
  const v = blockParts(a, { chat, mediaUrl: (src) => chatPath(chat, `/media?src=${encodeURIComponent(src)}`),
    postText: inPlace ? () => boardsPostText(b, c) : null });
  if (inPlace) v.body.splice(1, 0, boardsPostBar(b, c));
  const head = a.kind === "xpost" ? null : h("div", { class: "art-head" },
    h("div", { class: "art-toggle static" }, h("span", { class: "art-ic" }, icon(v.icon)),
      h("span", { class: "art-text" }, h("span", { class: "art-title" }, v.title), v.sub ? h("span", { class: "art-sub" }, v.sub) : null)),
    ...[v.quick].flat().filter(Boolean));
  const acts = v.actions.filter(Boolean);
  return h("ul", { class: "artifacts block bcard-block" }, h("li", { class: `art art-${v.look || a.kind} open` }, head,
    h("div", { class: "art-body" }, ...v.body.filter(Boolean), acts.length ? h("div", { class: "art-actions" }, ...acts) : null)));
}

// ---- its thread: what was said and done on it

function boardsThread(b, c, list) {
  const saying = boardsSaying(c);
  const items = [...(c.thread || []).filter((x) => x.kind !== "approve"),
                 ...saying.map((x) => ({ who: "you", name: "You", kind: "comment", text: x.text, at: x.at / 1000, sending: true }))];
  if (!items.length) return null;
  const all = !list && boardsUI.threads.has(c.id);
  const show = all ? items : items.slice(-(list ? 2 : 3));
  const hidden = (c.count || items.length) - show.length + saying.length;
  const earlier = hidden > 0 ? h("button", { class: "text-btn ui-thread-more", type: "button",
    onclick: (e) => { e.stopPropagation(); if (list) boardsOpen(b.key, c.id); else boardsThreadToggle(c, true); } },
    `${hidden} earlier`) : null;
  return uiThread(show.map((x) => boardsThreadItem(b, c, x)), { earlier });
}

// One thing on a card's thread, in words.
function boardsThreadItem(b, c, x) {
  const name = x.who === "you" ? "You" : x.name || "Your agent";
  const before = (x.before || x.before === "") && x.kind !== "press" ? h("details", { class: "ui-thread-before" },
    h("summary", {}, "What it was"), h("div", { class: "ui-thread-text pre" }, String(x.before || "(empty)"))) : null;
  switch (x.kind) {
    case "comment":
      return { who: x.who, name, at: x.sending ? 0 : x.at, text: x.text, event: x.sending ? "Sending…" : null };
    case "press":
      return { who: x.who, name, at: x.at, event: `${x.label}${x.column ? ` → ${x.column}` : ""}${x.approved ? " ✓" : ""}`, text: x.text || null };
    case "edit":
      return { who: x.who, name, at: x.at, event: x.what === "title" ? `Renamed it “${x.after}”` : "Edited its text", more: x.what === "title" ? null : before };
    case "revise":
      return { who: x.who, name, at: x.at, event: "Revised it", more: before };
    case "move":
      return { who: x.who, name, at: x.at, event: `${x.text ? `${x.text} · ` : ""}Moved to ${x.column}${x.approved ? " ✓" : ""}` };
    default:
      return { who: x.who, name, at: x.at, event: x.kind };
  }
}

function boardsThreadToggle(c, on = null) {
  if (on === null) on = !boardsUI.threads.has(c.id);
  if (on) boardsUI.threads.add(c.id); else boardsUI.threads.delete(c.id);
  boardsRedraw();
}

// ---- writing: a comment, a button's words, a task

// A box you write in, as the chat's (uiComposer), with the mic: kept as
// it is across redraws (what you've written, what you're saying).
function boardsBox(id, { placeholder, label, value = "", send, cancel = null, sendLabel = "Send", cls = "" }) {
  const had = boardsUI.boxes.get(id);
  if (had) {
    had.sendIt = send;
    had.cancelIt = cancel;
    return had;
  }
  const field = h("textarea", { class: "bbox-field", rows: 1, placeholder, "aria-label": label, enterkeyhint: "send" });
  field.value = value;
  const grow = () => uiFitField(field, { max: Math.round(window.innerHeight * 0.4), extra: 2 });
  const micBtn = uiComposerButton("mic", "Dictate (hold, or tap and tap again)", glyph("mic"), null, { hidden: true });
  const sendBtn = uiComposerButton("send", sendLabel, glyph("send"), () => box.sendIt(field.value));
  const box = uiComposer({ field, after: [micBtn, sendBtn], cls: `bbox${cls ? ` ${cls}` : ""}` });
  box.field = field;
  box.sendIt = send;
  box.cancelIt = cancel;
  box.changed = null;
  field.addEventListener("input", () => { grow(); if (box.changed) box.changed(field.value); });
  field.addEventListener("keydown", (e) => {
    if (box.talk && box.talk.keyStops(e)) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.key === "Escape" && box.cancelIt) { e.preventDefault(); e.stopPropagation(); box.cancelIt(); }
    // On a computer Enter sends, Shift+Enter is a new line; a phone's return is a new line.
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(hover: hover) and (pointer: fine)").matches) {
      e.preventDefault();
      box.sendIt(field.value);
    }
    e.stopPropagation();      // (the board's keys are for the cards, not what you type)
  });
  if (typeof Dictate === "function") box.talk = new Dictate({ field, button: micBtn, changed: () => { grow(); if (box.changed) box.changed(field.value); } });
  boardsUI.boxes.set(id, box);
  requestAnimationFrame(grow);
  return box;
}

function boardsBoxGone(id) {
  const box = boardsUI.boxes.get(id);
  if (box && box.talk && box.talk.run) return;      // still saying it: kept
  boardsUI.boxes.delete(id);
}

function boardsFocusBox(id) {
  requestAnimationFrame(() => {
    const box = boardsUI.boxes.get(id);
    if (box && box.isConnected) { box.field.focus({ preventScroll: true }); uiReveal(box, { scroller: boardsScroller(box) }); }
  });
}

// Comment: a box under the card; what you send goes to its agent as your
// own message, and on its thread.
function boardsTalkOpen(b, c) {
  if (boardsUI.talk.has(c.id) && !boardsUI.talk.get(c.id)) {
    boardsUI.talk.delete(c.id);
    boardsBoxGone(`talk:${c.id}`);
  } else if (!boardsUI.talk.has(c.id)) boardsUI.talk.set(c.id, "");
  boardsRedraw();
  if (boardsUI.talk.has(c.id)) boardsFocusBox(`talk:${c.id}`);
}

function boardsTalkBox(b, c) {
  if (!boardsUI.talk.has(c.id) || b.legacy) return null;
  const name = c.agent_name || "your agent";
  const id = `talk:${c.id}`;
  const box = boardsBox(id, { placeholder: `Tell ${name} about this…`, label: `Comment for ${name}`, value: boardsUI.talk.get(c.id),
    send: (text) => boardsComment(b, c, text), cancel: () => { boardsUI.talk.delete(c.id); boardsBoxGone(id); boardsRedraw(); } });
  box.changed = (text) => boardsUI.talk.set(c.id, text);
  return box;
}

async function boardsComment(b, c, text) {
  text = String(text || "").trim();
  if (!text) return;
  const id = `talk:${c.id}`;
  const box = boardsUI.boxes.get(id);
  boardsUI.said.set(c.id, [...(boardsUI.said.get(c.id) || []), { text, at: Date.now() }]);
  boardsUI.talk.delete(c.id);
  if (box) box.field.value = "";
  boardsBoxGone(id);
  boardsRedraw();
  try {
    await api(machinePath(b.key, "/api/boards/comment"), { board: b.id, card: c.id, text });
    toast(`Sent to ${c.agent_name || "your agent"}`);
  } catch (e) {
    boardsUI.said.set(c.id, (boardsUI.said.get(c.id) || []).filter((x) => x.text !== text));
    boardsUI.talk.set(c.id, text);
    boardsRedraw();
    toast(e.message);
  }
}

// A button that asks you first (a reason): its box, its label on the send.
function boardsAskBox(b, c) {
  const a = boardsUI.ask;
  if (!a || a.card !== c.id || a.key !== b.key) return null;
  const x = (c.buttons || [])[a.n];
  if (!x) return null;
  const id = `ask:${c.id}:${a.n}`;
  const box = boardsBox(id, { placeholder: x.asks, label: `${x.label}: ${x.asks}`, sendLabel: x.label, cls: "ask",
    send: (words) => { if (String(words).trim()) boardsPress(b, c, a.n, String(words).trim()); },
    cancel: () => { boardsUI.ask = null; boardsBoxGone(id); boardsRedraw(); } });
  return h("div", { class: "bbox-ask" }, h("span", { class: "bbox-ask-q" }, `${x.label}: ${x.asks}`), box);
}

// A card of yours in a column of a board (its box there): its agent told,
// to help you get it done.
async function boardsAddTask(t, text, column) {
  text = String(text || "").trim();
  if (!t || !text) return;
  const box = boardsUI.boxes.get(`add:${t.key}:${column}`);
  if (box) { box.field.value = ""; box.field.dispatchEvent(new Event("input")); }
  try {
    await api(machinePath(t.key, "/api/boards/add"), { board: t.id, text, column });
    toast(t.title === t.lead ? `Sent: ${t.lead} is on it` : `On ${t.title}: ${t.lead} is on it`);
  } catch (e) {
    if (box) { box.field.value = text; box.field.dispatchEvent(new Event("input")); }
    toast(e.message);
  }
}

// A card of yours in a column there (the first, or one of yours), on the board.
function boardsAddBox(b, col) {
  const t = { key: b.key, id: b.id, title: b.title, lead: b.lead_name };
  const box = boardsBox(`add:${b.key}:${col.name}`, { placeholder: `Add a card for ${b.lead_name}…`, label: `A card in ${col.name}`,
    send: (text) => boardsAddTask(t, text, col.name), cls: "badd" });
  return box;
}

// ---- doing: a button, a move, an edit, taking it down

// The tick on a card you just pressed, with the button's words. (Lit last, as
// a redraw lights it: the card drawn again is the same one, and stays.)
function boardsTick(card, words) {
  const lit = card.classList.contains("ui-sel");
  card.classList.remove("ui-sel");
  card.classList.add("completing", ...(lit ? ["ui-sel"] : []));
  card.append(h("div", { class: "tcard-complete", "aria-hidden": "true" }, h("span", { class: "tick" }, glyph("check")), h("b", {}, words)));
}

// A card's button: what it asks of you first (its box), then the card says
// so a moment and goes where it goes, with Undo; after that its message goes
// to the agent (waking it). Refused: back where it was, and why.
async function boardsPress(b, c, i, words = "") {
  const x = (c.buttons || [])[i];
  if (!x || boardsUI.pending.has(c.id)) return;
  if (x.asks && !words) {
    boardsUI.ask = { key: b.key, card: c.id, n: i };
    boardsRedraw();
    boardsFocusBox(`ask:${c.id}:${i}`);
    return;
  }
  const askId = boardsUI.ask && boardsUI.ask.card === c.id ? `ask:${c.id}:${boardsUI.ask.n}` : null;
  boardsUI.ask = null;
  const done = b.columns.find((col) => col.done);
  const to = x.to || (x.own && done ? done.name : "");
  const leaves = !!to && to !== c.column;
  const name = c.agent_name || "your agent";
  const card = [...document.querySelectorAll(`.tcard[data-card="${CSS.escape(c.id)}"]`)].find((el) => el.offsetParent);
  if (leaves) {
    const gone = { from: c.column, at: Date.now(), ticking: card ? x.label : "" };
    boardsUI.pending.set(c.id, gone);
    if (card) {
      boardsTick(card, x.label);
      await new Promise((r) => setTimeout(r, matchMedia("(prefers-reduced-motion: reduce)").matches ? 150 : 450));
      gone.ticking = "";
    }
  }
  const keyed = !!card && !!document.activeElement.closest(`.tcard[data-card="${CSS.escape(c.id)}"]`);      // (by its id: it may have been drawn again meanwhile)
  if (keyed) document.activeElement.blur();
  if (askId) boardsBoxGone(askId);
  boardsRedraw();
  if (keyed && boardOn()) { const go = boardMark(); if (go) boardFocus(go); }
  const back = () => { boardsUI.pending.delete(c.id); boardsRedraw(); };
  const said = [x.label, words].filter(Boolean).join(": ");
  todayUndo(`${said}${x.send ? `: sent to ${name}` : leaves ? ` → ${to}` : ""}`, () => {
    const own = (c.buttons || []).slice(0, i + 1).filter((x) => x.own).length - 1;
    (b.legacy ? api(machinePath(b.key, "/api/tasks/press"), { id: c.id, button: own }, { keepalive: true })
      : api(machinePath(b.key, "/api/boards/press"), { board: b.id, card: c.id, button: i, words, base: c.sha256 }, { keepalive: true }))
      .catch((e) => { back(); toast(e.message); });
  }, back, TODAY_UNDO, { hide: true });
}

// Its menu: Move to (each other column), Take down.
function boardsMenu(b, c, anchor) {
  const items = b.columns.filter((col) => col.name !== c.column).map((col) => ({
    label: `Move to ${col.name}`, detail: col.approval ? "You approve it, as it is now" : col.done ? "Done" : "", icon: col.done ? "check" : "next",
    act: () => boardsMove(b, c, col.name) }));
  // (A post's title, apart from its text: that's edited in the post itself.)
  if (boardsEditable(c) && boardsInPlace(c)) items.push({ label: "Rename it", detail: "Its title on the board", icon: "edit", act: () => boardsRenameOpen(b, c) });
  items.push({ label: "Take it down", detail: "Off the board (its agent isn't told)", icon: "close", tone: "late", act: () => boardsRemove(b, c) });
  uiDropdown(anchor, items, { label: "Card", key: `card:${c.id}` });
}

// Rename: a post's title, in a box under it (its text is edited in the post).
function boardsRenameOpen(b, c) {
  boardsUI.rename.add(c.id);
  boardsRedraw();
  boardsFocusBox(`rename:${c.id}`);
}

function boardsRenameBox(b, c) {
  if (!boardsUI.rename.has(c.id) || b.legacy) return null;
  const id = `rename:${c.id}`;
  const close = () => { boardsUI.rename.delete(c.id); boardsBoxGone(id); boardsRedraw(); };
  return boardsBox(id, { placeholder: "Its title", label: "Its title", value: c.title || "", sendLabel: "Rename",
    send: async (text) => {
      const title = String(text || "").trim();
      if (!title || title === c.title) return close();
      try {
        await api(machinePath(b.key, "/api/boards/edit"), { board: b.id, card: c.id, base: c.sha256, title });
        close();
      } catch (err) { toast(err.message); }
    }, cancel: close });
}

function boardsMove(b, c, column) {
  const col = b.columns.find((x) => x.name === column);
  boardsUI.pending.set(c.id, { from: c.column, at: Date.now() });
  boardsRedraw();
  const back = () => { boardsUI.pending.delete(c.id); boardsRedraw(); };
  todayUndo(`${col && col.approval ? "Approved" : "Moved"}: ${c.title} → ${column}`, () => {
    api(machinePath(b.key, "/api/boards/move"), { board: b.id, card: c.id, column, base: c.sha256 }, { keepalive: true })
      .catch((e) => { back(); toast(e.message); });
  }, back, TODAY_UNDO, { hide: true });
}

function boardsRemove(b, c) {
  boardsUI.pending.set(c.id, { from: c.column, at: Date.now() });
  boardsRedraw();
  const back = () => { boardsUI.pending.delete(c.id); boardsRedraw(); };
  todayUndo(`Taken down: ${c.title}`, () => {
    api(machinePath(b.key, "/api/boards/remove"), { board: b.id, card: c.id }, { keepalive: true })
      .catch((e) => { back(); toast(e.message); });
  }, back, TODAY_UNDO_CLOSE, { hide: true });
}

// Edit (a card that isn't a post: a post's text is edited in the post,
// boardsPostText): its title and its text, in a box in its place. Saved,
// its approval goes (the board's check may refuse it, in its words).
function boardsEditOpen(b, c) {
  boardsUI.edit = { key: b.key, card: c.id, title: c.title, body: c.block ? c.block.body || "" : c.note || "", base: c.sha256 };
  boardsRedraw();
  requestAnimationFrame(() => {
    const f = [...document.querySelectorAll(`.tcard[data-card="${CSS.escape(c.id)}"] .bedit-text`)].find((x) => x.offsetParent);
    if (f) { f.focus({ preventScroll: true }); uiFitField(f, { max: Math.round(window.innerHeight * 0.6), extra: 2 }); uiReveal(f, { scroller: boardsScroller(f) }); }
  });
}

function boardsEditor(b, c) {
  const e = boardsUI.edit;
  const post = c.block && c.block.kind === "xpost";
  const title = h("input", { class: "bedit-title", type: "text", value: e.title, maxlength: "200", "aria-label": "Its title",
    oninput: () => { e.title = title.value; } });
  const text = h("textarea", { class: "bedit-text", "aria-label": post ? "The post" : "Its text", rows: 4, spellcheck: post ? "false" : null });
  text.value = e.body;
  const count = post ? h("span", { class: "bedit-count", role: "status" }) : null;
  const paint = () => {
    if (!count) return;
    const w = xpostCountWords(xpostCount(text.value));
    count.textContent = w.text;
    count.title = w.title;
    count.classList.toggle("over", w.over);
  };
  text.addEventListener("input", () => { e.body = text.value; paint(); uiFitField(text, { max: Math.round(window.innerHeight * 0.6), extra: 2 }); });
  const cancel = () => { boardsUI.edit = null; boardsRedraw(); };
  const save = uiButton("Save", () => boardsEditSave(b, c), true, "bedit-save");
  const keys = (ev) => {
    ev.stopPropagation();
    if (ev.key === "Escape") { ev.preventDefault(); cancel(); }
    if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); boardsEditSave(b, c); }
  };
  title.addEventListener("keydown", keys);
  text.addEventListener("keydown", keys);
  paint();
  return h("div", { class: "bedit" }, title, text,
    h("div", { class: "bedit-foot" }, count, h("span", { class: "bedit-gap" }),
      c.approved ? h("span", { class: "bedit-note" }, "Saving it takes your approval back") : null,
      uiButton("Cancel", cancel, false, "quiet"), save));
}

async function boardsEditSave(b, c) {
  const e = boardsUI.edit;
  if (!e || e.saving) return;
  const body = { board: b.id, card: c.id, base: e.base };
  if (e.title.trim() && e.title.trim() !== c.title) body.title = e.title.trim();
  const was = c.block ? c.block.body || "" : c.note || "";
  if (e.body !== was) body.body = e.body;
  if (!("title" in body) && !("body" in body)) { boardsUI.edit = null; return boardsRedraw(); }
  e.saving = true;
  try {
    await api(machinePath(b.key, "/api/boards/edit"), body);
    boardsUI.edit = null;
    toast(c.approved && "body" in body ? "Saved: not approved any more" : "Saved");
  } catch (err) {
    toast(err.message);
  } finally {
    e.saving = false;
    boardsRedraw();
  }
}

// ---- a post's text, edited where it is
//
// On a card, a post's text is the post as X shows it, and you write in it
// right there, no Edit first: a tap (a click) in it puts the caret where you
// tapped, and it's a box with the text as written (a link as you wrote it,
// not shortened), in the same type and place; X's count under the post as
// you type. Saved when you're done: you leave it (a tap elsewhere, Done,
// ⌘/Ctrl+Enter, the app going to the background), with Edit's rules (the
// board's check first, in its words; an edit takes its approval back, and
// the card goes back where it was). Esc puts it back as it was. No spelling
// marks in it. The box is kept as it is across redraws (its caret, what
// you typed), and while you type there the board isn't drawn again under
// you (boardsTyping): the keyboard stays up on a phone. Refused (the check,
// or its agent changed it meanwhile), what you wrote stays, with why, and
// Save again or Put it back.

function boardsPostKey(b, c) { return `${b.key}|${c.id}`; }

// Its edit in place, if there's one: once saved, and the board has it, gone.
function boardsPostOf(b, c) {
  const e = boardsUI.posts.get(boardsPostKey(b, c));
  if (e && e.state === "saved" && c.sha256 !== e.base) { boardsUI.posts.delete(boardsPostKey(b, c)); return null; }
  return e || null;
}

// What's in the text's place on its card: the box, being edited (or saved,
// or refused); else the text as X shows it, a tap away from the box.
function boardsPostText(b, c) {
  const e = boardsPostOf(b, c);
  if (e && e.state !== "saved") {
    e.field.readOnly = e.state === "saving";
    requestAnimationFrame(() => { if (e.field.isConnected) uiFitField(e.field); });
    return e.field;
  }
  const text = e ? e.body : (c.block && c.block.body) || "";
  const el = text ? xpostText(text) : h("div", { class: "xpost-text", dir: "auto" });
  el.classList.add("xpost-editable");
  Object.assign(el, { tabIndex: 0 });
  el.setAttribute("role", "textbox");
  el.setAttribute("aria-multiline", "true");
  el.setAttribute("aria-label", "The post: tap in it to edit it");
  el.dataset.empty = "Write the post";
  let touched = 0;
  const start = (at) => boardsPostStart(b, c, el, at);
  el.addEventListener("pointerdown", () => { touched = Date.now(); });
  // (Not the browser's focus on a press, nor its selection: the box comes on the click, its caret there.)
  el.addEventListener("mousedown", (ev) => { if (!ev.metaKey && !ev.ctrlKey) ev.preventDefault(); });
  // A tap in it, on a link too, is the caret there (with ⌘/Ctrl a link opens).
  el.addEventListener("click", (ev) => {
    if ((ev.metaKey || ev.ctrlKey) && ev.target.closest("a")) return;
    ev.preventDefault();
    ev.stopPropagation();
    start(xpostTextAt(el, ev.clientX, ev.clientY));
  }, true);
  // Come to with the keys (Tab): the caret at its end.
  el.addEventListener("focus", () => { if (Date.now() - touched > 800) start(null); });
  el.boardsStart = start;
  return el;
}

// Writing in it: the box in the text's place, the caret at at (the end if null).
function boardsPostStart(b, c, el, at) {
  const k = boardsPostKey(b, c);
  const had = boardsPostOf(b, c);
  if (had && had.state !== "saved") return boardsPostFocusField(had, at);
  const was = had ? had.body : (c.block && c.block.body) || "";
  const field = h("textarea", { class: "xpost-text xpost-edit", dir: "auto", rows: 1, spellcheck: "false", autocomplete: "off",
    "aria-label": "The post", placeholder: "Write the post" });
  field.value = was;
  const e = { key: b.key, board: b.id, card: c.id, state: "editing", was, base: had ? had.sha : c.sha256, field, why: "", approved: !!c.approved };
  boardsUI.posts.set(k, e);
  const count = () => {
    const at = field.closest(".art-body");
    const el = at && at.querySelector(".xpost-count");
    if (!el) return;
    const w = xpostCountWords(xpostCount(field.value));
    el.textContent = w.text;
    el.title = w.title;
    el.classList.toggle("long", w.long);
    el.classList.toggle("over", w.over);
  };
  field.addEventListener("input", () => { uiFitField(field); count(); });
  field.addEventListener("keydown", (ev) => {
    ev.stopPropagation();       // (the board's keys are for the cards, not what you type)
    if (ev.isComposing) return;
    if (ev.key === "Escape") { ev.preventDefault(); boardsPostUndo(e); }
    else if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); boardsPostDone(e); }
  });
  // Back in it after it was refused: writing it again (left, it's saved again).
  field.addEventListener("focus", () => {
    if (boardsUI.posts.get(k) !== e || e.state !== "failed") return;
    e.state = "editing";
    e.why = "";
    const bar = field.closest(".art-body") && field.closest(".art-body").querySelector(".bpost-bar");
    if (bar) bar.replaceWith(boardsPostBar(b, c));
  });
  // Left (not for a moment: a redraw, the window left and back), saved.
  field.addEventListener("blur", () => setTimeout(() => {
    if (boardsUI.posts.get(k) !== e || e.state !== "editing" || document.activeElement === field) return;
    boardsPostSave(e);
  }, 0));
  el.replaceWith(field);
  // Its bar under the post, and the card as it is now (drawn again only once you're done).
  const bar = field.closest(".art-body") && field.closest(".art-body").querySelector(".bpost-bar");
  if (bar) bar.replaceWith(boardsPostBar(b, c));
  const tool = field.closest(".tcard") && field.closest(".tcard").querySelector(".bcard-edit-btn");
  if (tool) tool.classList.add("on");
  boardsPostFocusField(e, at);
}

function boardsPostFocusField(e, at) {
  const f = e.field;
  if (!f.isConnected) return;
  f.focus({ preventScroll: true });
  uiFitField(f);
  const n = at === null || at === undefined ? f.value.length : Math.max(0, Math.min(at, f.value.length));
  try { f.setSelectionRange(n, n); } catch (err) { /* not a box that has one */ }
  // (Tapped: it's where you tapped, in sight. The pencil: its end brought into sight.)
  if (at === null || at === undefined) uiReveal(f, { scroller: boardsScroller(f) });
}

// The pencil on a post's card: its text, the caret at its end.
function boardsPostFocus(b, c) {
  const e = boardsPostOf(b, c);
  if (e && e.state !== "saved") return boardsPostFocusField(e, null);
  const el = [...document.querySelectorAll(`.tcard[data-card="${CSS.escape(c.id)}"][data-board="${CSS.escape(b.key)}"] .xpost-editable`)].find((x) => x.offsetParent);
  if (el) el.boardsStart(null);
}

// Under the post while you write in it: when it's saved, Done; saving; or
// why it was refused, with Save (again) and Put it back.
function boardsPostBar(b, c) {
  const e = boardsPostOf(b, c);
  const bar = h("div", { class: "bpost-bar", role: "status" });
  if (!e || e.state === "saved") { bar.hidden = true; return bar; }
  // (Its buttons keep the box in focus: pressing one isn't leaving it.)
  const keep = (btn) => { btn.addEventListener("mousedown", (ev) => ev.preventDefault()); return btn; };
  if (e.state === "saving") bar.append(h("span", { class: "bpost-say" }, "Saving…"));
  else if (e.state === "failed") {
    bar.classList.add("bad");
    bar.append(h("span", { class: "bpost-say" }, e.why || "It wasn't saved"), h("span", { class: "bedit-gap" }),
      keep(uiButton("Put it back", () => boardsPostUndo(e), false, "quiet bpost-undo")), keep(uiButton("Save", () => boardsPostSave(e), true, "bpost-save")));
  } else {
    // (The same words on a phone and a computer; Esc's key, as every key, only where there are keys.)
    bar.append(h("span", { class: "bpost-say" }, ["Saved when you leave it", e.approved ? "it takes your approval back" : ""].filter(Boolean).join(" · ")),
      h("kbd", { class: "ui-key", title: "Esc puts it back" }, "Esc"),
      h("span", { class: "bedit-gap" }), keep(uiButton("Done", () => boardsPostDone(e), true, "bpost-done")));
  }
  return bar;
}

// Done (its button, ⌘/Ctrl+Enter): saved, the keyboard down.
function boardsPostDone(e) {
  boardsPostSave(e);
  e.field.blur();
}

// Esc, Put it back: as it was, nothing saved.
function boardsPostUndo(e) {
  const k = `${e.key}|${e.card}`;
  if (boardsUI.posts.get(k) !== e || e.state === "saving") return;
  boardsUI.posts.delete(k);
  e.state = "gone";
  e.field.blur();
  boardsRedraw();
}

async function boardsPostSave(e) {
  const k = `${e.key}|${e.card}`;
  if (boardsUI.posts.get(k) !== e || (e.state !== "editing" && e.state !== "failed")) return;
  const body = e.field.value.replace(/\r\n/g, "\n");
  const trimmed = body.replace(/\s+$/, "");
  if (trimmed === e.was.replace(/\s+$/, "")) {       // nothing changed: as it was
    boardsUI.posts.delete(k);
    e.state = "gone";
    return boardsRedraw();
  }
  e.state = "saving";
  e.why = "";
  e.body = trimmed;
  boardsRedraw();
  try {
    const r = await api(machinePath(e.key, "/api/boards/edit"), { board: e.board, card: e.card, base: e.base, body }, { keepalive: true });
    e.state = "saved";
    e.sha = r.sha256 || "";
    toast(e.approved ? "Saved: not approved any more" : "Saved");
  } catch (err) {
    e.state = "failed";
    e.why = err.message;
    toast(err.message);
  }
  boardsRedraw();
}

// Whether you're writing a post's text in box (then it isn't drawn again under you).
function boardsTyping(box) {
  const a = document.activeElement;
  if (!a || !a.classList || !a.classList.contains("xpost-edit") || !box.contains(a)) return false;
  for (const e of boardsUI.posts.values()) if (e.field === a && e.state === "editing") return true;
  return false;
}

// The app going to the background (a phone's app switched, the window
// hidden) with a post's text changed and not saved: saved now.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "hidden") return;
  for (const e of [...boardsUI.posts.values()]) {
    if (e.state === "editing" && e.field.value.replace(/\s+$/, "") !== e.was.replace(/\s+$/, "")) boardsPostSave(e);
  }
});

// What a search finds on your boards: the cards that have all its words
// (their title, text, note, agent), of the boards in the view and the ones
// you opened.
function boardsFound(v, words) {
  const out = [];
  for (const b of boardsList(v)) {
    const whole = boardsWhole(b);
    for (const c of (whole || b).cards || []) {
      if (!boardsShown(c)) continue;
      const x = [b.title, c.agent_name, c.title, c.note, c.block ? c.block.body : ""].join(" ").toLowerCase();
      if (words.every((w) => x.includes(w))) out.push({ b: whole ? { ...b, ...whole } : b, c });
    }
  }
  return out;
}

// The boards a chat leads (your assistant's, an agent's), in its order:
// beside its chat (BoardPane), on its row on the home (Board), on its bar
// and in its menu.
function boardsLedBy(s) {
  return boardsList().filter((b) => !b.legacy && chatKeyOf(b.machine || "", b.lead) === s.id && (!b.task || b.cards.length || b.yours));
}

// A board, open in the home's place (from wherever: a chat's bar or menu).
// from: the chat it's opened from, Back goes there.
function boardsGo(key, from = null) {
  closeSheets();
  boardsUI.from = from;
  // From the phone's Chat | Board: back to it there (app.js SessionView).
  boardsUI.fromBoard = from && !app.desk && app.session && app.session.id === from && app.session.mode === "board" ? from : null;
  go(`#/b/${encodeURIComponent(key)}`);
}

// Every board of a chat's: your commitments first for your assistant (it
// keeps them), then the boards it leads.
function boardsOf(s) {
  const loops = s && s.assistant === "main" ? boardsLoops() : null;
  return [...(loops ? [loops] : []), ...(s ? boardsLedBy(s) : [])];
}

// What's yours on a board now (your commitments: what's due, whom to chase).
function boardsYoursOf(b) { return b.loops ? b.yours : boardsYours(b); }

// Whether what's new in an agent's chat is a card for you, with nothing it
// wrote unread: the phone, with no room for both, opens the chat on its
// board then (app.js SessionView), and on the conversation otherwise. (A
// computer has them side by side: desk.js.)
function boardsNewCard(s) {
  return !!s && isAgent(s) && !!s.news && !s.unread && s.status !== "waiting" && boardsLedBy(s).some((b) => boardsYoursOf(b));
}

// An agent's boards, from its bar: the one it has, open; of several, which
// (a dropdown under the button), saying which has something for you.
function boardsPick(s, anchor) {
  const bs = boardsOf(s);
  if (!bs.length) return;
  if (bs.length === 1) return boardsGo(bs[0].key, s.id);
  uiDropdown(anchor, bs.map((b) => ({ label: b.title, detail: boardsYoursOf(b) ? "something for you" : "", icon: "board",
    act: () => boardsGo(b.key, s.id) })), { label: "Boards", key: `boards:${s.id}` });
}

// What scrolls where a card is: the board's page, or an agent's pane beside its chat.
function boardsScroller(el) {
  return (el && el.closest(".board-pane")) || board.scroll;
}

// ---- an agent's boards beside its chat
//
// So you review what it needs from you while you text it: on a computer the
// side panel's Board tab (desk.js, open by itself on an agent's chat that
// has a board), on the phone Chat | Board (app.js SessionView), Board on its
// bar on both. Each of its boards: every card of yours there, with its
// buttons, Comment and Edit (its head opens its thread); your commitments
// due now under your assistant's; Open for the whole board, in the home's
// place (Back: this chat again). Drawn again as the list and what you do
// change it (todayRedraw, refresh: boardPanesDraw), only what changed.

const boardPanes = new Set();

class BoardPane {
  constructor() {
    this.id = null;         // the chat whose boards it shows
    this.key = null;        // what it last drew
    this.box = h("div", { class: "board-pane-in" });
    this.el = h("div", { class: "board-pane", role: "region", "aria-label": "Its board" }, this.box);
    boardPanes.add(this);
  }

  open(id) {
    if (id !== this.id) { this.key = null; this.el.scrollTop = 0; }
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
    const key = JSON.stringify([this.id, todayUI.version, boardsKey(), (v && v.today) || null,
      bs.map((b) => [b.key, b.rev, boardsYoursOf(b), (boardsUI.got.get(b.key) || {}).rev || 0, (boardsUI.failed.get(b.key) || {}).why || ""]),
      s ? [s.assistant_name, s.picture, s.repo] : null]);
    if (key === this.key) return;
    this.key = key;
    const nodes = s ? boardsPaneNodes(s, bs) : [h("p", { class: "today-note" }, "That chat is gone.")];
    if (!todayPatch(this.box, nodes)) keepFocus(this.box, () => this.box.replaceChildren(...nodes));
  }
}

// What a pane shows of a chat's boards.
function boardsPaneNodes(s, bs) {
  const v = app.view;
  const name = s.assistant_name || "your agent";
  if (!bs.length) return [h("p", { class: "today-note" }, `Nothing on ${name}'s boards yet. What ${name} needs from you goes there, and shows here.`)];
  return bs.map((b) => {
    const open = uiButton("Open", () => boardsGo(b.key, s.id), false, "quiet bpane-open");
    open.title = `${b.title}, every column`;
    if (b.loops) {
      const now = b.columns[0].loops;
      const rest = b.columns.slice(1).reduce((n, c) => n + c.count, 0);
      const kids = now.map((l) => { const n = todayLoop(l, v); n.todayData = JSON.stringify([l, (v.today.sent || {})[l.key] || null, (v.today.assistant || {}).name]); return n; });
      if (!kids.length) kids.push(h("p", { class: "today-note" }, "Nothing due now."));
      if (rest) kids.push(boardsMore(b, rest, `${rest} more commitment${rest === 1 ? "" : "s"}`, s.id));
      const node = uiSection(`pane-${b.key}`, b.title, { count: b.yours || null, extra: open }, kids);
      node.dataset.board = b.key;
      return node;
    }
    const whole = boardsWhole(b);
    const mine = (whole || b).cards.filter((c) => boardsShown(c) && b.columns.some((x) => x.yours && x.name === c.column));
    const kids = mine.map((c) => boardsCard(whole || b, c));
    const more = boardsYours(b) - mine.length;
    if (more > 0) kids.push(boardsMore(b, more, "", s.id));
    if (!kids.length) {
      const counts = (b.columns || []).filter((c) => c.count).map((c) => `${c.count} ${c.name.toLowerCase()}`).join(" · ");
      kids.push(h("p", { class: "today-note" }, ["Nothing waits on you here", counts].filter(Boolean).join(" · ")));
    }
    const node = uiSection(`pane-${b.key}`, b.title, { count: boardsYours(b) || null, extra: open }, kids);
    node.dataset.board = b.key;
    return node;
  });
}

// Every pane showing a chat's boards, drawn again where it changed.
function boardPanesDraw() {
  for (const p of boardPanes) p.draw();
}
