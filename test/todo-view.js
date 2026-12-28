// Todo, the home's third tab, in a browser, against a real app server and
// the real CLI: what you have to do, a line each. An agent's task (amarchy
// task add), a board of cards that go through steps (one line, however many
// wait, that opens it), and your commitments due (the loops file). Each has
// Done, or Open, and Work with <agent>; no card has buttons of its own there.
// The tab counts the lines for now; under them Later, open, and Waiting on
// others and Someday, folded. None of it is on Agents: no dot, no count, for a card.
// A tap on a line opens it (its note, its links, its board) and sends
// nothing. Done: off, with Undo; Undo and nothing was sent; else its agent is
// told and the card is done, or your assistant ticks the commitment off.
// Work with: a box in the line, the keys in it (kept as you write, whatever
// comes meanwhile; above a phone's keyboard). Sent: its agent has "Let's work
// on: <the line>" and what you said, you stay on Todo and the line says so,
// still there; refused, your words are back. Sent empty: that agent's chat. A task beside its agent's own buttons (#/b/<agent>): they
// tick, go, Undo, send; leaving the app sends at once; one its agent took
// down says so. The search finds a task, among Cards. #/tasks (a card's
// notification) is the home on Todo, from anywhere. Looking at Todo clears
// that notification (told to the server once). The keys: Tab goes round the
// three tabs, 1 and 2 press a line's buttons. An update waits for an Undo.
// On the phone and wide, dark and light, the same lines; with screenshots.
//
//   node test/todo-view.js          both layouts
//   node test/todo-view.js phone    one layout (phone | wide)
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
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "todo-view-"));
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
open(home + "/loops.md", "w").close()
am.main(["today", "--loops", home + "/loops.md"])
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

// A page that's killed doesn't say it left the chat it had open: that chat
// counts as looked at for this long more (bin/amarchy APP_SEEN, 15 s).
const LEFT = 16000;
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
// A card's notification sent, as if a phone had taken it (none here).
const notified = () => spawnSync("python3", ["-c", `
import importlib.machinery, importlib.util, sys
loader = importlib.machinery.SourceFileLoader("amarchy_told", sys.argv[1]); am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader)); loader.exec_module(am)
print(am.tell_once(am.TODO_TOLD))`, BIN], { encoding: "utf8", env: { ...process.env, HOME, XDG_STATE_HOME: `${HOME}/state`, XDG_CONFIG_HOME: `${HOME}/config`, AMARCHY_WORK: `${HOME}/Work`, PYTHONDONTWRITEBYTECODE: "1" } }).stdout.trim();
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

