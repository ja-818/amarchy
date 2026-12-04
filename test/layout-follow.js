// The layout follows the window (app.js layoutFollow): a page that began in
// a window too narrow for the wide layout (the desktop app's, sized by the
// desktop a moment after its page started; a browser's) takes the wide one
// once the window is wide enough, in place, where it was: on a chat, its
// head as wide as the page's column with the side panel's tabs, its
// conversation still there; on the board, the board. Nothing loaded again.
// A layout picked by hand stays; a phone never gets the wide one; the wide
// one never goes back to the phone's (it fits a narrow window itself).
// (Julian's M5, 2026-12-04: after an update the desktop app's window kept
// the phone layout at 1728 px, a chat's head the whole width.)
//
//   node test/layout-follow.js
//
// Needs what test/today-view.js needs. Exits 0 when every check passed.

"use strict";

const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)
const { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures, CHATS, NOW } = require("./today-view.js");

const at = (s) => new Date((NOW - s) * 1000).toISOString();
const WORK = [
  { kind: "user", text: "The head is the whole width", turn: true, key: "w1:0", at: at(900) },
  { kind: "claude", text: "Looking at how the layout is picked.", key: "w2:0", at: at(880) },
];
const sse = (ev) => `retry: 600000\n\n${ev.map(([t, d]) => `event: ${t}\ndata: ${JSON.stringify(d)}\n\n`).join("")}`;
const FRESH = CHATS.find((c) => c.id === "proj-fresh");

const shape = (p) => p.evaluate(() => {
  const head = [...document.querySelectorAll(".chat-head")].find((e) => e.offsetParent);
  const r = head && head.getBoundingClientRect();
  return { desk: app.desk, body: document.body.classList.contains("desk"), here: location.hash,
           head: head ? { cls: head.className, x: Math.round(r.x), w: Math.round(r.width) } : null,
           tabs: !!document.querySelector(".side-tab"), said: [...document.querySelectorAll(".chat .msg")].filter((m) => m.offsetParent).length,
           board: !!document.querySelector(".desk-root .tcard[data-id]") };
});

async function open(browser, port, { layout = "wide", width = 860, hash = "#/s/proj-fresh", picked = "" } = {}) {
  const p = await page(browser, layout, port);
  await p.route("**/api/session/proj-fresh/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream",
    body: sse([["session", FRESH], ["conversation", { reset: true, start: 0, items: WORK }], ["live", { state: "idle", pending: [], queue: [] }]]) }));
  if (picked) await p.addInitScript((v) => localStorage.setItem("layout", v), picked);
  if (layout === "wide") await p.setViewportSize({ width, height: 1000 });
  await p.goto(`/${hash}`);
  await ready(p);
  await sleep(800);
  return p;
}

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("layout-follow");
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    // ---- a chat, the window narrow when the page began, then wide.
    let where = "a chat, narrow then wide";
    let p = await open(browser, port);
    let s = await shape(p);
    check(where, !s.desk && s.head && /phone-head/.test(s.head.cls) && s.said > 0, `began narrow: the phone layout, its chat (${JSON.stringify(s)})`);
    await p.setViewportSize({ width: 1728, height: 1000 });
    check(where, await until(p, () => app.desk && !!document.querySelector(".desk-head .side-tab, .desk-root .side-tab")), "widened: the wide layout, in place");
    await sleep(800);
    s = await shape(p);
    check(where, s.body && s.head && /desk-head/.test(s.head.cls) && s.head.w === 880 && s.head.x === 424,
          `its head as wide as the page's column, centered, as on the board (${JSON.stringify(s.head)})`);
    check(where, s.tabs && s.said > 0 && s.here === "#/s/proj-fresh", `the side panel's tabs, its conversation there, the same address (${JSON.stringify(s)})`);
    check(where, await p.evaluate(() => performance.getEntriesByType("navigation").length === 1 && !document.querySelector(".phone-head")),
          "nothing loaded again, no phone head left behind");
    await p.evaluate(() => boardBack());
    check(where, await until(p, () => !desk.current && !!document.querySelector(".desk-root .tcard[data-id]")), "back: the board, in the wide layout");
    await p.evaluate(() => boardOpen("proj-fresh"));
    check(where, await until(p, () => desk.current === "proj-fresh" && [...document.querySelectorAll(".chat .msg")].some((m) => m.offsetParent)), "and its chat again");
    await p.setViewportSize({ width: 860, height: 1000 });
    await sleep(600);
    check(where, await p.evaluate(() => app.desk), "narrow again: the wide layout stays (it fits a narrow window itself)");
    check(where, p.errors.length === 0, `no page errors (${p.errors.join(" | ").slice(0, 300)})`);
    await p.context().close();

    // ---- the board, narrow then wide.
    where = "the board, narrow then wide";
    p = await open(browser, port, { hash: "#/today" });
    check(where, !(await shape(p)).desk && await until(p, () => !!document.querySelector(".tcard[data-id]")), "began narrow: the phone layout's board");
    await p.setViewportSize({ width: 1600, height: 1000 });
    check(where, await until(p, () => app.desk && !!document.querySelector(".desk-root .tcard[data-id]")), "widened: the board in the wide layout");
    s = await shape(p);
    check(where, s.here === "#/today" && p.errors.length === 0, `the same address, no page errors (${s.here} ${p.errors.join(" | ").slice(0, 200)})`);
    await p.context().close();

    // ---- the phone layout picked by hand: it stays.
    where = "phone picked by hand";
    p = await open(browser, port, { picked: "phone" });
    await p.setViewportSize({ width: 1728, height: 1000 });
    await sleep(1000);
    check(where, !(await shape(p)).desk, "widened: still the phone layout, as picked");
    await p.context().close();

    // ---- a phone: never the wide layout, however wide.
    where = "a phone";
    p = await open(browser, port, { layout: "phone" });
    await p.setViewportSize({ width: 1400, height: 900 });
    await sleep(1000);
    check(where, !(await shape(p)).desk, "turned wide: the phone layout still (a finger, no pointer)");
    await p.context().close();
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : "\nAll passed.");
  process.exit(failures.length ? 1 : 0);
})();
