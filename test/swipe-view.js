// A swipe sideways (app/ui.js uiSwipe), in the real app: two fingers on a
// trackpad, or one on a phone's screen. Left to right is back, right to left
// is on.
//
//   In a chat: back to the board, on the tab it was on, what you were writing
//   kept; right to left there, nothing. On the board: right to left, into the
//   chat you left (none left yet: nothing, never a chat you hadn't opened);
//   left to right, nothing. New chat: back to the board. A menu, a sheet over
//   the page: that goes first, the chat stays. A picture: the one before, the
//   next. The phone's terminal: its chat.
//   Not a swipe: up and down (nor a crooked one), a short one, one dragged
//   back, code wider than the chat, that scrolls that way (nor the flick after the one that
//   brought it to its start), a pinch, Shift and a wheel, a mouse's wheel
//   pushed sideways, a finger held first, in the box, or with words selected.
//   What glides on after a swipe did it does nothing more; swiped again after
//   scrolling, while the page still glides, it's a swipe. Scrolling the
//   traditional way (the desktop app says so): left to right is back too.
//
// The phone's layout and the wide one, with screenshots of its arrow.
//
//   node test/swipe-view.js          both
//   node test/swipe-view.js wide     one (phone | wide)
//
// Needs what test/today-view.js needs (Chromium, playwright-core). It starts
// its own app server from this checkout's bin/amarchy, with a home of its
// own. Exits 0 when every check passed. (A real trackpad's events, through a
// desktop, into Chromium and the desktop app's WebKitGTK: test/swipe-trackpad.py.)

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)
const { loadPlaywright, freePort, startServer, findChrome, until, sleep, check, failures, T } = require("./today-view.js");

const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "swipe-view-"));
const ONLY = process.argv[2];
const LAYOUTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1280, height: 800 } },
};

const ID = "proj-swipe", TWO = "proj-other";
const CHATS = [
  { id: ID, repo: "proj", name: "swipe", task: "Fix: the login loop", status: "idle", engine: "chat", path: "/tmp/k", today: T({ goal: "Fix the login loop" }) },
  { id: TWO, repo: "proj", name: "other", task: "Docs: the keys page", status: "idle", engine: "chat", path: "/tmp/o", today: T({ goal: "Write the keys page" }) },
];
const longLine = `\`\`\`sh\necho ${Array.from({ length: 60 }, (_, i) => `word-${i + 1}`).join(" ")}\n\`\`\``;
const paras = Array.from({ length: 30 }, (_, i) => `Paragraph ${i + 1}: words enough to make it longer than a phone or a computer's screen.`).join("\n\n");
const ITEMS = [{ kind: "user", text: "Plan it", turn: true, key: "u1:0", rec: "u1", at: "" },
               { kind: "claude", text: `The plan is done.\n\n${paras}\n\n${longLine}\n\nThat's all.`, key: "c1:0", at: "" }];

async function page(browser, layout, port) {
  const ctx = await browser.newContext({ ...LAYOUTS[layout], baseURL: `http://127.0.0.1:${port}` });
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  p.cdp = await ctx.newCDPSession(p);
  p.finger = layout === "phone";
  await p.route("**/api/session/*/stream", (r) => {
    const id = decodeURIComponent(new URL(r.request().url()).pathname.split("/")[3]);
    const ev = (name, data) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
    r.fulfill({ status: 200, contentType: "text/event-stream",
                body: `retry: 600000\n\n${ev("session", CHATS.find((x) => x.id === id) || CHATS[0])}${ev("live", { state: "idle", pending: [], queue: [] })}${ev("conversation", { reset: true, items: ITEMS, start: 0 })}${ev("screen", { live: true })}` });
  });
  await p.route("**/api/session/*/composer", (r) => r.fulfill({ json: { engine: "chat", commands: [], models: [], model: "opus", mode: "default" } }));
  await p.route("**/api/session/*/agent", (r) => r.fulfill({ json: { agent: {}, live: {} } }));
  await p.route("**/api/session/*/seen", (r) => r.fulfill({ json: { ok: true } }));
  await p.addInitScript(({ chats }) => {
    Object.defineProperty(Navigator.prototype, "standalone", { get: () => true });
    try { localStorage.setItem("tour", "1"); localStorage.setItem("amarchy-push", "no"); } catch (e) { /* no storage yet */ }
    window.__chat = () => (app.desk ? desk.chat : app.session && app.session.chat);
    window.__at = () => (app.desk ? desk.current : app.session ? app.session.id : null);
    const parse = JSON.parse;
    JSON.parse = function (text, ...rest) {
      const v = parse.call(this, text, ...rest);
      if (v && typeof v === "object" && Array.isArray(v.sessions) && "share" in v) {
        v.sessions = chats.map((c) => ({ ...c, today: { ...c.today } }));
        v.projects = [{ name: "proj", sessions: chats.length }];
        v.today = { loops: [], source: "", error: "", sent: {}, assistant: null };
      }
      return v;
    };
  }, { chats: CHATS });
  return p;
}

