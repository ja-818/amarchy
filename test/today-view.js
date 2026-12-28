// The home, in a browser (docs/plan-agents-and-projects.md): two tabs,
// Agents | Projects, one drawn at a time, with the chats and commitments of
// a day; your score on the bar, by the search (on the phone the bar's
// second row). A tab's number is the agents that wrote to you, one each, or
// the chats in Now; none on a row (a count makes you put it off); on Projects, a chat that's your move is lit. Nothing over either tab
// (no Needs you filter; which project Projects shows is on the bar:
// test/project-filter-view.js). Opened at the home, #/today (the bare
// address is New chat: test/open-new-chat.js). The tab is kept: over a chat
// opened and back, a board opened and closed, a reload; an old Chats | Tasks
// is Projects | Agents. Agents, no row over it: your agents' rows and
// nothing else, your assistant's first (never to finish), with a dot when
// there's something new, whatever how many. A tap on a row opens the chat
// with its quests (left of it by themselves on a computer; on the phone the
// main one on a strip, the rest behind Quests, a dot on it): what's yours to
// do is there, and only there. On them Done, Follow up, Ask and New chat are
// told to him; his board's name opens it in the home's place (#/b/commitments), Back is his chat.
// Projects, as the Chats list always was: At work on top, folded, its head
// saying what's working and running; Now, Complete all in its head with two done or
// more; For later folded, its head saying when something in it needs you; no
// count on any of them. In each
// pinned first, then the one you last wrote to; a chat at work is At work,
// done back in its place (nothing else moves a card); one for later that's
// new is in Now until you see it (one asking stays there). Every card names
// its project; no Needs you over it, nor the Amarchy menu's Only what
// needs you. A chat's question answered on
// its card (sent after Undo), a permission allowed, a done chat's Complete
// (asked first while something it started still runs: "Running · what",
// never done), a stalled one's Ask status, Resume on one cut off; a merge
// on the score; Your missions. Tab and Ctrl+Alt+↑ / ↓ switch Agents and
// Projects; sent from a chat, the next that's your move on its tab lit. And
// a reply's goal block: never shown, the chat's goal and state. The same
// bar, tabs, rows, lines, lists, cards, pills and buttons on the phone and
// on a computer, tab by tab. With screenshots.
//
//   node test/today-view.js          both layouts
//   node test/today-view.js phone    one layout (phone | wide)
//
// Needs what test/reply-view.js needs (Chromium, playwright-core). It starts
// its own app server from this checkout's bin/amarchy, with a home and state
// of its own. Exits 0 when every check passed.

"use strict";

const { spawn } = require("child_process");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)

const ROOT = path.resolve(__dirname, "..");
const BIN = path.join(ROOT, "bin", "amarchy");
// Its screenshots, kept to look at: a folder only when it runs (not each time
// another test borrows its helpers: that left an empty one in /tmp).
const SHOTS = process.env.SHOTS || (require.main === module ? fs.mkdtempSync(path.join(os.tmpdir(), "today-view-")) : "");
const ONLY = process.argv[2];

const SHIM = `
import importlib.machinery, importlib.util, os, sys, threading, http.server
bin, port, home = sys.argv[1], int(sys.argv[2]), sys.argv[3]
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config")
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", bin)
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)
import sys as _sys; _sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(bin)), "..", "test")); import isolate; isolate.timers(am); isolate.downloads(am)      # (test/isolate.py: none of this machine's automations, nor its big downloads)
am.app_key(); am.migrate()
st = am.AppState(); st.transcriber = None
Handler = am.app_handler(st, ["tester@test"], "127.0.0.1")
class Local(Handler):
    def parse_request(self):
        ok = super().parse_request()
        if ok and not self.headers.get("Tailscale-User-Login"):
            self.headers["Tailscale-User-Login"] = "tester@test"
        if ok and self.headers.get("Origin"):
            self.headers.replace_header("Origin", "https://" + self.headers.get("Host", ""))
        return ok
server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Local)
server.daemon_threads = True
threading.Thread(target=am.app_watch, args=(st,), daemon=True).start()
print("listening", flush=True)
server.serve_forever()
`;

const failures = [];
function check(where, ok, what) {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${where}: ${what}`);
  if (!ok) failures.push(`${where}: ${what}`);
}

function freePort() {
  return new Promise((ok, no) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); });
    s.on("error", no);
  });
}

function startServer(port, home) {
  return new Promise((ok, no) => {
    const py = spawn("python3", ["-c", SHIM, BIN, String(port), home], { stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    py.stderr.on("data", (d) => { err += d; });
    py.stdout.once("data", () => ok(py));
    py.on("exit", (code) => no(new Error(`the app server stopped (${code}): ${err.slice(-400)}`)));
  });
}

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const base = path.join(os.homedir(), ".cache", "ms-playwright");
  const dirs = fs.existsSync(base) ? fs.readdirSync(base).filter((d) => d.startsWith("chromium-")).sort().reverse() : [];
  for (const d of dirs) for (const sub of ["chrome-linux64", "chrome-linux"]) {
    const bin = path.join(base, d, sub, "chrome");
    if (fs.existsSync(bin)) return bin;
  }
  return undefined;
}

function loadPlaywright() {
  for (const id of [process.env.PLAYWRIGHT_CORE, "playwright-core", "playwright"]) {
    if (!id) continue;
    try { return require(id); } catch (err) { /* the next one */ }
  }
  console.error("playwright-core not found: set PLAYWRIGHT_CORE to its folder");
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(page, fn, arg, ms = 6000) {
  try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch (e) { return false; }
}

// What a test sent, no Claude takes here: the chat as the server has it again
// (the app shows it at work from the moment it's sent: app.js sendTo).
const unsent = (p) => p.evaluate(() => {
  for (const [id, list] of [...ahead]) {
    const s = app.view.sessions.find((x) => x.id === id);
    for (const a of list.filter((a) => "status" in a.patch)) if (s && a.server) Object.assign(s, a.server);
    const left = list.filter((a) => !("status" in a.patch));
    if (left.length) ahead.set(id, left); else ahead.delete(id);
  }
  refresh();
});

const LAYOUTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1280, height: 800 } },
};

const NOW = Date.now() / 1000;
const iso = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const T = (o) => ({ goal: "", state: "", goal_at: 0, asks: [], at: NOW - 600, ...o });

const CHATS = [
  { id: "me-jaken", repo: "me", name: "jaken", task: "Jaken", status: "idle", engine: "chat", path: "/tmp/j", assistant: "main", assistant_name: "Jaken", today: T({}) },
  { id: "proj-ask", repo: "proj", name: "ask", task: "Fellowship: application", status: "idle", unseen: true, engine: "chat", path: "/tmp/a",
    today: T({ goal: "Submit the application", state: "waiting", asks: [{ question: "Submit it now?", options: [{ label: "Submit", send: "Submit it now" }, { label: "Wait", send: "Wait until Friday" }] }] }) },
  { id: "proj-perm", repo: "proj", name: "perm", task: "Meta: verification", status: "waiting", asks: "Claude asks to run gcloud", engine: "chat", path: "/tmp/p", today: T({}),
    permission: { request_id: "req-1", tool: "Bash" } },
  { id: "proj-done2", repo: "other", name: "done2", task: "Docs: the guide", status: "idle", engine: "chat", path: "/tmp/d2", today: T({ goal: "Write the guide", state: "done" }) },
  { id: "proj-done", repo: "proj", name: "done", task: "Study: T3 vs amarchy", status: "idle", engine: "chat", path: "/tmp/d", today: T({ goal: "Compare T3 with amarchy", state: "done", links: [{ label: "Open the PR", url: "https://github.com/x/y/pull/1" }] }) },
  { id: "proj-fresh", repo: "proj", name: "fresh", task: "Fix: login loop", status: "idle", unseen: true, engine: "chat", path: "/tmp/f", said: "The login loop came from a stale cookie; fixed.", today: T({ goal: "Fix the login loop" }) },
  { id: "proj-quiet", repo: "proj", name: "quiet", task: "Eval: json-render", status: "idle", engine: "chat", path: "/tmp/q", today: T({ goal: "Try json-render", state: "working", at: NOW - 4 * 86400 }) },
  { id: "proj-work", repo: "proj", name: "work", task: "Build: Today", status: "working", engine: "chat", path: "/tmp/w", today: T({ goal: "Make Today the home" }), priority: "high" },
  // Its turn over (its goal block even says done), its e2e still running: at work.
  { id: "proj-run", repo: "proj", name: "run", task: "Check: e2e chain", status: "running", running: "Run the full check, e2e and tour chain", background: 1,
    engine: "chat", path: "/tmp/r", today: T({ goal: "Get the e2e chain green", state: "done", at: NOW - 3 * 86400 }) },
  { id: "proj-later", repo: "proj", name: "later", task: "Refund: old order", status: "idle", engine: "chat", path: "/tmp/l", today: T({ goal: "Get the refund", at: NOW - 3 * 3600 }), priority: "low" },
];
const RUNNING = "Run the full check, e2e and tour chain";

const LOOPS = [
  { key: "late1", xp: 20, kind: "due", what: "Fix the per-minute calc", who: "", due: iso(-1), nudge: "", since: "", chase: "", ref: "", line: "x" },
  { key: "tom1", xp: 10, kind: "due", what: "Submit the fellowship", who: "", due: iso(1), nudge: "", since: "", chase: "", ref: "", line: "y" },
  { key: "week1", xp: 10, kind: "due", what: "Demo to Felipe", who: "", due: iso(3), nudge: "", since: "", chase: "", ref: "", line: "z" },
  { key: "wait1", xp: 30, kind: "waiting", what: "the valuation doc", who: "Felipe", due: "", nudge: "", since: iso(-4), chase: iso(0), ref: "", line: "w" },
  // One a chat is at already: its line names it.
  { key: "chat1", kind: "due", what: "Try json-render (chat proj-quiet)", who: "", due: iso(2), nudge: "", since: "", chase: "", ref: "", chat: "proj-quiet", line: "v" },
];

// notices: with the home's notice that notifications are off on this device
// (test/push-notice.js); else a device that said no to them, so the home is
// your chats alone. chats: the list the host sends (test/agents-view.js's own).
// Your commitments: LOOPS, or what the test says the loops file has now
// (window.__loops: your assistant ticked them off).
async function page(browser, layout, port, { notices = false, chats = CHATS } = {}) {
  const ctx = await browser.newContext({ ...LAYOUTS[layout], baseURL: `http://127.0.0.1:${port}` });
  const p = await ctx.newPage();
  p.errors = [];
  p.posts = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  await p.route("**/api/session/*/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream", body: "retry: 600000\n\n" }));
  await p.route("**/api/session/*/composer", (r) => r.fulfill({ json: { engine: "chat", commands: [], models: [], model: "opus", mode: "default" } }));
  await p.route("**/api/session/*/closing", (r) => r.fulfill({ json: /proj-run/.test(r.request().url()) ? { changes: 0, running: [RUNNING] } : { changes: 0 } }));
  for (const what of ["send", "close", "answer", "interrupt", "keys"]) {
    await p.route(`**/api/session/*/${what}`, (r) => { p.posts.push({ url: r.request().url(), body: r.request().postDataJSON() }); r.fulfill({ json: {} }); });
  }
  await p.route("**/api/missions/clear", (r) => { p.posts.push({ url: r.request().url(), body: null }); r.fulfill({ json: {} }); });
  await p.route("**/api/today/loop", (r) => { p.posts.push({ url: r.request().url(), body: r.request().postDataJSON() }); r.fulfill({ json: {} }); });
  await p.addInitScript(({ chats, loops, notices }) => {
    Object.defineProperty(Navigator.prototype, "standalone", { get: () => true });
    try { if (!notices && !localStorage.getItem("amarchy-push")) localStorage.setItem("amarchy-push", "no"); } catch (e) { /* no storage yet */ }
    const parse = JSON.parse;
    JSON.parse = function (text, ...rest) {
      const v = parse.call(this, text, ...rest);
      if (v && typeof v === "object" && Array.isArray(v.sessions) && "share" in v) {
        v.sessions = chats.map((c) => ({ ...c, ...((window.__rows || {})[c.id] || {}) }));
        v.projects = [{ name: "proj", sessions: 5 }, { name: "me", sessions: 1 }];
        v.today = { loops: window.__loops || loops, source: "/home/x/loops.md", error: "", sent: {}, assistant: { id: "me-jaken", name: "Jaken" } };
        v.needs = 2;
        // What you completed, the server's: three days in a row up to
        // yesterday, none today yet; a best day of 1, nine in all.
        // Your goal stays the server's (the test sets it).
        // Merges today: what the test says came (window.__merges).
        const goal = v.missions ? v.missions.goal : 5;
        const merges = window.__merges || [];
        v.missions = { today: merges, streak: 3 + (merges.length ? 1 : 0), best: 1, week: [0, 0, 0, 0, 2, 1, merges.length], total: 9 + merges.length, combo: 900, goal, fast: 120,
                       replies: { n: 2, fast: 1, streak: 1, best: 4 },
                       quests: { xp: 60, total: 5, today: [], trio: 3, bonus: 25, levels: [{ at: 0, name: "Squire" }, { at: 50, name: "Squire" }, { at: 150, name: "Knight" }] },
                       badges: [{ key: "speedrun", name: "Speedrun", about: "Fast", at: 1700000000 }, { key: "night", name: "Night owl", about: "Late", at: window.__nightAt || null }] };
      }
      return v;
    };
  }, { chats, loops: LOOPS, notices });
  return p;
}

const ready = (p) => until(p, () => window.app && app.view && app.view.sessions && app.view.sessions.length);
const text = (p, sel) => p.evaluate((sel) => { const el = document.querySelector(sel); return el ? el.innerText : ""; }, sel);
const click = (p, sel, label) => p.evaluate(({ sel, label }) => {
  const b = [...document.querySelectorAll(sel)].find((x) => x.innerText.trim().replace(/^[^A-Za-z]+/, "") === label && !x.closest("[hidden]"));
  if (b) b.click();
  return !!b;
}, { sel, label });

// The chats of a part of the home, by id, in the order it shows them
// (sel: At work, Now, For later).
const ids = (p, sel) => p.evaluate((sel) => [...board.box.querySelectorAll(`${sel} .tcard[data-id]`)].map((c) => c.dataset.id), sel);

// Your score: on the bar, by the search (tasks.js boardBuild); its flash by it.
const SCORE = ".board-head .board-score .ui-score";
const FLASH = ".board-head .board-score .ui-score-flash";

// The Amarchy menu (the Ⓐ: a computer's picker, the phone's sheet): the
// item with these words tapped (false: it isn't there), the menu closed.
const menuPick = (p, label) => p.evaluate(async (label) => {
  document.querySelector(".board-head .ui-brand").click();
  await new Promise((r) => setTimeout(r, 100));
  const it = [...document.querySelectorAll(".picker .picker-row, .sheet .menu-item")].find((x) => (x.querySelector(".ui-menu-text") || x.querySelector(".label")).firstChild.textContent.trim() === label);
  if (it) it.click();
  const shut = document.querySelector(".picker-close");
  if (shut) shut.click();
  closeSheets();
  return !!it;
}, label);

// A tap on a button of a commitment in sight (in Jaken's quests beside his
// chat, or on #/b/commitments), by its words and the button's.
const tapIn = (p, what, label) => p.evaluate(({ what, label }) => {
  const row = [...document.querySelectorAll(".tcard.k-due, .tcard.k-chase")].find((r) => r.offsetParent && r.innerText.includes(what));
  const b = row && [...row.querySelectorAll(".tbtn")].find((x) => x.innerText.trim().replace(/^[^A-Za-z]+/, "") === label);
  if (b) b.click();
  return !!b;
}, { what, label });

// Jaken's chat open with his quests: left of it on a computer, in its place
// on the phone.
const paneOpen = (p) => until(p, () => (app.desk ? desk.current === "me-jaken" && !!questsAt() : !!app.session && app.session.id === "me-jaken" && app.session.mode === "quests")
  && !![...document.querySelectorAll(".board-pane")].find((x) => x.offsetParent && x.querySelector(".quest-main .tcard[data-loop-key], .quest-none")));

// Jaken's chat from the home, his row tapped, and his quests: left of it by
// themselves on a computer; on the phone his chat, and Quests on its bar (a
// dot on it when he has one for you: any), tapped.
const openJaken = async (p, any = true) => {
  await p.click(".board-today .tcard[data-id=me-jaken] .today-go");
  if (await p.evaluate(() => !app.desk)) {
    if (!(await until(p, (any) => app.session && app.session.id === "me-jaken" && !!document.querySelector(".chat-head .head-quests") && !!document.querySelector(".chat-head .head-quests .ui-news") === any
                               && !/\d/.test(document.querySelector(".chat-head .head-quests").innerText), any))) return false;
    await p.click(".chat-head .head-quests");
  }
  return paneOpen(p);
};

// One of his quests made the main one: its side quest, tapped.
const mainQuest = async (p, what) => {
  await p.evaluate((what) => { const b = [...document.querySelectorAll(".board-pane .quest-side")].find((x) => x.offsetParent && x.innerText.includes(what)); if (b) b.click(); }, what);
  return until(p, (what) => [...document.querySelectorAll(".board-pane .quest-main")].some((x) => x.offsetParent && x.innerText.includes(what)), what);
};

// A tab of the home, Agents or Projects, drawn (boardTab: what a tap on it
// does). Whether it's that one, and only its part on the board.
const tab = (p, which) => p.evaluate((t) => boardTab(t), which)
  .then(() => until(p, (t) => board.tab === t && !!document.querySelector(`.board-today .home > .today-home-${t}`)
    && !document.querySelector(`.board-today .today-home-${t === "agents" ? "projects" : "agents"}`), which));

