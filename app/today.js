// ---- Today: the home, what to do now, without reading a chat
//
// The app's home, the same on the phone and on a computer (the board:
// tasks.js), two tabs (docs/plan-agents-and-projects.md):
//
// - Agents: your assistant and your agents, as a messaging app lists its
//   chats, each with what it needs from you under it: what it asks you,
//   the cards of yours on its boards (boards.js), your commitments due
//   now (your assistant's), the missions it started. One with nothing of
//   that is its face, in a row at the end.
// - Projects: every other chat, under its project, in your order; For
//   later folded at the end.
//
// What needs you sits on the card of whoever needs it, never on a tab of
// its own: each tab counts what's your move in it.
//
// At work: a chat working, or one whose turn ended while something it
// started still runs ("Running · the e2e tests": a test run, a helper; its
// Claude goes on when that ends). Neither is done, new or stalled, and
// neither offers Complete mission: closing it would stop the run halfway.
//
// What you do here goes with an Undo a few seconds long (todayUndo), so a
// thumb's slip costs nothing. A chat says where it stands in the goal block
// each reply ends with (its today: goal, state, asks; bin/amarchy
// chat_reply). Your commitments are your loops file's (amarchy today
// --loops), which Today only reads: Done, Chase, Ask and New chat go to your
// assistant, which keeps it (loop_tell).

const TODAY_STALE = 2 * 86400;      // s idle before a chat is stalled: Close or Ask status (bin/amarchy STALE_DAYS)
const TODAY_NUDGE = "Where does this stand? Finish what's left for this chat's goal, or tell me what you need from me to close it.";
const TODAY_UNDO = 3500;            // ms an answer waits for Undo before it goes
const TODAY_UNDO_CLOSE = 5000;      // ms a close waits for Undo
const TODAY_SHOW = 5;               // Finish's rows before "+N more"
const HOME_WAITING = 6;             // Waiting on you's lines on Agents before "N more"
const todayUI = {
  asking: new Map(),    // tasks whose box is open: key -> "ask" (Ask Jaken) or "session" (New chat)
  askText: new Map(),   // what you wrote in it, kept across redraws
  answers: new Map(),   // a chat's questions being answered here: id -> {key, picks}
  told: new Map(),      // a loop or chat acted on here, until the view says so too: key -> what
  sent: new Map(),      // a chat you answered: id -> {key: what it asked then, at}
  closing: new Set(),   // chats closing (their Undo still up): off the page
  more: new Set(),      // lists with "+N more" opened
  seen: new Set(),      // chats you marked seen here (until the view says so)
  expand: new Set(),    // loops whose whole text you opened
  version: 0,           // bumped by what's done here: drawn again (todayFill)
  project: null,        // Projects shows only this project's chats ("": all; null: not read from this device yet)
};

// What a chat asks you now, as a key: it changes when it asks something new.
function todayAskKey(s) {
  return JSON.stringify([s.status, s.permission && s.permission.request_id, (s.today || {}).asks || [], (s.secret_asks || []).length]);
}

// You answered it (here, or in its chat): off your move until it asks
// something else (its conversation says so in a second or two; a sleeping
// one takes longer to wake), or two minutes went by.
function todayAnswered(id) {
  const s = rowOf(id);
  todayUI.sent.set(id, { key: s ? todayAskKey(s) : "", at: Date.now() });
  todayUI.version++;
}

// It didn't go after all (the server refused it): its card asks again.
function todayUnsent(id) {
  if (!todayUI.sent.delete(id)) return;
  todayRedraw();
}

function todayIsAnswered(s) {
  const t = todayUI.sent.get(s.id);
  if (!t) return false;
  if (Date.now() - t.at > 120000 || todayAskKey(s) !== t.key) { todayUI.sent.delete(s.id); return false; }
  return true;
}

// Answered and you haven't opened it since: its card lit (uiCard), wherever
// it is, a question for you or not. Marked Seen, or answered on its card: seen.
function todayUnseen(s) { return !!s.unseen && !todayUI.seen.has(s.id) && !todayIsAnswered(s); }

function rowOf(id) { return app.view && app.view.sessions.find((s) => s.id === id) || null; }

// A toast with Undo: act() runs when it's gone, unless Undo was pressed
// (undone() then). At the bottom on the phone, out of the thumb's way.
// hide: it goes at once when you leave the app (a link opened, another app):
// the phone may stop the page there, and what you did would be lost.
function todayUndo(text, act, undone, ms = TODAY_UNDO, { hide = false } = {}) {
  document.querySelectorAll(".toast:not(.stay), .undo-toast").forEach((t) => { if (t.flush) t.flush(); else t.remove(); });
  let timer = null;
  const el = h("div", { class: `toast stay undo-toast${hide ? " flush-hide" : ""}`, role: "status" }, h("span", {}, text),
    h("button", { class: "text-btn", type: "button", onclick: () => { clearTimeout(timer); el.remove(); if (undone) undone(); } }, "Undo"));
  // Another one now: this one goes at once, not lost.
  el.flush = () => { clearTimeout(timer); el.remove(); act(); };
  document.body.append(el);
  timer = setTimeout(() => { el.remove(); act(); }, ms);
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") document.querySelectorAll(".undo-toast.flush-hide").forEach((t) => t.flush());
});

// ---- the facts

function todayDay(iso) {
  const [y, m, d] = String(iso || "").split("-").map(Number);
  if (!y) return null;
  const day = new Date(y, m - 1, d), now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((day - now) / 86400000);
}

// A loop's date as said: "2 days late", "today", "tomorrow", "Thu 29 Oct".
function todayWhen(iso) {
  const n = todayDay(iso);
  if (n === null) return "";
  if (n < -1) return `${-n} days late`;
  if (n === -1) return "since yesterday";
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], n < 7 ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short" });
}

// A day gone by, as said: "today", "yesterday", "4 days ago".
function todayAgo(iso) {
  const n = todayDay(iso);
  if (n === null) return "";
  return n >= 0 ? "today" : n === -1 ? "yesterday" : `${-n} days ago`;
}

// Each project its own color, the same everywhere (one of the theme's hues,
// by its name), so you tell them apart at a glance.
const TODAY_HUES = 7;
function todayHue(repo) {
  let n = 0;
  for (const c of String(repo || "")) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return n % TODAY_HUES;
}

function projectChip(s) {
  const name = isAgent(s) ? s.assistant_name || projectName(s.repo) : projectName(s.repo);
  return h("span", { class: `pchip ph-${todayHue(s.repo)}`, title: `In ${projectName(s.repo)}`, "aria-label": `Project: ${name}` }, name);
}

