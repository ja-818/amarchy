// Your agents' tasks, in a browser, against a real app server and the real
// CLI (amarchy task add | done): no Tasks tab, each task a card on its
// agent's own board. The home's Agents tab: every agent's row on top (your
// assistant first, its picture; an agent's initial, its name), each with
// Board and how many of its tasks wait on you; under them Waiting on you, a
// line each, agent by agent, the one going soonest first: its agent's
// picture, its title, its board, how long it has left (red the last ten
// minutes); the Agents tab counts them, Projects (your project's chat, none
// of them) nothing. A line opens its agent's chat with its board beside it
// (on a computer the side panel's Board, on the phone Chat | Board): the
// task whole there, its title, note, pill, its links and its buttons, in
// the theme's own words. A link opens its page in a new tab and the task
// stays. A button: the card ticks with its words, goes, Undo brings it back
// and nothing is sent; after Undo's moment its message reaches the agent
// (the server's amarchy send), the task done for good, its line gone from
// the home. On its board in the home's place (#/b/<agent>) the keys press
// its buttons (1, 2…); leaving the app sends it at once. One its agent took
// down meanwhile: nothing sent, said so, not back. Past its time its line
// says so in red, then it's gone; none left, no Waiting on you, no Board on
// a row, the rows as they were. Open beside the chat: its board whole, the
// task in For you, Back the chat again. The search finds it, among Cards;
// #/tasks (an old link) is the home on Agents (from Projects too, or a
// chat), the keys on your agents; #/b/<agent> (a task's --notify) opens the
// agent's own board, a button pressed there; an update waits for a press's
// Undo. On the phone and wide, dark and light, the same rows, lines and
// cards; with screenshots.
//
//   node test/agent-tasks-view.js          both layouts
//   node test/agent-tasks-view.js phone    one layout (phone | wide)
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
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "agent-tasks-view-"));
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
  wide: { viewport: { width: 1280, height: 800 } },
};

