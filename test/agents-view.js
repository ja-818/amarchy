// Your agents in a browser, on the phone and on a computer alike: besides
// your assistant, chats that live on (amarchy agents). On top of the home's
// Agents tab (the first, the one it opens on), every one's row, right after
// your assistant, in the host's order: its name and its picture (yours,
// else its initial on its project's color); one with nothing for you its
// row still, in its place (no faces, no groups). Its missions (a chat in its
// own folder) are on Projects, among your chats, its picture on the card
// and its project named, not under it on Agents. Never a mission: no
// Complete on its card, its head, its menu or its keys, no Stalled, no Done
// to complete, not new, no priority; Complete all, in the head of Projects'
// Now, takes the chats and not it, and says how many (as the lists' heads do). Working, it says typing… on its row, never a card on
// Projects. Asking you something, it's your move like any chat's, on the
// Agents tab still (its row has the question). Something new from it: a dot
// on its row, whether and never how many it wrote (the tab counts what's your
// move, and each row says its own part; no Waiting on you, no Board on a row), gone once
// its chat opens. Its chat:
// its name and picture on the bar, "Message Fireship" in the box, no Done
// strip. Who it is: its emoji and tone, set in
// its sheet and never shown anywhere else (the emoji is for chatting), and
// its soul, read as the sheet opens (GET /soul), in a box of its own, saved
// with the rest only once read. Its sheet
// (name, who it is, picture, chime, Not an agent any more), the sheet that
// makes one, Settings' Agents and Tell me, the chimes' sheet with a tab each,
// and its own chime when it rings. The phone and wide: the same rows, chats
// and mission's card. With screenshots.
//
//   node test/agents-view.js          both layouts
//   node test/agents-view.js phone    one layout (phone | wide)
//
// Needs what test/today-view.js needs. Exits 0 when every check passed.

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)
const { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures, CHATS, T, NOW } = require("./today-view.js");

const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "agents-view-"));
const ONLY = process.argv[2];
const shapes = {};      // layout -> what the home showed (the phone and wide compared)

// Your agents among the chats, out of order (the home puts them on its
// Agents tab): Fireship (no picture of yours: its initial), done and merged,
// quiet for days and unseen, which would make any other chat Done, Stalled
// and New; Scout, with a picture of yours and two messages you haven't read;
// and another chat in Fireship's folder, its mission (the host says whose:
// owner).
const FIRESHIP = { id: "fireship-fireship", repo: "fireship", name: "fireship", task: "", status: "idle", engine: "chat", path: "/tmp/fs",
                   assistant: "agent", assistant_name: "Fireship", picture: "", chime: "elementary", unseen: true,
                   merged: { at: NOW - 3600, n: 1, since: 0 }, today: T({ goal: "Post every day", state: "done", at: NOW - 5 * 86400 }) };
const SCOUT = { id: "scout-scout", repo: "scout", name: "scout", task: "Scout", status: "idle", engine: "chat", path: "/tmp/sc", priority: "high",
                assistant: "agent", assistant_name: "Scout", picture: "0123456789ab", chime: "fairy", today: T({}),
                emoji: "🦉", tone: "wise, dry, a little smug", unread: 2, news: true, said: "Three new papers on agents", said_at: NOW - 300 };
const NEAR = { id: "fireship-ideas", repo: "fireship", name: "ideas", task: "Ideas: next week", status: "idle", engine: "chat", path: "/tmp/fi",
               assistant: "near", assistant_name: "Fireship", owner: "fireship-fireship", today: T({ goal: "List next week's posts" }) };
const AGENTS = [SCOUT, ...CHATS.slice(1, 4), FIRESHIP, NEAR, ...CHATS.slice(4), CHATS[0]];

