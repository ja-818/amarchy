// The project a new chat starts in, in a browser. Checked: the app opens on
// New chat, a screen of its own (#/new) under the bar, "What do you want to
// do?" over the box and under it what it starts with: the project first
// (the last one you used), then the model and the effort; a tap on the
// project lists your projects in your order, the one it starts in lit,
// typing narrows them, Enter (a tap) takes one, New project… at the end;
// Tab in the box opens that list with the keys in its search (Shift+Tab
// too): a few letters, Enter, and the keys are back in the box, its words
// as they were; Esc closes the list, back in the box. Esc on New chat: the
// board on Agents, the words kept: New chat again has them. What you write
// never changes the project (a project's name in it is just words); the
// chat starts in it; with a keyboard Enter starts it (a narrow window too),
// on a phone its return is a new line. A row lit in the list (the one it
// starts in, the one under the keys) by its rule alone, not filled. On a
// phone and on a wide screen, with screenshots.
//
//   node test/new-chat-project.js          both layouts (and a narrow window)
//   node test/new-chat-project.js phone    one layout (phone | wide | narrow)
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
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "new-chat-project-"));
const ONLY = process.argv[2];

// The app server reply-view.js starts: the app's handler on 127.0.0.1, with
// the Tailscale login it expects, and the Origin of its own host on what a
// page sends (a request without one, as a Shortcut's, stays without).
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

const LAYOUTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1280, height: 800 } },
  // A computer's window too narrow for the wide layout: the phone's, with a keyboard.
  narrow: { viewport: { width: 800, height: 760 } },
};

const CHATS = [
  { id: "proj-a", repo: "proj", name: "a", task: "Fix: the login page", status: "idle", engine: "chat", path: "/tmp/a" },
  { id: "proj-b", repo: "proj", name: "b", task: "Docs: the guide", status: "working", engine: "chat", path: "/tmp/b" },
];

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

const PROJECTS = ["amarchy", "jaken", "houston-os", "houston", "taxflow", "felipe-crm", "academy", "games", "product", "demos", "agent-brief", "remote-omarchy"];