// In order, as you set it: your assistant, your agents (as the host orders
// them: in the order you made them), what you pinned, then the one you last
// wrote to (bin/amarchy last_you). What a chat does never moves its card.
function todaySort(v, ss) {
  const prio = { high: 0, normal: 1, low: 2 };
  const you = (s) => (s.today || {}).you_at || s.created || 0;
  const rank = (s) => (s.assistant === "main" ? 0 : s.assistant === "agent" ? 1 : 2);
  // Every machine's board in the same order, whichever machine draws it: its
  // assistants and agents machine by machine (by name, not this one first),
  // each as its own machine orders them; a tie by machine and id.
  const machine = (s) => s.machine || (v && v.machine) || "";
  const key = (s) => `${machine(s)}:${s.id}`;
  const at = new Map(ss.map((s, i) => [s, i]));
  return ss.slice().sort((a, b) => rank(a) - rank(b)
    || (rank(a) < 2 ? machine(a).localeCompare(machine(b)) || at.get(a) - at.get(b) : 0)
    || (prio[a.priority] ?? 1) - (prio[b.priority] ?? 1) || you(b) - you(a) || (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

// At work: Claude working, or what it started running (status "running":
// bin/amarchy session_view). A dev server it left serving doesn't count.
function todayBusy(s) { return s.status === "working" || s.status === "running"; }

// The cards of yours on your agents' boards (boards.js boardsCount): but
// for one whose button you pressed, or whose time ran out (the server's
// next list says so too, in a second).
function todayTasks(v) {
  return typeof boardsCount === "function" ? boardsCount(v) : 0;
}

// ---- the home: Agents | Projects (docs/plan-agents-and-projects.md)
//
// What needs you sits on the card of whoever needs it: your agents' cards
// (a post to approve, a commitment due) under the agent that keeps them,
// an agent's missions under it, every other chat under its project. Two
// tabs, Agents and Projects, each with what's your move in it on its tab.

// The agent whose mission a chat is (its key), while that agent is on the
// board: the one that started it, or whose folder it's in (bin/amarchy
// mission_owner). "" for every other chat.
function homeOwner(s) {
  if (!s || isAgent(s)) return "";
  if (s.owner) {
    const key = keyNamed(s, s.owner);
    if (isAgent(rowOf(key))) return key;
  }
  // In the folder of an agent on another machine of yours (its server only
  // knows its own agents): that agent's, your assistant's first.
  const rows = (app.view && app.view.sessions) || [];
  const theirs = rows.filter((a) => isAgent(a) && a.repo && a.repo === s.repo).sort((a, b) => (a.assistant === "main" ? 0 : 1) - (b.assistant === "main" ? 0 : 1));
  return theirs.length ? theirs[0].id : "";
}

// The chats and loops, sorted into Today's parts.
function todayParts(v) {
  const ss = todaySort(v, (v.sessions || []).filter((s) => !s.setup && !todayUI.closing.has(s.id)));
  const loops = (v.today && v.today.loops) || [];
  const isMain = (s) => s.assistant === "main";
  const now = Date.now() / 1000;
  const asks = ss.filter(todayAsking);
  const blocked = ss.filter((s) => !asks.includes(s) && !todayBusy(s) && (s.today || {}).state === "blocked");
  const due = loops.filter((l) => l.kind === "due" && l.due).sort((a, b) => a.due.localeCompare(b.due));
  const dueNow = due.filter((l) => todayDay(l.due) <= 1);
  const week = due.filter((l) => todayDay(l.due) > 1 && todayDay(l.due) <= 7);
  const later = due.filter((l) => todayDay(l.due) > 7);
  const waitingAll = loops.filter((l) => l.kind === "waiting").sort((a, b) => (a.chase || "9").localeCompare(b.chase || "9"));
  const chaseNow = waitingAll.filter((l) => l.chase && todayDay(l.chase) <= 0);
  const waiting = waitingAll.filter((l) => !chaseNow.includes(l));
  // Your assistant and your agents: on top, as a messaging app's chats, whatever
  // they do (asking you, its row says so and has its answers: todayAgent).
  const main = ss.find(isMain) || null;
  const agents = ss.filter((s) => s.assistant === "agent");
  // Finished a turn you haven't opened: it needs you too (to see what it
  // did). So does one cut off (interrupted): it won't go on until you Resume it.
  const fresh = ss.filter((s) => !asks.includes(s) && !blocked.includes(s) && !isAgent(s) && !todayBusy(s) && (todayUnseen(s) || s.interrupted === true));
  const rest = ss.filter((s) => !asks.includes(s) && !blocked.includes(s) && !fresh.includes(s) && !isAgent(s));
  const done = rest.filter((s) => !todayBusy(s) && ((s.today || {}).state === "done" || todayMergedAll(s)));
  const quietFor = (s) => now - ((s.today || {}).at || 0);
  const stale = rest.filter((s) => !done.includes(s) && !todayBusy(s) && (s.today || {}).at && quietFor(s) > TODAY_STALE)
    .sort((a, b) => quietFor(b) - quietFor(a));
  const working = rest.filter(todayBusy);
  const idle = rest.filter((s) => !done.includes(s) && !stale.includes(s) && !working.includes(s));
  const someday = loops.filter((l) => l.kind === "someday" || l.kind === "other");
  // Ready: every other chat, stalled ones among them (as the list orders them).
  const ready = rest.filter((s) => !done.includes(s) && !working.includes(s));
  return { asks, blocked, fresh, dueNow, week, later, waiting, chaseNow, main, agents, done, stale, working, idle, ready, someday, tasks: todayTasks(v) };
}

// Whether a chat asks you something you haven't answered: a question, a
// permission, a secret, or its last reply's questions.
function todayAsking(s) {
  return !todayIsAnswered(s) && (s.status === "waiting" || (s.secret_asks || []).length
    || (s.status !== "working" && ((s.today || {}).asks || []).length));
}

// Its work merged, and nothing since (merge_scan): done, to complete.
function todayMergedAll(s) {
  return !!(s.merged && !s.merged.since && !isAgent(s));
}

// What's your move: on Agents (an agent asking you, a card of yours on an
// agent's board, a commitment due now not Done yet, someone to chase), on
// Projects (a chat asking you, blocked or finished unseen, an agent's
// mission too: Needs you's count), or
// both (null: the app's icon and its title, manage.js markWaiting, with the
// messages you haven't read). Each tab's own count, and Needs you's there.
function todayCount(v, only = null) {
  if (!v) return 0;
  const p = todayParts(v);
  // (A commitment you said is Done, Sent until your assistant ticks the
  // line: off your move; one you only asked about or chased stays yours.
  // Not a chat on a machine that's off: nothing answers it until it's back.
  // Its card still shows, dimmed.)
  const open = (l) => !todayLoopDone(v, l);
  const chats = [...p.asks, ...p.blocked, ...p.fresh].filter((s) => !uiMachineOff(s));
  const agents = chats.filter(isAgent).length + p.tasks + p.dueNow.filter(open).length + p.chaseNow.filter(open).length;
  const projects = chats.filter((s) => !isAgent(s)).length;
  return only === "agents" ? agents : only === "projects" ? projects : agents + projects;
}

// ---- doing

function todayOpen(s) {
  boardOpen(s.id);      // over the board: a computer's whole window, the phone's screen (tasks.js)
}

// Close it: at once, with Undo, when nothing would be lost; else asked, as
// any close is (app.js confirmClose says what would go).
async function todayClose(s, said = "", asked = null) {
  let c;
  try {
    c = await (asked || todayClosing(s));
  } catch (e) {
    // Not closed: its card as it was, not Mission complete over it.
    todayUncomplete(s);
    return toast(e instanceof TypeError ? "Can't reach Amarchy" : e.message);
  }
  // Uncommitted work, amarchy running from it, or a run that hasn't ended (it would stop halfway): asked first.
  if (c.changes || c.amarchy || (c.running || []).length) { todayUncomplete(s); return confirmClose(s, c); }
  todayCloseNow([s], said);
}

// Its card's Mission complete taken off (todayComplete), and Today drawn again.
function todayUncomplete(s) {
  for (const card of document.querySelectorAll(`.tcard.completing[data-id="${CSS.escape(s.id)}"]`)) {
    card.classList.remove("completing");
    card.querySelectorAll(".tcard-complete").forEach((x) => x.remove());
  }
  todayRedraw();
}

// What closing it would lose (uncommitted work, a run that hasn't ended), from the server.
async function todayClosing(s) {
  const res = await fetch(chatPath(s.id, "/closing"));
  const c = await res.json();
  if (!res.ok) throw new Error(c.error || "Amarchy didn't answer");
  return c;
}

// These close, after their Undo (off the page meanwhile).
function todayCloseNow(ss, said = "") {
  ss.forEach((s) => todayUI.closing.add(s.id));
  ss.forEach((s) => todayLeave(s.id));
  todayRedraw();
  missionComplete(ss, ss.length === 1 ? ss[0].task || "Your chat" : `${ss.length} chats`);
  const back = () => { ss.forEach((s) => todayUI.closing.delete(s.id)); missionUndo(ss); };
  const merged = ss.filter((s) => (rowOf(s.id) || s).merged).length;
  const what = said || (ss.length === 1 ? `${merged ? "Mission complete" : "Closed, not merged"}: ${ss[0].task || "the chat"}` : `Completed ${ss.length} chats`);
  todayUndo(what, async () => {
    const failed = [];
    for (const s of ss) {
      try {
        await api(chatPath(s.id, "/close"), { discard: false });
      } catch (e) {
        todayUI.closing.delete(s.id);
        missionUndo([s]);
        // Its preview didn't stop: its Claude is asked to, and you complete it after.
        if (e.data && e.data.preview_left) uiPreviewLeft(s, e.data.preview_left);
        else failed.push(`${s.task || s.name}: ${e.message}`);
      }
    }
    if (failed.length) { toast(`Didn't close ${failed.join("; ")}`); todayRedraw(); }
    // Gone from the list by then: forgotten here too.
    setTimeout(() => ss.forEach((s) => { if (!rowOf(s.id)) todayUI.closing.delete(s.id); }), 8000);
  }, back, TODAY_UNDO_CLOSE);
}

// A chat completed while it's open: back home, with every chat, at once
// (not when its close reaches the server): on a computer the board, on the
// phone its home.
function todayLeave(id) {
  if (app.desk) { if (typeof desk !== "undefined" && desk.current === id) boardBack(true); }
  else if (app.session && app.session.id === id) go("#/");
}

// Close every done chat: the ones with nothing to lose at once (one Undo),
// the first of the rest asked.
async function todayCloseDone(ss) {
  const quick = [], ask = [];
  let all;
  try {
    all = await Promise.all(ss.map((s) => todayClosing(s)));      // all asked at once
  } catch (e) {
    return toast(e instanceof TypeError ? "Can't reach Amarchy" : e.message);
  }
  ss.forEach((s, i) => { const c = all[i]; (c.changes || c.amarchy || (c.running || []).length ? ask : quick).push([s, c]); });
  if (quick.length) todayCloseNow(quick.map(([s]) => s), quick.length === 1 ? `Mission complete: ${quick[0][0].task || "the chat"}` : `Mission complete: ${quick.length} chats`);
  if (ask.length) confirmClose(ask[0][0], ask[0][1]);
}

// Resume a chat whose turn was cut off: it's told to carry on (and wakes for it).
async function todayResume(s) {
  todayUI.told.set(s.id, "resuming");
  todayRedraw();
  try {
    await sendTo(s.id, { text: RESUME_TEXT });
    todayUI.told.set(s.id, "resumed");
    setTimeout(() => { if (todayUI.told.get(s.id) === "resumed") { todayUI.told.delete(s.id); todayRedraw(); } }, 60000);     // cut off again later: Resume again
  } catch (e) {
    todayUI.told.delete(s.id);
    toast(e.message);
  }
  todayRedraw();
}

// Ask a stalled chat where it stands.
async function todayNudge(s) {
  todayUI.told.set(s.id, "nudging");
  todayRedraw();
  try {
    await sendTo(s.id, { text: TODAY_NUDGE });
    todayUI.told.set(s.id, "nudge");
  } catch (e) {
    todayUI.told.delete(s.id);
    toast(e.message);
  }
  todayRedraw();
}

// A permission answered from here: Allow or Deny, with Undo.
function todayPermit(s, choice) {
  const p = s.permission;
  if (!p) return todayOpen(s);
  todayAnswered(s.id);
  todayRedraw();
  todayUndo(`${choice === "allow" ? "Allowed" : "Denied"}: ${s.task || "the chat"}`, () => {
    seenNow(s.id);
    api(chatPath(s.id, "/answer"), { request_id: p.request_id, choice }).then(waitsSaid)
      .catch((e) => { todayUI.sent.delete(s.id); todayRedraw(); toast(e.message); });
  }, () => { todayUI.sent.delete(s.id); todayRedraw(); });
}

// ---- drawing: one card for everything
//
// Every item on Today is the same card, one surface: a head (its project or
// who in its color, its name, and a pill that says where it stands), a body
// (the question, the goal, what it last said), and its actions. The whole of
// it lights under the pointer and under the keys, as one. Sections are the
// same too: a small head with a count, folded or not.

const TODAY_PILLS = { ask: "Asks you", permission: "Permission", secret: "A secret", signin: "Sign in", blocked: "Blocked", done: "Done",
                      working: "Working" };

// What it runs while its turn is over: "Running · Run the e2e tests", cut
// short with "…" where the card is narrow (all of it on hover).
function todayRunningPill(s) {
  const what = s.running || "";
  return uiPill(what ? `Running · ${what}` : "Running", "running", { long: true, title: `${what || "Something it started"} still runs: it goes on when that ends` });
}

// Where a chat stands, as its card's badge says it (the open chat's bar too).
function todayStatePill(s) {
  const t = s.today || {};
  const off = uiMachineOff(s);        // its machine doesn't answer: that, first
  if (off) return uiPill(off, "quiet", { long: true });
  if (uiMoving(s)) return uiMovePill(s);      // moving to another machine: nothing else until it's there
  if (s.status === "waiting" || (s.secret_asks || []).length || (s.status !== "working" && (t.asks || []).length && !todayIsAnswered(s)))
    return uiPill(s.signin ? "Sign in" : s.permission ? "Permission" : "Asks you", "ask");
  if (s.status === "working") return uiPill("Working", "working");
  if (s.status === "running") return todayRunningPill(s);
  if (s.interrupted) return todayInterruptedPill(s);
  if (t.state === "blocked") return uiPill("Blocked", "late");
  if (t.state === "done") return uiPill("Done", "done");
  return uiPill(sleepOf(s) ? statusWords(s) : t.at ? autoPast(t.at) : statusWords(s), "quiet");
}

// Its turn was cut off before it finished (the machine ran out of memory,
// Claude crashed), or what it waited on in the background stopped with its
// Claude before it ended (s.cut: a CI watch, a test run): whatever its goal
// block said last, it isn't that, and it won't go on by itself.
function todayInterruptedPill(s) {
  return uiPill("Interrupted", "warn", { title: s && s.cut ? `Stopped before it ended: ${s.cut}. Resume to run it again and go on`
    : "Its last turn was cut off before it finished: send it something to carry on" });
}

// What a card names it by: an agent by its name; every other chat by its
// project (an agent's mission too: it sits under its agent already).
function todayChip(s) { return isAgent(s) ? s.assistant_name || projectName(s.repo) : projectName(s.repo); }

// The first few, then "+N more" for the rest.
function todayFirst(key, kids, n = TODAY_SHOW) {
  if (kids.length <= n || todayUI.more.has(key)) return kids;
  return [...kids.slice(0, n), h("button", { class: "tbtn today-more", type: "button",
    onclick: () => { todayUI.more.add(key); todayRedraw(); } }, `${kids.length - n} more`)];
}

// What a chat asks you, answered on its card: its last reply's questions
// with their answers (all picked, they go as one message, after Undo's
// moment), a permission's Allow and Deny, else Answer (a secret, a plan,
// Claude's own question: in the chat, at its card).
// chip: its project named on it (not under its project's head on the home).
function todayAsk(s, { chip = true, lead = null } = {}) {
  const base = { kind: "ask", hue: todayHue(s.repo), chip: chip ? todayChip(s) : "", title: s.task || "New chat", open: () => todayOpen(s), id: s.id,
                 lead: isAgent(s) ? avatar(s, "small") : lead };
  return uiCard({ ...base, ...todayAskParts(s) });
}

// What a chat asks you, as its card shows it: its pill, the question (body)
// and its answers (actions). An agent's row has them too (todayAgent).
function todayAskParts(s) {
  const t = s.today || {};
  const qs = s.status !== "waiting" ? (t.asks || []).filter((q) => (q.options || []).length).slice(0, 3) : [];
  if (!qs.length) {
    const secret = (s.secret_asks || []).length;
    const signin = !secret && s.signin;     // Gemini can't go on until you sign in (cloud.js's signinGemini)
    const tone = secret ? "secret" : signin ? "signin" : s.permission ? "permission" : "ask";
    return { pill: uiPill(TODAY_PILLS[tone], "ask"),
      body: [h("p", { class: "tcard-text" }, secret ? "Asks you for a secret" : s.asks || "Needs your answer")],
      actions: s.permission ? [uiButton("Allow", () => todayPermit(s, "allow"), false, "today-opt"), uiButton("Deny", () => todayPermit(s, "deny"), false, "today-opt"), uiButton("Open", () => todayOpen(s)), uiPreview(s)]
             : signin ? [uiButton(signin === "google" || signin === "openai" ? "Sign in" : "Try again", () => signinGemini(s), true), uiButton("Open", () => todayOpen(s)), uiPreview(s)]
                            : [uiButton("Answer", () => todayOpen(s), true), uiPreview(s)] };
  }
  const key = JSON.stringify(qs);
  let st = todayUI.answers.get(s.id);
  if (!st || st.key !== key) todayUI.answers.set(s.id, st = { key, picks: {} });
  const send = () => {
    const text = qs.map((q, i) => (st.picks[i] === undefined ? null : q.options[st.picks[i]]))
      .filter(Boolean).map((o) => String(o.send || o.label)).join("\n\n");
    if (!text.trim()) return;
    todayAnswered(s.id);
    todayRedraw();
    todayUndo(`Sent to ${s.task || "the chat"}`, () => {
      todayUI.answers.delete(s.id);
      seenNow(s.id);
      sendTo(s.id, { text })
        .catch((e) => { todayUI.sent.delete(s.id); todayRedraw(); toast(e.message); });
    }, () => { todayUI.sent.delete(s.id); st.picks = {}; todayRedraw(); });
  };
  const body = qs.map((q, i) => h("div", { class: "tcard-q" }, h("p", { class: "tcard-text", html: inline(q.question || "What should it do?") }),
    h("div", { class: "tcard-opts" }, ...q.options.map((o, k) => h("button", {
      class: `tbtn today-opt${st.picks[i] === k ? " chosen" : ""}`, type: "button",
      onclick: () => {
        // One you finish in your own words: in the chat, where you write them.
        if (o.draft || /[:…]\s*$/.test(o.send || "")) return todayOpen(s);
        st.picks[i] = k;
        if (qs.every((_, j) => st.picks[j] !== undefined)) send();
        else todayRedraw();
      } }, o.label)), i === qs.length - 1 ? uiButton("Other…", () => todayOpen(s), false, "quiet") : null)));
  return { pill: uiPill(TODAY_PILLS.ask, "ask"), body, actions: [uiPreview(s)] };
}

// Your assistant or an agent, as a messaging app lists a conversation: its
// picture, its name, its last message under it (or that it's typing, or asks
// you something), when it wrote, and how many of its messages you haven't
// read. Asking you, the question and its answers under it, as any card's.
// Never a mission: no Complete, no Done, no Stalled.
function todayAgent(s) {
  const n = s.unread || 0;
  const now = uiPresence(s);
  const ask = todayAsking(s) ? todayAskParts(s) : null;
  const said = String(s.said || "");
  const sub = now ? h("span", { class: `tcard-presence t-${now.tone}` }, now.text)
    : said ? h("span", { class: "tcard-last" }, said) : h("span", { class: "tcard-last none" }, "No messages yet");
  const time = s.said_at ? h("span", { class: `tcard-time${n ? " on" : ""}` }, uiChatTime(s.said_at)) : null;
  return uiCard({ kind: "assistant", hue: todayHue(s.repo), lead: avatar(s, "list"), title: s.assistant_name || s.task || "Assistant",
    sub, pill: time, count: n, id: s.id, open: () => todayOpen(s), unseen: false,
    label: [s.assistant_name || "Assistant", now ? now.text : said ? `said: ${said}` : "", n ? `${n} unread` : ""].filter(Boolean).join(", "),
    body: ask ? ask.body : [], actions: [...(ask ? ask.actions : [uiPreview(s)]), todayAgentBoard(s)] });
}

function todayBlocked(s, { chip = true, lead = null } = {}) {
  return uiCard({ kind: "blocked", hue: todayHue(s.repo), chip: chip ? todayChip(s) : "", title: s.task || "New chat", id: s.id, lead,
    open: () => todayOpen(s), pill: uiPill("Blocked", "late"),
    body: [(s.today || {}).goal ? h("p", { class: "tcard-text muted" }, s.today.goal) : null],
    actions: [uiButton("See why", () => todayOpen(s), true), uiPreview(s)] });
}

// One of your loops: who (or Due), what (a tap shows all of it), when, and
// Done, Chase, Ask or New chat for your assistant. A loop whose line names
// its chat (`(chat <id>)`, written there by your assistant once it started
// one) has Open chat instead of New chat.
function todayLoop(l, v) {
  const sent = (v.today.sent || {})[l.key] || (todayUI.told.has(l.key) ? { action: todayUI.told.get(l.key) } : null);
  const late = l.kind === "due" ? todayDay(l.due) < 0 : l.chase && todayDay(l.chase) <= 0;
  const name = (v.today.assistant || {}).name || "your assistant";
  const when = l.kind === "waiting" ? (l.chase ? `follow up ${todayWhen(l.chase).replace(/^since /, "")}` : l.since ? `since ${todayAgo(l.since)}` : "")
    : l.kind === "due" ? todayWhen(l.due) : "someday";
  const act = async (action, text) => {
    todayUI.told.set(l.key, action);
    todayUI.asking.delete(l.key);
    // A task done is a mission too: celebrated, and on your score.
    const done = action === "done" ? [{ id: `task:${l.key}`, task: l.what }] : null;
    if (done) missionComplete(done, l.what, { task: true });
    todayRedraw();
    try {
      await api("/api/today/loop", { key: l.key, action, text });
      todayUI.askText.delete(l.key);
      toast(action === "done" ? `Told ${name}: done` : action === "chase" ? `${name} drafts the follow-up for you`
          : action === "session" ? `${name} starts a chat for it` : `Sent to ${name}`);
    } catch (e) {
      todayUI.told.delete(l.key);
      if (done) { missionUndo(done); document.querySelectorAll(".mission").forEach((x) => x.remove()); }
      todayRedraw();
      toast(e.message);
    }
  };
  const can = !!v.today.assistant;
  const open = todayUI.expand.has(l.key);
  const chase = l.kind === "waiting";
  const asking = todayUI.asking.get(l.key);
  const session = asking === "session";
  const chat = l.chat && rowOf(l.chat);
  const said = { done: `Sent to ${name}: done`, chase: `${name} drafts the follow-up`, ask: `Sent to ${name}`, session: `${name} starts a chat for it` };
  // Its box focused at once, in the tap itself: on the phone that's what opens the keyboard.
  const ask = (mode) => {
    todayUI.asking.set(l.key, mode);
    todayRedraw();
    const field = [...document.querySelectorAll(`.tcard-ask[data-loop="${CSS.escape(l.key)}"]`)].find((x) => x.offsetParent);      // (the home's, or the board's beside a chat)
    if (field) field.focus({ preventScroll: true });
  };
  // Ask needs words; a new chat's note is optional (your assistant writes its brief from the loop).
  const go = (value) => { if (session || value) act(asking, value); };
  // Its head: who, what (a tap shows all of it). Under it, one line: when (and
  // since), and its buttons: Follow up (your assistant drafts the message to
  // whoever you wait on), Ask (tell your assistant what to do about it), New
  // chat (your assistant starts one just for it) or Open chat, Done.
  const meta = sent ? h("span", { class: "tcard-meta done" }, said[sent.action] || `Sent to ${name}`)
    : h("span", { class: `tcard-meta${late ? " late" : ""}` }, [when, chase && l.since && l.chase ? `asked ${todayAgo(l.since)}` : ""].filter(Boolean).join(" · "));
  const openChat = chat ? h("button", { class: "tbtn loop-chat", type: "button", title: `Open ${chat.task || chat.id}, the chat for it`, onclick: () => todayOpen(chat) }, "Open chat") : null;
  const box = asking ? (() => {
    const field = h("textarea", { class: "tcard-ask", rows: 2, "data-loop": l.key,
                                  placeholder: session ? `Anything for the new chat? (optional: ${name} writes its brief)` : `What should ${name} do about it?`,
                                  oninput: () => todayUI.askText.set(l.key, field.value),
                                  onkeydown: (e) => {
                                    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(field.value.trim()); }
                                    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); todayUI.asking.delete(l.key); todayRedraw(); }
                                  } });
    field.value = todayUI.askText.get(l.key) || "";
    return h("div", { class: "tcard-askbox" }, field, h("div", { class: "tcard-actions" },
      uiButton("Cancel", () => { todayUI.asking.delete(l.key); todayRedraw(); }, false, "quiet"),
      uiButton(session ? "Start a chat for this" : `Send to ${name}`, () => go(field.value.trim()), true)));
  })() : null;
  const card = uiCard({ kind: chase ? "chase" : l.kind === "due" ? "due" : "someday", hue: chase ? todayHue(l.who) : "due", chip: chase ? l.who : "", id: null,
    title: h("span", { class: `tcard-what${open ? " open" : ""}` }, l.what), label: l.what,
    open: () => { if (open) todayUI.expand.delete(l.key); else todayUI.expand.add(l.key); todayRedraw(); },
    body: [box],
    actions: asking ? [] : sent || !can ? [meta, chat ? openChat : null] : [meta,
      chase ? h("button", { class: `tbtn${late ? " primary" : ""}`, type: "button", title: `${name} drafts a message to ${l.who || "them"} for you to send`,
                            onclick: () => act("chase") }, "Follow up") : null,
      h("button", { class: "tbtn", type: "button", title: `Tell ${name} what to do about it`, onclick: () => ask("ask") }, `Ask ${name}…`),
      chat ? openChat : h("button", { class: "tbtn loop-chat", type: "button", title: `${name} starts a chat just for this, with its brief`, onclick: () => ask("session") }, "New chat…"),
      uiButton("Done", () => act("done"), !chase && late, "loop-done")] });
  if (todayLoopDone(v, l)) card.classList.add("loop-told");      // (off your move: tasks.js boardNextYours)
  return card;
}