// The home's tab, Agents or Projects: tapped, and drawn (only it).
const tab = async (p, which) => {
  await p.click(`.board-switch [data-tab="${which}"]`);
  return until(p, (w) => board.tab === w && !!document.querySelector(`.board-today .today-home-${w}`)
    && !document.querySelector(`.board-today .today-home-${w === "agents" ? "projects" : "agents"}`), which);
};
// What the home shows: the agents' rows on top of the Agents tab, in order
// (and any group or face, of which there are none now); the chats on the
// Projects tab; and whether Agents is the first tab and the one it opens
// on. (Back on Agents after.)
const ROWS = () => [...document.querySelectorAll(".board-today .today-home-agents .home-agents > .ticket > .tcard, .board-today .today-home-agents .home-agents > .tcard")].map((c) => c.dataset.id);
// Whether something's new, never how many it wrote: each agent's row (its dots,
// what they say, its part of what's your move), the tabs' own words, and what
// the home no longer has.
const CALM = () => ({
  rows: [...document.querySelectorAll(".board-today .home-agents .tcard[data-id]")].map((c) => { const dots = [...c.querySelectorAll(".ui-news")].filter((d) => d.getClientRects().length); return {
    id: c.dataset.id, dots: dots.length, dotText: dots.map((d) => d.textContent).join(""), dotLabel: dots.length ? dots[0].getAttribute("aria-label") : "",
    lit: !!c.querySelector(".tcard-time.on"), yours: (c.querySelector(".tcard-yours") || {}).textContent || "", counts: c.querySelectorAll(".tab-count, .tcard-count, .ui-unread").length, label: (c.querySelector(".tcard-head") || c).getAttribute("aria-label") || c.getAttribute("aria-label") || "" }; }),
  tabs: [...document.querySelectorAll(".board-switch .control")].map((t) => t.textContent.trim()),
  waiting: !!document.querySelector(".today-waiting, .k-waiting"), boards: document.querySelectorAll(".home-agents .agent-board").length,
});
const home = async (p) => {
  const first = await p.evaluate(() => ({ tabs: [...document.querySelectorAll(".board-switch .control")].map((t) => t.dataset.tab),
                                          on: board.tab, shown: !!document.querySelector(".board-today .today-home-agents") }));
  const rows = await p.evaluate(ROWS);
  const agents = await p.evaluate((rows) => {
    const a = document.querySelector(".board-today .today-home-agents");
    return { rows, groups: a ? a.querySelectorAll(".ui-group").length : 0, faces: a ? a.querySelectorAll(".ui-faces, .tcard.k-face").length : 0,
             // (Any chat's card there but the agents' rows: a mission under its agent, say.)
             others: a ? [...a.querySelectorAll(".tcard[data-id]")].map((c) => c.dataset.id).filter((id) => !rows.includes(id)) : [] };
  }, rows);
  await tab(p, "projects");
  const projects = await p.evaluate(() => [...document.querySelectorAll(".board-today .today-home-projects .tcard[data-id]")].map((c) => c.dataset.id));
  await tab(p, "agents");
  return { ...agents, projects, first: first.tabs.join() === "agents,projects" && first.on === "agents" && first.shown };
};
// An agent's row on the Agents tab.
const ROW = (id) => `.board-today .today-home-agents .home-agents .tcard[data-id="${id}"]`;
const set = (p, id, o) => p.evaluate(([id, o]) => {
  app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === id ? { ...x, ...o, today: { ...x.today, ...(o.today || {}) } } : x)) };
  refresh();
}, [id, o]);
const back = (p) => p.evaluate((chats) => { app.view = { ...app.view, sessions: chats.map((c) => ({ ...c })) }; refresh(); }, AGENTS);
// Whether the page told the host this, within a few seconds (what it sends goes after the click, not with it).
const posted = async (p, test, ms = 3000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (p.posts.some(test)) return true;
  return p.posts.some(test);
};
const sheetText = (p) => p.evaluate(() => { const s = [...document.querySelectorAll(".sheet")].pop(); return s ? s.innerText : ""; });