// The tabs as they are: each [which, on, all it says], the cards lit as
// yours on the tab shown (Projects' chats that are your move), how many
// filters there are and whether a row is over the tab (none on either), any
// Waiting on you, Board or number on a row (none, ever), the agents' dots and
// the cards in Now, what the tabs should say (today.js homeTabCount), and
// what's your move on each and in all (todayParts, todayCount).
const tabs = (p) => p.evaluate(() => {
  const q = todayParts(app.view), open = (l) => !todayLoopDone(app.view, l);
  return {
    tabs: [...document.querySelectorAll(".board-switch .control")].map((t) => [t.dataset.tab, t.classList.contains("on"), t.textContent.trim()]),
    lit: document.querySelectorAll(".board-today .ticket.yours").length,
    filter: document.querySelectorAll(".ui-filter").length,
    summary: [...document.querySelectorAll(".board-today .today-summary > *")].map((c) => c.className),
    lists: [...document.querySelectorAll(".board-today .agent-board, .board-today .today-waiting, .board-today .k-waiting")].map((c) => c.className),
    rows: document.querySelectorAll(".board-today .home-agents .tcard-yours, .board-today .home-agents .tcard-count").length,
    dots: document.querySelectorAll(".board-today .home-agents .tcard .ui-news").length, inNow: document.querySelectorAll(".board-today .today-now .tcard[data-id]").length,
    wrote: homeTabCount(app.view, "agents"), now: homeTabCount(app.view, "projects"),
    agents: q.tasks + q.dueNow.filter(open).length + q.chaseNow.filter(open).length, projects: q.asks.length + q.blocked.length + q.fresh.length,
    all: todayCount(app.view), on: board.tab };
});

// Each tab has one number (nothing at none), and it's what you see under it:
// on Agents, the rows with a dot (an agent that wrote, one each); on Projects,
// the cards in Now. What's your move is lit on its card, each and only those.
// Nothing lists them over your chats.
async function tabCounts(p, where, what) {
  const t = await tabs(p);
  const n = (x) => (x ? String(x) : ""), agents = t.on === "agents";
  check(where, JSON.stringify(t.tabs) === JSON.stringify([["agents", t.on === "agents", `Agents${n(t.wrote)}`], ["projects", t.on === "projects", `Projects${n(t.now)}`]])
        && !t.lists.length && t.lit === (t.on === "projects" ? t.projects : 0) && !t.rows && (agents ? t.dots === t.wrote : t.inNow === t.now)
        && !t.filter && !t.summary.length && t.all === t.agents + t.projects,
        `${what}: each tab its number, ${agents ? "the dots" : "the cards in Now"} under it; no Waiting on you, no row over it (${JSON.stringify(t)})`);
  return t;
}

// A running chat (its turn over, what it started still at it): At work
// with what runs (its head counts it: 1 working · 1 running), not Done, new
// or stalled, no Complete on its card, not needing you; completing it anyway
// asks first, saying the run stops. It ended: Working, At work still, in
// its place; then Done and new: back in Now, in its place, the rest unmoved.
async function running(p, where) {
  await tab(p, "agents");
  check(where, await p.evaluate(() => !document.querySelector(".tcard[data-id=proj-run]")), "a running chat: not on Agents");
  check(where, await tab(p, "projects"), "Projects");
  const was = await ids(p, ".today-working"), nowWas = await ids(p, ".today-now");
  check(where, await p.evaluate((what) => {
    const c = document.querySelector(".today:not([hidden]) .today-working .tcard[data-id=proj-run]");
    return !!c && c.querySelector(".tpill.t-running").textContent.includes(`Running · ${what}`);
  }, RUNNING), "a running chat: At work, Running · what runs");
  check(where, await p.evaluate(() => document.querySelectorAll(".tcard[data-id=proj-run]").length === 1), "only there: not in Now, nor For later");
  check(where, await p.evaluate(() => /1 working · 1 running/.test(document.querySelector(".today-working .tsec-head").textContent)), "At work counts it: 1 working · 1 running");
  check(where, await p.evaluate(() => { const x = todayParts(app.view); return ![...x.asks, ...x.blocked, ...x.fresh, ...x.done].some((s) => s.id === "proj-run"); }),
        "it doesn't need you, and isn't done");
  check(where, await p.evaluate(() => ![...document.querySelectorAll(".tcard[data-id=proj-run] .tbtn")].some((b) => /Complete/.test(b.innerText))), "no Complete mission on it");
  // (At work opened for the shot, folded again after: as it starts.)
  await p.evaluate(() => { const d = document.querySelector(".today-working"); d.open = true; document.querySelector(".tcard[data-id=proj-run]").scrollIntoView({ block: "center" }); });
  await sleep(100);
  await p.screenshot({ path: path.join(SHOTS, `${where}-running.png`) });
  await p.evaluate(() => { document.querySelector(".today-working").open = false; board.scroll.scrollTop = 0; });
  await sleep(50);
  await p.evaluate(() => uiState.open.delete("working"));
  await p.evaluate(() => todayComplete(row("proj-run")));
  check(where, await until(p, (what) => { const s = document.querySelector(".sheet"); return !!s && s.textContent.includes(`Stops what's still running: ${what}`) && /Stop it and complete/.test(s.textContent); }, RUNNING),
        "Complete anyway: asked first, saying the run stops");
  check(where, !(await p.$(".mission")), "and not celebrated yet");
  await sleep(500);
  await p.screenshot({ path: path.join(SHOTS, `${where}-running-close.png`) });
  await p.evaluate(() => closeSheets());
  check(where, !p.posts.some((x) => /proj-run\/close/.test(x.url)), "nothing closed");
  // It ended: Claude goes on (Working, At work still, in its place), then it's done, as any chat: new, back in Now.
  const set = (o) => p.evaluate((o) => { app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "proj-run" ? { ...x, ...o } : x)) }; refresh(); }, o);
  await set({ status: "working", running: "", background: 0 });
  check(where, await until(p, () => /Working/.test((document.querySelector(".today:not([hidden]) .today-working .tcard[data-id=proj-run] .tpill") || {}).textContent || "")
                                   && /2 working/.test(document.querySelector(".today-working .tsec-head").textContent)), "the run ended: Working, At work (2 working)");
  const working = await ids(p, ".today-working");
  check(where, JSON.stringify(working) === JSON.stringify(was), `in the same place in At work (${working.join(", ")})`);
  await set({ status: "idle", unseen: true });
  check(where, await until(p, () => { const c = document.querySelector(".today:not([hidden]) .today-now .tcard[data-id=proj-run]");
    return !!c && c.classList.contains("unseen") && /^Done · not merged$/.test(((c.querySelector(".tpill") || {}).textContent || "").trim()); }),
        "then done and not seen yet: back in Now, its bar, Done · not merged");
  const now = await ids(p, ".today-now"), sorted = await p.evaluate((now) => todaySort(app.view, app.view.sessions.filter((s) => now.includes(s.id))).map((s) => s.id), now);
  check(where, JSON.stringify(now.filter((id) => id !== "proj-run")) === JSON.stringify(nowWas) && JSON.stringify(now) === JSON.stringify(sorted)
        && JSON.stringify(await ids(p, ".today-working")) === JSON.stringify(was.filter((id) => id !== "proj-run")),
        `in its place in Now, the rest unmoved (${now.join(", ")})`);
  // Back as the test's chats are (the list as the host sends it).
  await p.evaluate((chats) => { app.view = { ...app.view, sessions: chats.map((c) => ({ ...c })) }; refresh(); }, CHATS);
  await until(p, () => !!document.querySelector(".today:not([hidden]) .today-working .tcard[data-id=proj-run] .tpill.t-running"));
}

// Projects, as the Chats list always was: At work on top, folded (its
// head says how many are working, how many running), Now, For later folded
// at the end (low, not new); in each, pinned first, then the one you last
// wrote to. At work is what a chat does: sent to or working, it's there;
// done, back in its place in Now, the rest unmoved. One for later that's
// new is in Now until you see it; asking, it stays in For later, its head
// saying it needs you. Every card names its project. Nothing over it (your
// score is on the bar; what needs you counted on Projects' tab), on
// either tab, and no Only what needs you in the Amarchy menu. All in the
// width.
async function sortChecks(p, where) {
  const change = (id, o) => p.evaluate(([id, o]) => { app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === id ? { ...x, ...o, today: { ...x.today, ...(o.today || {}) } } : x)) }; refresh(); }, [id, o]);
  const pill = (id) => p.evaluate((id) => ((document.querySelector(`.tcard[data-id="${id}"] .tpill`) || {}).textContent || "").replace(/^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/, ""), id);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // The chats as the server has them: what was answered or marked seen here
  // before, this server's list never says (its next list would undo it).
  await p.evaluate((chats) => { ahead.clear(); todayUI.sent.clear(); todayUI.seen.clear(); app.view = { ...app.view, sessions: chats.map((c) => ({ ...c })) }; refresh(); }, CHATS);
  // Over the tab: nothing, on either; your score on the bar, once, in the width.
  const over = () => p.evaluate(() => {
    const r = document.querySelector(".board-today .today-summary"), f = r && r.querySelector(".ui-filter"), sc = document.querySelector(".board-head .board-score");
    const b = sc && sc.getBoundingClientRect();
    return { box: [...board.box.children].map((c) => c.className), kids: r ? [...r.children].map((c) => c.className) : null,
             filter: f ? [f.firstChild.textContent, (f.querySelector(".tab-count") || {}).textContent || "", f.getAttribute("aria-pressed")] : null,
             score: !!document.querySelector(".board-head .board-score > .ui-score-box > .ui-score"), scores: document.querySelectorAll(".ui-score").length,
             inBox: !!board.box.querySelector(".ui-score, .ui-score-box"), bar: !!b && b.width > 0 && b.left >= 0 && b.right <= innerWidth,
             all: [...board.box.querySelectorAll(".today-all")].map((a) => [(a.closest(".tsec-head") && a.closest(".tsec").className) || a.parentElement.className, a.textContent]),
             done: todayParts(app.view).done.filter((x) => !isAgent(x) && x.priority !== "low").length,
             tab: document.querySelector('.board-switch [data-tab="projects"]').textContent.trim(),
             over: document.documentElement.scrollWidth <= innerWidth }; });
  await tab(p, "agents");
  const box = await over();
  check(where, box.kids === null && same(box.box, ["home"]) && box.score && box.scores === 1 && !box.inBox && box.bar && box.over && !box.all.length && !box.filter,
        `Agents: nothing over it (no Needs you, no Complete all); your score on the bar, in the width (${JSON.stringify(box)})`);
  check(where, await p.evaluate(() => { const kids = [...document.querySelector(".board-today .home").children], part = kids[0], in_ = part ? [...part.children] : [];
    return kids.length === 1 && part.matches(".today-home-agents:not(.tsec)") && in_.length === 1 && in_[0].matches(".home-agents")
      && !!in_[0].querySelector(":scope > .ticket:first-child > .tcard.k-assistant[data-id=me-jaken]") && !document.querySelector(".board-today .ui-group, .board-today .ui-faces"); }),
        "Agents: your agents' rows (your assistant's first) and nothing else; no groups, no faces");
  const aHeads = await p.evaluate(() => [...board.box.querySelectorAll(".tsec .tsec-title")].map((t) => t.textContent));
  check(where, !aHeads.length, `Agents: no list on it, no head (${aHeads.join(", ")})`);
  check(where, !(await menuPick(p, "Only what needs you")) && await p.evaluate(() => !document.querySelector(".picker, .sheet-back")),
        "Agents: the Amarchy menu has no Only what needs you");
  await tab(p, "projects");
  const box2 = await over();
  check(where, same(box2.box, ["home"]) && box2.kids === null && !box2.filter && box2.tab === `Projects${await p.evaluate(() => document.querySelectorAll(".board-today .today-now .tcard[data-id]").length)}` && box2.score && box2.scores === 1 && !box2.inBox && box2.bar && box2.over,
        `Projects: nothing over it (no Needs you), its tab counting the cards in Now; your score on the bar, not here; in the width (${JSON.stringify(box2)})`);
  check(where, !(await menuPick(p, "Only what needs you")) && await p.evaluate(() => !document.querySelector(".picker, .sheet-back")),
        "Projects: the Amarchy menu has no Only what needs you either");
  check(where, same(box2.all, box2.done >= 2 ? [["tsec today-now", `Complete all ${box2.done}`]] : []), `Complete all (two done or more: ${box2.done}) in Now's head, nowhere else (${JSON.stringify(box2.all)})`);
  const heads = await p.evaluate(() => [...board.box.querySelectorAll(".tsec .tsec-title")].map((t) => t.textContent));
  check(where, same(heads, ["At work", "Now", "For later"]), `Projects: At work, Now, For later (${heads.join(", ")})`);
  check(where, await p.evaluate(() => { const kids = [...document.querySelector(".board-today .home").children], part = kids[0], in_ = part ? [...part.children] : [];
    return kids.length === 1 && part.matches(".today-home-projects:not(.tsec)") && in_.length === 3 && in_[0].matches("details.today-working") && !in_[0].open
      && in_[1].matches("section.today-now") && in_[2].matches("details.today-forlater") && !in_[2].open
      && !document.querySelector(".board-today .ui-group, .board-today .ui-faces, .board-today .tcard.k-assistant, .board-today .today-waiting, .board-today .today-needs, .board-today .today-progress"); }),
        "Projects: only your chats: At work on top, folded, then Now, then For later, folded; no agent on it");
  // What's in each: At work what's working and running, pinned first; Now the rest but what's low (all that needs you there); For later what's low.
  const lists = await p.evaluate(() => {
    const x = todayParts(app.view), need = (id) => [...x.asks, ...x.blocked, ...x.fresh].some((s) => s.id === id);
    const of = (sel) => [...board.box.querySelectorAll(`.today-home-projects ${sel} .tcard[data-id]`)].map((c) => c.dataset.id);
    const count = (sel) => (board.box.querySelector(`.today-home-projects ${sel} .tsec-count`) || {}).textContent || "";
    const head = (sel) => (board.box.querySelector(`.today-home-projects ${sel} .tsec-head`) || {}).textContent || "";
    const mine = todaySort(app.view, app.view.sessions.filter((s) => !isAgent(s) && !s.setup && !todayUI.closing.has(s.id)));      // (as the home has them: not one being closed)
    return { working: of(".today-working"), now: of(".today-now"), later: of(".today-forlater"),
             counts: [count(".today-working"), count(".today-now"), count(".today-forlater")], heads: [head(".today-working"), head(".today-forlater")],
             lit: [...board.box.querySelectorAll(".today-home-projects .ticket.yours")].map((t) => t.dataset.id),
             busy: mine.filter(todayBusy).map((s) => s.id), sorted: mine.map((s) => s.id), should: mine.filter((s) => need(s.id)).map((s) => s.id),
             done: mine.filter((s) => [...x.done, ...x.stale].includes(s) && s.priority !== "low").map((s) => s.id),
             chips: [...board.box.querySelectorAll(".today-home-projects .tcard[data-id]")].map((c) => [c.dataset.id, (c.querySelector(".tcard-chip") || {}).textContent || "", projectName(row(c.dataset.id).repo)]) };
  });
  check(where, same(lists.working, ["proj-work", "proj-run"]) && same(lists.working, lists.busy) && lists.counts[0] === "2" && /1 working · 1 running/.test(lists.heads[0])
        && /Working/.test(await pill("proj-work")),
        `At work: the one working (pinned, first) and the one running, its head says so (${JSON.stringify([lists.working, lists.heads[0]])})`);
  check(where, same(lists.now, lists.sorted.filter((id) => !lists.working.includes(id) && !lists.later.includes(id))) && lists.should.every((id) => lists.now.includes(id))
        && lists.done.length && lists.done.every((id) => lists.now.includes(id)) && lists.counts[1] === String(lists.now.length),
        `Now: the rest, in order, all that needs you among them, done and stalled ones too (${lists.now.join(", ")})`);
  check(where, same(lists.should, ["proj-ask", "proj-fresh", "proj-perm"]) && same([...lists.lit].sort(), lists.should),
        `lit as yours: what waits on you, and only that (a question, a permission, one new) (${lists.should.join(", ")})`);
  check(where, same(lists.later, ["proj-later"]) && lists.counts[2] === "1" && !/need/i.test(lists.heads[1]), `For later: the low one, not in Now; nothing of it needs you (${lists.later.join(", ")})`);
  check(where, lists.chips.every(([, chip, name]) => chip && chip === name) && lists.chips.some(([, chip]) => chip === "Other"),
        `every card names its project (${lists.chips.map((c) => c.join(":")).join(", ")})`);
  const now = lists.now;

  // Sent to: At work the moment you send, Working, before the server says a
  // word (its Claude may be waking with it); not taken, back in its place.
  const quiet = await p.evaluate((now) => { const x = todayParts(app.view);
    return now.filter((id) => [...x.ready, ...x.done, ...x.fresh].some((s) => s.id === id)).pop(); }, now);
  const was = await pill(quiet);
  await p.evaluate((id) => {
    const real = api;
    api = () => new Promise((_, no) => { window.sendRefused = () => no(new Error("no")); });
    sendTo(id, { text: "go on" }).catch(() => {});
    api = real;
  }, quiet);
  check(where, await until(p, (id) => /Working/.test((document.querySelector(`.today-working .tcard[data-id=${id}] .tpill`) || {}).textContent || ""), quiet)
        && same(await ids(p, ".today-now"), now.filter((id) => id !== quiet)), `sent to: At work at once, Working on its card (${quiet})`);
  await new Promise((r) => setTimeout(r, 1500));      // (the server's lists, which say idle, don't take it back)
  check(where, (await ids(p, ".today-working")).includes(quiet) && /Working/.test(await pill(quiet)), "and it stays there while the server hasn't said so");
  await p.evaluate(() => window.sendRefused());
  await until(p, (id) => !!document.querySelector(`.today-now .tcard[data-id=${id}]`), quiet);
  const back = await pill(quiet);      // (as it was: but for a minute gone by, "10 min ago" now 11)
  check(where, back.replace(/\d+/g, "#") === was.replace(/\d+/g, "#") && same(await ids(p, ".today-now"), now), `not taken: back in its place, as it was (${was} → ${back})`);
  await p.evaluate((id) => { const real = api; api = () => Promise.resolve({}); sendTo(id, { text: "/model" }); api = real; }, quiet);
  await new Promise((r) => setTimeout(r, 300));
  check(where, !(await ids(p, ".today-working")).includes(quiet) && !/Working/.test(await pill(quiet)), "a command (/model) moves nothing");

  // Working: At work. Then done and new: back in its place in Now, the rest unmoved; seen, there still.
  await change(quiet, { status: "working" });
  check(where, await until(p, (id) => !!document.querySelector(`.today-working .tcard[data-id=${id}]`), quiet) && same(await ids(p, ".today-now"), now.filter((id) => id !== quiet)),
        "working: At work");
  await change(quiet, { status: "idle", unseen: true, today: { state: "done" } });
  check(where, await until(p, (now) => JSON.stringify([...document.querySelectorAll(".today-now .tcard[data-id]")].map((c) => c.dataset.id)) === JSON.stringify(now), now)
        && /Done/.test(await pill(quiet)) && same(await ids(p, ".today-working"), lists.working), "stopped, done and new: back in its place in Now, the rest unmoved");
  await change(quiet, { unseen: false });
  check(where, await until(p, (id) => !todayParts(app.view).fresh.some((s) => s.id === id) && !/new/.test(document.querySelector(`.tcard[data-id=${id}] .tpill`).textContent), quiet)
        && same(await ids(p, ".today-now"), now), "seen: there still");
  // One for later working: At work too (For later gone with its last); asking: back in For later, its head saying so.
  await change("proj-later", { status: "working" });
  check(where, await until(p, () => !!document.querySelector(".today-working .tcard[data-id=proj-later]") && !document.querySelector(".today-forlater")
                                   && /2 working · 1 running/.test(document.querySelector(".today-working .tsec-head").textContent)),
        "one in For later working: At work too (2 working · 1 running)");
  const needsWas = await p.evaluate(() => todayCount(app.view));
  await change("proj-later", { status: "waiting", asks: "Claude asks to run x" });
  await until(p, () => !!document.querySelector(".tcard.k-ask[data-id=proj-later]"));
  check(where, same(await ids(p, ".today-forlater"), ["proj-later"]) && !(await ids(p, ".today-now")).includes("proj-later"), "then asking: back in For later, not up in Now");
  check(where, /^For later\s*1\s*1 needs you$/i.test((await text(p, ".today-forlater .tsec-head")).trim()), `and its head says so (${(await text(p, ".today-forlater .tsec-head")).replace(/\s+/g, " ")})`);
  const asked = await tabs(p);
  check(where, asked.all === needsWas + 1 && asked.tabs[1][2] === `Projects${asked.now}` && asked.inNow === asked.now && await p.evaluate(() => !!document.querySelector(".today-forlater .ticket.yours[data-id=proj-later]")),
        `it's your move (${needsWas} → ${asked.all}): its card lit, the tab still counting Now, not it (${JSON.stringify(asked.tabs)})`);
  await change("proj-later", { status: "idle", asks: "" });
  check(where, await until(p, () => !!document.querySelector(".today-forlater .tcard[data-id=proj-later]") && !/need/.test(document.querySelector(".today-forlater .tsec-head").textContent)),
        "answered: in For later, its head quiet");
  // New (it answered, unseen): up in Now until you see it, then back in For later.
  await change("proj-later", { unseen: true, today: { state: "done" } });
  check(where, await until(p, () => !!document.querySelector(".today-now .tcard[data-id=proj-later]")), "one in For later, new: up in Now");
  check(where, !(await p.$(".today-forlater .tcard[data-id=proj-later]")), "and not in For later too");
  await p.evaluate(() => document.querySelector(".tcard[data-id=proj-later]").scrollIntoView({ block: "center" }));
  await p.screenshot({ path: path.join(SHOTS, `${where}-later-new.png`) });
  await p.evaluate(() => { board.scroll.scrollTop = 0; });
  await change("proj-later", { unseen: false, today: { state: "" } });
  check(where, await until(p, () => !!document.querySelector(".today-forlater .tcard[data-id=proj-later]") && !document.querySelector(".today-now .tcard[data-id=proj-later]")),
        "seen: back in For later");
  const moved = now.filter((id) => id !== quiet && id !== "proj-perm" && id !== now[0]).pop();
  await change(moved, { today: { you_at: Math.floor(Date.now() / 1000) } });
  const wrote = await ids(p, ".today-now");
  check(where, wrote[0] === moved && same(wrote.slice(1), now.filter((id) => id !== moved)), `you wrote to it: first in Now (${wrote.join(", ")})`);

  // Moved by you (the chat's menu: Pinned, Now, For later): pinned first in Now, for later, back in Now.
  const prio = (id, level) => p.evaluate(({ id, level }) => priorityNow(row(id), level), { id, level });
  await p.route("**/priority", (r) => r.fulfill({ json: {} }));
  await prio("proj-perm", "high");
  check(where, await until(p, () => !!document.querySelector(".today-now .tcard[data-id=proj-perm] .prio.high")), "pinned: its flag on");
  await change("proj-perm", { priority: "high" });
  check(where, await until(p, () => document.querySelector(".today-now .tcard[data-id]").dataset.id === "proj-perm"), "pinned: first in Now");
  await prio("proj-perm", "normal");
  check(where, await until(p, () => !document.querySelector(".tcard[data-id=proj-perm] .prio.high")), "Now: its flag off");
  await change("proj-perm", { priority: "normal" });
  await prio("proj-done2", "low");
  check(where, await until(p, () => !!document.querySelector(".today-forlater .tcard[data-id=proj-done2]") && !document.querySelector(".today-now .tcard[data-id=proj-done2]")),
        "For later: there, not in Now");
  await change("proj-done2", { priority: "low" });
  await p.evaluate(() => { document.querySelector(".today-forlater").open = true; document.querySelector(".today-forlater").scrollIntoView(); });
  await p.screenshot({ path: path.join(SHOTS, `${where}-for-later.png`) });
  await prio("proj-done2", "normal");
  check(where, await until(p, () => !!document.querySelector(".today-now .tcard[data-id=proj-done2]")), "Now again: back in Now");
  await change("proj-done2", { priority: "normal", unseen: true });
  check(where, await until(p, () => !!document.querySelector(".today-now .tcard[data-id=proj-done2]") && todayParts(app.view).fresh.some((s) => s.id === "proj-done2")
                                   && document.querySelector(".tcard[data-id=proj-done2]").classList.contains("unseen")), "done, not seen yet (its bar): in Now");
  await prio("proj-done2", "low");
  check(where, await until(p, () => !!document.querySelector(".today-forlater .tcard[data-id=proj-done2]")), "For later on a new one: seen, so in For later");
  await change("proj-done2", { priority: "normal", unseen: false });
  await p.unroute("**/priority");
  await p.evaluate(() => { document.querySelector(".today-forlater").open = false; board.scroll.scrollTop = 0; });
  await sleep(50);
  await p.evaluate(() => uiState.open.delete("forlater"));
  // Back as the test's chats are.
  await p.evaluate((chats) => { ahead.clear(); todayUI.seen.clear(); app.view = { ...app.view, sessions: chats.map((c) => ({ ...c })) }; refresh(); }, CHATS);
  check(where, await until(p, () => !!document.querySelector(".today-now .tcard[data-id=proj-done2]") && !!document.querySelector(".today-forlater .tcard[data-id=proj-later]")
                                   && !!document.querySelector(".today-now .tcard.k-fresh[data-id=proj-fresh]") && !!document.querySelector(".today-working .tcard[data-id=proj-work]")),
        "back as it was");
}

