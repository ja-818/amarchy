// A chat at work for another chat, opened: its conversation is there at once
// (what you and it said before that turn, which isn't shown until it ends),
// not an empty page with only "Show earlier messages"; that button brings
// more; and when the turn ends, its reply comes in by itself. Through the
// real server, from a conversation's file (test/held-turn.py checks the
// reading itself). On the phone and wide, with screenshots.
//
//   node test/held-turn-view.js          both layouts
//   node test/held-turn-view.js phone    one layout (phone | wide)
//
// Needs what test/today-view.js needs. Its tmux is its own (AMARCHY_TMUX),
// and its chat's folder isn't there, so nothing starts in it.

"use strict";

process.env.AMARCHY_TMUX = `amarchy-test-held-${process.pid}`;
const fs = require("fs");
const os = require("os");
const path = require("path");
const homes = require("./homes");
const { loadPlaywright, freePort, startServer, findChrome, until, sleep, check, failures } = require("./today-view.js");

const ONLY = process.argv[2];
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "held-turn-view-"));
const LAYOUTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1280, height: 800 } },
};
const ID = "proj-held", CONV = "11111111-1111-1111-1111-111111111111", WT = "/nowhere/held-turn";

// ---- its chat: 40 turns of yours, then an hour's work for another chat

function setUp(home) {
  const state = path.join(home, "state", "amarchy");
  const claude = path.join(state, "claude", ID);
  const file = path.join(home, ".claude", "projects", WT.replace(/[^A-Za-z0-9]/g, "-"), `${CONV}.jsonl`);
  for (const d of [path.join(state, "sessions"), path.join(state, "status"), claude, path.dirname(file)]) fs.mkdirSync(d, { recursive: true });
  const t0 = Date.now() / 1000 - 3 * 3600, hold = t0 + 3600;
  let n = 0;
  const line = (type, content, t) => `${JSON.stringify({ type, uuid: `r${n++}`, timestamp: new Date(t * 1000).toISOString(), isSidechain: false, message: { role: type, content } })}\n`;
  const step = (t, size) => { const id = `t${n}`; return line("assistant", [{ type: "tool_use", id, name: "Bash", input: { command: "npm test" } }], t) + line("user", [{ type: "tool_result", tool_use_id: id, content: "x".repeat(size) }], t + 0.5); };
  const said = (text, t) => line("assistant", [{ type: "text", text }], t);
  let out = "";
  for (let i = 0; i < 40; i++) {
    out += line("user", `Your message ${i}`, t0 + i * 60);
    for (let j = 0; j < 6; j++) out += step(t0 + i * 60 + 1 + j, 4000);
    out += said(`Its answer ${i}, in a sentence or two you'd read.`, t0 + i * 60 + 20);
  }
  out += line("user", "From the planning chat: build it", hold + 0.2);
  for (let i = 0; i < 120; i++) out += step(hold + 5 + i * 25, 30000);
  out += said("Halfway through the work for the planning chat", hold + 3100);
  const turn = { since: hold, elsewhere: true, asked: false, what: "From the planning chat" };
  const live = (s, t) => fs.writeFileSync(path.join(claude, "live.json"), JSON.stringify({ state: s, pending: [], queue: [], tasks: [], partial: "", activity: null, thinking: false, conversation: CONV, turn: t }));
  const status = (s) => fs.writeFileSync(path.join(state, "status", ID), s);
  fs.writeFileSync(path.join(state, "sessions", `${ID}.json`), JSON.stringify({ id: ID, repo: "proj", name: "held", branch: "held", path: WT, engine: "chat", title: "Held: at work for another chat", created: Math.floor(t0) }));
  fs.writeFileSync(path.join(claude, "conversation"), CONV);
  return {
    hold() { fs.writeFileSync(file, out); live("working", turn); status("working"); },
    end() { fs.appendFileSync(file, said("Built: everything the planning chat asked for.", hold + 3200)); live("idle", null); status("idle"); },
  };
}

async function run(browser, layout, port, chat) {
  chat.hold();
  const ctx = await browser.newContext({ ...LAYOUTS[layout], baseURL: `http://127.0.0.1:${port}` });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "standalone", { get: () => true });
    try { localStorage.setItem("tour", "1"); localStorage.setItem("amarchy-push", "no"); } catch (e) {}
    window.__text = () => (document.querySelector(".chat-conv") || { innerText: "" }).innerText;
    window.__chat = () => (app.desk ? desk.chat : app.session && app.session.chat);
  });
  await p.goto("/#/today");
  await until(p, (id) => typeof app !== "undefined" && app.view && app.view.sessions.some((s) => s.id === id), ID);
  const t0 = Date.now();
  await p.evaluate((id) => openSession(id), ID).catch(() => p.goto(`/#/s/${ID}`));
  const there = await until(p, () => /Its answer 39/.test(__text()), null, 5000);
  const ms = Date.now() - t0;
  await sleep(400);
  const text = await p.evaluate(() => __text());
  await p.screenshot({ path: path.join(SHOTS, `${layout}-opened.png`) });
  check(layout, there, `opened, its conversation is there (${there ? `${ms} ms` : JSON.stringify(text.slice(0, 90))})`);
  check(layout, /Your message 39/.test(text), "what you last wrote too");
  const seen = await p.evaluate(() => { const el = [...document.querySelectorAll(".chat-conv .msg")].pop(); const r = el && el.getBoundingClientRect(); return !!r && r.bottom > 0 && r.top < innerHeight; });
  check(layout, seen, "on the screen, nothing to press");
  check(layout, !/planning chat/.test(text), "the turn at work for another chat isn't shown yet");

  const first = await p.evaluate(() => Math.min(...[...__text().matchAll(/Your message (\d+)/g)].map((m) => +m[1])));
  let pressed = 0, low = first;
  while (pressed < 5 && await p.evaluate(() => !!document.querySelector(".chat-conv .earlier"))) {
    const was = low;
    await p.evaluate(() => document.querySelector(".chat-conv .earlier").click());
    await until(p, (w) => Math.min(...[...__text().matchAll(/Your message (\d+)/g)].map((m) => +m[1])) < w || !document.querySelector(".chat-conv .earlier"), was, 4000);
    low = await p.evaluate(() => Math.min(...[...__text().matchAll(/Your message (\d+)/g)].map((m) => +m[1])));
    if (low >= was) break;
    pressed++;
  }
  check(layout, pressed > 0 && low === 0, `Show earlier messages brings more each time, to the first (${first} → ${low}, ${pressed} pressed)`);

  chat.end();
  const ended = await until(p, () => /Built: everything the planning chat asked for/.test(__text()), null, 6000);
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, `${layout}-ended.png`) });
  check(layout, ended, "it ends: its reply comes in by itself");
  check(layout, !errors.length, `no page errors (${errors.join("; ")})`);
  await ctx.close();
}

(async () => {
  const pw = loadPlaywright();
  const home = homes.home("held-turn-view");
  const chat = setUp(home);
  chat.hold();
  const port = await freePort();
  const srv = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome(), args: ["--disable-audio-output"] });
  try {
    for (const layout of ["phone", "wide"]) {
      if (ONLY && ONLY !== layout) continue;
      console.log(layout);
      await run(browser, layout, port, chat).catch((e) => check(layout, false, `crashed: ${e.stack}`));
    }
  } finally {
    await browser.close();
    srv.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll held-turn-view checks passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
