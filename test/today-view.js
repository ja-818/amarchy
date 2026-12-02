// The home, in a browser (docs/plan-agents-and-projects.md): no tabs, your
// agents beside your projects, with the chats and commitments of a day.
// Needs you counts all that waits on you (a question, a permission, a new
// reply, your commitments due, whom to follow up) and shows only that.
// Your assistant's group: its commitments due now and whom to chase under
// its row; Done, Follow up, Ask and New chat told to it; "2 more
// commitments" opens their board in the home's place, Back is the home;
// ticked off, they go, and the assistant with nothing else is a face.
// Your projects: each a group of its chats, in your order (how many, how
// many need you, a + for a new chat in it), pinned first, then the one you
// last wrote to; a card never moves for what it does (sent to, working,
// running, done); For later folded at the end, a new one up in its project
// until seen. A chat's question answered on its card (sent after Undo), a
// permission allowed, a done chat's Complete (asked first while something
// it started still runs: "Running · what", never done), a stalled one's Ask
// status, Resume on one cut off; a merge on the score; Your missions. Tab
// and Ctrl+Alt+↑ / ↓ move the keys between Agents and Projects. And a
// reply's goal block: never shown, the chat's goal and state. On the phone
// one part under the other, on a computer side by side: the same parts,
// cards, pills and buttons on both. With screenshots.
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
  { key: "late1", kind: "due", what: "Fix the per-minute calc", who: "", due: iso(-1), nudge: "", since: "", chase: "", ref: "", line: "x" },
  { key: "tom1", kind: "due", what: "Submit the fellowship", who: "", due: iso(1), nudge: "", since: "", chase: "", ref: "", line: "y" },
  { key: "week1", kind: "due", what: "Demo to Felipe", who: "", due: iso(3), nudge: "", since: "", chase: "", ref: "", line: "z" },
  { key: "wait1", kind: "waiting", what: "the valuation doc", who: "Felipe", due: "", nudge: "", since: iso(-4), chase: iso(0), ref: "", line: "w" },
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
// (sel: a project's group, For later).
const ids = (p, sel) => p.evaluate((sel) => [...board.box.querySelectorAll(`${sel} .tcard[data-id]`)].map((c) => c.dataset.id), sel);

// Agents and Projects as laid out: their left and top.
const partsAt = (p) => p.evaluate(() => {
  const at = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; };
  return { agents: at(".today-home-agents"), projects: at(".today-home-projects") };
});

// A running chat (its turn over, what it started still at it): in its
// project's group with what runs, not Done, new or stalled, no Complete on
// its card, not needing you; completing it anyway asks first, saying the
// run stops. It ended: Working, then Done, new, in the same place.
async function running(p, where) {
  const was = await ids(p, ".today-project-proj");
  check(where, await p.evaluate((what) => {
    const c = document.querySelector(".today:not([hidden]) .today-project-proj .tcard[data-id=proj-run]");
    return !!c && c.querySelector(".tpill.t-running").textContent.includes(`Running · ${what}`);
  }, RUNNING), "a running chat: in its project's group, Running · what runs");
  check(where, await p.evaluate(() => document.querySelectorAll(".tcard[data-id=proj-run]").length === 1), "only there: not in For later, nor under an agent");
  check(where, await p.evaluate(() => { const x = todayParts(app.view); return ![...x.asks, ...x.blocked, ...x.fresh, ...x.done].some((s) => s.id === "proj-run"); }),
        "it doesn't need you, and isn't done");
  check(where, await p.evaluate(() => ![...document.querySelectorAll(".tcard[data-id=proj-run] .tbtn")].some((b) => /Complete/.test(b.innerText))), "no Complete mission on it");
  await p.evaluate(() => document.querySelector(".tcard[data-id=proj-run]").scrollIntoView({ block: "center" }));
  await p.screenshot({ path: path.join(SHOTS, `${where}-running.png`) });
  await p.evaluate(() => { board.scroll.scrollTop = 0; });
  await p.evaluate(() => todayComplete(row("proj-run")));
  check(where, await until(p, (what) => { const s = document.querySelector(".sheet"); return !!s && s.textContent.includes(`Stops what's still running: ${what}`) && /Stop it and complete/.test(s.textContent); }, RUNNING),
        "Complete anyway: asked first, saying the run stops");
  check(where, !(await p.$(".mission")), "and not celebrated yet");
  await sleep(500);
  await p.screenshot({ path: path.join(SHOTS, `${where}-running-close.png`) });
  await p.evaluate(() => closeSheets());
  check(where, !p.posts.some((x) => /proj-run\/close/.test(x.url)), "nothing closed");
  // It ended: Claude goes on (Working), then it's done, as any chat.
  const set = (o) => p.evaluate((o) => { app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "proj-run" ? { ...x, ...o } : x)) }; refresh(); }, o);
  await set({ status: "working", running: "", background: 0 });
  check(where, await until(p, () => /Working/.test((document.querySelector(".today:not([hidden]) .tcard[data-id=proj-run] .tpill") || {}).textContent || "")), "the run ended: Working");
  await set({ status: "idle", unseen: true });
  check(where, await until(p, () => /Done/.test((document.querySelector(".today:not([hidden]) .tcard[data-id=proj-run] .tpill") || {}).textContent || "")), "then Done, new");
  const now = await ids(p, ".today-project-proj");
  check(where, JSON.stringify(now) === JSON.stringify(was), `and in the same place in its project all along (${now.join(", ")})`);
  // Back as the test's chats are (the list as the host sends it).
  await p.evaluate((chats) => { app.view = { ...app.view, sessions: chats.map((c) => ({ ...c })) }; refresh(); }, CHATS);
  await until(p, () => !!document.querySelector(".today:not([hidden]) .tcard[data-id=proj-run] .tpill.t-running"));
}

