// The home, two tabs: Agents | Projects (docs/plan-agents-and-projects.md),
// in a browser, against a real app server and the real CLI. Agents: your
// assistant and your agents, each with what it needs from you under it
// (Hades: the first post of his board for review, drawn as X shows it,
// with Approve; "3 more on Post board"), its missions (Gilfoyle's, one he
// started in another project; Jaken's, one in his own folder); an agent
// with nothing for you is a face in a row. Projects: each project a group
// of its chats in your order, For later folded at the end, an agent's
// missions not among them. Each tab counts what's your move in it; Needs
// you shows only that. Approve brings up the next post; "3 more" opens the
// board in the home's place, Back is the home again. Tab (and boardTab)
// goes from one tab to the other. An agent's chat has its board beside it:
// on a computer the side panel's Board, open by itself, every post of
// yours with Approve; on the phone Board on its bar, Chat | Board; Back the
// chat. The same cards and words on the phone and wide. With screenshots.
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
  const part = (cls) => {
    const p = box.querySelector(cls);
    if (!p) return null;
    return { head: (p.querySelector(":scope > .tsec-head, :scope > summary .tsec-head") || {}).textContent || "",
             groups: [...p.querySelectorAll(".ui-group")].map((g) => ({ who: g.dataset.group, cards: titles(g),
               buttons: [...g.querySelectorAll(".tcard-actions .tbtn")].map((b) => b.textContent.trim()).filter(Boolean),
               more: [...g.querySelectorAll(".bsec-more")].map((b) => b.textContent.trim()) })),
             faces: [...p.querySelectorAll(".ui-faces .tcard-title")].map((t) => t.textContent.trim()),
             sections: [...p.querySelectorAll(".tsec")].map((s) => ({ head: (s.querySelector(".tsec-title") || {}).textContent, cards: titles(s) })) };
  };
  return { summary: box.querySelector(".today-summary").textContent, agents: part(".today-home-agents"), projects: part(".today-home-projects"),
           tabs: [...document.querySelectorAll(".board-switch .control")].map((t) => [t.dataset.tab, t.classList.contains("on"), (t.querySelector(".tab-count") || {}).textContent || ""]) };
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
    && !!document.querySelector(".today-home-agents .ui-group") && !!document.querySelector(".today-home-agents .tcard.k-bcard .bcard-block"), null, 15000);
  check(where, up, `the home is up, Hades' post drawn (${await p.evaluate(() => [typeof app !== "undefined" && app.view && app.view.sessions.length,
    !!document.querySelector(".today-home-agents .ui-group"), !!document.querySelector(".today-home-agents .tcard.k-bcard .bcard-block")].join())} ${errors.join(" | ")})`);
  // (The list may have come while the posts were still being put up: until it has all four.)
  await until(p, () => /3 more/.test((document.querySelector(".today-home-agents .bsec-more") || {}).textContent || ""));
  await p.evaluate(() => boardTab("agents"));
  let shape = await p.evaluate(SHAPE);
  check(where, JSON.stringify(shape.tabs) === JSON.stringify([["agents", true, "4"], ["projects", false, ""]]),
    `two tabs, Agents (on, 4: Hades' posts) and Projects (nothing for you) (${JSON.stringify(shape.tabs)})`);
  check(where, /Needs you\s*4/.test(shape.summary), `Needs you counts Hades' four posts (${shape.summary})`);
  check(where, !shape.projects, "Agents: no project's chats on it");

  // Agents: Jaken (his mission in his own folder), Hades (his first post,
  // Approve, 3 more), Gilfoyle (the mission he started); Calcifer a face.
  const g = (who) => (shape.agents.groups.find((x) => x.who === who) || { cards: [], buttons: [], more: [] });
  check(where, shape.agents.groups.map((x) => x.who).join() === "jaken-jaken,fireship-fireship,gilfoyle-gilfoyle",
    `Jaken, Hades and Gilfoyle each a group, in their order (${shape.agents.groups.map((x) => x.who)})`);
  check(where, g("fireship-fireship").cards.join("|") === "Hades|Agents: stop babysitting" && g("fireship-fireship").buttons.includes("Approve")
    && /3 more on Post board/.test(g("fireship-fireship").more.join()), `Hades: his row, his first post with Approve, "3 more on Post board" (${JSON.stringify(g("fireship-fireship"))})`);
  check(where, g("gilfoyle-gilfoyle").cards.join("|") === "Gilfoyle|CTO: review the agent", `Gilfoyle: his row and the mission he started (${g("gilfoyle-gilfoyle").cards})`);
  check(where, g("jaken-jaken").cards.join("|") === "Jaken|O-1: Alma petition", `Jaken: his row and the chat in his folder (${g("jaken-jaken").cards})`);
  check(where, shape.agents.faces.join() === "Calcifer", `Calcifer, with nothing for you, a face (${shape.agents.faces})`);
  check(where, await p.evaluate(() => {
    const c = document.querySelector('.ui-group[data-group="gilfoyle-gilfoyle"] .ui-group-kids .tcard');
    const own = document.querySelector('.ui-group[data-group="jaken-jaken"] .ui-group-kids .tcard');
    return !!c && /houston/i.test((c.querySelector(".tcard-chip") || {}).textContent || "") && !!own && !own.querySelector(".tcard-chip");
  }), "an agent's mission names its project (not one in its own folder)");

  // A chat in the folder of an agent on another machine (its server only
  // knows its own): that agent's too.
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
  await p.screenshot({ path: path.join(SHOTS, `${where}-agents.png`), fullPage: false });

  // Needs you: only what waits on you there (Hades' posts), the rest gone.
  await p.click(".today-summary .ui-filter");
  check(where, await until(p, () => document.querySelectorAll(".today-home-agents .ui-group").length === 1 && !document.querySelector(".ui-faces")),
    "Needs you: only Hades and his posts");
  await p.screenshot({ path: path.join(SHOTS, `${where}-needs.png`), fullPage: false });
  await p.click(".today-summary .ui-filter");
  await until(p, () => !!document.querySelector(".ui-faces"));

  // Projects: houston-os, then amarchy (your order), For later folded; no agent's mission there.
  await p.click('.board-switch [data-tab="projects"]');
  check(where, await until(p, () => !!document.querySelector(".today-home-projects") && !document.querySelector(".today-home-agents")), "Projects: its tab, no agents on it");
  const pshape = await p.evaluate(SHAPE);
  const secs = pshape.projects ? pshape.projects.sections : [];
  check(where, secs.map((s) => s.head).join("|").toLowerCase() === "houston os|amarchy|for later",
    `houston-os, amarchy, then For later (${secs.map((s) => s.head)})`);
  check(where, (secs[0] || {}).cards && secs[0].cards.join() === "Workflow: JEV architecture" && secs[1].cards.join() === "Refactor: Agents and Projects",
    `each project its own chats, not Gilfoyle's mission (${JSON.stringify(secs.slice(0, 2))})`);
  check(where, await p.evaluate(() => { const d = document.querySelector(".today-forlater"); return !!d && d.tagName === "DETAILS" && !d.open; }),
    "For later: folded");
  check(where, await p.evaluate(() => [...document.querySelectorAll(".today-home-projects details.tsec:not(.today-forlater) .tcard .tcard-chip")].length === 0),
    "a chat under its project doesn't name it again");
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
  await until(p, () => !!document.querySelector(".today-home-agents .ui-group"));

  // Approve: the post ticks and goes, the next comes up.
  await p.click('.ui-group[data-group="fireship-fireship"] .tcard.k-bcard .bcard-btn');
  check(where, await until(p, () => {
    const g = document.querySelector('.ui-group[data-group="fireship-fireship"]');
    return g && /Omarchy: amarchy blends in/.test(g.textContent) && /2 more on Post board/.test(g.textContent);
  }), "Approve: the next post comes up, 2 more");
  await sleep(4200);      // (its Undo over: approved for real)
  check(where, /Ready to post/.test(cli(["board", "show", "posts", "--card", "fs-012", "--json"]).out), "and it's in Ready to post");
  check(where, await until(p, () => /3/.test((document.querySelector('.board-switch [data-tab="agents"] .tab-count') || {}).textContent || "")),
    "the Agents tab: 3 for you now");

  // "2 more": the board, in the home's place; Back, the home, at Hades.
  await p.click('.ui-group[data-group="fireship-fireship"] .bsec-more');
  check(where, await until(p, () => !!document.querySelector(".board-today .ui-kanban") && here() === "#/b/posts"), "2 more: the board opens (#/b/posts)");
  check(where, await p.evaluate(() => /Message Hades/.test((document.querySelector(".ui-page-head") || {}).textContent || "")), "its head: Message Hades");
  await p.screenshot({ path: path.join(SHOTS, `${where}-board.png`), fullPage: false });
  await p.click(".ui-page-back");
  check(where, await until(p, () => !!document.querySelector(".today-home-agents") && !document.querySelector(".ui-kanban")), "Back: the home again");
  // A tab tapped while a board is open: that tab, the board closed.
  await p.click('.ui-group[data-group="fireship-fireship"] .bsec-more');
  await until(p, () => !!document.querySelector(".board-today .ui-kanban"));
  await p.click('.board-switch [data-tab="projects"]');
  check(where, await until(p, () => !boardsUI.open && !/^#\/b\//.test(here()) && !!document.querySelector(".today-home-projects")), "a tab tapped on a board: that tab, the board closed");
  await p.evaluate(() => boardTab("agents"));
  await until(p, () => !!document.querySelector(".today-home-agents .ui-group"));

  // Hades' chat: his board beside it. Wide, the side panel's Board, open by
  // itself; on the phone, Board on its bar: Chat | Board. Every post of
  // yours there, with Approve; Open, the whole board.
  await p.click('.ui-group[data-group="fireship-fireship"] > .ticket .tcard-head, .ui-group[data-group="fireship-fireship"] > .tcard .tcard-head');
  const open = await until(p, () => !!document.querySelector(".head-board"), null, 10000);
  check(where, open && await p.evaluate(() => (document.querySelector(".head-board .tab-count") || {}).textContent === "3"),
    `Hades' chat: Board on its bar, 3 for you (${await p.evaluate(() => (document.querySelector(".head-board") || {}).textContent)})`);
  if (layout === "wide") {
    check(where, await until(p, () => sideTab() === "board" && !!document.querySelector(".sidepanel .board-pane .tcard.k-bcard")
      && document.querySelector(".head-board").classList.contains("on")), "wide: his board in the side panel, open by itself, Board lit");
  } else {
    check(where, await p.evaluate(() => !document.querySelector(".board-pane:not([hidden]) .tcard")), "the phone: the chat first");
    await p.click(".head-board");
    check(where, await until(p, () => app.session.mode === "board" && !!document.querySelector(".view > .board-pane:not([hidden]) .tcard.k-bcard")
      && document.querySelector(".head-board").classList.contains("on")), "Board: Chat | Board, his board in the chat's place, Board lit");
  }
  const pane = await p.evaluate(() => {
    const el = [...document.querySelectorAll(".board-pane")].find((x) => x.offsetParent);
    return el && { posts: [...el.querySelectorAll(".tcard.k-bcard .tcard-title")].map((t) => t.textContent.trim()),
                   approve: el.querySelectorAll(".tcard.k-bcard .bcard-btn").length, open: !!el.querySelector(".bpane-open") };
  });
  check(where, pane && pane.posts.join("|") === "Omarchy: amarchy blends in|Boards: comment on a post|Phone: review on the go" && pane.approve >= 3 && pane.open,
    `every post of yours there, each with its buttons, and Open (${JSON.stringify(pane)})`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-agent-board.png`), fullPage: false });
  // Approve, beside the chat: it goes, the next two stay.
  await p.evaluate(() => [...document.querySelectorAll(".board-pane .tcard.k-bcard")].find((c) => c.offsetParent).querySelector(".bcard-btn").click());
  check(where, await until(p, () => { const el = [...document.querySelectorAll(".board-pane")].find((x) => x.offsetParent);
    return el && el.querySelectorAll(".tcard.k-bcard").length === 2; }), "Approve beside the chat: the post goes");
  await sleep(4200);
  check(where, /Ready to post/.test(cli(["board", "show", "posts", "--card", "fs-013", "--json"]).out), "and it's approved");
  // Open: the whole board, in the home's place; Back, his chat again.
  await p.evaluate(() => [...document.querySelectorAll(".board-pane .bpane-open")].find((b) => b.offsetParent).click());
  check(where, await until(p, () => !!document.querySelector(".board-today .ui-kanban") && here() === "#/b/posts"), "Open: his whole board");
  await p.click(".ui-page-back");
  check(where, await until(p, () => /fireship-fireship/.test(here()) && !!document.querySelector(".head-board")), `Back: his chat again (${await p.evaluate(() => here())})`);
  // Board again: the chat alone (wide: the panel closed, and so it stays on his chat).
  if (layout === "wide") {
    await until(p, () => sideTab() === "board");
    await p.click(".head-board");
    check(where, await until(p, () => sideTab() === null && !document.querySelector(".head-board").classList.contains("on")), "Board again: the panel closed");
    await p.click(".head-board");
    check(where, await until(p, () => sideTab() === "board"), "and open again");
  } else {
    await p.evaluate(() => { if (app.session.mode !== "board") app.session.setMode("board"); });
    await p.click(".head-board");
    check(where, await until(p, () => app.session.mode === "chat" && !document.querySelector(".view > .board-pane:not([hidden])")), "Board again: the chat");
  }
  // A chat that isn't an agent's: no Board, no board beside it.
  await p.evaluate(() => (app.desk ? show("houston-os-jev") : go("#/s/houston-os-jev")));
  check(where, await until(p, () => (app.desk ? desk.current : app.session && app.session.id) === "houston-os-jev"), "a project's chat open");
  check(where, await p.evaluate(() => !document.querySelector(".head-board") && (!app.desk || sideTab() !== "board")), "no Board on it, nor beside it");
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
  const browser = await pw.chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
  try {
    for (const layout of ["phone", "wide"]) if (!ONLY || ONLY === layout) await run(browser, `http://127.0.0.1:${port}/`, layout);
    if (shapes.phone && shapes.wide) {
      const strip = (x) => JSON.stringify({ agents: { ...x.agents, summary: x.agents.summary.replace(/\s+/g, "") }, projects: { ...x.projects, summary: x.projects.summary.replace(/\s+/g, "") } });
      check("both", strip(shapes.phone) === strip(shapes.wide), "the phone and wide show the same tabs, groups, cards and words");
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(`\nscreenshots: ${SHOTS}`);
  if (failures.length) { console.log(`\n${failures.length} failed:\n  ${failures.join("\n  ")}`); process.exit(1); }
  console.log("\nall passed");
})().catch((e) => { console.error(e); process.exit(1); });
