// A Gemini chat whose Google sign-in has ended, on the phone and on a
// computer alike: its card on the board says Sign in (never "Working" for
// nothing) with a Sign in button; its chat's dock is a card, "Sign in to
// Google again", over what you sent (waiting in its queue). Sign in opens
// Google's sign-in (a link, then the code it gives), and once it took,
// Gemini goes on. Signed in already some other way, the button just lets it
// go on. Settings → Machines says Google's sign-in is out. With screenshots.
//
//   node test/gemini-signin-view.js          both layouts
//   node test/gemini-signin-view.js phone    one layout (phone | wide)
//
// Needs what test/today-view.js needs. Exits 0 when every check passed.

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)
const { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures, CHATS, T, NOW } = require("./today-view.js");

const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "gemini-signin-view-"));
const ONLY = process.argv[2];
const ASK = "Sign in to Google again: Gemini can't go on until you do";
const SENT = "There's an 8000 character limit and I can't send files into the chat";

const GEM = { id: "proj-gem", repo: "proj", name: "gem", task: "Chat: file and image parity", status: "waiting", engine: "chat",
              harness: "gemini", path: "/tmp/gem", today: T({ goal: "Chat file and image parity", state: "working" }),
              signin: "google", asks: ASK, permission: null };
const LIVE = { state: "idle", model: null, effort: null, permission_mode: "default", partial: "", thinking: false, activity: null,
               pending: [], signin: "google", error: "Authentication required",
               queue: [{ uuid: "q1", text: SENT, images: 0, at: NOW - 60 }] };
