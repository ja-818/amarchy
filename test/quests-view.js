// Quests beside an agent's chat, in a browser, against a real app server and
// the real CLI (amarchy board set | card, amarchy task add): what your
// agents need from you, as a game. On a computer a panel left of the chat,
// there by itself; on the phone the chat, with the main quest in a strip
// under its head, and a tap on it (or Quests on the bar) for them all in the
// chat's place. Your level and its bar, today's three and their chest, the
// agent with a ! over it, the main quest (its card, with the board's own
// buttons) and at most three side quests, the rest not counted; a side
// quest tapped is the main one. Clearing one: "+15 XP" on its card, the bar
// further, a gem lit, the next one main; Undo takes it all back; the
// server's count takes over (none counted twice). The day's third: the
// chest opens, once. None left: rest by the fire. Quests hides the panel
// and shows it again, a dot on it while it's hidden, kept for the next
// chat; a narrow window shows it over the chat. The same words, cards and
// buttons on both; with screenshots.
//
//   node test/quests-view.js          both layouts
//   node test/quests-view.js phone    one layout (phone | wide)
//
// Needs what test/today-view.js needs (Chromium, playwright-core: PLAYWRIGHT_CORE=<its folder>).
// It starts its own app server from this checkout's bin/amarchy, with a
// home and state of its own. Exits 0 when every check passed.

"use strict";

const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)

const ROOT = path.resolve(__dirname, "..");
const BIN = path.join(ROOT, "bin", "amarchy");
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "quests-view-"));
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

// Fireship's quests: a task with a deadline (the first, so the main one),
// a board of posts (five), one of them long.
const TASK = "Reply to @levelsio about the spam list";
const POSTS = [["fs-1", "Agents: stop babysitting"], ["fs-2", "Omarchy: amarchy blends in"], ["fs-3", "Boards: comment on a post"],
  ["fs-4", "Phone: review on the go"], ["fs-5", "Dots, not counts"]];
function freshBoards() {
  for (const id of ["posts", "fireship-fireship", "jaken-jaken"]) cli(["board", "drop", id]);
  fs.rmSync(path.join(HOME, "state", "amarchy", "missions.jsonl"), { force: true });
  const set = cli(["board", "set", "posts", "--title", "Post board",
    "--column", "For review", "--yours", "--button", "Approve", "--to", "Ready to post", "--quiet",
    "--button", "Discard", "--asks", "Why discard it?", "--to", "Discarded",
    "--column", "Ready to post", "--approval", "--column", "Discarded", "--done"]);
  const ids = {};
  for (const [key, title] of POSTS) ids[key] = cli(["board", "card", "posts", "--key", key, "--title", title, "--xpost", "-", "--handle", "ja818_", "--name", "Julian Arango"],
    { input: `${title}.\nOne board says who needs you, and what for.` }).out;
  const task = cli(["task", "add", "--title", TASK, "--note", "45 min old, 46 replies", "--button", "Replied=Replied to it", "--until", "45m"]);
  return { set, ids, task };
}

// What the quests show, the same on the phone and wide.
const SHAPE = (sel) => {
  const text = (el) => (el ? el.innerText.replace(/\s+/g, " ").trim() : "");
  const q = document.querySelector(sel);
  if (!q) return null;
  const main = q.querySelector(".quest-main");
  return { player: (q.querySelector(".quest-player") || { getAttribute() {} }).getAttribute("aria-label"), blocks: q.querySelectorAll(".quest-bar .on").length,
    trio: text(q.querySelector(".quest-trio-words")), gems: q.querySelectorAll(".quest-gems > *").length,
    giver: text(q.querySelector(".quest-giver h2")), bang: !!q.querySelector(".quest-bang"),
    main: main ? { kicker: text(main.querySelector(".quest-kicker")).toLowerCase(), title: text(main.querySelector(".tcard-title")), buttons: [...main.querySelectorAll(".tcard-actions .tbtn")].map(text) } : null,
    sides: [...q.querySelectorAll(".quest-side")].map((b) => [text(b.querySelector(".quest-side-title > span")), text(b.querySelector(".quest-tag"))]),
    none: text(q.querySelector(".quest-none")), boards: [...q.querySelectorAll(".quest-board")].map(text) };
};
const shapes = {};