// The list comes every second or so while chats work: the board isn't drawn
// again for what it doesn't show (a working chat's last second, its step),
// its cards keep their order, and what does change waits for your finger
// to lift (a card moved under a tap opened the one next to it, or under it).
async function steady(p, where) {
  await tab(p, "projects");
  const r = await p.evaluate(async () => {
    const card = document.querySelector(".board-today .tcard");
    const order = () => [...document.querySelectorAll(".board-today .tcard")].map((c) => c.dataset.id || c.innerText.slice(0, 30)).join("|");
    const before = order();
    const orig = app.view;
    const parts = document.querySelector(".today-home-projects");
    const tabs = document.querySelector(".board-switch").firstElementChild;
    const tick = (f) => { app.view = JSON.parse(JSON.stringify(app.view)); app.view.sessions.forEach(f); refresh(); };
    tick((s) => { if (s.today) s.today.at = Math.floor(s.today.at / 60) * 60 + 30; s.doing = { tool: "Read", input: "x" }; });
    tick((s) => { if (s.today) s.today.at += 15; });
    const kept = card.isConnected && parts.isConnected && tabs.isConnected && order() === before;
    // A finger down: the news waits; lifted, it's drawn.
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    let ran = 0;
    uiWhenStill("test", () => { ran++; });
    const waited = ran === 0;
    document.body.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    await new Promise((ok) => setTimeout(ok, 200));
    const stillWaits = ran === 0;
    await new Promise((ok) => setTimeout(ok, 500));
    app.view = orig; refresh();      // (its times as they were: a stalled one 4 days, not a few seconds less)
    return { kept, waited, stillWaits, ran };
  });
  check(where, r.kept, "a working chat's every second: the board, its tab and its tabs stay, in their order");
  // The keys on a card, or a group's head: drawn again (its pill changed, a
  // card before it gone), they stay on that one, not on the place it was.
  const f = await p.evaluate(() => {
    const was = app.view;
    const go = [...document.querySelectorAll(".board-today .today-home-projects .tcard[data-id] > .today-go")].filter(shown);
    const target = go[go.length - 1];
    const id = target.closest("[data-id]").dataset.id;
    target.focus();
    const first = go[0].closest("[data-id]").dataset.id;
    const v = JSON.parse(JSON.stringify(app.view));
    v.sessions = v.sessions.filter((s) => s.id !== first || s.id === id);
    v.sessions.forEach((s) => { if (s.id === id && s.today) s.today.at -= 3600; });
    app.view = v; todayRedraw();
    const a = document.activeElement;
    const card = a.closest("[data-id]");
    const onCard = !!card && card.dataset.id === id && a.matches(".today-go");
    const sum = document.querySelector(".board-today details.tsec > summary");
    let onHead = true;
    if (sum) {
      sum.focus();
      app.view = JSON.parse(JSON.stringify(app.view)); app.view.sessions.forEach((s) => { s.task = (s.task || "") + " "; }); todayRedraw();
      onHead = document.activeElement.matches("details.tsec > summary");
    }
    app.view = was; todayRedraw();
    return { onCard, onHead, id, now: card && card.dataset.id };
  });
  check(where, f.onCard && f.onHead, `the keys stay on their card, and on a group's head, over a redraw (${JSON.stringify(f)})`);
  // l into a card, l along its buttons, h back, h out; l again, h out (Esc isn't a move).
  // (On Projects: a question's card has its answers. On Agents a row has none.)
  await tab(p, "agents");
  check(where, await p.evaluate(() => [...document.querySelectorAll(".board-today .tcard")].every((x) => !cardInside(x).length)),
        "Agents: a row has no button (a tap opens its chat, its quests beside it)");
  await tab(p, "projects");
  const inCard = await p.evaluate(() => { const c = [...document.querySelectorAll(".board-today .tcard")].find((x) => cardInside(x).length >= 2); c.querySelector(".today-go").focus(); return c.dataset.id || "#task"; });
  const at = () => p.evaluate(() => { const a = document.activeElement, c = a.closest(".tcard"); return [a.matches(".today-go") ? "head" : cardInside(c).indexOf(a), (c && c.dataset.id) || "#task"]; });
  const seen = [];
  for (const k of ["l", "l", "h", "h", "l", "h"]) { await p.keyboard.press(k); seen.push(await at()); }
  const part = await p.evaluate(() => boardPartOf());
  check(where, JSON.stringify(seen.map((x) => x[0])) === JSON.stringify([0, 1, 0, "head", 0, "head"]) && seen.every((x) => x[1] === inCard) && part === "projects",
        `l into a card (a question's, its answers) and along it, h back and out; the keys stay in Projects (${JSON.stringify([inCard, seen, part])})`);
  // The browser's focus lost (the window left for a screenshot and came
  // back, a click on nothing, a button Safari doesn't focus): the card stays
  // lit, and j goes on from it to the next, k back to it.
  const stopAt = () => p.evaluate(() => { const l = document.querySelector(".board-today .ui-sel");
    return l ? boardStops().indexOf(l.matches("summary") ? l : l.querySelector(":scope > .today-go")) : -1; });
  const was = await stopAt();
  await p.evaluate(() => document.activeElement.blur());
  const kept = await p.evaluate(() => { const l = document.querySelector(".board-today .ui-sel"); return !!l && (l.dataset.id || "#task") && getComputedStyle(l).boxShadow !== "none"; });
  await p.keyboard.press("j");
  const next = await stopAt();
  await p.evaluate(() => document.activeElement.blur());
  await p.keyboard.press("k");
  const back = await at();
  check(where, was >= 0 && kept && next === was + 1 && back[0] === "head" && back[1] === inCard,
        `focus lost: the card still lit, j to the next, k back (${JSON.stringify({ was, kept, next, back, inCard })})`);
  // Each of the ways the focus goes off the board, with a mouse: j still
  // moves from the card lit. As Safari: a button clicked isn't focused.
  const off = await p.evaluate(() => {
    const safari = (e) => { if (e.target.closest("button")) e.preventDefault(); };
    addEventListener("mousedown", safari, true);
    window.__safari = safari;
    return true;
  });
  const ways = { "nothing": () => p.evaluate(() => { board.scroll.focus(); }),
                 "the bar": () => p.evaluate(() => document.activeElement.blur()),
                 "a box gone": () => p.evaluate(() => { const t = document.createElement("textarea"); document.body.append(t); t.focus(); t.remove(); }) };
  const moved = {};
  for (const [name, go] of Object.entries(ways)) {
    await p.evaluate(() => boardFocus(boardStops()[1]));
    await go();
    const lit = await stopAt();
    await p.keyboard.press("j");
    moved[name] = [lit, await stopAt()];
  }
  await p.evaluate(() => removeEventListener("mousedown", window.__safari, true));
  // Into a card (l): its button lit whatever the focus does; lost, l goes
  // on from it, h back.
  await p.evaluate((id) => { const c = [...document.querySelectorAll(".board-today .tcard")].find((x) => (x.dataset.id || "#task") === id); boardFocus(c.querySelector(".today-go")); }, inCard);
  await p.keyboard.press("l");
  const lit1 = await p.evaluate(() => { const l = document.querySelector(".board-today .ui-in"); return l ? [cardInside(l.closest(".tcard")).indexOf(l), getComputedStyle(l).outlineStyle !== "none"] : null; });
  await p.evaluate(() => document.activeElement.blur());
  await p.keyboard.press("l");
  const lit2 = await p.evaluate(() => { const l = document.querySelector(".board-today .ui-in"); return l ? cardInside(l.closest(".tcard")).indexOf(l) : -1; });
  await p.keyboard.press("h");
  await p.keyboard.press("h");
  check(where, lit1 && lit1[0] === 0 && lit1[1] && lit2 === 1, `into a card: its button lit, l goes on from it with the focus lost (${JSON.stringify([lit1, lit2])})`);
  check(where, off && Object.values(moved).every(([a, b]) => a === 1 && b === 2), `focus off the board any way: lit stays, j moves on (${JSON.stringify(moved)})`);
  check(where, r.waited && r.stillWaits && r.ran === 1, `the list's news waits for the finger to lift and its tap (${JSON.stringify(r)})`);
}