// A commitment you said is Done, your assistant told (Sent until it ticks
// the line): no longer your move.
function todayLoopDone(v, l) {
  const sent = ((v && v.today && v.today.sent) || {})[l.key];
  return (sent && sent.action === "done") || todayUI.told.get(l.key) === "done";
}

// How long a task has left, in its pill: "Until 3:40 PM", "12 min left"
// (red the last ten), "Under a minute"; one with no time, how old it is.
function todayTaskWhen(t) {
  if (!t.until) return t.at ? { text: autoPast(t.at), tone: "quiet" } : null;
  const left = t.until - Date.now() / 1000;
  if (left < 60) return { text: "Under a minute", tone: "late" };
  if (left < 3600) { const m = Math.floor(left / 60); return { text: `${m} min left`, tone: m < 10 ? "late" : "quiet" }; }
  const at = autoNext(t.until);
  return { text: `Until ${at.replace(/^at /, "")}`, tone: "quiet" };
}

// A chat: its project (chip: not under its project's head), its name, where
// it stands; its goal (and what it last said); for one that's done or
// stalled, Close (and Ask status).
function todayChat(s, kind, { chip = true, lead = null } = {}) {
  const t = s.today || {};
  const main = isAgent(s);        // your assistant or an agent: its name and picture, never to finish
  const quiet = t.at ? Math.floor((Date.now() / 1000 - t.at) / 86400) : 0;
  const told = todayUI.told.get(s.id);
  // Running (its turn over, what it started still at it): not finished yet, whatever its goal block says.
  const running = s.status === "running";
  const merged = !main && s.merged && !running && !todayBusy(s) ? s.merged : null;
  const finished = (t.state === "done" || todayMergedAll(s)) && !running;
  const stalled = kind === "ready" && !todayBusy(s) && t.at && Date.now() / 1000 - t.at > TODAY_STALE;
  const pill = running ? todayRunningPill(s)
    : s.interrupted ? todayInterruptedPill(s)
    // (Not seen yet: its bar says so, ui.css .tcard.unseen; its pill is a seen one's.)
    : merged ? uiPill(uiMergedWords(merged), "done")
    : kind === "fresh" && finished ? uiPill("Done · not merged", "done")
    : kind === "done" ? uiPill("Done · not merged", "done") : kind === "stale" || stalled ? uiPill(`Stalled ${quiet}d`, "warn")
    : kind === "working" || s.status === "working" ? uiPill("Working", "working")
    : main ? uiPill(statusWords(s), "quiet") : t.at ? uiPill(autoPast(t.at), "quiet") : null;
  const said = (boardOn() || kind === "fresh") && !main && s.said ? s.said : "";
  // Done: Review (where to see what it made, from its reply) and Complete.
  const link = (t.links || []).find((l) => !uiPreviews(s).some((p) => p.url === l.url));      // (not its Preview, twice)
  const review = finished && link ? h("a", { class: "tbtn", href: link.url, target: "_blank", rel: "noopener",
    title: link.label || link.url, onclick: (e) => { e.stopPropagation(); if (typeof openLink === "function") { e.preventDefault(); openLink(link.url); } } },
    glyph("next"), link.label && link.label.length <= 24 ? link.label : "Review") : null;
  const complete = finished && !main ? uiButton("Complete mission", () => todayComplete(s), false, "complete") : null;
  const seenBtn = kind === "fresh" && !finished ? uiButton("Seen", () => todaySeen(s), false, "quiet seen") : null;
  return uiCard({ kind: kind === "fresh" ? (finished ? "done" : "fresh") : stalled ? "stale" : kind, hue: todayHue(s.repo), chip: main || !chip ? "" : todayChip(s),
    title: main ? s.assistant_name || s.task : s.task || "New chat",
    lead: main ? avatar(s, "small") : lead, id: s.id, open: () => todayOpen(s), pill,
    body: [!main && t.goal ? h("p", { class: "tcard-text" }, t.goal) : null, said && kind !== "done" ? h("p", { class: "tcard-text muted said" }, said) : null],
    actions: s.interrupted && !main ? [uiPreview(s), told === "resuming" || told === "resumed" ? h("span", { class: "tcard-note" }, told === "resuming" ? "Resuming…" : "Resumed")
                                         : uiButton("Resume", () => todayResume(s), true, "resume")]
      : finished ? [review, uiPreview(s), complete]
      : kind === "fresh" ? [uiPreview(s), seenBtn]
      : kind === "stale" || stalled ? [uiPreview(s), told ? h("span", { class: "tcard-note" }, told === "nudging" ? "Asking…" : "Asked") : uiButton("Ask status", () => todayNudge(s)),
                                       uiButton("Complete mission", () => todayComplete(s), false, "complete")] : [uiPreview(s)] });
}

