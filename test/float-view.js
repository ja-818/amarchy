// Nothing you read floats on the bare ground of a light theme (ui.css
// --float-on): its ground lets the wallpaper through (app.css --ground-alpha),
// so every word sits on a box: a list's heading a strip as wide as its
// cards, the tab not on and a chat's head buttons and name in a box, Claude's
// words outside a card in one, a note, the working line ("Thinking…"),
// New chat's title and pickers, the side panel's tabs, Details and Changes.
// Screen by screen (the board's two tabs, New chat, a chat with a reply, a
// note and the working line, its side panel, an agent's chat), on the phone
// and a computer. A dark theme as it was: none of those boxes (--float-on
// 0), its ground solid enough. With screenshots.
//
//   node test/float-view.js          both layouts
//   node test/float-view.js phone    one layout (phone | wide)
//
// Needs what test/today-view.js needs. Exits 0 when every check passed.

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)
const { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures, CHATS, T, NOW } = require("./today-view.js");

const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "float-view-"));
const ONLY = process.argv[2];
const at = (s) => new Date((NOW - s) * 1000).toISOString();
const WORK = [
  { kind: "user", text: "The background on light themes feels milky", turn: true, key: "w1:0", at: at(900) },
  { kind: "claude", text: "Looking at which words sit right on the wallpaper.", key: "w2:0", at: at(880) },
  { kind: "note", text: "Compacted the conversation", key: "n1:0", at: at(870) },
  { kind: "claude", text: "Every word sits on a box now.\n\n```brief\nChecked: both layouts\nYou: Nothing\n```\n\n## The headings are strips\n\nAs wide as their cards.\n\n```goal state=\"done\"\nReadable\n```", key: "w3:0", at: at(860) },
  { kind: "user", text: "And while it works?", turn: true, key: "w4:0", at: at(100) },
];
const SCOUT = { id: "scout-scout", repo: "scout", name: "scout", task: "Scout", status: "idle", engine: "chat", path: "/tmp/sc", assistant: "agent",
                assistant_name: "Scout", picture: "", chime: "fairy", today: T({}), said: "Both are on my board.", said_at: Math.floor(NOW - 120), unread: 0 };
const BUBBLES = [{ kind: "user", text: "Anything new on the launch?", turn: true, key: "u0:0", at: at(600) },
                 { kind: "claude", text: "Yes: two drafts are ready, and one needs your eye.", key: "c0:0", at: at(590) }];
const CHANGES = { base: "main", since: "0741740abc", files: [{ path: "app/ui.css", status: "modified", add: 12, del: 3, lines: [] }],
                  commits: [{ sha: "d0d438f", subject: "Light themes: the ground at 46%", at: NOW - 600 }] };
const sse = (ev) => `retry: 600000\n\n${ev.map(([t, d]) => `event: ${t}\ndata: ${JSON.stringify(d)}\n\n`).join("")}`;
const FRESH = CHATS.find((c) => c.id === "proj-fresh");

// Every word on the page with nothing behind it up to the ground (the
// page, the phone's glass, a computer's panes): where it is, and what.
const FLOATING = () => {
  const ground = new Set([document.documentElement, document.body, document.getElementById("root"),
                          ...document.querySelectorAll(".column, .tasks-board, .sidepanel, .desk-root, .stage")]);
  const clear = (bg) => !bg || bg === "transparent" || /rgba\(0, 0, 0, 0\)/.test(bg) || /\/ 0\)$/.test(bg);
  const boxed = (el) => { for (let e = el; e && !ground.has(e); e = e.parentElement) if (!clear(getComputedStyle(e).backgroundColor)) return true; return false; };
  const out = new Map();
  for (const el of document.querySelectorAll("body *")) {
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || (!el.offsetParent && cs.position !== "fixed")) continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(" ");
    if (!own || boxed(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const sel = (e) => e.tagName.toLowerCase() + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/).join(".") : "");
    const key = `${sel(el.parentElement)} > ${sel(el)}`;
    if (!out.has(key)) out.set(key, own.slice(0, 40));
  }
  return [...out].map(([k, v]) => `${k} "${v}"`);
};

