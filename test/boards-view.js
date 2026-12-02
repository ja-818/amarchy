// Your agents' boards, in a browser, against a real app server and the real
// CLI (amarchy board set | card | comment, amarchy task add): no Tasks tab,
// what waits on you sits under the agent that keeps it, on the home's Agents
// tab (Agents | Projects on its bar, Agents counting every card of yours;
// Projects your project's chat, none of the cards). Under Fireship there:
// its own task, then the first post of its post board, drawn as X shows it
// (its picture from its agent's machine), Approve and Discard right there,
// and "3 more on Post board"; Needs you counts every card of yours (four
// posts and the task). On the card there: Comment (to its agent as
// your own message, "About “<card>” (board, card): ...", and on its thread;
// the agent's revision and answer there, the card lit "Answered"); Approve
// (the card ticks, Undo, the next post comes up; then it's in Ready to post,
// approved by you: amarchy board approved says so, of its exact text).
// "N more" opens the board in the home's place (#/b/posts; its head: Back,
// its agent, Message Fireship): its columns side by side wide, one at a time
// on the phone (tabs, a swipe). On a card there: Comment; the board's check
// refusing an approval, in its words; Edit in place with X's count live
// (past 280 a warning) and the approval gone once saved, the card back in
// review; Discard asking why first, the reason in the message; a card you
// add in For review (its box), Fireship told. Esc does nothing there; Back
// (Ctrl+Alt+← on a computer) is the home, at Fireship, Needs you counting
// the card you added. #/b/posts (a card's notification) opens the board.
// Fireship's chat has his boards beside it: on a computer the side panel's
// Board, open by itself; on the phone Chat | Board. Boards on its bar (5 for
// you, lit while they show) toggles them: no list of his two to pick from,
// both are there, each with its count, every card of yours on it and Open.
// On a card there: Comment (to Fireship, on its thread); Edit (saved, the
// board's check passes it now, nothing sent); Approve (it goes, Undo, then
// approved by you of its exact text, as on the home); Discard asking why
// first, the reason in the message; each counted there, on Boards and on
// the Agents tab. Open: the whole board in the home's place; Back, his chat
// again (on a computer his boards still beside it). On the phone and wide,
// the same cards and words; with screenshots.
//
//   node test/boards-view.js          both layouts
//   node test/boards-view.js phone    one layout (phone | wide)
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
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "boards-view-"));
const ONLY = process.argv[2];