// Seen without opening it: off Needs you.
function todaySeen(s) {
  todayUI.seen.add(s.id);
  todayRedraw();
  seenNow(s.id);
  setTimeout(() => { todayUI.seen.delete(s.id); }, 30000);
}

// Mission complete: the chat reached its goal. Its card says so, a moment,
// then it closes (as Close does: at once with Undo when nothing would be
// lost, else asked).
async function todayComplete(s) {
  // Your assistant and your agents live on: never completed (none of their
  // cards or heads offers it; a key or a stale page might still ask).
  if (isAgent(rowOf(s.id) || s)) return toast(`${s.assistant_name || "It"} stays: ${s.assistant === "main" ? "your assistant" : "an agent"} isn't closed`);
  // Still running something: asked first (todayClose), not celebrated yet.
  // Only a merge counts: said so in its Undo.
  const said = `${(rowOf(s.id) || s).merged ? "Mission complete" : "Closed, not merged"}: ${s.task || "the chat"}`;
  if ((rowOf(s.id) || s).status === "running") return todayClose(s, said);
  // What closing it would lose, asked now: the server answers while its card celebrates.
  const asked = todayClosing(s);
  asked.catch(() => {});
  // Its card says so a moment, when it's in sight (not from the open chat).
  const card = [...document.querySelectorAll(`.tcard[data-id="${CSS.escape(s.id)}"]`)].find((c) => c.offsetParent);
  if (card) {
    card.classList.add("completing");
    card.append(h("div", { class: "tcard-complete", "aria-hidden": "true" }, h("span", { class: "tick" }, glyph("check")), h("b", {}, (rowOf(s.id) || s).merged ? "Mission complete" : "Closed")));
    await new Promise((r) => setTimeout(r, matchMedia("(prefers-reduced-motion: reduce)").matches ? 150 : 650));
  }
  todayClose(s, said, asked);
}

// ---- mission complete: what closing a chat feels like
//
// The chat reached its goal, and you closed it (or a task's Done): your
// theme's colors burst over your wallpaper, a tick lands, MISSION COMPLETE in
// big letters (DAILY GOAL when it gets you there, ALL CLEAR when nothing else
// needs you or waits to be completed), what it earned (a combo, a record, a
// day more of your streak, a rank, a rescue), how many you've completed today
// against what's still waiting (a bar of blocks), its sound (a step higher for
// each in a combo, unless your chimes are off), and Next mission. A click,
// Esc, or three seconds, and it's gone; Undo is under it the while.
//
// What you've done is the server's (missions_view): the same on the phone and
// the computer. One completed here counts at once (pending), before its Undo
// is over and its close reaches the server. A badge the server says you
// earned has a moment of its own (missionBadge); a fast reply, a flash by the
// score (missionsWatch).

const MISSION_RANKS = [[0, "Cadet"], [10, "Ensign"], [25, "Pilot"], [50, "Lieutenant"], [100, "Commander"],
                       [250, "Captain"], [500, "Admiral"], [1000, "Legend"]];
const missionUI = { flash: null, replies: null, queue: [], merges: null };

// Your missions now: the server's (only merges count, missions_view).
function missionsNow() {
  const m = (app.view && app.view.missions) || {};
  const today = (m.today || []).slice().sort((a, b) => a.at - b.at);
  // A combo: how many in a row, each within its minutes of the one before, up to the last.
  let combo = today.length ? 1 : 0;
  for (let i = today.length - 1; i > 0 && today[i].at - today[i - 1].at <= (m.combo || 900); i--) combo++;
  return { today, n: today.length, streak: m.streak || 0, best: m.best || 0, week: (m.week || [0, 0, 0, 0, 0, 0, 0]).slice(),
           total: m.total || 0, combo, goal: m.goal || 0,
           replies: m.replies || { n: 0, fast: 0, streak: 0, best: 0 }, badges: m.badges || [], fast: m.fast || 120 };
}

// Your rank, by all you've completed: {name, at, next: [at, name] or null}.
function missionRank(total) {
  let i = 0;
  while (i + 1 < MISSION_RANKS.length && total >= MISSION_RANKS[i + 1][0]) i++;
  return { name: MISSION_RANKS[i][1], at: MISSION_RANKS[i][0], next: MISSION_RANKS[i + 1] || null };
}

// Chats stalled (quiet for days, not done): they cool your flame; completing one is a rescue.
function missionIsStalled(s) {
  const t = s.today || {};
  return !isAgent(s) && !s.setup && t.state !== "done" && !todayBusy(s) && !!t.at && Date.now() / 1000 - t.at > TODAY_STALE;
}
function missionStalled(v) {
  return v ? (v.sessions || []).filter((s) => !todayUI.closing.has(s.id) && missionIsStalled(s)) : [];
}

// "42 min", "2 h 5 min", "3 days": how long a chat took, from its start.
function missionTook(sec) {
  if (!sec || sec < 60) return sec ? "under a minute" : "";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min`;
  if (min < 48 * 60) return `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
  return `${Math.round(min / 1440)} days`;
}

const missionOrdinal = (k) => `${k}${k % 100 >= 11 && k % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][k % 10] || "th"}`;

// Undone (its Undo, or its close failed): not completed after all (its merges count either way).
function missionUndo() {
  todayRedraw();
}

// The desktop player keeps each URL for the life of the app (sound.rs).
const MISSION_SOUND = "/sound/mission?v=2";

// Its sound: rate, higher for a combo (a whole tone a step, up to an octave).
function missionSound(rate = 1) {
  if ((app.view || {}).sound === "off") return;
  playSound(MISSION_SOUND, { rate, volume: 0.8 });
}

// Its sound fetched and decoded after your first tap or key, off it (into
// app.js sounds.buffers, where playSound looks): the first mission's chime
// on time, not after its 100 KB came. Decoded offline: a buffer plays in any
// context, and no audio is started here (the page's own starts at its first sound).
function missionSoundWarm() {
  for (const ev of ["pointerdown", "keydown"]) removeEventListener(ev, missionSoundWarm, true);
  const src = MISSION_SOUND;
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if ((app.view || {}).sound === "off" || !Offline || typeof sounds === "undefined" || sounds.buffers.has(src)) return;
  // The desktop app plays them itself here (its page can't: sound.rs): nothing to decode.
  if (window.amarchyDesktopMedia && !window.amarchyDesktopMedia.sounds) return;
  setTimeout(async () => {
    try {
      const res = await fetch(src);
      if (!res.ok) return;
      const data = await res.arrayBuffer();
      const ctx = new Offline(1, 1, 44100);
      const buf = await new Promise((ok, no) => { const p = ctx.decodeAudioData(data, ok, no); if (p && p.catch) p.catch(no); });
      if (!sounds.buffers.has(src)) sounds.buffers.set(src, buf);
    } catch (e) { /* played as before: fetched at its first time */ }
  }, 0);
}
for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, missionSoundWarm, { capture: true, passive: true });