// Todo as it's drawn, for the phone and wide to be compared.
const SHAPE = () => {
  const text = (el) => (el ? el.textContent.trim() : "");
  return {
    tabs: [...document.querySelectorAll(".board-switch .control")].map((t) => [t.dataset.tab, t.classList.contains("on"), t.textContent.trim()]),
    sections: [...document.querySelectorAll(".today-home-todo .tsec")].map((s) => [text(s.querySelector(".tsec-title")), text(s.querySelector(".tsec-count")), s.tagName === "DETAILS" ? s.open : null]),
    rows: [...document.querySelectorAll(".today-home-todo .today-todo-now .tcard")].map((c) => ({ key: c.dataset.todo, title: text(c.querySelector(".tcard-what")), when: text(c.querySelector(".tcard-meta")),
      face: !!c.querySelector(".tcard-head .avatar"), buttons: [...c.querySelectorAll(".tcard-actions .tbtn")].map((b) => `${b.textContent.trim()}${b.classList.contains("primary") ? "*" : ""}`) })),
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

const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
// Your commitments: one due, one to follow up on, one later, one waiting, one someday.
const LOOPS = (bill) => `# Open loops

- [ ] ${day(0)} · ${bill} · nudge ${day(0).slice(5)}
- [ ] waiting · Telnyx · the account review · since ${day(-9).slice(5)} · chase ${day(-1).slice(5)}
- [ ] ${day(20)} · Renew the passport · the old one and two photos · nudge ${day(15).slice(5)}
- [ ] waiting · The gym · an answer to the complaint · since ${day(-3).slice(5)} · chase ${day(6).slice(5)}
- [ ] someday · Learn to sail
`;
// Fireship's posts: a board whose cards go through steps, two for you.
function freshPosts() {
  const errs = [];
  const run = (...args) => { const r = cli(...args); if (r.rc) errs.push(`${args.slice(0, 3).join(" ")}: ${r.err}`); };
  run("board", "set", "posts", "--agent", "fireship-fireship", "--title", "Posts", "--column", "For review", "--yours",
    "--button", "Approve", "--to", "Ready to post", "--column", "Ready to post", "--column", "Posted", "--done");
  for (const [k, t] of [["p1", "Agents that never sleep"], ["p2", "Why a board beats a chat"]]) run("board", "card", "posts", "--agent", "fireship-fireship", "--key", k, "--title", t, "--column", "For review");
  return errs;
}

async function run(browser, base, layout) {
  console.log(`\n${layout}`);
  const ctx = await browser.newContext({ ...LAYOUTS[layout], extraHTTPHeaders: { "Tailscale-User-Login": "tester@test" } });
  await ctx.addInitScript(() => { try { localStorage.setItem("tour", "1"); localStorage.setItem("amarchy-push", "no"); } catch (e) { /* no storage yet */ } });
  await ctx.route("https://x.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>X</title>a post" }));
  await ctx.route("https://example.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "a pdf" }));
  const page = await ctx.newPage();
  const errors = [], presses = [], seen = [], said = [];
  let refuse = false;               // his messages don't get there
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", async (r) => { if (/\/api\/(boards\/(done|press)|today\/loop)$/.test(r.url())) presses.push(`${r.url().split("/api/")[1]} ${r.status()} ${await r.text().catch(() => "")}`); });
  page.on("request", (r) => { if (r.url().endsWith("/api/boards/seen")) seen.push(Date.now()); });
  await page.route("**/api/session/*/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream", body: "retry: 600000\n\n" }));
  // Your messages to an agent: written down here, no Claude started.
  await page.route("**/api/session/*/send", (r) => { if (refuse) return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Not now" }) });
    said.push([decodeURIComponent(r.request().url().split("/api/session/")[1].split("/")[0]), (r.request().postDataJSON() || {}).text]); return r.fulfill({ status: 200, contentType: "application/json", body: "{}" }); });

  const NOW = ".today-home-todo .today-todo-now";
  const keyOf = (id, who = "fireship-fireship") => `c:${who}|${id}`;
  const line = (key) => `.today-home-todo .tcard[data-todo="${key}"]`;
  const onBoard = (id) => `.board-today .ui-kanban .tcard.k-bcard[data-card="${id}"]`;
  const found = (id) => `.board-today .today-found-tasks .tcard.k-bcard[data-card="${id}"]`;
  const has = (sel, on = true, ms) => until(page, ({ sel, on }) => !!document.querySelector(sel) === on, { sel, on }, ms);
  const shape = () => page.evaluate(SHAPE);
  const titles = async () => (await shape()).rows.map((r) => r.title);
  const count = (tab) => page.evaluate((tab) => (document.querySelector(`.board-switch [data-tab="${tab}"] .tab-count`) || { textContent: "" }).textContent, tab);
  const countIs = (tab, n) => until(page, ({ tab, n }) => (document.querySelector(`.board-switch [data-tab="${tab}"] .tab-count`) || { textContent: "" }).textContent === n, { tab, n });
  const known = (id) => until(page, (id) => !!app.view && app.view.today.boards.some((b) => b.cards.some((c) => c.id === id)), id);
  const tap = (sel, label) => page.evaluate(({ sel, label }) => {
    const b = [...document.querySelectorAll(`${sel} .tbtn`)].find((x) => x.textContent.trim() === label);
    if (b) b.click();
    return !!b;
  }, { sel, label });
  const undo = () => page.evaluate(() => { const u = document.querySelector(".undo-toast .text-btn"); if (u) u.click(); return !!u; });
  const toastIs = (re) => until(page, (re) => new RegExp(re).test((document.querySelector(".undo-toast") || {}).textContent || ""), re);
  const chatOpen = (who) => until(page, (who) => (app.desk ? desk.current : app.session && app.session.id) === who, who);
  const toTodo = async () => { await page.evaluate(() => go("#/tasks")); return has(".today-home-todo"); };
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, `${layout}-${name}.png`), animations: "disabled" });

  for (const theme of ["tokyo-night", "catppuccin-latte"]) {
    const dark = theme === "tokyo-night";
    const bill = dark ? "Pay the card statement" : "Pay the light bill";      // (one you've done stays off: another, the second time)
    const tone = dark ? "dark" : "light", where = `${layout} ${tone}`;
    fs.writeFileSync(path.join(HOME, "sent.jsonl"), "");
    fs.writeFileSync(path.join(HOME, "loops.md"), LOOPS(bill));
    const posts = freshPosts();
    const ids = freshTasks();
    check(where, !posts.length && !ids.errs.length && [ids.a, ids.b, ids.c].every((x) => /^[0-9a-f]{6}$/.test(x)), `the CLI put up a board and three tasks (${JSON.stringify([posts, ids])})`);
    check(where, (await look(page, base, theme)) === 200, `the app wears ${theme}`);

    // Agents: nothing of it there. The tab says how many.
    await page.click('.board-switch [data-tab="agents"]');
    check(where, await until(page, () => board.tab === "agents" && document.querySelectorAll(".today-home-agents .home-agents .tcard[data-id]").length === 2) && await countIs("todo", "6"),
      `Todo 6: three tasks, a board, two commitments (${await count("todo")})`);
    check(where, await page.evaluate(() => !document.querySelector(".today-home-agents .ui-news, .today-home-agents .k-todo, .today-home-agents .k-bcard")) && await count("agents") === "" && await count("projects") === "1",
      `Agents: no dot, no count for a card; Projects 1 (${await count("agents")}, ${await count("projects")})`);

    // The tab: its lines, in order, each with its two buttons.
    await page.click('.board-switch [data-tab="todo"]');
    check(where, await has(`${NOW} .tcard`), "the tab opens on what's for now");
    const s = await shape();
    shapes[where] = { tabs: s.tabs, sections: s.sections, rows: s.rows.map((r) => ({ ...r, key: "", when: r.when.replace(/\d+ min/, "n min") })) };
    check(where, JSON.stringify(s.tabs) === JSON.stringify([["agents", false, "Agents"], ["projects", false, "Projects1"], ["todo", true, "Todo6"]]), `Agents | Projects | Todo (${JSON.stringify(s.tabs)})`);
    const F = ["Done", "Work with Fireship"], J = ["Done", "Work with Jaken"];
    const want = [["Follow up with Telnyx: the account review", ["Done", "Work with Jaken*"]], ["Reply: @dhh on Omarchy 3's tiling", F], ["Reply: @levelsio's AI-reply spam list", F],
      [bill, J], ["Posts: 2 for review", ["Open", "Work with Fireship"]], ["Sign: the lease renewal", J]];
    check(where, JSON.stringify(s.rows.map((r) => [r.title, r.buttons])) === JSON.stringify(want), `the late one first, then by time, then the oldest; Done and Work with, the first one lit; the board one line, Open (${JSON.stringify(s.rows.map((r) => [r.title, r.buttons]))})`);
    check(where, s.rows.every((r) => r.face), "each with its agent's face");
    check(where, s.rows[0].when === "asked 9 days ago" && /^[78] min left$/.test(s.rows[1].when) && /^4[345] min left$/.test(s.rows[2].when) && s.rows[3].when === "today" && !s.rows[4].when && !s.rows[5].when,
      `when, for the ones that have one (${s.rows.map((r) => r.when).join(" | ")})`);
    check(where, JSON.stringify(s.sections) === JSON.stringify([["Now", "6", null], ["Later", "1", true], ["Waiting on others", "1", false], ["Someday", "1", false]]), `under them: Later, open; Waiting on others and Someday, folded (${JSON.stringify(s.sections)})`);
    const fit = await page.evaluate(FIT, `${NOW} .tcard`);
    check(where, fit.n === 6 && !fit.over && !fit.out && !fit.tall, `everything in its line and the screen (${JSON.stringify(fit)})`);
    const color = await page.evaluate((s) => getComputedStyle(document.querySelector(`${s} .tcard-what`)).color, NOW);
    check(where, dark ? lum(color) > 0.4 : lum(color) < 0.15, `its words in the theme's own (${color})`);
    await shot(`${tone}-todo`);

    // A tap on a line: open, to read; nothing sent.
    await page.click(`${line(keyOf(ids.a))} .tcard-head`);
    check(where, await has(`${line(keyOf(ids.a))} .tcard-text strong`), "a tap opens a line: its note, its **bold**");
    check(where, await page.evaluate((s) => [...document.querySelectorAll(`${s} .todo-more > *`)].map((x) => x.textContent.trim()).join(), line(keyOf(ids.a))) === "Open post,Open its board", "its link, and its board");
    const fit2 = await page.evaluate(FIT, `${NOW} .tcard`);
    check(where, !fit2.over && !fit2.out && !fit2.tall, `it fits, open (${JSON.stringify(fit2)})`);
    await shot(`${tone}-open`);
    if (!dark) { await page.click(`${line(keyOf(ids.a))} .tcard-head`); check(where, await has(`${line(keyOf(ids.a))} .tcard-text`, false) && !said.length && !sentNow().length, "again: shut; nothing sent"); continue; }
    const [tab] = await Promise.all([ctx.waitForEvent("page", { timeout: 5000 }).catch(() => null), page.evaluate((s) => document.querySelector(`${s} .todo-more a`).click(), line(keyOf(ids.a)))]);
    check(where, !!tab && tab.url() === POST, `Open post: a new tab (${tab && tab.url()})`);
    if (tab) await tab.close();
    // A link to one of the app's own chats: that chat, in place, no new tab.
    let tabs = 0; const opened = () => { tabs += 1; }; ctx.on("page", opened);
    const went = await page.evaluate(() => { const id = app.view.sessions[0].id; openLink(`${location.origin}/#/s/${encodeURIComponent(id)}`); return id; });
    check(where, await until(page, (id) => location.hash === `#/s/${encodeURIComponent(id)}` && !!document.querySelector(".chat-conv"), went) && !tabs, "a link to a chat of the app's own opens it in place");
    ctx.off("page", opened);
    await page.goBack();
    check(where, await has(`${line(keyOf(ids.a))} .tcard-text`), "and back is Todo, as it was");
    // The bar in one row on the narrowest phone, every tab with two digits.
    if (layout === "phone") {
      const size = page.viewportSize();
      await page.setViewportSize({ width: 360, height: size.height });
      const bar = await page.evaluate(() => {
        const tabs = [...document.querySelectorAll(".board-head-in .ui-tabs .control")];
        const kept = tabs.map((t) => t.innerHTML);
        for (const t of tabs) { let n = t.querySelector(".tab-count"); if (!n) t.append(n = Object.assign(document.createElement("span"), { className: "tab-count" })); n.textContent = "14"; }
        const top = (e) => Math.round(e.getBoundingClientRect().top);
        const r = { tops: [...tabs, document.querySelector(".board-new-btn")].map(top), cut: tabs.some((t) => t.scrollWidth > t.clientWidth + 1) };
        tabs.forEach((t, i) => { t.innerHTML = kept[i]; });
        return r;
      });
      check(where, new Set(bar.tops).size === 1 && !bar.cut, `three tabs with two digits and the +: one row at 360 (${JSON.stringify(bar)})`);
      await page.setViewportSize(size);
    }
    await page.click(`${line(keyOf(ids.a))} .tcard-head`);
    check(where, await has(`${line(keyOf(ids.a))} .tcard-text`, false), "a tap again shuts it");

    // Done, and Undo: back, nothing sent.
    check(where, await tap(line(keyOf(ids.b)), "Done") && await has(line(keyOf(ids.b)), false, 2000) && await countIs("todo", "5"), "Done: off at once, one less");
    check(where, await toastIs("^Done: Reply: @dhh"), "Undo, saying which");
    await shot("undo");
    await undo();
    check(where, await has(line(keyOf(ids.b))) && await countIs("todo", "6"), "Undo: back");
    await sleep(4500);
    check(where, !sentNow().length && openIds().includes(ids.b), "and nothing was sent");
    // Done, for good.
    await tap(line(keyOf(ids.b)), "Done");
    await sentBy(1);
    const s1 = sentNow()[0] || [];
    check(where, s1[1] === "fireship-fireship" && /^Done: “Reply: @dhh on Omarchy 3's tiling” \(board fireship-fireship, card [0-9a-f]{6}\)/.test(s1[2] || ""), `its agent told (${JSON.stringify(s1)}; ${presses.join(", ")})`);
    check(where, !openIds().includes(ids.b), "the card done on the host");
    await sleep(1500);
    check(where, await has(line(keyOf(ids.b)), false) && await count("todo") === "5", "and it stays off");

    // A commitment done: your assistant told to tick it off. Leaving the app sends at once.
    const pay = await page.evaluate(() => (todoNow(app.view).find((x) => x.title === "Pay the card statement") || {}).key);
    await tap(line(pay), "Done");
    await sleep(200);
    await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    check(where, await sentBy(2, 3000), "the app left: sent at once, not after Undo's moment");
    await page.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event("visibilitychange")); });
    const s2 = sentNow()[1] || [];
    check(where, s2[1] === "jaken-jaken" && /^Loop done: .*Pay the card statement/.test(s2[2] || ""), `your assistant told (${JSON.stringify(s2)})`);
    check(where, await has(line(pay), false) && await countIs("todo", "4"), "off the list");

    // Work with: a box in the line, the keys in it, at once (a phone opens its keyboard only then).
    const A = line(keyOf(ids.a)), SAYBOX = `${A} .bbox textarea`, SAY = "Let's work on: Reply: @levelsio's AI-reply spam list";
    const keysIn = (sel = SAYBOX) => page.evaluate((s) => !!document.querySelector(s) && document.activeElement === document.querySelector(s), sel);
    const inChat = () => page.evaluate(() => (app.desk ? desk.current : app.session && app.session.id) || "");
    const lit = () => page.evaluate(() => [...document.querySelectorAll(".today-home-todo .todo-btns .tbtn.primary")].map((b) => b.closest(".tcard").dataset.todo));
    const now1 = await page.evaluate((s) => { [...document.querySelectorAll(`${s} .tbtn`)].find((b) => b.textContent === "Work with Fireship").click();
      return document.activeElement === document.querySelector(`${s} .bbox textarea`); }, A);
    check(where, now1, "Work with Fireship: a box in the line, the keys in it from the tap itself");
    check(where, !(await inChat()) && !said.length, "no chat opened, nothing sent");
    const placed = await page.evaluate((s) => { const c = document.querySelector(s), r = (e) => e.getBoundingClientRect(), box = r(c.querySelector(".bbox")), btns = r(c.querySelector(".todo-btns")), f = c.querySelector("textarea");
      return { under: box.top >= btns.bottom - 1, inside: box.left >= r(c).left && box.right <= r(c).right, hint: f.placeholder, tall: Math.round(box.height), one: f.scrollHeight <= f.clientHeight + 2 }; }, A);
    check(where, placed.under && placed.inside && placed.tall < 60 && placed.one && placed.hint === "Tell Fireship, or just send", `under its buttons, one line (${JSON.stringify(placed)})`);
    await page.click(`${A} .bbox`, { position: { x: 3, y: 3 } });
    check(where, await has(`${A} .tcard-text`, false, 400), "a tap by its edge doesn't open the line");
    await page.click(SAYBOX);
    // Written while the page draws itself again: the keys, the words and the caret stay.
    await page.keyboard.type("cancel it");
    await page.evaluate(() => { document.activeElement.setSelectionRange(6, 6); window.fieldWas = document.activeElement; window.lostKeys = 0; window.fieldWas.addEventListener("blur", () => { window.lostKeys++; }); });
    await page.evaluate(() => { for (let i = 0; i < 3; i++) todayRedraw(); });
    const kept1 = await page.evaluate((s) => { const f = document.querySelector(s); return { same: f === window.fieldWas, keys: document.activeElement === f, lost: window.lostKeys, at: f.selectionStart, v: f.value }; }, SAYBOX);
    check(where, kept1.same && kept1.keys && !kept1.lost && kept1.at === 6 && kept1.v === "cancel it", `drawn again under you: the keys never leave it (${JSON.stringify(kept1)})`);
    // Its line changed, and one more came: the box in the new one, as it was.
    const came = cli("task", "add", "--agent", "fireship-fireship", "--title", "Reply: came while you wrote").out;
    await known(came);
    check(where, await has(line(keyOf(came))) && await keysIn(), "another line came: still writing in it");
    const kept2 = await page.evaluate((s) => { const f = document.querySelector(s); return [f.value, f.selectionStart]; }, SAYBOX);
    check(where, kept2.join() === "cancel it,6", `its words and the caret there (${kept2.join()})`);
    await shot("write");
    if (layout === "phone") {      // the keyboard up: the box above it
      const size = page.viewportSize();
      // The page's height stays, what's seen of it shrinks.
      await page.evaluate((h) => { Object.defineProperty(window, "innerHeight", { value: h, configurable: true, writable: true }); }, size.height);
      await page.setViewportSize({ width: size.width, height: 330 });
      await sleep(250);
      const seenIt = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: window.visualViewport.height }; }, SAYBOX);
      check(where, seenIt.top >= 0 && seenIt.bottom <= seenIt.h, `a keyboard up: the box in sight (${JSON.stringify(seenIt)})`);
      await page.setViewportSize(size);
      await until(page, () => !document.body.classList.contains("keyboard-up"));
    }
    // Shut and opened: nothing sent. With words in it, the button keeps it.
    await tap(A, "Work with Fireship");
    check(where, await keysIn() && (await page.evaluate((s) => document.querySelector(s).value, SAYBOX)) === "cancel it", "the button again, words in it: still there");
    await page.press(SAYBOX, "Escape");
    check(where, await has(`${A} .bbox`, false) && await page.evaluate((s) => document.activeElement === document.querySelector(`${s} .tcard-head`), A), "Esc: shut, the keys on its line");
    await tap(A, "Work with Fireship");
    check(where, await has(`${A} .bbox`) && await tap(A, "Work with Fireship") && await has(`${A} .bbox`, false) && !said.length, "opened and shut with nothing in it: nothing sent");
    // It doesn't get there: your words back in the box.
    await tap(A, "Work with Fireship");
    refuse = true;
    await page.fill(SAYBOX, "cancel it, both of them");
    await page.click(`${A} .bbox .cbtn.send`);
    check(where, await until(page, (s) => (document.querySelector(s) || {}).value === "cancel it, both of them" && /Not now/.test((document.querySelector(".toast") || {}).textContent || ""), SAYBOX), "it didn't get there: your words back in the box, and why");
    refuse = false;
    said.length = 0;
    // Sent: the line and what you said, to its agent; you stay on Todo, on to the next line.
    const litWas = await lit();
    if (layout === "wide") { await page.focus(SAYBOX); await page.keyboard.press("Enter"); } else await page.click(`${A} .bbox .cbtn.send`);
    for (let i = 0; i < 30 && !said.length; i++) await sleep(100);
    check(where, JSON.stringify(said) === JSON.stringify([["fireship-fireship", `${SAY}\n\ncancel it, both of them`]]), `sent: the line, and what you said about it (${JSON.stringify(said)})`);
    check(where, !(await inChat()) && await page.evaluate(() => board.tab === "todo") && await has(`${A} .bbox`, false), "you stay on Todo, the box gone");
    check(where, await until(page, (s) => /Sent to Fireship/.test(document.querySelector(s).innerText) && [...document.querySelectorAll(`${s} .tbtn`)].map((b) => b.textContent).join() === "Done,Open chat", A), "the line says so: Done, Open chat");
    check(where, await until(page, () => /Sent to Fireship\s*Open chat/.test((document.querySelector(".toast.act") || {}).textContent || "")), "and a word of it, that opens the chat");
    const litNow = await lit();
    check(where, litWas.length === 1 && litNow.length === 1 && litNow[0] !== keyOf(ids.a), `the lit one is one you haven't told (${litWas} → ${litNow})`);
    await shot("sent");
    check(where, await tap(A, "Open chat") && await chatOpen("fireship-fireship"), "Open chat: his chat");
    check(where, await toTodo() && await has(A), "back on Todo: the line's still there, until it's done");
    // Sent with nothing in it: its chat, with that said.
    await page.evaluate(() => { todoUI.sent.clear(); todayRedraw(); });
    said.length = 0;
    await tap(A, "Work with Fireship");
    await page.click(`${A} .bbox .cbtn.send`);
    check(where, await chatOpen("fireship-fireship"), "sent with nothing written: his chat");
    for (let i = 0; i < 30 && !said.length; i++) await sleep(100);
    check(where, JSON.stringify(said) === JSON.stringify([["fireship-fireship", SAY]]), `"Let's work on" it, said there (${JSON.stringify(said)})`);
    await shot("work");
    check(where, await toTodo() && await has(A), "and the line's still there");
    cli("task", "done", came);
    check(where, await has(line(keyOf(came)), false), "(the one that came, done)");

    // The board's line: Open, its cards with their own buttons; Back, Todo.
    check(where, await tap(line("b:posts"), "Open") && await until(page, () => boardsUI.open === "posts" && here() === "#/b/posts" && document.querySelectorAll('.ui-kanban-col[data-col="For review"] .tcard').length === 2), "Open: the board, its two cards");
    await page.click(".ui-page-back");
    check(where, await until(page, () => !boardsUI.open && board.tab === "todo") && await has(line("b:posts")), "Back: Todo again");

    // Under them: Later, open: its line, the rest of what it says once it's opened.
    check(where, await until(page, () => [...document.querySelectorAll(".today-home-todo .today-todo-later .tcard-what")].some((t) => t.offsetParent && t.textContent === "Renew the passport")), "Later: its line, only what to do");
    const passport = ".today-home-todo .today-todo-later .tcard", more = () => page.evaluate((s) => (document.querySelector(`${s} .tcard-text`) || {}).textContent || "", passport);
    check(where, !(await more()), "not the rest of what it says");
    await page.click(`${passport} .tcard-head`);
    check(where, await until(page, (s) => ((document.querySelector(`${s} .tcard-text`) || {}).textContent || "").trim() === "the old one and two photos", passport), `opened: the rest (${await more()})`);
    await shot("later");
    await page.click(`${passport} .tcard-head`);
    await page.click(".today-home-todo .today-todo-later summary");
    const laterOpen = (want) => until(page, (w) => document.querySelector(".today-home-todo .today-todo-later").open === w && uiState.open.get("todo-later") === w, want);
    check(where, await laterOpen(false), "folded by you: it stays so");
    await page.click(".today-home-todo .today-todo-later summary");      // (kept for the next theme too)
    check(where, await laterOpen(true), "and open again");

    // The keys: Tab goes round.
    const at = () => page.evaluate(() => board.tab);
    const round = [];
    await page.evaluate(() => { document.activeElement.blur(); });
    for (const k of ["Tab", "Tab", "Tab", "Shift+Tab"]) { await page.keyboard.press(k); await sleep(150); round.push(await at()); }
    check(where, round.join() === "agents,projects,todo,projects", `Tab: Todo, Agents, Projects, Todo; Shift+Tab: back (${round.join()})`);

    // A card's notification: Todo, from Projects or a chat; told once you look.
    await page.evaluate(() => go("#/tasks"));
    check(where, await until(page, () => here() === "#/today" && board.tab === "todo" && !!document.querySelector(".today-home-todo")), `#/tasks, from Projects: Todo (${await at()})`);
    await page.evaluate(() => todayOpen(row("fireship-fireship")));
    await chatOpen("fireship-fireship");
    seen.length = 0;
    const d = cli("task", "add", "--agent", "fireship-fireship", "--title", "Reply: gone soon", "--button", "Replied=Replied to d").out;
    await known(d);
    check(where, notified() === "True" && notified() === "False", "its notification goes; a second one doesn't, until you look");
    const told = await until(page, () => app.view.today.told === true, null, 6000);
    check(where, told && !seen.length, `a card put up with a notification, you in a chat: told, not seen (${told}, ${seen.length})`);
    check(where, await toTodo() && await has(line(keyOf(d))), "#/tasks, from a chat: Todo, its line there");
    check(where, await until(page, () => app.view.today.told === false), "looked at: the notification is seen, the next may go");
    await sleep(3500);
    check(where, seen.length === 1, `said once (${seen.length})`);

    // Beside its agent's own buttons, on its board: a key presses one; its
    // agent took it down meanwhile: said, not back.
    await page.evaluate(() => go("#/b/fireship-fireship"));
    check(where, await has(onBoard(ids.a)) && await has(onBoard(d)), "#/b/fireship-fireship: his board, both there");
    await page.evaluate((s) => boardFocus(document.querySelector(`${s} > .today-go`)), onBoard(ids.a));
    await page.keyboard.press("2");
    check(where, await toastIs("Skipped: sent to Fireship"), "2: its second button, Skipped, with Undo");
    await sentBy(3);
    check(where, (sentNow()[2] || [])[2] === `Skipped ${POST}`, `its message: the agent's own (${JSON.stringify(sentNow()[2])})`);
    await tap(onBoard(d), "Replied");
    await sleep(800);
    check(where, cli("task", "done", d).rc === 0, "its agent takes the other down meanwhile");
    check(where, await until(page, () => /gone/.test([...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" "))), "the press: said it's gone");
    check(where, sentNow().length === 3, "nothing sent");
    await page.evaluate(() => boardsClose());

    // The search finds a card, among Cards; pressed there.
    await toTodo();
    await page.evaluate(() => { board.search.value = "lease"; boardSearch("lease"); });
    check(where, await has(found(ids.c)) && await page.evaluate(() => (document.querySelector(".today-found-tasks .tsec-title") || {}).textContent === "Cards"), "the search finds it, among Cards");
    await tap(found(ids.c), "Signed");
    check(where, await has(found(ids.c), false), "pressed there: off what it found");
    await undo();
    check(where, await has(found(ids.c)), "Undo: back in what it found");
    await page.evaluate(() => { board.search.value = ""; boardSearch(""); });

    // Past its time: gone.
    await has(line(keyOf(ids.c, "jaken-jaken")));
    const setTime = (left) => page.evaluate(({ id, left }) => {
      const at = Date.now() / 1000 + left;
      for (const b of app.view.today.boards) for (const t of b.cards) if (t.id === id) t.until = at;
      for (const g of boardsUI.got.values()) for (const t of g.board.cards || []) if (t.id === id) t.until = at;
      todayRedraw();
    }, { id: ids.c, left });
    // (Said again if the host's list came over it meanwhile.)
    const timeTo = async (left, seen, arg) => { for (let i = 0; i < 6; i++) { await setTime(left); if (await until(page, seen, arg, 1500)) return true; } return false; };
    check(where, await timeTo(30, (s) => { const m = document.querySelector(`${s} .tcard-meta`); return !!m && m.textContent === "Under a minute"; }, line(keyOf(ids.c, "jaken-jaken"))), "under a minute left: said");
    check(where, await timeTo(-1, (s) => !document.querySelector(s), line(keyOf(ids.c, "jaken-jaken"))), "past its time: gone");

    // Nothing left: said in a line, no count.
    fs.writeFileSync(path.join(HOME, "loops.md"), "# Open loops\n");
    cli("task", "done", "--agent", "fireship-fireship"); cli("task", "done", "--agent", "jaken-jaken");
    for (const k of ["p1", "p2"]) cli("board", "move", "posts", k, "Posted", "--agent", "fireship-fireship");
    check(where, await until(page, () => /Nothing to do/.test((document.querySelector(".today-home-todo .today-clear") || {}).textContent || "") && !document.querySelector(".today-home-todo .tcard"), null, 15000) && await count("todo") === "",
      `nothing left: said so, no count (${await titles()}, ${await count("todo")})`);
    await shot("none");
    said.length = 0;
  }
  check(layout, !errors.length, `no errors on the page (${errors.join("; ")})`);
  await ctx.close();
}

(async () => {
  const pw = loadPlaywright();
  HOME = homes.home("todo");
  const port = await freePort();
  const server = await startServer(port, HOME);
  const browser = await pw.chromium.launch({ executablePath: findChrome(), args: ["--disable-audio-output"] });
  try {
    for (const layout of ONLY ? [ONLY] : ["phone", "wide"]) { if (shapes["phone light"]) await sleep(LEFT); await run(browser, `http://127.0.0.1:${port}/#/today`, layout); }      // (the home: the bare address is New chat)
    if (!ONLY) for (const tone of ["dark", "light"]) {
      const p = shapes[`phone ${tone}`], w = shapes[`wide ${tone}`];
      const strip = (shape) => JSON.stringify(shape || null);
      check(`phone = wide (${tone})`, !!p && strip(p) === strip(w), `the same rows, cards, words and buttons (${strip(p) === strip(w) ? "" : `${strip(p)} vs ${strip(w)}`})`);
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
