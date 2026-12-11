// A chat on Codex (OpenAI's Codex CLI), on the phone and on a computer alike:
// its permission card says "Codex wants to run a command", its box "Message
// Codex", its model pill "GPT-6.3-Astra", its effort pill "Ultra"; its model
// menu offers Codex models only (legacy under Other versions…); its effort menu
// offers Ultra and Persistent; its mode menu says how Codex asks (Don't ask
// among them); its / menu leaves out Claude-only commands. New chat offers
// Codex models after Claude's and Gemini's (and routes to a peer machine when
// this one lacks Codex); Settings says Codex is ready. With screenshots.
//
//   node test/codex-chat-view.js          both layouts
//   node test/codex-chat-view.js phone    one layout (phone | wide)

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const homes = require("./homes");
const { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures, CHATS, T, NOW } = require("./today-view.js");

const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "codex-chat-view-"));
const ONLY = process.argv[2];
const at = (secAgo) => new Date((NOW - secAgo) * 1000).toISOString();

const CDX = { id: "proj-cdx", repo: "proj", name: "cdx", task: "Migrate billing webhooks", status: "waiting", engine: "chat",
              harness: "codex", path: "/tmp/cdx", today: T({ goal: "Migrate billing webhooks", state: "working" }),
              permission: { request_id: "cdx-7", tool: "Bash" }, asks: "Codex asks to run npm test" };
const CHATS_HERE = [CDX, ...CHATS];
const CODEX_MODELS = [
  { value: "gpt-6.3-astra", displayName: "GPT-6.3-Astra", description: "Our most capable model for complex coding and professional work.",
    supportsEffort: true, supportedEffortLevels: ["low", "medium", "high", "xhigh", "max", "ultra", "persistent"],
    defaultEffort: "medium", harness: "codex", main: true, isDefault: true },
  { value: "gpt-6.2-sol", displayName: "GPT-6.2-Sol", description: "Fast, go-to model for coding and everyday work.",
    supportsEffort: true, supportedEffortLevels: ["low", "medium", "high", "xhigh", "max", "ultra"],
    defaultEffort: "low", harness: "codex", main: true, isDefault: false },
  { value: "gpt-6-luna", displayName: "GPT-6-Luna", description: "Fast and affordable model for easier tasks.",
    supportsEffort: true, supportedEffortLevels: ["low", "medium", "high", "xhigh", "max"],
    defaultEffort: "medium", harness: "codex", main: true, isDefault: false },
  { value: "gpt-5.6-luna", displayName: "GPT-5.6-Luna", description: "Legacy fast model for simpler tasks.",
    supportsEffort: true, supportedEffortLevels: ["low", "medium", "high"],
    defaultEffort: "medium", harness: "codex", main: false, isDefault: false },
];
const CLAUDE_MODELS = [
  { value: "opus", resolvedModel: "claude-opus-5-5", displayName: "Opus 5.5", description: "For complex work and everyday tasks",
    supportsEffort: true, supportedEffortLevels: ["low", "medium", "high", "xhigh", "max"] },
  { value: "sonnet", resolvedModel: "claude-sonnet-5-5", displayName: "Sonnet 5.5", description: "Most efficient for simpler tasks",
    supportsEffort: true, supportedEffortLevels: ["low", "medium", "high", "xhigh", "max"] },
];
const ITEMS = [
  { kind: "user", text: "Migrate the Stripe webhook handler to verify signatures.", turn: true, key: "u1:0", at: at(900) },
  { kind: "tool", id: "c1", name: "Read", input: { file_path: "src/webhooks.ts" }, summary: "src/webhooks.ts", key: "a1:0", at: at(880) },
  { kind: "result", tool: "c1", error: false, text: "export function handleWebhook() {}", key: "r1:0", at: at(879) },
  { kind: "tool", id: "c2", name: "Edit", input: { file_path: "src/webhooks.ts", old_string: "JSON.parse(body)", new_string: "stripe.webhooks.constructEvent(raw, sig, secret)" },
    summary: "src/webhooks.ts", key: "a2:0", at: at(870) },
  { kind: "result", tool: "c2", error: false, text: "Edited src/webhooks.ts", key: "r2:0", at: at(869),
    diff: [{ path: "src/webhooks.ts", hunks: [{ old: 12, new: 12, lines: ["-  const ev = JSON.parse(body);", "+  const ev = stripe.webhooks.constructEvent(raw, sig, secret);"] }], add: 1, del: 1, created: false, cut: false }] },
  { kind: "claude", text: "Signature verification is wired up. Running the test suite next.", key: "a3:0", at: at(860) },
];
const LIVE = { state: "waiting", model: "gpt-6.3-astra", effort: "ultra", permission_mode: "default", queue: [], partial: "", thinking: false, activity: null,
               pending: [{ request_id: "cdx-7", tool: "Bash", input: { command: "npm test", description: "Run the test suite" }, description: "npm test",
                           suggestions: [{ type: "addRules", rules: [{ toolName: "Bash", ruleContent: "npm test" }], behavior: "allow", destination: "session" }],
                           reason: null, tool_use_id: "c3", at: NOW - 30, answered: {} }] };
