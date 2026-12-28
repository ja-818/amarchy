// The permissions your agents answer (bin/amarchy, "permissions your agents
// answer"), as you see them in the real app: a chat stopped at one, while an
// agent looks, is at work ("Jaken checks its permission"), not your move; its
// card inside says who's checking and that you can answer first, then the line
// it left you, in its place (what you were writing stays); what it answered is
// a note in the chat, where it happened. With screenshots.
//
//   node test/permissions-view.js          both layouts
//   node test/permissions-view.js wide     one (phone | wide)
//
// Needs what test/today-view.js needs (Chromium, playwright-core). It starts
// its own app server from this checkout's bin/amarchy, with a home of its
// own. Exits 0 when every check passed. (The rest: test/permissions.py.)

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)
const { loadPlaywright, freePort, startServer, findChrome, until, sleep, check, failures, T } = require("./today-view.js");

const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "permissions-view-"));
const ONLY = process.argv[2];
const LAYOUTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1280, height: 800 } },
};

const REASON = "Contains simple_expansion";
const ask = (id) => [{ request_id: id, tool: "Bash", reason: REASON, tool_use_id: `tu-${id}`, answered: {}, suggestions: [],
                       input: { command: "rm -rf ./test-dist && ./install.sh --root ./test-root", description: "Rebuild the test copy" } }];
const review = (request_id, state, words = "") => ({ request_id, by: "me-jaken", name: "Jaken", state, words });
const LINE = "Deletes the March backup, the only copy there is: allow it only if you have another";
const user = (n, text) => ({ kind: "user", text, turn: true, key: `u${n}:0`, rec: `u${n}`, at: "" });
const claude = (n, text) => ({ kind: "claude", text, key: `c${n}:0`, at: "" });
const note = (n, text) => ({ kind: "note", text, key: `n${n}:0`, at: "" });
const ITEMS = [user(1, "Test the installer"), claude(1, "The test copy is built. Now the installer, on it.")];
const LOOK = "proj-look", PASSED = "proj-passed", DONE = "proj-done";
const base = (id, name, task) => ({ id, repo: "proj", name, task, engine: "chat", path: `/tmp/${name}`, harness: "claude", today: T({}) });
const CHATS = [
  { ...base(LOOK, "look", "Mesa: crash fix"), status: "working", asks: "", permission: null, review: review("req-look", "looking"), pending: ask("req-look") },
  { ...base(PASSED, "passed", "Backups: clean-up"), status: "waiting", asks: `Claude asks to run rm. Jaken: ${LINE}`, permission: { request_id: "req-passed", tool: "Bash" },
    review: review("req-passed", "passed", LINE), pending: ask("req-passed") },
  { ...base(DONE, "done", "Docs: the guide"), status: "idle",
    items: [...ITEMS, note(1, "Allowed by Jaken: only its own test copy, and the chat says so"), claude(2, "Installed on the test copy: it works."),
            note(2, "Changed and allowed by Gilfoyle: $D could be empty, so the folder is named whole"), claude(3, "Cleaned up.")] },
  { id: "me-jaken", repo: "me", name: "jaken", task: "Jaken", status: "idle", engine: "chat", path: "/tmp/j", assistant: "main", assistant_name: "Jaken", said: "Morning.", today: T({}) },
];