// The moment itself, over everything: confetti (bits of it, flying far),
// a mark, the kicker in big letters, a title, pills, a line under them, a
// button. Gone on a click, Esc, or after stay ms.
function missionMoment({ cls = "", mark = "check", kicker, title, earned = [], extra = null, stats = "", next = "Keep going →", go = null, bits = 90, far = 42, stay = 3400 }) {
  document.querySelectorAll(".mission").forEach((x) => x.remove());
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const burst = uiBurst({ bits, far });      // (ui.js: none when the system asks for less motion)
  const done = () => { el.remove(); if (go) go(calm); missionNextBadge(); };
  const nextBtn = h("button", { class: "tbtn primary mission-next", type: "button", onclick: (e) => { e.stopPropagation(); done(); } }, next);
  const el = h("div", { class: `mission${cls ? ` ${cls}` : ""}`, role: "status", "aria-live": "polite", onclick: () => { el.remove(); missionNextBadge(); } }, burst,
    h("div", { class: "mission-card" },
      h("div", { class: "mission-tick" }, glyph(mark)),
      h("div", { class: "mission-kicker" }, kicker),
      h("div", { class: "mission-title" }, title),
      earned.length ? h("div", { class: "mission-earned" }, ...earned) : null,
      extra,
      stats ? h("div", { class: "mission-stats" }, stats) : null,
      nextBtn));
  const esc = (e) => { if (e.key === "Escape" && el.isConnected) { e.preventDefault(); e.stopPropagation(); el.remove(); missionNextBadge(); } };
  window.addEventListener("keydown", esc, true);
  document.body.append(el);
  if (app.desk) nextBtn.focus({ preventScroll: true });
  stay = (calm ? stay - 1000 : stay) + earned.length * 400;
  setTimeout(() => { if (!el.isConnected) return; el.classList.add("leaving"); setTimeout(() => { if (el.isConnected) { el.remove(); missionNextBadge(); } }, 400); }, stay);
  setTimeout(() => window.removeEventListener("keydown", esc, true), stay + 600);
  return el;
}

// ss: what was completed (chats' rows, or a task as {id: "task:<key>", task}); title: what to call them.
// Only merges count (they're on your score as they happen): a merged chat
// completed is a mission complete, its moment with your day's merges; one
// closed without a merge, and a task done, only a quiet one saying it doesn't count.
function missionComplete(ss, title, { task = false } = {}) {
  const m = missionsNow();
  const rows = ss.map((s) => rowOf(s.id) || s);
  const merged = task ? [] : rows.filter((s) => s.merged);
  const left = app.view ? Math.max(0, todayCount(app.view)) : 0;
  // Done ones still to complete count too: all clear is nothing needs you and nothing's left to complete.
  const gone = new Set(ss.map((s) => s.id));
  const more = app.view ? todayParts(app.view).done.filter((s) => !gone.has(s.id) && !isAgent(s)).length : 0;
  const clear = !task && left === 0 && more === 0;
  if (clear) api("/api/missions/clear").catch(() => {});
  const after = left ? `${left} still need${left === 1 ? "s" : ""} you` : more ? `${more} more to complete` : "nothing else needs you";
  if (!merged.length) {
    if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* not here */ }
    missionMoment({ cls: "unmerged", kicker: task ? "Commitment kept" : "Closed", title, bits: 0, stay: 2200,
      stats: [task ? "Commitments don't count: only merges do" : ss.length > 1 ? "Not merged: they don't count" : "Not merged: it doesn't count", after].join(" · "),
      next: left || more ? "Next mission →" : "Keep going →" });
    return todayRedraw();
  }
  const goal = m.goal && m.n >= m.goal;
  missionSound(2 ** (Math.min(Math.max(m.combo, 1) - 1, 6) * 2 / 12));
  if (navigator.vibrate) try { navigator.vibrate(m.combo > 1 || clear || goal ? [30, 40, 30] : 30); } catch (e) { /* not here */ }
  // What your merges today earned, each a pill: a combo, a record, the goal, the streak's day, your rank.
  const earned = [];
  if (m.combo > 1) earned.push(uiPill(`Combo ×${m.combo}`, "ask"));
  if (m.best && m.n > m.best) earned.push(uiPill(`Record · ${m.n}`, "done"));
  if (goal) earned.push(uiPill(`Goal ${m.n}/${m.goal}`, "done"));
  if (m.streak > 1) earned.push(uiPill(`Day ${m.streak} streak`, "warn"));
  earned.push(uiPill(missionRank(m.total).name, "accent"));
  const blocks = Math.min(14, Math.max(m.n + left, m.goal || 0));
  const bar = h("div", { class: "mission-bar", "aria-hidden": "true" },
    ...Array.from({ length: blocks }, (_, i) => h("span", { class: `${i < Math.min(m.n, blocks) ? "on" : ""}${m.goal && i === m.goal - 1 ? " goal" : ""}` })));
  const one = merged.length === 1 ? merged[0] : null;
  const took = one && one.created && one.merged.at ? missionTook(Math.max(0, one.merged.at - one.created)) : "";
  missionMoment({
    cls: [clear ? "clear" : "", m.combo > 1 ? "combo" : "", goal ? "goal" : ""].filter(Boolean).join(" "),
    kicker: clear ? "All clear" : "Mission complete", title, earned, extra: bar,
    stats: [`${m.n} merged today`, took ? `merged ${took} in` : "", after].filter(Boolean).join(" · "),
    next: left || more ? "Next mission →" : "Keep going →",
    go: (calm) => {
      const yours = typeof boardNextYours === "function" ? boardNextYours() : null;
      const next = (yours && yours.querySelector(".today-go"))
        || document.querySelector(".today:not([hidden]) .tcard.k-done .tbtn.complete");
      if (next) { next.focus({ preventScroll: true }); uiReveal(next, { block: "center", smooth: !calm }); }
    },
    bits: clear || goal ? 160 : Math.min(150, 90 + (m.combo - 1) * 15), far: clear || goal ? 60 : 42,
  });
  todayRedraw();
}

// A merge just seen (missionsWatch): a flash by your score, its chime; the
// one that reaches your daily goal, a moment of its own.
function missionMerged(fresh, m) {
  const x = fresh[fresh.length - 1];
  const goal = m.goal && m.n >= m.goal && m.n - fresh.length < m.goal;
  missionSound(2 ** (Math.min(Math.max(m.combo, 1) - 1, 6) * 2 / 12));
  if (goal) {
    return missionMoment({ cls: "goal", kicker: "Daily goal", title: x.task || "Merged",
      earned: [uiPill(`Goal ${m.n}/${m.goal}`, "done"), m.streak > 1 ? uiPill(`Day ${m.streak} streak`, "warn") : null].filter(Boolean),
      stats: `${m.n} merged today`, bits: 160, far: 60 });
  }
  missionUI.flash = { text: fresh.length > 1 ? `${fresh.length} merged` : m.combo > 1 ? `Merged · combo ×${m.combo}` : "Merged ✓", until: Date.now() + 3200 };
  todayRedraw();
  setTimeout(() => { if (missionUI.flash && missionUI.flash.until <= Date.now()) { missionUI.flash = null; todayRedraw(); } }, 3300);
}

// A badge earned: its own moment, once (on each device that's open then; a
// mission's moment first, if one is up).
function missionBadge(b) {
  missionSound(1.5);
  missionMoment({ cls: "badge", mark: "medal", kicker: "Badge unlocked", title: b.name, stats: b.about, bits: 120, far: 50 });
}

function missionNextBadge() {
  if (document.querySelector(".mission")) return;
  const b = missionUI.queue.shift();
  if (b) setTimeout(() => (document.querySelector(".mission") ? missionUI.queue.unshift(b) : missionBadge(b)), 300);
}

// The list changed (app.js): a badge just earned has its moment; a fast
// reply (your replies' fast count up), a flash by the score.
function missionsWatch() {
  const m = app.view && app.view.missions;
  if (!m) return;
  const now = Date.now() / 1000;
  let shown;
  try { shown = new Set(JSON.parse(store.get("badges-shown") || "[]")); } catch (e) { shown = new Set(); }
  const fresh = (m.badges || []).filter((b) => b.at && now - b.at < 300 && !shown.has(`${b.key}:${b.at}`));
  if (fresh.length) {
    fresh.forEach((b) => { shown.add(`${b.key}:${b.at}`); missionUI.queue.push(b); });
    store.set("badges-shown", JSON.stringify([...shown]));
    missionNextBadge();
  }
  const r = m.replies || {};
  if (missionUI.replies && r.fast > missionUI.replies.fast) {
    missionUI.flash = { text: r.streak > 1 ? `Fast reply ×${r.streak}` : "Fast reply", until: Date.now() + 2600 };
    todayRedraw();
    setTimeout(() => { if (missionUI.flash && missionUI.flash.until <= Date.now()) { missionUI.flash = null; todayRedraw(); } }, 2700);
  }
  missionUI.replies = r;
  // A merge new since the last look (not those there when the page opened).
  const keys = (m.today || []).map((x) => `${x.id}:${x.at}`);
  if (missionUI.merges) {
    const fresh = (m.today || []).filter((x) => !missionUI.merges.has(`${x.id}:${x.at}`) && now - x.at < 900);
    if (fresh.length) missionMerged(fresh, missionsNow());
  }
  missionUI.merges = new Set(keys);
}

// Your score, by the summary: the streak's flame, today's missions (to your
// goal); a tap opens Your missions.
function missionScore() {
  const m = missionsNow();
  const risk = m.streak > 0 && !m.n;
  const cool = missionStalled(app.view).length;
  const title = [risk ? `Merge one today to keep your ${m.streak}-day streak` : m.streak ? `${m.streak}-day streak` : "",
                 m.goal ? `${m.n} of ${m.goal} merged today` : `${m.n} merged today`,
                 cool ? `${cool} stalled chat${cool === 1 ? "" : "s"} cool${cool === 1 ? "s" : ""} your flame` : ""].filter(Boolean).join(" · ");
  const flash = missionUI.flash && missionUI.flash.until > Date.now() ? missionUI.flash.text : "";
  return uiScore({ streak: m.streak, today: m.n, goal: m.goal, risk, cool: !!cool, flash, title,
                   act: (e) => { e.stopPropagation(); missionsSheet(); } });
}

