// Your agents' tasks, in a browser, against a real app server and the real
// CLI (amarchy task add | done): no Tasks tab, each task a card on its
// agent's own board, and nowhere on the home. The home's Agents tab: every
// agent's row (your assistant first, its picture; an agent's initial, its
// name), and on one with a new task a dot, whether and never how many (no
// Waiting on you, no Board on a row, each tab and each row its count; put up without
// --notify, nothing else: no notification, no mark on the app). The row
// opens its agent's chat with its quests (on a computer left of it, there
// by themselves until you put them away; on the phone the chat, the main one
// on a strip, and Quests on its bar for them all, a dot on it), and the dot
// goes: its tasks there, the one going soonest the main quest, how long each
// has left (red the last ten minutes), whole: its title, note, pill, its
// links and its buttons, in the theme's own words. A link opens its page in a
// new tab and the task stays. A button: the card ticks with its words, goes,
// the next one takes its place, Undo brings it back and nothing is sent;
// after Undo's moment its message reaches the agent (the server's amarchy
// send), the task done for good, off his quests. On its board in the home's
// place (#/b/<agent>) the keys press
// its buttons (1, 2…); leaving the app sends it at once. One its agent took
// down meanwhile: nothing sent, said so, not back. Under a minute left: said
// in red, then it's gone. See the whole board, from its quests: the
// task in For you, Back the chat again. The search finds it, among Cards;
// #/tasks (an old link) is the home on Agents (from Projects too, or a
// chat), the keys on your agents; #/b/<agent> (a task's --notify) opens the
// agent's own board, a button pressed there; an update waits for a press's
// Undo. On the phone and wide, dark and light, the same rows and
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
// each agent's row (its name, its picture, whether there's a dot), and what
// isn't there; then a task beside its agent's chat, whole (its title, note,
// links, buttons).
const SHAPE = (pane) => {
  const text = (el) => (el ? el.textContent.trim() : "");
  const tone = (el) => ([...((el && el.classList) || [])].find((x) => x.startsWith("t-")) || "");
  const pic = (el) => { const a = el && el.querySelector(".tcard-head .avatar"); return a ? a.tagName.toLowerCase() : ""; };
  const p = pane && document.querySelector(pane);
  return {
    rows: [...document.querySelectorAll(".today-home-agents .home-agents > .ticket > .tcard, .today-home-agents .home-agents > .tcard")].map((c) => ({
      id: c.dataset.id, name: text(c.querySelector(".tcard-title")), pic: pic(c), dots: c.querySelectorAll(".ui-news").length })),
    waiting: document.querySelectorAll(".today-waiting, .k-waiting, .agent-board").length,
    counts: document.querySelectorAll(".today-home-agents .tcard-yours, .today-home-agents .tcard-count, .today-home-agents .ui-unread").length,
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
  // The home's Agents tab: each agent's row, a dot on it when it's new. An
  // agent's quests with its chat (the pane): wide left of it, the phone in its
  // place. A board open in the home's place (#/b/<board>).
  const ROW = (id) => `.today-home-agents .home-agents .tcard[data-id="${id}"]`;
  const PANE = layout === "wide" ? ".quest-panel .board-pane" : ".view > .board-pane:not([hidden])";
  const inPane = (id) => `${PANE} .tcard.k-bcard[data-card="${id}"]`;
  const onBoard = (id) => `.board-today .ui-kanban .tcard.k-bcard[data-card="${id}"]`;
  const found = (id) => `.board-today .today-found-tasks .tcard.k-bcard[data-card="${id}"]`;
  const dot = (id, on = true) => until(page, ({ r, on }) => { const c = document.querySelector(r); return !!c && !!c.querySelector(".ui-news") === on; }, { r: ROW(id), on });
  const known = (id) => until(page, (id) => !!app.view && app.view.today.boards.some((b) => b.cards.some((c) => c.id === id)), id);      // (the app has it)
  // Its quests there: the main one, then the side ones.
  const questIds = (pane) => [...document.querySelectorAll(`${pane} .quest-main .tcard.k-bcard, ${pane} .quest-side`)].map((c) => c.dataset.card || c.dataset.quest);
  const paneCards = () => page.evaluate(questIds, PANE);
  const cardsAre = (ids) => until(page, ({ pane, ids }) => JSON.stringify([...document.querySelectorAll(`${pane} .quest-main .tcard.k-bcard, ${pane} .quest-side`)].map((c) => c.dataset.card || c.dataset.quest)) === JSON.stringify(ids), { pane: PANE, ids });
  const tabs = () => page.evaluate(() => [...document.querySelectorAll(".board-switch .control")]
    .map((t) => [t.dataset.tab, t.classList.contains("on"), t.textContent.trim()]));
  const tap = (sel, label) => page.evaluate(({ sel, label }) => {
    const b = [...document.querySelectorAll(`${sel} .tbtn`)].find((x) => x.textContent.trim() === label);
    if (b) b.click();
    return !!b;
  }, { sel, label });
  // Its agent's chat, its quests with it.
  const beside = (who) => until(page, ({ who, pane }) => (app.desk ? desk.current === who && !!questsAt() : app.session && app.session.id === who && app.session.mode === "quests")
    && !!document.querySelector(`${pane} .tcard.k-bcard`), { who, pane: PANE }, 10000);
  // Its row's tap: its chat. On a computer its quests are there by themselves
  // (unless you put them away: away, one tap on Quests, a dot on it); on the
  // phone the chat, the main one on a strip under its head, and Quests on its
  // bar, a dot on it, for them all.
  const openBeside = async (who, { away = layout === "phone" } = {}) => {
    await page.click(`${ROW(who)} .tcard-head`);
    if (!away) return beside(who);
    const bar = await until(page, ({ who }) => { const b = document.querySelector(".head-quests");
      return (app.desk ? desk.current === who && !questsAt() : !!app.session && app.session.id === who && app.session.mode === "chat" && !!document.querySelector(".quest-strip"))
        && !!b && !!b.querySelector(".ui-news") && !/\d/.test(b.textContent); }, { who });
    if (bar) await page.click(".head-quests");
    return bar && beside(who);
  };
  const toHome = async () => { await page.evaluate(() => (app.desk ? boardBack() : go("#/"))); return until(page, () => !!document.querySelector(".today-home-agents")); };

  for (const theme of ["tokyo-night", "catppuccin-latte"]) {
    const dark = theme === "tokyo-night";
    const where = `${layout} ${dark ? "dark" : "light"}`;
    fs.writeFileSync(path.join(HOME, "sent.jsonl"), "");
    if (!dark) await toHome();
    const ids = freshTasks();
    check(where, [ids.a, ids.b, ids.c].every((x) => /^[0-9a-f]{6}$/.test(x)), `the CLI added three, each its id (${JSON.stringify(ids)})`);
    delete ids.errs;
    check(where, (await look(page, base, theme)) === 200, `the app wears ${theme}`);
    // The home: each agent's row, a dot on it (its new tasks); no list of
    // what waits on you; how many are yours, on the tab and on each row.
    check(where, await dot("jaken-jaken") && await dot("fireship-fireship"), `new tasks: a dot on each agent's row (${JSON.stringify((await page.evaluate(SHAPE, null)).rows)})`);
    const shape = await page.evaluate(SHAPE, null);
    check(where, shape.rows.map((r) => [r.id, r.name, r.pic].join(":")).join() === "jaken-jaken:Jaken:img,fireship-fireship:Fireship:svg",
      `every agent's row: your assistant first, its picture; an agent's initial, its name (${JSON.stringify(shape.rows)})`);
    check(where, shape.rows.every((r) => r.dots === 1), "one dot each, for one task or two");
    check(where, shape.waiting === 0 && shape.counts === 0, `no Waiting on you, no Board on a row, no count of messages (${shape.waiting}, ${shape.counts})`);
    check(where, JSON.stringify(await tabs()) === JSON.stringify([["agents", true, "Agents2"], ["projects", false, "Projects1"]]),
      `Agents (on, 2: two agents, three tasks) | Projects (1 chat in Now) (${JSON.stringify(await tabs())})`);
    check(where, await page.evaluate(() => !app.view.sessions.some((s) => s.told) && document.title === "Amarchy"), `put up silently: no notification, no mark on the app (${await page.title()})`);
    check(where, await page.evaluate(() => !document.querySelector(".board-today .tcard.k-bcard, .board-today .ui-group, .board-today .ui-faces")),
      "none of the tasks there: you do them beside its agent's chat");
    const fit = await page.evaluate(FIT, ".today-home-agents .tcard");
    check(where, fit.n === 2 && !fit.over && !fit.out && !fit.tall, `the rows: everything in its card and the screen (${JSON.stringify(fit)})`);
    await page.screenshot({ path: path.join(SHOTS, `${layout}-${dark ? "dark" : "light"}-home.png`) });

    // Its row: Fireship's chat, his quests with it; the main one there whole:
    // its title, its note, how long it has left, its link and its buttons.
    check(where, await openBeside("fireship-fireship"), `his row: Fireship's chat, ${layout === "wide" ? "his quests left of it by themselves" : "the main one on a strip, a dot on Quests; a tap, all of them"} (${await page.evaluate(() => here())})`);
    check(where, JSON.stringify(await paneCards()) === JSON.stringify([ids.b, ids.a]), `both of his there, the one going soonest the main quest (${await paneCards()})`);
    const pane = await page.evaluate(SHAPE, PANE);
    const [b] = pane.cards;
    check(where, b.board === "fireship-fireship" && b.title === "Reply: @dhh on Omarchy 3's tiling" && b.note === "2 h old, 300 replies: late but big", `its title, its note (${JSON.stringify(b)})`);
    check(where, JSON.stringify(b.links) === JSON.stringify([["Open post", "https://x.com/dhh/status/456"]]) && JSON.stringify(b.buttons) === JSON.stringify(["Replied", "Skipped"]), "its link, then its buttons");
    const left = await page.evaluate((s) => (document.querySelector(`${s} .tpill`) || {}).textContent, inPane(ids.b));
    check(where, /^[78] min left$/.test(left) && b.tone === "t-late", `8 minutes left: said, in red (${left} ${b.tone})`);
    check(where, await page.evaluate((s) => document.querySelector(`${s} a.tbtn`).classList.contains("primary"), inPane(ids.b)), "its link the one thing to do first");
    const side = await page.evaluate((s) => [...document.querySelectorAll(`${s} .quest-side`)].map((x) => [x.querySelector(".quest-side-title > span").textContent, (x.querySelector("small") || {}).textContent]), PANE);
    check(where, side.length === 1 && side[0][0] === "Reply: @levelsio's AI-reply spam list" && /^4[345] min left$/.test(side[0][1]), `the other a side quest, 45 left said on it (${JSON.stringify(side)})`);
    const fit2 = await page.evaluate(FIT, `${PANE} .tcard.k-bcard`);
    check(where, fit2.n === 1 && !fit2.over && !fit2.out && !fit2.tall, `everything in the card and the screen, no button a word a line (${JSON.stringify(fit2)})`);
    const colors = await page.evaluate((s) => ({ title: getComputedStyle(document.querySelector(`${s} .tcard-title`)).color, note: getComputedStyle(document.querySelector(`${s} .tcard-text`)).color }), inPane(ids.b));
    check(where, dark ? lum(colors.title) > 0.4 && lum(colors.note) > 0.3 : lum(colors.title) < 0.15 && lum(colors.note) < 0.2,
          `its words in the theme's own (${colors.title}, ${colors.note})`);
    await page.screenshot({ path: path.join(SHOTS, `${layout}-${dark ? "dark" : "light"}-pane.png`) });
    shapes[where] = { home: shape, pane: pane.cards };
    if (!dark) {
      // Back home: his dot gone, his tasks still open; the other's still there.
      await toHome();
      check(where, await dot("fireship-fireship", false) && await dot("jaken-jaken") && openIds().includes(ids.b), "the home: his dot gone once you opened his chat, his tasks still up; Jaken's still there");
      continue;
    }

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
    check(where, await until(page, (s) => !document.querySelector(s), inPane(ids.b)), "then it's off his quests");
    check(where, await cardsAre([ids.a]), "the other one the main quest now");
    const next = (await page.evaluate(SHAPE, PANE)).cards[0] || {};
    check(where, next.title === "Reply: @levelsio's AI-reply spam list" && next.note === "45 min old, 46 replies; worth it until 10:12"
      && await page.evaluate((s) => !!document.querySelector(`${s} .tcard-text strong`), inPane(ids.a)), `its title, its note, its **bold** drawn (${JSON.stringify(next)})`);
    check(where, JSON.stringify(next.links) === JSON.stringify([["Open post", POST]]) && JSON.stringify(next.buttons) === JSON.stringify(["Replied", "Skipped"]), "its link, then its buttons");
    const left2 = await page.evaluate((s) => document.querySelector(`${s} .tpill`).textContent, inPane(ids.a));
    check(where, /^4[345] min left$/.test(left2) && next.tone === "t-quiet", `45 left: said, quiet (${left2} ${next.tone})`);
    // (For the eye: the tick, held on the card in sight, as boardsPress draws it.)
    await page.evaluate((s) => { window.__draw = QuestPane.prototype.draw; QuestPane.prototype.draw = function () {}; const c = document.querySelector(s); c.classList.add("completing");
      c.append(h("div", { class: "tcard-complete" }, h("span", { class: "tick" }, glyph("check")), h("b", {}, "Skipped"))); }, inPane(ids.a));
    await page.screenshot({ path: path.join(SHOTS, `${layout}-pressed.png`), animations: "disabled" });
    await page.evaluate((s) => { QuestPane.prototype.draw = window.__draw; const c = document.querySelector(s); c.classList.remove("completing"); c.querySelector(".tcard-complete").remove(); boardPanesDraw(); }, inPane(ids.a));
    check(where, /Replied: sent to Fireship/.test(await page.evaluate(() => (document.querySelector(".undo-toast") || {}).textContent || "")), `Undo, saying what goes where (${await page.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" | "))})`);
    check(where, await until(page, () => todayCount(app.view) === 2 && !!document.querySelector(".head-quests.on") && !document.querySelector(".head-quests .ui-news, .head-quests .tab-count")),
      `one less for you, Quests lit, no dot while you look at them, no count (${await page.evaluate(() => [(document.querySelector(".head-quests") || {}).textContent, todayCount(app.view)])})`);
    await page.screenshot({ path: path.join(SHOTS, `${layout}-undo.png`), animations: "disabled" });
    await page.evaluate(() => document.querySelector(".undo-toast .text-btn").click());
    check(where, await until(page, (s) => !!document.querySelector(s) && !document.querySelector(`${s} .tcard-complete`), inPane(ids.b)), "Undo: back, as it was");
    check(where, await cardsAre([ids.b, ids.a]), "the main quest again, the other beside it");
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
    check(where, !(await paneCards()).includes(ids.b), "and it stays off his quests");
    // The home: no dot on his row, one of his still up: you've seen it. On a
    // computer, his quests stay put away until you want them; on both, a dot on
    // Quests while one is up, and a tap shows them.
    if (layout === "wide") {
      await page.click(".head-quests");
      check(where, await until(page, () => !questsAt() && !!document.querySelector(".head-quests .ui-news")), "Quests again: put away, a dot on it (one still up)");
    }
    await toHome();
    check(where, await dot("fireship-fireship", false) && openIds().includes(ids.a), "the home: no dot on his row, one of his tasks still up (you've seen it)");
    check(where, await openBeside("fireship-fireship", { away: true }) && (await paneCards()).join() === ids.a, `his row again: his chat, a dot on Quests, a tap for them (${await paneCards()})`);
    await toHome();

    // #/b/fireship-fireship, his board in the home's place: the keys press a
    // card's buttons (1, 2…), the keys then on the card in its place. Leaving
    // the app sends it at once.
    const d = cli("task", "add", "--agent", "fireship-fireship", "--title", "Reply: gone soon", "--button", "Replied=Replied to d").out;
    check(where, await dot("fireship-fireship") && await known(d), "a new one from the CLI: a dot on his row in a moment");
    await page.screenshot({ path: path.join(SHOTS, `${layout}-dot.png`) });
    await page.evaluate(() => go("#/b/fireship-fireship"));
    check(where, await until(page, (ids) => boardsUI.open === "fireship-fireship" && ids.every((id) => !!document.querySelector(`.ui-kanban .ui-kanban-col[data-col="For you"] .tcard[data-card="${id}"]`)), [ids.a, d]),
      "#/b/fireship-fireship: his board, both in For you");
    await page.evaluate((s) => boardFocus(document.querySelector(`${s} > .today-go`)), onBoard(ids.a));
    await page.keyboard.press("2");
    await sleep(120);
    const ticking = await page.evaluate((s) => { todayRedraw(); const c = document.querySelector(s); return !!c && c.classList.contains("completing") && /Skipped/.test((c.querySelector(".tcard-complete") || {}).textContent || ""); }, onBoard(ids.a));
    check(where, ticking, "the list coming again while it ticks: the card there still, its tick on it");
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

    // Past its time: its card says so, the last minute in red; then gone.
    check(where, await openBeside("jaken-jaken") && (await paneCards()).includes(ids.c), "Jaken's row: his chat, his task the main quest");
    // (Said again if the host's list came over it meanwhile.)
    const timeTo = async (id, left, seen, arg) => { for (let i = 0; i < 6; i++) { await setTime(id, left); if (await until(page, seen, arg, 1500)) return true; } return false; };
    const setTime = (id, until) => page.evaluate(({ id, until }) => {
      const at = Date.now() / 1000 + until;
      for (const b of app.view.today.boards) for (const t of b.cards) if (t.id === id) t.until = at;
      for (const g of boardsUI.got.values()) for (const t of g.board.cards || []) if (t.id === id) t.until = at;
      todayRedraw();
    }, { id, until });
    check(where, await timeTo(ids.c, 30, (s) => { const p = document.querySelector(`${s} .tpill`); return !!p && p.textContent === "Under a minute" && p.classList.contains("t-late"); }, inPane(ids.c)),
          "under a minute left: said on its card, in red");
    check(where, await timeTo(ids.c, -1, (s) => !document.querySelector(s), inPane(ids.c)), "past its time: gone");
    await toHome();
    check(where, await until(page, () => [...document.querySelectorAll(".today-home-agents .home-agents .tcard[data-id]")].map((c) => c.dataset.id).join() === "jaken-jaken,fireship-fireship"
      && !document.querySelector(".today-home-agents .ui-news") && todayCount(app.view) === 0), `nothing left: your agents' rows as they were, no dot (${JSON.stringify((await page.evaluate(SHAPE, null)).rows)})`);
    await page.screenshot({ path: path.join(SHOTS, `${layout}-none.png`) });
    await page.reload();
    await until(page, () => typeof app !== "undefined" && app.view && boardOn());
    await known(ids.c);
    await toHome();

    // His row: Jaken's chat, his quests with it; See the whole board there, his
    // board whole (#/b/jaken-jaken), the task in For you; Back, his chat again.
    check(where, await openBeside("jaken-jaken") && await page.evaluate((s) => !!document.querySelector(s), inPane(ids.c)), "his row: Jaken's chat, the task his main quest");
    await page.click(`${PANE} .quest-board`);
    check(where, await until(page, (id) => boardsUI.open === "jaken-jaken" && here() === "#/b/jaken-jaken"
      && (document.querySelector(`.ui-kanban .tcard[data-card="${id}"]`) || { closest: () => ({ dataset: {} }) }).closest(".ui-kanban-col").dataset.col === "For you", ids.c),
      "See the whole board: his (#/b/jaken-jaken), the card there, in For you");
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
      && !document.querySelector(".today-home-agents") && !document.querySelector(".board-today .tcard.k-bcard, .board-today .ui-news") && document.querySelector(".board-switch [data-tab=projects] .tab-count").textContent === "1"),
      `Projects: proj-a's chat, the one in Now, none of the tasks (${await page.evaluate(() => [...document.querySelectorAll(".today-home-projects .tcard-title")].map((t) => t.textContent).join())})`);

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
    await known(f.out);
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
    // chat): the page waits for it (the press goes), then loads the new one.
    const e = cli("task", "add", "--agent", "fireship-fireship", "--title", "Reply: over an update", "--button", "Replied=Replied to e").out;
    await known(e);
    check(where, await dot("fireship-fireship"), "a task right after: a dot on his row");
    check(where, await openBeside("fireship-fireship") && await until(page, (s) => !!document.querySelector(s), inPane(e)), `his row: his chat, the task his main quest (${await page.evaluate(() => JSON.stringify([here(), app.desk ? desk.current : app.session && [app.session.id, app.session.mode, !!document.querySelector(".quest-strip")], (document.querySelector(".head-quests") || {}).className, !!document.querySelector(".head-quests .ui-news"), [...document.querySelectorAll(".toast")].map((t) => t.textContent)]))})`);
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