// A chat whose turn was cut off (the machine ran out of memory): asleep
// since, yet "Interrupted", not its last when, Ready or Asleep: on its card,
// on its open chat's bar, and over the box you type in.
async function interrupted(p, where) {
  const set = (o) => p.evaluate((o) => { app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "proj-later" ? { ...x, ...o } : x)) }; refresh(); }, o);
  await tab(p, "projects");
  const needs = await p.evaluate(() => todayCount(app.view));
  await set({ interrupted: true, sleeping: true });
  check(where, await until(p, () => { const c = document.querySelector(".today:not([hidden]) .tcard[data-id=proj-later] .tpill");
                                       return !!c && c.textContent === "Interrupted" && c.classList.contains("t-warn"); }), "a turn cut off: its card says Interrupted");
  check(where, await p.evaluate((n) => todayCount(app.view) === n + 1 && todayParts(app.view).fresh.some((s) => s.id === "proj-later")
    && !!document.querySelector(".board-today .ticket.yours[data-id=proj-later]")
    && document.querySelector('.board-switch [data-tab="projects"] .tab-count').textContent === String(document.querySelectorAll(".board-today .today-now .tcard[data-id]").length), needs),
        "it needs you (Resume): its card lit, up in Now and on the tab's number");
  check(where, await p.evaluate(() => !!document.querySelector(".today-now .tcard[data-id=proj-later]") && !document.querySelector(".today-forlater .tcard[data-id=proj-later]")),
        "one for later: up in Now until it's carried on");
  check(where, await p.evaluate(() => statusWords(row("proj-later")) === "Interrupted" && statusTone(row("proj-later")) === "interrupted"), "its state in words: Interrupted, asleep or not");
  await p.evaluate(() => { const c = document.querySelector(".today:not([hidden]) .tcard[data-id=proj-later]"); const sec = c && c.closest("details"); if (sec) sec.open = true; c && c.scrollIntoView(); });
  check(where, await until(p, () => [...document.querySelectorAll(".today:not([hidden]) .tcard[data-id=proj-later] .tbtn.resume.primary")].some((b) => b.textContent === "Resume")), "its card: Resume");
  await p.screenshot({ path: path.join(SHOTS, `${where}-interrupted.png`) });
  const sentBefore = p.posts.length;
  await p.evaluate(() => document.querySelector(".today:not([hidden]) .tcard[data-id=proj-later] .tbtn.resume").click());
  check(where, await until(p, () => /Resumed/.test(document.querySelector(".today:not([hidden]) .tcard[data-id=proj-later]").textContent)), "Resume tapped: Resumed");
  check(where, p.posts.slice(sentBefore).some((x) => /proj-later\/send/.test(x.url) && x.body.text === "Carry on where you were cut off"), "it sent: Carry on where you were cut off");
  await unsent(p);
  // Folded again, as it was (For later starts folded).
  await p.evaluate(() => { todayUI.told.delete("proj-later"); document.querySelectorAll(".today-forlater").forEach((d) => { d.open = false; }); uiState.open.delete("forlater"); todayRedraw(); });
  await p.evaluate(() => todayOpen(row("proj-later")));
  check(where, await until(p, () => [...document.querySelectorAll(".head-state .tpill")].some((x) => x.offsetParent && x.textContent === "Interrupted")), "its chat's bar: Interrupted");
  check(where, await until(p, () => [...document.querySelectorAll(".chat-dock .dock-note.interrupted")].some((x) => x.offsetParent && /Interrupted before it finished/.test(x.textContent))
                                     && ![...document.querySelectorAll(".chat-dock .dock-note")].some((x) => x.offsetParent && /Asleep to save memory/.test(x.textContent))),
        "over the box: interrupted before it finished (not Asleep too)");
  await p.screenshot({ path: path.join(SHOTS, `${where}-interrupted-open.png`) });
  const before = p.posts.length;
  check(where, await p.evaluate(() => { const b = [...document.querySelectorAll(".chat-dock .dock-note.interrupted .resume")].find((x) => x.offsetParent); if (b) b.click(); return !!b; }), "in the chat: Resume");
  check(where, await until(p, () => true) && p.posts.slice(before).some((x) => /proj-later\/send/.test(x.url) && x.body.text === "Carry on where you were cut off"), "the chat's Resume sent it too");
  await sleep(300);
  await unsent(p);
  await p.evaluate(() => go("#/"));
  await until(p, () => !(app.desk ? desk.current : app.session));
  check(where, await until(p, () => board.tab === "projects" && !!document.querySelector(".board-today .today-home-projects .tcard[data-id=proj-later]")),
        "back from its chat: the board on Projects still, where it was opened");
  // What it waited on in the background stopped with its Claude (a CI watch):
  // its chat says what, and so does its card's pill.
  await set({ interrupted: true, sleeping: true, cut: "Watch the PR's CI checks until they finish" });
  check(where, await p.evaluate(() => /^Stopped before it ended: Watch the PR's CI checks until they finish\. Resume/.test(todayInterruptedPill(row("proj-later") || { cut: "" }).title)),
        "a run cut: its pill says what stopped before it ended");
  await p.evaluate(() => todayOpen(row("proj-later")));
  check(where, await until(p, () => [...document.querySelectorAll(".chat-dock .dock-note.interrupted")].some((x) => x.offsetParent
                                     && /Stopped before it ended: Watch the PR's CI checks until they finish\./.test(x.textContent))),
        "and over the box in its chat");
  await p.screenshot({ path: path.join(SHOTS, `${where}-cut-open.png`) });
  await p.evaluate(() => go("#/"));
  await until(p, () => !(app.desk ? desk.current : app.session));
  await set({ interrupted: false, sleeping: false, cut: "" });
  check(where, await until(p, () => { const c = document.querySelector(".today:not([hidden]) .tcard[data-id=proj-later] .tpill"); return !c || c.textContent !== "Interrupted"; }), "carried on: not Interrupted any more");
}

async function common(p, where) {
  await running(p, where);
  await interrupted(p, where);
  await steady(p, where);
  // Agents: your assistant's row on top, and that's all: what's his for you is on his board.
  await tab(p, "agents");
  check(where, /^Agents\s*\d*\s*Projects\s*\d*$/.test((await text(p, ".board-switch")).trim()), `the tabs: Agents | Projects, each its number (${JSON.stringify(await text(p, ".board-switch"))})`);
  const ta = await text(p, ".today:not([hidden])");
  check(where, !/Submit it now\?/.test(ta) && !/For later/.test(ta) && !(await p.$(".board-today .tcard[data-id^=proj-]")), "Agents: no project's chat on it");
  check(where, !/Waiting on you|valuation|per-minute|fellowship|Commitments/i.test(ta) && !(await p.$(".board-today .today-waiting, .board-today .k-waiting, .board-today .k-due, .board-today .k-chase, .board-today .bsec-more, .board-today .today-more")),
        `no commitment on the home, none of what waits on you: it's on his board, beside his chat (${JSON.stringify(ta)})`);
  check(where, await p.evaluate(() => { const r = document.querySelector(".today-home-agents .home-agents > .ticket:first-child > .tcard.k-assistant[data-id=me-jaken]");
    return !!r && !/Complete/.test(r.innerText) && !r.querySelector(".agent-board, .tbtn, .ui-news, .tcard-yours") && !document.querySelector('.board-switch [data-tab="agents"] .tab-count'); }),
        "your assistant: the first in Agents, never to finish; nothing new from him, no dot and no number, whatever's on his board");
  // He wrote (12 messages, say): a dot on his row, one, never how many he wrote, and he's one on Agents' number; seen, both gone.
  const jaken = (o) => p.evaluate((o) => { window.__rows = { ...(window.__rows || {}), "me-jaken": o }; app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "me-jaken" ? { ...x, news: false, unread: 0, ...o } : x)) }; refresh(); }, o);
  await jaken({ news: true, unread: 12, said: "The invoice is ready to send" });
  check(where, await until(p, () => !!document.querySelector(".tcard[data-id=me-jaken] .ui-news")), "something new from him: a dot on his row");
  const dot = await p.evaluate(() => { const r = document.querySelector(".tcard[data-id=me-jaken]"), d = r.querySelectorAll(".ui-news"), b = d[0].getBoundingClientRect();
    return { n: d.length, text: d[0].textContent, tab: (document.querySelector('.board-switch [data-tab="agents"] .tab-count') || {}).textContent, seen: b.width > 0 && b.width < 16 && Math.abs(b.width - b.height) < 1, row: r.innerText, label: r.querySelector(".today-go").getAttribute("aria-label"), tabs: document.querySelector(".board-switch").innerText }; });
  check(where, dot.n === 1 && !dot.text && dot.seen && !/12/.test(dot.row + dot.tabs) && dot.tab === "1" && /something new/.test(dot.label), `one dot, and 1 on Agents, however many he wrote (${JSON.stringify(dot)})`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-agents-news.png`) });
  await jaken({ said: "" });
  check(where, await until(p, () => !document.querySelector(".tcard[data-id=me-jaken] .ui-news")), "seen: the dot's gone");
  check(where, !(await p.$('.board-switch [data-tab="agents"] .tab-count')), "and the number with it");
  check(where, !(await p.$(".board-today .today-all, .board-today .today-summary, .board-today .ui-filter")), "no Complete all on Agents, no Needs you: nothing over it");
  check(where, await p.evaluate(() => !document.querySelector(".tcard.unseen")), "nothing unseen on Agents: nothing lit");
  check(where, await p.evaluate(() => !document.querySelector(".today-opt.primary")), "no option is pushed on you (Agents)");
  await p.evaluate(() => { document.querySelectorAll(".toast:not(.undo-toast)").forEach((t) => t.remove()); board.scroll.scrollTop = 0; });
  await p.screenshot({ path: path.join(SHOTS, `${where}-agents.png`) });
  // Projects: every other chat, At work, Now, For later at the end.
  await tab(p, "projects");
  const t = await text(p, ".today:not([hidden])");
  check(where, /At work/i.test(t) && /\bNow\b/i.test(t) && /For later/i.test(t) && !(await p.$(".board-today .tcard[data-id=me-jaken]")) && !/per-minute/.test(t), "Projects: At work, Now, For later at its end, no agent on it");
  check(where, /Submit it now\?/.test(await text(p, ".today-now")) && /Claude asks to run gcloud/.test(await text(p, ".today-now")), "a chat's question and a permission are your move: in Now");
  check(where, /Study: T3 vs amarchy/.test(await text(p, ".today-now")) && /Stalled/.test(await text(p, ".today-now .tcard[data-id=proj-quiet]")), "done chats in Now; a stalled one says so");
  check(where, /^Complete all 2$/.test((await text(p, ".today-now .tsec-head .today-all")).trim()) && !(await p.$(".today-summary .today-all")), "Complete all, with two done, in Now's head");
  check(where, /stale cookie/.test(await text(p, ".today-now .tcard.k-fresh[data-id=proj-fresh]")), "finished but not seen: it needs you, with what it said");
  const notSeen = await p.evaluate(() => {
    const c = document.querySelector(".tcard.k-fresh[data-id=proj-fresh]"), seen = document.querySelector(".today-now .tcard[data-id]:not(.unseen)");
    if (!c || !seen) return null;
    const cs = getComputedStyle(c), ss = getComputedStyle(seen);
    return { unseen: c.classList.contains("unseen"), bar: /^rgba?\([^)]*\) 4px 0px 0px 0px inset$/.test(cs.boxShadow.trim()),      // (one shadow: the bar, no glow)
             ground: cs.backgroundImage === ss.backgroundImage && cs.backgroundColor === ss.backgroundColor, rule: cs.borderTopColor === ss.borderTopColor,
             name: getComputedStyle(c.querySelector(".tcard-title")).fontWeight === getComputedStyle(seen.querySelector(".tcard-title")).fontWeight,
             animated: c.getAnimations().length, pill: !c.querySelector(".tpill.t-new, .tpill-beat"), shadow: cs.boxShadow };
  });
  check(where, !!notSeen && notSeen.unseen && notSeen.bar && notSeen.ground && notSeen.rule && notSeen.name && !notSeen.animated && notSeen.pill,
    `not seen yet: a fat bar down its left edge, nothing else (its ground, rule, name as a seen card's; no glow, no breath, no New pill) (${JSON.stringify(notSeen)})`);
  check(where, await p.evaluate(() => !!document.querySelector(".tcard.k-ask.unseen[data-id=proj-ask]")), "a question you haven't seen: lit too");
  check(where, await p.evaluate(() => [...document.querySelectorAll(".tcard.unseen")].every((c) => ["proj-fresh", "proj-ask"].includes(c.dataset.id))),
        "only what you haven't seen is lit");
  check(where, await p.evaluate(() => { const a = document.querySelector(".tcard.k-done a.tbtn"); return !!a && a.href === "https://github.com/x/y/pull/1" && /Open the PR/.test(a.innerText); }), "a done chat's Review: the link its reply gave");
  const fresh = await tabs(p), nowWas = await ids(p, ".today-now");
  // Seen without opening: off your move, where it was.
  await p.evaluate(() => { const c = document.querySelector(".tcard[data-id=proj-fresh]"); [...c.querySelectorAll(".tbtn")].find((b) => b.innerText === "Seen").click(); });
  check(where, await until(p, () => !document.querySelector(".tcard.k-fresh[data-id=proj-fresh]") && !!document.querySelector(".today-now .tcard[data-id=proj-fresh]"))
        && JSON.stringify(await ids(p, ".today-now")) === JSON.stringify(nowWas), "Seen: off your move, in its place in Now");
  // (And the server's lists say so from now on, as a real one's would: not new again in 30 s, when the app lets go of what it marked here.)
  await p.evaluate(() => { window.__rows = { ...(window.__rows || {}), "proj-fresh": { unseen: false } }; });
  check(where, await p.evaluate(() => !document.querySelector(".tcard.unseen[data-id=proj-fresh]")), "seen: no longer lit");
  const seenNow = await tabCounts(p, where, "seen");
  check(where, seenNow.projects === fresh.projects - 1 && seenNow.agents === fresh.agents, `seen: one less your move on Projects, Agents as it was (${fresh.projects} → ${seenNow.projects})`);
  check(where, await p.evaluate(() => [...document.querySelectorAll(".today-home-projects .tcard[data-id]")].every((c) => (c.querySelector(".tcard-chip") || {}).textContent === projectName(row(c.dataset.id).repo))),
        "every card names its project, in each list");
  check(where, await p.evaluate(() => !document.querySelector(".today-opt.primary")), "no option is pushed on you");
  // Projects in sight (the board scrolls inside: a shot of the whole part is blank past the screen).
  await p.evaluate(() => { document.querySelectorAll(".toast:not(.undo-toast)").forEach((t) => t.remove()); board.scroll.scrollTop = 0; });
  await p.screenshot({ path: path.join(SHOTS, `${where}-projects.png`) });

  // An answer: off the page at once, with Undo; sent once Undo's gone.
  check(where, await click(p, ".tcard.k-ask .tbtn", "Submit"), "a question's option tapped");
  check(where, await until(p, () => !/Submit it now\?/.test(document.querySelector(".today:not([hidden])").innerText) && !!document.querySelector(".undo-toast")), "it goes, Undo up");
  check(where, !p.posts.some((x) => /proj-ask\/send/.test(x.url)), "not sent yet");
  await sleep(4200);
  const sent = p.posts.find((x) => /proj-ask\/send/.test(x.url));
  check(where, !!sent && sent.body.text === "Submit it now", `then sent to the chat (${JSON.stringify(sent && sent.body)})`);
  // (No Claude takes it here: idle again, and answered still, as while a real one wakes.)
  await unsent(p);
  await p.evaluate(() => { todayAnswered("proj-ask"); todayRedraw(); });

  // A permission: Allow, Undo, it comes back; Allow again, it goes.
  check(where, await click(p, ".tcard.k-ask .tbtn", "Allow"), "Allow, right on its card");
  await p.evaluate(() => [...document.querySelectorAll(".undo-toast .text-btn")].pop().click());
  check(where, await until(p, () => /Claude asks to run gcloud/.test(document.querySelector(".today:not([hidden])").innerText)), "Undo: it's back");
  await click(p, ".tcard.k-ask .tbtn", "Allow");
  await sleep(4000);
  const allowed = p.posts.find((x) => /proj-perm\/answer/.test(x.url));
  check(where, !!allowed && allowed.body.choice === "allow" && allowed.body.request_id === "req-1", "allowed, once");
  const left = await tabCounts(p, where, "answered, allowed, seen");
  check(where, left.projects === 0 && left.lit === 0 && left.agents === 3 && await p.evaluate(() => !document.querySelector(".ui-filter")
                                                                                && !!board.box.querySelector(".today-working") && !!board.box.querySelector(".today-now")),
        `nothing left for you on Projects: no card lit, every list as it was; the 3 on Jaken's board as they were (${JSON.stringify(left)})`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-nothing-needs-you.png`) });

  // Agents: your assistant's commitments, dealt with as his quests, beside his chat.
  await tab(p, "agents");
  // Your score before anything's done today: a 3-day streak at risk, 0 of your goal of 5; a stalled chat cools it.
  check(where, await until(p, (sel) => { const x = document.querySelector(`${sel}.risk.cool`); return x && /3/.test(x.innerText) && /0\/5/.test(x.innerText); }, SCORE),
        `the score on the bar: a 3-day streak at risk, 0/5, cooled by a stalled chat (${await p.evaluate((sel) => { const x = document.querySelector(sel); return x && x.className + " " + JSON.stringify(x.innerText) + " " + JSON.stringify(app.view.missions.goal); }, SCORE)})`);
  const before = await p.evaluate(() => todayCount(app.view));
  // A tap on his row: his chat, his quests with it (left of it on a
  // computer, by themselves; the phone's Quests on its bar): the commitment
  // due first is the main quest, with its buttons; the others due now, side quests.
  check(where, await openJaken(p), `a tap on Jaken's row: his chat, his quests ${where === "phone" ? "a tap away, a dot on their button, no number" : "left of it"}`);
  const PANE = () => p.evaluate(() => {
    const el = [...document.querySelectorAll(".board-pane")].find((x) => x.offsetParent), c = el.querySelector(".quest-main .tcard");
    return { giver: el.querySelector(".quest-giver h2").textContent, level: (el.querySelector(".quest-player") || { getAttribute: () => "" }).getAttribute("aria-label"),
             main: c && c.querySelector(".tcard-title").textContent, buttons: c && [...c.querySelectorAll(".tbtn")].map((b) => b.innerText.trim()).join("|"), text: c && c.innerText.replace(/\s+/g, " "),
             xp: (el.querySelector(".quest-main .quest-tag") || {}).textContent, sides: [...el.querySelectorAll(".quest-side-title > span")].map((x) => x.textContent),
             more: [...el.querySelectorAll(".quest-board")].map((x) => x.textContent.trim()), lit: document.querySelector(".head-quests").classList.contains("on"),
             side: app.desk ? !!el.closest(".quest-panel") : !!el.closest(".view") };
  });
  const pane = await PANE();
  check(where, /has a quest for you/.test(pane.giver) && /^Level 2, Squire: 10 \/ 100 XP$/.test(pane.level) && pane.lit && pane.side, `Jaken has a quest for you, your level over it; Quests lit on his bar (${JSON.stringify(pane)})`);
  check(where, pane.main === "Fix the per-minute calc" && /20 XP/.test(pane.xp) && /^Ask Jaken…\|New chat…\|Done$/.test(pane.buttons) && /yesterday|1 day/.test(pane.text),
        `the late one is the main quest: how late, its XP, its buttons: Ask Jaken…, New chat…, Done (${pane.text})`);
  check(where, JSON.stringify(pane.sides) === JSON.stringify(["the valuation doc", "Submit the fellowship"]), `the other two due now are side quests, the sooner first (${pane.sides})`);
  check(where, JSON.stringify(pane.more) === JSON.stringify(["See the whole board"]), `and the rest a tap away (${pane.more})`);
  check(where, await p.evaluate(() => [...document.querySelectorAll(".board-pane .tcard.k-chase .tcard-meta, .board-pane .tcard.k-due .tcard-meta")].filter((m) => m.offsetParent)
    .every((m) => m.getBoundingClientRect().height < 2.6 * parseFloat(getComputedStyle(m).lineHeight || "16") || m.getBoundingClientRect().height < 48)),
        "a commitment's when and its buttons fit beside his chat: no word a line");
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, `${where}-commitments-pane.png`) });
  check(where, await tapIn(p, "per-minute", "Done"), "a quest's Done tapped");
  check(where, await until(p, () => /\+20 XP/.test((document.querySelector(".quest-fly") || {}).textContent || "")), "a commitment done is a quest cleared: +20 XP off its card");
  check(where, await until(p, () => /^Level 2, Squire: 30 \/ 100 XP$/.test([...document.querySelectorAll(".quest-player")].find((x) => x.offsetParent).getAttribute("aria-label"))), "and on your level");
  check(where, await p.evaluate((n) => todayCount(app.view) === n - 1 && ((board.switchEl.querySelector('[data-tab="agents"] .tab-count') || {}).textContent || "0") === String(homeTabCount(app.view, "agents")), before),
        `told your assistant: off your move at once; Agents' number is who wrote, not this (was ${before})`);
  check(where, !(await p.$(".mission")) && await p.evaluate(() => missionsNow().n === 0), "your missions don't count it: only merges do");
  await sleep(300);
  const done = p.posts.find((x) => /today\/loop/.test(x.url) && x.body.action === "done");
  check(where, !!done && done.body.key === "late1", "Done goes to your assistant, by the loop's key");
  const next = await PANE();
  check(where, next.main === "the valuation doc" && next.sides.join() === "Submit the fellowship" && /^Follow up\|Ask Jaken…\|New chat…\|Done$/.test(next.buttons) && /Felipe/.test(next.text),
        `gone from his quests, the next one in its place: whom to follow up, and Follow up on it (${JSON.stringify(next)})`);
  check(where, await tapIn(p, "valuation", "Follow up"), "Follow up tapped");
  await sleep(300);
  check(where, p.posts.some((x) => /today\/loop/.test(x.url) && x.body.action === "chase" && x.body.key === "wait1"), "the follow-up goes to your assistant");
  check(where, await mainQuest(p, "Submit the fellowship"), "with that one his, the next is the main quest");
  check(where, await tapIn(p, "Submit the fellowship", "Ask Jaken…"), "Ask Jaken… tapped");
  check(where, await until(p, () => [...document.querySelectorAll(".board-pane .tcard-ask")].some((x) => x.offsetParent)), "its box, in his quests");
  // (Its box isn't focused by the tap there: today.js todayLoop's ask() looks for it under .today only, the home's. Tapped, as you would.)
  await p.click(".board-pane .tcard-ask");
  await p.keyboard.type("Draft it for me tonight");
  await p.keyboard.press("Enter");
  await sleep(300);
  const asked = p.posts.find((x) => /today\/loop/.test(x.url) && x.body.action === "ask");
  check(where, !!asked && asked.body.key === "tom1" && asked.body.text === "Draft it for me tonight", `what to do goes to your assistant (${JSON.stringify(asked && asked.body)})`);
  // All three dealt with: no quest left, and the whole board a tap away, in the home's place (#/b/commitments).
  check(where, await until(p, () => /No quests/.test(([...document.querySelectorAll(".quest-none")].find((x) => x.offsetParent) || { textContent: "" }).textContent)), "all three dealt with: no quests, a fire to rest by");
  await p.screenshot({ path: path.join(SHOTS, `${where}-no-quests.png`) });
  await p.evaluate(() => [...document.querySelectorAll(".board-pane .quest-board")].find((b) => b.offsetParent).click());
  check(where, await until(p, () => boardsUI.open === "commitments" && here() === "#/b/commitments" && !!document.querySelector(".board-today .ui-kanban")
                                    && !!document.querySelector(".board-today").offsetParent && !document.querySelector(".today-home-agents")),
        "See the whole board: in the home's place (#/b/commitments)");
  check(where, /Kept by Jaken/.test(await text(p, ".ui-page-head")), "its head: kept by Jaken");
  await p.evaluate(() => boardsPickColumn(boardsLoops(), "This week"));
  check(where, await until(p, () => !!document.querySelector('.ui-kanban-col.on[data-col="This week"] .tcard.k-due')), "Commitments: This week");
  // New chat…: a chat just for it, its note optional (Enter in an empty box starts it).
  check(where, await tapIn(p, "Demo to Felipe", "New chat…"), "New chat… tapped");
  check(where, await until(p, () => document.activeElement && document.activeElement.matches(".tcard-ask") && /optional/.test(document.activeElement.placeholder)), "its box, the note optional");
  await p.screenshot({ path: path.join(SHOTS, `${where}-loop-chat.png`) });
  await p.keyboard.press("Enter");
  await sleep(300);
  const started = p.posts.find((x) => /today\/loop/.test(x.url) && x.body.action === "session");
  check(where, !!started && started.body.key === "week1" && !started.body.text, `a new chat for it goes to your assistant (${JSON.stringify(started && started.body)})`);
  check(where, /Jaken starts a chat for it/.test(await text(p, ".today:not([hidden])")), "the loop says so");
  // Back: where the board was opened from, his chat with his quests.
  await p.evaluate(() => document.querySelector(".ui-page-back").click());
  check(where, await paneOpen(p) && await p.evaluate(() => !boardsUI.open), `Back: his chat again, his quests with it (${await p.evaluate(() => [here(), boardsUI.open, app.desk ? questsAt() : app.session && app.session.mode].join(" "))})`);
  // See the whole board: there again, at the column you were on.
  await p.evaluate(() => [...document.querySelectorAll(".board-pane .quest-board")].find((b) => b.offsetParent).click());
  check(where, await until(p, () => boardsUI.open === "commitments" && here() === "#/b/commitments" && !!document.querySelector(".board-today").offsetParent
                                    && !!document.querySelector('.ui-kanban-col.on[data-col="This week"] .tcard.k-due')), "the whole board again, This week as you left it");
  // A loop whose line names its chat: Open chat, no New chat.
  check(where, !(await tapIn(p, "Try json-render", "New chat…")), "a loop with its chat: no New chat…");
  check(where, await tapIn(p, "Try json-render", "Open chat"), "Open chat tapped");
  check(where, await until(p, () => desk.current === "proj-quiet" || here() === "#/s/proj-quiet"), "its chat opens");
  await p.evaluate(() => { if (desk.current) boardBack(true); else go("#/today"); });
  await until(p, () => !desk.current && !/^#\/s\//.test(here()) && !!document.querySelector(".today:not([hidden])"));
  check(where, await until(p, () => boardsUI.open === "commitments" && !!document.querySelector(".board-today .ui-kanban")), "back from its chat: the board, where you were");
  // Back: where the board was opened from, his chat. (On the phone, Chat
  // only: the chat opened from the board in between took its way back to
  // his quests, app.js SessionView's boardsUI.fromBoard.)
  await p.evaluate(() => document.querySelector(".ui-page-back").click());
  check(where, await until(p, () => !boardsUI.open && here() === "#/s/me-jaken" && (app.desk ? desk.current : app.session && app.session.id) === "me-jaken"),
        `Back: his chat again (${await p.evaluate(() => [here(), boardsUI.open, app.desk ? questsAt() : app.session && app.session.mode].join(" "))})`);
  // His chat left: the home, on Agents still, where his board was opened;
  // with none of his commitments on it (Sent on his board until he ticks it off).
  await p.evaluate(() => (app.desk ? boardBack() : go("#/")));
  check(where, await until(p, () => !(app.desk ? desk.current : app.session) && !!document.querySelector(".board-today .today-home-agents .tcard[data-id=me-jaken]")),
        "his chat left: the home again");
  check(where, await p.evaluate(() => board.tab === "agents" && store.get("board-tab") === "agents" && !document.querySelector(".today-home-projects")), "on Agents still, where his board was opened");
  const after = await tabCounts(p, where, "his chat left");
  check(where, after.agents === before - 1 && after.all === before - 1, `the one you said is Done: off your move (${before} → ${after.all})`);
  // Opened again: his quests with it again, by themselves (every time, not the first only), none left.
  check(where, await openJaken(p, false), "his row tapped again: his quests with his chat again");
  check(where, await p.evaluate(() => !!([...document.querySelectorAll(".quest-none")].find((x) => x.offsetParent))), "the ones you dealt with still gone");
  await p.evaluate(() => (app.desk ? boardBack() : go("#/")));
  await until(p, () => !(app.desk ? desk.current : app.session) && !!document.querySelector(".board-today .today-home-agents .tcard[data-id=me-jaken]"));
  // On the phone, with no room for both, his chat always opens on the
  // conversation, whatever's new; his main quest on a strip under its head,
  // the rest a tap away.
  if (where === "phone") {
    const opens = async (o) => {
      await jaken(o);
      await p.click(".board-today .tcard[data-id=me-jaken] .today-go");
      const ok = await until(p, () => app.session && app.session.id === "me-jaken");
      const is = await p.evaluate(() => app.session && [app.session.mode, (document.querySelector(".quest-strip-title > span") || {}).textContent, !!document.querySelector(".head-quests .ui-news")].join("|"));
      await p.evaluate(() => go("#/"));
      await until(p, () => !app.session && !!document.querySelector(".board-today .today-home-agents .tcard[data-id=me-jaken]"));
      return ok && is;
    };
    await p.evaluate(() => { window.__led = boardsLedBy; boardsLedBy = (s) => (s.id === "me-jaken" ? [{ key: "posts", id: "posts", yours: 1, rev: 1, at: 1,
      columns: [{ name: "For you", yours: true, count: 1 }], cards: [{ id: "q1", title: "Pick a day", column: "For you", xp: 10, at: 1, updated: 1 }] }] : window.__led(s)); });
    const is = [await opens({ news: true, unread: 0 }), await opens({ news: true, unread: 2 }), await opens({})];
    check(where, is.every((x) => x === "chat|Pick a day|true"), `his chat opens on the conversation (a new card, his words, or neither), the main quest on its strip, a dot on Quests (${JSON.stringify(is)})`);
    await p.evaluate(() => { boardsLedBy = window.__led; });
  }
  // Your assistant ticked them off (its loops file, as the next list has
  // it): nothing is your move any more, and his row is as it was, alone.
  await p.evaluate(() => { window.__loops = []; app.view = { ...app.view, today: { ...app.view.today, loops: [] } }; refresh(); });
  check(where, await until(p, () => todayCount(app.view) === 0), "commitments ticked off: nothing's your move");
  check(where, await p.evaluate(() => { const kids = [...document.querySelector(".today-home-agents").children];
    return kids.length === 1 && kids[0].matches(".home-agents") && !!kids[0].querySelector(".tcard.k-assistant[data-id=me-jaken]") && !document.querySelector(".ui-faces, .ui-group"); }),
        "Jaken's row alone on Agents, as ever (not a face)");
  await p.screenshot({ path: path.join(SHOTS, `${where}-agents-clear.png`) });
  await p.evaluate(() => boardTab("projects"));
  check(where, await until(p, () => board.tab === "projects" && !document.querySelector(".board-today .ticket.yours") && !!document.querySelector(".board-today .today-now")),
        "and on Projects: no card lit, nothing needs you there");
  await tabCounts(p, where, "nothing for you");
  await p.evaluate(() => boardTab("agents"));

  await tab(p, "projects");
  check(where, await click(p, ".tcard.k-stale .tbtn", "Ask status"), "a stalled chat asked");
  await sleep(300);
  check(where, p.posts.some((x) => /proj-quiet\/send/.test(x.url) && /Where does this stand/.test(x.body.text)), "the ask goes to that chat");
  await unsent(p);

  // A merge comes (the server saw it): a flash by the score, which counts it; its card says Merged ✓.
  const mergedAt = Math.floor(Date.now() / 1000) - 30;
  await p.evaluate((at) => {
    window.__merges = [{ id: "proj-done", at, task: "Study: T3 vs amarchy", repo: "proj", took: 1800, kind: "merge", via: "pr", url: "https://github.com/x/y/pull/1" }];
    window.__rows = { ...(window.__rows || {}), "proj-done": { merged: { at, n: 1, via: "pr", url: "https://github.com/x/y/pull/1", pr: 1, into: "dev", since: 0 } } };
    const m = app.view.missions;
    app.view = { ...app.view, sessions: app.view.sessions.map((x) => ({ ...x, ...(window.__rows[x.id] || {}) })),
                 missions: { ...m, today: window.__merges, streak: 4, week: [...m.week.slice(0, 6), 1], total: 10 } };
    refresh();
    missionsWatch();
  }, mergedAt);
  check(where, await until(p, (sel) => /Merged ✓/.test((document.querySelector(sel) || {}).innerText || ""), FLASH, 8000), "a merge: Merged ✓ flashes by the score, on the bar");
  check(where, await until(p, (sel) => { const x = document.querySelector(sel); return x && !x.matches(".risk") && /4/.test(x.innerText) && /1\/5/.test(x.innerText); }, SCORE),
        "the score counts it: a 4-day streak, 1/5");
  check(where, /Merged ✓/.test(await text(p, ".tcard[data-id=proj-done] .tpill")), "its card: Merged ✓ and when");
  await p.screenshot({ path: path.join(SHOTS, `${where}-merged-card.png`) });

  // Its chat says so too: Merged ✓, its pull request, and Complete, one tap.
  await p.evaluate(() => todayOpen(rowOf("proj-done")));
  check(where, await until(p, () => { const d = [...document.querySelectorAll(".done-strip.merged")].find((x) => x.offsetParent); return d && /Merged ✓/.test(d.innerText) && /#1/.test(d.innerText) && /Complete/.test(d.innerText); }),
        "its chat: Merged ✓, #1, Complete");
  await sleep(400);
  await p.screenshot({ path: path.join(SHOTS, `${where}-merged-chat.png`) });
  await p.evaluate(() => { if (desk.current) boardBack(true); else go("#/today"); });
  await until(p, () => !desk.current && !/^#\/s\//.test(here()) && !!document.querySelector(".today:not([hidden])"));
  check(where, await until(p, () => board.tab === "projects" && !!document.querySelector(".board-today .today-home-projects .tcard[data-id=proj-done]")), "back from its chat: Projects, as it was");

  // Complete a merged one: mission complete, then closed (nothing to lose: no sheet), with Undo.
  check(where, await click(p, ".tcard[data-id=proj-done] .tbtn", "Complete mission"), "a merged chat's Complete mission tapped");
  check(where, await until(p, () => !!document.querySelector(".tcard.completing .tcard-complete")), "Mission complete, on its card");
  check(where, await until(p, () => !!document.querySelector(".mission .mission-kicker") && /Mission complete/i.test(document.querySelector(".mission-kicker").innerText)
                                    && /1 merged today/.test(document.querySelector(".mission-stats").innerText)),
        "then the celebration: MISSION COMPLETE, 1 merged today");
  const kept = await p.evaluate(() => [document.querySelector(".mission-stats").innerText, document.querySelector(".mission").innerText]);
  const inNow = await p.evaluate(() => homeTabCount(app.view, "projects"));
  check(where, inNow > 0 && kept[0].includes(`${inNow} left in Now`) && /Next mission/.test(kept[1]), `how many are left in Now, as the tab counts them, and Next mission (${JSON.stringify(kept)})`);
  const earned = () => p.evaluate(() => [...document.querySelectorAll(".mission-earned .tpill")].map((x) => x.innerText.trim()));
  const got2 = await earned();
  check(where, got2.includes("Day 4 streak") && got2.includes("Ensign"), `the streak's day, the rank (${got2.join(", ")})`);
  await sleep(700);
  await p.screenshot({ path: path.join(SHOTS, `${where}-complete.png`) });
  await p.evaluate(() => { const m = document.querySelector(".mission"); if (m) m.remove(); });
  check(where, await until(p, () => !!document.querySelector(".undo-toast") && /Mission complete/.test(document.querySelector(".undo-toast").innerText) && !document.querySelector(".sheet")), "then closed, with Undo");
  await sleep(5600);
  check(where, p.posts.some((x) => /proj-done\/close/.test(x.url)), "closed once Undo's gone");
  check(where, /1\/5/.test(await text(p, SCORE)), "the score as it was: completing doesn't count again");

  // One not merged: closed, said not to count; the stalled flame warm again.
  check(where, await click(p, ".tcard[data-id=proj-quiet] .tbtn", "Complete mission"), "the stalled one completed");
  check(where, await until(p, () => /Closed/i.test((document.querySelector(".mission-kicker") || {}).innerText || "") && /doesn't count/.test(document.querySelector(".mission-stats").innerText)),
        "not merged: CLOSED, it doesn't count");
  await p.evaluate(() => { const m = document.querySelector(".mission"); if (m) m.remove(); });
  check(where, await until(p, (sel) => !!document.querySelector(sel) && !document.querySelector(`${sel}.cool`), SCORE), "nothing stalled: the flame's warm again");
  check(where, /Done · not merged/.test(await text(p, ".tcard[data-id=proj-done2] .tpill")), "a done chat not merged says so");

  // The last done one, not merged: all clear told, quietly.
  check(where, await click(p, ".tcard[data-id=proj-done2] .tbtn", "Complete mission"), "the last done one completed");
  check(where, await until(p, () => /Closed/i.test((document.querySelector(".mission-kicker") || {}).innerText || "")), "CLOSED");
  await sleep(300);
  check(where, p.posts.some((x) => /missions\/clear/.test(x.url)), `nothing left: all clear told (${await p.evaluate(() => { const q = todayParts(app.view); return JSON.stringify({ all: todayCount(app.view), asks: q.asks.map((s) => s.id), blocked: q.blocked.map((s) => s.id), fresh: q.fresh.map((s) => s.id), done: q.done.map((s) => s.id), seen: [...todayUI.seen], sent: [...todayUI.sent.keys()] }); })})`);
  await sleep(500);
  await p.screenshot({ path: path.join(SHOTS, `${where}-closed.png`) });
  await p.evaluate(() => { const m = document.querySelector(".mission"); if (m) m.remove(); });
  await p.evaluate(() => [...document.querySelectorAll(".undo-toast .text-btn")].pop().click());
  check(where, await until(p, (sel) => /1\/5/.test(document.querySelector(sel).innerText), SCORE), "Undo: the score as it was");

  // A fast reply: a flash by the score.
  await p.evaluate(() => { app.view.missions = { ...app.view.missions, replies: { n: 3, fast: 2, streak: 2, best: 4 } }; missionsWatch(); });
  check(where, await until(p, (sel) => /Fast reply ×2/.test((document.querySelector(sel) || {}).innerText || ""), FLASH), "a fast reply flashes by the score");

  // A badge earned (the server says so): its own moment, once.
  // (Kept by the list's seed too: the next list from the host says it's earned.)
  await p.evaluate(() => { window.__nightAt = Math.floor(Date.now() / 1000); app.view.missions = { ...app.view.missions, badges: app.view.missions.badges.map((b) => (b.key === "night" ? { ...b, at: window.__nightAt } : b)) }; missionsWatch(); });
  check(where, await until(p, () => !!document.querySelector(".mission.badge") && /Night owl/.test(document.querySelector(".mission-title").innerText)), "a badge earned: BADGE UNLOCKED, Night owl");
  await sleep(600);
  await p.screenshot({ path: path.join(SHOTS, `${where}-badge.png`) });
  await p.evaluate(() => { const m = document.querySelector(".mission"); if (m) m.remove(); missionsWatch(); });      // (gone by itself already, on a slow machine)
  await sleep(500);
  check(where, !(await p.$(".mission.badge")), "and only once");

  // Your missions: a tap on the score.
  await p.evaluate((sel) => document.querySelector(sel).click(), SCORE);
  check(where, await until(p, () => !!document.querySelector(".sheet .ui-tiles")), "the score opens Your missions");
  await sleep(500);
  const sheetSays = () => p.evaluate(() => ({
    rank: (document.querySelector(".sheet .ui-progress") || {}).innerText || "",
    tiles: [...document.querySelectorAll(".sheet .ui-tiles")[0].querySelectorAll(".ui-tile")].map((x) => x.innerText.replace(/\s+/g, " ").trim()),
    bars: document.querySelectorAll(".sheet .ui-chart-bar").length,
    goal: (document.querySelector(".sheet .ui-stepper-value") || {}).innerText,
    badges: [...document.querySelectorAll(".sheet .ui-badge")].map((x) => x.matches(".on")),
    rows: [...document.querySelectorAll(".sheet .missions-row")].map((x) => x.innerText.replace(/\s+/g, " ").trim()),
  }));
  let says = await sheetSays();
  check(where, /Ensign/.test(says.rank) && /15 to Pilot/.test(says.rank), `the rank, how far to the next (${says.rank.replace(/\s+/g, " ")})`);
  check(where, says.tiles.join("|") === "1/5 today|4 days streak|1 best day|10 merged in all", `its numbers (${says.tiles.join("|")})`);
  check(where, says.bars === 7, "the week, in bars");
  check(where, says.badges.join() === "true,true", `the badges, earned lit (${says.badges})`);
  check(where, says.rows.length === 1 && /Study: T3 vs amarchy/.test(says.rows[0]) && /PR/.test(says.rows[0]), `what was merged today, its PR (${says.rows.join(" / ")})`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-missions.png`), fullPage: true });
  // Your goal: one more, kept by the server; then back.
  await p.evaluate(() => document.querySelector('.sheet [aria-label="More: Daily goal"]').click());
  check(where, await until(p, () => (document.querySelector(".sheet .ui-stepper-value") || {}).innerText === "6"), "the daily goal raised to 6");
  check(where, await until(p, (sel) => /1\/6/.test(document.querySelector(sel).innerText), SCORE), "the score says 1/6");
  await p.evaluate(() => document.querySelector('.sheet [aria-label="Less: Daily goal"]').click());
  check(where, await until(p, () => (document.querySelector(".sheet .ui-stepper-value") || {}).innerText === "5"), "and back to 5");
  await p.evaluate(() => closeSheets());

  // The goal block: the chat's, never shown in its reply.
  const r = await p.evaluate(() => {
    const t = "It shipped\n\nAll done.\n\n```goal state=\"done\"\nShip Today\n```\n";
    const x = replyGoal(t);
    return { goal: x, body: JSON.stringify(replyParts(t)), said: withoutGoal(t) };
  });
  check(where, r.goal && r.goal.goal === "Ship Today" && r.goal.state === "done", "a reply's goal block read");
  check(where, !/Ship Today/.test(r.body) && !/goal/.test(r.said), "and never shown in the reply");

  // Your commitments back, as the test has them: on his board, not on the home. (And Fix: login loop new again.)
  await p.evaluate((loops) => { window.__loops = null; delete window.__rows["proj-fresh"];
    app.view = { ...app.view, today: { ...app.view.today, loops }, sessions: app.view.sessions.map((x) => (x.id === "proj-fresh" ? { ...x, unseen: true } : x)) }; refresh(); }, LOOPS);
  await p.evaluate(() => boardTab("agents"));
  check(where, await until(p, () => todayParts(app.view).dueNow.length === 2 && !!document.querySelector(".today-home-agents .tcard[data-id=me-jaken]")), "commitments due again");
  await tabCounts(p, where, "commitments due again");
}

// The home as a structure, for the phone's and the computer's to be
// compared, tab by tab: the bar's parts and your score on it, and on each
// tab (Agents, then Projects) the tabs as they are (which is on, their
// words), what's over the tab (nothing, on either), the part shown and only it: its agents' rows (whose,
// pill, buttons), its lists (At work, Now, For
// later: head with its pill or Complete all, count, open or folded, each
// card's chat or words, pill, buttons, "N more"). Only the layout may differ.
const SHAPE = () => {
  const bar = [...document.querySelector(".board-head-in").children].map((c) => c.className.split(" ").pop());
  const score = (document.querySelector(".board-head .board-score") || {}).textContent || "";
  const card = (c) => [c.dataset.id || (c.querySelector(".tcard-title") || {}).textContent, (c.querySelector(".tcard-sub") || {}).textContent || "",
    ((c.querySelector(".tpill") || {}).textContent || "").replace(/^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/, "").replace(/^\d+ min ago$/, "n min ago"), [...c.querySelectorAll(".tcard-actions .tbtn")].map((x) => x.textContent.trim()).join("|"),
    (c.querySelector(".tcard-chip") || {}).textContent || "", !!c.querySelector(".tcard-head .avatar")];
  const part = (p) => ({ part: p.className,
    rows: [...p.querySelectorAll(".home-agents .tcard")].map(card),
    lists: [...p.querySelectorAll(".tsec")].map((s) => ({ kind: s.className, title: s.querySelector(".tsec-title").textContent, head: s.querySelector(".tsec-head").textContent,
      open: s.tagName === "DETAILS" ? s.open : null, cards: [...s.querySelectorAll(".tcard")].map(card),
      more: [...s.querySelectorAll(".bsec-more, .today-more")].map((b) => b.textContent.trim()) })),
    old: p.querySelectorAll(".ui-group, .ui-faces, .ui-filter").length });
  const was = board.tab;
  const out = { bar, score };
  for (const t of ["agents", "projects"]) {
    boardTab(t);
    out[t] = { tabs: [...document.querySelectorAll(".board-switch .control")].map((b) => [b.dataset.tab, b.classList.contains("on"), b.textContent.trim()]),
               summary: [...document.querySelectorAll(".board-today .today-summary > *")].map((c) => [c.className, c.textContent.replace(/\s+/g, ""), c.getAttribute("aria-pressed"), c.disabled]),
               home: [...document.querySelector(".board-today .home").children].map(part) };
  }
  boardTab(was);
  return JSON.stringify(out);
};
const shapes = {};

// An open chat's head, as a structure: its buttons (by what they do), its name, its pill.
const HEAD = () => {
  const hd = document.querySelector(".chat-head");
  return JSON.stringify({ btns: [...hd.querySelectorAll(".head-btn:not(.on)")].filter((b) => !/side|term|changes|details/i.test(b.title))
                            .map((b) => b.getAttribute("aria-label")), name: (hd.querySelector(".task") || {}).textContent,
                          chip: (hd.querySelector(".tcard-chip") || {}).textContent,
                          pill: ((hd.querySelector(".tpill") || {}).textContent || "").replace(/^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/, "") });
};

// An agent's row, for the eye: his face, his name, his last message on two
// lines at most however long, when he wrote and a dot fit the width.
async function shotLoops(p, where) {
  await tab(p, "agents");
  await p.evaluate((at) => { app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "me-jaken" ? { ...x, news: true, said_at: at,
    said: "The invoice for October is ready to send, with the three hours you logged on Friday added to it, and the client's new address" } : x)) }; todayRedraw(); }, NOW - 3600);
  await p.screenshot({ path: path.join(SHOTS, `${where}-agent-row.png`) });
  const fit = await p.evaluate(() => [...document.querySelectorAll(".board-today .home-agents .tcard")].map((c) => {
    const lh = (el) => parseFloat(getComputedStyle(el).lineHeight) || 1.5 * parseFloat(getComputedStyle(el).fontSize);
    const t = c.querySelector(".tcard-title"), s = c.querySelector(".tcard-sub"), when = c.querySelector(".tcard-time"), dot = c.querySelector(".ui-news");
    return [t.getBoundingClientRect().height < 1.6 * lh(t), s.getBoundingClientRect().height < 2.6 * lh(s), when.getBoundingClientRect().height < 1.6 * lh(when),
            s.getBoundingClientRect().right <= when.getBoundingClientRect().left + 1, dot.getBoundingClientRect().right <= innerWidth, c.getBoundingClientRect().right <= innerWidth];
  }));
  check(where, fit.length === 1 && fit.every((x) => x.every(Boolean)), `an agent's row fits: its last message on two lines at most, its time and its dot at the end (${JSON.stringify(fit)})`);
  await p.evaluate(() => { app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "me-jaken" ? { ...x, news: false, said_at: undefined, said: undefined } : x)) }; todayRedraw(); });
}