// Your missions: your rank and how far to the next; today (to your goal),
// the streak, the best day, all of them; the week in bars; your goal; your
// replies; your badges; what you completed today, and how long each took.
function missionsSheet() {
  const m = missionsNow();
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return { n: m.week[i] || 0, label: i === 6 ? "Today" : d.toLocaleDateString([], { weekday: "short" }) };
  });
  const record = m.best && m.n > m.best;
  const meta = m.streak && !m.n ? `Merge one today to keep your ${m.streak}-day streak`
    : record ? "Your best day yet" : m.goal && m.n >= m.goal ? "Daily goal reached" : m.n ? `${m.n} merged today` : "Only merges count: merge one to start your streak";
  const rank = missionRank(m.total);
  const r = m.replies;
  const earned = m.badges.filter((b) => b.at).length;
  const list = m.today.slice().reverse().map((x) => h("li", { class: "missions-row" },
    h("span", { class: `tcard-chip ph-${todayHue(x.repo)}` }, projectName(x.repo || "")),
    h("span", { class: "missions-task" }, x.task || "A chat"),
    x.url ? h("a", { class: "missions-pr", href: x.url, target: "_blank", rel: "noopener",
                     onclick: (e) => { if (typeof openLink === "function") { e.preventDefault(); openLink(x.url); } } }, "PR") : null,
    h("span", { class: "missions-when" }, [missionTook(x.took), new Date(x.at * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })].filter(Boolean).join(" · "))));
  const setGoal = async (g) => {
    try { await api("/api/missions/goal", { goal: g }); } catch (e) { return toast(e.message); }
    if (app.view && app.view.missions) app.view.missions = { ...app.view.missions, goal: g };
    todayRedraw();
    missionsSheet();
  };
  sheet({ key: "missions" }, sheetHead("Your missions", meta), h("div", { class: "missions-body" },
    uiProgress({ label: rank.name, value: m.total - rank.at, max: rank.next ? rank.next[0] - rank.at : 1,
                 note: rank.next ? `${rank.next[0] - m.total} to ${rank.next[1]}` : "the top rank" }),
    uiTiles([{ n: m.goal ? `${m.n}/${m.goal}` : m.n, label: "today", on: record || (m.goal && m.n >= m.goal) },
             { n: m.streak, label: m.streak === 1 ? "day streak" : "days streak" },
             { n: m.best, label: "best day" }, { n: m.total, label: "merged in all" }]),
    uiChart(days),
    uiStepper({ label: "Daily goal", value: m.goal, min: 0, max: 50, show: (g) => (g ? String(g) : "None"), set: setGoal }),
    uiSection("missions-replies", "Replies today", { count: r.n },
      uiTiles([{ n: r.fast, label: `fast (within ${Math.round(m.fast / 60)} min)` }, { n: r.streak, label: "fast in a row" }, { n: r.best, label: "best run" }])),
    uiSection("missions-badges", "Badges", { count: `${earned}/${m.badges.length}` },
      uiBadges(m.badges.map((b) => ({ name: b.name, about: b.about, on: !!b.at,
                                      when: b.at ? `Earned ${new Date(b.at * 1000).toLocaleDateString([], { day: "numeric", month: "short" })}` : "" })))),
    list.length ? uiSection("missions-done", "Merged today", { count: list.length }, h("ol", { class: "missions-list" }, ...list)) : null,
    ((app.view && app.view.archived && app.view.archived.count) || 0) > 0
      ? h("div", { class: "missions-archived-row" },
          uiButton(`Browse ${app.view.archived.count} archived mission${app.view.archived.count === 1 ? "" : "s"} →`, () => {
            closeSheets();
            if (typeof boardTab === "function") boardTab("projects");
            uiState.open.set("archived", true);
            archiveLoad();
            todayRedraw();
            requestAnimationFrame(() => {
              const sec = document.querySelector(".today-archived");
              if (sec) uiReveal(sec, { scroller: typeof board !== "undefined" ? board.scroll : null, block: "start", smooth: true });
            });
          }, false, "quiet"))
      : null));
}

// ---- archived missions (kept 30 days, read-only browse + revive)

const archiveUI = {
  items: null,          // loaded list from /api/archive (normalized keys)
  sig: null,            // server's archived.sig when items were loaded
  loading: false,
  error: "",
  limit: 25,
  version: 0,
  reviving: new Set(),  // ids being revived right now
};

function archiveDaysLeft(a) {
  const left = (a.expires_at || 0) - Date.now() / 1000;
  if (left <= 0) return "expires soon";
  const days = Math.ceil(left / 86400);
  return days <= 1 ? "expires today" : `${days}d left`;
}

function archiveWhen(a) {
  if (!a.archived_at) return "Archived";
  const sec = Math.max(0, Date.now() / 1000 - a.archived_at);
  if (sec < 3600) return `Archived ${Math.max(1, Math.round(sec / 60))}m ago`;
  if (sec < 86400) return `Archived ${Math.round(sec / 3600)}h ago`;
  const d = Math.round(sec / 86400);
  return d === 1 ? "Archived yesterday" : `Archived ${d}d ago`;
}

function archiveFind(id) {
  const k = normKey(id);
  if (archiveUI.items) {
    const hit = archiveUI.items.find((x) => x.id === k);
    if (hit) return hit;
  }
  if (typeof board !== "undefined" && board.found && Array.isArray(board.found.archived)) {
    const hit = board.found.archived.find((x) => x.id === k);
    if (hit) return hit;
  }
  return null;
}

async function archiveLoad(force = false) {
  const sig = (app.view && app.view.archived && app.view.archived.sig) || "";
  if (archiveUI.loading) return;
  if (!force && archiveUI.items !== null && archiveUI.sig === sig && !archiveUI.error) return;
  archiveUI.loading = true;
  archiveUI.error = "";
  archiveUI.version++;
  todayRedraw();
  try {
    const res = await fetch("/api/archive", { headers: { Accept: "application/json" } });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || "Amarchy didn't answer");
    archiveUI.items = (d.archived || []).map((x) => rowIn(x));
    archiveUI.sig = (app.view && app.view.archived && app.view.archived.sig) || sig;
  } catch (e) {
    archiveUI.error = e instanceof TypeError ? "Can't reach Amarchy" : e.message;
  }
  archiveUI.loading = false;
  archiveUI.version++;
  todayRedraw();
}

function archiveOpen(a) {
  const id = typeof a === "string" ? a : a.id;
  if (typeof boardSelectId === "function") boardSelectId(id);
  go(`#/a/${encodeURIComponent(id)}`);
}

function archiveRedrawOpen(id) {
  if (app.desk && typeof desk !== "undefined" && desk.archived === id) {
    deskHead();
    if (desk.chat) desk.chat.renderDock();
  }
  if (!app.desk && app.archive && app.archive.id === id) {
    app.archive.renderHeader();
    if (app.archive.chat) app.archive.chat.renderDock();
  }
}

async function archiveRevive(a) {
  const id = typeof a === "string" ? a : a.id;
  if (archiveUI.reviving.has(id)) return;
  archiveUI.reviving.add(id);
  archiveUI.version++;
  archiveRedrawOpen(id);
  todayRedraw();
  try {
    await api(archivePath(id, "/revive"), {});
    if (archiveUI.items) archiveUI.items = archiveUI.items.filter((x) => x.id !== id);
    if (typeof board !== "undefined" && board.found && Array.isArray(board.found.archived)) {
      board.found.archived = board.found.archived.filter((x) => x.id !== id);
    }
    archiveUI.version++;
    const label = (typeof a === "object" && (a.task || a.name)) || id;
    toast(`Revived: ${label}`);
    if (rowOf(id)) {
      archiveUI.reviving.delete(id);
      if (typeof boardOpen === "function") boardOpen(id);
      else go(`#/s/${encodeURIComponent(id)}`);
    } else if (!app.desk) {
      archiveUI.reviving.delete(id);
      go(`#/s/${encodeURIComponent(id)}`);
    } else {
      board.waitFor = id;
      setTimeout(() => {
        if (archiveUI.reviving.has(id)) {
          archiveUI.reviving.delete(id);
          archiveUI.version++;
          archiveRedrawOpen(id);
          todayRedraw();
        }
      }, 6000);
    }
  } catch (e) {
    archiveUI.reviving.delete(id);
    archiveUI.version++;
    archiveRedrawOpen(id);
    todayRedraw();
    toast(e instanceof TypeError ? "Can't reach Amarchy" : e.message);
  }
}

function archivedCard(a, words = null) {
  const reviving = archiveUI.reviving.has(a.id);
  const name = a.task || a.name || a.id;
  const meta = [archiveWhen(a), archiveDaysLeft(a), a.has_branch ? "Branch kept" : ""].filter(Boolean).join(" · ");
  const reviveBtn = uiButton(reviving ? "Reviving…" : "Revive", () => archiveRevive(a), false, "primary");
  reviveBtn.disabled = reviving;
  const body = [
    h("p", { class: "tcard-text muted" }, meta),
    a.said ? h("p", { class: "tcard-text" }, words ? h("span", { html: lit(cut(a.said, 160), words) }) : cut(a.said, 160)) : null,
  ];
  const card = uiCard({
    kind: "archived",
    hue: todayHue(a.repo),
    chip: projectName(a.repo || ""),
    id: a.id,
    title: words ? h("span", { class: "task", html: lit(name, words) }) : name,
    pill: uiPill(a.merged ? "Merged ✓" : "Closed", a.merged ? "done" : "quiet"),
    where: uiMachine(a),
    open: () => archiveOpen(a),
    body,
    actions: [reviveBtn],
  });
  card.todayData = JSON.stringify(["archived", a.id, a.task, a.repo, a.archived_at, a.merged, a.has_branch, a.said, reviving, words || null]);
  return card;
}

function homeArchivedSection(v, onProject = "") {
  const info = (v && v.archived) || {};
  const count = onProject ? ((info.by_repo && info.by_repo[onProject]) || 0) : (info.count || 0);
  if (!count) return null;
  const isOpen = !!uiState.open.get("archived");
  const days = info.days || 30;
  // Refresh automatically when unfolded and the server's archive stamp changed.
  if (isOpen && !archiveUI.loading && !archiveUI.error && (archiveUI.items === null || archiveUI.sig !== (info.sig || ""))) {
    queueMicrotask(() => archiveLoad());
  }
  let kids = [];
  if (isOpen) {
    if (archiveUI.error) {
      kids = [h("div", { class: "today-clear archived-note" },
        h("span", {}, archiveUI.error),
        uiButton("Try again", () => archiveLoad(true), false, "quiet"))];
    } else if (archiveUI.items === null) {
      kids = [h("p", { class: "today-clear archived-note" }, "Loading archived missions…")];
    } else {
      const shown = onProject ? archiveUI.items.filter((a) => a.repo === onProject) : archiveUI.items;
      const slice = shown.slice(0, archiveUI.limit);
      kids = slice.map((a) => archivedCard(a));
      if (shown.length > slice.length) {
        const left = shown.length - slice.length;
        const more = h("button", { class: "tbtn today-more", type: "button",
          onclick: () => { archiveUI.limit += 25; archiveUI.version++; todayRedraw(); } },
          `Show ${Math.min(25, left)} more (${left} left)`);
        more.todayData = JSON.stringify(["arch-more", left]);
        kids.push(more);
      } else if (!shown.length) {
        kids = [h("p", { class: "today-clear archived-note" }, "No archived missions here.")];
      }
    }
  } else {
    kids = [h("p", { class: "today-clear archived-note" }, "Open to browse archived missions.")];
  }
  return uiSection("archived", "Archived", {
    count, fold: false,
    extra: uiPill(`${days}d`, "quiet"),
    onToggle: (open) => { if (open) archiveLoad(); todayRedraw(); },
  }, kids);
}

