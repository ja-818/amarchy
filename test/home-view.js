// The home, two tabs: Agents | Projects (docs/plan-agents-and-projects.md),
// in a browser, against a real app server and the real CLI. Agents: every
// agent of yours on top, in order (Jaken, Hades, Gilfoyle, Calcifer), each
// its row; Hades', with four new posts for you, a dot and "4 for you"; each
// tab counts what's your move there, and Agents' rows add up to its. No
// Waiting on you, no Board on a row. His
// row opens his chat with his quests (on a computer left of it, there by
// themselves; on the phone the chat, the main one on a strip under its head,
// and Quests on its bar for them all, a dot on it), and the dot goes: every
// post of yours there, the main one with Approve; Approve there takes it off
// everywhere and the next takes its place; See the whole board, Back his
// chat again. Put away, they stay so until you want them. (How they look and
// play: test/quests-view.js.) Projects, as it
// always was: At work on top, folded (one working), Now (the rest, an
// agent's mission among them with its face) and For later, folded; each card
// naming its project; what waits on you (one finished, not seen) lit as
// yours, nothing over the list (no Needs you filter).
// Your score is on the bar, not a row of its own.
// Tab goes from one tab to the other. The same cards
// and words on the phone and wide. With screenshots.
//
//   node test/home-view.js          both layouts
//   node test/home-view.js phone    one layout (phone | wide)
//
// Needs what test/today-view.js needs (Chromium, playwright-core: PLAYWRIGHT_CORE=<its folder>).
// It starts its own app server from this checkout's bin/amarchy, with a
// home and state of its own; what the server would send an agent is written
// down instead (sent.jsonl there). Exits 0 when every check passed.

"use strict";

const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)

const ROOT = path.resolve(__dirname, "..");
const BIN = path.join(ROOT, "bin", "amarchy");
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "home-view-"));
const ONLY = process.argv[2];

// The chats: [id, project, extra]. Gilfoyle started houston-os-gil (by);
// jaken-o1 is in Jaken's own folder; amarchy-later is for later.
const CHATS = [
  ["jaken-jaken", "jaken", {}], ["fireship-fireship", "fireship", {}], ["gilfoyle-gilfoyle", "gilfoyle", {}], ["calcifer-calcifer", "calcifer", {}],
  ["houston-os-jev", "houston-os", { title: "Workflow: JEV architecture" }], ["houston-os-gil", "houston-os", { title: "CTO: review the agent", by: "gilfoyle-gilfoyle" }],
  ["amarchy-fab", "amarchy", { title: "Refactor: Agents and Projects" }], ["amarchy-later", "amarchy", { title: "Docs: the guide's pictures" }],
  ["jaken-o1", "jaken", { title: "O-1: Alma petition" }],
];

