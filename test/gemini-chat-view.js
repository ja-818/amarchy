// A chat on Gemini, on the phone and on a computer alike: it reads as any
// chat, only its agent's name is Gemini. Its permission card says "Gemini
// wants to run a command", its box "Message Gemini", its model pill the
// Gemini it's on; the model menu offers Gemini's models only (a Gemini chat
// stays on Gemini), the mode menu says how Gemini asks (Don't ask among them), the / menu leaves out
// Claude Code's own commands. A Claude chat beside it still says Claude. The
// new chat's model picker offers Gemini's models after Claude's (agy set up
// on the host), and a Gemini picked there thinks as Gemini; Settings says
// Gemini is ready. With screenshots.
//
//   node test/gemini-chat-view.js          both layouts
//   node test/gemini-chat-view.js phone    one layout (phone | wide)
//
// Needs what test/today-view.js needs. Exits 0 when every check passed.

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)
const { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures, CHATS, T, NOW } = require("./today-view.js");

const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "gemini-chat-view-"));
const ONLY = process.argv[2];
const at = (secAgo) => new Date((NOW - secAgo) * 1000).toISOString();

const GEM = { id: "proj-gem", repo: "proj", name: "gem", task: "Speed up the test suite", status: "waiting", engine: "chat",
              harness: "gemini", path: "/tmp/gem", today: T({ goal: "Speed up the test suite", state: "working" }),
              permission: { request_id: "acp-7", tool: "Bash" }, asks: "Gemini asks to run npm test" };
const CHATS_HERE = [GEM, ...CHATS];
const GEMINI_MODELS = [
  { value: "gemini-4-neon", displayName: "Gemini 4 Neon", description: "Google's newest, for coding and agents", supportsEffort: true,
    supportedEffortLevels: ["low", "medium", "high", "xhigh"], harness: "gemini", main: true },
  { value: "gemini-4-carbon", displayName: "Gemini 4 Carbon", description: "Deepest reasoning, for the hardest problems", supportsEffort: true,
    supportedEffortLevels: ["low", "medium", "high"], harness: "gemini", main: true },
  { value: "gemini-4-hydrogen", displayName: "Gemini 4 Hydrogen", description: "Fast and light, for quick tasks", supportsEffort: true,
    supportedEffortLevels: ["low", "medium", "high", "xhigh"], harness: "gemini", main: true },
  { value: "gemini-3.8-flash", displayName: "Gemini 3.8 Flash", description: "", supportsEffort: true,
    supportedEffortLevels: ["low", "medium", "high"], harness: "gemini", main: false },
];
const CLAUDE_MODELS = [
  { value: "opus", resolvedModel: "claude-opus-5-5", displayName: "Opus 5.5", description: "For complex work and everyday tasks", supportsEffort: true,
    supportedEffortLevels: ["low", "medium", "high", "xhigh", "max"] },
  { value: "sonnet", resolvedModel: "claude-sonnet-5-5", displayName: "Sonnet 5.5", description: "Most efficient for simpler tasks", supportsEffort: true,
    supportedEffortLevels: ["low", "medium", "high", "xhigh", "max"] },
];
const ITEMS = [
  { kind: "user", text: "The test suite takes 9 minutes. Make it faster.", turn: true, key: "u1:0", at: at(900) },
  { kind: "tool", id: "c1", name: "Read", input: { file_path: "package.json" }, summary: "package.json", key: "a1:0", at: at(880) },
  { kind: "result", tool: "c1", error: false, text: "{ \"scripts\": { \"test\": \"jest\" } }", key: "r1:0", at: at(879) },
  { kind: "tool", id: "c2", name: "Edit", input: { file_path: "jest.config.js", old_string: "maxWorkers: 1", new_string: "maxWorkers: \"50%\"" },
    summary: "jest.config.js", key: "a2:0", at: at(870) },
  { kind: "result", tool: "c2", error: false, text: "Edited jest.config.js", key: "r2:0", at: at(869),
    diff: [{ path: "jest.config.js", hunks: [{ old: 3, new: 3, lines: ["-  maxWorkers: 1,", "+  maxWorkers: \"50%\","] }], add: 1, del: 1, created: false, cut: false }] },
  { kind: "claude", text: "The suite ran on one worker. It now uses half the cores. Running it to check the time.", key: "a3:0", at: at(860) },
];
const LIVE = { state: "waiting", model: "gemini-4-neon", effort: "high", permission_mode: "default", queue: [], partial: "", thinking: false, activity: null,
               pending: [{ request_id: "acp-7", tool: "Bash", input: { command: "npm test", description: "Run the test suite" }, description: "npm test",
                           suggestions: [{ type: "addRules", rules: [{ toolName: "Bash", ruleContent: "npm test" }], behavior: "allow", destination: "session" }],
                           reason: null, tool_use_id: "c3", at: NOW - 30, answered: {} }] };
