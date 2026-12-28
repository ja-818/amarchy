// Your agents' boards, in a browser, against a real app server and the real
// CLI (amarchy board set | card | comment, amarchy task add): no Tasks tab.
// The home (Agents | Projects | Todo on its bar, each its count: Projects
// your project's chat, none of the cards): every agent's row, Jaken's and
// Fireship's, nothing on them for what he put up (a card isn't a message);
// no Waiting on you, no Board on a row, no post drawn there. His row opens
// his chat, no board on or beside it. Todo: a line for his task and one for
// his posts, however many (all of it: test/todo-view.js). Open, there: the
// whole board in the home's place (#/b/posts; its head: Back, its agent,
// Message Fireship): its columns side by side wide, one at a time on the
// phone (tabs, a swipe). On a card there (a post drawn as X shows it, its
// picture from its agent's machine): Comment (to its agent as your own
// message, "About “<card>” (board, card): ...", and on its thread; the
// agent's revision and answer there, the card lit "Answered"); Approve (the
// card ticks and goes, Undo; then it's in Ready to post, Approved ✓, by you:
// amarchy board approved says so, of its exact text); the board's check
// refusing an approval, in its words; its post's text edited right in the
// post (a tap in it, the caret there, no spelling marks, X's count live:
// past 280 said quietly, nothing red), Done, and the approval gone, the card
// back in review; Discard asking why first, the reason in the message; a
// card you add in For review (its box), Fireship told. Back: Todo, its line
// saying how many are left. The board again: the pencil (the caret at the
// text's end), Esc putting it back, the board drawn again as you type not
// drawn under you, the board's check refusing what you wrote (kept, Put it
// back), a tap elsewhere saving it (nothing sent), its title renamed,
// Approve, Discard asking why. A new post put up quietly: one more on its
// line and nothing else (no notification, no mark on the app). #/b/posts (an
// old notification's address) opens the board, and looking at it is seeing
// the cards' notification: not while the page is hidden (another tab, the
// phone locked), only once you're looking. Esc does nothing there; Back
// (Ctrl+Alt+← on a computer) is the home. On the phone and wide, the same
// rows, lines, cards and words; with screenshots.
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

// A tap (a click, wide) in a card's post text, at a word (its letter at: the caret goes before it).
async function tapText(p, layout, sel, word, at) {
  const pt = await p.evaluate(({ sel, word, at }) => {
    const t = document.querySelector(`${sel} .xpost-editable`);
    if (!t) return null;
    const walk = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      const i = n.data.indexOf(word);
      if (i < 0) continue;
      const r = document.createRange();
      r.setStart(n, i + at);
      r.setEnd(n, i + at + 1);
      r.startContainer.parentElement.scrollIntoView({ block: "center" });
      const b = r.getBoundingClientRect();
      return { x: b.left + 1, y: b.top + b.height / 2 };
    }
    return null;
  }, { sel, word, at });
  if (!pt) throw new Error(`no "${word}" in ${sel}'s post`);
  if (layout === "phone") await p.touchscreen.tap(pt.x, pt.y); else await p.mouse.click(pt.x, pt.y);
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

// What the home (its agents' rows, Todo's lines, its tabs) and an open board show,
// for the phone and wide to be compared. (A line's pill is how old its card
// is, or how long it has left: its minutes aren't compared.)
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
  const a = box.querySelector(".today-home-agents");
  return { tabs: [...document.querySelectorAll(".board-switch .control")].map((t) => [t.dataset.tab, t.classList.contains("on"), text(t)]),
           rows: a ? [...a.querySelectorAll(".home-agents > .ticket > .tcard, .home-agents > .tcard")].map((c) => ({ id: c.dataset.id, name: text(c.querySelector(".tcard-title")),
             dots: c.querySelectorAll(".ui-news").length })) : null,
           counts: document.querySelectorAll(".board-today .tcard-yours, .board-today .tcard-count, .board-today .ui-unread, .board-today .agent-board").length,
           waiting: box.querySelectorAll(".today-waiting, .k-waiting").length,
           cards: box.querySelectorAll(".tcard.k-bcard").length, groups: box.querySelectorAll(".ui-group, .ui-faces").length, filter: !!box.querySelector(".today-summary .ui-filter") };
};

// What's yours, as the app knows it: Fireship's posts for review, all of
// yours, Todo's lines and its tab. want: some of them, whether they're that.
const COUNTS = ({ want = null } = {}) => {
  const got = { posts: boardsYours(boardsList().find((b) => b.key === "posts")), yours: todayCount(app.view), lines: todoNow(app.view).map((x) => x.title).join("|"),
    tab: (document.querySelector('.board-switch [data-tab="todo"] .tab-count') || {}).textContent || "" };
  return want ? Object.entries(want).every(([k, v]) => got[k] === v) : got;
};

