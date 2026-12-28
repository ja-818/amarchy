"use strict";
// Todo: the home's third tab, what you have to do, one line each.
//
// A line is a card an agent put up for you (its board, boards.js), a whole
// board of cards that go through steps (posts to review: one line, however
// many wait), or a commitment of yours that's due (your loops file, kept by
// your assistant). It has two buttons and nothing else: Done, and Work with
// <agent>, which opens a box right there in the line: what you write (or say)
// goes to that agent with the line it's about, "Let's work on: <the line>",
// and you stay on your list, on to the next. Sent with nothing written, it
// opens the agent's chat with that said. No card has a look or buttons of its
// own here; a tap on a line only opens it, to read all of it. Later is under
// it, open, so what's coming is in sight; who you wait on and someday are
// under that, folded. The tab counts what's for now, never those.

const TODO_SAID = 160;      // how much of a line your message to its agent says
const TODO_SENT = 3600;     // s a line says you sent something about it (its agent is on it)

// open: the lines you opened to read. write: the ones with their box open,
// and what's in it. sent: when you told a line's agent something about it.
// seeing: telling the servers you're looking.
const todoUI = { open: new Set(), write: new Map(), sent: new Map(), seeing: false };

// ---- its lines

// A board's cards, as new as the app has them: the whole board's once it's
// been read, unless the list has come since with newer ones. Then the
// list's first ones, and the others you have on it as they were.
function todoCards(b) {
  const got = boardsUI.got.get(b.key), first = b.cards || [];
  if (!got) return first;
  const cards = got.board.cards || [];
  if (got.rev >= (b.rev || 0) && got.board.at === b.at) return cards;      // (at: the same board, not one made again)
  const had = (c) => cards.find((x) => x.id === c.id && x.updated === c.updated) || c;
  return [...first.map(had), ...(b.yours > first.length ? cards.filter((c) => !first.some((x) => x.id === c.id)) : [])];
}

// A line, sorted by its day (none: after those that have one, oldest first).
// say: what it is in your message to its agent; by: that agent's row.
function todoOfBoard(b) {
  const yours = b.columns.filter((x) => x.yours);
  const cards = todoCards(b).filter((c) => boardsShown(c) && yours.some((x) => x.name === c.column));
  if (b.task || b.legacy) {
    if (!b.legacy && b.yours > (b.cards || []).length) boardsFetch(b);      // (the list has its first ones only)
    return cards.map((c) => ({ key: `c:${b.key}|${c.id}`, kind: "card", b, c, title: c.title || "A card", say: c.title || "", by: boardsAgent(b, c),
                               when: c.until || !c.task ? (boardsPillWords(boardsWhole(b) || b, c) || {}).text || "" : "", until: c.until || Infinity, at: c.moved || c.at || 0 }));
  }
  const n = boardsYours(b);
  if (!n) return [];
  const one = n === 1 && cards.length === 1 ? cards[0] : null;
  const what = one ? one.title : `${n} ${yours.length === 1 ? yours[0].name.toLowerCase() : "for you"}`;
  return [{ key: `b:${b.key}`, kind: "board", b, c: one, title: `${b.title}: ${what}`, say: `${b.title}: ${what}`, by: boardsLeadRow(b), when: "",
            until: Infinity, at: Math.min(...cards.map((c) => c.moved || c.at || Infinity), Infinity) }];
}

function todoOfLoop(v, l) {
  const chase = l.kind === "waiting", day = l.kind === "due" ? l.due : chase ? l.chase || "" : "";
  const now = chase && day && todayDay(day) <= 0;
  // Its first words are the line; what comes after a " · " is to read, opened.
  const [short, ...more] = l.what.split(" · ");
  const what = chase && l.who ? `${now ? "Follow up with " : ""}${l.who}: ${short}` : short;
  return { key: `l:${l.key}`, kind: "loop", l, title: what, say: what, note: more.join(" · "), by: todoKeeper(v, l), late: !!day && todayDay(day) < 0,
           when: !day ? (chase && l.since ? `since ${todayAgo(l.since)}` : "") : now ? `asked ${l.since ? todayAgo(l.since) : "a while ago"}` : chase ? `follow up ${todayWhen(day)}` : todayWhen(day),
           until: day ? Date.parse(`${day}T23:59:59`) / 1000 : Infinity, at: 0 };
}

