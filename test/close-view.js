// Completing a chat, in a real browser on both phone and wide layouts: one
// whose folder an update left half deleted goes for good (it used to come back
// each time the app was opened); one that can't close comes back by itself,
// its card and its chat saying why, with OK; one completed as you leave the
// app closes too, its Undo not waited for. The server side: test/close.py.
//
//   node test/close-view.js          both layouts
//   node test/close-view.js phone    one layout (phone | wide)

"use strict";

const { spawn } = require("child_process");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const homes = require("./homes");

const ROOT = path.resolve(__dirname, "..");
const BIN = path.join(ROOT, "bin", "amarchy");
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "close-view-"));
const ONLY = process.argv[2];

const SHIM = `
import importlib.machinery, importlib.util, os, sys, threading, http.server
bin, port, home = sys.argv[1], int(sys.argv[2]), sys.argv[3]
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config", AMARCHY_WORK=home + "/Work", AMARCHY_TMUX="amarchy-close-view-" + str(os.getpid()),
                  GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@t", GIT_COMMITTER_NAME="t", GIT_COMMITTER_EMAIL="t@t")
for k in ("AMARCHY", "AMARCHY_SESSION", "AMARCHY_WORKTREES"): os.environ.pop(k, None)
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", bin)
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)
import sys as _sys; _sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(bin)), "..", "test")); import isolate; isolate.timers(am); isolate.downloads(am)
import json, subprocess, time, uuid
def git(*a, cwd):
    subprocess.run(["git", *a], cwd=cwd, check=True, capture_output=True)
repo = am.WORK / "alpha"
repo.mkdir(parents=True)
git("init", "-q", "-b", "main", cwd=repo)
(repo / ".gitignore").write_text("node_modules/\\n"); (repo / "a.txt").write_text("a\\n")
git("add", ".", cwd=repo); git("commit", "-qm", "init", cwd=repo)
for name, title in (("half", "Orb: helmet test"), ("locked", "Auth: OAuth refresh"), ("leaving", "Billing: invoice PDF")):
    path, sid, conv = am.WORKTREES / "alpha" / name, f"alpha-{name}", str(uuid.uuid4())
    git("worktree", "add", "-q", "-b", name, str(path), "main", cwd=repo)
    (path / "node_modules").mkdir(); (path / "node_modules/x.js").write_text("x")
    am.save_session({"id": sid, "repo": "alpha", "name": name, "branch": name, "base": "main", "path": str(path),
                     "title": title, "created": int(time.time()) - 3600, "engine": "chat"})
    am.write_file(am.STATUS / sid, "idle")
    am.set_conversation_id(sid, conv)
    f = am.projects_dir(path) / f"{conv}.jsonl"
    f.parent.mkdir(parents=True, exist_ok=True)
    said = "It's done and merged.\\n\\n" + "\`" * 3 + 'goal state="done"\\n' + title + "\\n" + "\`" * 3
    f.write_text("".join(json.dumps({"type": k, "uuid": f"{sid}-{i}", "parentUuid": None if not i else f"{sid}-0", "sessionId": conv,
        "timestamp": "2026-12-15T12:00:00.000Z", "message": {"role": k, "content": c}}) + "\\n" for i, (k, c) in enumerate((("user", "Do it"), ("assistant", said)))))
for gone in (".git", ".gitignore", "a.txt"):
    (am.WORKTREES / "alpha/half" / gone).unlink()
git("worktree", "prune", cwd=repo)
git("worktree", "lock", str(am.WORKTREES / "alpha/locked"), cwd=repo)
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
    try { return require(id); } catch (err) { /* next */ }
  }
  console.error("playwright-core not found");
  process.exit(2);
}

const LAYOUTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1280, height: 800 } },
};

async function until(page, fn, arg, ms = 8000) {
  try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch (e) { return false; }
}

function startServer(port, home) {
  return new Promise((ok, no) => {
    const py = spawn("python3", ["-c", SHIM, BIN, String(port), home], { stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    py.stderr.on("data", (d) => { err += d; });
    py.stdout.once("data", () => ok(py));
    py.on("exit", (code) => no(new Error(`server exited (${code}): ${err.slice(-400)}`)));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runLayout(browser, layout) {
  const home = homes.home(`close-view-${layout}`);
  const port = await freePort();
  const py = await startServer(port, home);
  const ctx = await browser.newContext({ ...LAYOUTS[layout], baseURL: `http://127.0.0.1:${port}` });
  const errors = [];
  const folder = (name) => path.join(home, "Work/.worktrees/alpha", name);
  const gone = async (name, ms) => {      // on the server: its row, its folder, its closing file
    for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
      if (![folder(name), ...["sessions", "closing"].map((d) => path.join(home, `state/amarchy/${d}/alpha-${name}.json`))].some((f) => fs.existsSync(f))) return true;
    }
    return false;
  };
  const card = (name) => `.today:not([hidden]) .tcard[data-id="alpha-${name}"]`;
  const open = async () => {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() => { try { localStorage.setItem("amarchy-push", "no"); } catch (e) {} });
    await p.goto("/#/today", { waitUntil: "domcontentloaded" });
    await until(p, () => typeof app !== "undefined" && app.view && app.view.sessions);
    await p.evaluate(() => { if (typeof boardTab === "function") boardTab("projects"); });
    return p;
  };
  const complete = async (p, name) => {
    await p.evaluate(() => document.querySelectorAll(".mission").forEach((x) => x.remove()));
    await p.click(`${card(name)} .tbtn.complete`);
    return until(p, (s) => !!document.querySelector(".undo-toast") && !document.querySelector(s), card(name));
  };
  try {
    let p = await open();
    check(layout, await until(p, (ss) => ss.every((s) => !!document.querySelector(`${s} .tbtn.complete`)), ["half", "locked", "leaving"].map(card)), "three chats done, each with Complete mission");

    // Half deleted: gone, and still gone when the app is opened again.
    check(layout, await complete(p, "half"), "the half deleted one: completed, Undo up, nothing asked");
    check(layout, await gone("half", 20000), "closed on the server: its row and its folder gone");
    await p.close();
    p = await open();
    check(layout, await until(p, (s) => !!document.querySelector(s), card("locked")) && await p.evaluate((s) => !document.querySelector(s), card("half")), "the app opened again: it doesn't come back");

    // Can't close: back by itself, with why.
    check(layout, await complete(p, "locked"), "one that can't close: off the page as any");
    check(layout, await until(p, (s) => /Didn't close: its worktree is locked/.test((document.querySelector(`${s} .ui-move.failed`) || {}).textContent || ""), card("locked"), 25000),
      "it comes back without the app opened again, its card saying why");
    await p.evaluate(() => document.querySelectorAll(".mission, .toast").forEach((x) => x.remove()));
    await sleep(300);
    const box = await p.evaluate((s) => {
      const c = document.querySelector(s).getBoundingClientRect(), n = document.querySelector(`${s} .ui-move`), r = n.getBoundingClientRect();
      const mark = n.querySelector(".move-mark").getBoundingClientRect(), ok = n.querySelector(".text-btn").getBoundingClientRect();
      return { inside: r.left >= c.left && r.right <= c.right && ok.right <= c.right, mark: mark.width > 8, wide: document.documentElement.scrollWidth <= innerWidth };
    }, card("locked"));
    check(layout, box.inside && box.mark && box.wide, `the line fits its card, with its mark (${JSON.stringify(box)})`);
    await p.screenshot({ path: path.join(SHOTS, `${layout}-card.png`) });
    await p.click(`${card("locked")} .tcard-head`);
    check(layout, await until(p, () => /Didn't close: its worktree is locked/.test((document.querySelector(".ui-move.dock.failed") || {}).textContent || "")), "its chat says it too, over the box");
    await sleep(300);
    await p.screenshot({ path: path.join(SHOTS, `${layout}-chat.png`) });
    await p.click(".ui-move.dock.failed .text-btn");
    check(layout, await until(p, () => !document.querySelector(".ui-move.dock") && !(rowOf("alpha-locked") || {}).close_error), "OK: read, off its chat");
    await p.close();
    p = await open();
    check(layout, await until(p, (s) => !!document.querySelector(`${s} .tbtn.complete`) && !document.querySelector(`${s} .ui-move`), card("locked")), "and off its card, still there to complete");

    // Completed, then the app left while Undo is up.
    check(layout, await complete(p, "leaving"), "completed, Undo up");
    await p.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    await p.close();
    check(layout, await gone("leaving", 15000), "the app closed at once: it closed all the same");
    p = await open();
    check(layout, await until(p, (s) => !!document.querySelector(s), card("locked")) && await p.evaluate((s) => !document.querySelector(s), card("leaving")), "opened again: it's gone");
    check(layout, errors.length === 0, `no page errors (${errors.join("; ")})`);
  } finally {
    await ctx.close();
    py.kill("SIGTERM");
  }
}

(async () => {
  const pw = loadPlaywright();
  const browser = await pw.chromium.launch({ executablePath: findChrome(), headless: true });
  try {
    const layouts = ONLY ? [ONLY] : ["phone", "wide"];
    for (const l of layouts) {
      console.log(`\n[${l}]`);
      await runLayout(browser, l);
    }
  } finally {
    await browser.close();
  }
  console.log(`\nScreenshots saved in: ${SHOTS}`);
  console.log(failures.length ? `FAIL (${failures.length} failed)` : "PASS (0 failed)");
  process.exit(failures.length ? 1 : 0);
})();