const SCREENS = [
  ["the board's Agents", null],
  ["the board's Projects", () => boardTab("projects")],
  ["New chat", () => go("#/new")],
  ["a chat: a reply, a note, the working line", () => { go("#/today"); setTimeout(() => boardOpen("proj-fresh"), 300); }],
  ["its side panel's Details", () => (app.desk ? sideToggle("details") : false)],
  ["its side panel's Changes", () => (app.desk ? sideToggle("changes") : false)],
  ["an agent's chat", () => { if (app.desk) sideToggle(null); go("#/today"); setTimeout(() => boardOpen("scout-scout"), 300); }],
];

async function run(browser, port, layout, theme, light) {
  const p = await page(browser, layout, port, { chats: [...CHATS, SCOUT] });
  await p.route("**/api/session/proj-fresh/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream",
    body: sse([["session", FRESH], ["conversation", { reset: true, start: 0, items: WORK }],
               ["live", { state: "working", thinking: true, working_since: NOW - 130, pending: [], queue: [] }]]) }));
  await p.route("**/api/session/scout-scout/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream",
    body: sse([["session", SCOUT], ["conversation", { reset: true, start: 0, items: BUBBLES }], ["live", { state: "idle", pending: [], queue: [] }]]) }));
  await p.route("**/api/session/proj-fresh/changes*", (r) => r.fulfill({ json: CHANGES }));
  await p.goto("/#/today");
  await ready(p);
  await until(p, (dark) => getComputedStyle(document.documentElement).colorScheme === (dark ? "dark" : "light"), !light);
  await until(p, () => !!document.querySelector(".tcard[data-id]"));
  await p.addStyleTag({ content: "*, *::before, *::after { animation: none !important; transition: none !important; } .spin, .beat, .spinner { visibility: hidden !important; }" });
  // (--float-on is a calc: measured, as a length it makes)
  const on = await p.evaluate(() => { const d = document.createElement("div"); d.style.cssText = "position:absolute;width:calc(var(--float-on) * 100px)";
                                      document.body.append(d); const w = d.offsetWidth; d.remove(); return w / 100; });
  check(`${layout}, ${theme}`, on === (light ? 1 : 0), `${light ? "a light theme: what floats boxed" : "a dark theme: nothing boxed that wasn't"} (--float-on ${on})`);
  let n = 0;
  for (const [name, act] of SCREENS) {
    const where = `${layout}, ${theme}, ${name}`;
    if (act) {
      const went = await p.evaluate(act);
      if (went === false) continue;       // (a computer's side panel only)
      await sleep(1500);
    }
    if (name.startsWith("a chat")) check(where, await until(p, () => !!document.querySelector(".working .now") && [...document.querySelectorAll(".chat .msg.note")].some((m) => m.offsetParent)),
                                         "the working line and a note are there");
    const words = await p.evaluate(FLOATING);
    if (light) check(where, words.length === 0, `no word floats on the bare ground (${words.join(" | ")})`);
    else check(where, words.length > 0, `as it was: its headings and the like bare on its ground (${words.length}: ${words.slice(0, 2).join(" | ")})`);
    await p.screenshot({ path: path.join(SHOTS, `${layout}-${theme}-${++n}.png`) });
  }
  check(`${layout}, ${theme}`, p.errors.length === 0, `no page errors (${p.errors.join(" | ").slice(0, 300)})`);
  await p.context().close();
}

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("float-view");
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    for (const [theme, light] of [["catppuccin-latte", true], ["flexoki-light", true], ["tokyo-night", false]]) {
      const r = await fetch(`http://127.0.0.1:${port}/api/look`, { method: "POST", headers: { "Content-Type": "application/json", Origin: `http://127.0.0.1:${port}` },
                                                                   body: JSON.stringify({ theme }) });
      if (!r.ok) throw new Error(`wearing ${theme}: ${r.status}`);
      for (const layout of ["phone", "wide"]) {
        if (ONLY && ONLY !== layout) continue;
        console.log(`${layout}, ${theme}`);
        await run(browser, port, layout, theme, light).catch((e) => check(`${layout}, ${theme}`, false, `crashed: ${e.stack}`));
      }
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