// The home, as nodes (todayFill): the tab, Agents or Projects (only); a
// board open (#/b/<board>), that board in its place. board: each chat a
// ticket (tasks.js).
function todayNodes({ board = false, only = "agents" } = {}) {
  const v = app.view;
  if (!v) return [h("div", { class: "empty" }, app.failed || "Connecting…")];
  if (typeof boardsUI !== "undefined" && boardsUI.open) return boardsOpenNodes(v, boardsUI.open);
  const p = todayParts(v);
  const needing = (s) => p.asks.includes(s) || p.blocked.includes(s) || p.fresh.includes(s);
  // Each card with what it shows of its chat (todayRowKey): drawn again,
  // the same one is kept (todayPatch). A ticket that's your move says so
  // (yours: the next one lit once you've answered one, tasks.js boardSent).
  const tk = (draw, ...more) => (s) => {
    const n = board ? boardTicket(s, draw(s, ...more), needing(s)) : draw(s, ...more);
    n.todayData = todayRowKey(s);
    return n;
  };
  const home = {
    v, p, tk, needing,
    // A chat's card, wherever it stands (opts: chip, its project named on it; lead, the agent whose mission it is).
    card: (s, opts = {}) => (p.asks.includes(s) ? tk(todayAsk, opts)(s) : p.blocked.includes(s) ? tk(todayBlocked, opts)(s)
      : tk(todayChat, p.fresh.includes(s) ? "fresh" : p.done.includes(s) ? "done" : p.working.includes(s) ? "working" : "ready", opts)(s)),
    chats: (v.sessions || []).filter((s) => !s.setup && !todayUI.closing.has(s.id)),
  };
  const projects = only === "projects";
  // (Your score is on the bar, what needs you counted on its tab and on Now: tasks.js modeButtons.)
  const nodes = [];
  // Notifications don't reach this device (app.js pushNotice): said above it all.
  if (typeof pushNotice === "function") nodes.push(pushNotice());
  nodes.push(h("div", { class: "home" }, projects ? homeProjectsPart(home) : homeAgentsPart(home)));
  return nodes.filter(Boolean);
}

// Agents: every agent of yours on top (your assistant first, then the
// others in the order you made them), each its row (its picture, its last
// message, what it asks you with its answers, and Board: how many of its
// cards wait on you, its chat opened with its board beside it), so you write
// to it in a tap. Under them, Waiting on you: the latest of what they need
// from you, a line each (who, what, on which board); a tap opens its board
// beside its chat, where you work on it.
function homeAgentsPart(home) {
  const { v, p, tk } = home;
  const crew = [p.main, ...p.agents].filter(Boolean);
  if (!crew.length) {
    return h("div", { class: "home-part today-home-agents" }, h("div", { class: "today-clear home-none" },
      h("span", {}, "No agents yet: a chat that lives on, with a job."), uiButton("New agent…", () => newAgentSheet(), false, "quiet")));
  }
  return h("div", { class: "home-part today-home-agents" },
    h("div", { class: "home-agents" }, ...crew.map((a) => tk(todayAgent)(a))),
    homeWaiting(v, p, crew));
}

// Waiting on you: what your agents need from you next, a line each, agent
// by agent: the next cards of yours on each of its boards (in their board's
// order: the one going soonest, then as they came), your commitments due
// now and whom to chase (your assistant's, the longest overdue first); the
// first few, then "N more". Its count is all of it (the boards have more
// than their first few: its agent's Board shows them).
function homeWaiting(v, p, crew) {
  const rows = [];
  let all = 0;
  for (const a of crew) {
    for (const b of boardsOf(a)) {
      if (b.loops) {
        const due = b.columns[0].loops.filter((x) => !todayLoopDone(v, x));
        all += due.length;
        rows.push(...due.map((l) => homeWaitingLoop(a, l)));
        continue;
      }
      const mine = (b.cards || []).filter(boardsShown), yours = boardsYours(b);
      all += yours;
      rows.push(...mine.map((c) => homeWaitingCard(a, b, c)));
      // (The list has a board's first few: the rest, a tap away on it.)
      if (yours > mine.length) {
        const more = h("button", { class: "tbtn quiet bsec-more", type: "button", onclick: () => todayOpenBoard(a) },
          `${yours - mine.length} more on ${b.title}`, glyph("next"));
        more.todayData = JSON.stringify(["more", a.id, b.key, yours - mine.length]);
        rows.push(more);
      }
    }
  }
  return uiSection("waiting", "Waiting on you", { count: all }, todayFirst("waiting", rows, HOME_WAITING));
}

// A card of yours, as a line: its agent's picture, its title, its board
// (and its column, where you have two), how long it has left or how old it
// is; a tap, its agent's chat with the board beside it.
function homeWaitingCard(a, b, c) {
  const when = todayTaskWhen(c);
  const where = [b.title, (b.columns || []).filter((x) => x.yours).length > 1 ? c.column : ""].filter(Boolean).join(" · ");
  const node = uiCard({ kind: "waiting", hue: todayHue(a.repo), lead: avatar(a, "small"), title: c.title || "A card", sub: where,
    pill: when ? uiPill(when.text, when.tone) : null, id: null, unseen: !!c.answered, label: `${a.assistant_name}: ${c.title}, on ${b.title}`,
    open: () => todayOpenBoard(a) });
  node.dataset.card = c.id;
  node.todayData = JSON.stringify(["waiting", a.id, a.picture, b.key, c.id, c.title, where, when, c.answered]);
  return node;
}

// A commitment of yours, as a line: whom (or what's due), what, when; a
// tap, your assistant's chat with your commitments beside it.
function homeWaitingLoop(a, l) {
  const late = l.kind === "due" ? todayDay(l.due) < 0 : l.chase && todayDay(l.chase) <= 0;
  const when = l.kind === "waiting" ? (l.chase ? `follow up ${todayWhen(l.chase).replace(/^since /, "")}` : "") : l.kind === "due" ? todayWhen(l.due) : "";
  const node = uiCard({ kind: "waiting", hue: todayHue(a.repo), lead: avatar(a, "small"), title: l.what, sub: l.who || "Commitments",
    pill: when ? uiPill(when, late ? "late" : "quiet") : null, id: null, unseen: false, label: `${l.who ? `${l.who}: ` : ""}${l.what}, ${when}`,
    open: () => todayOpenBoard(a) });
  node.todayData = JSON.stringify(["loop", a.id, a.picture, l, when]);
  return node;
}

// An agent's chat with its board beside it: on a computer the side panel's
// Board, open; on the phone Chat | Board (app.js SessionView).
function todayOpenBoard(a) {
  if (app.desk) {
    boardOpen(a.id);
    if (typeof deskHasBoard === "function" && deskHasBoard() && sideTab() !== "board") sideToggle("board", true);
    return;
  }
  boardsUI.fromBoard = a.id;
  boardOpen(a.id);
}

// An agent's Board on its row, while its cards wait on you (and your
// commitments due, your assistant's): how many; a tap, its chat with them
// beside it. Nothing waiting: none (its row as a messaging app's; Board is
// on its chat's bar).
function todayAgentBoard(a) {
  const bs = boardsOf(a);
  const n = bs.reduce((x, b) => x + (b.loops ? b.columns[0].loops.filter((l) => !todayLoopDone(app.view, l)).length : boardsYours(b)), 0);
  if (!n) return null;
  return h("button", { class: "tbtn agent-board yours", type: "button", title: `${a.assistant_name || "Its"} board${bs.length > 1 ? "s" : ""}, beside its chat`,
                       onclick: () => todayOpenBoard(a) },
    glyph("board"), h("span", {}, bs.length > 1 ? "Boards" : "Board"), h("span", { class: "tab-count" }, String(n)));
}

// Projects: your chats (an agent's mission too, its agent's face on its
// card), as they always were: At work on top, folded, with how many (what's
// working, what's running), so what you can act on starts right under it;
// then Now and For later, as you put them (todaySort: pinned first, then
// the one you last wrote to). Done working, a chat is back in its place
// there; one put for later that has something new for you is in Now until
// you see it. What waits on you is counted on the tab, and lit on its card.
function homeProjectsPart(home) {
  const { v, p } = home;
  const all = todaySort(v, home.chats.filter((s) => !isAgent(s)));
  if (!all.length) {
    const arch = homeArchivedSection(v);
    return h("div", { class: "home-part today-home-projects" },
      h("div", { class: "today-clear home-none" }, h("span", {}, "No chats now."),
        uiButton("New chat", () => boardNew(), false, "quiet")),
      arch);
  }
  // One project's chats only, when you picked one over them (projectsFilter).
  const on = projectsShown(all);
  const ss = on ? all.filter((s) => s.repo === on) : all;
  const card = (s) => { const o = homeOwner(s); return home.card(s, { lead: o && rowOf(o) ? avatar(rowOf(o), "tiny") : null }); };
  const later = (s) => s.priority === "low" && !p.fresh.includes(s);
  const working = ss.filter((s) => p.working.includes(s));
  const free = ss.filter((s) => !p.working.includes(s));
  const now = free.filter((s) => !later(s)), put = free.filter(later), waiting = put.filter(home.needing).length;
  const runs = working.filter((s) => s.status === "running").length, works = working.length - runs;
  const nodes = [uiSection("working", "At work", { count: working.length, fold: false,
    extra: working.length ? uiPill([works ? `${works} working` : "", runs ? `${runs} running` : ""].filter(Boolean).join(" · "), works ? "working" : "running") : null },
    working.map(card))];
  nodes.push(uiSection("now", "Now", { count: now.length, extra: todayAll(now.filter((s) => p.done.includes(s))) }, now.map(card)));
  if (!now.length && put.length) nodes.push(h("p", { class: "today-clear" }, "Nothing in Now. Bring one back from For later."));
  // Folded, what waits in it counted on its head.
  nodes.push(uiSection("forlater", "For later", { count: put.length, fold: false,
    extra: waiting ? uiPill(`${waiting} need${waiting === 1 ? "s" : ""} you`, "ask") : null }, put.map(card)));
  nodes.push(homeArchivedSection(v, on));
  return h("div", { class: "home-part today-home-projects" }, ...nodes);
}

// ---- Projects, one project at a time
//
// On the bar, right of the search, while Projects is on and its chats are
// in two projects or more: All projects ▾ (All on a phone). A tap opens
// them under it: All projects, then each project that has a chat there (in
// your order: amarchy projects; its color's dot, how many chats, how many
// wait on you). A project picked, its name is on the button, lit, and
// Projects shows only its chats (At work, Now and For later as ever); New
// chat from there starts in it. All projects shows every one again. The tab
// still counts every project's, so one that needs you elsewhere still
// shows. Kept on this device; a project with no chat left shows them all.

// The projects with a chat on Projects, in your order (the rest after, by name).
function projectsOf(ss) {
  const have = new Set(ss.map((s) => s.repo).filter(Boolean));
  const order = ((app.view && app.view.projects) || []).map((x) => x.name).filter((n) => have.has(n));
  return [...order, ...[...have].filter((n) => !order.includes(n)).sort()];
}

// The project Projects shows ("": all of them), of these chats.
function projectsShown(ss) {
  if (todayUI.project === null) todayUI.project = store.get("home-project") || "";
  const ps = projectsOf(ss);
  return ps.length > 1 && ps.includes(todayUI.project) ? todayUI.project : "";
}

// Projects' chats, as the home has them (not your agents, nor one being set up or closed).
function projectsChats() {
  return app.view ? (app.view.sessions || []).filter((s) => !s.setup && !isAgent(s) && !todayUI.closing.has(s.id)) : [];
}

// Projects shows that project only ("": all), kept on this device.
function projectsPick(name) {
  if (name === todayUI.project) return;
  todayUI.project = name;
  store.set("home-project", name);
  if (typeof board !== "undefined" && board.scroll) board.scroll.scrollTop = 0;
  todayRedraw();
}