// Two fingers on a trackpad: x units of travel to the right (as natural
// scrolling has it: what's on the page goes with them), y down, in a third of
// a second; this Chromium's page hears 12 pixels a unit.
async function pad(p, x, y = 0, { steps = 12, gap = 12, quiet = true } = {}) {
  // (Slowly at first, as fingers do.)
  const ease = Array.from({ length: steps }, (_, i) => Math.min(i + 1, 6)), all = ease.reduce((a, b) => a + b);
  for (const n of ease) { await p.mouse.wheel((-x * 12 * n) / all, (-y * 12 * n) / all); await sleep(gap); }
  if (quiet) await sleep(320);      // (its fingers off: that swipe over)
}

// One finger on the screen, from there: x to the right, y down.
async function finger(p, x, y = 0, { from = null, hold = 0, back = 0, steps = 8, lift = true } = {}) {
  const { width, height } = p.viewportSize();
  const at = from || { x: x > 0 ? 90 : width - 90, y: height / 2 };
  const to = (type, px, py) => p.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: px, y: py }] });
  await to("touchStart", at.x, at.y);
  if (hold) await sleep(hold);
  for (let i = 1; i <= steps; i++) { await to("touchMove", at.x + (x * i) / steps, at.y + (y * i) / steps); await sleep(16); }
  if (back) for (let i = 1; i <= 4; i++) { await to("touchMove", at.x + x - (back * i) / 4, at.y + y); await sleep(30); }
  if (lift) { await to("touchEnd"); await sleep(120); }
}

const back = (p) => (p.finger ? finger(p, 180) : pad(p, 200));
const on = (p) => (p.finger ? finger(p, -180) : pad(p, -200));
const at = (p) => p.evaluate(() => __at());
const opened = (p, id = ID) => until(p, (id) => __at() === id && __chat() && __chat().scroller.isConnected && !!document.querySelector(".chat .msg.claude pre"), id);
const isHome = (p) => until(p, () => !__at() && !!document.querySelector(".tcard .today-go") && !board.composing, null, 2500);
async function open(p, id = ID) {
  await p.evaluate((id) => boardOpen(id), id);
  await opened(p, id);
  await sleep(500);
}
const middle = (p, sel) => p.evaluate((sel) => {
  const el = [...document.querySelectorAll(sel)].pop();
  el.scrollIntoView({ block: "center" });
  const r = el.getBoundingClientRect();
  return { x: r.left + Math.min(r.width, innerWidth) / 2, y: r.top + r.height / 2, max: el.scrollWidth - el.clientWidth, left: el.scrollLeft };
}, sel);

