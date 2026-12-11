// A Codex chat whose OpenAI sign-in ended, on phone and wide layouts:
// board card says Sign in; tapping opens OpenAI device-code sign-in sheet
// (one-time code + auth.openai.com/codex/device + auto-polling completion);
// chat dock shows "Sign in to OpenAI again" over queued message; Settings ->
// Machines shows OpenAI (Codex) sign-in row. With screenshots.
//
//   node test/codex-signin-view.js          both layouts
//   node test/codex-signin-view.js phone    one layout (phone | wide)

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const homes = require("./homes");
const { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures, CHATS, T, NOW } = require("./today-view.js");

const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "codex-signin-view-"));
const ONLY = process.argv[2];
const ASK = "Sign in to OpenAI again: Codex can't go on until you do";
const SENT = "Ship the new GPT-6.3-Astra migration";

const CDX = { id: "proj-cdx", repo: "proj", name: "cdx", task: "Astra migration", status: "waiting", engine: "chat",
              harness: "codex", path: "/tmp/cdx", today: T({ goal: "Astra migration", state: "working" }),
              signin: "openai", asks: ASK, permission: null };
const LIVE = { state: "idle", model: null, effort: null, permission_mode: "default", partial: "", thinking: false, activity: null,
               pending: [], signin: "openai", error: "401 Unauthorized",
               queue: [{ uuid: "q1", text: SENT, images: 0, at: NOW - 60 }] };