// Complete mission from an open chat (its bar's Complete): home at once,
// every chat on it and in sight, whatever the overlay did (a blur over the
// board left it blank in Safari); its sound is Web Audio, never an <audio>
// (that made the page the Mac's Now Playing: F8 played the chime again).
async function completeOpen(p, where) {
  await tab(p, "projects");
  await p.evaluate(() => { window.__media = 0; const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { window.__media++; return play.call(this); }; });
  await p.evaluate(() => todayOpen(row("proj-fresh")));
  check(where, await until(p, () => (app.desk ? desk.current : app.session && app.session.id) === "proj-fresh"), "a chat open");
  await p.evaluate(() => [...document.querySelectorAll(".ui-action.complete")].find((b) => b.offsetParent).click());
  check(where, await until(p, () => !(app.desk ? desk.current : app.session) && !!document.querySelector(".mission")),
        "its bar's Complete: home at once, Mission complete over it");
  check(where, await p.evaluate(() => getComputedStyle(document.querySelector(".mission")).backdropFilter === "none"), "no blur over the board");
  await p.evaluate(() => document.querySelector(".mission").click());
  const seen = await p.evaluate(() => { const b = document.querySelector(".board-scroll").getBoundingClientRect();
    return [...document.querySelectorAll(".board-today .tcard")].filter((c) => { const r = c.getBoundingClientRect(); return r.height > 0 && r.bottom > b.top && r.top < b.bottom; }).length; });
  check(where, seen >= 2 && await p.evaluate(() => board.tab === "projects" && !document.querySelector(".tcard[data-id=proj-fresh]")), `every other chat on Projects, in sight (${seen} cards)`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-completed-open.png`) });
  check(where, await p.evaluate(() => window.__media === 0), "its sound isn't an <audio> element");
}

// The home opens on Agents (no tab kept yet): two tabs, Agents | Projects,
// each with its number; only the tab shown drawn; a tap on the
// other, that one, kept for next time.
async function opening(p, where) {
  check(where, await p.evaluate(() => board.tab === "agents" && !!document.querySelector(".board-today .home > .today-home-agents") && !document.querySelector(".today-home-projects")),
        "Agents first: only your agents on it");
  const t = await tabCounts(p, where, "opened");
  check(where, t.tabs[0][1] && t.tabs[0][2] === "Agents" && t.now > 0 && t.all === 6,
        `two tabs: Agents (on, no number: nobody wrote, though 3 commitments are due on a board) | Projects (${t.now} in Now) (${JSON.stringify(t)})`);
  await p.click('.board-switch [data-tab="projects"]');
  check(where, await until(p, () => board.tab === "projects" && !!document.querySelector(".board-today .home > .today-home-projects") && !document.querySelector(".today-home-agents")),
        "Projects tapped: only your projects on it");
  const u = await tabCounts(p, where, "on Projects");
  check(where, u.tabs[1][1] && u.lit === 3, `Projects on, its 3 cards that are your move lit (${JSON.stringify(u)})`);
  check(where, await p.evaluate(() => store.get("board-tab") === "projects"), "the tab kept for next time");
  await p.click('.board-switch [data-tab="agents"]');
  check(where, await until(p, () => board.tab === "agents" && !!document.querySelector(".board-today .today-home-agents") && store.get("board-tab") === "agents"), "Agents tapped: Agents again");
}

async function phone(browser, port) {
  const where = "phone";
  const p = await page(browser, "phone", port);
  await p.goto("/#/today");
  await ready(p);
  check(where, await until(p, () => !!document.querySelector(".home-view .tasks-board .board-today .today-home-agents")),
        "the home (#/today): the board, as a computer's: on Agents");
  check(where, await p.evaluate(() => !document.querySelector(".list-view, .home-tabs, .hero, .session-row")), "no list of its own: the board is the home");
  await opening(p, where);
  shapes.phone = await p.evaluate(SHAPE);
  await shotLoops(p, where);
  await sortChecks(p, where);
  // (On Projects, with two projects: which project, between the search and the score: test/project-filter-view.js.)
  const bar = await p.evaluate(() => { const r = (sel) => document.querySelector(`.board-head-in ${sel}`).getBoundingClientRect();
    const b = r(".ui-brand"), w = r(".board-switch"), n = r(".board-new-btn"), s = r(".board-search"), sc = r(".board-score");
    const f = document.querySelector(".board-head-in .board-filter:not([hidden])"), fr = f && f.getBoundingClientRect();
    const mid = (x) => (x.top + x.bottom) / 2;
    return { first: Math.abs(w.top - b.top) < 8 && Math.abs(mid(n) - mid(b)) < 8 && w.right <= n.left && n.right <= innerWidth,
             second: s.top >= Math.max(b.bottom, w.bottom, n.bottom) - 1 && Math.abs(mid(sc) - mid(s)) < 8 && sc.left >= s.right - 1 && sc.right <= innerWidth && sc.width > 0,
             filter: !fr || (Math.abs(mid(fr) - mid(s)) < 8 && fr.left >= s.right - 1 && fr.right <= sc.left + 1),
             tab: board.tab, shown: !!f, search: Math.round(s.width), fits: document.documentElement.scrollWidth <= innerWidth }; });
  check(where, bar.first && bar.second && bar.filter && bar.search > (bar.shown ? 140 : 200) && bar.fits && bar.shown === (bar.tab === "projects"),
        `its bar fits the phone, two rows: the Ⓐ, Agents | Projects and + on one; the search (on Projects which project by it) and your score on the next; nothing wider than the screen (${JSON.stringify(bar)})`);
  check(where, await p.evaluate(() => getComputedStyle(document.querySelector(".board-search input")).fontSize === "16px"), "the search at 16px: iOS doesn't zoom in on it");
  // + : New chat, its own screen in the board's place (the project under the box), its keyboard up; a tab: the board again.
  const tabWas = await p.evaluate(() => board.tab);
  await p.evaluate(() => document.querySelector(".board-new-btn").click());
  check(where, await until(p, () => board.composing && !document.querySelector(".board-new").hidden && document.activeElement === document.querySelector(".board-new textarea")
                                   && getComputedStyle(document.querySelector(".board-today")).display === "none" && !!document.querySelector(".board-new .new-under .pick.project")),
        "+: New chat, its own screen, the project under the box, its keyboard up");
  await p.click(`.board-switch [data-tab="${tabWas}"]`);
  check(where, await until(p, (t) => document.querySelector(".board-new").hidden && !board.composing && board.tab === t, tabWas), "its tab on the bar: the board again");
  // Started: the board (on Projects, where it works), as after sending any chat something.
  await p.route("**/api/new", (r) => r.fulfill({ json: { id: "proj-work" } }));
  await p.evaluate(() => document.querySelector(".board-new-btn").click());
  await until(p, () => document.activeElement === document.querySelector(".board-new textarea"));
  await p.keyboard.type("Look into the search page");
  await p.evaluate(() => document.querySelector(".board-new .start-chat .cbtn.send").click());
  await sleep(500);
  check(where, await p.evaluate(() => !app.session && document.querySelector(".board-new").hidden && board.tab === "projects" && /Started in Proj/.test((document.querySelector(".toast") || {}).innerText || "")),
        "a new chat started: the board, on Projects");
  await p.unroute("**/api/new");
  check(where, await tab(p, "projects"), "on Projects");
  const kept = await p.evaluate(async () => {
    const sc = board.scroll;
    sc.scrollTop = 300;
    const was = sc.scrollTop;
    app.view = { ...app.view, sessions: app.view.sessions.map((x) => ({ ...x, said: "new words" })) }; refresh();
    await new Promise((r) => setTimeout(r, 50));
    return { was, now: sc.scrollTop };
  });
  check(where, kept.was > 0 && kept.now === kept.was, `it scrolls, and keeps its place as the list changes (${JSON.stringify(kept)})`);
  await p.evaluate((chats) => { app.view = { ...app.view, sessions: chats.map((c) => ({ ...c })) }; refresh(); board.scroll.scrollTop = 0; }, CHATS);
  // Phone cards: metadata on one top row, full-width title under it, balanced
  // action rows spanning the card, and no sibling overlap inside any head.
  const phoneLayout = await p.evaluate(() => {
    const bad = [];
    const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    for (const c of document.querySelectorAll(".today-home-projects .tcard[data-id]")) {
      const hd = c.querySelector(".tcard-head");
      const hr = hd.getBoundingClientRect();
      if (hr.width === 0) continue;
      const padL = parseFloat(getComputedStyle(hd).paddingLeft) || 0, padR = parseFloat(getComputedStyle(hd).paddingRight) || 0;
      const chip = hd.querySelector(":scope > .tcard-chip"), title = hd.querySelector(":scope > .tcard-title"), side = hd.querySelector(":scope > .tcard-side-one, :scope > .tpill");
      const parts = [chip, title, side, ...hd.querySelectorAll(".ui-machine")].filter(Boolean).map((el) => ({ cls: el.className, r: el.getBoundingClientRect() }));
      for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) if (hit(parts[i].r, parts[j].r)) bad.push(`${c.dataset.id}:overlap`);
      if (chip && title && side) {
        const cr = chip.getBoundingClientRect(), tr = title.getBoundingClientRect(), sr = side.getBoundingClientRect();
        if (Math.abs((cr.top + cr.bottom) / 2 - (sr.top + sr.bottom) / 2) > 6) bad.push(`${c.dataset.id}:meta-row`);
        if (tr.top < Math.max(cr.bottom, sr.bottom) - 1) bad.push(`${c.dataset.id}:title-below`);
        if (tr.width < (hr.width - padL - padR) * 0.9) bad.push(`${c.dataset.id}:title-width`);
      }
      const acts = c.querySelector(".tcard-actions");
      if (acts) {
        const btns = [...acts.querySelectorAll(":scope > .tbtn:not(.quiet)")];
        const ar = acts.getBoundingClientRect();
        const pl = parseFloat(getComputedStyle(acts).paddingLeft) || 0, pr = parseFloat(getComputedStyle(acts).paddingRight) || 0;
        if (btns.length && btns[0].getBoundingClientRect().left > ar.left + pl + 2) bad.push(`${c.dataset.id}:actions-left`);
        if (btns.length && btns[btns.length - 1].getBoundingClientRect().right < ar.right - pr - 2) bad.push(`${c.dataset.id}:actions-right`);
      }
    }
    return bad;
  });
  check(where, phoneLayout.length === 0, `phone cards: two-row head, full-width title, balanced actions, no overlap (${phoneLayout.join(", ")})`);
  await common(p, where);
  // A card opens its chat, its own screen; Back: the board, where it was, on its tab.
  await tab(p, "projects");
  await p.evaluate(() => { board.box.style.paddingBottom = "400px"; board.scroll.scrollTop = 60; document.querySelector(".ticket[data-id=proj-work] .today-go").click(); });
  check(where, await until(p, () => app.session && app.session.id === "proj-work"), "a card opens its chat");
  shapes.phoneHead = await p.evaluate(HEAD);
  check(where, await until(p, () => !!document.querySelector(".chat-dock .cbtn.send svg") && !!document.querySelector(".chat-dock .cbtn.mic svg")),
        "Send and the mic are drawings: they never wait on the font");
  await p.screenshot({ path: path.join(SHOTS, "phone-chat-open.png") });
  await p.evaluate(() => go("#/"));
  check(where, await until(p, () => !app.session && !!document.querySelector(".home-view .tasks-board") && board.scroll.scrollTop === 60 && board.tab === "projects"
                                   && !!document.querySelector(".board-today .today-home-projects")),
        `back: the board, where it was, on Projects (${await p.evaluate(() => [board.tab, board.scroll.scrollTop, board.scroll.scrollHeight, board.scroll.clientHeight].join(","))})`);
  await p.evaluate(() => { board.box.style.paddingBottom = ""; });
  // Sent something: back on the board, told what's left.
  await p.evaluate(() => todayOpen(app.view.sessions.find((s) => s.id === "proj-work")));
  await until(p, () => app.session && app.session.id === "proj-work");
  await p.evaluate(() => app.session.chat.post("send", { text: "go on" }));
  check(where, await until(p, () => !app.session && !!document.querySelector(".home-view .tasks-board") && /^Sent/.test((document.querySelector(".toast") || {}).innerText || "")), "sent: back on the board");
  // Held down, a chat's card: its menu (priority, name, Complete).
  await p.evaluate(() => { const hd = document.querySelector(".tcard[data-id=proj-work] .tcard-head"), r = hd.getBoundingClientRect();
                           hd.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: r.x + 30, clientY: r.y + 10, pointerType: "touch" })); });
  await sleep(650);
  await p.evaluate(() => document.querySelector(".tcard[data-id=proj-work] .tcard-head").dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch" })));
  check(where, await until(p, () => !!document.querySelector(".sheet") && /Pinned/.test(document.querySelector(".sheet").textContent) && /For later/.test(document.querySelector(".sheet").textContent)), "held down, a card: its menu, Pinned, Now, For later");
  await p.evaluate(() => closeSheets());
  await p.screenshot({ path: path.join(SHOTS, "phone-board.png"), fullPage: false });
  await completeOpen(p, where);
  // Reloaded: the tab you were on.
  await p.reload();
  await ready(p);
  check(where, await until(p, () => board.tab === "projects" && !!document.querySelector(".board-today .home > .today-home-projects")
                                   && document.querySelector('.board-switch [data-tab="projects"]').classList.contains("on")), "reloaded: Projects, the tab you were on");
  check(where, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await p.context().close();
}

async function wide(browser, port) {
  const where = "wide";
  const p = await page(browser, "wide", port);
  await p.goto("/#/today");
  await ready(p);
  check(where, await until(p, () => !!document.querySelector(".tasks-board .board-today .today-home-agents")
                                   && getComputedStyle(document.querySelector(".stage")).display === "none"), "the home (#/today): the board, the whole window, on Agents");
  check(where, await p.evaluate(() => !document.querySelector(".panel, .ball, .board-classic, .today-btn")), "no list beside it: the board is the only layout");
  check(where, await p.evaluate(() => { const kids = [...document.querySelector(".board-head-in").children].filter((c) => getComputedStyle(c).display !== "none");
    const top = (c) => c.getBoundingClientRect().top, mid = (c) => (c.getBoundingClientRect().top + c.getBoundingClientRect().bottom) / 2;
    return kids.length === 5 && [".ui-brand", ".board-switch.ui-tabs", ".board-search", ".board-score", ".board-new-btn.ui-action"].every((sel, i) => kids[i].matches(sel))
      && !!kids[3].querySelector(".ui-score") && kids.every((c) => Math.abs(mid(c) - mid(kids[0])) < 8) && kids.every((c, i) => !i || c.getBoundingClientRect().left >= kids[i - 1].getBoundingClientRect().right - 1); }),
        "the bar, one row: the Ⓐ (its menu), Agents | Projects, the search, your score, New chat (outlined)");
  // One bar for both: the board's and an open chat's are .ui-bar, their slots one height.
  check(where, await p.evaluate(() => !!document.querySelector(".board-head-in.ui-bar") && !!document.querySelector(".desk-head.ui-bar")), "the board's bar and a chat's are one bar");
  await p.keyboard.press("m");
  await sleep(150);
  check(where, await p.evaluate(() => !document.querySelector(".picker")), "m: nothing (plain keys only move)");
  await p.keyboard.press("Control+Alt+KeyM");
  check(where, await until(p, () => !!document.querySelector(".picker") && !/Group & sort/.test(document.querySelector(".picker").innerText)), "Ctrl+Alt+M: the Amarchy menu");
  check(where, await p.evaluate(() => !/Refund: old order/.test(document.querySelector(".picker").innerText)), "its chats aren't in it before you type");
  await p.keyboard.type("refund");
  check(where, await until(p, () => /Refund: old order/.test(document.querySelector(".picker").innerText)), "typed: the chat by its name");
  await p.keyboard.press("Escape");
  await until(p, () => !document.querySelector(".picker"));
  await p.keyboard.press("Escape");
  await until(p, () => !document.querySelector(".sheet-back"));
  await p.evaluate(() => boardRefocus());
  check(where, await until(p, () => document.activeElement && document.activeElement.matches(".tcard > .today-go") && document.activeElement.closest("[data-id]").dataset.id === "me-jaken"),
        "the keys on the first card at once: Jaken's, on Agents");
  await opening(p, where);
  // One card, one surface: no stripe on its left, its head no box of its own.
  await tab(p, "projects");
  const look = await p.evaluate(() => {
    const c = document.querySelector(".tcard.k-ask"), hd = c.querySelector(".tcard-head"), cs = getComputedStyle(c);
    return { left: cs.borderLeftWidth, right: cs.borderRightWidth, leftColor: cs.borderLeftColor, rightColor: cs.borderRightColor,
             headBg: getComputedStyle(hd).backgroundColor };
  });
  check(where, look.left === look.right && look.leftColor === look.rightColor && /rgba\(0, 0, 0, 0\)|transparent/.test(look.headBg), `no stripe, no box in the card (${JSON.stringify(look)})`);
  check(where, /Try json-render/.test(await text(p, ".board-today")), "a ticket says its goal");
  shapes.wide = await p.evaluate(SHAPE);
  await shotLoops(p, where);
  // The phone and the computer: one app. The same bar, tabs, groups, cards, pills and buttons, tab by tab.
  if (shapes.phone) check("both", shapes.phone === shapes.wide, `the phone's board is the computer's, on Agents and on Projects${shapes.phone === shapes.wide ? "" : `\n    phone ${shapes.phone}\n    wide  ${shapes.wide}`}`);
  await common(p, where);
  await tab(p, "projects");

  // Hovered: the whole card lights, as one, by its rule alone: its inside as
  // it was (its ground, an unseen one's bar kept), its head not lit apart.
  // (The keys on At work's head, not on a card pointed at: the card they're
  // on wears its ring already, and the pointer adds nothing to it.)
  await p.evaluate(() => boardFocus(boardStops()[0]));
  await sleep(400);      // (its ring fades out: .tcard's transition)
  const plain = await p.evaluate(() => { const c = [...document.querySelectorAll(".today-home-projects .tcard[data-id]:not(.unseen)")].find((x) => x.getBoundingClientRect().height > 0 && x.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })); return c ? c.dataset.id : ""; });
  check(where, !!plain, `a card that isn't unseen on Projects, to point at (${plain})`);
  for (const sel of [".tcard[data-id=proj-fresh]", `.tcard[data-id="${plain}"]`]) {
    const look = () => p.evaluate((s) => { const c = document.querySelector(s), cs = getComputedStyle(c);
      return { bg: `${cs.backgroundImage} ${cs.backgroundColor}`, border: cs.borderTopColor, head: getComputedStyle(c.querySelector(".tcard-head")).backgroundColor, id: c.dataset.id }; }, sel);
    const rest = await look();
    await p.hover(sel, { position: { x: 20, y: 12 } });
    await until(p, ([s, was]) => getComputedStyle(document.querySelector(s)).borderTopColor !== was, [sel, rest.border], 2000);
    await sleep(200);      // (its rule fades in: .tcard's transition)
    const hov = await look();
    check(where, hov.bg === rest.bg && hov.border !== rest.border && /rgba\(0, 0, 0, 0\)|transparent/.test(hov.head),
          `${rest.id}: under the pointer, its rule lights, not its inside, nor its head alone (${rest.border} → ${hov.border}; ${hov.bg === rest.bg ? "inside as it was" : `${rest.bg} → ${hov.bg}`})`);
    await p.mouse.move(5, 790);
    await sleep(100);
  }

  // The whole card opens it, not only its head.
  await p.evaluate(() => document.querySelector(".ticket[data-id=proj-fresh] .tcard-text").click());
  check(where, await until(p, () => desk.current === "proj-fresh"), "a click anywhere on the card opens it");
  check(where, await p.evaluate(() => { const kids = [...document.querySelector(".desk-head").children];
    const btns = [...document.querySelector(".desk-head .head-btns").children];
    const h = (el) => Math.round(el.getBoundingClientRect().height);
    return kids[0].matches(".ui-action.board-back") && !kids[0].innerText.trim() && /Fix/.test(kids[1].innerText)
      && !document.querySelector(".desk-head .head-goal, .desk-head .head-btn.tool")
      && btns[0].matches(".head-state") && !!btns[0].querySelector(".tpill") && btns[1].matches(".ui-action.more") && btns[2].matches(".ui-action.complete")
      && [kids[0], ...btns].every((b) => h(b) === h(kids[0])) && getComputedStyle(btns[2]).color === getComputedStyle(kids[0]).color; }),
        "over it, boxes of one height, neutral: ‹, its name, where it stands, ⋯, Complete last");
  await p.evaluate(() => document.querySelector(".desk-head .more").click());
  check(where, await until(p, () => !!document.querySelector(".picker") && /Changes/.test(document.querySelector(".picker").innerText) && /Details/.test(document.querySelector(".picker").innerText)),
        "⋯: Changes and Details are in it");
  await p.keyboard.type("Changes");
  await p.keyboard.press("Enter");
  check(where, await until(p, () => sideTab() === "changes"), "picked: the side panel shows Changes");
  await p.evaluate(() => sideToggle(null));
  await p.evaluate(() => boardBack());
  await p.evaluate(() => boardOpen("proj-work"));
  await until(p, () => desk.current === "proj-work");
  const wideHead = await p.evaluate(HEAD);
  check(where, await until(p, () => !!document.querySelector(".chat-dock .cbtn.send svg") && !!document.querySelector(".chat-dock .cbtn.mic svg")),
        "Send and the mic are drawings: they never wait on the font");
  if (shapes.phoneHead) check("both", wideHead === shapes.phoneHead, `an open chat's head is the same on both${wideHead === shapes.phoneHead ? "" : `\n    phone ${shapes.phoneHead}\n    wide  ${wideHead}`}`);
  await p.evaluate(() => boardBack());

  // Opened: the whole window, its box ready; Back and Ctrl+Alt+←: the board, where you were. Esc only stops Claude.
  await p.evaluate(() => document.querySelector(".ticket[data-id=proj-fresh] .today-go").click());
  check(where, await until(p, () => desk.current === "proj-fresh" && getComputedStyle(document.querySelector(".tasks-board")).display === "none"
                                   && !!document.querySelector(".stage .chat")), "a ticket opens over the whole window");
  // The list changes under it (every second, live): it stays open.
  await p.evaluate(() => { app.view = { ...app.view, sessions: app.view.sessions.map((x) => ({ ...x, said: `${x.said || ""}.` })) }; refresh(); refresh(); });
  await sleep(300);
  check(where, await p.evaluate(() => desk.current === "proj-fresh" && !!document.querySelector(".stage .chat")), "it stays open as the list changes");
  await p.screenshot({ path: path.join(SHOTS, "wide-ticket-open.png") });
  await p.evaluate(() => document.querySelector(".desk-head .board-back").click());
  check(where, await until(p, () => !desk.current && getComputedStyle(document.querySelector(".stage")).display === "none"), "Back: the board");
  check(where, await p.evaluate(() => document.activeElement && document.activeElement.closest(".ticket[data-id=proj-fresh]")), "on the ticket it opened");
  await p.keyboard.press("Enter");
  check(where, await until(p, () => desk.current === "proj-fresh"), "Enter opens it again");
  check(where, await p.evaluate(() => document.activeElement === desk.chat.input), "opened with Enter: the keys in its box, to write");
  const stops = () => p.posts.filter((x) => /proj-fresh\/(interrupt|keys)/.test(x.url)).length;
  await p.evaluate(() => document.activeElement.blur());
  await p.keyboard.press("Escape");
  await sleep(250);
  check(where, await p.evaluate(() => desk.current === "proj-fresh") && !stops(), "Esc, Claude done: nothing (not back, nothing to stop)");
  await p.keyboard.press("Control+Alt+ArrowLeft");
  check(where, await until(p, () => !desk.current), "Ctrl+Alt+←: back");
  check(where, await p.evaluate(() => document.activeElement && document.activeElement.closest(".ticket[data-id=proj-fresh]")), "on the ticket it opened");
  await p.keyboard.press("Control+Alt+ArrowRight");
  check(where, await until(p, () => desk.current === "proj-fresh"), "Ctrl+Alt+→: into it again");
  await p.evaluate(() => { desk.chat.row = { ...desk.chat.row, status: "working" }; desk.chat.input.focus(); });
  await p.keyboard.press("Escape");
  await sleep(300);
  check(where, stops() === 1 && await p.evaluate(() => desk.current === "proj-fresh"), `Esc in the box, Claude at work: a stop, as in Claude Code; the chat stays open (${stops()})`);
  await p.evaluate(() => document.activeElement.blur());
  await p.keyboard.press("Escape");
  await sleep(300);
  check(where, stops() === 2, `Esc with the keys nowhere in it: a stop too (${stops()})`);
  await p.evaluate(() => { desk.chat.input.value = "a draft"; desk.chat.typed(); desk.chat.input.focus(); });
  await p.keyboard.press("Control+Alt+ArrowLeft");
  check(where, await until(p, () => !desk.current), "Ctrl+Alt+← from the box, typing: back, Claude not stopped") ;
  check(where, stops() === 2, `and nothing else stopped (${stops()})`);
  await p.evaluate(() => store.set("draft:proj-fresh", ""));

  // Sent from an open chat: back to the board, on the tab it was opened
  // from, it's off your move, the next there lit with the keys. From
  // Agents (a chat picked from the menu, the board on Agents): nothing there
  // to go to next, the keys on the board.
  const nextLit = () => p.evaluate(() => { const n = document.querySelector(".board-today .next"); return n ? `${n.className} ${n.dataset.id || n.innerText.replace(/\s+/g, " ").slice(0, 30)}` : "none"; });
  await tab(p, "agents");
  await p.evaluate(() => todayOpen(row("proj-quiet")));
  check(where, await until(p, () => desk.current === "proj-quiet"), "another opened, from Agents");
  // (Jaken wrote to you: what's next. Said here, not left to a chat answered
  // before, off your move for two minutes: how long this took to get here.)
  await p.evaluate(() => { window.__rows = { ...(window.__rows || {}), "me-jaken": { news: true } }; app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "me-jaken" ? { ...x, news: true } : x)) }; todayRedraw(); });
  await p.evaluate(() => desk.chat.post("send", { text: "Go on" }));
  check(where, await until(p, () => !desk.current), "sent: back on the board");
  check(where, await until(p, () => { return board.tab === "agents" && !document.querySelector(".board-today .next") && !!document.activeElement.closest(".board-today .today-home-agents"); }, null, 2000),
        `on Agents: none lit as next, the keys on the board (${await nextLit()}, ${await p.evaluate(() => document.activeElement.className)})`);
  const told = await p.evaluate(() => (document.querySelector(".toast") || {}).innerText || "");
  check(where, told.trim() === "Sent. 1 agent wrote to you", `told what's next (${told})`);
  await p.evaluate(() => { window.__rows = { ...window.__rows, "me-jaken": { news: false } }; app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "me-jaken" ? { ...x, news: false } : x)) }; todayRedraw(); });
  // From Projects, a chat there finished and not seen: that one lit.
  await p.evaluate(() => { window.__rows = { ...(window.__rows || {}), "proj-done2": { unseen: true } }; app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "proj-done2" ? { ...x, unseen: true } : x)) }; refresh(); });
  await tab(p, "projects");
  await until(p, () => !!document.querySelector(".ticket.yours[data-id=proj-done2]"));
  await p.evaluate(() => todayOpen(row("proj-quiet")));
  check(where, await until(p, () => desk.current === "proj-quiet"), "opened again, from Projects");
  await p.evaluate(() => desk.chat.post("send", { text: "Go on" }));
  check(where, await until(p, () => !desk.current), "sent: back on the board");
  check(where, await until(p, () => { const n = document.querySelector(".board-today .next"); return board.tab === "projects" && !!n && n.contains(document.activeElement)
                                       && n.matches(".ticket.yours[data-id=proj-done2]"); }, null, 2000),
        `on Projects: the next that's your move there lit, the keys on it (${await nextLit()})`);
  await p.evaluate(() => { delete window.__rows["proj-done2"]; todayUI.seen.add && todayUI.seen.add("proj-done2"); app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "proj-done2" ? { ...x, unseen: false } : x)) }; refresh(); });
  // Typed and sent with Enter, as you do: back on the board, j and k go card to card.
  await p.evaluate(() => todayOpen(row("proj-quiet")));
  await until(p, () => desk.current === "proj-quiet");
  await p.evaluate(() => desk.chat.input.focus());
  await p.keyboard.type("Keep going");
  await p.keyboard.press("Enter");
  check(where, await until(p, () => !desk.current), "typed and sent: back on the board");
  await sleep(300);
  const sentKeys = await p.evaluate(() => [document.activeElement.tagName, document.activeElement.className]);
  // (A card by its chat; a commitment, which has none, by its words.)
  const onCard = () => p.evaluate(() => { const c = document.activeElement.closest(".tcard"); return c ? c.dataset.id || c.innerText.replace(/\s+/g, " ").trim().slice(0, 30) : document.activeElement.className; });
  const k0 = await onCard();
  await p.keyboard.press("j");
  const k1 = await onCard();
  check(where, k0 !== k1 && !!(await p.evaluate(() => document.activeElement.closest(".board-today"))), `then j moves to the next card (${JSON.stringify(sentKeys)} ${k0} → ${k1})`);
  // Safari: the keys left in the chat's box, gone (it doesn't move them off
  // a box that closed, nor onto a button clicked). j still works.
  await p.evaluate(() => { const t = document.createElement("textarea"); document.body.append(t); t.focus(); t.style.display = "none"; window.__ghost = t; });
  const g0 = await p.evaluate(() => document.activeElement === window.__ghost);
  await p.keyboard.press("j");
  check(where, await p.evaluate(() => !!document.activeElement.closest(".board-today")), `keys left in a hidden box: j takes them back to the board (${g0})`);
  await p.evaluate(() => window.__ghost.remove());

  await sortChecks(p, where);

  // Ctrl+Alt+↓ / ↑ (K / J): the keys in Projects / Agents, from the board and from a chat.
  const inPart = (part) => until(p, (part) => !desk.current && !!document.activeElement && !!document.activeElement.closest(`.today-home-${part}`) && boardPartOf() === part, part);
  await p.evaluate(() => { board.scroll.focus(); });
  await p.keyboard.press("Control+Alt+ArrowDown");
  check(where, await inPart("projects"), "Ctrl+Alt+↓: the keys in Projects");
  await p.keyboard.press("Control+Alt+ArrowUp");
  check(where, await inPart("agents"), "Ctrl+Alt+↑: the keys in Agents");
  await p.keyboard.press("Control+Alt+KeyK");
  check(where, await inPart("projects"), "Ctrl+Alt+K: Projects too");
  await p.keyboard.press("Control+Alt+KeyJ");
  check(where, await inPart("agents"), "Ctrl+Alt+J: Agents");
  await p.evaluate(() => todayOpen(row("proj-work")));
  await until(p, () => desk.current === "proj-work");
  await p.keyboard.press("Control+Alt+ArrowDown");
  check(where, await inPart("projects"), "with a chat open, Ctrl+Alt+↓: the board, the keys in Projects");
  // An old link to Tasks (#/tasks, gone): the home, the keys in Agents (what Tasks had is under them).
  await p.evaluate(() => go("#/tasks"));
  check(where, await until(p, () => here() === "#/today" && board.tab === "agents" && !!document.activeElement.closest(".today-home-agents")), `#/tasks: the home, the keys in Agents (${await p.evaluate(() => here())})`);
  check(where, await p.evaluate(() => board.search.placeholder === "Search"), "the search box says only Search");

  // Ctrl+Alt+W: the open chat closes (with Undo), from its box too.
  await p.evaluate(() => todayOpen(row("proj-quiet")));
  await until(p, () => desk.current === "proj-quiet");
  await p.evaluate(() => desk.chat.input.focus());
  await p.keyboard.press("Control+Alt+KeyW");
  check(where, await until(p, () => !desk.current && !!document.querySelector(".undo-toast") && /Closed, not merged: Eval/.test(document.querySelector(".undo-toast").innerText)),
        "Ctrl+Alt+W: the open chat completes (not merged: said so), with Undo");
  await p.evaluate(() => { const m = document.querySelector(".mission"); if (m) m.remove(); });
  await sleep(5600);
  check(where, p.posts.some((x) => /proj-quiet\/close/.test(x.url)), "closed once Undo's gone");

  // Dictating on a computer: the keys go to the box (Enter stops it there, the next sends).
  await p.evaluate(() => todayOpen(row("proj-work")));
  await until(p, () => desk.current === "proj-work");
  const keyed = await p.evaluate(() => { document.activeElement.blur(); desk.chat.talk.keys(); return document.activeElement === desk.chat.input; });
  check(where, keyed, "dictation puts the keys in the message box");
  await p.evaluate(() => boardBack());

  // Search: names at once, what was said from the host; Enter opens the first, Esc empties it.
  await p.route("**/api/search*", (r) => {
    const q = new URL(r.request().url()).searchParams.get("q");
    r.fulfill({ json: { q, results: /pricing/i.test(q) ? [{ id: "proj-done", name: false, hits: 2, at: Date.now() / 1000 - 3600,
      lines: [{ who: "claude", at: 0, text: "…the pricing table for C21 is ready…" }, { who: "you", at: 0, text: "check the pricing again" }] }] : [] } });
  });
  await p.evaluate(() => { document.activeElement && document.activeElement.blur(); });
  await p.keyboard.press("/");
  check(where, await p.evaluate(() => document.activeElement === board.search), "/: the search box");
  await p.keyboard.type("json");
  check(where, await until(p, () => /Eval: json-render/.test(board.box.innerText) && !!board.box.querySelector(".tcard mark")
                                   && !board.box.querySelector(".ui-filter, .today-home-agents, .today-home-projects")), "a chat by its name, the word lit, instead of the home");
  await p.evaluate(() => { board.search.value = ""; });
  await p.keyboard.type("pricing");
  check(where, await until(p, () => /Study: T3 vs amarchy/.test(board.box.innerText) && /pricing table for C21/.test(board.box.innerText)
                                   && /2 messages/.test(board.box.innerText)), "a chat by what was said in it, with its lines");
  await p.screenshot({ path: path.join(SHOTS, "wide-search.png") });
  await p.keyboard.press("Enter");
  check(where, await until(p, () => desk.current === "proj-done"), "Enter opens the first");
  await p.evaluate(() => boardBack());
  check(where, await p.evaluate(() => !!board.query && /pricing/.test(board.box.innerText)), "back: the search as it was");
  await p.evaluate(() => board.search.focus());
  await p.keyboard.press("Escape");
  check(where, await until(p, () => !board.query && board.tab === "agents" && !!board.box.querySelector(".today-home-agents") && !board.box.querySelector(".today-summary")), "Esc: the home again, on Agents as it was");
  // A tab tapped while searching: that tab, the search gone.
  await p.evaluate(() => board.search.focus());
  await p.keyboard.type("json");
  await until(p, () => !!board.query && !board.box.querySelector(".today-home-agents"));
  await p.click('.board-switch [data-tab="projects"]');
  check(where, await until(p, () => !board.query && !board.search.value && board.tab === "projects" && !!board.box.querySelector(".today-home-projects")), "a tab tapped while searching: that tab, the search gone");
  await p.evaluate(() => boardTab("agents"));

  // Keys: j / k move (on Projects: Agents has Jaken's row alone); Tab Agents or Projects; Ctrl+Alt+/ the keys, Ctrl+Alt+↵ a new chat, Ctrl+Alt+← away.
  await tab(p, "projects");
  await p.evaluate(() => { document.activeElement.blur(); board.scroll.focus(); });
  await p.keyboard.press("j");
  const first = await onCard();
  await p.keyboard.press("j");
  await p.keyboard.press("j");
  const second = await onCard();
  check(where, !!first && !!second && first !== second, `j moves from card to card (${first} → ${second})`);
  await sleep(300);      // (its rule fades in: .tcard's transition)
  const lit = await p.evaluate(() => {
    const c = document.activeElement.closest(".tcard"), cs = getComputedStyle(c);
    const probe = document.body.appendChild(Object.assign(document.createElement("i"), { style: "color: var(--lit-on-border)" }));
    const accent = getComputedStyle(probe).color;
    probe.remove();
    // Its inside as at rest: its ground alone (no lit layer over it).
    const layers = (cs.backgroundImage.match(/gradient\(/g) || []).length;
    return { ring: cs.borderTopColor === accent && cs.boxShadow.includes(accent), inside: layers === 0, card: c.className, bg: cs.backgroundImage, border: cs.borderTopColor };
  });
  check(where, lit.ring && lit.inside, `the card under the keys is lit, the whole of it, by its rule alone: the accent round it, its inside as it was (${JSON.stringify(lit)})`);
  await p.keyboard.press("k");
  check(where, (await onCard()) !== second, "k goes back");
  await p.keyboard.press("End");
  const last = await p.evaluate(() => (document.activeElement.closest(".tcard") || {}).dataset?.id || document.activeElement.textContent);
  await p.keyboard.press("g");
  const top = await p.evaluate(() => { const at = boardStops().indexOf(document.activeElement); return [at, (document.activeElement.closest(".tcard") || {}).dataset?.id || document.activeElement.textContent]; });
  check(where, !!last && top[0] === 0 && last !== top[1], `End / g: the last card and the first (${last}, ${top})`);
  // Tab to Agents: Jaken's row, the only one there (j has nowhere to go); Tab to Projects and back.
  await p.keyboard.press("Tab");
  await until(p, () => board.tab === "agents" && !!document.activeElement.closest(".today-home-agents"));
  await p.keyboard.press("j");
  const leftOn = await onCard();
  check(where, leftOn === "me-jaken", `Tab: Agents, the keys on Jaken's row, j with nowhere to go (${leftOn})`);
  await p.keyboard.press("Tab");
  check(where, await until(p, () => board.tab === "projects" && !!document.activeElement.closest(".today-home-projects") && !document.querySelector(".today-home-agents")),
        "Tab: the Projects tab, the keys on it");
  await p.keyboard.press("j");
  check(where, await p.evaluate(() => !!document.activeElement.closest(".today-home-projects")), "j in Projects: on through its chats");
  const projOn = await onCard();
  await p.keyboard.press("Tab");
  check(where, await until(p, () => board.tab === "agents" && !!document.activeElement.closest(".today-home-agents")), "Tab again: back on Agents (two tabs)");
  check(where, (await onCard()) === leftOn, `the keys where you left Agents (${leftOn})`);
  await p.keyboard.press("Shift+Tab");
  check(where, await until(p, () => board.tab === "projects" && !!document.activeElement.closest(".today-home-projects")), "Shift+Tab: Projects");
  check(where, (await onCard()) === projOn, `the keys where you left Projects (${projOn})`);
  await p.keyboard.press("Tab");
  check(where, await until(p, () => board.tab === "agents" && !!document.activeElement.closest(".today-home-agents")), "Tab again: round to Agents");
  await p.keyboard.press("Control+Alt+Slash");
  check(where, await until(p, () => /On the board/.test((document.querySelector(".sheet") || {}).innerText || "") && /Ctrl\+Alt\+M\b/.test(document.querySelector(".sheet").innerText)), "Ctrl+Alt+/: the keys");
  await p.keyboard.press("Escape");
  await until(p, () => !document.querySelector(".sheet-back"));
  for (const k of ["n", "x", "?"]) await p.keyboard.press(k);
  await sleep(200);
  check(where, await p.evaluate(() => !document.querySelector(".picker, .sheet-back, .mission, .undo-toast") && document.querySelector(".board-new").hidden), "n, x, ?: nothing (plain keys only move)");
  await p.keyboard.press("Control+Alt+Enter");
  check(where, await until(p, () => board.composing && !document.querySelector(".board-new").hidden && document.activeElement === document.querySelector(".board-new textarea")
                                   && !document.querySelector(".picker")), "Ctrl+Alt+↵: New chat, its own screen, the keys in its box");
  await p.keyboard.press("Control+Alt+ArrowLeft");
  check(where, await until(p, () => document.querySelector(".board-new").hidden && !board.composing), "Ctrl+Alt+←: the board again");

  await p.setViewportSize({ width: 1280, height: 520 });
  await tab(p, "projects");
  const sc = await p.evaluate(() => { const el = document.querySelector(".board-scroll"); el.scrollTop = 200; return el.scrollTop; });
  check(where, sc > 0, `the board scrolls (${sc})`);
  await p.setViewportSize({ width: 1280, height: 800 });

  // A screenshot pasted into the new chat: it goes with what you wrote.
  const made = [];
  await p.route("**/api/new", (r) => { made.push(r.request().postDataJSON()); r.fulfill({ json: { id: "proj-work" } }); });
  await p.keyboard.press("Control+Alt+Enter");
  await until(p, () => document.activeElement === document.querySelector(".board-new textarea"));
  await p.keyboard.type("Fix what this shows");
  await p.evaluate(async () => {
    const c = document.createElement("canvas"); c.width = 40; c.height = 30;
    c.getContext("2d").fillRect(0, 0, 40, 30);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], "image.png", { type: "image/png" }));
    document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  check(where, await until(p, () => !!document.querySelector(".board-new .tray .att.image img")), "a screenshot pasted into the new chat: on it");
  await p.keyboard.press("Enter");
  check(where, await until(p, () => document.querySelector(".board-new").hidden), "started: New chat goes");
  await sleep(400);
  check(where, await p.evaluate(() => !desk.current && getComputedStyle(document.querySelector(".tasks-board")).display !== "none"
                                   && board.tab === "projects" && /Started in Proj/.test((document.querySelector(".toast") || {}).innerText || "")), "and you're on the board's Projects, on with the rest");
  check(where, made.length === 1 && made[0].prompt === "Fix what this shows [Image #1]" && (made[0].images || []).length === 1 && made[0].images[0].type === "image/png" && made[0].images[0].data.length > 20,
        `the picture goes with it (${JSON.stringify(made.map((x) => ({ ...x, images: (x.images || []).length })))})`);
  check(where, await p.evaluate(() => !desk.newChat.tray().length && !desk.newChat.field.value), "and its box is empty again");
  // Ctrl+Alt+M: any chat, by its name; Ctrl+Alt+←: the board.
  await p.keyboard.press("Control+Alt+KeyM");
  check(where, await until(p, () => !!document.querySelector(".picker")), "Ctrl+Alt+M: the menu");
  await p.keyboard.type("login");
  await p.keyboard.press("Enter");
  check(where, await until(p, () => desk.current === "proj-fresh"), "a chat picked by its name: it opens");
  await p.keyboard.press("Control+Alt+ArrowLeft");
  check(where, await until(p, () => !desk.current), "Ctrl+Alt+←: the board");
  await completeOpen(p, where);
  // Reloaded: the tab you were on (Projects), kept.
  check(where, await p.evaluate(() => board.tab === "projects"), "on Projects");
  await p.reload();
  await ready(p);
  check(where, await until(p, () => !!document.querySelector(".tasks-board .tcard") && getComputedStyle(document.querySelector(".stage")).display === "none"), "reloaded: the board");
  check(where, await until(p, () => board.tab === "projects" && !!document.querySelector(".board-today .home > .today-home-projects")
                                   && document.querySelector('.board-switch [data-tab="projects"]').classList.contains("on")), "on the tab you were on: Projects");
  // Left on Tasks (Chats | Tasks, before), with a project picked (or on
  // the Tavern), before they went: Agents (what Tasks had is under them),
  // every project on Projects, and what they kept forgotten.
  const gone = ["board-project", "tavern-seats", "office-seats"];
  await p.evaluate(() => { localStorage.setItem("board-tab", "tasks"); localStorage.setItem("board-project", "proj"); localStorage.setItem("tavern-seats", "{}"); localStorage.setItem("office-seats", "{}"); });
  await p.reload();
  await ready(p);
  check(where, await until(p, (gone) => gone.every((k) => !localStorage.getItem(k)) && board.tab === "agents" && !!document.querySelector(".today-home-agents .home-agents .tcard")
                                       && !document.querySelector(".today-home-projects"), gone),
        "left on Tasks, a project picked (gone): Agents, what they kept forgotten");
  await tab(p, "projects");
  check(where, await p.evaluate(() => { const chips = new Set([...document.querySelectorAll(".today-home-projects .tcard .tcard-chip")].map((c) => c.textContent)); return chips.has("Proj") && chips.has("Other"); }),
        "and on Projects every project's chats");
  // Left on Chats: Projects.
  await p.evaluate(() => localStorage.setItem("board-tab", "chats"));
  await p.reload();
  await ready(p);
  check(where, await until(p, () => board.tab === "projects" && !!document.querySelector(".board-today .today-home-projects")), "left on Chats: Projects");
  check(where, (await text(p, ".board-switch")).trim().split(/\s+/).filter((w) => /^[A-Z]/.test(w)).join(" ") === "Agents Projects", "two tabs: Agents | Projects");
  await p.evaluate(() => boardTab("agents"));
  check(where, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await p.context().close();
}

module.exports = { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures, CHATS, T, NOW };

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("today-view");
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome(), args: ["--disable-audio-output"] });
  try {
    for (const [layout, run] of [["phone", phone], ["wide", wide]]) {
      if (ONLY && ONLY !== layout) continue;
      console.log(layout);
      await run(browser, port).catch((e) => check(layout, false, `crashed: ${e.stack}`));
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