async function run(browser, layout, port) {
  const p = await page(browser, layout, port);
  const ok = (good, what) => check(layout, good, what);
  const shot = (name) => p.screenshot({ path: path.join(SHOTS, `${layout}-${name}.png`) });
  await p.goto("/");
  await until(p, () => typeof app !== "undefined" && app.view && document.querySelector(".board-switch"));
  ok((await p.evaluate(() => app.desk)) === (layout === "wide"), `the ${layout} layout`);
  if (!p.finger) await p.mouse.move(640, 420);

  // The app opens on New chat: back from it, the board.
  await p.evaluate(() => { if (!board.composing) boardCompose(); });
  await sleep(200);
  await back(p);
  ok(await isHome(p), "New chat, left to right: the board");
  await p.evaluate(() => boardTab("projects"));
  await until(p, (id) => !!document.querySelector(`.tcard[data-id="${id}"] .today-go`), ID);

  // The board, no chat left yet: nothing, either way.
  await on(p);
  await sleep(200);
  ok(!(await at(p)), "the board, right to left with no chat left yet: nothing opened");
  await back(p);
  ok((await isHome(p)) && !(await p.evaluate(() => !!document.querySelector(".ui-swipe"))), "the board, left to right: nothing (it's the home), no arrow");

  // A chat: back to the board, where it was, what you wrote kept; and into it again.
  await open(p);
  await p.evaluate(() => { const c = __chat(); c.input.value = "Half a thought"; c.typed(); });
  await on(p);
  ok((await at(p)) === ID, "in a chat, right to left: nothing");
  await back(p);
  ok(await isHome(p), "in a chat, left to right: the board");
  ok(await p.evaluate(() => board.tab === "projects"), "...on the tab it was on");
  await on(p);
  ok(await opened(p), "the board, right to left: into the chat you left");
  ok(await p.evaluate(() => __chat().input.value === "Half a thought"), "...what you were writing still there");
  await sleep(400);

  // Its arrow, half way and there.
  if (p.finger) {
    await finger(p, 40, 0, { lift: false });
    ok(await p.evaluate(() => { const a = document.querySelector(".ui-swipe.back"); return a && !a.classList.contains("there"); }), "half way: its arrow, on the left, not lit");
    await shot("half");
    await p.cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 190, y: 422 }] });
    await sleep(100);
    ok(await p.evaluate(() => !!document.querySelector(".ui-swipe.back.there")), "there: its rule lit");
    await shot("there");
    await p.cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  } else {
    await pad(p, 60, 0, { steps: 8, quiet: false });
    ok(await p.evaluate(() => { const a = document.querySelector(".ui-swipe.back"); return a && !a.classList.contains("there"); }), "half way: its arrow, on the left, not lit");
    await shot("half");
  }
  await sleep(700);
  ok((await at(p)) === ID && !(await p.evaluate(() => !!document.querySelector(".ui-swipe"))), `${p.finger ? "taken by the phone" : "no further"}: nothing done, its arrow gone`);

  // Up and down, and crooked: the page scrolls, never back.
  const top = () => p.evaluate(() => Math.round(__chat().scroller.scrollTop));
  await p.evaluate(() => { __chat().scroller.scrollTop = 600; });
  await sleep(150);
  const was = await top();
  if (p.finger) await finger(p, 60, 260, { from: { x: 160, y: 300 } }); else await pad(p, 60, 200);
  await sleep(300);
  ok((await at(p)) === ID && Math.abs((await top()) - was) > 60, `down the page, crooked: it scrolls (${was} → ${await top()}), the chat stays`);

  // The box you write in keeps a finger; a trackpad over it is the page's.
  const box = await middle(p, p.finger ? "textarea" : ".chat .msg.claude");
  if (p.finger) {
    await finger(p, 180, 0, { from: { x: 90, y: box.y } });
    ok((await at(p)) === ID, "a finger along the box you write in: nothing");
    await finger(p, 180, 0, { hold: 600 });
    await p.evaluate(() => { closeSheets(); getSelection().removeAllRanges(); });
    ok((await at(p)) === ID, "a finger held first: nothing");
    await finger(p, 120, 0, { back: 110 });
    ok((await at(p)) === ID, "dragged back before it lifts: nothing");
    await p.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector(".chat .msg.claude p")); getSelection().removeAllRanges(); getSelection().addRange(r); });
    await finger(p, 180);
    ok((await at(p)) === ID, "with words selected: nothing");
    await p.evaluate(() => getSelection().removeAllRanges());
    await finger(p, 60, 0, { steps: 2 });
    ok(await isHome(p), "a quick flick, half as far: back");
    await open(p);
  } else {
    await pad(p, 50);
    ok((await at(p)) === ID, "a short one: nothing");
    await p.keyboard.down("Shift"); await pad(p, 200); await p.keyboard.up("Shift");
    ok((await at(p)) === ID, "Shift and a wheel: nothing");
    await p.keyboard.down("Control"); await pad(p, 200); await p.keyboard.up("Control");
    ok((await at(p)) === ID, "a pinch: nothing");
    for (let i = 0; i < 14; i++) {
      await p.evaluate(() => document.querySelector(".chat .msg.claude").dispatchEvent(new WheelEvent("wheel", { deltaX: -120, wheelDeltaX: 120, bubbles: true })));
      await sleep(40);
    }
    await sleep(300);
    ok((await at(p)) === ID, "a mouse's wheel pushed sideways, notch by notch: nothing");
    // Gliding down the page (its events coming still), swiped sideways: back.
    await pad(p, 0, 150, { steps: 10, quiet: false });
    for (let i = 8; i > 0; i--) { await p.mouse.wheel(0, -i * 3); await sleep(16); }
    await pad(p, 200, 0, { quiet: false });
    // ...and what glides on after it does nothing more.
    for (let i = 20; i > 0; i--) { await p.mouse.wheel(-i * 8, 0); await sleep(16); }
    ok(await isHome(p), "swiped while the page still glided down: back");
    await sleep(320);
    await open(p);
  }

  // Code wider than the chat: it scrolls, both ways; then, from its start, back.
  const code = async () => middle(p, ".chat .msg.claude pre");
  let t = await code();
  await sleep(200);
  ok(t.max > 100, `code wider than the chat (${t.max}px more)`);
  const over = async (x) => {
    if (p.finger) return finger(p, x, 0, { from: { x: x > 0 ? 90 : 300, y: t.y } });
    await p.mouse.move(t.x, t.y);
    return pad(p, x);
  };
  await over(-200);
  await sleep(300);
  t = await code();
  ok(t.left > 20 && (await at(p)) === ID, `on it, right to left: it scrolls (${Math.round(t.left)}px)`);
  await over(200);
  await over(200);
  ok((await at(p)) === ID, "left to right, twice in a row: back to its start, the chat stays");
  await p.evaluate(() => { [...document.querySelectorAll(".chat .msg.claude pre")].pop().scrollLeft = 0; });
  await sleep(1500);
  await over(200);
  ok(await isHome(p), "at its start a while: back");
  if (!p.finger) await p.mouse.move(640, 420);

  // What's over the page goes first; the chat stays.
  await open(p);
  await p.evaluate(() => { showKeys(); });
  await sleep(200);
  if (p.finger) await shot("keys");
  await back(p);
  ok((await at(p)) === ID && !(await p.evaluate(() => !!document.querySelector(".sheet-back"))), "a sheet over the chat: the sheet goes, the chat stays");
  if (!p.finger) {
    await p.evaluate(() => { deskMenu(); });
    await sleep(150);
    await back(p);
    ok((await at(p)) === ID && !(await p.evaluate(() => !!document.querySelector(".picker-back"))), "the menu over it: the menu goes, the chat stays");
  }
  // Pictures: the next, the one before.
  await p.evaluate(() => { const px = (c) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${c}"/></svg>`)}`;
    uiPhoto([{ src: px("teal"), label: "Image 1" }, { src: px("purple"), label: "Image 2" }, { src: px("olive"), label: "Image 3" }]); });
  const pic = () => p.evaluate(() => (document.querySelector(".ui-photo-label") || {}).textContent || "");
  await on(p);
  ok(/^Image 2/.test(await pic()), `a picture, right to left: the next (${await pic()})`);
  await back(p);
  ok(/^Image 1/.test(await pic()), `left to right: the one before (${await pic()})`);
  await p.evaluate(() => closeSheets());

  if (p.finger) {
    // The phone's terminal: its chat first.
    await p.evaluate(() => app.session.setMode("terminal"));
    await sleep(300);
    await back(p);
    ok((await at(p)) === ID && await p.evaluate(() => app.session.mode === "chat"), "the chat's terminal, left to right: its chat");
    // A board's columns, one at a time: the next, the one before; before the first, the page's (back).
    const cols = await p.evaluate(() => {
      const got = [], col = (key) => ({ key, label: key, count: 0, kids: [] });
      const way = (on, dir) => {
        const el = uiKanban([col("Ideas"), col("Doing"), col("Done")], on, (k) => got.push(k));
        document.getElementById("root").append(el);
        const c = el.querySelector(".ui-kanban-cols"), step = c.uiSwipe(dir, { finger: true, target: c });
        if (typeof step === "function") step(); else got.push(String(step));
        el.remove();
      };
      way("Doing", "on"); way("Doing", "back"); way("Ideas", "back"); way("Done", "on");
      return got.join(" ");
    });
    ok(cols === "Done Ideas undefined false", `a board's columns: the next, the one before, back before the first, nothing after the last (${cols})`);
  } else {
    // Scrolling the traditional way, as the desktop app says it: the page
    // hears the other way, and left to right is back all the same.
    await p.evaluate(() => { window.amarchyDesktopTouchpad = { natural: false, speed: 1 }; });
    await pad(p, 200);
    ok((await at(p)) === ID, "the traditional way, right to left in the fingers: nothing");
    await pad(p, -200);
    ok(await isHome(p), "the traditional way, left to right in the fingers: back");
    await open(p);
    // As fast as Omarchy's (0.4): the same travel in the fingers.
    await p.evaluate(() => { window.amarchyDesktopTouchpad = { natural: true, speed: 0.4 }; });
    await pad(p, 60);
    ok(await isHome(p), "slowed to 0.4 by the desktop: the same travel, back");
    await p.evaluate(() => { delete window.amarchyDesktopTouchpad; });
  }
  ok(!p.errors.length, `no error in the page (${p.errors.join("; ") || "none"})`);
  await p.context().close();
}