// Projects: each a group of its chats, in your order; pinned first in its
// project, then the one you last wrote to; what a chat does never moves its
// card (sent to, working, done). For later folded at the end: one there
// asking stays there, a new one goes up in its project until seen. Needs
// you filters, For later's too. On every width, the filter and the streak
// on one row.
async function sortChecks(p, where) {
  const change = (id, o) => p.evaluate(([id, o]) => { app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === id ? { ...x, ...o, today: { ...x.today, ...(o.today || {}) } } : x)) }; refresh(); }, [id, o]);
  const pill = (id) => p.evaluate((id) => ((document.querySelector(`.tcard[data-id="${id}"] .tpill`) || {}).textContent || "").replace(/^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/, ""), id);
  // The chats as the server has them: what was answered or marked seen here
  // before, this server's list never says (its next list would undo it).
  await p.evaluate((chats) => { ahead.clear(); todayUI.sent.clear(); todayUI.seen.clear(); app.view = { ...app.view, sessions: chats.map((c) => ({ ...c })) }; refresh(); }, CHATS);
  const box = await p.evaluate(() => { const r = document.querySelector(".today-summary"), t = r.querySelector(".ui-filter").getBoundingClientRect(), s = r.querySelector(".ui-score").getBoundingClientRect();
    return { row: Math.abs((t.top + t.bottom) - (s.top + s.bottom)) < 4, inside: s.right <= r.getBoundingClientRect().right + 1 && t.right <= s.left, over: document.documentElement.scrollWidth <= innerWidth }; });
  check(where, box.row && box.inside && box.over, `Needs you and the streak on one row, in the width (${JSON.stringify(box)})`);
  const heads = await p.evaluate(() => [...board.box.querySelectorAll(".tsec .tsec-title")].map((t) => t.textContent));
  check(where, JSON.stringify(heads) === JSON.stringify(["Agents", "Projects", "Proj", "Other", "For later"]), `Agents; Projects: Proj, Other (your order), For later (${heads.join(", ")})`);
  check(where, await p.evaluate(() => { const kids = [...document.querySelector(".board-today .home").children];
    return kids.length === 2 && kids[0].matches(".today-home-agents") && kids[1].matches(".today-home-projects")
      && document.querySelector(".today-home-agents .ui-group").dataset.group === "me-jaken"; }),
        "Agents first, your assistant's group on top; then Projects");
  const head = await p.evaluate(() => {
    const d = document.querySelector(".today-project-proj"), x = todayParts(app.view);
    const ids = [...d.querySelectorAll(".tcard[data-id]")].map((c) => c.dataset.id);
    const need = ids.filter((id) => [...x.asks, ...x.blocked, ...x.fresh].some((s) => s.id === id)).length;
    return { open: d.open, count: d.querySelector(".tsec-count").textContent, n: ids.length, need,
             pill: (d.querySelector(".home-project-extra .tpill") || {}).textContent || "", add: !!d.querySelector(".home-project-new") };
  });
  check(where, head.open && Number(head.count) === head.n && (head.need ? head.pill === `${head.need} need${head.need === 1 ? "s" : ""} you` : !head.pill) && head.add,
        `its project's head, open: how many, how many need you, a + (${JSON.stringify(head)})`);
  const now = await ids(p, ".today-project-proj");
  check(where, now[0] === "proj-work" && /Working/.test(await pill("proj-work")), `a working chat in its project, pinned first, Working on its card (${now.join(", ")})`);
  check(where, now.includes("proj-run"), "a running one in its project too");
  check(where, !now.includes("proj-later") && (await ids(p, ".today-forlater")).includes("proj-later"), "a low one in For later, not in its project");
  check(where, await p.evaluate(() => !document.querySelector(".today-forlater").open), "For later starts folded");

  // Sent to: Working on its card the moment you send, before the server
  // says a word (its Claude may be waking with it), in its place; not
  // taken, as it was.
  const quiet = await p.evaluate(() => { const x = todayParts(app.view);
    return [...document.querySelectorAll(".today-project-proj .tcard[data-id]")].map((c) => c.dataset.id)
      .filter((id) => [...x.ready, ...x.done, ...x.fresh].some((s) => s.id === id)).pop(); });
  const was = await pill(quiet);
  await p.evaluate((id) => {
    const real = api;
    api = () => new Promise((_, no) => { window.sendRefused = () => no(new Error("no")); });
    sendTo(id, { text: "go on" }).catch(() => {});
    api = real;
  }, quiet);
  check(where, await until(p, (id) => /Working/.test((document.querySelector(`.tcard[data-id=${id}] .tpill`) || {}).textContent || ""), quiet), `sent to: Working on its card at once (${quiet})`);
  check(where, JSON.stringify(await ids(p, ".today-project-proj")) === JSON.stringify(now), "in its place");
  await new Promise((r) => setTimeout(r, 1500));      // (the server's lists, which say idle, don't take it back)
  check(where, /Working/.test(await pill(quiet)), "and it stays so while the server hasn't said so");
  await p.evaluate(() => window.sendRefused());
  await until(p, (id) => !/Working/.test((document.querySelector(`.tcard[data-id=${id}] .tpill`) || {}).textContent || ""), quiet);
  const back = await pill(quiet);      // (as it was: but for a minute gone by, "10 min ago" now 11)
  check(where, back.replace(/\d+/g, "#") === was.replace(/\d+/g, "#") && JSON.stringify(await ids(p, ".today-project-proj")) === JSON.stringify(now), `not taken: as it was (${was} → ${back})`);
  await p.evaluate((id) => { const real = api; api = () => Promise.resolve({}); sendTo(id, { text: "/model" }); api = real; }, quiet);
  await new Promise((r) => setTimeout(r, 300));
  check(where, !/Working/.test(await pill(quiet)), "a command (/model) starts nothing");

  // Working, then done: Working, then Done on its card, in its place. Nothing a chat does moves it.
  await change(quiet, { status: "working" });
  check(where, await until(p, (id) => /Working/.test((document.querySelector(`.tcard[data-id=${id}] .tpill`) || {}).textContent || ""), quiet)
        && JSON.stringify(await ids(p, ".today-project-proj")) === JSON.stringify(now), "working: Working, in its place");
  await change(quiet, { status: "idle", unseen: true, today: { state: "done" } });
  await until(p, (id) => /Done/.test((document.querySelector(`.tcard[data-id=${id}] .tpill`) || {}).textContent || ""), quiet);
  check(where, JSON.stringify(await ids(p, ".today-project-proj")) === JSON.stringify(now), "stopped, done and new: in its place, the rest unmoved");
  await change("proj-later", { status: "working" });
  check(where, await until(p, () => /Working/.test((document.querySelector(".today-forlater .tcard[data-id=proj-later] .tpill") || {}).textContent || "")),
        "one in For later working: still in For later, Working");
  await change("proj-later", { status: "waiting", asks: "Claude asks to run x" });
  await until(p, () => !!document.querySelector(".tcard.k-ask[data-id=proj-later]"));
  check(where, (await ids(p, ".today-forlater")).includes("proj-later") && !(await ids(p, ".today-project-proj")).includes("proj-later"), "then asking: still in For later, not up in its project");
  check(where, /1 need/i.test(await text(p, ".today-forlater .tsec-head")), "and its head says so");
  const count = await text(p, ".ui-filter .tab-count");
  check(where, Number(count) >= 1, `Needs you counts it (${count})`);
  await change("proj-later", { status: "idle", asks: "" });
  // New (it answered, unseen): up in its project until you see it, then back in For later.
  await change("proj-later", { unseen: true, today: { state: "done" } });
  check(where, await until(p, () => !!document.querySelector(".today-project-proj .tcard[data-id=proj-later]")), "one in For later, new: up in its project");
  check(where, !(await ids(p, ".today-forlater")).includes("proj-later"), "and not in For later too");
  await p.evaluate(() => document.querySelector(".tcard[data-id=proj-later]").scrollIntoView({ block: "center" }));
  await p.screenshot({ path: path.join(SHOTS, `${where}-later-new.png`) });
  await p.evaluate(() => { board.scroll.scrollTop = 0; });
  await change("proj-later", { unseen: false, today: { state: "" } });
  check(where, await until(p, () => !!document.querySelector(".today-forlater .tcard[data-id=proj-later]")), "seen: back in For later");
  const moved = now.filter((id) => id !== quiet && id !== "proj-work").pop();
  await change(moved, { today: { you_at: Math.floor(Date.now() / 1000) } });
  const wrote = await ids(p, ".today-project-proj");
  check(where, wrote[0] === "proj-work" && wrote[1] === moved, `you wrote to it: first in its project after what's pinned (${wrote.join(", ")})`);

  // The filter: only what needs you, each part's own.
  await change("proj-later", { status: "waiting", asks: "Claude asks to run x" });
  await p.click(".ui-filter");
  await until(p, () => todayUI.needsOnly);
  const onlyThose = await p.evaluate(() => [...board.box.querySelectorAll(".tcard[data-id]")].map((c) => `${c.dataset.id} ${c.className}`));
  check(where, onlyThose.length && !onlyThose.some((c) => /^(proj-work|proj-run|proj-done2) /.test(c))
        && await p.evaluate(() => { const x = todayParts(app.view); return [...board.box.querySelectorAll(".today-home-projects .tcard[data-id]")].every((c) => [...x.asks, ...x.blocked, ...x.fresh].some((s) => s.id === c.dataset.id)); }),
        `Needs you: only the chats that wait on you (${onlyThose.join("; ")})`);
  check(where, await p.evaluate(() => !!document.querySelector('.today-home-agents .ui-group[data-group="me-jaken"] .tcard.k-due') && !document.querySelector(".today-project-other")),
        "Jaken there with his commitments due; a project with nothing for you gone");
  check(where, await p.evaluate(() => { const d = document.querySelector(".today-forlater-needs"); return !!d && d.open && !!d.querySelector(".tcard[data-id=proj-later]"); }), "For later's in sight too");
  check(where, await p.evaluate(() => !document.querySelector(".tcard[data-id=proj-work]")), "and no working chat: it doesn't need you");
  await p.screenshot({ path: path.join(SHOTS, `${where}-needs-you.png`) });
  // Plain keys only move: o isn't the filter any more (its button, or the menu, is).
  await p.keyboard.press("o");
  await sleep(150);
  check(where, await p.evaluate(() => todayUI.needsOnly), "o: nothing (plain keys only move)");
  await p.click(".ui-filter");
  check(where, await until(p, () => !todayUI.needsOnly && !!document.querySelector(".tcard[data-id=proj-work]")), "its button again: everything");

  // Moved by you (the chat's menu: Pinned, Now, For later): pinned first in its project, for later, back in its project.
  const prio = (id, level) => p.evaluate(({ id, level }) => priorityNow(row(id), level), { id, level });
  await p.route("**/priority", (r) => r.fulfill({ json: {} }));
  await prio("proj-perm", "high");
  check(where, await until(p, () => !!document.querySelector(".today-project-proj .tcard[data-id=proj-perm] .prio.high")), "pinned: its flag on");
  await change("proj-perm", { priority: "high" });
  check(where, await until(p, () => document.querySelector(".today-project-proj .tcard[data-id]").dataset.id === "proj-perm"), "pinned: first in its project");
  await prio("proj-perm", "normal");
  check(where, await until(p, () => !document.querySelector(".tcard[data-id=proj-perm] .prio.high")), "Now: its flag off");
  await change("proj-perm", { priority: "normal" });
  await prio("proj-done2", "low");
  check(where, await until(p, () => !!document.querySelector(".today-forlater .tcard[data-id=proj-done2]") && !document.querySelector(".today-project-other")),
        "For later: there, its project's group gone with its last chat");
  await change("proj-done2", { priority: "low" });
  await p.evaluate(() => { document.querySelector(".today-forlater").open = true; document.querySelector(".today-forlater").scrollIntoView(); });
  await p.screenshot({ path: path.join(SHOTS, `${where}-for-later.png`) });
  await prio("proj-done2", "normal");
  check(where, await until(p, () => !!document.querySelector(".today-project-other .tcard[data-id=proj-done2]")), "Now again: back in its project");
  await change("proj-done2", { priority: "normal", unseen: true });
  await prio("proj-done2", "low");
  check(where, await until(p, () => !!document.querySelector(".today-forlater .tcard[data-id=proj-done2]")), "For later on a new one: seen, so in For later");
  await change("proj-done2", { priority: "normal", unseen: false });
  await p.unroute("**/priority");
  await p.evaluate(() => { document.querySelector(".today-forlater").open = false; uiState.open.delete("forlater"); board.scroll.scrollTop = 0; });
  // Back as the test's chats are.
  await p.evaluate((chats) => { ahead.clear(); app.view = { ...app.view, sessions: chats.map((c) => ({ ...c })) }; refresh(); }, CHATS);
  check(where, await until(p, () => !!document.querySelector(".today-project-other .tcard[data-id=proj-done2]") && !!document.querySelector(".today-forlater .tcard[data-id=proj-later]")),
        "back as it was");
}