// A commitment's agent, as a row: the assistant that keeps it, on its own
// machine (null: nobody).
function todoKeeper(v, l) {
  const a = todayKeeper(v, l);
  return a ? rowOf(a.id) || { id: a.id, repo: "", assistant: "main", assistant_name: a.name } : null;
}

function todoSort(rows) {
  return rows.sort((a, b) => (a.until === b.until ? 0 : a.until - b.until) || a.at - b.at);
}

// What there is to do now: the tab's count is how many.
function todoNow(v) {
  if (!v || !v.today) return [];
  const p = todayParts(v);
  return todoSort([...[...p.chaseNow, ...p.dueNow].filter((l) => !todayLoopDone(v, l)).map((l) => todoOfLoop(v, l)), ...boardsList(v).flatMap(todoOfBoard)]);
}

// ---- its two buttons

function todoName(x) { return (x.by && (x.by.assistant_name || x.by.task)) || "your agent"; }

// What a line says in your message: a long one (a commitment with all its
// details) to the end of a word; its agent has the rest.
function todoSay(x) {
  const say = String(x.say).replace(/\s+/g, " ").trim();
  return `Let's work on: ${say.length > TODO_SAID ? `${say.slice(0, TODO_SAID).replace(/\s+\S*$/, "")}…` : say}`;
}

// Work with <agent>: a box in the line, the keys in it. Again: shut, if
// there's nothing in it.
function todoWork(x) {
  const box = boardsUI.boxes.get(todoBoxId(x));
  if (todoUI.write.get(x.key) === "" && !(box && box.talk && box.talk.on())) return todoShut(x);
  if (!todoUI.write.has(x.key)) todoUI.write.set(x.key, "");
  todayRedraw();
  boardsFocusBox(todoBoxId(x));
}

function todoBoxId(x) { return `todo:${x.key}`; }

// Its box gone; the keys that were in it, on its line (not on its Done).
function todoShut(x) {
  const box = boardsUI.boxes.get(todoBoxId(x)), had = !!box && box.contains(document.activeElement);
  todoUI.write.delete(x.key);
  boardsBoxGone(todoBoxId(x));
  todayRedraw();
  const row = had && [...document.querySelectorAll(".today-home-todo .tcard")].find((c) => c.dataset.todo === x.key);
  if (row) row.querySelector(".tcard-head").focus({ preventScroll: true });
}

function todoBox(x) {
  if (!todoUI.write.has(x.key)) return null;
  const name = todoName(x);
  const box = boardsBox(todoBoxId(x), { placeholder: `Tell ${name}, or just send`, label: `What to tell ${name} about it`, value: todoUI.write.get(x.key),
    send: (text) => todoTell(x, text), cancel: () => todoShut(x), cls: "todo-say" });
  box.changed = (text) => todoUI.write.set(x.key, text);
  return boardsBoxIn(box);
}

// What you wrote about a line, to its agent, with the line it's about; you
// stay here. Nothing written: its chat, "Let's work on" it said there. The
// line stays until it's done.
async function todoTell(x, text) {
  const words = String(text || "").trim(), name = todoName(x);
  if (words) todoUI.sent.set(x.key, Date.now() / 1000);
  todoShut(x);
  if (!words) {
    todayOpen(x.by);
    return sendTo(x.by.id, { text: todoSay(x) }).catch((e) => toast(e.message));
  }
  try {
    await sendTo(x.by.id, { text: `${todoSay(x)}\n\n${words}` });
    toast(`Sent to ${name}`, { label: "Open chat", act: () => todayOpen(x.by) });
  } catch (e) {
    // It didn't get there: your words back in the box (with any you wrote since).
    todoUI.sent.delete(x.key);
    todoUI.write.set(x.key, [words, todoUI.write.get(x.key)].filter(Boolean).join("\n"));
    boardsBoxGone(todoBoxId(x));
    todayRedraw();
    toast(e.message);
  }
}