async function run(browser, base, layout) {
  console.log(`\n${layout}`);
  const where = layout, wide = layout === "wide";
  const ctx = await browser.newContext({ ...LAYOUTS[layout], extraHTTPHeaders: { "Tailscale-User-Login": "tester@test" } });
  await ctx.addInitScript(() => { try { localStorage.setItem("tour", "1"); localStorage.setItem("amarchy-push", "no"); } catch (e) { /* no storage yet */ } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const shot = (name) => p.screenshot({ path: path.join(SHOTS, `${where}-${name}.png`), fullPage: false });
  const { set, ids, task } = freshBoards();
  check(where, set.rc === 0 && Object.values(ids).every((x) => /^[0-9a-f]{6}$/.test(x)) && task.rc === 0, `Fireship's task and five posts, from the CLI (${set.err} ${task.err})`);

  const PANE = wide ? ".quest-panel .board-pane.quests" : ".view > .board-pane.quests:not([hidden])";
  const ROW = '.today-home-agents .home-agents .tcard[data-id="fireship-fireship"] .tcard-head';
  const shape = () => p.evaluate(SHAPE, PANE);
  // Asked again from here, not by the page's own polling: its CSP has no eval
  // outside a call of ours.
  const shows = async (fn, arg = {}, ms = 8000) => {
    for (const end = Date.now() + ms; ; await sleep(80)) {
      const ok = await p.evaluate(({ src, pane, arg, fn }) => { const s = (0, eval)(`(${src})`)(pane); return !!s && !!(0, eval)(`(${fn})`)(s, arg); },
        { src: SHAPE.toString(), pane: PANE, arg, fn: fn.toString() }).catch(() => false);
      if (ok || Date.now() > end) return ok;
    }
  };
  const title = (key) => POSTS.find((x) => x[0] === key)[1];
  await p.goto(base);
  check(where, await until(p, (row) => typeof app !== "undefined" && app.view && app.view.sessions && boardOn() && todayCount(app.view) === 6 && !!document.querySelector(row), ROW, 15000), "the home is up, Fireship's row on it");
  await p.click(ROW);

  if (wide) {
    check(where, await until(p, (pane) => desk.current === "fireship-fireship" && !!document.querySelector(`${pane} .quest-main`), PANE, 10000), "his row: his chat, his quests beside it by themselves");
    const at = await p.evaluate(() => { const q = document.querySelector(".quest-panel").getBoundingClientRect(), c = desk.chatSlot.getBoundingClientRect();
      return { q: [q.left, q.right, q.top, q.bottom].map(Math.round), c: [c.left, c.right].map(Math.round) }; });
    check(where, at.q[1] <= at.c[0] + 1 && at.q[1] - at.q[0] >= 300 && at.c[1] - at.c[0] >= 500, `the quests on the left, the chat on the right, both whole (${JSON.stringify(at)})`);
    check(where, await p.evaluate(() => sideTab() === null && document.querySelector(".head-quests").classList.contains("on") && !document.querySelector(".head-quests .ui-news") && !document.querySelector(".quest-strip")),
      "Quests lit on its bar, no dot on it; nothing open on the right; no strip");
  } else {
    check(where, await until(p, () => app.session && app.session.id === "fireship-fireship" && app.session.mode === "chat" && !app.session.chat.el.hidden && !!document.querySelector(".quest-strip"), null, 10000),
      "his row: his chat, with the main quest in a strip on top");
    const strip = await p.evaluate(() => { const s = document.querySelector(".quest-strip"), r = s.getBoundingClientRect(); return { text: s.innerText.replace(/\s+/g, " ").trim(), h: Math.round(r.height), w: Math.round(r.width) }; });
    check(where, new RegExp(TASK).test(strip.text) && /\+10 XP/.test(strip.text) && strip.h >= 44 && strip.h <= 72 && strip.w <= 390, `it says which, what it earns, and is a finger high (${JSON.stringify(strip)})`);
    await sleep(300);
    await shot("chat");
    await p.click(".quest-strip");
    check(where, await until(p, (pane) => app.session.mode === "quests" && app.session.chat.el.hidden && !!document.querySelector(`${pane} .quest-main`) && document.querySelector(".head-quests").classList.contains("on")
      && !document.querySelector(".quest-strip"), PANE), "a tap on it: his quests, in the chat's place, Quests lit");
  }

  // What they show.
  await shows((s) => s.sides.length === 3);
  let s = await shape();
  check(where, /^Level 1, /.test(s.player || "") && s.blocks === 0 && s.gems === 3 && /Clear 3 today: \+25 XP/.test(s.trio), `level 1, its bar empty, today's three and what they open (${s.player} | ${s.trio})`);
  check(where, s.giver === "Fireship has a quest for you" && s.bang, `Fireship with a ! over it (${s.giver})`);
  check(where, s.main && s.main.title === TASK && s.main.kicker === "main quest +10 xp" && s.main.buttons.includes("Replied"), `the main quest: the one with a deadline, its button on it (${JSON.stringify(s.main)})`);
  check(where, JSON.stringify(s.sides.map((x) => x[0])) === JSON.stringify(POSTS.slice(0, 3).map((x) => x[1])) && s.sides.every((x) => x[1] === "+10 XP"),
    `three side quests, the oldest first, each with its XP (${JSON.stringify(s.sides)})`);
  check(where, await p.evaluate((pane) => !/\b(5|6|2 more|and \d)\b/.test(document.querySelector(pane).innerText.replace(/\+\d+ XP|Clear 3|0 \/ \d+ XP|45 min|46 replies|\d+ min left/g, "")), PANE), "how many wait in all is said nowhere");
  check(where, JSON.stringify(s.boards) === JSON.stringify(["Fireship", "Post board"]) || s.boards.length === 2, `the whole boards, one tap away (${JSON.stringify(s.boards)})`);
  shapes[`${where} quests`] = s;
  check(where, await p.evaluate((pane) => { const e = document.querySelector(pane); return e.scrollWidth <= e.clientWidth + 1; }, PANE), "nothing wider than the panel");
  await sleep(500);
  await shot("quests");

  // A side quest tapped: the main one, the other goes to the sides.
  await p.click(`${PANE} .quest-side >> nth=1`);
  check(where, await shows((s, t) => s.main && s.main.title === t.now && s.sides.some((x) => x[0] === t.was), { now: title("fs-2"), was: TASK }), "a side quest tapped is the main one, the other a side quest");
  s = await shape();
  check(where, JSON.stringify(s.main.buttons) === JSON.stringify(["Approve", "Discard"]) && await p.evaluate((pane) => !!document.querySelector(`${pane} .quest-main .xpost`), PANE), "a post drawn as X shows it, Approve and Discard under it");
  // A post longer than the screen: its buttons in sight all the same, where a finger gets them.
  const low = await p.evaluate((pane) => {
    const e = document.querySelector(pane), post = e.querySelector(".quest-main .xpost"), was = e.scrollTop;
    post.style.minHeight = "1600px"; e.scrollTop = 0;
    const b = e.querySelector(".quest-main .tbtn.primary").getBoundingClientRect(), r = e.getBoundingClientRect(), y = b.top + b.height / 2;
    const hit = document.elementFromPoint(b.left + b.width / 2, y);
    const out = { tall: e.scrollHeight > e.clientHeight + 400, inside: b.top >= r.top && b.bottom <= r.bottom + 1, hit: !!(hit && hit.closest(".tbtn.primary")) };
    post.style.minHeight = ""; e.scrollTop = was;
    return out;
  }, PANE);
  check(where, low.tall && low.inside && low.hit, `a long post: its buttons stay in sight (${JSON.stringify(low)})`);
  await sleep(400);
  await shot("post");

  // Clear it: XP at once, a gem, the next one main. Undo: all back.
  const approve = () => p.click(`${PANE} .quest-main .tcard-actions .tbtn >> text=Approve`);
  await approve();
  check(where, await until(p, () => /\+10 XP/.test((document.querySelector(".quest-fly") || {}).textContent || ""), null, 3000), "Approve: +10 XP off the card");
  check(where, await shows((s) => / 10 \/ /.test(s.player.replace(":", ": ").replace(/\s+/g, " ")) && s.blocks >= 1 && /2 more/.test(s.trio) && !!s.main), `10 XP on the bar, two more for the chest, another main quest (${JSON.stringify(await shape())})`);
  await p.click(".toast button");
  check(where, await shows((s, t) => / 0 \/ /.test(s.player.replace(/\s+/g, " ")) && /Clear 3/.test(s.trio) && (s.main.title === t || s.sides.some((x) => x[0] === t)), title("fs-2")), "Undo: the XP back too, the quest there again");
  check(where, !(await p.evaluate(() => questsUI.gained.length)), "nothing kept of it");

  // Again, for good: the server counts it, once.
  const pick = async (t) => { if ((await shape()).main.title !== t) await p.click(`${PANE} .quest-side:has-text("${t}")`); return shows((s, t) => s.main && s.main.title === t, t); };
  await pick(title("fs-2"));
  await approve();
  check(where, await until(p, () => { const q = (app.view.missions || {}).quests || {}; return q.xp === 10 && (q.today || []).length === 1 && questsScore().xp === 10 && !questsUI.gained.length; }, null, 20000),
    `the server counts it, once (${JSON.stringify(await p.evaluate(() => [(app.view.missions.quests || {}).xp, questsScore().xp, questsUI.gained.length]))})`);

  // Two more: the day's third opens the chest.
  await pick(title("fs-1"));
  await approve();
  check(where, await shows((s) => /1 more and it opens/.test(s.trio)), "the second: one more and it opens");
  check(where, !(await p.$(".quest-moment")), "no fuss over it");
  await pick(title("fs-3"));
  await approve();
  check(where, await until(p, () => /chest open|level up/i.test((document.querySelector(".quest-moment") || {}).innerText || "")), "the third: the chest opens");
  await sleep(700);
  await shot("chest");
  const said = await p.evaluate(() => document.querySelector(".quest-moment").innerText.replace(/\s+/g, " "));
  check(where, /\+10 XP/.test(said) && /\+25 XP bonus/.test(said) && /The rest can wait/.test(said), `what it earned, and the rest can wait (${said})`);
  await p.keyboard.press("Escape");
  if (await p.$(".quest-moment")) await p.click(".quest-moment");
  check(where, await until(p, () => !document.querySelector(".quest-moment")), "gone at a tap or Esc");
  check(where, await shows((s) => /Done for today/.test(s.trio) && / 55 XP| 55 \/|, .*: \d+ \/ /.test(s.player)), `today's done, said so (${JSON.stringify(await shape())})`);
  check(where, await until(p, () => ((app.view.missions || {}).quests || {}).xp === 55 && questsScore().xp === 55, null, 20000), `55 XP on both sides: three quests and the chest (${await p.evaluate(() => [app.view.missions.quests.xp, questsScore().xp].join())})`);

  // Quests on the bar: away and back.
  await p.click(".head-quests");
  if (wide) {
    check(where, await until(p, () => !document.querySelector(".quest-panel .quest-main") && !document.querySelector(".head-quests").classList.contains("on") && !!document.querySelector(".head-quests .ui-news")), "Quests: put away, a dot on it");
    await p.reload();
    check(where, await until(p, () => typeof desk !== "undefined" && desk.current === "fireship-fireship" && !!document.querySelector(".head-quests") && !document.querySelector(".quest-panel .quest-main"), null, 12000), "kept that way");
    await p.click(".head-quests");
  } else {
    check(where, await until(p, () => app.session.mode === "chat" && !!document.querySelector(".quest-strip") && !document.querySelector(".head-quests").classList.contains("on")), "Quests: the chat again, its strip on top");
    await p.click(".head-quests");
  }
  check(where, await shows((s) => !!s.main), "Quests again: there");
  await p.click(`${PANE} .quest-board >> text=Post board`);
  check(where, await until(p, () => !!document.querySelector(".board-today .ui-kanban") && here() === "#/b/posts"), "Post board: the whole board");
  if (wide) await p.keyboard.press("Control+Alt+ArrowLeft"); else await p.click(".ui-page-back");
  check(where, await until(p, (pane) => /fireship-fireship/.test(here()) && !!document.querySelector(`${pane} .quest-main`), PANE), "Back: his chat, on his quests again");

  // Nothing left: the fire.
  for (const key of ["fs-4", "fs-5"]) cli(["board", "rm", "posts", key]);
  cli(["task", "done", task.out]);
  check(where, await shows((s) => !s.main && !s.sides.length && /No quests/.test(s.none) && !s.bang && s.giver === "Quests from Fireship", {}, 15000), `none left: rest by the fire (${JSON.stringify(await shape())})`);
  await sleep(300);
  await shot("none");
  if (!wide) {
    await p.click(".head-quests");
    check(where, await until(p, () => app.session.mode === "chat" && !document.querySelector(".quest-strip") && !document.querySelector(".head-quests .ui-news")), "the chat: no strip, no dot");
  } else {
    // A narrow window with the side panel open: over the chat, away at a click on it.
    cli(["task", "add", "--title", TASK, "--button", "Replied=Replied to it"]);
    await p.setViewportSize({ width: 1000, height: 800 });
    await p.evaluate(() => sideToggle("details"));
    await until(p, () => questsOf(rowOf("fireship-fireship")).length === 1, null, 15000);
    check(where, await until(p, () => questsAt() !== "beside" && !!document.querySelector(".head-quests .ui-news")), "a narrow window, Details open: the chat has the room, a dot on Quests");
    await p.click(".head-quests");
    check(where, await until(p, () => questsAt() === "over" && !!document.querySelector(".quest-panel .quest-main")), "Quests: over the chat");
    await sleep(300);
    await shot("narrow");
    await p.evaluate(() => desk.chatSlot.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
    check(where, await until(p, () => questsAt() === "" && !document.querySelector(".quest-panel .quest-main")), "the chat clicked: away");
  }
  check(where, !errors.length, `no errors on the page (${errors.join(" | ")})`);
  await ctx.close();
}

(async () => {
  const pw = loadPlaywright();
  HOME = homes.home("quests-view");
  const port = await freePort();
  const server = await startServer(port, HOME);
  const browser = await pw.chromium.launch({ executablePath: findChrome(), args: ["--disable-audio-output"] });
  try {
    for (const layout of ONLY ? [ONLY] : ["phone", "wide"]) await run(browser, `http://127.0.0.1:${port}/#/today`, layout);
    if (!ONLY) check("phone = wide", JSON.stringify(shapes["phone quests"]) === JSON.stringify(shapes["wide quests"]), "the same quests, words and buttons");
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