async function page(browser, layout, port) {
  const ctx = await browser.newContext({ ...LAYOUTS[layout], baseURL: `http://127.0.0.1:${port}` });
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  p.sent = [];
  await p.route("**/api/session/*/stream", (r) => {
    const id = decodeURIComponent(new URL(r.request().url()).pathname.split("/")[3]);
    const c = CHATS.find((x) => x.id === id) || CHATS[0];
    const ev = (name, data) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
    r.fulfill({ status: 200, contentType: "text/event-stream",
                body: `retry: 600000\n\n${ev("session", c)}${ev("live", c.pending ? { state: "waiting", pending: c.pending, queue: [] } : { state: "idle", pending: [], queue: [] })}${ev("conversation", { reset: true, items: c.items || ITEMS, start: 0 })}${ev("screen", { live: true })}` });
  });
  await p.route("**/api/session/*/answer", (r) => { p.sent.push(r.request().postDataJSON()); r.fulfill({ json: { ok: true } }); });
  await p.route("**/api/session/*/composer", (r) => r.fulfill({ json: { engine: "chat", commands: [], models: [], model: "opus", mode: "default" } }));
  await p.route("**/api/session/*/agent", (r) => r.fulfill({ json: { agent: {}, live: {} } }));
  await p.route("**/api/session/*/seen", (r) => r.fulfill({ json: { ok: true } }));
  await p.addInitScript(({ chats }) => {
    Object.defineProperty(Navigator.prototype, "standalone", { get: () => true });
    try { localStorage.setItem("tour", "1"); localStorage.setItem("amarchy-push", "no"); } catch (e) { /* no storage yet */ }
    window.__chat = () => (app.desk ? desk.chat : app.session && app.session.chat);
    const parse = JSON.parse;
    JSON.parse = function (text, ...rest) {
      const v = parse.call(this, text, ...rest);
      if (v && typeof v === "object" && Array.isArray(v.sessions) && "share" in v) {
        v.sessions = chats.map((c) => ({ ...c, today: { ...c.today } }));
        v.projects = [{ name: "proj", sessions: chats.length }];
        v.today = { loops: [], source: "", error: "", sent: {}, assistant: { id: "me-jaken", name: "Jaken" } };
      }
      return v;
    };
  }, { chats: CHATS });
  return p;
}

const opened = (p, id) => until(p, (id) => { const c = __chat(); return c && c.id === id && c.scroller.isConnected && !!document.querySelector(".chat .msg.claude"); }, id);
const open = async (p, id) => { await p.evaluate((id) => go(`#/s/${id}`), id); await opened(p, id); await sleep(600); };
const card = (p) => p.evaluate(() => {
  const el = __chat().dock.querySelector(".card.permission"), r = el && el.querySelector(".card-review");
  if (!el) return null;
  const box = r.getBoundingClientRect(), cb = el.getBoundingClientRect();
  return { said: r.hidden ? "" : r.innerText, live: r.getAttribute("role") === "status", inside: r.hidden || (box.left >= cb.left && box.right <= cb.right + 0.5 && box.height > 0),
           buttons: [...el.querySelectorAll("button")].filter((b) => b.offsetParent).map((b) => b.innerText.trim()), top: Math.round(cb.top) };
});
// The chat's row again, as its stream sends it when what the agent says changes.
const row = (p, more) => p.evaluate((more) => { const c = __chat(); c.row = { ...c.row, ...more }; c.renderDock(); c.renderTail(); }, more);