async function run(browser, layout, port) {
  const where = layout;
  const ctx = await browser.newContext({ ...LAYOUTS[layout], baseURL: `http://127.0.0.1:${port}` });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const started = [];
  await page.route("**/api/session/*/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream", body: "retry: 600000\n\n" }));
  await page.route("**/api/session/*/composer", (r) => r.fulfill({ json: { engine: "chat", commands: [], models: [], model: "opus", mode: "default" } }));
  // (A moment before it says no: what starting it shows, then what not starting does.)
  await page.route("**/api/new", async (r) => { started.push(r.request().postDataJSON()); await sleep(1200); await r.fulfill({ status: 500, json: { error: "not here" } }); });
  await page.addInitScript(({ chats, projects }) => {
    if (!sessionStorage.getItem("seeded")) { localStorage.setItem("last-project", "jaken"); sessionStorage.setItem("seeded", "1"); }
    const parse = JSON.parse;
    JSON.parse = function (text, ...rest) {
      const v = parse.call(this, text, ...rest);
      if (v && typeof v === "object" && Array.isArray(v.sessions) && "share" in v) {
        v.sessions = chats.map((c) => ({ ...c }));
        v.projects = projects.map((name, i) => ({ name, sessions: i < 2 ? 2 - i : 0 }));
      }
      return v;
    };
  }, { chats: CHATS, projects: PROJECTS });
  await page.goto("/");
  await until(page, () => window.app && app.view && app.view.sessions && app.view.sessions.length);
  const keys = layout !== "phone";
  const typing = () => page.evaluate(() => document.activeElement && document.activeElement.matches(".start-chat textarea"));
  const project = () => page.evaluate(() => (document.querySelector(".start-chat .new-under .pick.project .name") || {}).textContent || "");

  // ---- launched: New chat, a screen of its own, the project under the box
  check(where, await until(page, () => board.composing && location.hash === "#/new" && !!document.querySelector(".board-new:not([hidden]) .start-chat")),
        "launched: New chat, its own screen (#/new)");
  const shape = await page.evaluate(() => {
    const r = (sel) => { const e = document.querySelector(sel); return e ? e.getBoundingClientRect() : null; };
    const title = r(".start-chat .new-title"), box = r(".start-chat .composer"), under = r(".start-chat .new-under");
    const picks = [...document.querySelectorAll(".start-chat .new-under .pick")].filter((b) => !b.hidden).map((b) => b.classList[1]);
    return { title: (document.querySelector(".start-chat .new-title") || {}).textContent, order: !!(title && box && under) && title.bottom <= box.top + 1 && box.bottom <= under.top + 1,
             picks, oneRow: new Set([...document.querySelectorAll(".start-chat .new-under .pick")].filter((b) => !b.hidden).map((b) => Math.round(b.getBoundingClientRect().top))).size === 1,
             fits: under.right <= document.documentElement.clientWidth + 1, old: !!document.querySelector(".start-chat .new-projects, .board-new-close"),
             cards: !!document.querySelector(".tasks-board .board-today .tcard:not([hidden])") && getComputedStyle(document.querySelector(".board-today")).display !== "none",
             tabs: document.querySelectorAll(".board-switch .control.on").length, lit: document.querySelector(".board-new-btn").classList.contains("on") };
  });
  check(where, shape.title === "What do you want to do?" && shape.order, `the question, the box, what it starts with under it (${JSON.stringify(shape)})`);
  check(where, shape.picks.join("|") === "project|model|effort" && shape.oneRow && shape.fits, `under it: the project first, the model, the effort, in one row inside the screen (${shape.picks.join("|")})`);
  check(where, !shape.old && !shape.cards, "no projects over the box, no Not now, no cards under it");
  check(where, shape.tabs === 0 && shape.lit, "the bar: neither tab lit, New chat is");
  check(where, await project() === "Jaken", `in the last one you used (${await project()})`);
  check(where, keys ? await typing() : !(await typing()), keys ? "the keys in its box" : "no keyboard opened by itself");
  // A toast on it: out of the way of the box and what's under it.
  const clear = await page.evaluate(() => { toast("A word"); const t = [...document.querySelectorAll(".toast")].pop().getBoundingClientRect();
    const box = document.querySelector(".start-chat .composer").getBoundingClientRect(), under = document.querySelector(".start-chat .new-under").getBoundingClientRect();
    const apart = (a, b) => a.bottom <= b.top || a.top >= b.bottom;
    return apart(t, box) && apart(t, under); });
  check(where, clear, "a toast: not over the box, nor the picks under it");
  await page.evaluate(() => document.querySelectorAll(".toast").forEach((t) => t.remove()));
  await sleep(300);
  await page.screenshot({ path: path.join(SHOTS, `${layout}-new-chat.png`) });

  // ---- a tap on the project: your projects, in your order, the one it starts in lit
  const rowSel = layout === "wide" ? ".picker-row" : ".sheet .ui-menu .menu-item";
  const menu = layout === "wide" ? ".picker" : ".sheet .ui-menu";
  const rowName = (r) => (r.querySelector(".ui-menu-text") || r.querySelector(".label")).firstChild.textContent;
  await page.click(".start-chat .new-under .pick.project");
  check(where, await until(page, (m) => !!document.querySelector(m), menu), "a tap on it: your projects");
  const names = await page.evaluate(({ sel, f }) => [...document.querySelectorAll(sel)].map(new Function(`return (${f})`)()), { sel: rowSel, f: rowName.toString() });
  check(where, names.length === 13 && names[0] === "Amarchy" && names[12] === "New project…", `every project, in your order, then New project… (${names.join("|")})`);
  const pickerLit = await page.evaluate(({ sel, f }) => [...document.querySelectorAll(`${sel}.on`)].filter((r) => !r.hidden).map(new Function(`return (${f})`)()).join("|"), { sel: rowSel, f: rowName.toString() });
  check(where, pickerLit === "Jaken", `the one it starts in is lit (${pickerLit})`);
  // Lit by its rule alone: its ground and its words as the others'.
  const litLook = await page.evaluate((sel) => {
    const on = document.querySelector(`${sel}.on`), off = [...document.querySelectorAll(sel)].find((r) => r !== on && !r.hidden);
    const look = (r) => { const cs = getComputedStyle(r); return { bg: `${cs.backgroundImage} ${cs.backgroundColor}`, color: cs.color, border: cs.borderTopColor }; };
    return { on: look(on), off: look(off) };
  }, rowSel);
  check(where, litLook.on.bg === litLook.off.bg && litLook.on.color === litLook.off.color && litLook.on.border !== litLook.off.border,
        `the lit row: its rule, not its inside (${JSON.stringify(litLook)})`);
  await sleep(300);
  await page.screenshot({ path: path.join(SHOTS, `${layout}-projects.png`) });
  await page.fill(layout === "wide" ? ".picker input" : ".sheet .ui-menu-search input", "tax");
  const left = await page.evaluate(({ sel, f }) => [...document.querySelectorAll(sel)].filter((r) => !r.hidden).map(new Function(`return (${f})`)()).join("|"), { sel: rowSel, f: rowName.toString() });
  check(where, left === "Taxflow|New project…", `"tax": Taxflow, and New project… (${left})`);
  await page.keyboard.press("Enter");
  check(where, await until(page, () => !document.querySelector(".picker, .sheet-back")) && await project() === "Taxflow", `Enter: it starts in Taxflow (${await project()})`);
  check(where, await typing(), "the keyboard back in the box");

  // ---- Tab: your projects, the keys in their search; type, Enter
  const search = layout === "wide" ? ".picker input" : ".sheet .ui-menu-search input";
  const inSearch = () => page.evaluate((s) => !!document.activeElement && document.activeElement.matches(s), search);
  await page.evaluate(() => desk.newChat.use("houston"));
  await page.click(".start-chat textarea");
  await page.keyboard.type("Half a thought");
  const tabWas = await page.evaluate(() => board.tab);
  await page.keyboard.press("Tab");
  check(where, await until(page, (m) => !!document.querySelector(m), menu) && await inSearch(), "Tab: your projects, the keys in their search");
  await sleep(300);
  await page.screenshot({ path: path.join(SHOTS, `${layout}-tab-projects.png`) });
  await page.keyboard.type("felip");
  await page.keyboard.press("Enter");
  check(where, await until(page, () => !document.querySelector(".picker, .sheet-back")) && await project() === "Felipe Crm" && await typing(),
        `typed "felip", Enter: it starts in Felipe Crm, the keys back in the box (${await project()})`);
  check(where, await page.evaluate(() => document.querySelector(".start-chat textarea").value === "Half a thought"), "its words as they were");
  await page.keyboard.press("Shift+Tab");
  check(where, await until(page, (m) => !!document.querySelector(m), menu) && await inSearch(), "Shift+Tab: the same list");
  await page.keyboard.type("tax");
  await page.keyboard.press("Enter");
  check(where, await until(page, () => !document.querySelector(".picker, .sheet-back")) && await project() === "Taxflow", `Shift+Tab, "tax", Enter: Taxflow (${await project()})`);
  await page.keyboard.press("Tab");
  await until(page, (m) => !!document.querySelector(m), menu);
  await page.keyboard.press("Escape");
  check(where, await until(page, () => !document.querySelector(".picker, .sheet-back")) && await project() === "Taxflow" && await typing() && await page.evaluate(() => board.composing),
        "Esc in the list: closed, nothing changed, the keys back in the box, New chat up");
  check(where, await page.evaluate((was) => board.composing && !!document.activeElement.closest(".start-chat") && board.tab === was, tabWas),
        "the board's own Tab (Agents | Projects) leaves the box alone, New chat up");

  // ---- Esc on New chat: the board, on Agents; the words kept for New chat again
  await page.keyboard.press("Escape");
  check(where, await until(page, () => !board.composing && location.hash === "#/today" && board.tab === "agents" && document.querySelector(".board-new").hidden),
        "Esc: the board, on Agents");
  await page.screenshot({ path: path.join(SHOTS, `${layout}-esc-agents.png`) });
  await page.click(".board-new-btn");
  check(where, await until(page, () => board.composing && location.hash === "#/new") && await page.evaluate(() => document.querySelector(".start-chat textarea").value === "Half a thought") && await project() === "Taxflow",
        `New chat again: your words still in the box, the project as you left it (${await project()})`);
  await page.click(".start-chat .new-under .pick.project");
  await until(page, (m) => !!document.querySelector(m), menu);
  await page.keyboard.press("Escape");
  check(where, await until(page, () => !document.querySelector(".picker, .sheet-back")) && await page.evaluate(() => board.composing), "Esc in the list opened with a tap: the list goes, New chat stays");
  await page.fill(".start-chat textarea", "");

  // ---- what you write never picks it: a project's name in it is just words
  await page.reload();
  await until(page, () => window.app && app.view && app.view.sessions && app.view.sessions.length);
  check(where, await until(page, () => board.composing && location.hash === "#/new"), "reloaded: New chat still");
  check(where, await until(page, () => /Taxflow/.test(document.querySelector(".start-chat .pick.project").textContent)), `the last one you used (${await project()})`);
  await page.fill(".start-chat textarea", "Fix the login page in amarchy");
  await sleep(300);
  check(where, await project() === "Taxflow" && !(await page.evaluate(() => /named in/.test(document.querySelector(".start-chat .new-under").textContent))),
        `a project named in what you write: nothing changes, nothing said (${await project()})`);
  await page.click(".start-chat textarea");
  await page.keyboard.press("Tab");
  await until(page, (m) => !!document.querySelector(m), menu);
  await page.keyboard.type("jak");
  await page.keyboard.press("Enter");
  await until(page, () => !document.querySelector(".picker, .sheet-back"));
  await page.fill(".start-chat textarea", "Fix the login page in taxflow, as in houston");
  await sleep(300);
  check(where, await project() === "Jaken", `picked with Tab: yours, whatever you write (${await project()})`);
  await sleep(200);
  await page.screenshot({ path: path.join(SHOTS, `${layout}-projects-written.png`) });

  // ---- a phone's return is a new line; a keyboard's Enter starts it
  if (!keys) {
    await page.focus(".start-chat textarea");
    await page.keyboard.press("Enter");
    await sleep(300);
    check(where, !started.length && await page.evaluate(() => /\n$/.test(document.querySelector(".start-chat textarea").value)), "a phone's return: a new line, not started");
    await page.click(".start-chat .cbtn.send");
  } else {
    await page.keyboard.press("Shift+Enter");
    check(where, !started.length && await page.evaluate(() => /\n$/.test(document.querySelector(".start-chat textarea").value)), "Shift+Enter: a new line");
    await page.keyboard.press("Enter");
  }
  check(where, await until(page, () => !board.composing && location.hash === "#/today" && board.tab === "projects"
                                       && /Starting/.test((document.querySelector(".board-starting:not([hidden])") || {}).textContent || ""), null, 1000),
        "started: the board, on Projects, its card Starting… there");
  await page.screenshot({ path: path.join(SHOTS, `${layout}-started.png`) });
  check(where, started.length === 1 && started[0].repo === "jaken", `${keys ? "Enter" : "the arrow"}: the chat starts in it (${JSON.stringify(started[0] || {})})`);
  // (It didn't start here: New chat again, your words back in the box.)
  check(where, await until(page, () => board.composing && /as in houston/.test(document.querySelector(".start-chat textarea").value)), "it didn't start: New chat again, your words back");

  // ---- New project…, from the project's list
  await page.click(".start-chat .new-under .pick.project");
  await until(page, (m) => !!document.querySelector(m), menu);
  await page.evaluate((sel) => [...document.querySelectorAll(sel)].find((r) => /New project/.test(r.textContent)).click(), rowSel);
  check(where, await until(page, () => /New project|GitHub|empty/i.test((document.querySelector(".picker, .sheet") || {}).innerText || "")), "New project…: its picker");
  await sleep(400);
  await page.screenshot({ path: path.join(SHOTS, `${layout}-new-project.png`) });
  check(where, !errors.length, `no page errors (${errors.join("; ")})`);
  await ctx.close();
}

(async () => {
  const pw = loadPlaywright();
  const home = homes.home("new-chat-project");
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    for (const layout of Object.keys(LAYOUTS)) {
      if (ONLY && ONLY !== layout) continue;
      console.log(layout);
      if (layout === "wide") await new Promise((r) => setTimeout(r, 100));
      await run(browser, layout, port).catch((e) => check(layout, false, `crashed: ${e.stack}`));
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