const SHIM = `
import importlib.machinery, importlib.util, json, os, sys, threading, time, http.server
bin, port, home = sys.argv[1], int(sys.argv[2]), sys.argv[3]
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config", AMARCHY_WORK=home + "/Work")
os.environ.pop("AMARCHY_SESSION", None)
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", bin)
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)
import sys as _sys; _sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(bin)), "..", "test")); import isolate; isolate.timers(am); isolate.downloads(am)      # (test/isolate.py: none of this machine's automations, nor its big downloads)
am.app_key(); am.migrate()
for sid, repo in [("jaken-jaken", "jaken"), ("fireship-fireship", "fireship"), ("proj-a", "proj")]:
    os.makedirs(home + "/Work/" + repo, exist_ok=True)
    os.makedirs(home + "/wt/" + sid, exist_ok=True)
    am.save_session({"id": sid, "repo": repo, "name": sid.split("-", 1)[1], "branch": "b", "base": "main", "path": home + "/wt/" + sid,
                     "created": int(time.time()) - 3600})
am.main(["assistant", "jaken-jaken"])
am.main(["agents", "fireship-fireship"])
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
async function until(page, fn, arg, ms = 8000) {
  try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch (e) { return false; }
}

const LAYOUTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1440, height: 900 } },
};

let HOME = "";
// The real CLI, as an agent runs it (as Fireship unless said).
function cli(args, { me = "fireship-fireship", input } = {}) {
  const r = spawnSync("python3", [BIN, ...args], { encoding: "utf8", input,
    env: { ...process.env, HOME, XDG_STATE_HOME: `${HOME}/state`, XDG_CONFIG_HOME: `${HOME}/config`, AMARCHY_WORK: `${HOME}/Work`, AMARCHY_SESSION: me } });
  return { rc: r.status, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}
const sentNow = () => { try { return fs.readFileSync(path.join(HOME, "sent.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
async function sentBy(n, ms = 12000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (sentNow().length >= n) return true;
  return sentNow().length >= n;
}
const show = (key) => JSON.parse(cli(["board", "show", "posts", "--card", key, "--json"]).out || "{}");

// A picture for a post: 600×300, the theme's blue going to violet (a PNG made here).
function png(w, h) {
  const zlib = require("zlib");
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 3);
    for (let x = 0; x < w; x++) { row[1 + x * 3] = 60 + Math.round(120 * x / w); row[2 + x * 3] = 90; row[3 + x * 3] = 220 - Math.round(60 * y / h); }
    rows.push(row);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
}
const PNG = png(600, 300);
const POSTS = [
  ["fs-012", "Agents: stop babysitting", "Stop babysitting your agents.\nManage them: one board says who needs you and what for.", true],
  ["fs-013", "Omarchy: amarchy blends in", "amarchy on Omarchy looks like a terminal.\nSuper+Shift+R brings it to the front.", false],
  ["fs-014", "Boards: comment on a post", "Your agents keep boards now.\nComment on a card, and the agent revises it.", false],
  ["fs-015", "Phone: review on the go", "Review thirty posts from your phone before your coffee is cold.", false],
];
// Fireship's revision of the first post, once you commented on it.
const REVISED = "One board says who needs you, and what for.\nStop babysitting your agents: manage them.";
const TASK = "Reply: @levelsio's AI-reply spam list";

// The boards, fresh: Fireship's post board (as its board is today), a task
// of its own, and Jaken's board with nothing on it yet.
function freshBoards() {
  for (const id of ["posts", "fireship-fireship", "jaken-jaken"]) cli(["board", "drop", id]);
  const set = cli(["board", "set", "posts", "--title", "Post board",
    "--column", "For review", "--yours", "--button", "Approve", "--to", "Ready to post", "--quiet",
    "--button", "Discard", "--asks", "Why discard it?", "--to", "Discarded",
    "--column", "Ready to post", "--approval", "--button", "Back to review", "--to", "For review", "--quiet",
    "--button", "Posted by hand", "--asks", "Its link?", "--to", "Posted",
    "--column", "Posted", "--done", "--column", "Discarded", "--done", "--button", "Restore", "--to", "For review",
    "--check", "if grep -q BANNED; then echo 'Lint: BANNED is a banned word'; exit 1; fi"]);
  const ids = {};
  for (const [key, title, text, pic] of POSTS) {
    const r = cli(["board", "card", "posts", "--key", key, "--title", title, "--xpost", "-", "--handle", "ja818_", "--name", "Julian Arango",
                   ...(pic ? ["--media", path.join(HOME, "shot.png")] : []), "--note", "Slot: Tue 9:00"], { input: text });
    ids[key] = r.out;
  }
  const task = cli(["task", "add", "--title", TASK, "--note", "45 min old, 46 replies",
                    "--link", "Open post=https://x.com/levelsio/status/123", "--button", "Replied=Replied to https://x.com/levelsio/status/123",
                    "--until", "45m"]);
  return { set, ids, task };
}

// What the home (Fireship's group, the faces) and an open board show, for
// the phone and wide to be compared.
const SHAPE = () => {
  const text = (el) => (el ? el.textContent.trim() : "");
  const cards = (root) => [...root.querySelectorAll(".tcard.k-bcard")].map((c) => ({
    board: c.dataset.board, title: text(c.querySelector(".tcard-title")), pill: text(c.querySelector(".tpill")),
    post: !!c.querySelector(".xpost"), note: text(c.querySelector(".bcard-note")),
    buttons: [...c.querySelectorAll(".tcard-actions .tbtn")].map((b) => b.textContent.trim()),
    thread: [...c.querySelectorAll(".ui-thread-item")].map((x) => x.textContent.trim()) }));
  const box = document.querySelector(".board-today");
  const kanban = box.querySelector(".ui-kanban");
  if (kanban) {
    const head = box.querySelector(".ui-page-head");
    return { title: text(head.querySelector(".ui-page-title")), sub: text(head.querySelector(".ui-page-sub")), chat: text(head.querySelector(".bpage-chat")),
             columns: [...kanban.querySelectorAll(".ui-kanban-col")].map((c) => [c.dataset.col, text(c.querySelector(".tsec-count"))]), cards: cards(kanban) };
  }
  return { summary: text(box.querySelector(".today-summary .ui-filter")).replace(/\s+/g, ""),
           tabs: [...document.querySelectorAll(".board-switch .control")].map((t) => [t.dataset.tab, t.classList.contains("on"), text(t.querySelector(".tab-count"))]),
           groups: [...box.querySelectorAll(".today-home-agents .ui-group")].map((g) => ({ who: g.dataset.group, head: text(g.firstElementChild.querySelector(".tcard-title")),
             cards: cards(g), more: [...g.querySelectorAll(".bsec-more")].map(text) })),
           faces: [...box.querySelectorAll(".today-home-agents .ui-faces .tcard-title")].map(text) };
};

// What an agent's boards beside its chat show (the pane: sel), the same way.
const PANE_SHAPE = (sel) => {
  const text = (el) => (el ? el.textContent.trim() : "");
  const pane = document.querySelector(sel);
  if (!pane) return null;
  return [...pane.querySelectorAll(".tsec[data-board]")].map((s) => ({ board: s.dataset.board, title: text(s.querySelector(".tsec-title")),
    count: text(s.querySelector(".tsec-count")), open: text(s.querySelector(".bpane-open")),
    cards: [...s.querySelectorAll(".tcard.k-bcard")].map((c) => ({ title: text(c.querySelector(".tcard-title")), pill: text(c.querySelector(".tpill")),
      post: !!c.querySelector(".xpost"), buttons: [...c.querySelectorAll(".tcard-actions .tbtn")].map((b) => b.textContent.trim()),
      tools: [...c.querySelectorAll(".bcard-tools .bcard-tool")].map((b) => b.getAttribute("aria-label") || ""),
      thread: [...c.querySelectorAll(".ui-thread-item")].map((x) => x.textContent.trim()) })),
    more: [...s.querySelectorAll(".bsec-more")].map(text) }));
};

// What's yours, counted beside an agent's chat (pane: its sel): in the post
// board's head there, on Boards on its bar, on the Agents tab. want: some
// of them, whether they're that.
const COUNTS = ({ pane, want = null }) => {
  const n = (sel) => (document.querySelector(sel) || {}).textContent || "";
  const got = { pane: n(`${pane} .tsec[data-board="posts"] .tsec-count`), bar: n(".head-board .tab-count"), tab: n('.board-switch [data-tab="agents"] .tab-count') };
  return want ? Object.entries(want).every(([k, v]) => got[k] === v) : got;
};

const shapes = {};

async function run(browser, base, layout) {
  console.log(`\n${layout}`);
  const where = layout;
  const ctx = await browser.newContext({ ...LAYOUTS[layout], extraHTTPHeaders: { "Tailscale-User-Login": "tester@test" } });
  await ctx.addInitScript(() => { try { localStorage.setItem("tour", "1"); localStorage.setItem("amarchy-push", "no"); } catch (e) { /* no storage yet */ } });
  await ctx.route("https://x.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>X</title>a post" }));
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const { set, ids, task } = freshBoards();
  check(where, set.rc === 0 && Object.values(ids).every((x) => /^[0-9a-f]{6}$/.test(x)) && /^[0-9a-f]{6}$/.test(task.out),
    `the post board, its four posts and a task, from the CLI (${set.err} ${task.err})`);
  const sent0 = sentNow().length;

  // The home: under Fireship, its task, then its post board's first post.
  const FS = '.today-home-agents .ui-group[data-group="fireship-fireship"]';
  const home = (key) => `${FS} .tcard.k-bcard[data-card="${ids[key]}"]`;
  const needs = () => p.evaluate(() => (document.querySelector(".today-summary .ui-filter") || {}).textContent || "");
  await p.goto(base);
  // (The list may have come while the board was still being put up: until it has his task and the four posts.)
  check(where, await until(p, (fs) => typeof app !== "undefined" && app.view && app.view.sessions && app.view.sessions.length && boardOn()
    && /3 more on Post board/.test((document.querySelector(`${fs} .bsec-more`) || {}).textContent || "")
    && !!document.querySelector(`${fs} .tcard.k-bcard[data-board="fireship-fireship"]`), FS, 15000),
    "the home is up: Fireship a group, his cards under him");
  const list = await p.evaluate((fs) => {
    const g = document.querySelector(fs);
    const post = g && g.querySelector('.tcard.k-bcard[data-board="posts"]');
    return g && { head: (g.firstElementChild.querySelector(".tcard-title") || {}).textContent,
                  cards: [...g.querySelectorAll(".tcard.k-bcard")].map((c) => [c.dataset.board, c.querySelector(".tcard-title").textContent]),
                  posts: g.querySelectorAll(".tcard.k-bcard .xpost").length, more: [...g.querySelectorAll(".bsec-more")].map((b) => b.textContent.trim()),
                  buttons: post ? [...post.querySelectorAll(".tcard-actions .tbtn")].map((b) => b.textContent.trim()).filter(Boolean) : [],
                  pic: !!g.querySelector(".tcard.k-bcard .xpost img[src*='/media?src=']") };
  }, FS);
  check(where, list && list.head === "Fireship" && JSON.stringify(list.cards) === JSON.stringify([["fireship-fireship", TASK], ["posts", POSTS[0][1]]])
    && list.posts === 1 && list.more.join() === "3 more on Post board",
    `under Fireship: his task, then his post board's first post drawn as X shows it, "3 more on Post board" (${JSON.stringify(list)})`);
  check(where, list && list.buttons.join() === "Approve,Discard", `the post's buttons right there: Approve, Discard (${list && list.buttons})`);
  check(where, list && list.pic, "a post's picture, from its agent's machine");
  check(where, /Needs you\s*5/.test(await needs()), `Needs you counts your cards: four posts and a task (${await needs()})`);
  const tabs = await p.evaluate(() => [...document.querySelectorAll(".board-switch .control")]
    .map((t) => [t.dataset.tab, t.classList.contains("on"), ((t.querySelector(".tab-count") || {}).textContent || "")]));
  check(where, JSON.stringify(tabs) === JSON.stringify([["agents", true, "5"], ["projects", false, ""]]),
    `its bar: Agents (on, 5 for you: his posts and task) | Projects (nothing for you) (${JSON.stringify(tabs)})`);
  check(where, await p.evaluate(() => !document.querySelector(".bwrite-wrap") && !document.querySelector(".board-today .tsec[data-board]") && !document.querySelector(".today-home-projects")),
    "no Tasks list, no box to write a task; no project's chats on Agents");
  check(where, await p.evaluate(() => [...document.querySelectorAll(".today-home-agents .ui-faces .tcard-title")].map((t) => t.textContent).join() === "Jaken"),
    "Jaken, with nothing for you, a face");
  await p.screenshot({ path: path.join(SHOTS, `${where}-home.png`), fullPage: false });
  await p.locator(FS).screenshot({ path: path.join(SHOTS, `${where}-fireship.png`) });
  shapes[`${where} home`] = await p.evaluate(SHAPE);
  // Projects: your project's chat, none of his cards; Agents again.
  await p.click('.board-switch [data-tab="projects"]');
  check(where, await until(p, () => board.tab === "projects" && !!document.querySelector('.today-home-projects .tcard[data-id="proj-a"]')
    && !document.querySelector(".today-home-agents") && !document.querySelector(".board-today .tcard.k-bcard")),
    `Projects: proj-a's chat, none of Fireship's cards (${await p.evaluate(() => [...document.querySelectorAll(".today-home-projects .tcard-title")].map((t) => t.textContent).join())})`);
  await p.click('.board-switch [data-tab="agents"]');
  check(where, await until(p, (fs) => board.tab === "agents" && !!document.querySelector(fs) && !document.querySelector(".today-home-projects"), FS), "Agents again: Fireship's group");

  // Comment, on the home: to Fireship as your own message, on the card's thread.
  await p.click(`${home("fs-012")} .bcard-comment`);
  check(where, await until(p, (sel) => !!document.querySelector(`${sel} .bbox textarea`) && document.activeElement === document.querySelector(`${sel} .bbox textarea`), home("fs-012")),
    "Comment on the home: a box under the card, the keys in it");
  await p.fill(`${home("fs-012")} .bbox textarea`, "Lead with the board, and make it two lines");
  await p.click(`${home("fs-012")} .bbox .cbtn.send`);
  check(where, await sentBy(sent0 + 1), "sent");
  const said0 = sentNow()[sent0] || [];
  check(where, said0[1] === "fireship-fireship" && said0[2] === "About “Agents: stop babysitting” (board posts, card fs-012): Lead with the board, and make it two lines",
    `to Fireship, naming the card (${JSON.stringify(said0)})`);
  check(where, await until(p, (sel) => /Lead with the board, and make it two lines/.test((document.querySelector(`${sel} .ui-thread`) || {}).textContent || ""), home("fs-012")),
    "on its thread");
  // Fireship answers: a revision and a word on the thread.
  cli(["board", "card", "posts", "--key", "fs-012", "--xpost", "-"], { input: REVISED });
  cli(["board", "comment", "posts", "fs-012", "Led with the board, and cut it to two lines."]);
  check(where, await until(p, (sel) => {
    const c = document.querySelector(sel);
    return c && /One board says who needs you, and what for/.test(c.textContent) && /cut it to two lines/.test(c.textContent) && c.classList.contains("unseen")
      && /Answered/.test((c.querySelector(".tpill") || {}).textContent || "");
  }, home("fs-012"), 10000), "Fireship's revision and answer: on the card on the home, lit, Answered");
  await p.locator(home("fs-012")).screenshot({ path: path.join(SHOTS, `${where}-answered.png`) });

  // Approve, on the home: the card ticks and goes, Undo, the next post comes
  // up; then it's approved, of its exact text, in Ready to post.
  await p.click(`${home("fs-012")} .tcard-actions .tbtn >> text=Approve`);
  check(where, await until(p, ({ gone, next, fs }) => !document.querySelector(gone) && !!document.querySelector(next)
    && /2 more on Post board/.test((document.querySelector(`${fs} .bsec-more`) || {}).textContent || ""), { gone: home("fs-012"), next: home("fs-013"), fs: FS }),
    "Approve: the card goes, the next post comes up under Fireship, 2 more");
  check(where, await until(p, () => /Approve/.test((document.querySelector(".toast") || {}).textContent || "")), "with an Undo");
  check(where, /Needs you\s*4/.test(await needs()), `Needs you counts one less (${await needs()})`);
  for (let i = 0; i < 60 && cli(["board", "approved", "posts", "fs-012"]).rc !== 0; i++) await sleep(200);
  const ok = cli(["board", "approved", "posts", "fs-012", "--json"]);
  const a = JSON.parse(ok.out || "{}");
  check(where, ok.rc === 0 && a.by === "tester@test" && a.text === REVISED, `approved by you, of its exact text (${ok.out} ${ok.err})`);
  check(where, cli(["board", "approved", "posts", "fs-012", "--text", "-"], { input: POSTS[0][2] }).rc === 1,
    "a different text (the one before the revision) isn't what was approved");
  check(where, cli(["board", "move", "posts", "fs-013", "Ready to post"]).rc === 1, "an agent can't move a card into Ready to post");
  check(where, sentNow().length === sent0 + 1, "Approve sends nothing (quiet)");

  // "2 more": the board, open in the home's place.
  await p.click(`${FS} .bsec-more`);
  check(where, await until(p, () => !!document.querySelector(".board-today .ui-kanban") && document.querySelectorAll(".ui-kanban-col .tcard.k-bcard").length === 4),
    "2 more: the board, its posts in its columns (three in For review, one in Ready to post)");
  const head = await p.evaluate(() => {
    const hd = document.querySelector(".board-today .ui-page-head");
    return hd && { back: !!hd.querySelector(".ui-page-back"), lead: !!hd.querySelector(".avatar"), title: (hd.querySelector(".ui-page-title") || {}).textContent,
                   sub: (hd.querySelector(".ui-page-sub") || {}).textContent, chat: ((hd.querySelector(".bpage-chat") || {}).textContent || "").trim() };
  });
  check(where, head && head.back && head.lead && head.title === "Post board" && /3 for you/.test(head.sub) && head.chat === "Message Fireship",
    `its head: Back, Fireship's picture, its name, 3 for you, Message Fireship (${JSON.stringify(head)})`);
  const cols = await p.evaluate(() => {
    const vis = [...document.querySelectorAll(".ui-kanban-col")].filter((c) => getComputedStyle(c).display !== "none").map((c) => c.dataset.col);
    return { vis, tabs: getComputedStyle(document.querySelector(".ui-kanban-tabs")).display !== "none", hash: here() };
  });
  check(where, layout === "phone" ? cols.tabs && cols.vis.join() === "For review" : !cols.tabs && cols.vis.length === 4,
    `${layout === "phone" ? "one column at a time, under its tabs" : "its four columns side by side"} (${JSON.stringify(cols)})`);
  check(where, cols.hash === "#/b/posts", `its address: #/b/posts (${cols.hash})`);
  check(where, await p.evaluate(() => !document.querySelector(".today-home-agents")), "in the home's place");
  await p.screenshot({ path: path.join(SHOTS, `${where}-board.png`), fullPage: false });

  // Comment, on the open board: to Fireship as your own message, on the card's thread.
  const card = (key) => `.ui-kanban .tcard[data-card="${ids[key]}"]`;
  await p.click(`${card("fs-013")} .bcard-comment`);
  check(where, await until(p, (sel) => !!document.querySelector(`${sel} .bbox textarea`) && document.activeElement === document.querySelector(`${sel} .bbox textarea`), card("fs-013")),
    "Comment on the board: a box under the card, the keys in it");
  await p.fill(`${card("fs-013")} .bbox textarea`, "Shorter, and lead with Super+Shift+R");
  await p.click(`${card("fs-013")} .bbox .cbtn.send`);
  check(where, await sentBy(sent0 + 2), "sent");
  const said = sentNow()[sent0 + 1] || [];
  check(where, said[1] === "fireship-fireship" && said[2] === "About “Omarchy: amarchy blends in” (board posts, card fs-013): Shorter, and lead with Super+Shift+R",
    `to Fireship, naming the card (${JSON.stringify(said)})`);
  check(where, await until(p, (sel) => /Shorter, and lead with Super\+Shift\+R/.test((document.querySelector(`${sel} .ui-thread`) || {}).textContent || ""), card("fs-013")),
    "on its thread");

  // The one approved on the home: in Ready to post, Approved ✓.
  if (layout === "phone") {
    await p.click('.ui-kanban-tabs [data-tab="Ready to post"]');
    check(where, await until(p, (sel) => !!document.querySelector(sel) && getComputedStyle(document.querySelector(sel)).display !== "none", card("fs-012")), "its tab: Ready to post, the card there");
  }
  check(where, await until(p, (sel) => /Approved ✓/.test((document.querySelector(`${sel} .tpill`) || {}).textContent || "")
    && document.querySelector(sel).closest(".ui-kanban-col").dataset.col === "Ready to post", card("fs-012")), "the post approved on the home: in Ready to post, Approved ✓");

  // The board's check: a post with BANNED in it can't be approved.
  cli(["board", "card", "posts", "--key", "fs-014", "--xpost", "-"], { input: "Your agents keep boards now. BANNED words get caught." });
  if (layout === "phone") await p.click('.ui-kanban-tabs [data-tab="For review"]');
  await until(p, (sel) => /BANNED/.test((document.querySelector(sel) || {}).textContent || ""), card("fs-014"));
  await p.click(`${card("fs-014")} .tcard-actions .tbtn >> text=Approve`);
  check(where, await until(p, () => /BANNED is a banned word/.test((document.querySelector(".toast") || {}).textContent || ""), null, 12000),
    "Approve on the board: the board's check refuses it, in its words");
  check(where, await until(p, (sel) => !!document.querySelector(sel), card("fs-014")), "and it's back in For review");
  check(where, cli(["board", "approved", "posts", "fs-014"]).rc === 1, "not approved");

  // Edit in place: X's count as you type; saved, the approval goes.
  if (layout === "phone") await p.click('.ui-kanban-tabs [data-tab="Ready to post"]');
  await p.click(`${card("fs-012")} .bcard-edit-btn`);
  check(where, await until(p, (sel) => !!document.querySelector(`${sel} .bedit-text`), card("fs-012")), "Edit: its title and its text, in place");
  check(where, await p.evaluate((sel) => /Saving it takes your approval back/.test(document.querySelector(sel).textContent), card("fs-012")), "it says saving takes the approval back");
  await p.fill(`${card("fs-012")} .bedit-text`, "x".repeat(290));
  check(where, await p.evaluate((sel) => { const c = document.querySelector(`${sel} .bedit-count`); return c.classList.contains("over") && /290\/280/.test(c.textContent) && /Premium/.test(c.textContent); }, card("fs-012")),
    "past 280: X's count, a warning (Premium takes it)");
  await p.fill(`${card("fs-012")} .bedit-text`, "Stop babysitting agents. Manage them.");
  check(where, await p.evaluate((sel) => document.querySelector(`${sel} .bedit-count`).textContent === "37/280", card("fs-012")), "X's count, live");
  await p.click(`${card("fs-012")} .bedit-save`);
  for (let i = 0; i < 50 && show("fs-012").column !== "For review"; i++) await sleep(200);
  const edited = show("fs-012");
  check(where, edited.block && edited.block.body === "Stop babysitting agents. Manage them." && edited.column === "For review" && !edited.approval,
    `saved: its text, not approved any more, back in For review (${JSON.stringify({ body: edited.block && edited.block.body, column: edited.column, approval: edited.approval })})`);
  check(where, cli(["board", "approved", "posts", "fs-012"]).rc === 1, "amarchy board approved: not any more");
  check(where, sentNow().length === sent0 + 2, "an edit sends nothing: the agent finds it on the card");
  const log = JSON.parse(cli(["board", "log", "posts", "--json"]).out || "[]");
  check(where, log.some((r) => r.action === "edit" && r.who === "you" && r.before === REVISED && r.after === "Stop babysitting agents. Manage them."),
    "the log has the edit, with what was there before");

  // Discard: asks why first; the reason goes with the message.
  if (layout === "phone") await p.click('.ui-kanban-tabs [data-tab="For review"]');
  await until(p, (sel) => !!document.querySelector(sel), card("fs-015"));
  await p.click(`${card("fs-015")} .tcard-actions .tbtn >> text=Discard`);
  check(where, await until(p, (sel) => /Why discard it\?/.test((document.querySelector(`${sel} .bbox-ask`) || {}).textContent || ""), card("fs-015")),
    "Discard asks why first");
  await p.fill(`${card("fs-015")} .bbox-ask textarea`, "too salesy");
  await p.click(`${card("fs-015")} .bbox-ask .cbtn.send`);
  check(where, await sentBy(sent0 + 3, 15000), "sent, after Undo's moment");
  const why = sentNow()[sent0 + 2] || [];
  check(where, why[2] === "Discard: “Phone: review on the go” (board posts, card fs-015): too salesy", `with its reason (${JSON.stringify(why)})`);
  for (let i = 0; i < 50 && show("fs-015").column !== "Discarded"; i++) await sleep(200);
  check(where, show("fs-015").column === "Discarded", "in Discarded");

  // A card you add, in For review (its box): Fireship told, with where it is.
  const add = '.ui-kanban-col[data-col="For review"] .badd';
  check(where, await p.evaluate((sel) => { const f = document.querySelector(`${sel} textarea`); return !!f && f.placeholder === "Add a card for Fireship…" && !!f.offsetParent; }, add),
    "For review: a box to add a card, for Fireship");
  check(where, await p.evaluate(() => ["Ready to post", "Posted", "Discarded"].every((c) => !document.querySelector(`.ui-kanban-col[data-col="${c}"] .badd`))),
    "and only there (not where you approve, not where it's done)");
  await p.fill(`${add} textarea`, "Thread: our launch week\nFive posts, one a day");
  await p.click(`${add} .cbtn.send`);
  check(where, await sentBy(sent0 + 4), "a card you add: sent");
  const asked = sentNow()[sent0 + 3] || [];
  check(where, asked[1] === "fireship-fireship"
    && /^Thread: our launch week\nFive posts, one a day\n\n\(A task of mine on the board “Post board”: board posts, card [0-9a-f]{6}\. Help me get it done/.test(asked[2] || ""),
    `to Fireship, with where it is (${JSON.stringify(asked)})`);
  check(where, await until(p, () => [...document.querySelectorAll('.ui-kanban-col[data-col="For review"] .tcard-title')].some((t) => t.textContent === "Thread: our launch week")),
    "on the board, in For review");
  check(where, await p.evaluate((sel) => document.querySelector(`${sel} textarea`).value === "", add), "the box empty again");

  // Swipe (the phone): the next column.
  if (layout === "phone") {
    await p.click('.ui-kanban-tabs [data-tab="For review"]');
    const swiped = await p.evaluate(async () => {
      const cols = document.querySelector(".ui-kanban-cols");
      const t = (x) => [new Touch({ identifier: 1, target: cols, clientX: x, clientY: 400 })];
      cols.dispatchEvent(new TouchEvent("touchstart", { touches: t(300), changedTouches: t(300), bubbles: true }));
      cols.dispatchEvent(new TouchEvent("touchend", { touches: [], changedTouches: t(120), bubbles: true }));
      await new Promise((r) => setTimeout(r, 300));
      return document.querySelector(".ui-kanban-col.on").dataset.col;
    });
    check(where, swiped === "Ready to post", `a swipe left: the next column (${swiped})`);
    await p.click('.ui-kanban-tabs [data-tab="For review"]');
  }
  // (Each card's thread as both show it: what you said, its moves; not when.)
  shapes[`${where} board`] = await p.evaluate(SHAPE);
  await p.screenshot({ path: path.join(SHOTS, `${where}-board-after.png`), fullPage: false });

  // Back: the home, at Fireship (Ctrl+Alt+← on a computer, its Back). Esc isn't back: it only stops a chat.
  if (layout === "wide") {
    await p.evaluate(() => document.activeElement && document.activeElement.blur());
    await p.keyboard.press("Escape");
    await sleep(200);
    check(where, !!(await p.$(".ui-kanban")), "Esc on it: nothing (it stops a chat, and only that)");
    await p.keyboard.press("Control+Alt+ArrowLeft");
  } else await p.click(".ui-page-back");
  check(where, await until(p, (fs) => !document.querySelector(".ui-kanban") && !!document.querySelector(fs) && !/^#\/b\//.test(here()), FS),
    `${layout === "wide" ? "Ctrl+Alt+←" : "Back"}: the home again, Fireship's group there`);
  check(where, await until(p, (fs) => { const g = document.querySelector(fs).getBoundingClientRect(); return g.top < innerHeight && g.bottom > 0; }, FS),
    "Fireship's group in sight");
  check(where, await until(p, (fs) => /3 more on Post board/.test((document.querySelector(`${fs} .bsec-more`) || {}).textContent || ""), FS)
    && /Needs you\s*5/.test(await needs()), `the card you added counted: 3 more on Post board, Needs you 5 (${await needs()})`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-home-after.png`), fullPage: false });

  // #/b/posts (a card's notification): the board, open.
  await p.evaluate(() => go("#/b/posts"));
  check(where, await until(p, () => !!document.querySelector(".board-today .ui-kanban") && boardsUI.open === "posts"), "#/b/posts opens the board");
  await p.evaluate(() => boardsClose());
  await until(p, (fs) => !document.querySelector(".ui-kanban") && !!document.querySelector(fs), FS);

  // Fireship's chat: his boards beside it. Wide, the side panel's Board,
  // open by itself; on the phone, the chat first, Boards on its bar: Chat |
  // Board. Boards (5 for you) toggles them: no list of his two to pick from.
  const PANE = layout === "wide" ? ".sidepanel .board-pane" : ".view > .board-pane:not([hidden])";
  const inPane = (key) => `${PANE} .tcard.k-bcard[data-card="${ids[key]}"]`;
  const counts = () => p.evaluate(COUNTS, { pane: PANE });
  const headBoard = () => p.evaluate(() => { const b = document.querySelector(".head-board"); return b ? [b.textContent.trim(), b.classList.contains("on")] : null; });
  await p.click(`${FS} > .ticket .tcard-head, ${FS} > .tcard .tcard-head`);
  check(where, await until(p, () => !!document.querySelector(".head-board"), null, 10000)
    && await p.evaluate(() => { const b = document.querySelector(".head-board"); return /Boards/.test(b.textContent) && (b.querySelector(".tab-count") || {}).textContent === "5"; }),
    `Fireship's chat: Boards on its bar, 5 for you (${JSON.stringify(await headBoard())})`);
  if (layout === "wide") {
    check(where, await until(p, (pane) => sideTab() === "board" && !!document.querySelector(`${pane} .tcard.k-bcard`)
      && document.querySelector(".head-board").classList.contains("on"), PANE), `wide: his boards in the side panel, open by itself, Boards lit (${JSON.stringify(await headBoard())})`);
    await p.click(".head-board");
    check(where, await until(p, () => sideTab() === null && !document.querySelector(".head-board").classList.contains("on") && !document.querySelector(".sidepanel .board-pane .tcard")),
      "Boards: the panel closed");
    check(where, await p.evaluate(() => !document.querySelector(".ui-dropdown")), "no list of his boards to pick from");
    await p.click(".head-board");
    check(where, await until(p, (pane) => sideTab() === "board" && !!document.querySelector(`${pane} .tcard.k-bcard`), PANE), "Boards again: open again");
  } else {
    check(where, await p.evaluate(() => app.session.mode === "chat" && !document.querySelector(".view > .board-pane:not([hidden]) .tcard")), "the phone: the chat first");
    await p.click(".head-board");
    check(where, await until(p, (pane) => app.session.mode === "board" && !!document.querySelector(`${pane} .tcard.k-bcard`)
      && document.querySelector(".head-board").classList.contains("on") && app.session.chat.el.hidden, PANE),
      `Boards: Chat | Board, his boards in the chat's place, Boards lit (${JSON.stringify(await headBoard())})`);
    check(where, await p.evaluate(() => !document.querySelector(".ui-dropdown")), "no list of his boards to pick from");
  }
  // Both his boards, each with its count and Open, every card of yours on it.
  const pane = await p.evaluate(PANE_SHAPE, PANE);
  const sec = (k) => (pane || []).find((s) => s.board === k) || { cards: [] };
  check(where, pane && pane.map((s) => s.board).join() === "fireship-fireship,posts" && pane.every((s) => s.open === "Open"),
    `both his boards there, his own and the post board, each with Open (${JSON.stringify(pane && pane.map((s) => [s.board, s.title, s.count, s.open]))})`);
  check(where, sec("fireship-fireship").count === "1" && sec("fireship-fireship").cards.map((c) => c.title).join() === TASK,
    `his own: his task (${JSON.stringify(sec("fireship-fireship"))})`);
  const mine = sec("posts").cards.map((c) => c.title).sort();
  check(where, sec("posts").title === "Post board" && sec("posts").count === "4"
    && JSON.stringify(mine) === JSON.stringify([POSTS[0][1], POSTS[1][1], POSTS[2][1], "Thread: our launch week"].sort()) && !sec("posts").more.length,
    `the post board: every card of yours (4), not the first and "3 more" (${JSON.stringify(sec("posts").cards.map((c) => c.title))} ${sec("posts").more})`);
  check(where, sec("posts").cards.every((c) => c.buttons.join() === "Approve,Discard") && sec("posts").cards.filter((c) => c.post).length === 3,
    `each with Approve and Discard, the posts drawn as X shows them (${JSON.stringify(sec("posts").cards.map((c) => [c.title, c.post, c.buttons]))})`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-pane.png`), fullPage: false });
  shapes[`${where} pane`] = pane;

  // Comment, beside the chat: to Fireship as your own message, on the card's thread.
  await p.click(`${inPane("fs-013")} .bcard-comment`);
  check(where, await until(p, (sel) => !!document.querySelector(`${sel} .bbox textarea`) && document.activeElement === document.querySelector(`${sel} .bbox textarea`), inPane("fs-013")),
    "Comment beside the chat: a box under the card, the keys in it");
  await p.fill(`${inPane("fs-013")} .bbox textarea`, "One line, the keys first");
  await p.click(`${inPane("fs-013")} .bbox .cbtn.send`);
  check(where, await sentBy(sent0 + 5), "sent");
  const said2 = sentNow()[sent0 + 4] || [];
  check(where, said2[1] === "fireship-fireship" && said2[2] === "About “Omarchy: amarchy blends in” (board posts, card fs-013): One line, the keys first",
    `to Fireship, naming the card (${JSON.stringify(said2)})`);
  check(where, await until(p, (sel) => /One line, the keys first/.test((document.querySelector(`${sel} .ui-thread`) || {}).textContent || "")
    && !document.querySelector(`${sel} .bbox`), inPane("fs-013")), "on its thread, the box gone");

  // Edit, beside the chat: X's count live; saved, nothing sent, the board's
  // check passes it now.
  const EDITED = "Your agents keep boards now.\nComment on a card, and the agent revises it.";
  await p.click(`${inPane("fs-014")} .bcard-edit-btn`);
  check(where, await until(p, (sel) => !!document.querySelector(`${sel} .bedit-text`) && document.activeElement === document.querySelector(`${sel} .bedit-text`), inPane("fs-014")),
    "Edit beside the chat: its text in place, the keys in it");
  await p.fill(`${inPane("fs-014")} .bedit-text`, EDITED);
  check(where, await p.evaluate(({ sel, n }) => (document.querySelector(`${sel} .bedit-count`) || {}).textContent === `${n}/280`, { sel: inPane("fs-014"), n: EDITED.length }),
    `X's count, live (${EDITED.length}/280)`);
  await p.click(`${inPane("fs-014")} .bedit-save`);
  for (let i = 0; i < 50 && (show("fs-014").block || {}).body !== EDITED; i++) await sleep(200);
  const edited2 = show("fs-014");
  check(where, edited2.block && edited2.block.body === EDITED && edited2.column === "For review", `saved: its text, in For review (${JSON.stringify({ body: edited2.block && edited2.block.body, column: edited2.column })})`);
  check(where, await until(p, (sel) => !document.querySelector(`${sel} .bedit-text`) && /the agent revises it/.test((document.querySelector(`${sel} .xpost`) || {}).textContent || ""), inPane("fs-014")),
    "and the card shows it, the editor gone");
  check(where, sentNow().length === sent0 + 5, "an edit sends nothing");

  // Approve, beside the chat: it ticks and goes, Undo; then approved by you,
  // of its exact text, as on the home (the board's check let it through).
  await p.click(`${inPane("fs-014")} .tcard-actions .tbtn >> text=Approve`);
  check(where, await until(p, (sel) => !document.querySelector(sel), inPane("fs-014")), "Approve beside the chat: the card goes");
  check(where, await until(p, () => /Approve/.test((document.querySelector(".toast") || {}).textContent || "")), "with an Undo");
  // (What's yours, counted: in the post board's head beside the chat, on Boards on its bar, on the Agents tab.)
  check(where, await until(p, COUNTS, { pane: PANE, want: { pane: "3", ...(layout === "wide" ? { tab: "4" } : {}) } }),
    `the post board: 3 for you there${layout === "wide" ? "; the Agents tab: 4" : ""} (${JSON.stringify(await counts())})`);
  check(where, await until(p, COUNTS, { pane: PANE, want: { bar: "4" } }), `Boards on its bar: 4 for you (${JSON.stringify(await counts())})`);
  for (let i = 0; i < 60 && cli(["board", "approved", "posts", "fs-014"]).rc !== 0; i++) await sleep(200);
  const ok2 = cli(["board", "approved", "posts", "fs-014", "--json"]);
  const a2 = JSON.parse(ok2.out || "{}");
  check(where, ok2.rc === 0 && a2.by === "tester@test" && a2.text === EDITED && show("fs-014").column === "Ready to post",
    `approved by you, of its exact text, in Ready to post (${ok2.out} ${ok2.err})`);
  check(where, cli(["board", "approved", "posts", "fs-014", "--text", "-"], { input: "Your agents keep boards now. BANNED words get caught." }).rc === 1,
    "the text before your edit isn't what was approved");
  check(where, sentNow().length === sent0 + 5, "Approve sends nothing (quiet)");

  // Discard, beside the chat: asks why first; the reason goes with the message.
  await p.click(`${inPane("fs-012")} .tcard-actions .tbtn >> text=Discard`);
  check(where, await until(p, (sel) => /Why discard it\?/.test((document.querySelector(`${sel} .bbox-ask`) || {}).textContent || "")
    && document.activeElement === document.querySelector(`${sel} .bbox-ask textarea`), inPane("fs-012")), "Discard beside the chat: asks why first, the keys in its box");
  await p.fill(`${inPane("fs-012")} .bbox-ask textarea`, "said it already");
  await p.click(`${inPane("fs-012")} .bbox-ask .cbtn.send`);
  check(where, await until(p, (sel) => !document.querySelector(sel), inPane("fs-012")), "the card goes");
  check(where, await sentBy(sent0 + 6, 15000), "sent, after Undo's moment");
  const why2 = sentNow()[sent0 + 5] || [];
  check(where, why2[1] === "fireship-fireship" && why2[2] === "Discard: “Agents: stop babysitting” (board posts, card fs-012): said it already", `with its reason (${JSON.stringify(why2)})`);
  for (let i = 0; i < 50 && show("fs-012").column !== "Discarded"; i++) await sleep(200);
  check(where, show("fs-012").column === "Discarded", "in Discarded");
  check(where, await until(p, (pane) => [...document.querySelectorAll(`${pane} .tsec[data-board="posts"] .tcard.k-bcard .tcard-title`)].map((t) => t.textContent).sort().join("|")
    === ["Omarchy: amarchy blends in", "Thread: our launch week"].sort().join("|"), PANE), "left beside the chat: the other two");
  check(where, await until(p, COUNTS, { pane: PANE, want: { pane: "2", ...(layout === "wide" ? { tab: "3" } : {}) } }),
    `2 for you there${layout === "wide" ? "; the Agents tab: 3" : ""} (${JSON.stringify(await counts())})`);
  check(where, await until(p, COUNTS, { pane: PANE, want: { bar: "3" } }), `Boards on its bar: 3 for you (${JSON.stringify(await counts())})`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-pane-after.png`), fullPage: false });

  // Open: the whole board, in the home's place; Back, his chat again (wide,
  // his boards beside it still); Boards on its bar toggles them.
  await p.click(`${PANE} .tsec[data-board="posts"] .bpane-open`);
  check(where, await until(p, () => !!document.querySelector(".board-today .ui-kanban") && here() === "#/b/posts" && boardsUI.open === "posts"), "Open: the post board, whole (#/b/posts)");
  check(where, await p.evaluate(() => ["Ready to post", "Discarded"].every((col) => !!document.querySelector(`.ui-kanban-col[data-col="${col}"]`))
    && /2 for you/.test((document.querySelector(".board-today .ui-page-sub") || {}).textContent || "")), "every column, 2 for you");
  await p.click(".ui-page-back");
  check(where, await until(p, () => /fireship-fireship/.test(here()) && !!document.querySelector(".head-board") && !boardsUI.open
    && (app.desk ? desk.current : app.session && app.session.id) === "fireship-fireship"), `Back: his chat again (${await p.evaluate(() => here())})`);
  if (layout === "wide") {
    check(where, await until(p, (pane) => sideTab() === "board" && !!document.querySelector(`${pane} .tcard.k-bcard`), PANE), "his boards beside it still");
  } else {
    check(where, await until(p, (pane) => app.session.mode === "board" && !!document.querySelector(`${pane} .tcard.k-bcard`)
      && document.querySelector(".head-board").classList.contains("on"), PANE), "the phone: back on his boards (Chat | Board, where Open was)");
    await p.click(".head-board");
    check(where, await until(p, () => app.session.mode === "chat" && !app.session.chat.el.hidden && !document.querySelector(".view > .board-pane:not([hidden])")
      && !document.querySelector(".head-board").classList.contains("on")), "Boards: the chat");
    await p.click(".head-board");
    check(where, await until(p, (pane) => app.session.mode === "board" && !!document.querySelector(`${pane} .tcard.k-bcard`), PANE), "Boards again: his boards");
  }
  await p.evaluate(() => (app.desk ? boardBack() : go("#/")));
  check(where, await until(p, () => !!document.querySelector(".today-home-agents")
    && (document.querySelector('.board-switch [data-tab="agents"] .tab-count') || {}).textContent === "3"), `the home again: Agents, 3 for you (${await needs()})`);
  check(where, /Needs you\s*3/.test(await needs()), `Needs you 3: his task and the two posts left (${await needs()})`);
  check(where, !errors.length, `no errors on the page (${errors.join(" | ")})`);
  await ctx.close();
}

(async () => {
  const pw = loadPlaywright();
  HOME = homes.home("boards-view");
  fs.writeFileSync(path.join(HOME, "shot.png"), PNG);
  const port = await freePort();
  const server = await startServer(port, HOME);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    for (const layout of ONLY ? [ONLY] : ["phone", "wide"]) await run(browser, `http://127.0.0.1:${port}/`, layout);
    if (!ONLY) for (const what of ["home", "board", "pane"]) {
      const a = JSON.stringify(shapes[`phone ${what}`]), b = JSON.stringify(shapes[`wide ${what}`]);
      check(`phone = wide (${what})`, a === b, `the same groups, cards, words and buttons${a === b ? "" : ` (${a} vs ${b})`}`);
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