const COMPOSER = { engine: "chat", harness: "gemini", models: GEMINI_MODELS, model: "gemini-4-neon", effort: "high", mode: "default", up: true, bypass: true,
                   commands: [{ name: "goal", description: "Run until the specified goal is completely finished.", builtin: true, where: "" }] };

const sse = (events) => `retry: 600000\n\n${events.map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`).join("")}`;

async function run(browser, port, layout) {
  const where = layout;
  const p = await page(browser, layout, port, { chats: CHATS_HERE });
  // The host's models: Claude's, then Gemini's (agy set up there), and Gemini ready.
  await p.addInitScript(({ models }) => {
    const parse = JSON.parse;
    JSON.parse = function (text, ...rest) {
      const v = parse.call(this, text, ...rest);
      if (v && typeof v === "object" && Array.isArray(v.sessions) && "share" in v) {
        v.models = models;
        v.gemini = { ready: true, why: "", installed: true };
        v.new_model = window.__newModel || "opus";
      }
      return v;
    };
  }, { models: [...CLAUDE_MODELS, ...GEMINI_MODELS] });
  await p.route("**/api/session/proj-gem/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream",
    body: sse([["session", GEM], ["conversation", { reset: true, start: 0, items: ITEMS }], ["live", LIVE]]) }));
  await p.route("**/api/session/proj-gem/composer", (r) => r.fulfill({ json: COMPOSER }));
  await p.route("**/api/new/model", (r) => { const b = r.request().postDataJSON(); p.posts.push({ url: r.request().url(), body: b });
    r.fulfill({ json: {} }); });
  await p.goto("/#/today");
  await ready(p);

  // Its card on the board (Projects): asking you, as any chat's.
  await p.evaluate(() => boardTab("projects"));
  check(where, await until(p, () => /asks your permission|npm test/.test((document.querySelector(".board-today .tcard[data-id=proj-gem]") || {}).innerText || "")),
    "its card on the board says it asks you, as any chat's");
  await p.screenshot({ path: path.join(SHOTS, `${where}-gemini-card.png`) });

  // Its chat.
  await p.evaluate(() => todayOpen(row("proj-gem")));
  const chat = () => p.evaluate(() => { const c = app.desk ? desk.chat : app.session && app.session.chat; return c && c.id; });
  check(where, await until(p, () => { const c = app.desk ? desk.chat : app.session && app.session.chat; return c && c.id === "proj-gem" && c.live; }),
    `its chat opens (${await chat()})`);
  check(where, await until(p, () => [...document.querySelectorAll(".chat .card .title, .chat .dock .title")].some((t) => t.offsetParent && /Gemini wants to run a command/.test(t.innerText))),
    "its permission card: Gemini wants to run a command");
  const words = await p.evaluate(() => {
    const c = app.desk ? desk.chat : app.session.chat;
    const vis = (sel) => [...document.querySelectorAll(sel)].filter((x) => x.offsetParent).map((x) => x.innerText).join(" | ");
    return { placeholder: c.input.placeholder, model: c.modelPill.textContent, effort: c.effortPill.textContent, stop: c.stopBtn.getAttribute("aria-label"),
             card: vis(".chat .dock"), conv: vis(".chat .chat-conv") };
  });
  check(where, words.placeholder === "Message Gemini", `its box: Message Gemini (${words.placeholder})`);
  check(where, words.model === "Gemini 4 Neon" && words.effort === "High", `its pills: the Gemini it's on, its thinking (${words.model} | ${words.effort})`);
  check(where, words.stop === "Stop Gemini", `Stop says Gemini (${words.stop})`);
  check(where, /npm test/.test(words.card) && !/Claude/.test(words.card), `the card shows the command, and never says Claude (${words.card.slice(0, 160)})`);
  check(where, /one worker/.test(words.conv) && !/Claude/.test(words.conv), "its conversation reads as any chat's");
  await sleep(500);
  await p.screenshot({ path: path.join(SHOTS, `${where}-gemini-chat.png`) });

  // Answered: the box is back (its menus open from its pills).
  await p.evaluate(() => { const c = app.desk ? desk.chat : app.session.chat; c.live = { ...c.live, state: "idle", pending: [] }; c.renderDock(); });
  check(where, await until(p, () => { const c = app.desk ? desk.chat : app.session.chat; return c.dock.contains(c.box) && c.modelPill.offsetParent; }),
    "answered: its box again");
  // The model menu: Gemini's models, its main ones first.
  await p.evaluate(() => (app.desk ? desk.chat : app.session.chat).modelPill.click());
  await p.waitForSelector('.cm-item:has-text("Gemini 4 Neon")');
  await sleep(250);
  const offered = await p.$$eval(".cm-item", (xs) => xs.filter((x) => x.offsetParent !== null).map((x) => x.textContent));
  check(where, offered.some((t) => t.startsWith("Gemini 4 Carbon")) && offered.some((t) => t.startsWith("Gemini 4 Hydrogen"))
    && !offered.some((t) => /^(Opus|Sonnet)/.test(t)), `the model menu: Gemini's only (${offered.join(" | ")})`);
  check(where, offered.some((t) => /Other versions/.test(t)) && !offered.some((t) => t.startsWith("Gemini 3.8")), "agy's other models under Other versions…");
  check(where, (await p.$$eval(".cm-item.on", (xs) => xs.map((x) => x.textContent))).some((t) => t.startsWith("Gemini 4 Neon")), "the one it's on, lit");
  await p.screenshot({ path: path.join(SHOTS, `${where}-gemini-models.png`) });
  await p.keyboard.press("Escape");
  await sleep(200);
  await p.evaluate(() => { const c = app.desk ? desk.chat : app.session.chat; if (c.menuEl && c.closeMenu) c.closeMenu(); });

  // The mode menu says how Gemini asks.
  await p.evaluate(() => (app.desk ? desk.chat : app.session.chat).modePill.click());
  await p.waitForSelector('.cm-item:has-text("Plan first")');
  const modes = await p.$$eval(".cm-item", (xs) => xs.filter((x) => x.offsetParent !== null).map((x) => x.textContent));
  check(where, modes.some((t) => /Gemini asks before it edits/.test(t)) && !modes.some((t) => /Claude/.test(t)), `the mode menu: how Gemini asks (${modes[0]})`);
  check(where, modes.some((t) => /^Don't ask/.test(t) && /Gemini does everything without asking/.test(t)),
        `the mode menu offers Don't ask (its broker answers agy for you) (${modes.map((t) => t.split(/(?=[A-Z][a-z]+ (asks|edits|plans|goes|does))/)[0]).join(" | ")})`);
  await p.keyboard.press("Escape");
  await p.evaluate(() => { const c = app.desk ? desk.chat : app.session.chat; if (c.menuEl && c.closeMenu) c.closeMenu(); });
  // The / menu: agy's own, and none of Claude Code's.
  const cmds = await p.evaluate(() => (app.desk ? desk.chat : app.session.chat).commands().map((c) => `${c.name}: ${c.about}`));
  check(where, cmds.some((c) => /^compact: Gemini sums up/.test(c)) && cmds.some((c) => /^goal:/.test(c))
    && !cmds.some((c) => /^(context|usage|init|clear):/.test(c)), `the / menu: agy's commands, not Claude Code's (${cmds.map((c) => c.split(":")[0]).join(",")})`);

  // A Claude chat beside it still says Claude.
  await p.evaluate(() => { if (typeof boardBack === "function") boardBack(); });
  await sleep(300);
  await p.evaluate(() => todayOpen(row("proj-fresh")));
  check(where, await until(p, () => { const c = app.desk ? desk.chat : app.session && app.session.chat; return c && c.id === "proj-fresh" && c.input.placeholder === "Message Claude"; }),
    "a Claude chat's box still says Message Claude");

  // New chat: Gemini's models after Claude's.
  await p.evaluate(() => go("#/new"));
  check(where, await until(p, () => [...document.querySelectorAll(".pick.model")].some((b) => b.offsetParent)), "New chat");
  await p.evaluate(() => [...document.querySelectorAll(".pick.model")].find((b) => b.offsetParent).click());
  const rowSel = layout === "wide" ? ".picker-row" : ".sheet .menu-item";
  check(where, await until(p, (sel) => [...document.querySelectorAll(sel)].some((x) => /Gemini 4 Neon/.test(x.innerText)), rowSel),
    "its model picker offers Gemini");
  const picks = await p.$$eval(rowSel, (xs) => xs.filter((x) => x.offsetParent !== null).map((x) => x.innerText.split("\n")[0]));
  const iOpus = picks.findIndex((t) => /Opus/.test(t)), iNeon = picks.findIndex((t) => /Gemini 4 Neon/.test(t));
  check(where, iOpus >= 0 && iNeon > iOpus && !picks.some((t) => /Gemini 3.8/.test(t)), `Claude's first, then Gemini's main ones (${picks.join(" | ")})`);
  check(where, await p.evaluate(() => [...document.querySelectorAll(".picker, .sheet, .sheet-back")].some((x) => /Which model answers/.test(x.textContent || ""))),
    "it asks which model answers");
  await p.screenshot({ path: path.join(SHOTS, `${where}-new-chat-models.png`) });
  await p.evaluate((sel) => [...document.querySelectorAll(sel)].find((x) => /Gemini 4 Neon/.test(x.innerText)).click(), rowSel);
  check(where, await until(p, () => !document.querySelector(".picker, .sheet-back") && [...document.querySelectorAll(".pick.model")].some((b) => b.offsetParent && /Gemini 4 Neon/.test(b.innerText))),
    "picked: the new chat starts on Gemini 4 Neon");
  check(where, p.posts.some((x) => /api\/new\/model/.test(x.url) && x.body.model === "gemini-4-neon"), "and the host keeps it for new chats");
  check(where, await p.evaluate(() => /How hard Gemini thinks/.test([...document.querySelectorAll(".pick.effort")].find((b) => b.offsetParent).title)),
    "its effort: how hard Gemini thinks");
  await p.screenshot({ path: path.join(SHOTS, `${where}-new-chat-gemini.png`) });

  // Settings: Gemini ready.
  await p.evaluate(() => openSettings());
  check(where, await until(p, () => /Gemini/.test((document.querySelector(".sheet.settings, .settings") || {}).innerText || "")
    && /Ready on/.test((document.querySelector(".sheet.settings, .settings") || {}).innerText || "")), "Settings: Gemini, ready");
  check(where, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await p.context().close();
}

// Two machines: this one (a laptop) without Gemini, a server of yours with
// it. New chat offers the server's Gemini models, each saying where; picked,
// the chat runs there. Moved back to the laptop by hand, it says Gemini isn't
// set up there.
async function runTwo(browser, port, layout) {
  const where = `${layout} (two machines)`;
  const p = await page(browser, layout, port, { chats: CHATS });
  await p.addInitScript(({ claude, gem }) => {
    const parse = JSON.parse;
    JSON.parse = function (text, ...rest) {
      const v = parse.call(this, text, ...rest);
      if (v && typeof v === "object" && Array.isArray(v.sessions) && "share" in v) {
        v.models = claude;
        v.gemini = { ready: false, why: "the Antigravity CLI (agy) isn't installed here", installed: false };
        v.new_model = window.__newModel || "opus";
        v.machines = [
          { name: v.machine, label: "Laptop", me: true, on: true, seen: true, projects: [{ name: "proj" }, { name: "me" }], gemini: { ready: false, models: [] } },
          { name: "srv", label: "Server", me: false, on: true, seen: true, projects: [{ name: "proj" }, { name: "me" }], gemini: { ready: true, models: gem } },
        ];
      }
      return v;
    };
  }, { claude: CLAUDE_MODELS, gem: GEMINI_MODELS });
  await p.route("**/api/new/model", (r) => { p.posts.push({ url: r.request().url(), body: r.request().postDataJSON() }); r.fulfill({ json: {} }); });
  await p.goto("/#/today");
  await ready(p);
  await p.evaluate(() => go("#/new"));
  const shown = (sel) => `[...document.querySelectorAll("${sel}")].find((b) => b.offsetParent)`;
  check(where, await until(p, () => [...document.querySelectorAll(".pick.where")].some((b) => b.offsetParent)), "New chat, with Where (two machines)");
  check(where, await p.evaluate(() => /Laptop/.test([...document.querySelectorAll(".pick.where")].find((b) => b.offsetParent).innerText)),
    "it would run on this machine, the laptop");
  await p.evaluate(() => [...document.querySelectorAll(".pick.model")].find((b) => b.offsetParent).click());
  const rowSel = layout === "wide" ? ".picker-row" : ".sheet .menu-item";
  check(where, await until(p, (sel) => [...document.querySelectorAll(sel)].some((x) => /Gemini 4 Neon/.test(x.innerText)), rowSel),
    "the model picker offers Gemini, from the server");
  const neon = await p.evaluate((sel) => ([...document.querySelectorAll(sel)].find((x) => /Gemini 4 Neon/.test(x.innerText)) || {}).innerText || "", rowSel);
  check(where, /On Server/.test(neon), `saying where it runs (${neon.replace(/\n/g, " ")})`);
  await p.screenshot({ path: path.join(SHOTS, `${layout}-two-machines-models.png`) });
  await p.evaluate((sel) => [...document.querySelectorAll(sel)].find((x) => /Gemini 4 Neon/.test(x.innerText)).click(), rowSel);
  check(where, await until(p, () => !document.querySelector(".picker, .sheet-back")
    && /Server/.test([...document.querySelectorAll(".pick.where")].find((b) => b.offsetParent).innerText)
    && /Gemini 4 Neon/.test([...document.querySelectorAll(".pick.model")].find((b) => b.offsetParent).innerText)),
    "picked: on Gemini 4 Neon, and it runs on the server");
  await p.screenshot({ path: path.join(SHOTS, `${layout}-two-machines-picked.png`) });
  // The laptop picked by hand: it says Gemini isn't there.
  await p.evaluate(() => [...document.querySelectorAll(".pick.where")].find((b) => b.offsetParent).click());
  check(where, await until(p, (sel) => [...document.querySelectorAll(sel)].some((x) => /Laptop/.test(x.innerText)), rowSel), "Where: its machines");
  await p.evaluate((sel) => [...document.querySelectorAll(sel)].find((x) => /Laptop/.test(x.innerText)).click(), rowSel);
  check(where, await until(p, () => /Gemini isn't set up on Laptop/.test(([...document.querySelectorAll(".new-under")].find((b) => b.offsetParent) || {}).innerText || "")),
    "the laptop picked by hand: Gemini isn't set up there, it says");
  check(where, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await p.context().close();
}

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("gemini-chat-view");
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    for (const layout of ["phone", "wide"]) {
      if (ONLY && ONLY !== layout) continue;
      console.log(layout);
      await run(browser, port, layout).catch((e) => check(layout, false, `crashed: ${e.stack}`));
      await runTwo(browser, port, layout).catch((e) => check(layout, false, `two machines crashed: ${e.stack}`));
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