// Told about it a while ago at most: its agent is on it.
function todoSent(x) { return Date.now() / 1000 - (todoUI.sent.get(x.key) || 0) < TODO_SENT; }

// Whether Done is a line's to offer: a commitment, only with your assistant
// there to tick it off; an old machine's task, only if Done is its button.
function todoCanDone(x, here) {
  return x.kind === "loop" ? !!here : !x.b.legacy || ((x.c.buttons || [])[0] || {}).label === "Done";
}

// Done: off the list at once, told to its agent once Undo is gone.
function todoDone(x) {
  todoUI.write.delete(x.key);
  boardsBoxGone(todoBoxId(x));
  const title = x.title.length > 70 ? `${x.title.slice(0, 70).replace(/\s+\S*$/, "")}…` : x.title;
  if (x.kind === "loop") {
    const { l } = x;
    todayUI.told.set(l.key, "done");
    todayRedraw();
    const back = () => { todayUI.told.delete(l.key); todayRedraw(); };
    return todayUndo(`Done: ${title}`, () => {
      todayLoopTell(l, "done", "", { keepalive: true }).catch((e) => { back(); toast(e.message); });
    }, back, TODAY_UNDO, { hide: true });
  }
  const { b, c } = x;
  boardsUI.pending.set(c.id, { from: c.column, at: Date.now() });
  boardsRedraw();
  const back = () => { boardsUI.pending.delete(c.id); boardsRedraw(); };
  todayUndo(`Done: ${title}`, () => {
    const post = (path, body) => api(machinePath(b.key, path), body, { keepalive: true });
    const to = b.columns.find((col) => col.done);
    (b.legacy ? post("/api/tasks/press", { id: c.id, button: 0 }) : post("/api/boards/done", { board: b.id, card: c.id, base: c.sha256 }))
      // (A machine whose amarchy hasn't Todo yet: moved to Done there.)
      .catch((e) => { if (e.status === 404 && !b.legacy && to) return post("/api/boards/move", { board: b.id, card: c.id, column: to.name, base: c.sha256 }); throw e; })
      .catch((e) => { back(); toast(e.message); });
  }, back, TODAY_UNDO, { hide: true });
}

// ---- the tab

// A line: its agent's face, what it is, when, and its buttons. first: the one
// to start with, its Work with lit.
function todoRow(x, first = false) {
  const open = todoUI.open.has(x.key), here = x.by && isAgent(rowOf(x.by.id));
  const name = todoName(x), sent = here && todoSent(x), writing = here && !sent && todoUI.write.has(x.key);
  const work = !here ? null : sent ? uiButton("Open chat", () => todayOpen(x.by), false, "today-opt") : uiButton(`Work with ${name}`, () => todoWork(x), first, "today-opt");
  if (work && !sent) work.setAttribute("aria-expanded", String(writing));
  const actions = [
    sent ? h("span", { class: "tcard-meta done" }, glyph("check"), ` Sent to ${name}`) : x.when ? h("span", { class: `tcard-meta${x.late ? " late" : ""}` }, x.when) : null,
    h("span", { class: "todo-btns" }, x.kind === "board" ? uiButton("Open", () => boardsGo(x.b.key), false, "today-opt") : todoCanDone(x, here) ? uiButton("Done", () => todoDone(x), false, "today-opt") : null, work)];
  const card = uiCard({ kind: "todo", hue: todayHue((x.by && x.by.repo) || ""), lead: x.by ? avatar(x.by, "tiny") : null,
    title: h("span", { class: `tcard-what${open ? " open" : ""}` }, x.title), label: x.title,
    open: () => { if (!todoUI.open.delete(x.key)) todoUI.open.add(x.key); todayUI.version++; todayRedraw(); },
    body: [writing ? todoBox(x) : null, ...(open ? todoMore(x) : [])], actions });
  card.dataset.todo = x.key;
  card.querySelector(".tcard-head").setAttribute("aria-expanded", String(open));
  card.todayData = JSON.stringify([x.key, x.title, x.note || "", x.when, x.late, open, first, here, sent, writing, name, (x.by || {}).picture, x.c || null, (x.b || {}).columns || null]);
  return card;
}

