// Archived missions, in a real browser on both phone and wide layouts:
// Projects shows a folded Archived section (with count and 30d pill), unfolding
// loads archived cards (Merged / Closed / Branch kept / expiry / Revive), the
// project filter narrows Archived to that project, tapping a card opens its
// read-only transcript (#/a/<id>) with disabled past choices and Revive in both
// the header and footer dock, Back returns to Projects, Search finds archived
// missions, Your missions links to Archived, and clicking Revive posts to the
// server and switches straight into the revived live chat (#/s/<id>).
//
//   node test/archive-view.js          both layouts
//   node test/archive-view.js phone    one layout (phone | wide)

"use strict";

const { spawn, execFileSync } = require("child_process");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const homes = require("./homes");

const ROOT = path.resolve(__dirname, "..");
const BIN = path.join(ROOT, "bin", "amarchy");
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "archive-view-"));
const ONLY = process.argv[2];

const SHIM = `
import importlib.machinery, importlib.util, os, sys, threading, http.server
bin, port, home = sys.argv[1], int(sys.argv[2]), sys.argv[3]
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config", AMARCHY_WORK=home + "/Work")
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", bin)
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)
import sys as _sys; _sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(bin)), "..", "test")); import isolate; isolate.timers(am); isolate.downloads(am)
# Avoid launching tmux during revive in this browser test; create the worktree directly instead.
orig_host_start = am.host_start
def fake_host_start(s, wake=False):
    if s.get("setup"):
        am.make_worktree(s)
        s2 = am.session(s["id"])
        if s2 and s2.pop("reviving", None):
            am.save_session(s2)
            am.archive_drop(s["id"])
am.host_start = fake_host_start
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

function seedHome(home) {
  const env = {
    ...process.env,
    HOME: home, XDG_STATE_HOME: `${home}/state`, XDG_CONFIG_HOME: `${home}/config`, AMARCHY_WORK: `${home}/Work`,
    GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t",
  };
  const git = (cwd, ...args) => execFileSync("git", args, { cwd, env, stdio: "pipe" });

  // Two projects: alpha and beta
  for (const name of ["alpha", "beta"]) {
    const rd = path.join(home, "Work", name);
    fs.mkdirSync(rd, { recursive: true });
    git(rd, "init", "-q", "-b", "main");
    fs.writeFileSync(path.join(rd, "README.md"), `# ${name}\n`);
    git(rd, "add", ".");
    git(rd, "commit", "-qm", "init");
  }
  // Keep an unmerged branch on alpha for the unmerged archived mission.
  const alphaDir = path.join(home, "Work", "alpha");
  git(alphaDir, "checkout", "-q", "-b", "wip-sidebar");
  fs.writeFileSync(path.join(alphaDir, "sidebar.txt"), "draft\n");
  git(alphaDir, "add", ".");
  git(alphaDir, "commit", "-qm", "sidebar draft");
  git(alphaDir, "checkout", "-q", "main");

  // Two active chats (one in alpha, one in beta) so the project filter dropdown shows.
  const stateDir = path.join(home, "state", "amarchy");
  fs.mkdirSync(path.join(stateDir, "sessions"), { recursive: true });
  fs.mkdirSync(path.join(stateDir, "status"), { recursive: true });
  fs.mkdirSync(path.join(stateDir, "archive"), { recursive: true });
  const now = Math.floor(Date.now() / 1000);

  for (const [repo, name, title] of [
    ["alpha", "active-one", "Auth: OAuth refresh"],
    ["beta", "active-two", "Billing: invoice PDF"],
  ]) {
    const sid = `${repo}-${name}`;
    const wt = path.join(home, "Work", ".worktrees", repo, name);
    fs.mkdirSync(path.dirname(wt), { recursive: true });
    git(path.join(home, "Work", repo), "worktree", "add", "-q", "-b", name, wt, "main");
    fs.writeFileSync(path.join(stateDir, "sessions", `${sid}.json`), JSON.stringify({
      id: sid, repo, name, branch: name, base: "main", path: wt, title, created: now - 3600, engine: "chat",
    }));
    fs.writeFileSync(path.join(stateDir, "status", sid), "idle");
  }

  // Three archived missions (2 in alpha, 1 in beta) with real transcripts.
  const mkJsonl = (sid, conv, turns) => {
    const lines = [];
    let parent = null;
    for (let i = 0; i < turns.length; i++) {
      const id = `u-${sid}-${i}`;
      lines.push(JSON.stringify({
        type: turns[i].type, uuid: id, parentUuid: parent, sessionId: conv,
        timestamp: new Date((now - 7200 + i * 60) * 1000).toISOString(),
        message: { role: turns[i].type, content: turns[i].content },
      }));
      parent = id;
    }
    fs.writeFileSync(path.join(stateDir, "archive", `${sid}.jsonl`), `${lines.join("\n")}\n`);
  };

  const conv1 = "11111111-1111-1111-1111-111111111111";
  mkJsonl("alpha-merged-nav", conv1, [
    { type: "user", content: "Clean up the top navigation bar spacing." },
    {
      type: "assistant",
      content: "Updated the top navigation bar spacing across both phone and desktop.\n\n"
        + "```brief\nChecked: Verified in phone and wide layouts\nYou: Nothing\n```\n\n"
        + "```choices question=\"Ship this change?\"\n- Ship it\n- Not yet\n```\n\n"
        + "## Spacing matches the component tokens\n\nReplaced hardcoded margins with `--page-pad` and `--control-h`.\n\n"
        + "```goal state=\"done\"\nClean up top nav spacing\n```",
    },
  ]);
  fs.writeFileSync(path.join(stateDir, "archive", "alpha-merged-nav.json"), JSON.stringify({
    id: "alpha-merged-nav", repo: "alpha", name: "merged-nav", branch: "merged-nav", base: "main",
    path: path.join(home, "Work", ".worktrees", "alpha", "merged-nav"),
    title: "Nav: clean bar spacing", task: "Nav: clean bar spacing", claude_title: "",
    created: now - 3 * 86400, archived_at: now - 2 * 86400, merged: 1, harness: "claude", engine: "chat",
    conversation: conv1, model: "", effort: "", mode: "", by: "", previews: [],
    said: "Updated the top navigation bar spacing across both phone and desktop.",
    said_at: now - 2 * 86400, goal: "Clean up top nav spacing", goal_state: "done", has_transcript: true,
  }));

  const conv2 = "22222222-2222-2222-2222-222222222222";
  mkJsonl("alpha-wip-sidebar", conv2, [
    { type: "user", content: "Prototype a collapsible sidebar." },
    { type: "assistant", content: "Saved a working draft on the branch with keyboard toggle." },
  ]);
  fs.writeFileSync(path.join(stateDir, "archive", "alpha-wip-sidebar.json"), JSON.stringify({
    id: "alpha-wip-sidebar", repo: "alpha", name: "wip-sidebar", branch: "wip-sidebar", base: "main",
    path: path.join(home, "Work", ".worktrees", "alpha", "wip-sidebar"),
    title: "Sidebar: collapsible draft", task: "Sidebar: collapsible draft", claude_title: "",
    created: now - 8 * 86400, archived_at: now - 5 * 86400, merged: 0, harness: "gemini", engine: "chat",
    conversation: conv2, model: "", effort: "", mode: "", by: "", previews: [],
    said: "Saved a working draft on the branch with keyboard toggle.",
    said_at: now - 5 * 86400, goal: "Prototype collapsible sidebar", goal_state: "working", has_transcript: true,
  }));

  const conv3 = "33333333-3333-3333-3333-333333333333";
  mkJsonl("beta-stripe-webhook", conv3, [
    { type: "user", content: "Fix Stripe webhook signature check." },
    { type: "assistant", content: "Verified raw body signature parsing with unit tests." },
  ]);
  fs.writeFileSync(path.join(stateDir, "archive", "beta-stripe-webhook.json"), JSON.stringify({
    id: "beta-stripe-webhook", repo: "beta", name: "stripe-webhook", branch: "stripe-webhook", base: "main",
    path: path.join(home, "Work", ".worktrees", "beta", "stripe-webhook"),
    title: "Stripe: webhook signature", task: "Stripe: webhook signature", claude_title: "",
    created: now - 15 * 86400, archived_at: now - 14 * 86400, merged: 1, harness: "claude", engine: "chat",
    conversation: conv3, model: "", effort: "", mode: "", by: "", previews: [],
    said: "Verified raw body signature parsing with unit tests.",
    said_at: now - 14 * 86400, goal: "Fix Stripe webhook signature check", goal_state: "done", has_transcript: true,
  }));

  fs.writeFileSync(path.join(stateDir, "archive", ".backfilled"), `${now}\n`);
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

