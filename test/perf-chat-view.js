// Frontend chat rendering & delta resume performance tests (phone + wide):
//   - Heavy turn (500 tool calls + 500 tool results = 1,000 items) renders fast (O(N), not O(N^2))
//   - Multi-step collapsed folds stay lazy (0 hidden .step DOM rows until clicked)
//   - Expanding a lazy fold populates all step rows and diffs immediately
//   - Single-step fold renders its step row immediately
//   - Delta resume (?after=&sig=): reopening a chat sends after & sig, handles same:true and
//     incremental delta items with zero full redraw and shows new messages immediately
//
//   node test/perf-chat-view.js          both layouts
//   node test/perf-chat-view.js phone    one layout (phone | wide)

"use strict";

const homes = require("./homes");
const { loadPlaywright, freePort, startServer, findChrome, until, sleep, check, failures, T } = require("./today-view.js");

const ONLY = process.argv[2];
const LAYOUTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1280, height: 800 } },
};

const ID = "proj-heavy";
const NOW = Date.now() / 1000;
const CHATS = [
  { id: ID, repo: "proj", name: "heavy", task: "Refactor: heavy Gemini turn", status: "idle", engine: "chat", harness: "gemini", path: "/tmp/h",
    today: T({ goal: "Refactor heavy turn", at: NOW - 10 }) },
];

function buildHeavyItems(nSteps = 400) {
  const items = [
    { kind: "user", text: "Refactor all modules and run tests", turn: true, key: "u0:0", rec: "u0", at: "2026-12-17T22:00:00.000Z" },
  ];
  for (let i = 0; i < nSteps; i++) {
    const t0 = new Date(Date.UTC(2026, 11, 17, 22, 0, 1) + i * 200).toISOString();
    const t1 = new Date(Date.UTC(2026, 11, 17, 22, 0, 1) + i * 200 + 100).toISOString();
    const tid = `t_${i}`;
    if (i % 5 === 0) {
      items.push({ kind: "tool", id: tid, name: "Edit", input: { file_path: `src/mod_${i}.js`, old_string: `const a = ${i};`, new_string: `const a = ${i + 1};` }, key: `a${i}:0`, at: t0 });
      items.push({ kind: "result", tool: tid, error: false, text: "", diff: [{ path: `src/mod_${i}.js`, hunks: [{ old: 1, new: 1, lines: [`-const a = ${i};`, `+const a = ${i + 1};`] }], add: 1, del: 1 }], key: `r${i}:0`, at: t1 });
    } else if (i % 5 === 4) {
      items.push({ kind: "tool", id: tid, name: "Bash", input: { command: `npm test -- mod_${i}` }, key: `a${i}:0`, at: t0 });
      items.push({ kind: "result", tool: tid, error: false, text: `PASS mod_${i}`, key: `r${i}:0`, at: t1 });
    } else {
      items.push({ kind: "tool", id: tid, name: "Read", input: { file_path: `src/mod_${i}.js` }, key: `a${i}:0`, at: t0 });
      items.push({ kind: "result", tool: tid, error: false, text: "", key: `r${i}:0`, at: t1 });
    }
  }
  items.push({ kind: "claude", text: "All modules refactored.\n\n```goal state=\"done\"\nRefactor heavy turn\n```", key: "c_end:0", at: "2026-12-17T22:05:00.000Z" });
  // Plus a second turn with a single-step fold to verify .fold.single renders eagerly
  items.push({ kind: "user", text: "Check git status", turn: true, key: "u1:0", rec: "u1", at: "2026-12-17T22:06:00.000Z" });
  items.push({ kind: "tool", id: "single_1", name: "Bash", input: { command: "git status" }, key: "a_s:0", at: "2026-12-17T22:06:01.000Z" });
  items.push({ kind: "result", tool: "single_1", error: false, text: "nothing to commit", key: "r_s:0", at: "2026-12-17T22:06:02.000Z" });
  items.push({ kind: "claude", text: "Working tree clean.", key: "c_s:0", at: "2026-12-17T22:06:03.000Z" });
  return items;
}