async function run(browser, port, layout) {
  const where = layout;
  const p = await page(browser, layout, port, { chats: AGENTS });
  for (const what of ["agent", "assistant", "priority"]) {
    await p.route(`**/api/session/*/${what}`, (r) => { p.posts.push({ url: r.request().url(), body: r.request().postDataJSON() }); r.fulfill({ json: {} }); });
  }
  // Its soul, as the host keeps it (p.souls: by id; none: it isn't an agent; "fail": the host can't say).
  p.souls = { "fireship-fireship": "You are Fireship, a showman of the underworld.\n\nYour world: the timers are your heralds." };
  await p.route("**/api/session/*/soul", (r) => {
    const id = decodeURIComponent(r.request().url().split("/api/session/")[1].split("/")[0]);
    const soul = p.souls[id];
    if (soul === "fail") return r.fulfill({ status: 502, json: { error: "Castle is off" } });
    return soul === undefined ? r.fulfill({ status: 409, json: { error: "It isn't one of your agents" } }) : r.fulfill({ json: { soul, max: 3000 } });
  });
  await p.route("**/api/sound", (r) => {
    const b = r.request().postDataJSON();
    p.posts.push({ url: r.request().url(), body: b });
    r.fulfill({ json: { sounds: [{ name: "kalimba", label: "Kalimba" }, { name: "tine", label: "Tine" }], sound: "kalimba", assistant_sound: "herald",
                        agent_sounds: { "fireship-fireship": b.agent === "fireship-fireship" ? b.name : "elementary", "scout-scout": "fairy" } } });
  });
  await p.goto("/");
  await ready(p);
  await until(p, () => !!document.querySelector(".board-today .tcard[data-id=fireship-fireship]"));

  // Agents (the first tab, open): every agent's row on top, your assistant first, then your agents in the host's order; Projects, none of them there.
  const order = await home(p);
  check(where, JSON.stringify(order.rows) === JSON.stringify(["me-jaken", "scout-scout", "fireship-fireship"]) && order.first,
        `Agents, the first tab, open: on top your assistant's row, then your agents' in the host's order (${order.rows.join(", ")})`);
  check(where, !order.groups && !order.faces && !order.others.length, `each a row, no groups, no faces, no chat's card among them (${JSON.stringify(order)})`);
  // What waits on you isn't listed there: Scout wrote twice, a dot on its row
  // and its time lit; your assistant's commitments due now, in its chat's
  // board, its row saying how many; the tabs, each its count.
  const calm = await p.evaluate(CALM);
  check(where, JSON.stringify(calm.rows.map((r) => [r.id, r.dots, r.lit])) === JSON.stringify([["me-jaken", 0, false], ["scout-scout", 1, true], ["fireship-fireship", 0, false]]),
        `Scout wrote: a dot on its row, its time lit; the others none (${JSON.stringify(calm.rows)})`);
  check(where, calm.rows.every((r) => r.dotText === "" && !r.counts) && calm.rows[1].dotLabel && /something new/.test(calm.rows[1].label) && !/something new/.test(calm.rows[2].label),
        "said to a screen reader, never how many");
  check(where, !calm.waiting && !calm.boards && await p.evaluate(() => todayCount(app.view) >= 3), "3 commitments due: no Waiting on you, no Board on a row");
  check(where, JSON.stringify(calm.tabs) === JSON.stringify(["Agents3", "Projects3"]) && calm.rows.map((r) => r.yours).join() === "3 for you,,", `the tabs, each its count; Agents' 3 are your assistant's, and its row says so (${JSON.stringify(calm.tabs)}, ${JSON.stringify(calm.rows.map((r) => r.yours))})`);
  check(where, order.projects.length && !order.projects.some((id) => /^(me-jaken|scout-scout|fireship-fireship)$/.test(id)),
        `the Projects tab: the chats, not your agents (${order.projects.join(", ")})`);
  const card = await p.evaluate(() => {
    const c = document.querySelector(".board-today .tcard[data-id=fireship-fireship]"), s = document.querySelector(".board-today .tcard[data-id=scout-scout]");
    const letter = c.querySelector(".tcard-head svg.avatar.letter");
    return { assistant: c.classList.contains("k-assistant"), title: c.querySelector(".tcard-head").innerText.includes("Fireship"),
             letter: letter ? letter.textContent : "", hue: letter ? /ph-\d/.test(letter.getAttribute("class")) : false,
             // Drawn the whole size of its box (no list row's padding shrinking it), the size an agent's row gives a picture.
             size: letter ? Math.round(letter.getBoundingClientRect().width) : 0, pad: letter ? getComputedStyle(letter).padding : "",
             want: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--avatar-list")),
             chip: !!c.querySelector(".tcard-chip"), flag: !!s.querySelector(".prio"), complete: [...c.querySelectorAll(".tbtn")].some((b) => /Complete/.test(b.innerText)),
             pill: (c.querySelector(".tpill") || {}).innerText || "", sub: (c.querySelector(".tcard-sub") || {}).innerText || "",
             pic: (s.querySelector(".tcard-head img.avatar") || {}).getAttribute ? s.querySelector(".tcard-head img.avatar").getAttribute("src") : "" };
  });
  check(where, card.assistant && card.title && !card.chip, `an agent's card: its name, as your assistant's is (${JSON.stringify(card)})`);
  check(where, card.letter === "F" && card.hue && card.size === card.want && card.want >= 64 && card.pad === "0px",
    `no picture of yours: its initial, on its project's color, as big as a picture (${card.size}px of ${card.want}, padding ${card.pad})`);
  check(where, card.pic === "/picture/0123456789ab-192.png", `a picture of yours: that one (${card.pic})`);
  const scout = await p.evaluate(() => document.querySelector(".board-today .tcard[data-id=scout-scout] .tcard-title").innerText);
  check(where, scout === "Scout", `with an emoji: its name alone, its picture as it is (${scout})`);
  check(where, !card.flag, "pinned before it was an agent: no flag (it's on top whatever its priority)");
  check(where, !card.complete && !card.pill && !/Stalled|New|Merged|Done/.test(card.sub), `done, merged, quiet for days, unseen: still never to complete, no state pill, a conversation's row (${card.sub})`);
  const parts = await p.evaluate(() => { const q = todayParts(app.view); const ids = (l) => l.map((s) => s.id);
    return { fresh: ids(q.fresh), done: ids(q.done), stale: ids(q.stale), ready: ids(q.ready), agents: ids(q.agents), stalled: missionIsStalled(row("fireship-fireship")) }; });
  check(where, JSON.stringify(parts.agents) === JSON.stringify(["scout-scout", "fireship-fireship"]) && ![...parts.fresh, ...parts.done, ...parts.stale, ...parts.ready].some((id) => /scout|fireship-fireship/.test(id)) && !parts.stalled,
        `not new, done, stalled or ready, as a mission is (${JSON.stringify(parts)})`);
  check(where, await p.evaluate(() => !document.querySelector(".board-today .today-all")), "Agents: no Complete all (nothing of it to complete)");
  await p.screenshot({ path: path.join(SHOTS, `${where}-agents.png`), fullPage: true });
  await p.locator(".board-today .today-home-agents .home-agents").screenshot({ path: path.join(SHOTS, `${where}-agent-rows.png`) });      // (the agents' rows, on top)
  // A chat in its folder: its mission, on Projects among your chats, its agent's picture on its card and its project named; not under it on Agents.
  check(where, order.projects.includes("fireship-ideas") && !order.others.includes("fireship-ideas"), `a chat in its folder: on Projects, not on Agents (${order.projects.join(", ")})`);
  await tab(p, "projects");
  const all = await p.evaluate(() => ({ label: (document.querySelector(".today-now .tsec-head .today-all") || {}).innerText || "", done: String((document.querySelector(".today-now .today-all") || {}).todayData || "").split(",").filter(Boolean),
    heads: [...document.querySelectorAll(".today-home-projects .tsec-head")].map((x) => x.innerText.replace(/\s+/g, " ").trim()), counts: document.querySelectorAll(".today-home-projects .tsec-count").length }));
  check(where, all.label.trim() === "Complete all 2" && all.done.length === 2 && !all.done.some((id) => /^(scout-scout|fireship-fireship)$/.test(id)),
        `Projects: Complete all, in Now's head; the chats' (2), not the agent's (${JSON.stringify(all)})`);
  check(where, all.heads.length === 3 && all.counts === 3 && all.heads.every((t) => /^(At work|Now|For later) \d/i.test(t)), `each list counts its own (${all.heads.join(" | ")})`);
  const mission = await p.evaluate(() => {
    const c = document.querySelector(".today-home-projects .tcard[data-id=fireship-ideas]"), own = document.querySelector(".today-home-projects .tcard[data-id=proj-later]");
    const lead = c && c.querySelector(".tcard-head .avatar");
    return c && { lead: lead ? `${lead.tagName.toLowerCase()}.${[...lead.classList].join(".")}` : "", letter: lead ? lead.textContent : "", chip: (c.querySelector(".tcard-chip") || {}).textContent || "",
                  project: projectName("fireship"), title: (c.querySelector(".tcard-title") || {}).textContent, own: !!own && !own.querySelector(".tcard-head .avatar") };
  });
  check(where, mission && /^svg\..*letter/.test(mission.lead) && mission.letter === "F" && !!mission.chip && mission.chip === mission.project && mission.title === "Ideas: next week" && mission.own,
        `its mission's card: Fireship's picture (its initial) on it, its project named; a chat of yours, none (${JSON.stringify(mission)})`);
  await p.locator(".today-home-projects .tcard[data-id=fireship-ideas]").screenshot({ path: path.join(SHOTS, `${where}-agent-mission.png`) });      // (its mission, on Projects)
  shapes[layout] = { rows: order.rows, projects: order.projects, mission };
  await tab(p, "agents");

  // Working: its row on Agents says typing…, no card of it on Projects. Asking you something: your move, its row still, its question and its picture, the Agents tab counting it.
  await set(p, "fireship-fireship", { status: "working" });
  check(where, await until(p, (r) => /typing…/.test((document.querySelector(`${r} .tcard-sub`) || {}).innerText || ""), ROW("fireship-fireship")),
        "working: its row on Agents, typing…");
  await tab(p, "projects");
  check(where, await p.evaluate(() => !!document.querySelector(".today-home-projects .tcard[data-id]") && !document.querySelector(".today-home-projects .tcard[data-id=fireship-fireship]")), "not a Working card on Projects");
  await tab(p, "agents");
  await set(p, "fireship-fireship", { status: "waiting", asks: "Claude asks to post on X" });
  check(where, await until(p, () => { const c = document.querySelector(".board-today .tcard.k-assistant[data-id=fireship-fireship]"); return !!c && !!c.closest(".today-home-agents") && !!c.querySelector(".tcard-head .avatar") && /post on X/.test(c.innerText) && /asks you/.test(c.querySelector(".tcard-sub").innerText); }),
        "asking you: its row on Agents still, its question, its picture");
  check(where, await p.evaluate(() => todayCount(app.view) >= 1 && todayParts(app.view).asks.some((s) => s.id === "fireship-fireship")), "and counted as your move");
  const asked = await p.evaluate(CALM);
  check(where, JSON.stringify(asked.tabs) === JSON.stringify(["Agents4", "Projects3"]) && !asked.waiting && asked.rows.map((r) => r.yours).join() === "3 for you,,1 for you", `on Agents' count, and on its row: 1 for you (${JSON.stringify(asked.tabs)}, ${JSON.stringify(asked.rows.map((r) => r.yours))})`);
  await back(p);
  await until(p, () => !/asks you/.test((document.querySelector(".board-today .tcard[data-id=fireship-fireship] .tcard-sub") || {}).innerText || ""));

  // Nothing for you (nothing unread, no question, not working): its row still, in its place, as a messaging app keeps a chat.
  await set(p, "scout-scout", { unread: 0, news: false });
  check(where, await until(p, (r) => { const c = document.querySelector(r);
    return !!c && !c.querySelector(".ui-news, .ui-unread, .tcard-count") && !!c.querySelector(".tcard-head img.avatar") && !document.querySelector(".today-home-agents .ui-faces, .today-home-agents .tcard.k-face"); }, ROW("scout-scout")),
        "Scout, nothing for you: its row, its picture, no dot on it; no face");
  check(where, JSON.stringify(await p.evaluate(ROWS)) === JSON.stringify(["me-jaken", "scout-scout", "fireship-fireship"]), `and in its place (${await p.evaluate(ROWS)})`);
  await back(p);
  await until(p, (r) => !!document.querySelector(r), ROW("scout-scout"));

  // Its keys on the board: Ctrl+Alt+W (Complete) does nothing to it, nor x and p (plain keys only move).
  await p.evaluate(() => { const c = document.querySelector(".board-today .tcard[data-id=fireship-fireship] .tcard-head"); c.focus(); });
  const before = p.posts.length;
  await p.keyboard.press("Control+Alt+KeyW");
  await p.keyboard.press("x");
  await p.keyboard.press("p");
  await sleep(400);
  check(where, !(await p.$(".mission")) && !p.posts.slice(before).some((x) => /close|priority/.test(x.url)), "Ctrl+Alt+W, x and p on it: no Complete, no priority");
  await p.evaluate(() => todayComplete(row("fireship-fireship")));
  await sleep(300);
  check(where, !(await p.$(".mission")) && !p.posts.some((x) => /fireship-fireship\/close/.test(x.url)), "Complete asked anyway: it stays");

  // Its menu: no priority, no Complete; its line instead.
  await p.evaluate(() => rowMenu(row("fireship-fireship")));
  let t = await sheetText(p);
  check(where, /Fireship, an agent: who it is, picture, chime/.test(t) && !/Complete/.test(t) && !/Pinned|For later/.test(t), `its menu: its line, no priority or Complete (${t.replace(/\n/g, " | ")})`);
  await p.evaluate(() => closeSheets());
  const items = await p.evaluate(() => sessionItems(row("fireship-fireship")).map((i) => i.label));
  check(where, items.includes("Fireship, an agent…") && !items.some((l) => /Complete|Pinned|For later/.test(l)), `a computer's menu too (${items.join(", ")})`);
  const plain = await p.evaluate(() => sessionItems(row("proj-done")).map((i) => i.label));
  check(where, plain.includes("Make it an agent…") && plain.includes("Complete mission"), "a chat's: Make it an agent…, Complete");

  // Its sheet: name, picture (its initial), chime; not an agent any more.
  await p.evaluate(() => agentSheet(row("fireship-fireship")));
  t = await sheetText(p);
  check(where, /An agent/i.test(t) && /Its chime/.test(t) && /Not an agent any more/.test(t) && !!(await p.$(".sheet svg.avatar.letter.big")), "its sheet: name, its initial big, chime, Not an agent any more");
  await sleep(500);
  await p.screenshot({ path: path.join(SHOTS, `${where}-agent-sheet.png`) });
  await p.evaluate(() => [...document.querySelectorAll(".sheet button")].find((b) => b.innerText === "Not an agent any more").click());
  check(where, await until(p, () => !document.querySelector(".sheet")) && p.posts.some((x) => /fireship-fireship\/agent$/.test(x.url) && x.body.off === true), "Not an agent any more: told to the host");
  // A chat made one, by the name you give it.
  await p.evaluate(() => agentSheet(row("proj-done")));
  t = await sheetText(p);
  check(where, /Make it an agent\?/.test(t) && /Make it my assistant/.test(t) && /takes the place of Jaken/.test(t), "a chat's sheet: an agent, or your assistant in Jaken's place");
  await sleep(500);
  await p.screenshot({ path: path.join(SHOTS, `${where}-make-agent.png`) });
  await p.evaluate(() => { const s = [...document.querySelectorAll(".sheet")].pop(); s.querySelector("input").value = "Studier"; [...s.querySelectorAll("button")].find((b) => b.innerText === "Make it an agent").click(); });
  check(where, await until(p, () => !document.querySelector(".sheet")) && p.posts.some((x) => /proj-done\/agent$/.test(x.url) && x.body.name === "Studier"), "Make it an agent: told to the host, its name");

  // The chimes: a tab each; one picked for Fireship goes as its own.
  await p.evaluate(() => soundSheet(null));
  check(where, await until(p, () => !!document.querySelector(".sheet .seg")), "the chimes' sheet");
  const tabs = await p.evaluate(() => [...document.querySelectorAll(".sheet .seg .control")].map((b) => b.innerText));
  check(where, JSON.stringify(tabs) === JSON.stringify(["Chats", "Jaken", "Scout", "Fireship"]), `a tab for the chats, your assistant and each agent (${tabs.join(", ")})`);
  await p.evaluate(() => [...document.querySelectorAll(".sheet .seg .control")].find((b) => b.innerText === "Fireship").click());
  check(where, await until(p, () => !!document.querySelector('.sheet .menu-item.on[data-sound="elementary"], .sheet .menu-item.on')), "Fireship's tab: its chime lit");
  await p.evaluate(() => document.querySelector('.sheet .menu-item[data-sound="tine"]').click());
  check(where, await posted(p, (x) => /\/api\/sound$/.test(x.url) && x.body.agent === "fireship-fireship" && x.body.name === "tine"), "picked: Fireship's own, told to the host");
  check(where, await until(p, () => row("fireship-fireship").chime === "tine"), "its row rings with it now");
  await p.evaluate(() => closeSheets());

  // It rings with its own chime, whatever the chats' alerts.
  const rang = await p.evaluate(() => {
    const played = [];
    const real = window.playSound;
    window.playSound = (src) => { played.push(src); return () => {}; };
    const v = { ...app.view, alerts: "assistant", sound: "kalimba", sessions: app.view.sessions.map((s) => ({ ...s, status: "working" })) };
    desk.statuses = null;
    chime(v);
    chime({ ...v, sessions: v.sessions.map((s) => (s.id === "scout-scout" || s.id === "proj-done2" ? { ...s, status: "waiting" } : s)) });
    window.playSound = real;
    return played;
  });
  check(where, JSON.stringify(rang) === JSON.stringify(["/sound/fairy"]), `an agent that needs you rings with its own chime, the chats' alerts off (${rang.join(", ")})`);

  // Settings: Agents, and Tell me.
  await p.evaluate(() => openSettings());
  check(where, await until(p, () => /Agents only/.test((document.querySelector(".sheet") || {}).innerText || "")), "Tell me: Agents only");
  t = await sheetText(p);
  check(where, /Jaken, Scout and Fireship, your agents, always tell you/.test(t), "and who always tells you");
  check(where, /Jaken: who it is, picture, chime/.test(t) && /Jaken is your assistant/.test(t) && /Scout: who it is, picture, chime/.test(t) && !/🦉/.test(t) && /Fireship: who it is, picture, chime/.test(t), "Agents: each by its name, your assistant first");
  check(where, /Fireship's: Tine|Fireship's: Elementary/.test(t), "the chimes' line names each agent's");
  await p.evaluate(() => { const s = [...document.querySelectorAll(".sheet .section")].find((x) => x.innerText === "Agents"); if (s) s.scrollIntoView(); });
  await sleep(500);
  await p.screenshot({ path: path.join(SHOTS, `${where}-settings.png`) });
  await p.evaluate(() => closeSheets());

  // Who it is: its emoji and tone are its voice, not an icon: with them, its
  // card, its mission's card and its head are as they were (its initial, its
  // name); its sheet sets them, and its soul (read as it opens); none yet, it
  // says it'll pick; no soul, that it writes its own.
  await set(p, "fireship-fireship", { emoji: "💀", tone: "smooth-talking showman of the underworld" });
  await set(p, "fireship-ideas", { emoji: "💀" });
  await sleep(300);
  check(where, await p.evaluate(() => { const c = document.querySelector(".board-today .tcard[data-id=fireship-fireship]");
    const a = c && c.querySelector(".tcard-head svg.avatar.letter");
    return !!a && a.textContent === "F" && c.querySelector(".tcard-title").innerText === "Fireship" && !c.innerText.includes("💀"); }),
    "with an emoji: still its initial and its name, no emoji");
  await p.screenshot({ path: path.join(SHOTS, `${where}-agents-emoji.png`), fullPage: true });
  await tab(p, "projects");
  check(where, await p.evaluate(() => { const c = document.querySelector(".today-home-projects .tcard[data-id=fireship-ideas]"); const a = c && c.querySelector(".tcard-head svg.avatar.letter");
    return !!a && a.textContent === "F" && !c.innerText.includes("💀"); }), "its mission, on Projects: its initial on it, no emoji");
  await tab(p, "agents");
  await p.evaluate(() => agentSheet(row("fireship-fireship")));
  await until(p, () => { const x = document.querySelector(".sheet .soul-field"); return !!x && !x.disabled; });
  const fields = await p.evaluate(() => { const s = [...document.querySelectorAll(".sheet")].pop();
    const e = s.querySelector(".identity-line .emoji-field"), tn = s.querySelector(".identity-line .input:not(.emoji-field)");
    const soul = s.querySelector("textarea.soul-field"), r = (x) => x ? x.getBoundingClientRect() : { width: 0, height: 0, left: 0, right: 0 };
    return { emoji: e && e.value, tone: tn && tn.value, soul: soul && soul.value, soulOn: !!soul && !soul.disabled,
             said: /plays that character for real/.test(s.innerText), w: Math.round(r(e).width),
             tw: Math.round(r(tn).width), sw: Math.round(r(soul).width), sh: Math.round(r(soul).height),
             line: Math.round(r(e).left) === Math.round(r(soul).left) && Math.round(r(tn).right) === Math.round(r(soul).right),
             big: !!s.querySelector("svg.avatar.letter.big:not(.emoji)"), title: s.innerText.split("\n")[0] }; });
  check(where, fields.emoji === "💀" && fields.tone === "smooth-talking showman of the underworld" && fields.said && fields.big && fields.title === "Fireship",
        `its sheet: its emoji and tone to change, its picture and name as they are (${JSON.stringify(fields)})`);
  check(where, fields.w > 30 && fields.w < 80 && fields.tw > fields.w * 2, `the emoji a small box, the tone the rest of the row (${fields.w}px, ${fields.tw}px)`);
  check(where, fields.soulOn && /^You are Fireship, a showman/.test(fields.soul) && /\n\nYour world: the timers are your heralds\.$/.test(fields.soul),
        `its soul: read as the sheet opens, its paragraphs as kept, in a box to change (${JSON.stringify(fields.soul)})`);
  check(where, fields.line && fields.sh > 150, `the soul's box under the emoji and the tone, as wide as both, tall (${fields.sw}px x ${fields.sh}px)`);
  await sleep(400);
  await p.screenshot({ path: path.join(SHOTS, `${where}-agent-identity-sheet.png`) });
  // Enter in the soul's box is a new line, not Save.
  await p.focus(".sheet textarea.soul-field");
  await p.keyboard.press("End");
  await p.keyboard.press("Control+End");
  await p.keyboard.press("Enter");
  await p.keyboard.type("What you never do: fudge a number.");
  check(where, await p.evaluate(() => !!document.querySelector(".sheet textarea.soul-field") && /heralds\.\nWhat you never do: fudge a number\.$/.test(document.querySelector(".sheet textarea.soul-field").value)),
        "Enter in the soul: a new line, the sheet still open");
  await p.evaluate(() => { const s = [...document.querySelectorAll(".sheet")].pop();
    s.querySelector(".identity-line .emoji-field").value = "🔥";
    s.querySelector(".identity-line .input:not(.emoji-field)").value = "proud, grumpy fire demon under contract";
    [...s.querySelectorAll("button")].find((b) => b.innerText === "Save").click(); });
  check(where, await until(p, () => !document.querySelector(".sheet")) && await posted(p, (x) => /fireship-fireship\/agent$/.test(x.url)
        && x.body.emoji === "🔥" && x.body.tone === "proud, grumpy fire demon under contract" && x.body.name === "Fireship"
        && /heralds\.\nWhat you never do: fudge a number\.$/.test(x.body.soul || "")), "Save: its name, emoji, tone and soul, told to the host");
  // No soul yet: it writes its own (said so); the box empty, to write.
  p.souls["fireship-fireship"] = "";
  await p.evaluate(() => agentSheet(row("fireship-fireship")));
  await until(p, () => { const x = document.querySelector(".sheet .soul-field"); return !!x && !x.disabled; });
  t = await sheetText(p);
  check(where, /No soul yet: Fireship writes its own at its next turn and tells you/.test(t), "no soul yet: it writes its own, it says");
  await p.evaluate(() => closeSheets());
  // The host can't say (its machine off): the box stays shut and says why; Save leaves the soul alone.
  p.souls["fireship-fireship"] = "fail";
  const unread = p.posts.length;
  await p.evaluate(() => agentSheet(row("fireship-fireship")));
  check(where, await until(p, () => { const x = document.querySelector(".sheet .soul-field"); return !!x && x.disabled && /couldn't be read: Castle is off/.test(x.placeholder); }),
        "its soul unread: the box shut, saying why");
  await p.evaluate(() => [...[...document.querySelectorAll(".sheet")].pop().querySelectorAll("button")].find((b) => b.innerText === "Save").click());
  check(where, await until(p, () => !document.querySelector(".sheet")) && await posted(p, (x) => p.posts.indexOf(x) >= unread && /fireship-fireship\/agent$/.test(x.url) && !("soul" in x.body)),
        "Save then: its name, emoji and tone, never an empty soul over the one it has");
  p.souls["fireship-fireship"] = "";
  await back(p);
  await set(p, "fireship-fireship", { emoji: "", tone: "" });
  await p.evaluate(() => agentSheet(row("fireship-fireship")));
  t = await sheetText(p);
  check(where, /None yet: the next time you write Fireship, it offers you three to pick from and writes its soul/.test(t), "none yet: it'll offer you three, and write its soul");
  await p.evaluate(() => closeSheets());
  await back(p);
  // The new agent's sheet says it picks who it is with you.
  await p.evaluate(() => newAgentSheet());
  check(where, /offers you three characters, and becomes the one you tap, for real: it writes its soul and plays it/.test(await sheetText(p)), "a new agent: picks who it is with you, and plays it for real");
  await p.evaluate(() => closeSheets());

  // Its chat: its name and picture on the bar, no Complete, the box calls it by name, no Done strip.
  await p.evaluate(() => todayOpen(row("fireship-fireship")));
  check(where, await until(p, () => [...document.querySelectorAll(".head-title")].some((x) => x.offsetParent && x.querySelector("svg.avatar.letter") && /Fireship/.test(x.innerText))),
        "its chat: its picture and name on the bar");
  check(where, await p.evaluate(() => ![...document.querySelectorAll(".ui-action.complete")].some((b) => b.offsetParent)), "no Complete on the bar");
  check(where, await until(p, () => [...document.querySelectorAll("textarea")].some((x) => x.offsetParent && x.placeholder === "Message Fireship")), "the box: Message Fireship");
  check(where, await p.evaluate(() => ![...document.querySelectorAll(".chat-done, .done-strip")].some((x) => x.offsetParent)), "no Done strip, merged and done as it is");
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, `${where}-agent-chat.png`) });
  await p.evaluate(() => todayOpen(row("scout-scout")));
  check(where, await until(p, () => [...document.querySelectorAll(".head-title .head-name")].some((x) => x.offsetParent && /^Scout/.test(x.innerText) && !/🦉/.test(x.innerText))),
        "its chat's bar: its name, no emoji");
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, `${where}-agent-chat-emoji.png`) });
  check(where, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await p.context().close();
}

if (require.main === module) (async () => {
  const pw = loadPlaywright();
  const home = homes.home("agents-view");
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    for (const layout of ["phone", "wide"]) {
      if (ONLY && ONLY !== layout) continue;
      console.log(layout);
      await run(browser, port, layout).catch((e) => check(layout, false, `crashed: ${e.stack}`));
    }
    if (shapes.phone && shapes.wide) {
      const a = JSON.stringify(shapes.phone), b = JSON.stringify(shapes.wide);
      check("phone = wide", a === b, `the same rows on Agents, the same chats on Projects, the same mission's card${a === b ? "" : ` (${a} vs ${b})`}`);
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