async function runLayout(browser, layout) {
  const home = homes.home(`archive-view-${layout}`);
  seedHome(home);
  const port = await freePort();
  const py = await startServer(port, home);
  const ctx = await browser.newContext({ ...LAYOUTS[layout], baseURL: `http://127.0.0.1:${port}` });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  try {
    await p.addInitScript(() => {
      try { localStorage.setItem("amarchy-push", "no"); } catch (e) {}
    });
    await p.goto(`http://127.0.0.1:${port}/#/today`, { waitUntil: "domcontentloaded" });
    check(layout, await until(p, () => typeof app !== "undefined" && app.view && app.view.sessions && app.view.sessions.length === 2 && app.view.archived && app.view.archived.count === 3),
      "loaded state with 2 active chats and 3 archived missions");

    // Switch to Projects tab if not already on it.
    await p.evaluate(() => { if (typeof boardTab === "function") boardTab("projects"); });
    check(layout, await until(p, () => !!document.querySelector(".today-archived")), "Projects shows folded Archived section");

    const foldedState = await p.evaluate(() => {
      const sec = document.querySelector(".today-archived");
      const cards = sec ? sec.querySelector(".tsec-cards") : null;
      return {
        open: sec ? sec.open : null,
        count: sec ? sec.querySelector(".tsec-count")?.textContent?.trim() : "",
        pill: sec ? sec.querySelector(".tsec-head .tpill")?.textContent?.trim() : "",
        cardsHeight: cards ? cards.getBoundingClientRect().height : -1,
        cardsCount: sec ? sec.querySelectorAll(".tcard").length : -1,
      };
    });
    check(layout, foldedState.open === false && foldedState.count === "3" && foldedState.pill === "30d"
      && foldedState.cardsHeight === 0 && foldedState.cardsCount === 0,
      `Archived starts visually collapsed by default with count 3 and 30d pill (${JSON.stringify(foldedState)})`);

    // Screenshot 0: Projects with Archived collapsed by default
    await p.screenshot({ path: path.join(SHOTS, `${layout}-archived-collapsed.png`), fullPage: false });

    // Track redraws so a detached <details open> toggle loop is caught immediately.
    await p.evaluate(() => {
      window.__archRedraws = 0;
      const orig = todayRedraw;
      todayRedraw = (...a) => { window.__archRedraws++; return orig(...a); };
    });

    // Unfold Archived -> fetches /api/archive and renders all 3 archived cards without redraw loop.
    await p.click(".today-archived > summary");
    check(layout, await until(p, () => document.querySelectorAll(".today-archived .tcard.k-archived").length === 3),
      "unfolding Archived loads and renders 3 archived cards");
    await p.waitForTimeout(350);
    const openState = await p.evaluate(() => ({
      open: document.querySelector(".today-archived")?.open,
      redraws: window.__archRedraws,
    }));
    check(layout, openState.open === true && openState.redraws <= 6,
      `opening Archived stays open without a toggle redraw loop (${JSON.stringify(openState)})`);

    // Collapse Archived by clicking summary again -> stays collapsed!
    await p.click(".today-archived > summary");
    await p.waitForTimeout(350);
    const collapsedAgain = await p.evaluate(() => {
      const sec = document.querySelector(".today-archived");
      const cards = sec ? sec.querySelector(".tsec-cards") : null;
      return {
        open: sec ? sec.open : null,
        cardsHeight: cards ? cards.getBoundingClientRect().height : -1,
        cardsCount: sec ? sec.querySelectorAll(".tcard").length : -1,
        redraws: window.__archRedraws,
      };
    });
    check(layout, collapsedAgain.open === false && collapsedAgain.cardsHeight === 0 && collapsedAgain.cardsCount === 0 && collapsedAgain.redraws <= 10,
      `clicking Archived summary collapses it and keeps it collapsed (${JSON.stringify(collapsedAgain)})`);

    // Re-open Archived to continue exercising cards, filter, and read-only view.
    await p.click(".today-archived > summary");
    check(layout, await until(p, () => document.querySelectorAll(".today-archived .tcard.k-archived").length === 3),
      "re-opening Archived shows all 3 archived cards again");

    const cardInfo = await p.evaluate(() => [...document.querySelectorAll(".today-archived .tcard.k-archived")].map((c) => ({
      id: c.dataset.id,
      title: c.querySelector(".task")?.textContent?.trim(),
      pill: c.querySelector(".tpill")?.textContent?.trim(),
      meta: c.querySelector(".tcard-text.muted")?.textContent?.trim(),
      hasRevive: [...c.querySelectorAll(".tbtn")].some((b) => b.textContent.trim() === "Revive"),
    })));
    check(layout, cardInfo[0].id === "alpha-merged-nav" && cardInfo[0].pill === "Merged ✓" && /28d left/.test(cardInfo[0].meta) && cardInfo[0].hasRevive,
      `newest archived card shows Merged ✓, expiry, and Revive (${JSON.stringify(cardInfo[0])})`);
    check(layout, cardInfo[1].id === "alpha-wip-sidebar" && cardInfo[1].pill === "Closed" && /Branch kept/.test(cardInfo[1].meta),
      `unmerged archived card shows Closed and Branch kept (${JSON.stringify(cardInfo[1])})`);

    // Screenshot 1: Projects with Archived unfolded
    await p.screenshot({ path: path.join(SHOTS, `${layout}-archived-list.png`), fullPage: false });

    // Project filter narrows Archived count and cards to Alpha only (2 archived).
    await p.evaluate(() => projectsPick("alpha"));
    check(layout, await until(p, () => document.querySelector(".today-archived .tsec-count")?.textContent?.trim() === "2"
      && document.querySelectorAll(".today-archived .tcard.k-archived").length === 2),
      "project filter narrows Archived count and cards to selected project");
    await p.evaluate(() => projectsPick(""));
    check(layout, await until(p, () => document.querySelectorAll(".today-archived .tcard.k-archived").length === 3),
      "clearing project filter restores all 3 archived cards");

    // Tap the first archived card -> opens read-only chat view (#/a/alpha-merged-nav)
    await p.click('.today-archived .tcard[data-id="alpha-merged-nav"] .today-go');
    check(layout, await until(p, () => document.querySelector(".chat.archived") && document.querySelector(".chat.archived .msg.claude")),
      "tapping archived card opens read-only chat view with rendered transcript");

    const viewState = await p.evaluate(() => {
      const head = document.querySelector(".chat-head");
      const dock = document.querySelector(".chat.archived .dock-archive");
      const choiceBtns = [...document.querySelectorAll(".chat.archived .choices button")];
      return {
        hash: location.hash,
        hasComplete: !!head?.querySelector(".ui-action.complete"),
        hasMore: !!head?.querySelector(".ui-action.more"),
        hasHeadRevive: !!head?.querySelector(".ui-action.revive"),
        hasComposer: !!document.querySelector(".chat.archived textarea"),
        dockText: dock?.querySelector(".dock-archive-text")?.textContent?.trim() || "",
        hasDockRevive: !!dock?.querySelector(".tbtn.primary"),
        choicesDisabled: choiceBtns.length > 0 && choiceBtns.every((b) => b.disabled),
        hasBriefing: !!document.querySelector(".chat.archived .brief"),
      };
    });
    check(layout, !viewState.hasComplete && !viewState.hasMore && viewState.hasHeadRevive && !viewState.hasComposer && viewState.hasDockRevive,
      `read-only view has Revive in header + dock and no Complete/⋯/composer (${JSON.stringify(viewState)})`);
    check(layout, viewState.choicesDisabled && viewState.hasBriefing && /28d left/.test(viewState.dockText),
      `transcript renders Briefing, disables past choices, and shows expiry in dock (${JSON.stringify(viewState)})`);

    // Screenshot 2: Read-only archived chat view
    await p.screenshot({ path: path.join(SHOTS, `${layout}-archived-view.png`), fullPage: false });

    // Back button returns cleanly to Projects.
    await p.click(".chat-head .board-back");
    check(layout, await until(p, () => !document.querySelector(".chat.archived") && !!document.querySelector(".today-archived")),
      "Back button returns to Projects board");

    // Search finds archived missions in their own Archived section.
    await p.fill(".board-head .ui-search input", "webhook");
    check(layout, await until(p, () => !!document.querySelector('.today-found-archived .tcard[data-id="beta-stripe-webhook"]')),
      "search finds archived mission under Archived section");
    await p.fill(".board-head .ui-search input", "");
    check(layout, await until(p, () => !!document.querySelector(".today-archived")), "clearing search restores Projects");

    // Your missions sheet shows Browse archived missions button.
    await p.click(".board-score .ui-score");
    check(layout, await until(p, () => !!document.querySelector(".missions-archived-row .tbtn")),
      "Your missions sheet shows Browse archived missions shortcut");
    await p.click(".missions-archived-row .tbtn");
    check(layout, await until(p, () => !document.querySelector(".sheet-back") && document.querySelector(".today-archived")?.open),
      "Browse archived missions button closes sheet and opens Archived");

    // Collapsing after programmatic open from Your missions also works cleanly!
    await p.waitForTimeout(200);
    await p.click(".today-archived > summary");
    await p.waitForTimeout(250);
    const collapsedAfterSheet = await p.evaluate(() => document.querySelector(".today-archived")?.open);
    check(layout, collapsedAfterSheet === false, "Archived collapses cleanly after opening from Your missions sheet");
    await p.click(".today-archived > summary");
    check(layout, await until(p, () => document.querySelectorAll(".today-archived .tcard.k-archived").length === 3),
      "re-opening Archived after sheet collapse works");

    // Click Revive on the unmerged archived mission (alpha-wip-sidebar) -> switches into live chat!
    await p.click('.today-archived .tcard[data-id="alpha-wip-sidebar"] .tbtn.primary');
    check(layout, await until(p, () => !!document.querySelector('.chat:not(.archived)[data-chat="alpha-wip-sidebar"]'), null, 10000),
      "clicking Revive brings mission back to life and opens live chat");

    // Verify worktree was reattached with unmerged file intact and archived count dropped to 2.
    const wtFile = path.join(home, "Work", ".worktrees", "alpha", "wip-sidebar", "sidebar.txt");
    check(layout, fs.existsSync(wtFile) && fs.readFileSync(wtFile, "utf8") === "draft\n",
      "revived mission recreated worktree with kept unmerged branch file intact");
    check(layout, await until(p, () => app.view && app.view.archived && app.view.archived.count === 2),
      "archived count drops from 3 to 2 after revive");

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