// A card's notification sent, as if a phone had taken it (none here).
const notified = () => spawnSync("python3", ["-c", `
import importlib.machinery, importlib.util, sys
loader = importlib.machinery.SourceFileLoader("amarchy_told", sys.argv[1]); am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader)); loader.exec_module(am)
print(am.tell_once(am.TODO_TOLD))`, BIN], { encoding: "utf8", env: { ...process.env, HOME, XDG_STATE_HOME: `${HOME}/state`, XDG_CONFIG_HOME: `${HOME}/config`, AMARCHY_WORK: `${HOME}/Work`, PYTHONDONTWRITEBYTECODE: "1" } }).stdout.trim();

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

  // The home, Agents: every agent's row, nothing on them for his posts and
  // task; no list of what waits on you.
  const ROW = (id) => `.today-home-agents .home-agents .tcard[data-id="${id}"]`;
  await p.goto(base);
  // (The list may have come while the board was still being put up: until it has his task and the four posts.)
  check(where, await until(p, (r) => typeof app !== "undefined" && app.view && app.view.sessions && app.view.sessions.length && boardOn()
    && todayCount(app.view) === 5 && !!document.querySelector(r), ROW("fireship-fireship"), 15000), "the home is up: your agents (four posts and a task of Fireship's are yours)");
  let shape = await p.evaluate(SHAPE);
  check(where, JSON.stringify(shape.tabs) === JSON.stringify([["agents", true, "Agents"], ["projects", false, "Projects1"], ["todo", false, "Todo2"]]),
    `its bar: Agents (on, nobody wrote) | Projects (1 chat in Now) | Todo (2 lines for his five cards) (${JSON.stringify(shape.tabs)})`);
  check(where, shape.rows && shape.rows.map((r) => `${r.id}:${r.dots}`).join() === "jaken-jaken:0,fireship-fireship:0",
    `every agent's row, your assistant first; no dot on any: a card isn't a message (${JSON.stringify(shape.rows)})`);
  check(where, shape.waiting === 0 && shape.counts === 0 && !(await p.evaluate(() => /Waiting on you/.test(document.querySelector(".board-today").innerText))),
    `no Waiting on you, no Board on a row, no count of messages (${shape.waiting}, ${shape.counts})`);
  check(where, !shape.cards && !shape.groups && !shape.filter && await p.evaluate(() => !document.querySelector(".board-today .xpost, .board-today .bcard-btn")),
    "no post drawn on the home, no buttons; no groups, no faces, no Needs you filter");
  check(where, await p.evaluate(() => !document.querySelector(".bwrite-wrap") && !document.querySelector(".board-today .tsec[data-board]") && !document.querySelector(".today-home-projects")),
    "no Tasks list, no box to write a task; no project's chats on Agents");
  await p.screenshot({ path: path.join(SHOTS, `${where}-home.png`), fullPage: false });
  shapes[`${where} home`] = shape;
  // Projects: your project's chat, none of his cards; Agents again.
  await p.click('.board-switch [data-tab="projects"]');
  check(where, await until(p, () => board.tab === "projects" && !!document.querySelector('.today-home-projects .tcard[data-id="proj-a"]')
    && !document.querySelector(".today-home-agents") && !document.querySelector(".board-today .tcard.k-bcard") && document.querySelector('.board-switch [data-tab="projects"] .tab-count').textContent === "1"),
    `Projects: proj-a's chat, none of Fireship's cards, its tab counting the one in Now (${await p.evaluate(() => [...document.querySelectorAll(".today-home-projects .tcard-title")].map((t) => t.textContent).join())})`);
  await p.click('.board-switch [data-tab="agents"]');
  check(where, await until(p, (r) => board.tab === "agents" && !!document.querySelector(r) && !document.querySelector(".today-home-projects"), ROW("fireship-fireship")), "Agents again");

  // His row: Fireship's chat, no board on or beside it.
  await p.click(`${ROW("fireship-fireship")} .tcard-head`);
  check(where, await until(p, () => (app.desk ? desk.current : app.session && app.session.id) === "fireship-fireship", null, 10000), `his row: Fireship's chat (${await p.evaluate(() => here())})`);
  check(where, await p.evaluate(() => ![...document.querySelectorAll(".tcard.k-bcard")].some((c) => c.offsetParent)), "his chat, none of his cards on it or beside it");
  const toHome = async (tab, sel) => { await p.evaluate(() => (app.desk ? boardBack() : go("#/"))); await until(p, () => !!document.querySelector(".board-switch")); await p.click(`.board-switch [data-tab="${tab}"]`); return until(p, (r) => !!document.querySelector(r), sel); };

  // Todo: his task (it has a date) first, his posts one line.
  const LINES = ".today-home-todo .today-todo-now .tcard";
  const line = (title) => `${LINES}:has(.tcard-what:text-is("${title}"))`;
  const todo = () => p.evaluate((sel) => [...document.querySelectorAll(sel)].map((c) => [c.querySelector(".tcard-what").textContent, ...[...c.querySelectorAll(".todo-btns .tbtn")].map((b) => b.textContent.trim())].join("|")), LINES);
  check(where, await toHome("todo", LINES), "Todo, on the home's bar");
  check(where, JSON.stringify(await todo()) === JSON.stringify([`${TASK}|Done|Work with Fireship`, "Post board: 4 for review|Open|Work with Fireship"]), `a line for his task, one for his four posts (${JSON.stringify(await todo())})`);
  shapes[`${where} todo`] = await todo();
  await p.screenshot({ path: path.join(SHOTS, `${where}-todo.png`), fullPage: false });

  // Open: the whole board, in the home's place.
  const card = (key) => `.ui-kanban .tcard[data-card="${ids[key]}"]`;
  const inReview = (key) => `.ui-kanban-col[data-col="For review"] .tcard[data-card="${ids[key]}"]`;
  const counts = () => p.evaluate(COUNTS, {});
  // A card for review in sight there (the phone: its column's tab first).
  const review = async (key) => {
    if (layout === "phone") await p.click('.ui-kanban-tabs [data-tab="For review"]');
    return until(p, (sel) => { const c = document.querySelector(sel); return !!c && !!c.offsetParent; }, inReview(key));
  };
  const toBoard = async (n, left) => {
    await p.click(`${line(`Post board: ${n} for review`)} .todo-btns >> text=Open`);
    return until(p, (left) => !!document.querySelector(".board-today .ui-kanban") && here() === "#/b/posts" && boardsUI.open === "posts"
      && document.querySelectorAll('.ui-kanban-col[data-col="For review"] .tcard.k-bcard').length === left, left);
  };
  check(where, await toBoard(4, 4), "Open: the post board, whole (#/b/posts), its four posts in For review");
  check(where, await until(p, COUNTS, { want: { posts: 4, yours: 5, lines: `${TASK}|Post board: 4 for review` } }), `the app knows of all five (${JSON.stringify(await counts())})`);
  check(where, await review("fs-012"), "a post of his there");
  const post = await p.evaluate((sel) => { const c = document.querySelector(sel); return { post: !!c.querySelector(".xpost"), buttons: [...c.querySelectorAll(".tcard-actions .tbtn")].map((b) => b.textContent.trim()) }; }, inReview("fs-012"));
  check(where, post.post && post.buttons.join() === "Approve,Discard", `drawn as X shows it, with Approve and Discard (${JSON.stringify(post)})`);
  check(where, await until(p, (sel) => !!document.querySelector(`${sel} .xpost img[src*='/media?src=']`), ".ui-kanban"), "a post's picture, from its agent's machine");

  // Comment: to Fireship as your own message, on the card's thread.
  await p.click(`${inReview("fs-012")} .bcard-comment`);
  check(where, await until(p, (sel) => !!document.querySelector(`${sel} .bbox textarea`) && document.activeElement === document.querySelector(`${sel} .bbox textarea`), inReview("fs-012")),
    "Comment: a box under the card, the keys in it");
  await p.fill(`${inReview("fs-012")} .bbox textarea`, "Lead with the board, and make it two lines");
  const kept = await p.evaluate((sel) => { const f = document.querySelector(sel); let lost = 0; f.addEventListener("blur", () => { lost++; }); f.setSelectionRange(4, 4);
    boardsRedraw(); boardsRedraw(); const g = document.querySelector(sel);
    return { same: f === g, keys: document.activeElement === g, lost, at: g && g.selectionStart, text: g && g.value.length }; }, `${inReview("fs-012")} .bbox textarea`);
  check(where, kept.same && kept.keys && !kept.lost && kept.at === 4 && kept.text === 42, `the page drawn again as you write: the keys never leave it (${JSON.stringify(kept)})`);
  await p.click(`${inReview("fs-012")} .bbox .cbtn.send`);
  check(where, await sentBy(sent0 + 1), "sent");
  const said0 = sentNow()[sent0] || [];
  check(where, said0[1] === "fireship-fireship" && said0[2] === "About “Agents: stop babysitting” (board posts, card fs-012): Lead with the board, and make it two lines",
    `to Fireship, naming the card (${JSON.stringify(said0)})`);
  check(where, await until(p, (sel) => /Lead with the board, and make it two lines/.test((document.querySelector(`${sel} .ui-thread`) || {}).textContent || "")
    && !document.querySelector(`${sel} .bbox`), inReview("fs-012")), "on its thread, the box gone");
  // Fireship answers: a revision and a word on the thread.
  cli(["board", "card", "posts", "--key", "fs-012", "--xpost", "-"], { input: REVISED });
  cli(["board", "comment", "posts", "fs-012", "Led with the board, and cut it to two lines."]);
  check(where, await until(p, (sel) => {
    const c = document.querySelector(sel);
    return c && /One board says who needs you, and what for/.test(c.textContent) && /cut it to two lines/.test(c.textContent) && c.classList.contains("unseen")
      && /Answered/.test((c.querySelector(".tpill") || {}).textContent || "");
  }, inReview("fs-012"), 10000), "Fireship's revision and answer: on the card, lit, Answered");
  await p.evaluate((sel) => document.querySelector(sel).scrollIntoView({ block: "center" }), inReview("fs-012"));
  await p.screenshot({ path: path.join(SHOTS, `${where}-answered.png`), fullPage: false });

  // Approve: the card ticks and goes, Undo; then it's
  // approved, of its exact text, in Ready to post.
  await p.click(`${inReview("fs-012")} .tcard-actions .tbtn >> text=Approve`);
  check(where, await until(p, (sel) => !document.querySelector(sel), inReview("fs-012")), "Approve: the card goes");
  check(where, await until(p, () => /Approve/.test((document.querySelector(".toast") || {}).textContent || "")), "with an Undo");
  check(where, await until(p, COUNTS, { want: { posts: 3, yours: 4 } }),
    `one less: 3 posts for you, 4 of his in all (${JSON.stringify(await counts())})`);
  for (let i = 0; i < 60 && cli(["board", "approved", "posts", "fs-012"]).rc !== 0; i++) await sleep(200);
  const ok = cli(["board", "approved", "posts", "fs-012", "--json"]);
  const a = JSON.parse(ok.out || "{}");
  check(where, ok.rc === 0 && a.by === "tester@test" && a.text === REVISED && show("fs-012").column === "Ready to post",
    `approved by you, of its exact text, in Ready to post (${ok.out} ${ok.err})`);
  check(where, cli(["board", "approved", "posts", "fs-012", "--text", "-"], { input: POSTS[0][2] }).rc === 1,
    "a different text (the one before the revision) isn't what was approved");
  check(where, cli(["board", "move", "posts", "fs-013", "Ready to post"]).rc === 1, "an agent can't move a card into Ready to post");
  check(where, sentNow().length === sent0 + 1, "Approve sends nothing (quiet)");

  // The board's check: a post with BANNED in it can't be approved.
  cli(["board", "card", "posts", "--key", "fs-014", "--xpost", "-"], { input: "Your agents keep boards now. BANNED words get caught." });
  await review("fs-014");
  await until(p, (sel) => /BANNED/.test((document.querySelector(sel) || {}).textContent || ""), inReview("fs-014"));
  await p.click(`${inReview("fs-014")} .tcard-actions .tbtn >> text=Approve`);
  check(where, await until(p, () => /BANNED is a banned word/.test((document.querySelector(".toast") || {}).textContent || ""), null, 12000),
    "Approve: the board's check refuses it, in its words");
  check(where, await until(p, (sel) => !!document.querySelector(sel), inReview("fs-014")) && show("fs-014").column === "For review", "and it's back, in For review");
  check(where, cli(["board", "approved", "posts", "fs-014"]).rc === 1, "not approved");

  // Its head, its columns.
  const head = await p.evaluate(() => {
    const hd = document.querySelector(".board-today .ui-page-head");
    return hd && { back: !!hd.querySelector(".ui-page-back"), lead: !!hd.querySelector(".avatar"), title: (hd.querySelector(".ui-page-title") || {}).textContent,
                   sub: (hd.querySelector(".ui-page-sub") || {}).textContent, chat: ((hd.querySelector(".bpage-chat") || {}).textContent || "").trim() };
  });
  check(where, head && head.back && head.lead && head.title === "Post board" && /3 for you/.test(head.sub) && head.chat === "Message Fireship",
    `its head: Back, Fireship's picture, its name, 3 for you, Message Fireship (${JSON.stringify(head)})`);
  const cols = await p.evaluate(() => {
    const vis = [...document.querySelectorAll(".ui-kanban-col")].filter((c) => getComputedStyle(c).display !== "none").map((c) => c.dataset.col);
    return { vis, tabs: getComputedStyle(document.querySelector(".ui-kanban-tabs")).display !== "none" };
  });
  check(where, layout === "phone" ? cols.tabs && cols.vis.join() === "For review" : !cols.tabs && cols.vis.length === 4,
    `${layout === "phone" ? "one column at a time, under its tabs" : "its four columns side by side"} (${JSON.stringify(cols)})`);
  check(where, await p.evaluate(() => !document.querySelector(".today-home-agents") && (!app.desk || !desk.current)), "in the home's place");
  await p.screenshot({ path: path.join(SHOTS, `${where}-board.png`), fullPage: false });

  // Comment, on the open board: to Fireship as your own message, on the card's thread.
  await review("fs-013");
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

  // The one approved: in Ready to post, Approved ✓.
  if (layout === "phone") {
    await p.click('.ui-kanban-tabs [data-tab="Ready to post"]');
    check(where, await until(p, (sel) => !!document.querySelector(sel) && getComputedStyle(document.querySelector(sel)).display !== "none", card("fs-012")), "its tab: Ready to post, the card there");
  }
  check(where, await until(p, (sel) => /Approved ✓/.test((document.querySelector(`${sel} .tpill`) || {}).textContent || "")
    && document.querySelector(sel).closest(".ui-kanban-col").dataset.col === "Ready to post", card("fs-012")), "the post approved: in Ready to post, Approved ✓");

  // Its text edited in place, right in the post: a tap in it, the caret
  // there; X's count as you type (past 280 said quietly, nothing red, no
  // spelling marks); Done, saved: the approval goes.
  check(where, await p.evaluate((sel) => { const t = document.querySelector(`${sel} .xpost-text`);
    return !!t && t.classList.contains("xpost-editable") && t.getAttribute("role") === "textbox" && !document.querySelector(`${sel} .bedit, ${sel} textarea`); }, card("fs-012")),
    "a post's text is the one you edit: no Edit box first");
  await tapText(p, layout, card("fs-012"), "babysitting", 4);
  const at = await p.evaluate((sel) => { const f = document.activeElement;
    return { box: f.matches(`${sel} textarea.xpost-edit`), caret: f.selectionStart, spell: f.spellcheck, value: f.value,
      bar: (document.querySelector(`${sel} .bpost-bar:not([hidden])`) || {}).textContent || "", thread: !!document.querySelector(`${sel} .ui-thread`) && document.querySelector(`${sel} .ui-thread`).textContent }; }, card("fs-012"));
  check(where, at.box && at.caret === REVISED.indexOf("babysitting") + 4 && at.value === REVISED,
    `a tap in it: the box in its place, the caret where you tapped (${at.caret}, want ${REVISED.indexOf("babysitting") + 4})`);
  check(where, at.spell === false, "no spelling marks in it (spellcheck off)");
  check(where, /^Saved when you leave it · it takes your approval back(Esc)?Done$/.test(at.bar) && /Done/.test(at.bar),
    `under the post, the same words on both: saved when you leave it, it takes the approval back, Done (${at.bar})`);
  await p.evaluate((sel) => document.querySelector(sel).scrollIntoView({ block: "start" }), card("fs-012"));
  await p.screenshot({ path: path.join(SHOTS, `${where}-post-editing.png`), fullPage: false });
  await p.keyboard.type("XY");
  check(where, await p.evaluate((sel) => document.activeElement.value, card("fs-012")) === REVISED.slice(0, REVISED.indexOf("babysitting") + 4) + "XY" + REVISED.slice(REVISED.indexOf("babysitting") + 4),
    "what you type goes where you tapped");
  await p.fill(`${card("fs-012")} .xpost-edit`, "x".repeat(290));
  const long = await p.evaluate((sel) => { const c = document.querySelector(`${sel} .xpost-count`);
    return { text: c.textContent, over: c.classList.contains("over"), color: getComputedStyle(c).color, muted: getComputedStyle(document.querySelector(`${sel} .xpost-foot`)).color,
      marked: document.querySelectorAll(".xpost-over").length }; }, card("fs-012"));
  check(where, long.text === "290/280 · Show more in the feed" && !long.over && long.color === long.muted && !long.marked,
    `past 280: X's count and what the feed does, quietly, nothing red (${JSON.stringify(long)})`);
  await p.fill(`${card("fs-012")} .xpost-edit`, "Stop babysitting agents. Manage them.");
  check(where, await p.evaluate((sel) => document.querySelector(`${sel} .xpost-count`).textContent === "37/280", card("fs-012")), "X's count, live");
  await p.click(`${card("fs-012")} .bpost-done`);
  for (let i = 0; i < 50 && show("fs-012").column !== "For review"; i++) await sleep(200);
  const edited = show("fs-012");
  check(where, edited.block && edited.block.body === "Stop babysitting agents. Manage them." && edited.column === "For review" && !edited.approval,
    `Done: saved, not approved any more, back in For review (${JSON.stringify({ body: edited.block && edited.block.body, column: edited.column, approval: edited.approval })})`);
  if (layout === "phone") await p.click('.ui-kanban-tabs [data-tab="For review"]');
  check(where, await until(p, (sel) => !!document.querySelector(sel) && !document.querySelector(`${sel} .xpost-edit`)
    && (document.querySelector(`${sel} .xpost-text`) || {}).textContent === "Stop babysitting agents. Manage them.", card("fs-012")),
    "the post as X shows it again, its new text");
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

  // Back: Todo, where it was opened; what you did, on its line (the edited
  // post back in review, the one you added, not the discarded one).
  await p.click(".ui-page-back");
  check(where, await until(p, (sel) => !boardsUI.open && board.tab === "todo" && !!document.querySelector(sel), LINES), `Back: Todo again (${await p.evaluate(() => here())})`);
  check(where, await until(p, COUNTS, { want: { posts: 4, yours: 5, tab: "2" } }) && (await todo())[1] === "Post board: 4 for review|Open|Work with Fireship", `the edited post back, the one you added, less the discarded one: 4 for review (${JSON.stringify([await counts(), await todo()])})`);
  check(where, await toBoard(4, 4), "Open again: the board");
  const left = () => p.evaluate(() => [...document.querySelectorAll('.ui-kanban-col[data-col="For review"] .tcard.k-bcard .tcard-title')].map((t) => t.textContent.trim()).sort().join("|"));
  check(where, await left() === ["Agents: stop babysitting", "Omarchy: amarchy blends in", "Boards: comment on a post", "Thread: our launch week"].sort().join("|"), `its four (${await left()})`);

  // Its text in place: the pencil, the caret at its end;
  // Esc puts it back; the board's check refusing what you wrote, in its
  // words, your words kept (Put it back); a tap elsewhere saves it, nothing
  // sent. The board drawn again while you type (its agent revised another
  // card) isn't drawn under you: the box, the keys and your words stay.
  const BEFORE = (show("fs-014").block || {}).body;
  const EDITED = "Your agents keep boards now.\nComment on a card, and the agent revises it.";
  await review("fs-014");
  await p.click(`${inReview("fs-014")} .bcard-edit-btn`);
  check(where, await until(p, (sel) => { const f = document.activeElement; return f.matches(`${sel} textarea.xpost-edit`) && f.selectionStart === f.value.length; }, inReview("fs-014")),
    `the pencil: the post's text, the caret at its end (${await p.evaluate((sel) => { const f = document.activeElement; return `${f.tagName}.${f.className} ${f.selectionStart}/${(f.value || "").length} box:${!!document.querySelector(`${sel} .xpost-edit`)}`; }, inReview("fs-014"))})`);
  await p.keyboard.type(" more");
  await p.keyboard.press("Escape");
  check(where, await until(p, ({ sel, was }) => !document.querySelector(`${sel} .xpost-edit`) && (document.querySelector(`${sel} .xpost-text`) || {}).textContent === was,
    { sel: inReview("fs-014"), was: BEFORE }), "Esc: put back as it was");
  check(where, (show("fs-014").block || {}).body === BEFORE, "nothing saved");
  await tapText(p, layout, inReview("fs-014"), "boards", 0);
  check(where, await until(p, (sel) => document.activeElement.matches(`${sel} textarea.xpost-edit`), inReview("fs-014")), "a tap in it: the box again");
  await p.fill(`${inReview("fs-014")} .xpost-edit`, "BANNED words get caught.");
  const rev0 = await p.evaluate(() => (boardsUI.got.get("posts") || {}).rev);
  cli(["board", "comment", "posts", "fs-013", "On it: shorter."]);
  for (let i = 0; i < 40 && await p.evaluate((r) => (boardsUI.got.get("posts") || {}).rev === r, rev0); i++) await sleep(250);
  await sleep(600);
  check(where, await p.evaluate((sel) => { const f = document.activeElement; return f.matches(`${sel} textarea.xpost-edit`) && f.value === "BANNED words get caught."; }, inReview("fs-014")),
    "the board changed while you type: not drawn under you, the keys and your words where they were");
  await p.click(`.board-today .ui-page-title`);
  check(where, await until(p, (sel) => /Lint: BANNED is a banned word/.test((document.querySelector(`${sel} .bpost-bar.bad`) || {}).textContent || "")
    && (document.querySelector(`${sel} .xpost-edit`) || {}).value === "BANNED words get caught.", inReview("fs-014")),
    "left: the board's check refuses it, in its words; what you wrote stays");
  await p.evaluate((sel) => document.querySelector(`${sel} .bpost-bar`).scrollIntoView({ block: "center" }), inReview("fs-014"));
  await p.screenshot({ path: path.join(SHOTS, `${where}-post-refused.png`), fullPage: false });
  check(where, (show("fs-014").block || {}).body === BEFORE, "not saved");
  await p.click(`${inReview("fs-014")} .bpost-undo`);
  check(where, await until(p, ({ sel, was }) => !document.querySelector(`${sel} .xpost-edit`) && (document.querySelector(`${sel} .xpost-text`) || {}).textContent === was,
    { sel: inReview("fs-014"), was: BEFORE }), "Put it back: as it was");
  await tapText(p, layout, inReview("fs-014"), "boards", 0);
  await p.fill(`${inReview("fs-014")} .xpost-edit`, "BANNED again.");
  await p.click(`.board-today .ui-page-title`);
  check(where, await until(p, (sel) => !!document.querySelector(`${sel} .bpost-bar.bad`), inReview("fs-014")), "refused again");
  await p.click(`${inReview("fs-014")} .xpost-edit`);
  check(where, await until(p, (sel) => document.activeElement.matches(`${sel} .xpost-edit`) && !document.querySelector(`${sel} .bpost-bar.bad`)
    && /Done/.test((document.querySelector(`${sel} .bpost-bar`) || {}).textContent || ""), inReview("fs-014")), `back in it: writing it again (Done, not why) (${await p.evaluate((sel) => `${document.activeElement.className} | ${(document.querySelector(`${sel} .bpost-bar`) || {}).textContent}`, inReview("fs-014"))})`);
  await p.fill(`${inReview("fs-014")} .xpost-edit`, EDITED);
  check(where, await p.evaluate(({ sel, n }) => (document.querySelector(`${sel} .xpost-count`) || {}).textContent === `${n}/280`, { sel: inReview("fs-014"), n: EDITED.length }),
    `X's count, live (${EDITED.length}/280)`);
  await p.click(`.board-today .ui-page-title`);
  for (let i = 0; i < 50 && (show("fs-014").block || {}).body !== EDITED; i++) await sleep(200);
  const edited2 = show("fs-014");
  check(where, edited2.block && edited2.block.body === EDITED && edited2.column === "For review", `a tap elsewhere: saved, in For review (${JSON.stringify({ body: edited2.block && edited2.block.body, column: edited2.column })})`);
  check(where, await until(p, (sel) => !document.querySelector(`${sel} .xpost-edit`) && /the agent revises it/.test((document.querySelector(`${sel} .xpost`) || {}).textContent || ""), inReview("fs-014")),
    "and the card shows it, as X shows it");
  check(where, sentNow().length === sent0 + 4, "an edit sends nothing");
  // Rename it (its menu): a post's title, apart from its text.
  await p.click(`${inReview("fs-014")} .bcard-more`);
  await p.click(".ui-dropdown .ui-drop-row >> text=Rename it");
  check(where, await until(p, (sel) => { const f = document.querySelector(`${sel} .bbox textarea`); return !!f && document.activeElement === f && f.value === "Boards: comment on a post"; }, inReview("fs-014")),
    "Rename it, from its menu: a box with its title, the keys in it");
  await p.fill(`${inReview("fs-014")} .bbox textarea`, "Boards: the agent revises");
  await p.click(`${inReview("fs-014")} .bbox .cbtn.send`);
  for (let i = 0; i < 50 && show("fs-014").title !== "Boards: the agent revises"; i++) await sleep(200);
  check(where, show("fs-014").title === "Boards: the agent revises" && (show("fs-014").block || {}).body === EDITED, "renamed: its title, its text as it was");
  check(where, await until(p, (sel) => (document.querySelector(`${sel} .tcard-title`) || {}).textContent === "Boards: the agent revises" && !document.querySelector(`${sel} .bbox`), inReview("fs-014")),
    "the card says it, the box gone");

  // Approve: it goes; approved by you, of its exact text
  // (the board's check let it through).
  await p.click(`${inReview("fs-014")} .tcard-actions .tbtn >> text=Approve`);
  check(where, await until(p, (sel) => !document.querySelector(sel), inReview("fs-014")), "Approve: the card goes");
  check(where, await until(p, COUNTS, { want: { posts: 3, yours: 4 } }), `3 posts for you, 4 in all (${JSON.stringify(await counts())})`);
  for (let i = 0; i < 60 && cli(["board", "approved", "posts", "fs-014"]).rc !== 0; i++) await sleep(200);
  const ok2 = cli(["board", "approved", "posts", "fs-014", "--json"]);
  const a2 = JSON.parse(ok2.out || "{}");
  check(where, ok2.rc === 0 && a2.by === "tester@test" && a2.text === EDITED && show("fs-014").column === "Ready to post",
    `approved by you, of its exact text, in Ready to post (${ok2.out} ${ok2.err})`);
  check(where, cli(["board", "approved", "posts", "fs-014", "--text", "-"], { input: "Your agents keep boards now. BANNED words get caught." }).rc === 1,
    "the text before your edit isn't what was approved");
  check(where, sentNow().length === sent0 + 4, "Approve sends nothing (quiet)");

  // Discard: asks why first; the reason goes with the message.
  await review("fs-012");
  await p.click(`${inReview("fs-012")} .tcard-actions .tbtn >> text=Discard`);
  check(where, await until(p, (sel) => /Why discard it\?/.test((document.querySelector(`${sel} .bbox-ask`) || {}).textContent || "")
    && document.activeElement === document.querySelector(`${sel} .bbox-ask textarea`), inReview("fs-012")), "Discard: asks why first, the keys in its box");
  await p.fill(`${inReview("fs-012")} .bbox-ask textarea`, "said it already");
  await p.click(`${inReview("fs-012")} .bbox-ask .cbtn.send`);
  check(where, await until(p, (sel) => !document.querySelector(sel), inReview("fs-012")), "the card goes");
  check(where, await sentBy(sent0 + 5, 15000), "sent, after Undo's moment");
  const why2 = sentNow()[sent0 + 4] || [];
  check(where, why2[1] === "fireship-fireship" && why2[2] === "Discard: “Agents: stop babysitting” (board posts, card fs-012): said it already", `with its reason (${JSON.stringify(why2)})`);
  for (let i = 0; i < 50 && show("fs-012").column !== "Discarded"; i++) await sleep(200);
  check(where, show("fs-012").column === "Discarded", "in Discarded");
  check(where, await until(p, COUNTS, { want: { posts: 2, yours: 3 } }) && await left() === ["Omarchy: amarchy blends in", "Thread: our launch week"].join("|"),
    `left: the other two, 3 of his in all (${await left()}; ${JSON.stringify(await counts())})`);

  // Todo again: two on its line; Agents: nothing on his row.
  await p.click(".ui-page-back");
  check(where, await until(p, (sel) => !boardsUI.open && !!document.querySelector(sel), LINES) && (await todo())[1] === "Post board: 2 for review|Open|Work with Fireship", `Back: Todo, two for review (${JSON.stringify(await todo())})`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-todo-after.png`), fullPage: false });
  await p.click('.board-switch [data-tab="agents"]');
  await until(p, (r) => !!document.querySelector(r), ROW("fireship-fireship"));
  shape = await p.evaluate(SHAPE);
  check(where, shape.waiting === 0 && shape.counts === 0 && shape.rows.every((r) => !r.dots) && shape.tabs[0][2] === "Agents" && shape.tabs[2][2] === "Todo2", `Agents: no number on the tab, nothing on his row, whatever's left on his board (${JSON.stringify(shape.tabs)})`);

  // A new post, put up quietly: one more on its line and nothing else.
  const quiet = cli(["board", "card", "posts", "--key", "fs-020", "--title", "Dots, not counts", "--xpost", "-", "--handle", "ja818_", "--name", "Julian Arango"],
    { input: "One dot says there's something new.\nNever how many." });
  check(where, quiet.rc === 0 && await until(p, COUNTS, { want: { posts: 3, yours: 4, tab: "2", lines: `${TASK}|Post board: 3 for review` } }, 15000), `a new post, put up quietly: one more on its line, no more lines (${quiet.err} ${JSON.stringify(await counts())})`);
  check(where, await p.evaluate(() => !app.view.sessions.some((x) => x.told || x.news) && !app.view.today.told && document.title === "Amarchy" && !document.querySelector(".home-agents .ui-news")),
    `no notification, no dot on his row, no mark on the app (${await p.title()})`);
  // #/b/posts (an old notification's address): the board, open. The page hidden
  // (another tab, the phone locked), it isn't seen; you looking, it is, once.
  const seen = [];
  p.on("request", (r) => { if (new URL(r.url()).pathname.endsWith("/api/boards/seen")) seen.push(`${r.method()} ${r.postData()}`); });
  const hidden = (on) => p.evaluate((on) => {
    if (on) Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    else delete document.visibilityState;
    document.dispatchEvent(new Event("visibilitychange"));
  }, on);
  check(where, notified() === "True" && await until(p, () => app.view.today.told === true, null, 8000), "the cards' notification goes");
  await hidden(true);
  await p.evaluate(() => go("#/b/posts"));
  check(where, await until(p, () => !!document.querySelector(".board-today .ui-kanban") && boardsUI.open === "posts"), "#/b/posts opens the board");
  await p.evaluate(() => boardsRedraw());
  await sleep(2500);
  check(where, !seen.length && await p.evaluate(() => app.view.today.told), `the page hidden: not seen (${JSON.stringify(seen)})`);
  await hidden(false);
  check(where, await until(p, () => app.view.today.told === false, null, 8000), "you looking at it: seen, the next may go");
  check(where, seen.length === 1 && /^POST /.test(seen[0]), `said to the server once (${JSON.stringify(seen)})`);
  // Esc isn't back (it only stops a chat); Back (Ctrl+Alt+← on a computer)
  // is the home, at Fireship.
  if (layout === "wide") {
    await p.evaluate(() => document.activeElement && document.activeElement.blur());
    await p.keyboard.press("Escape");
    await sleep(200);
    check(where, !!(await p.$(".ui-kanban")), "Esc on it: nothing (it stops a chat, and only that)");
    await p.keyboard.press("Control+Alt+ArrowLeft");
  } else await p.click(".ui-page-back");
  check(where, await until(p, (row) => !document.querySelector(".ui-kanban") && !!document.querySelector(row) && !/^#\/b\//.test(here()), ROW("fireship-fireship")),
    `${layout === "wide" ? "Ctrl+Alt+←" : "Back"}: the home again, Fireship's row there`);
  check(where, await until(p, (row) => { const g = document.querySelector(row).getBoundingClientRect(); return g.top < innerHeight && g.bottom > 0; }, ROW("fireship-fireship")),
    "Fireship's row in sight");
  check(where, !errors.length, `no errors on the page (${errors.join(" | ")})`);
  await ctx.close();
}

(async () => {
  const pw = loadPlaywright();
  HOME = homes.home("boards-view");
  fs.writeFileSync(path.join(HOME, "shot.png"), PNG);
  const port = await freePort();
  const server = await startServer(port, HOME);
  const browser = await pw.chromium.launch({ executablePath: findChrome(), args: ["--disable-audio-output"] });
  try {
    for (const layout of ONLY ? [ONLY] : ["phone", "wide"]) await run(browser, `http://127.0.0.1:${port}/#/today`, layout);      // (the home: the bare address is New chat)
    if (!ONLY) for (const what of ["home", "todo", "board"]) {
      const a = JSON.stringify(shapes[`phone ${what}`]), b = JSON.stringify(shapes[`wide ${what}`]);
      check(`phone = wide (${what})`, a === b, `the same rows, lines, cards, words and buttons${a === b ? "" : ` (${a} vs ${b})`}`);
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