// The bar's dropdown (tasks.js modeButtons): null but on Projects, with
// its chats in two projects or more.
function projectsPickButton() {
  if (typeof board === "undefined" || board.tab !== "projects" || board.composing || !app.view) return null;
  const ss = projectsChats();
  const ps = projectsOf(ss);
  if (ps.length < 2) return null;
  const on = projectsShown(ss);
  const parts = todayParts(app.view);
  const needs = (s) => [...parts.asks, ...parts.blocked, ...parts.fresh].includes(s) && !uiMachineOff(s);      // (as the tab counts: todayCount)
  const words = (list) => {
    const n = list.filter(needs).length;
    return [`${list.length} chat${list.length === 1 ? "" : "s"}`, n ? `${n} need${n === 1 ? "s" : ""} you` : ""].filter(Boolean).join(" · ");
  };
  return uiFilterPick({ key: "home-project", on, all: "All projects", short: "All", label: on ? projectName(on) : "All projects",
    hue: on ? todayHue(on) : null, title: on ? `Only ${projectName(on)}'s chats: pick another, or all` : "Show one project's chats only",
    allDetail: () => words(projectsChats()),
    items: () => { const now = projectsChats(); return projectsOf(now).map((name) => ({ key: name, label: projectName(name), hue: todayHue(name),
                                                                                     detail: words(now.filter((s) => s.repo === name)) })); },
    pick: projectsPick });
}

// The project New chat starts in: the one Projects shows, if one ("" none).
function projectsNewIn() {
  if (typeof board === "undefined" || board.tab !== "projects" || !app.view) return "";
  return projectsShown(projectsChats());
}

// Complete all the done ones (two or more), the chats it closes its todayData.
function todayAll(done) {
  if (done.length < 2) return null;
  const b = h("button", { class: "tbtn quiet today-all", type: "button", onclick: () => todayCloseDone(done) }, `Complete all ${done.length}`);
  b.todayData = done.map((s) => s.id).join();
  return b;
}

// What Today shows of the view: drawn again only when it changes (each
// second the list may change for something Today doesn't show, and a page
// drawn again under your finger stops its scroll), or when a time it says
// does ("5 min ago", "Stalled 3d", a task's "tomorrow", your score's day).
function todayKey(v) {
  if (!v) return `off|${app.failed}`;
  const m = missionsNow();
  // A card's pill says its minutes left: drawn again each minute while there's one.
  const minute = boardsTimed(v) ? Math.floor(Date.now() / 60000) : 0;
  return JSON.stringify([todayUI.version, new Date().toDateString(), minute, v.today, v.needs, boardsKey(),
    [m.n, m.streak, m.goal, m.total], v.archived || null, archiveUI.version, !!uiState.open.get("archived"),
    (v.sessions || []).map((s) => s.id).join(), (v.sessions || []).map((s) => [todayRowKey(s), todayTimes(s)])]);
}

// What a chat's card says, and what its buttons act on (a permission's
// request, its questions' answers): the same, the same card (todayFill
// keeps it, but for what it shows that changed).
function todayRowKey(s) {
  return JSON.stringify([s.id, s.task, s.status, s.running, s.setup, s.sleeping, s.waking, s.unseen, s.interrupted, s.cut, s.asks,
    { ...s.today, at: Math.floor(((s.today || {}).at || 0) / 60) }, s.merged, s.permission, (s.secret_asks || []).length, s.assistant,
    s.assistant_name, s.picture, s.priority, s.repo, boardOn() || isAgent(s) ? s.said : "", isAgent(s) ? [s.unread || 0, uiChatTime(s.said_at)] : null,
    uiPreviews(s).map((p) => [p.url, p.label, uiPreviewOf(p), uiPreviewAsking(s, p)]),
    // Its machine: shown with two or more, off or not, its label.
    machinesShown().length > 1 ? [machineOf(s).label, uiMachineOff(s)] : null,
    // Moving to another machine, or one that didn't (uiMoveNote).
    s.moving || null, s.move_error || null]);
}

// While a card has a time, it says how long it has left: looked at again
// every 20 seconds (drawn again only when what it says changed, todayFill),
// and the count with it.
setInterval(() => {
  if (document.visibilityState !== "visible" || !app.view || !boardsTimed(app.view)) return;
  for (const box of document.querySelectorAll(".today")) todayFill(box);
  if (typeof modeButtons === "function") modeButtons();
  if (typeof markWaiting === "function") markWaiting();
}, 20000);

// The times a chat's card says ("5 min ago", "Stalled 3d") and where they
// put it (stalled; answered here, for two minutes).
function todayTimes(s) {
  const t = s.today || {}, quiet = t.at ? Date.now() / 1000 - t.at : 0;
  return [t.at ? autoPast(t.at) : "", Math.floor(quiet / 86400), quiet > TODAY_STALE, todayIsAnswered(s)];
}

// A computer's: the board (tasks.js) is the home, each chat a card.
// The board (tasks.js) is the home, on the phone as on a computer.
function boardOn() { return typeof board !== "undefined" && !!board.el; }

// Today into its box, if what it shows changed, keeping where it's scrolled
// to (top: where that is, known already: the page isn't laid out to ask).
function todayFill(box, force, top = null) {
  const onBoard = box.classList.contains("board-today");
  // Under a computer's open chat the board isn't in sight: drawn once it's
  // back (boardShown), its order the one you left.
  if (onBoard && !force && typeof desk !== "undefined" && (desk.current || desk.archived)) return;
  // An empty amarchy's board is the welcome (tasks.js boardFill): not an
  // empty Today in its place whenever something here asks for a redraw.
  if (onBoard && box.dataset.key === "welcome" && typeof boardEmpty === "function" && boardEmpty()) return;
  // A search on the board: what it found stays (a task's button pressed
  // there, a loop's Done), drawn again as it is now (tasks.js boardSearchDraw).
  if (onBoard && board.query) return boardSearchDraw();
  // A post's text being written on a card here (boards.js): drawn once you're done, not under you.
  if (onBoard && !force && typeof boardsTyping === "function" && boardsTyping(box)) return;
  // The page it shows: the home, or a board open in its place (#/b/<board>).
  const tab = typeof board !== "undefined" && board.tab === "projects" ? "projects" : "agents";
  const page = typeof boardsUI !== "undefined" && boardsUI.open ? `b:${boardsUI.open}` : tab;
  const key = `${page}|${todayKey(app.view)}`;
  if (!force && box.dataset.key === key) return;
  const same = (box.dataset.key || "").startsWith(`${page}|`);      // it shows this page now (not another, a search, the welcome)
  box.dataset.key = key;
  const scroller = box.closest(".scroll, .board-scroll");
  if (top === null) top = scroller ? scroller.scrollTop : 0;
  // A page as it was last drawn, when nothing changed since (Agents,
  // Projects, a board, Agents again): its cards as they were, not drawn again.
  box.drawn = box.drawn || new Map();
  const was = box.drawn.get(page);
  const cached = !force && was && was.key === key;
  const nodes = cached ? was.nodes : todayNodes({ board: onBoard, only: tab });
  if (onBoard) boardMarkIn(nodes);      // the card the keys are on, lit as it will be (tasks.js)
  // The same page as it shows: only what changed drawn again (todayPatch),
  // the rest kept as it is, under your finger, in focus, a box you write in.
  const patched = !cached && same && todayPatch(box, nodes);
  if (!patched) keepFocus(box, () => box.replaceChildren(...nodes));
  box.drawn.set(page, { key, nodes: [...box.childNodes] });
  if (scroller) scroller.scrollTop = top;
  if (onBoard) boardMark();      // (one gone: the one in its place)
}

// box's children made nodes, by replacing only the parts that differ: a
// card whose words, state and what its buttons act on (its todayData) are
// the same is kept; a section or line the same but for some cards, those
// cards. False when the parts aren't the same ones (a section came or went):
// then nothing is changed here.
function todayPatch(box, nodes) {
  if (box.childNodes.length !== nodes.length) return false;
  const swaps = [];
  const walk = (old, next) => {
    if (old.nodeType !== next.nodeType || old.nodeName !== next.nodeName) return swaps.push([old, next]);
    if (old.nodeType !== 1) { if (old.data !== next.data) swaps.push([old, next]); return; }
    if (old.todayData !== undefined || next.todayData !== undefined) {
      if (old.todayData !== next.todayData || todayShape(old) !== todayShape(next)) swaps.push([old, next]);
      return;
    }
    const a = old.attributes, b = next.attributes;
    if (a.length !== b.length || [...a].some((x) => next.getAttribute(x.name) !== x.value) || old.childNodes.length !== next.childNodes.length) return swaps.push([old, next]);
    old.childNodes.forEach((c, i) => walk(c, next.childNodes[i]));
  };
  const was = [...box.childNodes];
  if (was.some((n, i) => n.nodeType !== 1 || n.nodeName !== nodes[i].nodeName || n.className !== nodes[i].className)) return false;
  was.forEach((n, i) => walk(n, nodes[i]));
  const apply = () => { for (const [old, next] of swaps) old.replaceWith(next); };
  // The keys on what goes: put back on what takes its place (keepFocus).
  const a = document.activeElement;
  if (a && swaps.some(([old]) => old.contains(a))) keepFocus(box, apply); else apply();
  return true;
}

// A part as it looks: its markup, but for a spinner's turn.
function todayShape(el) {
  return el.outerHTML.replace(/ data-f="\d+"/g, "").replace(/ ui-in(?=")/g, "");      // (the button the keys are on in it: not a change)
}

// Drawn again where it shows: something was done here. changed: what was
// done isn't in the rows (todayKey), so drawn again whatever they say; a
// row's own change (aheadDrawn) draws only once its cards differ.
function todayRedraw(changed = true) {
  if (changed) todayUI.version++;
  for (const box of document.querySelectorAll(".today")) todayFill(box);
  if (typeof modeButtons === "function") modeButtons();      // the tabs' counts
  if (typeof boardPanesDraw === "function") boardPanesDraw();      // an agent's board beside its chat (boards.js)
  if (typeof chatHeadRedraw === "function") chatHeadRedraw();      // its Board's count, on the open chat's bar (app.js)
  if (typeof markWaiting === "function") markWaiting();      // the page's title, the icon's badge (manage.js)
}

// Settings → Today: the loops file.
function todaySettings() {
  const v = app.view || {};
  const field = h("input", { type: "text", placeholder: "~/notes/loops.md", value: (v.today && v.today.source) || "",
                             autocomplete: "off", autocorrect: "off", autocapitalize: "off", spellcheck: "false" });
  const save = h("button", { class: "control", type: "button", onclick: async () => {
    save.disabled = true;
    try {
      const d = await api("/api/today/loops", { path: field.value });
      toast(d.source ? "Today reads your loops from there" : "No loops file: Today shows your chats");
    } catch (e) {
      toast(e.message);
    }
    save.disabled = false;
  } }, "Save");
  return [h("div", { class: "section" }, "Today"),
    h("p", {}, "Your home page: what needs you, what's due, who to chase, and the chats to finish. Your commitments come from a loops file, one per line (- [ ] 2026-10-30 · what, - [ ] waiting · who · what · chase 10-30). Today only reads it: Done, Follow up, Ask and New chat go to your assistant, which keeps it."),
    h("div", { class: "today-setting" }, field, save)];
}