async function run(browser, layout, port) {
  const as = layout;
  const p = await page(browser, layout, port);
  await p.goto("/");
  await until(p, () => typeof app !== "undefined" && app.view && document.querySelector(".tcard .today-go"));
  const shot = (name) => p.screenshot({ path: path.join(SHOTS, `${layout}-${name}.png`) });
  check(as, (await p.evaluate(() => app.desk)) === (layout === "wide"), `the ${layout === "wide" ? "wide" : "phone"} layout`);

  // The list: one an agent looks at is at work, one it left you is your move, with its line.
  await p.click('.board-switch [data-tab="projects"]');
  await until(p, (id) => !!document.querySelector(`.today-home-projects .tcard[data-id="${id}"]`), PASSED);
  await p.evaluate(() => document.querySelectorAll(".today-home-projects details:not([open]) > summary").forEach((s) => s.click()));
  await sleep(300);
  const rowText = (id) => p.evaluate((id) => { const c = document.querySelector(`.today-home-projects .tcard[data-id="${id}"]`);
    return c ? { text: c.innerText.replace(/\s+/g, " "), allow: [...c.querySelectorAll("button")].some((b) => b.innerText.trim() === "Allow"), wide: c.scrollWidth <= c.clientWidth + 1 } : null; }, id);
  const looking = await rowText(LOOK), passed = await rowText(PASSED);
  check(as, looking && /Jaken checks it\b/.test(looking.text) && !looking.allow && looking.wide, `Jaken looks: at work, said so, nothing for you to tap (${JSON.stringify(looking)})`);
  check(as, passed && passed.allow && passed.text.includes("Deletes the March backup") && passed.wide, `left to you: your move, with what it does (${JSON.stringify(passed)})`);
  check(as, await p.evaluate(({ a, b }) => { const y = (id) => document.querySelector(`.today-home-projects .tcard[data-id="${id}"]`).closest(".today-sec, section, details");
    return y(a) !== y(b); }, { a: LOOK, b: PASSED }), "each in its own part of the list");
  await shot("list");

  // Inside: who's checking, and you can answer first.
  await open(p, LOOK);
  let c = await card(p);
  check(as, c && c.said === "Jaken is checking it for you. You can answer first." && c.live && c.inside, `the card says who's checking (${JSON.stringify(c)})`);
  check(as, c && c.buttons.includes("Allow") && c.buttons.some((b) => b.startsWith("Don't allow")), "and its buttons are there");
  const head = await p.evaluate(() => { const v = [...document.querySelectorAll(".head-state")].find((e) => e.offsetParent);
    return { state: v ? v.innerText.trim() : "", cut: !!(v && [v, ...v.querySelectorAll("*")].some((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== "visible")) }; });
  check(as, head.state === "Jaken checks it" && !head.cut, `said by the chat's name too, whole (${JSON.stringify(head)})`);
  await shot("looking");

  // You're writing why not when the agent leaves it to you: the line comes in, your words stay.
  await p.evaluate(() => [...__chat().dock.querySelectorAll(".card.permission button")].find((b) => b.innerText.startsWith("Don't allow")).click());
  await p.fill(".card.permission textarea", "Not that folder");
  await p.focus(".card.permission textarea");
  await row(p, { status: "waiting", review: review("req-look", "passed", LINE) });
  c = await card(p);
  check(as, c && c.said === `Jaken leaves it to you: ${LINE}` && c.inside, `left to you: its line, on the card (${c && c.said})`);
  check(as, await p.evaluate(() => { const t = document.querySelector(".card.permission textarea"); return t.value === "Not that folder" && document.activeElement === t; }),
        "what you were writing stays, the keys in it");
  await shot("writing");
  await row(p, { status: "waiting", review: review("req-look", "late") });
  c = await card(p);
  check(as, c && c.said === "Jaken didn't get to it: it's yours.", `it took too long: said (${c && c.said})`);
  await row(p, { status: "waiting", review: review("req-other", "passed", "of another one") });
  c = await card(p);
  check(as, c && c.said === "", `what it said of another request: not here (${c && c.said})`);

  // Opened once it's yours: its line above the buttons.
  await open(p, PASSED);
  c = await card(p);
  check(as, c && c.said === `Jaken leaves it to you: ${LINE}` && c.inside && c.buttons.includes("Allow"), `opened: its line, then the buttons (${JSON.stringify(c)})`);
  await shot("passed");

  // What agents answered, where it happened.
  await open(p, DONE);
  const notes = await p.evaluate(() => [...document.querySelectorAll(".chat .msg.note")].map((n) => ({ text: n.innerText.trim(), after: (n.previousElementSibling || {}).className || "",
    fits: n.scrollWidth <= n.clientWidth + 1 })));
  check(as, notes.length === 2 && notes[0].text.startsWith("Allowed by Jaken: ") && notes[1].text.startsWith("Changed and allowed by Gilfoyle: ") && notes.every((n) => n.fits),
        `a note each, where it happened (${JSON.stringify(notes)})`);
  await shot("notes");

  check(as, !p.errors.length, `no page errors ${p.errors.join(" | ")}`);
  await p.context().close();
}

(async () => {
  const pw = loadPlaywright();
  const home = homes.home("permissions-view");
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
  try {
    for (const layout of Object.keys(LAYOUTS)) {
      if (ONLY && ONLY !== layout) continue;
      console.log(layout);
      await run(browser, layout, port).catch((e) => check(layout, false, `crashed: ${e.stack}`));
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