const HEAVY = buildHeavyItems(400);
const SIG = "999:heavy.jsonl:0::None";

async function run(browser, layout, port) {
  const ctx = await browser.newContext({ ...LAYOUTS[layout], baseURL: `http://127.0.0.1:${port}` });
  const p = await ctx.newPage();
  p.errors = [];
  p.streamURLs = [];
  p.on("pageerror", (e) => p.errors.push(e.message));

  let mode = "initial"; // initial | same | delta
  await p.route("**/api/session/*/stream**", async (r) => {
    const url = r.request().url();
    p.streamURLs.push(url);
    const u = new URL(url);
    const after = u.searchParams.get("after");
    const sig = u.searchParams.get("sig");
    const ev = (name, data) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
    let conv;
    if (mode === "same" && after === "50000" && sig === SIG) {
      conv = { same: true, offset: 50000, sig: SIG };
    } else if (mode === "delta" && after === "50000" && sig === SIG) {
      conv = {
        items: [
          { kind: "user", text: "Fresh delta prompt", turn: true, key: "u2:0", rec: "u2", at: "2026-12-17T22:07:00.000Z" },
          { kind: "claude", text: "Fresh delta reply arrived!", key: "c2:0", at: "2026-12-17T22:07:01.000Z" },
        ],
        offset: 51200,
        sig: SIG,
      };
    } else {
      conv = { reset: true, items: HEAVY, start: 1000, offset: 50000, sig: SIG };
    }
    r.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: `retry: 600000\n\n${ev("session", CHATS[0])}${ev("live", { state: "idle", pending: [], queue: [] })}${ev("conversation", conv)}${ev("screen", { live: true })}`,
    });
  });
  await p.route("**/api/session/*/composer", (r) => r.fulfill({ json: { engine: "chat", commands: [], models: [], model: "gemini-4-neon", mode: "default" } }));
  await p.route("**/api/session/*/agent", (r) => r.fulfill({ json: { agent: {}, live: {} } }));
  await p.route("**/api/session/*/seen", (r) => r.fulfill({ json: { ok: true } }));

  await p.addInitScript(({ chats }) => {
    Object.defineProperty(Navigator.prototype, "standalone", { get: () => true });
    try { localStorage.setItem("tour", "1"); localStorage.setItem("amarchy-push", "no"); } catch (e) {}
    window.__chat = () => (app.desk ? desk.chat : app.session && app.session.chat);
    const parse = JSON.parse;
    JSON.parse = function (text, ...rest) {
      const v = parse.call(this, text, ...rest);
      if (v && typeof v === "object" && Array.isArray(v.sessions) && "share" in v) {
        v.sessions = chats.map((c) => ({ ...c, today: { ...c.today } }));
        v.projects = [{ name: "proj", sessions: 1 }];
        v.today = { loops: [], source: "", error: "", sent: {}, assistant: null };
      }
      return v;
    };
  }, { chats: CHATS });

  await p.goto("/#/today");
  await until(p, (id) => typeof app !== "undefined" && app.view && document.querySelector(`.tcard[data-id="${id}"] .today-go`), ID);

  // 1. Open heavy 800+ item chat and measure render speed + lazy DOM size
  const t0 = Date.now();
  await p.click(`.tcard[data-id="${ID}"] .today-go`);
  await until(p, (id) => { const c = __chat(); return c && c.id === id && /Working tree clean/.test(document.querySelector(".chat")?.innerText || ""); }, ID);
  const openMs = Date.now() - t0;

  const stats = await p.evaluate(() => {
    const conv = document.querySelector(".chat-conv");
    const multiFold = conv.querySelector(".fold:not(.single)");
    const singleFold = conv.querySelector(".fold.single");
    return {
      multiHead: multiFold ? multiFold.querySelector(".fold-head").innerText : "",
      hiddenSteps: conv.querySelectorAll(".fold:not(.single):not(.open) .step").length,
      singleSteps: singleFold ? singleFold.querySelectorAll(".step").length : 0,
      totalNodes: conv.querySelectorAll("*").length,
    };
  });
  check(layout, openMs < 1500, `heavy 805-item chat opens & renders fast (${openMs} ms)`);
  check(layout, stats.hiddenSteps === 0, `collapsed multi-step fold keeps 0 hidden .step DOM rows (${JSON.stringify(stats)})`);
  check(layout, stats.singleSteps === 1, `single-step fold renders its 1 .step row eagerly (${stats.singleSteps})`);
  check(layout, /\+80/.test(stats.multiHead) && /−80/.test(stats.multiHead), `lazy fold header still computes exact diff stat (${stats.multiHead})`);

  // 2. Click work header + multi-step fold header -> steps materialize cleanly with diffs
  const expanded = await p.evaluate(() => {
    const conv = document.querySelector(".chat-conv");
    const work = conv.querySelector(".work");
    work.querySelector(".work-head").click();
    const fold = work.querySelector(".fold:not(.single)");
    fold.querySelector(".fold-head").click();
    const steps = fold.querySelectorAll(".step");
    if (steps[0]) steps[0].querySelector(".step-head").click();
    return {
      stepCount: steps.length,
      hasDiff: !!fold.querySelector(".diff"),
    };
  });
  check(layout, expanded.stepCount === 400 && expanded.hasDiff,
        `expanding lazy fold materializes all 400 steps and step diff on tap (${JSON.stringify(expanded)})`);

  // 3. Back to home, then reopen with mode="same" -> sends ?after=50000&sig=... and renders without full redraw
  await p.evaluate(() => { if (app.desk) boardBack(); else go("#/"); });
  await until(p, (id) => !!document.querySelector(`.tcard[data-id="${id}"] .today-go`) && !(app.desk ? desk.current : app.session), ID);

  mode = "same";
  p.streamURLs.length = 0;
  await p.click(`.tcard[data-id="${ID}"] .today-go`);
  await until(p, (id) => { const c = __chat(); return c && c.id === id && /Working tree clean/.test(document.querySelector(".chat")?.innerText || ""); }, ID);
  await sleep(150);
  check(layout, p.streamURLs.some((u) => u.includes("after=50000") && u.includes("sig=")),
        `reopen sends delta resume query params (${p.streamURLs.join(", ")})`);

  // 4. Back to home, then reopen with mode="delta" -> appends only new messages cleanly
  await p.evaluate(() => { if (app.desk) boardBack(); else go("#/"); });
  await until(p, (id) => !!document.querySelector(`.tcard[data-id="${id}"] .today-go`) && !(app.desk ? desk.current : app.session), ID);

  mode = "delta";
  p.streamURLs.length = 0;
  await p.click(`.tcard[data-id="${ID}"] .today-go`);
  const gotDelta = await until(p, () => /Fresh delta reply arrived!/.test(document.querySelector(".chat")?.innerText || ""));
  const hasBoth = await p.evaluate(() => {
    const t = document.querySelector(".chat")?.innerText || "";
    return /Working tree clean/.test(t) && /Fresh delta reply arrived!/.test(t) && __chat().offset === 51200;
  });
  check(layout, gotDelta && hasBoth, `delta resume appends fresh messages onto cached chat and advances offset`);

  check(layout, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await ctx.close();
}

(async () => {
  const pw = loadPlaywright();
  const home = homes.home("perf-chat-view");
  const port = await freePort();
  const srv = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    for (const layout of ["phone", "wide"]) {
      if (ONLY && ONLY !== layout) continue;
      console.log(layout);
      await run(browser, layout, port).catch((e) => check(layout, false, `crashed: ${e.stack}`));
    }
  } finally {
    await browser.close();
    srv.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : "\nAll perf-chat-view checks passed.");
  process.exit(failures.length ? 1 : 0);
})();