let HOME = "";
// The real CLI, as an agent runs it.
function cli(...args) {
  const r = spawnSync("python3", [BIN, ...args], { encoding: "utf8",
    env: { ...process.env, HOME, XDG_STATE_HOME: `${HOME}/state`, XDG_CONFIG_HOME: `${HOME}/config`, AMARCHY_WORK: `${HOME}/Work`, AMARCHY_SESSION: "" } });
  return { rc: r.status, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}
const sentNow = () => { try { return fs.readFileSync(path.join(HOME, "sent.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
const openIds = () => JSON.parse(cli("task", "list", "--json").out || "[]").map((t) => t.id);
// Sent n by now (within ms): the host may be slow (other chats run their tests).
async function sentBy(n, ms = 12000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (sentNow().length >= n) return true;
  return sentNow().length >= n;
}

const POST = "https://x.com/levelsio/status/123";
// Three tasks, fresh: Fireship's two (8 and 45 minutes left), your assistant's one with no time.
function freshTasks() {
  cli("task", "done", "--agent", "fireship-fireship");
  cli("task", "done", "--agent", "jaken-jaken");
  const errs = [];
  const add = (...args) => { const r = cli("task", "add", ...args); if (r.rc) errs.push(r.err); return r; };
  const a = add("--agent", "fireship-fireship", "--title", "Reply: @levelsio's AI-reply spam list",
    "--note", "45 min old, 46 replies; **worth it** until 10:12", "--link", `Open post=${POST}`,
    "--button", `Replied=Replied to ${POST}`, "--button", `Skipped=Skipped ${POST}`, "--until", "45m", "--key", POST).out;
  const b = add("--agent", "fireship-fireship", "--title", "Reply: @dhh on Omarchy 3's tiling",
    "--note", "2 h old, 300 replies: late but big", "--link", "Open post=https://x.com/dhh/status/456",
    "--button", "Replied=Replied to https://x.com/dhh/status/456", "--button", "Skipped=Skipped https://x.com/dhh/status/456", "--until", "8m").out;
  const c = add("--agent", "jaken-jaken", "--title", "Sign: the lease renewal", "--note", "Due Friday; the PDF is in your inbox",
    "--link", "Open the PDF=https://example.com/lease.pdf", "--button", "Signed=I signed the lease").out;
  return { a, b, c, errs };
}

// What the home shows of the tasks, for the phone and wide to be compared:
// each agent's row (its name, its picture, its Board), each line of Waiting
// on you (whose picture, its title, its board, its pill's tone; not its
// minutes); then a task beside its agent's chat, whole (its title, note,
// links, buttons).
const SHAPE = (pane) => {
  const text = (el) => (el ? el.textContent.trim() : "");
  const tone = (el) => ([...((el && el.classList) || [])].find((x) => x.startsWith("t-")) || "");
  const pic = (el) => { const a = el && el.querySelector(".tcard-head .avatar"); return a ? a.tagName.toLowerCase() : ""; };
  const w = document.querySelector(".today-home-agents .today-waiting");
  const p = pane && document.querySelector(pane);
  return {
    rows: [...document.querySelectorAll(".today-home-agents .home-agents > .ticket > .tcard, .today-home-agents .home-agents > .tcard")].map((c) => ({
      id: c.dataset.id, name: text(c.querySelector(".tcard-title")), pic: pic(c), board: text(c.querySelector(".agent-board")).replace(/\s+/g, " ") })),
    waiting: w ? { head: text(w.querySelector(".tsec-head")).replace(/\s+/g, " "), lines: [...w.querySelectorAll(".tcard.k-waiting")].map((c) => ({
      title: text(c.querySelector(".tcard-title")), sub: text(c.querySelector(".tcard-sub")), pic: pic(c), tone: tone(c.querySelector(".tpill")) })),
      more: [...w.querySelectorAll(".bsec-more")].map(text) } : null,
    cards: p ? [...p.querySelectorAll(".tcard.k-bcard")].map((c) => ({ board: c.dataset.board, title: text(c.querySelector(".tcard-title")),
      tone: tone(c.querySelector(".tpill")), note: text(c.querySelector(".tcard-text")),
      links: [...c.querySelectorAll("a.tbtn")].map((a) => [a.textContent.trim(), a.getAttribute("href")]),
      buttons: [...c.querySelectorAll(".tbtn.bcard-btn")].map((b) => b.textContent.trim()) })) : null,
  };
};

const lum = (rgb) => {
  const [r, g, b] = (rgb.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map((x) => { const c = Number(x) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

async function look(page, base, theme) {
  await page.goto(base);
  await until(page, () => typeof app !== "undefined" && app.view && app.view.sessions);
  const r = await page.evaluate((theme) => fetch("/api/look", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme }) }).then((r) => r.status), theme);
  await page.goto(base);
  await until(page, () => typeof app !== "undefined" && app.view && app.view.sessions && app.view.sessions.length && boardOn());
  await page.evaluate(() => document.fonts.ready);
  return r;
}

// Everything in its card and the screen (sel: the cards), no button a word a line.
const FIT = (sel) => {
  const over = document.documentElement.scrollWidth > innerWidth;
  const cards = [...document.querySelectorAll(sel)].filter((c) => c.offsetParent);
  const out = cards.some((c) => { const r = c.getBoundingClientRect();
    return [...c.querySelectorAll(".tbtn, .tpill, .tcard-chip, .tcard-title")].some((x) => { const q = x.getBoundingClientRect(); return q.right > r.right + 0.5 || q.left < r.left - 0.5; }); });
  const tall = cards.some((c) => [...c.querySelectorAll(".tbtn")].some((x) => x.getBoundingClientRect().height > 60));
  return { n: cards.length, over, out, tall };
};

const shapes = {};

async function run(browser, base, layout) {
  console.log(`\n${layout}`);
  const ctx = await browser.newContext({ ...LAYOUTS[layout], extraHTTPHeaders: { "Tailscale-User-Login": "tester@test" } });
  await ctx.addInitScript(() => { try { localStorage.setItem("tour", "1"); localStorage.setItem("amarchy-push", "no"); } catch (e) { /* no storage yet */ } });
  await ctx.route("https://x.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>X</title>a post" }));
  await ctx.route("https://example.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "a pdf" }));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // What the presses got back, and the toasts said (for a failure's message).
  const presses = [];
  page.on("response", async (r) => { if (r.url().includes("/api/boards/press")) presses.push(`${r.status()} ${await r.text().catch(() => "")}`); });
  page.on("requestfailed", (r) => { if (r.url().includes("/api/boards/press")) presses.push(`failed ${r.failure() && r.failure().errorText}`); });
  await page.route("**/api/session/*/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream", body: "retry: 600000\n\n" }));
  // The home's Agents tab: each agent's row, Waiting on you's lines. An
  // agent's boards beside its chat (the pane): wide the side panel's, the
  // phone Chat | Board. A board open in the home's place (#/b/<board>).
  const W = ".today-home-agents .today-waiting";
  const LINE = (id) => `${W} .tcard.k-waiting[data-card="${id}"]`;
  const ROW = (id) => `.today-home-agents .home-agents .tcard[data-id="${id}"]`;
  const PANE = layout === "wide" ? ".sidepanel .board-pane" : ".view > .board-pane:not([hidden])";
  const inPane = (id) => `${PANE} .tcard.k-bcard[data-card="${id}"]`;
  const onBoard = (id) => `.board-today .ui-kanban .tcard.k-bcard[data-card="${id}"]`;
  const found = (id) => `.board-today .today-found-tasks .tcard.k-bcard[data-card="${id}"]`;
  const lines = () => page.evaluate((w) => [...document.querySelectorAll(`${w} .tcard.k-waiting`)].map((c) => c.dataset.card), W);
  const paneCards = () => page.evaluate((pane) => [...document.querySelectorAll(`${pane} .tcard.k-bcard`)].map((c) => c.dataset.card), PANE);
  const tabs = () => page.evaluate(() => [...document.querySelectorAll(".board-switch .control")]
    .map((t) => [t.dataset.tab, t.classList.contains("on"), (t.querySelector(".tab-count") || {}).textContent || ""]));
  const tap = (sel, label) => page.evaluate(({ sel, label }) => {
    const b = [...document.querySelectorAll(`${sel} .tbtn`)].find((x) => x.textContent.trim() === label);
    if (b) b.click();
    return !!b;
  }, { sel, label });
  // Its agent's chat, its boards beside it.
  const beside = (who) => until(page, ({ who, pane }) => (app.desk ? desk.current === who && sideTab() === "board" : app.session && app.session.id === who && app.session.mode === "board")
    && !!document.querySelector(`${pane} .tcard.k-bcard`), { who, pane: PANE }, 10000);
  const toHome = async () => { await page.evaluate(() => (app.desk ? boardBack() : go("#/"))); return until(page, () => !!document.querySelector(".today-home-agents")); };

  for (const theme of ["tokyo-night", "catppuccin-latte"]) {
    const dark = theme === "tokyo-night";
    const where = `${layout} ${dark ? "dark" : "light"}`;
    fs.writeFileSync(path.join(HOME, "sent.jsonl"), "");
    const ids = freshTasks();
    check(where, [ids.a, ids.b, ids.c].every((x) => /^[0-9a-f]{6}$/.test(x)), `the CLI added three, each its id (${JSON.stringify(ids)})`);
    delete ids.errs;
    check(where, (await look(page, base, theme)) === 200, `the app wears ${theme}`);
    // The home: each agent's row, Board and how many on it; under them
    // Waiting on you, a line each, agent by agent, the one going soonest first.
    check(where, await until(page, (w) => document.querySelectorAll(`${w} .tcard.k-waiting`).length === 3, W),
      `Waiting on you: a line for each of the three (${JSON.stringify(await lines())})`);
    const shape = await page.evaluate(SHAPE, null);
    check(where, JSON.stringify(await lines()) === JSON.stringify([ids.c, ids.b, ids.a]), `your assistant's first; then Fireship's, the one going soonest first (${await lines()})`);
    check(where, shape.rows.map((r) => [r.id, r.name, r.pic].join(":")).join() === "jaken-jaken:Jaken:img,fireship-fireship:Fireship:svg",
      `every agent's row on top: your assistant first, its picture; an agent's initial, its name (${JSON.stringify(shape.rows)})`);
    check(where, /^Board ?1$/.test(shape.rows[0].board) && /^Board ?2$/.test(shape.rows[1].board), `each with its Board, how many of its tasks wait on you (${shape.rows.map((r) => r.board)})`);
    const w = shape.waiting || { lines: [], more: [] };
    check(where, /^Waiting on you ?3$/.test(w.head) && w.lines.map((l) => [l.title, l.sub, l.pic].join(":")).join("|")
      === ["Sign: the lease renewal:Jaken:img", "Reply: @dhh on Omarchy 3's tiling:Fireship:svg", "Reply: @levelsio's AI-reply spam list:Fireship:svg"].join("|") && !w.more.length,
      `Waiting on you 3: each its agent's picture, its title, its board; nothing more (${JSON.stringify(w)})`);
    const pills = await page.evaluate((sels) => sels.map((s) => { const p = document.querySelector(`${s} .tpill`); return p ? [p.textContent, [...p.classList].find((x) => x.startsWith("t-"))] : null; }),
      [LINE(ids.b), LINE(ids.a), LINE(ids.c)]);
    check(where, /^[78] min left$/.test((pills[0] || [])[0]) && pills[0][1] === "t-late", `8 minutes left: said, in red (${JSON.stringify(pills[0])})`);
    check(where, /^4[345] min left$/.test((pills[1] || [])[0]) && pills[1][1] === "t-quiet", `45 left: said, quiet (${JSON.stringify(pills[1])})`);
    check(where, /just now|min ago/.test((pills[2] || [])[0]), `your assistant's, no time: how old (${JSON.stringify(pills[2])})`);
    check(where, JSON.stringify(await tabs()) === JSON.stringify([["agents", true, "3"], ["projects", false, ""]]),
      `no Tasks tab: Agents (on, the three) | Projects (nothing for you) (${JSON.stringify(await tabs())})`);
    check(where, await page.evaluate(() => !document.querySelector(".board-today .tcard.k-bcard, .board-today .ui-group, .board-today .ui-faces")),
      "lines, not the cards: you do them beside its agent's chat");
    const fit = await page.evaluate(FIT, ".today-home-agents .tcard");
    check(where, fit.n === 5 && !fit.over && !fit.out && !fit.tall, `the rows and lines: everything in its card and the screen (${JSON.stringify(fit)})`);
    await page.screenshot({ path: path.join(SHOTS, `${layout}-${dark ? "dark" : "light"}-home.png`) });

    // A line: its agent's chat, its board beside it; the task there whole:
    // its title, its note, how long it has left, its link and its buttons.
    await page.click(`${LINE(ids.b)} .tcard-head`);
    check(where, await beside("fireship-fireship"), `its line: Fireship's chat, his board beside it (${await page.evaluate(() => here())})`);
    check(where, JSON.stringify(await paneCards()) === JSON.stringify([ids.b, ids.a]), `both of his there, the one going soonest first (${await paneCards()})`);
    const pane = await page.evaluate(SHAPE, PANE);
    const [b, a] = pane.cards;
    check(where, b.board === "fireship-fireship" && b.title === "Reply: @dhh on Omarchy 3's tiling" && b.note === "2 h old, 300 replies: late but big", `its title, its note (${JSON.stringify(b)})`);
    check(where, JSON.stringify(b.links) === JSON.stringify([["Open post", "https://x.com/dhh/status/456"]]) && JSON.stringify(b.buttons) === JSON.stringify(["Replied", "Skipped"]), "its link, then its buttons");
    const left = await page.evaluate((s) => (document.querySelector(`${s} .tpill`) || {}).textContent, inPane(ids.b));
    check(where, /^[78] min left$/.test(left) && b.tone === "t-late", `8 minutes left: said, in red (${left} ${b.tone})`);
    check(where, await page.evaluate((s) => document.querySelector(`${s} a.tbtn`).classList.contains("primary"), inPane(ids.b)), "its link the one thing to do first");
    const fit2 = await page.evaluate(FIT, `${PANE} .tcard.k-bcard`);
    check(where, fit2.n === 2 && !fit2.over && !fit2.out && !fit2.tall, `everything in the card and the screen, no button a word a line (${JSON.stringify(fit2)})`);
    const colors = await page.evaluate((s) => ({ title: getComputedStyle(document.querySelector(`${s} .tcard-title`)).color, note: getComputedStyle(document.querySelector(`${s} .tcard-text`)).color }), inPane(ids.b));
    check(where, dark ? lum(colors.title) > 0.4 && lum(colors.note) > 0.3 : lum(colors.title) < 0.15 && lum(colors.note) < 0.2,
          `its words in the theme's own (${colors.title}, ${colors.note})`);
    await page.screenshot({ path: path.join(SHOTS, `${layout}-${dark ? "dark" : "light"}-pane.png`) });
    shapes[where] = { home: shape, pane: pane.cards };
    if (!dark) { await toHome(); continue; }

    // A link: its page in a new tab, the task stays.
    const [tab] = await Promise.all([ctx.waitForEvent("page", { timeout: 5000 }).catch(() => null),
      page.evaluate((s) => document.querySelector(`${s} a.tbtn`).click(), inPane(ids.b))]);
    check(where, !!tab && tab.url() === "https://x.com/dhh/status/456", `Open post: the post in a new tab (${tab && tab.url()})`);
    if (tab) await tab.close();
    check(where, (await paneCards()).includes(ids.b), "and the task stays");

    // A button: its tick and words, gone; Undo; nothing sent.
    check(where, await tap(inPane(ids.b), "Replied"), "Replied tapped");
    check(where, await until(page, (s) => { const x = document.querySelector(`${s} .tcard-complete`); return !!x && /Replied/.test(x.textContent); }, inPane(ids.b), 2000),
          "its card ticks, Replied");
    check(where, await until(page, (s) => !document.querySelector(s), inPane(ids.b)), "then it's off his board");
    check(where, await until(page, (id) => JSON.stringify([...document.querySelectorAll(".board-pane .tcard.k-bcard")].filter((c) => c.offsetParent).map((c) => c.dataset.card)) === JSON.stringify([id]), ids.a),
      "the other one left there");
    const next = (await page.evaluate(SHAPE, PANE)).cards[0] || {};
    check(where, next.title === "Reply: @levelsio's AI-reply spam list" && next.note === "45 min old, 46 replies; worth it until 10:12"
      && await page.evaluate((s) => !!document.querySelector(`${s} .tcard-text strong`), inPane(ids.a)), `its title, its note, its **bold** drawn (${JSON.stringify(next)})`);
    check(where, JSON.stringify(next.links) === JSON.stringify([["Open post", POST]]) && JSON.stringify(next.buttons) === JSON.stringify(["Replied", "Skipped"]), "its link, then its buttons");
    const left2 = await page.evaluate((s) => document.querySelector(`${s} .tpill`).textContent, inPane(ids.a));
    check(where, /^4[345] min left$/.test(left2) && next.tone === "t-quiet", `45 left: said, quiet (${left2} ${next.tone})`);
    // (For the eye: the tick, held on the card in sight, as boardsPress draws it.)
    await page.evaluate((s) => { window.__draw = BoardPane.prototype.draw; BoardPane.prototype.draw = function () {}; const c = document.querySelector(s); c.classList.add("completing");
      c.append(h("div", { class: "tcard-complete" }, h("span", { class: "tick" }, glyph("check")), h("b", {}, "Skipped"))); }, inPane(ids.a));
    await page.screenshot({ path: path.join(SHOTS, `${layout}-pressed.png`), animations: "disabled" });
    await page.evaluate((s) => { BoardPane.prototype.draw = window.__draw; const c = document.querySelector(s); c.classList.remove("completing"); c.querySelector(".tcard-complete").remove(); boardPanesDraw(); }, inPane(ids.a));
    check(where, /Replied: sent to Fireship/.test(await page.evaluate(() => (document.querySelector(".undo-toast") || {}).textContent || "")), "Undo, saying what goes where");
    check(where, await until(page, () => (document.querySelector(".head-board .tab-count") || {}).textContent === "1" && todayCount(app.view, "agents") === 2),
      `counted one less: his Board 1, the Agents tab 2 (${await page.evaluate(() => [(document.querySelector(".head-board") || {}).textContent, todayCount(app.view, "agents")])})`);
    await page.screenshot({ path: path.join(SHOTS, `${layout}-undo.png`), animations: "disabled" });
    await page.evaluate(() => document.querySelector(".undo-toast .text-btn").click());
    check(where, await until(page, (s) => !!document.querySelector(s) && !document.querySelector(`${s} .tcard-complete`), inPane(ids.b)), "Undo: back, as it was");
    check(where, await until(page, (ids) => JSON.stringify([...document.querySelectorAll(".board-pane .tcard.k-bcard")].filter((c) => c.offsetParent).map((c) => c.dataset.card)) === JSON.stringify(ids),
      [ids.b, ids.a]), "in its place, before the other");
    await sleep(4200);
    check(where, sentNow().length === 0 && openIds().includes(ids.b), "and nothing was sent");

    // Again, for good: after Undo's moment, its message to the agent; the task done.
    await tap(inPane(ids.b), "Replied");
    await until(page, (s) => !document.querySelector(s), inPane(ids.b));
    await sentBy(1);
    const s1 = sentNow();
    check(where, s1.length === 1 && JSON.stringify(s1[0]) === JSON.stringify(["send", "fireship-fireship", "Replied to https://x.com/dhh/status/456", "--no-wait"]),
          `its message to Fireship, as amarchy send (${JSON.stringify(s1)}; presses: ${presses.join(", ")}; toasts: ${await page.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" | "))})`);
    check(where, !openIds().includes(ids.b), "the task done on the host");
    await sleep(1500);
    check(where, !(await paneCards()).includes(ids.b), "and it stays off his board");
    // The home: its line gone too; Fireship's Board, 1.
    await toHome();
    check(where, await until(page, ({ w, want }) => JSON.stringify([...document.querySelectorAll(`${w} .tcard.k-waiting`)].map((c) => c.dataset.card)) === JSON.stringify(want), { w: W, want: [ids.c, ids.a] })
      && await page.evaluate((r) => /^Board ?1$/.test(((document.querySelector(`${r} .agent-board`) || {}).textContent || "").replace(/\s+/g, " ").trim()), ROW("fireship-fireship")),
      `the home: its line gone, Fireship's Board 1 (${await lines()})`);

    // #/b/fireship-fireship, his board in the home's place: the keys press a
    // card's buttons (1, 2…), the keys then on the card in its place. Leaving
    // the app sends it at once.
    const d = cli("task", "add", "--agent", "fireship-fireship", "--title", "Reply: gone soon", "--button", "Replied=Replied to d").out;
    check(where, await until(page, (s) => !!document.querySelector(s), LINE(d)), "a new one from the CLI: its line in a moment");
    await page.evaluate(() => go("#/b/fireship-fireship"));
    check(where, await until(page, (ids) => boardsUI.open === "fireship-fireship" && ids.every((id) => !!document.querySelector(`.ui-kanban .ui-kanban-col[data-col="For you"] .tcard[data-card="${id}"]`)), [ids.a, d]),
      "#/b/fireship-fireship: his board, both in For you");
    await page.evaluate((s) => boardFocus(document.querySelector(`${s} > .today-go`)), onBoard(ids.a));
    await page.keyboard.press("2");
    check(where, await until(page, () => /Skipped: sent to Fireship/.test((document.querySelector(".undo-toast") || {}).textContent || "")), "2: its second button, Skipped");
    const keyed = await page.evaluate(() => { const a = document.activeElement; const c = a.closest(".tcard"); return { head: a.matches(".tcard > .today-go"), card: c ? c.dataset.card || c.dataset.id || "" : "" }; });
    check(where, keyed.head && keyed.card !== ids.a, `the keys on the card in its place, not on one of its buttons (Enter again would press it) (${JSON.stringify(keyed)})`);
    await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    check(where, await sentBy(2, 2000), "the app left: sent at once, not after Undo's moment");
    check(where, sentNow()[1] && sentNow()[1][2] === `Skipped ${POST}`, "its message: the agent's own");
    await page.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event("visibilitychange")); });

    // Taken down by its agent while Undo was up: nothing sent, said so, not back.
    await tap(onBoard(d), "Replied");
    await sleep(800);
    check(where, cli("task", "done", d).rc === 0, "its agent takes it down meanwhile");
    check(where, await until(page, () => /gone/.test([...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" "))), "the press: said it's gone");
    await sleep(800);
    check(where, await page.evaluate((s) => !document.querySelector(s), onBoard(d)) && sentNow().length === 2, "not back, nothing sent");
    await page.evaluate(() => boardsClose());
    check(where, await until(page, () => !boardsUI.open && !document.querySelector(".ui-kanban") && !!document.querySelector(".today-home-agents")), "Back: the home");

    // Past its time: its line says so, the last minute in red; then gone.
    const timeTo = (id, until) => page.evaluate(({ id, until }) => {
      const at = Date.now() / 1000 + until;
      for (const b of app.view.today.boards) for (const t of b.cards) if (t.id === id) t.until = at;
      for (const g of boardsUI.got.values()) for (const t of g.board.cards || []) if (t.id === id) t.until = at;
      todayRedraw();
    }, { id, until });
    await timeTo(ids.c, 30);
    check(where, await until(page, (s) => { const p = document.querySelector(`${s} .tpill`); return !!p && p.textContent === "Under a minute" && p.classList.contains("t-late"); }, LINE(ids.c)),
          "under a minute left: said on its line, in red");
    await timeTo(ids.c, -1);
    check(where, await until(page, (s) => !document.querySelector(s), LINE(ids.c)), "past its time: gone");
    check(where, await until(page, () => !document.querySelector(".today-home-agents .today-waiting") && !document.querySelector(".today-home-agents .agent-board")
      && [...document.querySelectorAll(".today-home-agents .home-agents .tcard[data-id]")].map((c) => c.dataset.id).join() === "jaken-jaken,fireship-fireship"
      && !document.querySelector('.board-switch [data-tab="agents"] .tab-count')),
      `nothing left: no Waiting on you, no Board on a row, the Agents tab no count; your agents' rows as they were (${JSON.stringify(await tabs())})`);
    await page.screenshot({ path: path.join(SHOTS, `${layout}-none.png`) });
    await page.reload();
    await until(page, () => typeof app !== "undefined" && app.view && boardOn());
    await until(page, (s) => !!document.querySelector(s), LINE(ids.c));

    // Its line: Jaken's chat, his board beside it; Open there, his board
    // whole (#/b/jaken-jaken), the task in For you; Back, his chat again.
    await page.click(`${LINE(ids.c)} .tcard-head`);
    check(where, await beside("jaken-jaken") && await page.evaluate((s) => !!document.querySelector(s), inPane(ids.c)), "its line: Jaken's chat, the task on his board beside it");
    await page.click(`${PANE} .tsec[data-board="jaken-jaken"] .bpane-open`);
    check(where, await until(page, (id) => boardsUI.open === "jaken-jaken" && here() === "#/b/jaken-jaken"
      && (document.querySelector(`.ui-kanban .tcard[data-card="${id}"]`) || { closest: () => ({ dataset: {} }) }).closest(".ui-kanban-col").dataset.col === "For you", ids.c),
      "Open: his board (#/b/jaken-jaken), the card there, in For you");
    check(where, await page.evaluate(() => (document.querySelector(".board-today .ui-page-title") || {}).textContent === "Jaken"
      && [...document.querySelectorAll(".ui-kanban-col")].map((c) => c.dataset.col).join() === "For you,Done"), "Jaken's own board: For you, Done");
    await page.click(".ui-page-back");
    check(where, await until(page, () => !boardsUI.open && ![...document.querySelectorAll(".ui-kanban")].some((k) => k.offsetParent) && (app.desk ? desk.current : app.session && app.session.id) === "jaken-jaken"),
      `Back: his chat again (${await page.evaluate(() => here())})`);
    check(where, await toHome() && await until(page, (r) => !!document.querySelector(r), ROW("jaken-jaken")), "the home again, Jaken's row there");

    // The search finds it, among Cards.
    await page.evaluate(() => { board.search.value = "lease"; boardSearch("lease"); });
    check(where, await until(page, (s) => !!document.querySelector(s), found(ids.c)), "the search finds it");
    check(where, await page.evaluate(() => (document.querySelector(".today-found-tasks .tsec-title") || {}).textContent === "Cards"), "among Cards");
    await tap(found(ids.c), "Signed");
    check(where, await until(page, (s) => !document.querySelector(s) && !!document.querySelector(".undo-toast"), found(ids.c)), "pressed there: off what it found");
    await page.evaluate(() => { const u = document.querySelector(".undo-toast .text-btn"); if (u) u.click(); });
    check(where, await until(page, () => !!board.query && /“lease”/.test(document.querySelector(".board-today .today-summary").textContent)), "the search still up, not the home over it");
    check(where, await until(page, (s) => !!document.querySelector(s), found(ids.c)), "Undo: back in what it found");
    await page.evaluate(() => { board.search.value = ""; boardSearch(""); });

    // Projects: your project's chat, none of the tasks.
    await page.click('.board-switch [data-tab="projects"]');
    check(where, await until(page, () => board.tab === "projects" && !!document.querySelector('.today-home-projects .tcard[data-id="proj-a"]')
      && !document.querySelector(".today-home-agents") && !document.querySelector(".board-today .tcard.k-bcard, .board-today .tcard.k-waiting")),
      `Projects: proj-a's chat, none of the tasks (${await page.evaluate(() => [...document.querySelectorAll(".today-home-projects .tcard-title")].map((t) => t.textContent).join())})`);

    // #/tasks (an old notification, tapped): the home on Agents, the keys on your agents, from wherever.
    await page.evaluate(() => go("#/tasks"));
    check(where, await until(page, () => here() === "#/today" && !boardsUI.open && board.tab === "agents" && !!document.querySelector(".today-home-agents")
      && !document.querySelector(".today-home-projects") && !!document.querySelector('.board-switch [data-tab="agents"].on')),
      `#/tasks, from Projects: the home on Agents, its tab lit (${await page.evaluate(() => [here(), board.tab])})`);
    const keys = () => page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()}.${[...a.classList].join(".")}${a.dataset.tab ? `[${a.dataset.tab}]` : ""}` : ""; });
    check(where, await until(page, () => !!document.activeElement.closest(".today-home-agents")), `the keys on your agents (not on the tab tapped) (${await keys()})`);
    await page.evaluate(() => todayOpen(row("fireship-fireship")));
    await until(page, () => (app.desk ? desk.current : app.session && app.session.id) === "fireship-fireship");
    await page.evaluate(() => go("#/tasks"));
    check(where, await until(page, () => here() === "#/today" && !(app.desk ? desk.current : app.session) && !!document.querySelector(".today-home-agents")),
      "from an open chat too");

    // #/b/<agent> (a task's notification, amarchy task add --notify): its
    // agent's own board; a button pressed there.
    const f = cli("task", "add", "--agent", "fireship-fireship", "--title", "Reply: from a notification", "--button", "Seen=Saw it", "--notify");
    check(where, f.rc === 0 && /^[0-9a-f]{6}$/.test(f.out) && /the task is up, but not on your phones/.test(f.err),
      `--notify with no phone to tell: the task up all the same, and said so (${f.out} ${f.err})`);
    await until(page, (s) => !!document.querySelector(s), LINE(f.out));
    await page.evaluate(() => go("#/b/fireship-fireship"));
    check(where, await until(page, (id) => boardsUI.open === "fireship-fireship" && !!document.querySelector(`.ui-kanban .ui-kanban-col[data-col="For you"] .tcard[data-card="${id}"]`), f.out),
      "#/b/fireship-fireship: Fireship's board, the task in For you");
    const was0 = sentNow().length;
    await tap(onBoard(f.out), "Seen");
    check(where, await until(page, (s) => !document.querySelector(s) && !!document.querySelector(".undo-toast"), onBoard(f.out)), "Seen, on the board: it goes, Undo");
    check(where, await sentBy(was0 + 1) && sentNow()[was0][2] === "Saw it", "then its message to Fireship");
    await page.evaluate(() => boardsClose());
    await until(page, () => !boardsUI.open && !!document.querySelector(".today-home-agents"));

    // A new amarchy comes while Undo is up (a task pressed beside its agent's
    // chat, Board on its row): the page waits for it (the press goes), then
    // loads the new one.
    const e = cli("task", "add", "--agent", "fireship-fireship", "--title", "Reply: over an update", "--button", "Replied=Replied to e").out;
    await until(page, (s) => !!document.querySelector(`${s} .agent-board`), ROW("fireship-fireship"));
    await page.click(`${ROW("fireship-fireship")} .agent-board`);
    check(where, await beside("fireship-fireship") && await until(page, (s) => !!document.querySelector(s), inPane(e)), "Board on his row: his chat, the task beside it");
    const was = sentNow().length;
    await tap(inPane(e), "Replied");
    await until(page, () => !!document.querySelector(".undo-toast"));
    const loaded = page.waitForEvent("load", { timeout: 20000 }).then(() => true).catch(() => false);
    await page.evaluate(() => { window.__old = true; lastUse.at = 0; app.updateSince = Date.now() - 200000; updated(); });
    await sleep(600);
    check(where, await page.evaluate(() => window.__old === true && !!document.querySelector(".undo-toast")), "an update: the page waits while Undo is up");
    check(where, await sentBy(was + 1) && sentNow()[was][2] === "Replied to e", "the press goes");
    check(where, await loaded, "then the new page loads");
    await until(page, () => typeof app !== "undefined" && app.view && boardOn());
    check(where, !(await page.evaluate(() => window.__old)) && !openIds().includes(e), "the new one, and the task done");
  }
  check(layout, !errors.length, `no page errors (${errors.join("; ")})`);
  await ctx.close();
}

(async () => {
  const pw = loadPlaywright();
  HOME = homes.home("agent-tasks");
  const port = await freePort();
  const server = await startServer(port, HOME);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    for (const layout of ONLY ? [ONLY] : ["phone", "wide"]) await run(browser, `http://127.0.0.1:${port}/#/today`, layout);      // (the home: the bare address is New chat)
    if (!ONLY) for (const tone of ["dark", "light"]) {
      const p = shapes[`phone ${tone}`], w = shapes[`wide ${tone}`];
      const strip = (shape) => JSON.stringify(shape || null);
      check(`phone = wide (${tone})`, !!p && strip(p) === strip(w), `the same rows, lines, cards, words and buttons (${strip(p) === strip(w) ? "" : `${strip(p)} vs ${strip(w)}`})`);
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