// The list comes every second or so while chats work: the board isn't drawn
// again for what it doesn't show (a working chat's last second, its step),
// its cards keep their order, and what does change waits for your finger
// to lift (a card moved under a tap opened the one next to it, or under it).
async function steady(p, where) {
  const r = await p.evaluate(async () => {
    const card = document.querySelector(".board-today .tcard");
    const order = () => [...document.querySelectorAll(".board-today .tcard")].map((c) => c.dataset.id || c.innerText.slice(0, 30)).join("|");
    const before = order();
    const orig = app.view;
    const parts = document.querySelector(".today-home-projects");
    const tick = (f) => { app.view = JSON.parse(JSON.stringify(app.view)); app.view.sessions.forEach(f); refresh(); };
    tick((s) => { if (s.today) s.today.at = Math.floor(s.today.at / 60) * 60 + 30; s.doing = { tool: "Read", input: "x" }; });
    tick((s) => { if (s.today) s.today.at += 15; });
    const kept = card.isConnected && parts.isConnected && order() === before;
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
  check(where, r.kept, "a working chat's every second: the board and its parts stay, in their order");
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
  const inCard = await p.evaluate(() => { const c = [...document.querySelectorAll(".board-today .tcard")].find((x) => cardInside(x).length >= 2); c.querySelector(".today-go").focus(); return c.dataset.id || "#task"; });
  const at = () => p.evaluate(() => { const a = document.activeElement, c = a.closest(".tcard"); return [a.matches(".today-go") ? "head" : cardInside(c).indexOf(a), (c && c.dataset.id) || "#task"]; });
  const seen = [];
  for (const k of ["l", "l", "h", "h", "l", "h"]) { await p.keyboard.press(k); seen.push(await at()); }
  const part = await p.evaluate(() => boardPartOf());
  check(where, JSON.stringify(seen.map((x) => x[0])) === JSON.stringify([0, 1, 0, "head", 0, "head"]) && seen.every((x) => x[1] === inCard) && part === "agents",
        `l into a card (Jaken's first commitment) and along it, h back and out; the keys stay in Agents (${JSON.stringify([inCard, seen, part])})`);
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
  const needs = await p.evaluate(() => todayCount(app.view));
  await set({ interrupted: true, sleeping: true });
  check(where, await until(p, () => { const c = document.querySelector(".today:not([hidden]) .tcard[data-id=proj-later] .tpill");
                                       return !!c && c.textContent === "Interrupted" && c.classList.contains("t-warn"); }), "a turn cut off: its card says Interrupted");
  check(where, await p.evaluate((n) => todayCount(app.view) === n + 1 && todayParts(app.view).fresh.some((s) => s.id === "proj-later"), needs),
        "it needs you (Resume): under Needs you, counted");
  check(where, await p.evaluate(() => !!document.querySelector(".today-project-proj .tcard[data-id=proj-later]")), "one for later: up in its project until it's carried on");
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
  const t = await text(p, ".today:not([hidden])");
  check(where, /Agents/i.test(t) && /Projects/i.test(t) && /For later/i.test(t), "the home: Agents, Projects, For later");
  check(where, /Submit it now\?/.test(t) && /Claude asks to run gcloud/.test(t), "a chat's question and a permission are your move");
  const jaken = await text(p, '.ui-group[data-group="me-jaken"]');
  check(where, /Fix the per-minute calc/.test(jaken) && /Submit the fellowship/.test(jaken) && !/Demo to Felipe/.test(jaken),
        "commitments due by tomorrow are your move: under Jaken, your assistant (not the week's)");
  check(where, /Felipe/.test(jaken) && !!(await p.$('.ui-group[data-group="me-jaken"] .tcard.k-chase')), "who to follow up today too");
  check(where, /^2 more commitments/.test((await text(p, '.ui-group[data-group="me-jaken"] .bsec-more')).trim()), "the rest: 2 more commitments");
  check(where, /1 day|yesterday/.test(t), "a late loop says how late");
  check(where, /Study: T3 vs amarchy/.test(await text(p, ".today-project-proj")) && /Stalled/.test(await text(p, ".tcard[data-id=proj-quiet]")), "done chats in their project; a stalled one says so");
  check(where, /Complete all 2/.test(await text(p, ".today-home-projects > .tsec-head")), "Complete all, with two done, on Projects' head");
  check(where, /stale cookie/.test(await text(p, ".tcard.k-fresh[data-id=proj-fresh]")), "finished but not seen: it needs you, with what it said");
  check(where, await p.evaluate(() => { const c = document.querySelector(".tcard.k-fresh[data-id=proj-fresh]"); const pill = c && c.querySelector(".tpill.t-new");
    return !!c && c.classList.contains("unseen") && /gradient/.test(getComputedStyle(c).backgroundImage) && /inset/.test(getComputedStyle(c).boxShadow)
      && !!pill && pill.innerText.trim() === "New" && !!pill.querySelector(".tpill-beat") && getComputedStyle(pill).backgroundColor !== "rgba(0, 0, 0, 0)"; }),
    "not seen yet: lit (washed, a bar down its edge, a filled New beating)");
  check(where, await p.evaluate(() => !!document.querySelector(".tcard.k-ask.unseen[data-id=proj-ask]")), "a question you haven't seen: lit too");
  check(where, await p.evaluate(() => [...document.querySelectorAll(".tcard.unseen")].every((c) => ["proj-fresh", "proj-ask"].includes(c.dataset.id))),
        "only what you haven't seen is lit");
  check(where, await p.evaluate(() => { const a = document.querySelector(".tcard.k-done a.tbtn"); return !!a && a.href === "https://github.com/x/y/pull/1" && /Open the PR/.test(a.innerText); }), "a done chat's Review: the link its reply gave");
  check(where, await p.evaluate(() => { const g = document.querySelector(".today-home-agents .ui-group");
    return !!g && g.dataset.group === "me-jaken" && !!g.querySelector(":scope > .ticket > .tcard.k-assistant") && !/Complete/.test(g.querySelector(".tcard.k-assistant").innerText); }),
        "your assistant: the first in Agents, its row on top of its group, never to finish");
  // Seen without opening: off Needs you.
  await p.evaluate(() => { const c = document.querySelector(".tcard[data-id=proj-fresh]"); [...c.querySelectorAll(".tbtn")].find((b) => b.innerText === "Seen").click(); });
  check(where, await until(p, () => !document.querySelector(".tcard.k-fresh[data-id=proj-fresh]")), "Seen: off Needs you");
  check(where, await p.evaluate(() => !document.querySelector(".tcard.unseen[data-id=proj-fresh]")), "seen: no longer lit");
  check(where, await p.evaluate(() => !document.querySelector(".today-home-projects details.tsec:not(.today-forlater) .tcard .tcard-chip")
                                      && document.querySelector(".today-project-proj .tsec-title").textContent === "Proj"
                                      && document.querySelectorAll(".today-forlater .tcard .tcard-chip").length >= 1
                                      && [...document.querySelectorAll(".today-forlater .tcard .tcard-chip")].every((c) => c.textContent === "Proj")),
        "a chat under its project's head doesn't name it again; one for later does");
  check(where, await p.evaluate(() => !document.querySelector(".today-opt.primary")), "no option is pushed on you");
  await p.evaluate(() => { board.scroll.scrollTop = 0; });
  await p.screenshot({ path: path.join(SHOTS, `${where}-home.png`) });
  // Projects in sight (the board scrolls inside: a shot of the whole part is blank past the screen).
  await p.evaluate(() => { document.querySelectorAll(".toast:not(.undo-toast)").forEach((t) => t.remove()); document.querySelector(".today-home-projects").scrollIntoView(); });
  await p.screenshot({ path: path.join(SHOTS, `${where}-projects.png`) });
  await p.evaluate(() => { board.scroll.scrollTop = 0; });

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

  const tapIn = (what, label) => p.evaluate(({ what, label }) => {
    const row = [...document.querySelectorAll(".today:not([hidden]) .tcard.k-due, .today:not([hidden]) .tcard.k-chase")].find((r) => r.innerText.includes(what));
    const b = row && [...row.querySelectorAll(".tbtn")].find((x) => x.innerText.trim().replace(/^[^A-Za-z]+/, "") === label);
    if (b) b.click();
    return !!b;
  }, { what, label });
  // Your score before anything's done today: a 3-day streak at risk, 0 of your goal of 5; a stalled chat cools it.
  check(where, await until(p, () => { const x = document.querySelector(".today:not([hidden]) .ui-score.risk.cool"); return x && /3/.test(x.innerText) && /0\/5/.test(x.innerText); }),
        `the score: a 3-day streak at risk, 0/5, cooled by a stalled chat (${await p.evaluate(() => { const x = document.querySelector(".today:not([hidden]) .ui-score"); return x && x.className + " " + JSON.stringify(x.innerText) + " " + JSON.stringify(app.view.missions.goal); })})`);
  const before = await p.evaluate(() => todayCount(app.view));
  check(where, await tapIn("per-minute", "Done"), "a loop's Done tapped");
  check(where, await until(p, () => /Commitment kept/i.test((document.querySelector(".mission-kicker") || {}).innerText || "")), "a commitment done: COMMITMENT KEPT");
  check(where, await p.evaluate((n) => todayCount(app.view) === n - 1, before), `told your assistant: off Needs you at once (was ${before})`);
  check(where, /Commitments don't count/.test(await text(p, ".mission-stats")) && !(await p.$(".mission-earned")), "it doesn't count: only merges do");
  await p.evaluate(() => { const m = document.querySelector(".mission"); if (m) m.remove(); });
  await sleep(300);
  const done = p.posts.find((x) => /today\/loop/.test(x.url) && x.body.action === "done");
  check(where, !!done && done.body.key === "late1", "Done goes to your assistant, by the loop's key");
  check(where, /Sent to Jaken/.test(await text(p, '.ui-group[data-group="me-jaken"]')), "the loop says it was sent, under Jaken");
  check(where, await tapIn("valuation", "Follow up"), "Follow up tapped");
  await sleep(300);
  check(where, p.posts.some((x) => /today\/loop/.test(x.url) && x.body.action === "chase" && x.body.key === "wait1"), "the follow-up goes to your assistant");
  check(where, await tapIn("Submit the fellowship", "Ask Jaken…"), "Ask Jaken… tapped");
  check(where, await until(p, () => document.activeElement && document.activeElement.matches(".tcard-ask")), "its box, the keyboard in it");
  await p.keyboard.type("Draft it for me tonight");
  await p.keyboard.press("Enter");
  await sleep(300);
  const asked = p.posts.find((x) => /today\/loop/.test(x.url) && x.body.action === "ask");
  check(where, !!asked && asked.body.key === "tom1" && asked.body.text === "Draft it for me tonight", `what to do goes to your assistant (${JSON.stringify(asked && asked.body)})`);
  // Later this week: "2 more commitments", their board in the home's place (the home has today's).
  await p.evaluate(() => document.querySelector('.ui-group[data-group="me-jaken"] .bsec-more').click());
  check(where, await until(p, () => boardsUI.open === "commitments" && here() === "#/b/commitments" && !!document.querySelector(".board-today .ui-kanban")
                                    && !document.querySelector(".today-home-agents")), "2 more commitments: their board, in the home's place (#/b/commitments)");
  check(where, /Kept by Jaken/.test(await text(p, ".ui-page-head")), "its head: kept by Jaken");
  await p.evaluate(() => boardsPickColumn(boardsLoops(), "This week"));
  check(where, await until(p, () => !!document.querySelector('.ui-kanban-col.on[data-col="This week"] .tcard.k-due')), "Commitments: This week");
  // New chat…: a chat just for it, its note optional (Enter in an empty box starts it).
  check(where, await tapIn("Demo to Felipe", "New chat…"), "New chat… tapped");
  check(where, await until(p, () => document.activeElement && document.activeElement.matches(".tcard-ask") && /optional/.test(document.activeElement.placeholder)), "its box, the note optional");
  await p.screenshot({ path: path.join(SHOTS, `${where}-loop-chat.png`) });
  await p.keyboard.press("Enter");
  await sleep(300);
  const started = p.posts.find((x) => /today\/loop/.test(x.url) && x.body.action === "session");
  check(where, !!started && started.body.key === "week1" && !started.body.text, `a new chat for it goes to your assistant (${JSON.stringify(started && started.body)})`);
  check(where, /Jaken starts a chat for it/.test(await text(p, ".today:not([hidden])")), "the loop says so");
  // A loop whose line names its chat: Open chat, no New chat.
  check(where, !(await tapIn("Try json-render", "New chat…")), "a loop with its chat: no New chat…");
  check(where, await tapIn("Try json-render", "Open chat"), "Open chat tapped");
  check(where, await until(p, () => desk.current === "proj-quiet" || here() === "#/s/proj-quiet"), "its chat opens");
  await p.evaluate(() => { if (desk.current) boardBack(true); else go("#/today"); });
  await until(p, () => !desk.current && !/^#\/s\//.test(here()) && !!document.querySelector(".today:not([hidden])"));
  check(where, await until(p, () => boardsUI.open === "commitments" && !!document.querySelector(".board-today .ui-kanban")), "back from its chat: the board, where you were");
  await p.evaluate(() => document.querySelector(".ui-page-back").click());
  check(where, await until(p, () => !boardsUI.open && !document.querySelector(".board-today .ui-kanban") && !!document.querySelector('.today-home-agents .ui-group[data-group="me-jaken"]')),
        "Back: the home, Jaken's group");
  // Your assistant ticked them off (its loops file, as the next list has
  // it): off the home, Needs you counts them no more (one you said is
  // Done stopped counting then), and Jaken, with nothing else for you, is a
  // face.
  const counted = await p.evaluate(() => {
    const q = todayParts(app.view);
    return { n: todayCount(app.view), open: [...q.chaseNow, ...q.dueNow].filter((l) => !todayLoopDone(app.view, l)).length };
  });
  await p.evaluate(() => { window.__loops = []; app.view = { ...app.view, today: { ...app.view.today, loops: [] } }; refresh(); });
  check(where, await until(p, (c) => !document.querySelector(".today-home-agents .tcard.k-due, .today-home-agents .tcard.k-chase, .today-home-agents .bsec-more")
                                     && Number((document.querySelector(".ui-filter .tab-count") || {}).textContent || 0) === c.n - c.open, counted),
        `commitments ticked off: off the home, Needs you without the ones still open (${JSON.stringify(counted)})`);
  check(where, await p.evaluate(() => !!document.querySelector(".today-home-agents .ui-faces .tcard.k-face[data-id=me-jaken]") && !document.querySelector(".today-home-agents .ui-group")),
        "Jaken, nothing else for you: a face");
  await p.screenshot({ path: path.join(SHOTS, `${where}-face.png`) });

  check(where, await click(p, ".tcard.k-stale .tbtn", "Ask status"), "a stalled chat asked");
  await sleep(300);
  check(where, p.posts.some((x) => /proj-quiet\/send/.test(x.url) && /Where does this stand/.test(x.body.text)), "the ask goes to that chat");
  await unsent(p);

  // A merge comes (the server saw it): a flash by the score, which counts it; its card says Merged ✓.
  const mergedAt = Math.floor(Date.now() / 1000) - 30;
  await p.evaluate((at) => {
    window.__merges = [{ id: "proj-done", at, task: "Study: T3 vs amarchy", repo: "proj", took: 1800, kind: "merge", via: "pr", url: "https://github.com/x/y/pull/1" }];
    window.__rows = { "proj-done": { merged: { at, n: 1, via: "pr", url: "https://github.com/x/y/pull/1", pr: 1, into: "dev", since: 0 } } };
    const m = app.view.missions;
    app.view = { ...app.view, sessions: app.view.sessions.map((x) => ({ ...x, ...(window.__rows[x.id] || {}) })),
                 missions: { ...m, today: window.__merges, streak: 4, week: [...m.week.slice(0, 6), 1], total: 10 } };
    refresh();
    missionsWatch();
  }, mergedAt);
  check(where, await until(p, () => /Merged ✓/.test((document.querySelector(".today:not([hidden]) .ui-score-flash") || {}).innerText || ""), null, 8000), "a merge: Merged ✓ flashes by the score");
  check(where, await until(p, () => { const x = document.querySelector(".today:not([hidden]) .ui-score"); return x && !x.matches(".risk") && /4/.test(x.innerText) && /1\/5/.test(x.innerText); }),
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

  // Complete a merged one: mission complete, then closed (nothing to lose: no sheet), with Undo.
  check(where, await click(p, ".tcard[data-id=proj-done] .tbtn", "Complete mission"), "a merged chat's Complete mission tapped");
  check(where, await until(p, () => !!document.querySelector(".tcard.completing .tcard-complete")), "Mission complete, on its card");
  check(where, await until(p, () => !!document.querySelector(".mission .mission-kicker") && /Mission complete/i.test(document.querySelector(".mission-kicker").innerText)
                                    && /1 merged today/.test(document.querySelector(".mission-stats").innerText)),
        "then the celebration: MISSION COMPLETE, 1 merged today");
  check(where, /1 more to complete/.test(await text(p, ".mission-stats")), "nothing needs you, another done one left: it's still to complete");
  const earned = () => p.evaluate(() => [...document.querySelectorAll(".mission-earned .tpill")].map((x) => x.innerText.trim()));
  const got2 = await earned();
  check(where, got2.includes("Day 4 streak") && got2.includes("Ensign"), `the streak's day, the rank (${got2.join(", ")})`);
  await sleep(700);
  await p.screenshot({ path: path.join(SHOTS, `${where}-complete.png`) });
  await p.evaluate(() => { const m = document.querySelector(".mission"); if (m) m.remove(); });
  check(where, await until(p, () => !!document.querySelector(".undo-toast") && /Mission complete/.test(document.querySelector(".undo-toast").innerText) && !document.querySelector(".sheet")), "then closed, with Undo");
  await sleep(5600);
  check(where, p.posts.some((x) => /proj-done\/close/.test(x.url)), "closed once Undo's gone");
  check(where, /1\/5/.test(await text(p, ".today:not([hidden]) .ui-score")), "the score as it was: completing doesn't count again");

  // One not merged: closed, said not to count; the stalled flame warm again.
  check(where, await click(p, ".tcard[data-id=proj-quiet] .tbtn", "Complete mission"), "the stalled one completed");
  check(where, await until(p, () => /Closed/i.test((document.querySelector(".mission-kicker") || {}).innerText || "") && /doesn't count/.test(document.querySelector(".mission-stats").innerText)),
        "not merged: CLOSED, it doesn't count");
  await p.evaluate(() => { const m = document.querySelector(".mission"); if (m) m.remove(); });
  check(where, await until(p, () => !document.querySelector(".today:not([hidden]) .ui-score.cool")), "nothing stalled: the flame's warm again");
  check(where, /Done · not merged/.test(await text(p, ".tcard[data-id=proj-done2] .tpill")), "a done chat not merged says so");

  // The last done one, not merged: all clear told, quietly.
  check(where, await click(p, ".tcard[data-id=proj-done2] .tbtn", "Complete mission"), "the last done one completed");
  check(where, await until(p, () => /Closed/i.test((document.querySelector(".mission-kicker") || {}).innerText || "")), "CLOSED");
  await sleep(300);
  check(where, p.posts.some((x) => /missions\/clear/.test(x.url)), "nothing left: all clear told");
  await sleep(500);
  await p.screenshot({ path: path.join(SHOTS, `${where}-closed.png`) });
  await p.evaluate(() => { const m = document.querySelector(".mission"); if (m) m.remove(); });
  await p.evaluate(() => [...document.querySelectorAll(".undo-toast .text-btn")].pop().click());
  check(where, await until(p, () => /1\/5/.test(document.querySelector(".today:not([hidden]) .ui-score").innerText)), "Undo: the score as it was");

  // A fast reply: a flash by the score.
  await p.evaluate(() => { app.view.missions = { ...app.view.missions, replies: { n: 3, fast: 2, streak: 2, best: 4 } }; missionsWatch(); });
  check(where, await until(p, () => /Fast reply ×2/.test((document.querySelector(".today:not([hidden]) .ui-score-flash") || {}).innerText || "")), "a fast reply flashes by the score");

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
  await p.evaluate(() => document.querySelector(".today:not([hidden]) .ui-score").click());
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
  check(where, await until(p, () => /1\/6/.test(document.querySelector(".today:not([hidden]) .ui-score").innerText)), "the score says 1/6");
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

  // Your commitments back, as the test has them: under Jaken again.
  await p.evaluate((loops) => { window.__loops = null; app.view = { ...app.view, today: { ...app.view.today, loops } }; refresh(); }, LOOPS);
  check(where, await until(p, () => !!document.querySelector('.today-home-agents .ui-group[data-group="me-jaken"] .tcard.k-due') && !document.querySelector(".ui-faces")),
        "commitments due again: Jaken's group is back");
}

// The home as a structure, for the phone's and the computer's to be
// compared: the bar's parts, Needs you, and each part (Agents, Projects):
// its head, its groups (whose, each card's chat, pill and buttons, "N
// more"), its faces, its projects' groups (head, count, cards). Only the
// layout may differ.
const SHAPE = () => {
  const bar = [...document.querySelector(".board-head-in").children].map((c) => c.className.split(" ").pop());
  const card = (c) => [c.dataset.id || (c.querySelector(".tcard-title") || {}).textContent,
    ((c.querySelector(".tpill") || {}).textContent || "").replace(/^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/, ""), [...c.querySelectorAll(".tcard-actions .tbtn")].map((x) => x.textContent.trim()).join("|")];
  const part = (sel) => {
    const p = board.box.querySelector(sel);
    return p ? { head: p.querySelector(":scope > .tsec-head").textContent,
      groups: [...p.querySelectorAll(".ui-group")].map((g) => ({ who: g.dataset.group, cards: [...g.querySelectorAll(".tcard")].map(card),
        more: [...g.querySelectorAll(".bsec-more")].map((b) => b.textContent.trim()) })),
      faces: [...p.querySelectorAll(".ui-faces .tcard")].map((c) => c.dataset.id),
      sections: [...p.querySelectorAll("details.tsec")].map((s) => ({ title: s.querySelector(".tsec-title").textContent, head: s.querySelector(".tsec-head").textContent,
        open: s.open, cards: [...s.querySelectorAll(".tcard")].map(card) })) } : null;
  };
  return JSON.stringify({ bar, tabs: !!document.querySelector(".board-switch"), summary: document.querySelector(".today-summary .ui-filter").textContent.replace(/\s+/g, ""),
                          agents: part(".today-home-agents"), projects: part(".today-home-projects") });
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

// Your assistant's commitments, for the eye; a commitment's line (when, its
// buttons) fits the Agents part, never a word a line.
async function shotLoops(p, where) {
  await p.locator('.ui-group[data-group="me-jaken"]').screenshot({ path: path.join(SHOTS, `${where}-commitments.png`) });
  check(where, await p.evaluate(() => [...document.querySelectorAll(".tcard.k-chase .tcard-meta, .tcard.k-due .tcard-meta")]
    .every((m) => m.getBoundingClientRect().height < 2.6 * parseFloat(getComputedStyle(m).lineHeight || "16") || m.getBoundingClientRect().height < 48)),
        "a commitment's when and its buttons fit: no word a line");
}

// Complete mission from an open chat (its bar's Complete): home at once,
// every chat on it and in sight, whatever the overlay did (a blur over the
// board left it blank in Safari); its sound is Web Audio, never an <audio>
// (that made the page the Mac's Now Playing: F8 played the chime again).
async function completeOpen(p, where) {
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
  check(where, seen >= 2 && !(await p.evaluate(() => !!document.querySelector(".tcard[data-id=proj-fresh]"))), `every other chat, in sight (${seen} cards)`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-completed-open.png`) });
  check(where, await p.evaluate(() => window.__media === 0), "its sound isn't an <audio> element");
}

async function phone(browser, port) {
  const where = "phone";
  const p = await page(browser, "phone", port);
  await p.goto("/");
  await ready(p);
  check(where, await until(p, () => !!document.querySelector(".home-view .tasks-board .board-today .today-home-agents") && !!document.querySelector(".board-today .today-home-projects")),
        "opens on the board, as a computer does: Agents and Projects");
  check(where, await p.evaluate(() => !document.querySelector(".list-view, .home-tabs, .hero, .session-row")), "no list of its own: the board is the home");
  check(where, await p.evaluate(() => !document.querySelector(".board-switch")), "no tabs: no Chats | Tasks");
  check(where, (await text(p, ".today-summary .ui-filter .tab-count")) === "6",
        `Needs you counts it all: 2 questions, 1 new, 2 commitments due, 1 to follow up (${(await text(p, ".today-summary .ui-filter")).replace(/\s+/g, " ")})`);
  const at = await partsAt(p);
  check(where, at.agents[1] < at.projects[1] && at.agents[0] === at.projects[0], `Agents over Projects, one under the other (${JSON.stringify(at)})`);
  shapes.phone = await p.evaluate(SHAPE);
  await shotLoops(p, where);
  await sortChecks(p, where);
  check(where, await p.evaluate(() => { const b = document.querySelector(".board-head-in .ui-brand").getBoundingClientRect(), s = document.querySelector(".board-search").getBoundingClientRect();
                                        return s.top >= b.bottom - 1 && s.width > 300 && document.documentElement.scrollWidth <= innerWidth; }),
        "its bar fits the phone: the search on a row of its own, nothing wider than the screen");
  check(where, await p.evaluate(() => getComputedStyle(document.querySelector(".board-search input")).fontSize === "16px"), "the search at 16px: iOS doesn't zoom in on it");
  // + : first which project (the last one you used lit); a tap on it: the new chat's box at the top of the board, its keyboard up; Not now: away.
  await p.evaluate(() => document.querySelector(".board-new-btn").click());
  check(where, await until(p, () => /which project/.test((document.querySelector(".sheet") || {}).innerText || "") && !!document.querySelector(".sheet .ui-menu .menu-item.on")),
        "+: which project first, one lit");
  await p.click(".sheet .ui-menu .menu-item.on");
  check(where, await until(p, () => !document.querySelector(".board-new").hidden && document.activeElement === document.querySelector(".board-new textarea")), "+: the new chat's box, its keyboard up");
  await p.evaluate(() => document.querySelector(".board-new-close").click());
  check(where, await until(p, () => document.querySelector(".board-new").hidden), "Not now: away again");
  // A project's +: a new chat in that project, its box up; its group stays open.
  await p.evaluate(() => document.querySelector(".today-project-other .home-project-new").click());
  check(where, await until(p, () => !document.querySelector(".board-new").hidden && desk.newChat && desk.newChat.repo() === "other"), "a project's +: a new chat in it, its box up");
  check(where, await p.evaluate(() => document.querySelector(".today-project-other").open), "and its group stays open");
  await p.evaluate(() => document.querySelector(".board-new-close").click());
  await until(p, () => document.querySelector(".board-new").hidden);
  // Started: you stay on the board (it shows there once it's done), as after sending any chat something.
  await p.route("**/api/new", (r) => r.fulfill({ json: { id: "proj-work" } }));
  await p.evaluate(() => document.querySelector(".board-new-btn").click());
  await p.click(".sheet .ui-menu .menu-item.on");
  await until(p, () => document.activeElement === document.querySelector(".board-new textarea"));
  await p.keyboard.type("Look into the search page");
  await p.evaluate(() => document.querySelector(".board-new .start-chat .send").click());
  await sleep(500);
  check(where, await p.evaluate(() => !app.session && document.querySelector(".board-new").hidden && /Started in Proj/.test((document.querySelector(".toast") || {}).innerText || "")),
        "a new chat started: you stay on the board");
  await p.unroute("**/api/new");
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
  await common(p, where);
  // A card opens its chat, its own screen; Back: the board, where it was.
  await p.evaluate(() => { board.box.style.paddingBottom = "400px"; board.scroll.scrollTop = 60; document.querySelector(".ticket[data-id=proj-work] .today-go").click(); });
  check(where, await until(p, () => app.session && app.session.id === "proj-work"), "a card opens its chat");
  shapes.phoneHead = await p.evaluate(HEAD);
  check(where, await until(p, () => !!document.querySelector(".chat-dock .cbtn.send svg") && !!document.querySelector(".chat-dock .cbtn.mic svg")),
        "Send and the mic are drawings: they never wait on the font");
  await p.screenshot({ path: path.join(SHOTS, "phone-chat-open.png") });
  await p.evaluate(() => go("#/"));
  check(where, await until(p, () => !app.session && !!document.querySelector(".home-view .tasks-board") && board.scroll.scrollTop === 60), `back: the board, where it was (${await p.evaluate(() => [board.scroll.scrollTop, board.scroll.scrollHeight, board.scroll.clientHeight].join(","))})`);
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
  check(where, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await p.context().close();
}

async function wide(browser, port) {
  const where = "wide";
  const p = await page(browser, "wide", port);
  await p.goto("/");
  await ready(p);
  check(where, await until(p, () => !!document.querySelector(".tasks-board .board-today .today-home-agents") && !!document.querySelector(".board-today .today-home-projects")
                                   && getComputedStyle(document.querySelector(".stage")).display === "none"), "launched: the board, the whole window: Agents and Projects");
  check(where, await p.evaluate(() => !document.querySelector(".panel, .ball, .board-classic, .today-btn")), "no list beside it: the board is the only layout");
  check(where, await p.evaluate(() => { const kids = [...document.querySelector(".board-head-in").children];
    return kids.length === 3 && [".ui-brand", ".board-search", ".board-new-btn.ui-action"].every((sel, i) => kids[i].matches(sel)); }),
        "the bar: the Ⓐ (its menu), the search, New chat (outlined); no tabs");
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
  check(where, await until(p, () => document.activeElement && document.activeElement.matches(".tcard > .today-go")), "the keys on the first card at once");
  // One card, one surface: no stripe on its left, its head no box of its own.
  const look = await p.evaluate(() => {
    const c = document.querySelector(".tcard.k-ask"), hd = c.querySelector(".tcard-head"), cs = getComputedStyle(c);
    return { left: cs.borderLeftWidth, right: cs.borderRightWidth, leftColor: cs.borderLeftColor, rightColor: cs.borderRightColor,
             headBg: getComputedStyle(hd).backgroundColor };
  });
  check(where, look.left === look.right && look.leftColor === look.rightColor && /rgba\(0, 0, 0, 0\)|transparent/.test(look.headBg), `no stripe, no box in the card (${JSON.stringify(look)})`);
  check(where, (await text(p, ".today-summary .ui-filter .tab-count")) === "6",
        `Needs you counts it all: 2 questions, 1 new, 2 commitments due, 1 to follow up (${(await text(p, ".today-summary .ui-filter")).replace(/\s+/g, " ")})`);
  const at = await partsAt(p);
  check(where, at.agents[0] < at.projects[0] && at.agents[1] === at.projects[1], `Agents beside Projects, side by side (${JSON.stringify(at)})`);
  check(where, /Try json-render/.test(await text(p, ".board-today")), "a ticket says its goal");
  shapes.wide = await p.evaluate(SHAPE);
  await shotLoops(p, where);
  // The phone and the computer: one app. The same bar, parts, groups, cards, pills and buttons.
  if (shapes.phone) check("both", shapes.phone === shapes.wide, `the phone's board is the computer's${shapes.phone === shapes.wide ? "" : `\n    phone ${shapes.phone}\n    wide  ${shapes.wide}`}`);
  await common(p, where);

  // Hovered: the whole card lights, as one.
  const box = await p.evaluate(() => { const r = document.querySelector(".tcard[data-id=proj-fresh] .tcard-text").getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height / 2 }; });
  await p.mouse.move(box.x, box.y);
  await sleep(250);
  const hov = await p.evaluate(() => { const c = document.querySelector(".tcard[data-id=proj-fresh]"); return [getComputedStyle(c).backgroundImage, getComputedStyle(c.querySelector(".tcard-head")).backgroundColor]; });
  check(where, /gradient/.test(hov[0]) && /rgba\(0, 0, 0, 0\)|transparent/.test(hov[1]), `the card lights under the pointer, not its head alone (${hov.join(" | ")})`);
  await p.mouse.move(5, 790);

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

  // Sent from an open chat: back to the board, it's off your move, the next lit with the keys.
  await p.evaluate(() => todayOpen(row("proj-quiet")));
  check(where, await until(p, () => desk.current === "proj-quiet"), "another opened");
  await p.evaluate(() => desk.chat.post("send", { text: "Go on" }));
  check(where, await until(p, () => !desk.current), "sent: back on the board");
  // (The next: a chat that asks you or is new, a card of yours under an agent, a commitment due.)
  check(where, await until(p, () => { const n = document.querySelector(".board-today .next"); return !!n && n.contains(document.activeElement) && !n.closest("[data-id=proj-quiet]")
                                       && !!n.closest(".ticket.yours, .ui-group-kids"); }, null, 2000),
        `the next that's your move lit, the keys on it (${await p.evaluate(() => { const n = document.querySelector(".board-today .next"); return n ? `${n.className} ${n.dataset.id || n.innerText.replace(/\s+/g, " ").slice(0, 30)}` : "none"; })})`);
  // (Your commitments due among them: some always wait here.)
  const told = await p.evaluate(() => (document.querySelector(".toast") || {}).innerText || "");
  check(where, /^Sent\. [1-9]\d* more for you$/.test(told), `told how many more wait on you (${told})`);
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
  check(where, await until(p, () => here() === "#/today" && !!document.activeElement.closest(".today-home-agents")), `#/tasks: the home, the keys in Agents (${await p.evaluate(() => here())})`);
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
                                   && !board.box.querySelector(".ui-filter, .today-home-agents")), "a chat by its name, the word lit, instead of the home");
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
  check(where, await until(p, () => !board.query && !!board.box.querySelector(".ui-filter") && !!board.box.querySelector(".today-home-projects")), "Esc: the home again");

  // Keys: j / k move; Tab Agents or Projects; Ctrl+Alt+/ the keys, Ctrl+Alt+↵ a new chat, Ctrl+Alt+← away.
  await p.evaluate(() => { document.activeElement.blur(); board.scroll.focus(); });
  await p.keyboard.press("j");
  const first = await onCard();
  await p.keyboard.press("j");
  await p.keyboard.press("j");
  const second = await onCard();
  check(where, !!first && !!second && first !== second, `j moves from card to card (${first} → ${second})`);
  check(where, await p.evaluate(() => { const c = document.activeElement.closest(".tcard"); return getComputedStyle(c).borderTopColor === getComputedStyle(document.documentElement).getPropertyValue("--focus-ring").trim() || /gradient/.test(getComputedStyle(c).backgroundImage); }),
        "the card under the keys is lit, the whole of it");
  await p.keyboard.press("k");
  check(where, (await onCard()) !== second, "k goes back");
  await p.keyboard.press("End");
  const last = await p.evaluate(() => (document.activeElement.closest(".tcard") || {}).dataset?.id || document.activeElement.textContent);
  await p.keyboard.press("g");
  const top = await p.evaluate(() => document.activeElement.closest(".tcard") && document.activeElement.closest(".tcard").dataset.id);
  check(where, !!last && top === "me-jaken" && last !== top, `End / g: the last card and the first (${last}, ${top})`);
  // From Jaken, j goes on to what he needs from you; Tab to Projects and back.
  await p.keyboard.press("j");
  check(where, await p.evaluate(() => !!document.activeElement.closest('.ui-group[data-group="me-jaken"] .ui-group-kids .tcard.k-chase, .ui-group[data-group="me-jaken"] .ui-group-kids .tcard.k-due')),
        "j from Jaken: on to his commitments");
  await p.keyboard.press("Tab");
  check(where, await until(p, () => !!document.activeElement.closest(".today-home-projects")), "Tab: the keys in Projects");
  await p.keyboard.press("j");
  check(where, await p.evaluate(() => !!document.activeElement.closest(".today-home-projects")), "j in Projects: on through its chats");
  await p.keyboard.press("Tab");
  check(where, await until(p, () => !!document.activeElement.closest(".today-home-agents")), "Tab again: back in Agents (two parts)");
  await p.keyboard.press("Shift+Tab");
  check(where, await until(p, () => !!document.activeElement.closest(".today-home-projects")), "Shift+Tab: Projects");
  await p.keyboard.press("Tab");
  check(where, await until(p, () => !!document.activeElement.closest(".today-home-agents")), "Tab again: round to Agents");
  await p.keyboard.press("Control+Alt+Slash");
  check(where, await until(p, () => /On the board/.test((document.querySelector(".sheet") || {}).innerText || "") && /Ctrl\+Alt\+M\b/.test(document.querySelector(".sheet").innerText)), "Ctrl+Alt+/: the keys");
  await p.keyboard.press("Escape");
  await until(p, () => !document.querySelector(".sheet-back"));
  for (const k of ["n", "x", "?"]) await p.keyboard.press(k);
  await sleep(200);
  check(where, await p.evaluate(() => !document.querySelector(".picker, .sheet-back, .mission, .undo-toast") && document.querySelector(".board-new").hidden), "n, x, ?: nothing (plain keys only move)");
  await p.keyboard.press("Control+Alt+Enter");
  check(where, await until(p, () => !!document.querySelector(".picker-row.on") && /which project/.test(document.querySelector(".picker").innerText)), "Ctrl+Alt+↵: which project first, one lit");
  await p.keyboard.press("Enter");
  check(where, await until(p, () => !document.querySelector(".board-new").hidden && document.activeElement === document.querySelector(".board-new textarea")), "a new chat, its box at the top");
  await p.keyboard.press("Control+Alt+ArrowLeft");
  check(where, await until(p, () => document.querySelector(".board-new").hidden), "Ctrl+Alt+←: away again");

  await p.setViewportSize({ width: 1280, height: 520 });
  const sc = await p.evaluate(() => { const el = document.querySelector(".board-scroll"); el.scrollTop = 200; return el.scrollTop; });
  check(where, sc > 0, `the board scrolls (${sc})`);
  await p.setViewportSize({ width: 1280, height: 800 });

  // A screenshot pasted into the new chat: it goes with what you wrote.
  const made = [];
  await p.route("**/api/new", (r) => { made.push(r.request().postDataJSON()); r.fulfill({ json: { id: "proj-work" } }); });
  await p.keyboard.press("Control+Alt+Enter");
  await until(p, () => !!document.querySelector(".picker-row.on"));
  await p.keyboard.press("Enter");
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
  check(where, await until(p, () => document.querySelector(".board-new").hidden), "started: the box goes");
  await sleep(400);
  check(where, await p.evaluate(() => !desk.current && getComputedStyle(document.querySelector(".tasks-board")).display !== "none"
                                   && /Started in Proj/.test((document.querySelector(".toast") || {}).innerText || "")), "and you stay on the board, on with the rest");
  check(where, made.length === 1 && made[0].prompt === "Fix what this shows [Image #1]" && (made[0].images || []).length === 1 && made[0].images[0].type === "image/png" && made[0].images[0].data.length > 20,
        `the picture goes with it (${JSON.stringify(made.map((x) => ({ ...x, images: (x.images || []).length })))})`);
  check(where, await p.evaluate(() => !document.querySelector(".board-new .tray .att")), "and the box is empty again");
  // Ctrl+Alt+M: any chat, by its name; Ctrl+Alt+←: the board.
  await p.keyboard.press("Control+Alt+KeyM");
  check(where, await until(p, () => !!document.querySelector(".picker")), "Ctrl+Alt+M: the menu");
  await p.keyboard.type("login");
  await p.keyboard.press("Enter");
  check(where, await until(p, () => desk.current === "proj-fresh"), "a chat picked by its name: it opens");
  await p.keyboard.press("Control+Alt+ArrowLeft");
  check(where, await until(p, () => !desk.current), "Ctrl+Alt+←: the board");
  await completeOpen(p, where);
  // Left on Tasks with a project picked (or on the Tavern), before they went:
  // the home, all of it, and what they kept forgotten.
  const gone = ["board-tab", "board-project", "tavern-seats", "office-seats"];
  await p.evaluate(() => { localStorage.setItem("board-tab", "tasks"); localStorage.setItem("board-project", "proj"); localStorage.setItem("tavern-seats", "{}"); localStorage.setItem("office-seats", "{}"); });
  await p.reload();
  await ready(p);
  check(where, await until(p, () => !!document.querySelector(".tasks-board .tcard") && getComputedStyle(document.querySelector(".stage")).display === "none"), "reloaded: the board");
  check(where, await until(p, (gone) => gone.every((k) => !localStorage.getItem(k)) && !!document.querySelector(".today-home-agents .ui-group")
                                       && !!document.querySelector(".today-project-proj") && !!document.querySelector(".today-project-other"), gone),
        "left on Tasks, a project picked (both gone): the home, every project, what they kept forgotten");
  check(where, await p.evaluate(() => !document.querySelector(".board-switch")), "no tabs: Agents and Projects");
  check(where, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await p.context().close();
}

module.exports = { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures, CHATS, T, NOW };

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("today-view");
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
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