const SHIM = `
import importlib.machinery, importlib.util, json, os, sys, threading, time, http.server
bin, port, home, chats = sys.argv[1], int(sys.argv[2]), sys.argv[3], json.loads(sys.argv[4])
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config", AMARCHY_WORK=home + "/Work")
os.environ.pop("AMARCHY_SESSION", None)
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", bin)
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)
import sys as _sys; _sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(bin)), "..", "test")); import isolate; isolate.timers(am); isolate.downloads(am)      # (test/isolate.py: none of this machine's automations, nor its big downloads)
am.app_key(); am.migrate()
for i, (sid, repo, extra) in enumerate(chats):
    os.makedirs(home + "/Work/" + repo + "/.git", exist_ok=True)
    os.makedirs(home + "/wt/" + sid, exist_ok=True)
    am.save_session({"id": sid, "repo": repo, "name": sid.split("-")[-1], "branch": "b", "base": "main", "path": home + "/wt/" + sid,
                     "created": int(time.time()) - 3600 + i, **extra})
am.main(["assistant", "jaken-jaken", "--name", "Jaken"])
am.main(["agents", "fireship-fireship", "--name", "Hades"])
am.main(["agents", "gilfoyle-gilfoyle", "--name", "Gilfoyle"])
am.main(["agents", "calcifer-calcifer", "--name", "Calcifer"])
am.main(["priority", "low", "--id", "amarchy-later"])
am.write_file(am.STATUS / "amarchy-fab", "idle"); am.mark_unseen("amarchy-fab")      # (finished, not seen: it needs you)
real_view = am.session_view
def session_view():
    ss = real_view()
    for s in ss:
        if s["id"] == "houston-os-jev":
            s["status"] = "working"      # (at work: its Claude isn't running here, so it's said so)
    return ss
am.session_view = session_view
am.main(["projects", "order", "houston-os", "amarchy", "jaken", "fireship", "gilfoyle", "calcifer"])
real = am.run_amarchy
def run_amarchy(*args, **kw):
    if args and args[0] == "send":      # to an agent: written down, not delivered
        with open(home + "/sent.jsonl", "a") as f:
            f.write(json.dumps(list(args)) + "\\n")
        return am.subprocess.CompletedProcess(args, 0, "", "")
    return real(*args, **kw)
am.run_amarchy = run_amarchy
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
    const py = spawn("python3", ["-c", SHIM, BIN, String(port), home, JSON.stringify(CHATS)], { stdio: ["ignore", "pipe", "pipe"] });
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
async function until(page, fn, arg, ms = 8000) {
  try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch (e) { return false; }
}

const LAYOUTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1440, height: 900 } },
};

let HOME = "";
// The real CLI, as an agent runs it (as Hades unless said).
function cli(args, { me = "fireship-fireship", input } = {}) {
  const r = spawnSync("python3", [BIN, ...args], { encoding: "utf8", input,
    env: { ...process.env, HOME, XDG_STATE_HOME: `${HOME}/state`, XDG_CONFIG_HOME: `${HOME}/config`, AMARCHY_WORK: `${HOME}/Work`, AMARCHY_SESSION: me } });
  return { rc: r.status, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}

const POSTS = [
  ["fs-012", "Agents: stop babysitting", "Stop babysitting your agents.\nManage them: one board says who needs you and what for."],
  ["fs-013", "Omarchy: amarchy blends in", "amarchy on Omarchy looks like a terminal.\nSuper+Shift+R brings it to the front."],
  ["fs-014", "Boards: comment on a post", "Your agents keep boards now.\nComment on a card, and the agent revises it."],
  ["fs-015", "Phone: review on the go", "Review thirty posts from your phone before your coffee is cold."],
];

// Hades' post board, fresh: its four posts for review.
function freshBoard() {
  cli(["board", "drop", "posts"]);
  const set = cli(["board", "set", "posts", "--title", "Post board",
    "--column", "For review", "--yours", "--button", "Approve", "--to", "Ready to post", "--quiet",
    "--button", "Discard", "--asks", "Why discard it?", "--to", "Discarded",
    "--column", "Ready to post", "--approval", "--column", "Posted", "--done", "--column", "Discarded", "--done"]);
  const ids = POSTS.map(([key, title, text]) => cli(["board", "card", "posts", "--key", key, "--title", title, "--xpost", "-",
    "--handle", "ja818_", "--name", "Julian Arango", "--note", "Slot: Tue 9:00"], { input: text }).out);
  return { set, ids };
}

// What the home shows, for the phone and wide to be compared.
const SHAPE = () => {
  const box = document.querySelector(".board-today");
  const titles = (root) => [...root.querySelectorAll(".tcard-title")].map((t) => t.textContent.trim());
  const a = box.querySelector(".today-home-agents"), p = box.querySelector(".today-home-projects");
  return {
    tabs: [...document.querySelectorAll(".board-switch .control")].map((t) => [t.dataset.tab, t.classList.contains("on"), t.textContent.trim()]),
    agents: a && { rows: [...a.querySelectorAll(".home-agents > .ticket > .tcard, .home-agents > .tcard")].map((c) => ({ id: c.dataset.id, name: (c.querySelector(".tcard-title") || {}).textContent,
                     dots: c.querySelectorAll(".ui-news").length, others: c.querySelectorAll(".tcard-yours, .tab-count, .tcard-count, .ui-unread, .agent-board").length })),
                   waiting: a.querySelectorAll(".today-waiting, .k-waiting").length },
    projects: p && [...p.querySelectorAll(":scope > .tsec")].map((sec) => ({ head: (sec.querySelector(".tsec-title") || {}).textContent, cards: titles(sec),
      chips: [...sec.querySelectorAll(".tcard-chip")].map((c) => c.textContent), leads: sec.querySelectorAll(".tcard-head .avatar").length })),
  };
};

const shapes = {};

async function run(browser, base, layout) {
  console.log(`\n${layout}`);
  const where = layout;
  const ctx = await browser.newContext({ ...LAYOUTS[layout], extraHTTPHeaders: { "Tailscale-User-Login": "tester@test" } });
  await ctx.addInitScript(() => { try { localStorage.setItem("tour", "1"); localStorage.setItem("amarchy-push", "no"); } catch (e) { /* no storage yet */ } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const { set, ids } = freshBoard();
  check(where, set.rc === 0 && ids.every((x) => /^[0-9a-f]{6}$/.test(x)), `Hades' post board and its four posts, from the CLI (${set.err})`);

  await p.goto(base);
  const up = await until(p, () => typeof app !== "undefined" && app.view && app.view.sessions && app.view.sessions.length >= 9 && boardOn()
    && !!document.querySelector(".today-home-agents .home-agents .tcard"), null, 15000);
  check(where, up, `the home is up, your agents on it (${await p.evaluate(() => [typeof app !== "undefined" && app.view && app.view.sessions.length,
    !!document.querySelector(".today-home-agents .home-agents .tcard")].join())} ${errors.join(" | ")})`);
  await p.evaluate(() => boardTab("agents"));
  // (The list may have come while the posts were still being put up: until it has all four.)
  check(where, await until(p, () => todayCount(app.view) === 5 && !!document.querySelector('.home-agents .tcard[data-id="fireship-fireship"] .ui-news')), `Hades put up four posts for you: a dot on his row (${await p.evaluate(() => todayCount(app.view))})`);
  const shape = await p.evaluate(SHAPE);
  check(where, JSON.stringify(shape.tabs) === JSON.stringify([["agents", true, "Agents1"], ["projects", false, "Projects3"]]),
    `two tabs, Agents (on) | Projects, each its number: one agent has something for you, however many posts; three chats in Now (${JSON.stringify(shape.tabs)})`);
  check(where, !shape.projects, "Agents: no chats of your projects on it");
  check(where, await p.evaluate(() => !!document.querySelector(".board-head .board-score .ui-score") && !document.querySelector(".board-today .ui-score")
    && !document.querySelector(".board-today .today-summary")), "your score on the bar; no row of its own");
  if (layout === "phone") check(where, await p.evaluate(() => {
    const s = document.querySelector(".board-head .board-search").getBoundingClientRect(), sc = document.querySelector(".board-head .board-score").getBoundingClientRect(),
          t = document.querySelector(".board-head .board-switch").getBoundingClientRect();
    return Math.abs(s.top - sc.top) < 8 && sc.top > t.bottom - 2 && sc.right <= innerWidth;
  }), "the phone: the score by the search, under the tabs, in the screen");
  // Every agent, in order; Hades' with a dot.
  const rows = (shape.agents || {}).rows || [];
  check(where, rows.map((r) => r.id).join() === "jaken-jaken,fireship-fireship,gilfoyle-gilfoyle,calcifer-calcifer",
    `every agent on top, your assistant first (${rows.map((r) => r.id)})`);
  check(where, rows.every((r) => r.dots === (r.id === "fireship-fireship" ? 1 : 0) && !r.others), `one dot on Hades' row, no number; nothing on the others, no Board on any (${JSON.stringify(rows)})`);
  check(where, await p.evaluate(() => { const c = document.querySelector('.home-agents .tcard[data-id="fireship-fireship"]'); const d = c.querySelector(".ui-news");
    return d.textContent === "" && !!d.getAttribute("aria-label") && /something new/.test(c.querySelector(".tcard-head").getAttribute("aria-label")) && !/for you/.test(c.querySelector(".tcard-head").getAttribute("aria-label")); }), "said to a screen reader: something new, never how many");
  check(where, (shape.agents || {}).waiting === 0, "no Waiting on you under them");
  check(where, await p.evaluate(() => !document.querySelector(".today-home-agents .xpost, .today-home-agents .bcard-btn")), "none of his posts there: you work on them on his board");
  await p.screenshot({ path: path.join(SHOTS, `${where}-agents.png`), fullPage: false });

  // A chat in the folder of an agent on another machine (its server only
  // knows its own): that agent's (its face on its card, on Projects).
  const remote = await p.evaluate(() => {
    const agent = { id: "ja:calc-calc", sid: "calc-calc", machine: "ja", repo: "calc", assistant: "agent", assistant_name: "Calc" };
    const chat = { id: "calc-x", repo: "calc", assistant: "", owner: "" };
    const was = app.view.sessions;
    app.view.sessions = [...was, agent, chat];
    const own = homeOwner(chat);
    app.view.sessions = was;
    return own;
  });
  check(where, remote === "ja:calc-calc", `a chat in the folder of an agent on another machine: its (${remote})`);

  // Projects, as it always was: At work on top, folded; Now; For later,
  // folded; every card its project; an agent's mission with its face.
  await p.click('.board-switch [data-tab="projects"]');
  check(where, await until(p, () => !!document.querySelector(".today-home-projects") && !document.querySelector(".today-home-agents")), "Projects: its tab, no agents on it");
  const pshape = await p.evaluate(SHAPE);
  const secs = pshape.projects || [];
  check(where, secs.map((x) => x.head).join("|") === "At work|Now|For later", `At work, Now, For later (${secs.map((x) => x.head)})`);
  check(where, await p.evaluate(() => { const d = document.querySelector(".today-working"); return !!d && d.tagName === "DETAILS" && !d.open && /1 working/.test(d.querySelector(".tsec-head").textContent); }),
    "At work: folded, on top, with how many are working");
  check(where, (secs[0] || {}).cards && secs[0].cards.join() === "Workflow: JEV architecture", `in it, the one working (${(secs[0] || {}).cards})`);
  check(where, (secs[1] || {}).cards && ["Refactor: Agents and Projects", "CTO: review the agent", "O-1: Alma petition"].every((t) => secs[1].cards.includes(t)) && secs[1].cards.length === 3,
    `Now: the rest, Gilfoyle's and Jaken's missions among them (${(secs[1] || {}).cards})`);
  check(where, (secs[2] || {}).cards && secs[2].cards.join() === "Docs: the guide's pictures", `For later: what you put there (${(secs[2] || {}).cards})`);
  check(where, secs.every((x) => x.chips.length === x.cards.length), `every card names its project (${JSON.stringify(secs.map((x) => x.chips))})`);
  check(where, await p.evaluate(() => {
    const g = document.querySelector('.today-home-projects .tcard[data-id="houston-os-gil"]'), j = document.querySelector('.today-home-projects .tcard[data-id="houston-os-jev"]');
    return !!g && !!g.querySelector(".tcard-head .avatar") && !!j && !j.querySelector(".tcard-head .avatar");
  }), "an agent's mission wears its face; your own chat doesn't");
  check(where, await p.evaluate(() => { const d = document.querySelector(".today-forlater"); return !!d && d.tagName === "DETAILS" && !d.open; }), "For later: folded");
  check(where, await p.evaluate(() => !document.querySelector(".board-today .today-summary, .ui-filter")
    && [...document.querySelectorAll(".today-home-projects .ticket.yours")].map((x) => x.dataset.id).join() === "amarchy-fab"),
    "what waits on you (the one finished, not seen) lit as yours; nothing over the list (no Needs you)");
  check(where, await p.evaluate(() => store.get("board-tab") === "projects"), "the tab kept for next time");
  await p.screenshot({ path: path.join(SHOTS, `${where}-projects.png`), fullPage: false });
  shapes[where] = { agents: shape, projects: pshape };

  // Tab: from one tab to the other (a computer's keys).
  if (layout === "wide") {
    await p.evaluate(() => boardPart("projects"));
    await p.keyboard.press("Tab");
    check(where, await until(p, () => board.tab === "agents" && !!document.activeElement.closest(".today-home-agents")), "Tab: Agents, the keys on its first card");
    await p.keyboard.press("Tab");
    check(where, await until(p, () => board.tab === "projects" && !!document.activeElement.closest(".today-home-projects")), "Tab again: Projects");
  }
  await p.evaluate(() => boardTab("agents"));
  await until(p, () => !!document.querySelector(".today-home-agents .home-agents .tcard"));

  // Hades' chat: his quests with it. Wide, left of it, there by themselves; on
  // the phone the chat, the main one on a strip under its head, and Quests for
  // them all. Every post of yours there, with Approve; and the whole board.
  await p.click('.home-agents .tcard[data-id="fireship-fireship"] .tcard-head');
  const open = await until(p, () => !!document.querySelector(".head-quests"), null, 10000);
  check(where, open && await p.evaluate(() => /^Quests$/.test(document.querySelector(".head-quests").textContent.trim())),
    `Hades' chat: Quests on its bar, no count (${await p.evaluate(() => (document.querySelector(".head-quests") || {}).textContent)})`);
  if (layout === "wide") {
    check(where, await until(p, () => questsAt() && !!document.querySelector(".quest-panel .board-pane .quest-main .tcard.k-bcard")
      && document.querySelector(".head-quests").classList.contains("on")), "wide: his quests left of the chat, open by themselves, Quests lit");
    check(where, await p.evaluate(() => document.querySelector(".quest-panel").getBoundingClientRect().right <= document.querySelector(".chat").getBoundingClientRect().left + 1), "left of it, never over it");
  } else {
    check(where, await until(p, () => app.session.mode === "chat" && /Agents: stop babysitting/.test((document.querySelector(".quest-strip") || {}).textContent) && !!document.querySelector(".head-quests .ui-news")),
      "the phone: the chat first, the main quest on a strip under its head, a dot on Quests");
    await p.click(".head-quests");
    check(where, await until(p, () => app.session.mode === "quests" && !!document.querySelector(".view > .board-pane:not([hidden]) .quest-main .tcard.k-bcard")
      && document.querySelector(".head-quests").classList.contains("on")), "Quests: all of them, in the chat's place, Quests lit");
  }
  check(where, await p.evaluate(() => !document.querySelector(".head-quests .ui-news")), "no dot on Quests while you look at them");
  const pane = await p.evaluate(() => {
    const el = [...document.querySelectorAll(".board-pane")].find((x) => x.offsetParent);
    return el && { posts: [...el.querySelectorAll(".quest-main .tcard-title, .quest-side-title > span")].map((t) => t.textContent.trim()),
                   approve: el.querySelectorAll(".quest-main .tcard.k-bcard .bcard-btn").length, open: !!el.querySelector(".quest-board") };
  });
  check(where, pane && pane.posts.join("|") === "Agents: stop babysitting|Omarchy: amarchy blends in|Boards: comment on a post|Phone: review on the go" && pane.approve >= 1 && pane.open,
    `every post of yours there: the main quest with its buttons, the other three to pick, and the whole board a tap away (${JSON.stringify(pane)})`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-agent-board.png`), fullPage: false });
  // Approve, beside the chat: it goes, the next is the main quest; off what's yours everywhere.
  await p.evaluate(() => [...document.querySelectorAll(".board-pane .quest-main .tcard.k-bcard")].find((c) => c.offsetParent).querySelector(".bcard-btn").click());
  check(where, await until(p, () => { const el = [...document.querySelectorAll(".board-pane")].find((x) => x.offsetParent);
    return el && /blends in/.test((el.querySelector(".quest-main .tcard-title") || {}).textContent) && el.querySelectorAll(".quest-side").length === 2; }), "Approve beside the chat: the post goes, the next one takes its place");
  await sleep(4200);
  check(where, /Ready to post/.test(cli(["board", "show", "posts", "--card", "fs-012", "--json"]).out), "and it's approved");
  check(where, await until(p, () => todayCount(app.view) === 4), "and one less for you");
  // See the whole board, in the home's place; Back, his chat again.
  await p.evaluate(() => [...document.querySelectorAll(".board-pane .quest-board")].find((b) => b.offsetParent).click());
  check(where, await until(p, () => !!document.querySelector(".board-today .ui-kanban") && here() === "#/b/posts"), "See the whole board: his board, whole");
  await p.click(".ui-page-back");
  check(where, await until(p, () => /fireship-fireship/.test(here()) && !!document.querySelector(".head-quests")), `Back: his chat again (${await p.evaluate(() => here())})`);
  // Quests again: the chat alone (a dot on Quests: three are still yours).
  if (layout === "wide") {
    await until(p, () => !!questsAt());
    await p.click(".head-quests");
    check(where, await until(p, () => !questsAt() && !document.querySelector(".head-quests").classList.contains("on") && !!document.querySelector(".head-quests .ui-news")), "Quests again: put away, a dot on it");
  } else {
    await p.evaluate(() => { if (app.session.mode !== "quests") app.session.setMode("quests"); });
    await p.click(".head-quests");
    check(where, await until(p, () => app.session.mode === "chat" && !document.querySelector(".view > .board-pane:not([hidden])") && !!document.querySelector(".head-quests .ui-news")), "Quests again: the chat, a dot on it");
  }
  // The home: his dot gone with his chat opened, three posts still yours.
  // His chat again: his quests as you left them, put away (the phone: the
  // chat first, as ever).
  const DOT = '.home-agents .tcard[data-id="fireship-fireship"] .ui-news';
  const toHome = async () => { await p.evaluate(() => (app.desk ? boardBack() : go("#/"))); return until(p, () => !!document.querySelector('.today-home-agents .home-agents .tcard[data-id="fireship-fireship"]')); };
  await toHome();
  check(where, await until(p, (d) => !document.querySelector(d), DOT) && await p.evaluate(() => todayCount(app.view) === 4), "the home: his dot gone, you opened his chat (three posts still yours)");
  await p.screenshot({ path: path.join(SHOTS, `${where}-seen.png`), fullPage: false });
  await p.click('.home-agents .tcard[data-id="fireship-fireship"] .tcard-head');
  if (layout === "wide") {
    check(where, await until(p, () => desk.current === "fireship-fireship" && !questsAt() && !!document.querySelector(".head-quests .ui-news")), "his chat again: his quests still put away, as you left them, a dot on Quests");
    await p.click(".head-quests");
    check(where, await until(p, () => !!questsAt() && !!document.querySelector(".quest-panel .board-pane .quest-main .tcard.k-bcard")), "Quests: there again");
    // And there from another chat back to his, too.
    await p.evaluate(() => show("houston-os-jev"));
    await until(p, () => desk.current === "houston-os-jev");
    await p.evaluate(() => show("fireship-fireship"));
    check(where, await until(p, () => desk.current === "fireship-fireship" && !!questsAt()), "from another chat back to his: there, by themselves");
  } else {
    check(where, await until(p, () => !!app.session && app.session.id === "fireship-fireship" && app.session.mode === "chat" && !!document.querySelector(".head-quests .ui-news")), "his chat again: the chat, a dot on Quests");
  }
  await toHome();
  // A chat that isn't an agent's: no Quests on it, none beside it.
  await p.evaluate(() => boardsClose());
  await p.evaluate(() => (app.desk ? show("houston-os-jev") : go("#/s/houston-os-jev")));
  check(where, await until(p, () => (app.desk ? desk.current : app.session && app.session.id) === "houston-os-jev"), "a project's chat open");
  check(where, await p.evaluate(() => !document.querySelector(".head-quests") && (!app.desk || !questsAt())), "no Quests on it, nor beside it");
  await p.evaluate(() => (app.desk ? boardBack() : go("#/")));
  await until(p, () => !!document.querySelector(".board-today .home"));
  check(where, !errors.length, `no errors on the page (${errors.join(" | ")})`);
  await ctx.close();
}

(async () => {
  const pw = loadPlaywright();
  const home = homes.home("home-view");
  HOME = home;
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox", "--disable-audio-output"] });
  try {
    for (const layout of ["phone", "wide"]) if (!ONLY || ONLY === layout) {
      if (shapes.phone) await sleep(16000);      // (the last page was killed with his chat open: the server's 15 s)
      await run(browser, `http://127.0.0.1:${port}/#/today`, layout);      // (the home: the bare address is New chat)
    }
    if (shapes.phone && shapes.wide) {
      check("both", JSON.stringify(shapes.phone) === JSON.stringify(shapes.wide), "the phone and wide show the same tabs, agents, lines, lists, cards and words");
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(`\nscreenshots: ${SHOTS}`);
  if (failures.length) { console.log(`\n${failures.length} failed:\n  ${failures.join("\n  ")}`); process.exit(1); }
  console.log("\nall passed");
})().catch((e) => { console.error(e); process.exit(1); });