const COMPOSER = { engine: "chat", harness: "codex", models: CODEX_MODELS, model: "gpt-6.3-astra", effort: "ultra", mode: "default", up: true, bypass: true,
                   commands: [{ name: "codex-review", description: "Review the diff carefully.", builtin: false, where: "" }] };

const sse = (events) => `retry: 600000\n\n${events.map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`).join("")}`;

async function run(browser, port, layout) {
  const where = layout;
  const p = await page(browser, layout, port, { chats: CHATS_HERE });
  await p.addInitScript(({ models }) => {
    const parse = JSON.parse;
    JSON.parse = function (text, ...rest) {
      const v = parse.call(this, text, ...rest);
      if (v && typeof v === "object" && Array.isArray(v.sessions) && "share" in v) {
        v.models = models;
        v.codex = { ready: true, why: "", installed: true };
        v.new_model = window.__newModel || "opus";
      }
      return v;
    };
  }, { models: [...CLAUDE_MODELS, ...CODEX_MODELS] });
  await p.route("**/api/session/proj-cdx/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream",
    body: sse([["session", CDX], ["conversation", { reset: true, start: 0, items: ITEMS }], ["live", LIVE]]) }));
  await p.route("**/api/session/proj-cdx/composer", (r) => r.fulfill({ json: COMPOSER }));
  await p.route("**/api/new/model", (r) => { const b = r.request().postDataJSON(); p.posts.push({ url: r.request().url(), body: b }); r.fulfill({ json: {} }); });
  await p.goto("/#/today");
  await ready(p);

  // Its card on the board (Projects).
  await p.evaluate(() => boardTab("projects"));
  check(where, await until(p, () => /asks your permission|npm test/.test((document.querySelector(".board-today .tcard[data-id=proj-cdx]") || {}).innerText || "")),
    "its card on the board says it asks you");
  await p.screenshot({ path: path.join(SHOTS, `${where}-codex-card.png`) });

  // Its chat.
  await p.evaluate(() => todayOpen(row("proj-cdx")));
  check(where, await until(p, () => { const c = app.desk ? desk.chat : app.session && app.session.chat; return c && c.id === "proj-cdx" && c.live; }), "its chat opens");
  check(where, await until(p, () => [...document.querySelectorAll(".chat .card .title, .chat .dock .title")].some((t) => t.offsetParent && /Codex wants to run a command/.test(t.innerText))),
    "its permission card: Codex wants to run a command");
  const words = await p.evaluate(() => {
    const c = app.desk ? desk.chat : app.session.chat;
    const vis = (sel) => [...document.querySelectorAll(sel)].filter((x) => x.offsetParent).map((x) => x.innerText).join(" | ");
    return { placeholder: c.input.placeholder, model: c.modelPill.textContent, effort: c.effortPill.textContent,
             stop: c.stopBtn.getAttribute("aria-label"), card: vis(".chat .dock"), conv: vis(".chat .chat-conv") };
  });
  check(where, words.placeholder === "Message Codex", `its box: Message Codex (${words.placeholder})`);
  check(where, words.model === "GPT-6.3-Astra" && words.effort === "Ultra", `its pills: GPT-6.3-Astra | Ultra (${words.model} | ${words.effort})`);
  check(where, words.stop === "Stop Codex", `Stop says Codex (${words.stop})`);
  check(where, /npm test/.test(words.card) && !/Claude/.test(words.card), "the card shows the command and never says Claude");
  check(where, /Signature verification/.test(words.conv) && !/Claude/.test(words.conv), "its conversation reads as any chat's");
  await sleep(400);
  await p.screenshot({ path: path.join(SHOTS, `${where}-codex-chat.png`) });

  // Answered: box is back, check Model, Effort, Mode, and / menus.
  await p.evaluate(() => { const c = app.desk ? desk.chat : app.session.chat; c.live = { ...c.live, state: "idle", pending: [] }; c.renderDock(); });
  check(where, await until(p, () => { const c = app.desk ? desk.chat : app.session.chat; return c.dock.contains(c.box) && c.modelPill.offsetParent; }), "answered: its box again");

  await p.evaluate(() => (app.desk ? desk.chat : app.session.chat).modelPill.click());
  await p.waitForSelector('.cm-item:has-text("GPT-6.3-Astra")');
  const offered = await p.$$eval(".cm-item", (xs) => xs.filter((x) => x.offsetParent !== null).map((x) => x.textContent));
  check(where, offered.some((t) => t.startsWith("GPT-6.2-Sol")) && !offered.some((t) => /^(Opus|Sonnet)/.test(t)),
    `model menu shows Codex models only (${offered.join(" | ")})`);
  check(where, offered.some((t) => /Other versions/.test(t)) && !offered.some((t) => t.startsWith("GPT-5.6")), "legacy models under Other versions…");
  await p.screenshot({ path: path.join(SHOTS, `${where}-codex-models.png`) });
  await p.evaluate(() => { const c = app.desk ? desk.chat : app.session.chat; if (c.closeMenu) c.closeMenu(); });

  await p.evaluate(() => (app.desk ? desk.chat : app.session.chat).effortPill.click());
  await p.waitForSelector('.cm-item:has-text("Ultra")');
  const efforts = await p.$$eval(".cm-item", (xs) => xs.filter((x) => x.offsetParent !== null).map((x) => x.textContent));
  check(where, efforts.some((t) => t.startsWith("Ultra")) && efforts.some((t) => t.startsWith("Persistent"))
    && efforts.some((t) => /What Codex picks/.test(t)), `effort menu offers Ultra, Persistent, and Auto for Codex (${efforts.join(" | ")})`);
  await p.evaluate(() => { const c = app.desk ? desk.chat : app.session.chat; if (c.closeMenu) c.closeMenu(); });

  await p.evaluate(() => (app.desk ? desk.chat : app.session.chat).modePill.click());
  await p.waitForSelector('.cm-item:has-text("Plan first")');
  const modes = await p.$$eval(".cm-item", (xs) => xs.filter((x) => x.offsetParent !== null).map((x) => x.textContent));
  check(where, modes.some((t) => /Codex asks before it edits/.test(t)) && modes.some((t) => /^Don't ask/.test(t) && /Codex does everything/.test(t))
    && !modes.some((t) => /Claude/.test(t)), "mode menu says how Codex asks and offers Don't ask");
  await p.evaluate(() => { const c = app.desk ? desk.chat : app.session.chat; if (c.closeMenu) c.closeMenu(); });

  const cmds = await p.evaluate(() => (app.desk ? desk.chat : app.session.chat).commands().map((c) => `${c.name}: ${c.about}`));
  check(where, cmds.some((c) => /^compact: Codex sums up/.test(c)) && cmds.some((c) => /^codex-review:/.test(c))
    && !cmds.some((c) => /^(context|usage|init|clear):/.test(c)), "slash menu has compact + Codex skills, not Claude-only commands");

  // New chat: Codex models offered after Claude's.
  await p.evaluate(() => go("#/new"));
  check(where, await until(p, () => [...document.querySelectorAll(".pick.model")].some((b) => b.offsetParent)), "New chat");
  await p.evaluate(() => [...document.querySelectorAll(".pick.model")].find((b) => b.offsetParent).click());
  const rowSel = layout === "wide" ? ".picker-row" : ".sheet .menu-item";
  check(where, await until(p, (sel) => [...document.querySelectorAll(sel)].some((x) => /GPT-6\.3-Astra/.test(x.innerText)), rowSel),
    "New chat model picker offers GPT-6.3-Astra");
  const picks = await p.$$eval(rowSel, (xs) => xs.filter((x) => x.offsetParent !== null).map((x) => x.innerText.split("\n")[0]));
  const iOpus = picks.findIndex((t) => /Opus/.test(t)), iAstra = picks.findIndex((t) => /GPT-6\.3-Astra/.test(t));
  check(where, iOpus >= 0 && iAstra > iOpus && !picks.some((t) => /GPT-5\.6/.test(t)), `Claude first, then Codex main models (${picks.join(" | ")})`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-new-chat-codex-models.png`) });
  await p.evaluate((sel) => [...document.querySelectorAll(sel)].find((x) => /GPT-6\.3-Astra/.test(x.innerText)).click(), rowSel);
  check(where, await until(p, () => !document.querySelector(".picker, .sheet-back") && [...document.querySelectorAll(".pick.model")].some((b) => b.offsetParent && /GPT-6\.3-Astra/.test(b.innerText))),
    "picked: new chat starts on GPT-6.3-Astra");
  check(where, p.posts.some((x) => /api\/new\/model/.test(x.url) && x.body.model === "gpt-6.3-astra"), "host saves gpt-6.3-astra for new chats");
  check(where, await p.evaluate(() => /How hard Codex thinks/.test([...document.querySelectorAll(".pick.effort")].find((b) => b.offsetParent).title)),
    "effort pill says How hard Codex thinks");

  // Settings: Codex ready.
  await p.evaluate(() => openSettings());
  check(where, await until(p, () => /Codex/.test((document.querySelector(".sheet.settings, .settings") || {}).innerText || "")
    && /OpenAI's Codex CLI/.test((document.querySelector(".sheet.settings, .settings") || {}).innerText || "")), "Settings shows Codex ready");
  await p.screenshot({ path: path.join(SHOTS, `${where}-codex-settings.png`) });
  check(where, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await p.context().close();
}

async function runTwo(browser, port, layout) {
  const where = `${layout} (two machines)`;
  const p = await page(browser, layout, port, { chats: CHATS });
  await p.addInitScript(({ claude, cdx }) => {
    const parse = JSON.parse;
    JSON.parse = function (text, ...rest) {
      const v = parse.call(this, text, ...rest);
      if (v && typeof v === "object" && Array.isArray(v.sessions) && "share" in v) {
        v.models = claude;
        v.codex = { ready: false, why: "codex isn't installed here", installed: false };
        v.new_model = window.__newModel || "opus";
        v.machines = [
          { name: v.machine, label: "Laptop", me: true, on: true, seen: true, projects: [{ name: "proj" }], codex: { ready: false, models: [] } },
          { name: "srv", label: "Server", me: false, on: true, seen: true, projects: [{ name: "proj" }], codex: { ready: true, models: cdx } },
        ];
      }
      return v;
    };
  }, { claude: CLAUDE_MODELS, cdx: CODEX_MODELS });
  await p.route("**/api/new/model", (r) => { p.posts.push({ url: r.request().url(), body: r.request().postDataJSON() }); r.fulfill({ json: {} }); });
  await p.goto("/#/today");
  await ready(p);
  await p.evaluate(() => go("#/new"));
  check(where, await until(p, () => [...document.querySelectorAll(".pick.where")].some((b) => b.offsetParent)), "New chat with Where");
  await p.evaluate(() => [...document.querySelectorAll(".pick.model")].find((b) => b.offsetParent).click());
  const rowSel = layout === "wide" ? ".picker-row" : ".sheet .menu-item";
  check(where, await until(p, (sel) => [...document.querySelectorAll(sel)].some((x) => /GPT-6\.3-Astra/.test(x.innerText)), rowSel),
    "picker offers Codex from peer server");
  const astra = await p.evaluate((sel) => ([...document.querySelectorAll(sel)].find((x) => /GPT-6\.3-Astra/.test(x.innerText)) || {}).innerText || "", rowSel);
  check(where, /On Server/.test(astra), `says On Server (${astra.replace(/\n/g, " ")})`);
  await p.evaluate((sel) => [...document.querySelectorAll(sel)].find((x) => /GPT-6\.3-Astra/.test(x.innerText)).click(), rowSel);
  check(where, await until(p, () => !document.querySelector(".picker, .sheet-back")
    && /Server/.test([...document.querySelectorAll(".pick.where")].find((b) => b.offsetParent).innerText)),
    "picked: routes to Server");
  await p.evaluate(() => [...document.querySelectorAll(".pick.where")].find((b) => b.offsetParent).click());
  check(where, await until(p, (sel) => [...document.querySelectorAll(sel)].some((x) => /Laptop/.test(x.innerText)), rowSel), "Where opens");
  await p.evaluate((sel) => [...document.querySelectorAll(sel)].find((x) => /Laptop/.test(x.innerText)).click(), rowSel);
  check(where, await until(p, () => /Codex isn't set up on Laptop/.test(([...document.querySelectorAll(".new-under")].find((b) => b.offsetParent) || {}).innerText || "")),
    "switching back to Laptop warns Codex isn't set up there");
  check(where, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await p.context().close();
}

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("codex-chat-view");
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