// A line, open: all there is to read about it, its links, and its board
// (its comments, its text to edit) for the ones that have one; a commitment,
// all of them (#/b/commitments: Follow up, Ask, a chat for one).
function todoMore(x) {
  const c = x.kind === "card" ? x.c : null, note = c ? c.note : x.note;
  const chat = x.l && x.l.chat && rowOf(x.l.chat);
  const more = [
    ...((c && c.links) || []).map((l) => h("a", { class: "tbtn task-link", href: l.url, target: "_blank", rel: "noopener", title: l.url,
      onclick: (e) => { if (typeof openLink === "function") { e.preventDefault(); openLink(l.url); } } }, glyph("preview"), l.label)),
    chat ? uiButton("Open its chat", () => todayOpen(chat), false, "quiet") : null,
    x.l ? uiButton("All commitments", () => boardsGo("commitments"), false, "quiet") : null,
    c && !x.b.legacy ? uiButton("Open its board", () => boardsGo(x.b.key), false, "quiet") : null].filter(Boolean);
  return [c && c.block ? boardsBlock(x.b, c) : null,
          note ? h("div", { class: "tcard-text", html: md(note) }) : null,
          more.length ? h("div", { class: "todo-more" }, ...more) : null];
}

function homeTodoPart(home) {
  const { v, p } = home;
  const now = todoNow(v);
  const loops = (ls) => ls.filter((l) => !todayLoopDone(v, l)).map((l) => todoOfLoop(v, l));
  // Lit: the first you haven't told its agent about.
  const next = now.findIndex((x) => !todoSent(x));
  const nodes = [now.length ? uiSection("todo-now", "Now", { count: now.length }, now.map((x, i) => todoRow(x, i === next)))
    : h("div", { class: "today-clear home-none" }, h("span", {}, glyph("check"), " Nothing to do. What an agent needs from you shows here."))];
  for (const [kind, title, ls, fold] of [["todo-later", "Later", [...p.week, ...p.later], true], ["todo-waiting", "Waiting on others", p.waiting, false], ["todo-someday", "Someday", p.someday, false]]) {
    const rows = loops(ls);
    nodes.push(uiSection(kind, title, { count: rows.length, fold }, rows.map((x) => todoRow(x))));
  }
  return h("div", { class: "home-part today-home-todo" }, ...nodes.filter(Boolean));
}

// Todo or an open board on your screen now: the one notification a card sent
// is seen, on every machine that sent one, and the next may go. Said once,
// and again only if it didn't get there.
function todoSeen() {
  if (todoUI.seeing || document.visibilityState !== "visible" || !app.view || !app.view.today) return;
  if (![...document.querySelectorAll(".today-home-todo, .board-today .ui-kanban")].some((n) => n.offsetParent)) return;
  const told = new Set(boardsList().filter((b) => b.told).map((b) => b.machine || ""));
  if (app.view.today.told) told.add("");
  if (!told.size) return;
  todoUI.seeing = true;
  Promise.all([...told].map((m) => api(machinePath(chatKeyOf(m, "x"), "/api/boards/seen"), {}).catch(() => {})))
    .finally(() => setTimeout(() => { todoUI.seeing = false; }, 3000));
}
document.addEventListener("visibilitychange", () => todoSeen());