// The browser's own Back is kept out by the page's overscroll-behavior: none,
// as far as a swipe gets to the page: anything inside that keeps it sideways
// (overscroll-behavior: contain, or -x) hides that from Chromium.
function pageKeepsBack() {
  const app = path.join(__dirname, "..", "app");
  const rules = fs.readdirSync(app).filter((f) => f.endsWith(".css")).flatMap((f) =>
    [...fs.readFileSync(path.join(app, f), "utf8").replace(/\/\*[^]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ f, sel: m[1].trim().replace(/\s+/g, " "), body: m[2] })));
  const root = rules.some((r) => r.sel === "html, body" && /overscroll-behavior:\s*none/.test(r.body));
  const cuts = rules.filter((r) => r.sel !== "html, body" && /overscroll-behavior(-x|-inline)?\s*:/.test(r.body)).map((r) => `${r.f}: ${r.sel}`);
  check("styles", root && !cuts.length, `the page keeps the browser's own Back out, nothing inside hides it${cuts.length ? ` (${cuts.join("; ")})` : ""}`);
}

(async () => {
  pageKeepsBack();
  const pw = loadPlaywright();
  const home = homes.home("swipe-view");
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome(), args: ["--disable-audio-output"] });
  try {
    // (Each its own page, at once.)
    await Promise.all(Object.keys(LAYOUTS).filter((l) => !ONLY || ONLY === l).map((layout) =>
      run(browser, layout, port).catch((e) => check(layout, false, `crashed: ${e.stack}`))));
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(`screenshots in ${SHOTS}`);
  console.log(failures.length ? `\n${failures.length} failed:\n${failures.map((f) => `  ${f}`).join("\n")}` : "\nAll good.");
  process.exit(failures.length ? 1 : 0);
})();