const COMPOSER = { engine: "chat", harness: "codex", models: [], model: "gpt-6.3-astra", effort: "high", mode: "default", up: true, commands: [] };
const sse = (events) => `retry: 600000\n\n${events.map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`).join("")}`;
const toastText = (p) => p.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.innerText).join(" | "));

async function run(browser, port, layout) {
  const where = layout;
  const p = await page(browser, layout, port, { chats: [CDX, ...CHATS] });
  await p.addInitScript(() => {
    const parse = JSON.parse;
    JSON.parse = function (text, ...rest) {
      const v = parse.call(this, text, ...rest);
      if (v && typeof v === "object" && Array.isArray(v.sessions) && "share" in v) {
        v.signin = { ...(v.signin || {}), openai: window.__openai || "out" };
        for (const m of v.machines || []) if (m.me) m.openai = window.__openai || "out";
        v.codex = { ready: true, why: "", installed: true };
      }
      return v;
    };
  });
  await p.route("**/api/session/proj-cdx/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream",
    body: sse([["session", CDX], ["conversation", { reset: true, start: 0, items: [] }], ["live", LIVE]]) }));
  await p.route("**/api/session/proj-cdx/composer", (r) => r.fulfill({ json: COMPOSER }));

  let polls = 0;
  const signins = [];
  await p.route("**/api/signin/openai", (r) => {
    if (r.request().method() === "GET") {
      polls += 1;
      if (p.finishOnPoll && polls >= 1) {
        return r.fulfill({ json: { signed_in: true, who: "you@example.com", plan: "prolite", login: null, restarted: ["proj-cdx"] } });
      }
      return r.fulfill({ json: { signed_in: false, who: null, login: { url: "https://auth.openai.com/codex/device", code: "WCWV-PLMLS" } } });
    }
    const b = r.request().postDataJSON();
    signins.push(b);
    if (b.do === "check") return r.fulfill({ json: p.signedIn ? { signed_in: true, who: "you@example.com", login: null, restarted: ["proj-cdx"] }
                                                              : { signed_in: false, who: null, login: null, restarted: [] } });
    if (b.do === "login") return r.fulfill({ json: { url: "https://auth.openai.com/codex/device", code: "WCWV-PLMLS", since: NOW, error: null } });
    return r.fulfill({ json: {} });
  });
  await p.goto("/#/today");
  await ready(p);

  // Board card says Sign in
  await p.evaluate(() => boardTab("projects"));
  const card = ".board-today .tcard[data-id=proj-cdx]";
  check(where, await until(p, ({ sel, ask }) => ((document.querySelector(sel) || {}).innerText || "").includes(ask), { sel: card, ask: ASK }),
    "board card asks to sign in to OpenAI again");
  const buttons = await p.evaluate((sel) => [...document.querySelectorAll(`${sel} button`)].filter((b) => b.offsetParent).map((b) => b.innerText.trim()), card);
  check(where, buttons.includes("Sign in") && buttons.includes("Open"), `card buttons: Sign in, Open (${buttons.join(" | ")})`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-codex-signin-card.png`) });

  // Tap Sign in -> opens OpenAI device code sheet
  await p.evaluate((sel) => [...document.querySelectorAll(`${sel} button`)].find((b) => b.innerText.trim() === "Sign in").click(), card);
  check(where, await until(p, () => [...document.querySelectorAll(".sheet")].some((s) => /Sign in to OpenAI/.test(s.innerText) && /WCWV-PLMLS/.test(s.innerText))),
    "Sign in opens OpenAI device-code sheet with one-time code");
  const link = await p.evaluate(() => { const a = [...document.querySelectorAll(".sheet a")].find((x) => /auth\.openai\.com/.test(x.innerText)); return a && a.href; });
  check(where, link === "https://auth.openai.com/codex/device", `device link is OpenAI's (${link})`);
  await sleep(250);
  await p.screenshot({ path: path.join(SHOTS, `${where}-codex-signin-sheet.png`) });

  // Polling finishes sign-in automatically and closes sheet
  p.finishOnPoll = true;
  check(where, await until(p, () => /OpenAI is signed in on .+ as you@example\.com: Codex goes on/.test([...document.querySelectorAll(".toast")].map((t) => t.innerText).join(" ")), 6000),
    `device sign-in finishes automatically (${await toastText(p)})`);
  check(where, await until(p, () => ![...document.querySelectorAll(".sheet")].some((s) => /Sign in to OpenAI/.test(s.innerText))), "sheet closes");

  // Open chat: dock shows "Sign in to OpenAI again" over queued message
  await p.evaluate(() => todayOpen(row("proj-cdx")));
  check(where, await until(p, () => { const c = app.desk ? desk.chat : app.session && app.session.chat; return c && c.id === "proj-cdx" && c.live; }), "chat opens");
  check(where, await until(p, () => [...document.querySelectorAll(".chat .dock .card.signin .title")].some((t) => t.offsetParent && t.innerText === "Sign in to OpenAI again")),
    "dock shows Sign in to OpenAI again");
  check(where, await until(p, (t) => [...document.querySelectorAll(".chat .dock .queued")].some((q) => q.offsetParent && q.innerText.includes(t.slice(0, 25))
    && /Will send once Codex is signed in/.test(q.innerText)), SENT), "queued message says Will send once Codex is signed in");
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, `${where}-codex-signin-chat.png`) });

  // Already signed in: clicking card CTA restarts Codex without opening sheet
  p.signedIn = true;
  await p.evaluate(() => [...document.querySelectorAll(".chat .dock .card.signin button")].find((b) => b.offsetParent && /Sign in to OpenAI/.test(b.innerText)).click());
  check(where, await until(p, () => /Signed in already as you@example\.com: Codex goes on/.test([...document.querySelectorAll(".toast")].map((t) => t.innerText).join(" "))),
    `already signed in: Codex goes on (${await toastText(p)})`);

  // Settings -> Machines shows OpenAI (Codex) sign-in row
  await p.evaluate(() => { if (typeof boardBack === "function") boardBack(); });
  await p.evaluate(() => machineSheet(machinesAll()[0].name));
  check(where, await until(p, () => [...document.querySelectorAll(".sheet")].some((s) => /Sign in to OpenAI \(Codex\)/.test(s.innerText))),
    "machine settings shows Sign in to OpenAI (Codex)");
  await sleep(250);
  await p.screenshot({ path: path.join(SHOTS, `${where}-codex-signin-machine.png`) });
  check(where, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await p.context().close();
}

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("codex-signin-view");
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