const COMPOSER = { engine: "chat", harness: "gemini", models: [], model: "gemini-4-neon", effort: "high", mode: "default", up: true, commands: [] };
const sse = (events) => `retry: 600000\n\n${events.map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`).join("")}`;
const toastText = (p) => p.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.innerText).join(" | "));

async function run(browser, port, layout) {
  const where = layout;
  const p = await page(browser, layout, port, { chats: [GEM, ...CHATS] });
  // This machine's Google sign-in is out (the board's machines say it).
  await p.addInitScript(() => {
    const parse = JSON.parse;
    JSON.parse = function (text, ...rest) {
      const v = parse.call(this, text, ...rest);
      if (v && typeof v === "object" && Array.isArray(v.sessions) && "share" in v) {
        v.signin = { ...(v.signin || {}), google: window.__google || "out" };
        for (const m of v.machines || []) if (m.me) m.google = window.__google || "out";
        v.gemini = { ready: true, why: "", installed: true };
      }
      return v;
    };
  });
  await p.route("**/api/session/proj-gem/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream",
    body: sse([["session", GEM], ["conversation", { reset: true, start: 0, items: [] }], ["live", LIVE]]) }));
  await p.route("**/api/session/proj-gem/composer", (r) => r.fulfill({ json: COMPOSER }));
  // Google's sign-in, as the host answers it: not signed in; its link; the code taken, Gemini started again.
  const signins = [];
  await p.route("**/api/signin/google", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: { signed_in: false, who: null, login: null } });
    const b = r.request().postDataJSON();
    signins.push(b);
    if (b.do === "check") return r.fulfill({ json: p.signedIn ? { signed_in: true, who: "you@example.com", login: null,
                                                                  restarted: p.restarted !== undefined ? p.restarted : ["proj-gem"] }
                                                              : { signed_in: false, who: null, login: null, restarted: [] } });
    if (b.do === "login") return r.fulfill({ json: { url: "https://accounts.google.com/o/oauth2/auth?client_id=x&scope=cloud-platform", code: null, since: NOW, error: null } });
    if (b.do === "code") return r.fulfill({ json: { signed_in: true, who: "you@example.com", restarted: ["proj-gem"] } });
    return r.fulfill({ json: {} });
  });
  await p.goto("/#/today");
  await ready(p);

  // Its card on the board: Sign in, in words, with its button.
  await p.evaluate(() => boardTab("projects"));
  const card = ".board-today .tcard[data-id=proj-gem]";
  check(where, await until(p, ({ sel, ask }) => ((document.querySelector(sel) || {}).innerText || "").includes(ask), { sel: card, ask: ASK }),
    "its card on the board says what it needs: sign in to Google again");
  const cardText = await p.evaluate((sel) => document.querySelector(sel).innerText, card);
  check(where, /Sign in/.test(cardText) && !/Working/.test(cardText), `its pill says Sign in, never Working (${cardText.replace(/\s+/g, " ").slice(0, 120)})`);
  const buttons = await p.evaluate((sel) => [...document.querySelectorAll(`${sel} button`)].filter((b) => b.offsetParent).map((b) => b.innerText.trim()), card);
  check(where, buttons.includes("Sign in") && buttons.includes("Open"), `its buttons: Sign in, Open (${buttons.join(" | ")})`);
  await p.evaluate((sel) => document.querySelector(sel).scrollIntoView({ block: "center" }), card);
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, `${where}-signin-card.png`) });

  // Sign in from the card: not signed in yet, so Google's sign-in opens.
  await p.evaluate((sel) => [...document.querySelectorAll(`${sel} button`)].find((b) => b.innerText.trim() === "Sign in").click(), card);
  check(where, await until(p, () => [...document.querySelectorAll(".sheet")].some((s) => /Sign in to Google/.test(s.innerText) && /Open the sign-in page/.test(s.innerText))),
    "Sign in opens Google's sign-in: its link, then the code");
  check(where, signins[0] && signins[0].do === "check" && signins[1] && signins[1].do === "login", `it looked first, then started it (${signins.map((s) => s.do).join(", ")})`);
  const link = await p.evaluate(() => { const a = [...document.querySelectorAll(".sheet a")].find((x) => /Open the sign-in page/.test(x.innerText)); return a && a.href; });
  check(where, /^https:\/\/accounts\.google\.com\/o\/oauth2\/auth/.test(link || ""), `the link is Google's (${link})`);
  const sheetText = await p.evaluate(() => [...document.querySelectorAll(".sheet")].map((s) => s.innerText).join(" "));
  check(where, /Gemini uses/.test(sheetText), "it says what it's for: the account Gemini uses");
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, `${where}-signin-sheet.png`) });
  await p.evaluate(() => { const f = [...document.querySelectorAll(".sheet input")].find((x) => x.offsetParent); f.value = "4/0Abc-code"; });
  await p.evaluate(() => [...document.querySelectorAll(".sheet button")].find((b) => b.innerText.trim() === "Sign in").click());
  check(where, await until(p, () => /Google is signed in on .+ as you@example\.com: Gemini goes on/.test([...document.querySelectorAll(".toast")].map((t) => t.innerText).join(" "))),
    `the code taken: signed in, Gemini goes on (${await toastText(p)})`);
  check(where, signins.some((s) => s.do === "code" && s.code === "4/0Abc-code"), "the code went to the host");
  check(where, await until(p, () => ![...document.querySelectorAll(".sheet")].some((s) => /Sign in to Google/.test(s.innerText))), "the sheet closes");

  // Its chat: the card in the dock, over what you sent.
  await p.evaluate(() => todayOpen(row("proj-gem")));
  check(where, await until(p, () => { const c = app.desk ? desk.chat : app.session && app.session.chat; return c && c.id === "proj-gem" && c.live; }), "its chat opens");
  check(where, await until(p, () => [...document.querySelectorAll(".chat .dock .card.signin .title")].some((t) => t.offsetParent && t.innerText === "Sign in to Google again")),
    "its dock: Sign in to Google again");
  const dock = await p.evaluate(() => [...document.querySelectorAll(".chat .dock .card.signin")].filter((x) => x.offsetParent).map((x) => x.innerText).join(" "));
  check(where, /Gemini can't go on until you do/.test(dock) && /What you send waits/.test(dock) && /Sign in to Google/.test(dock),
    `it says why, that what you send waits, and how (${dock.replace(/\s+/g, " ").slice(0, 160)})`);
  check(where, !/Claude/.test(dock), "never says Claude");
  check(where, await until(p, (t) => [...document.querySelectorAll(".chat .dock .queued")].some((q) => q.offsetParent && q.innerText.includes(t.slice(0, 40))
    && /Will send once Gemini is signed in/.test(q.innerText)), SENT), "what you sent shows under it, waiting until Gemini is signed in");
  check(where, await p.evaluate(() => { const c = app.desk ? desk.chat : app.session.chat; return c.dock.contains(c.box) && !!c.box.offsetParent; }),
    "and the box is there: what you add waits too");
  await sleep(400);
  await p.screenshot({ path: path.join(SHOTS, `${where}-signin-chat.png`) });

  // Signed in already (gcloud in a terminal, another chat's card): its button just lets it go on.
  p.signedIn = true;
  const before = signins.length;
  await p.evaluate(() => [...document.querySelectorAll(".chat .dock .card.signin button")].find((b) => b.offsetParent && /Sign in to Google/.test(b.innerText)).click());
  check(where, await until(p, () => /Signed in already as you@example\.com: Gemini goes on/.test([...document.querySelectorAll(".toast")].map((t) => t.innerText).join(" "))),
    `signed in already: Gemini goes on, no sign-in needed (${await toastText(p)})`);
  check(where, signins.slice(before).every((s) => s.do === "check"), "nothing started");
  check(where, !(await p.evaluate(() => [...document.querySelectorAll(".sheet")].some((s) => /Sign in to Google/.test(s.innerText)))), "no sheet");

  // gcloud reports signed in, but this chat already failed with those credentials (not in restarted): opens Google's sign-in sheet.
  p.restarted = ["other-gem"];
  await p.evaluate(() => [...document.querySelectorAll(".chat .dock .card.signin button")].find((b) => b.offsetParent && /Sign in to Google/.test(b.innerText)).click());
  check(where, await until(p, () => [...document.querySelectorAll(".sheet")].some((s) => /Sign in to Google/.test(s.innerText) && /Open the sign-in page/.test(s.innerText))),
    "when this chat wasn't restarted (stale cached token), Sign in opens Google's OAuth sheet");
  await p.evaluate(() => closeSheet());
  check(where, await until(p, () => ![...document.querySelectorAll(".sheet")].some((s) => /Sign in to Google/.test(s.innerText))), "sheet closed");
  p.restarted = undefined;

  // Settings → Machines: Google's sign-in, out.
  await p.evaluate(() => { if (typeof boardBack === "function") boardBack(); });
  await p.evaluate(() => machineSheet(machinesAll()[0].name));
  check(where, await until(p, () => [...document.querySelectorAll(".sheet")].some((s) => /Sign in to Google \(Gemini\)/.test(s.innerText))),
    "its machine's settings: Sign in to Google (Gemini), not yet");
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, `${where}-signin-machine.png`) });
  check(where, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await p.context().close();
}

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("gemini-signin-view");
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    for (const layout of ["phone", "wide"]) {
      if (ONLY && ONLY !== layout) continue;
      console.log(layout);
      await run(browser, port, layout).catch((e) => check(layout, false, `crashed: ${e.stack}`));
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
