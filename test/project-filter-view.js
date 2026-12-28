// Projects, one project at a time (today.js projectsPickButton): on the
// bar, right of the search, while Projects is on and its chats are in two
// projects or more, All projects ▾ (All on a phone). A tap opens them under
// it: All projects, then each project with a chat there in your order
// (amarchy projects; one you haven't ordered after), each with its color's
// dot and how many chats (never how many wait on you); the one shown checked. A
// project picked: its name on the button, lit, its dot by it, and Projects
// shows only its chats (At work, Now and For later as ever); the Projects
// tab says its name alone, as ever. Kept on this device (a reload shows the
// same); New chat from there starts in it; All projects shows them all
// again; a project with no chat left shows them all, and with one project
// only there's no button. Never on Agents nor on New chat. The same button
// and list on the phone (the bar's second row, with the search and the
// score) and on a computer. With screenshots.
//
//   node test/project-filter-view.js          both layouts
//   node test/project-filter-view.js phone    one layout (phone | wide)
//
// Needs what test/today-view.js needs (Chromium, playwright-core): it
// borrows its server, page and demo chats. Exits 0 when every check passed.

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const homes = require("./homes");
const { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures } = require("./today-view");

const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "project-filter-view-"));
const ONLY = process.argv[2];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The bar's button as it shows, where it is (by the search, the score),
// the chats' cards under it (by id), the Projects tab's number (all in Now, every project's).
const state = (p) => p.evaluate(() => {
  const slot = document.querySelector(".board-head .board-filter");
  const b = slot && !slot.hidden ? slot.querySelector(".ui-filter-pick") : null;
  const box = (el) => { const r = el && el.getBoundingClientRect(); return r ? { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom) } : null; };
  const search = box(document.querySelector(".board-head .board-search")), score = box(document.querySelector(".board-head .board-score")), me = box(b);
  return {
    button: b ? { words: b.innerText.trim(), on: b.classList.contains("on"), dot: !!b.querySelector(":scope > [class^='ph-'] > .ui-dot"),
                  dotColor: b.querySelector(".ui-dot") ? getComputedStyle(b.querySelector(".ui-dot")).backgroundColor : "", expanded: b.getAttribute("aria-expanded") } : null,
    // Right of the search, in its row; the score after it, all in the width.
    placed: !!me && me.l >= search.r && me.r <= score.l && Math.abs((me.t + me.b) / 2 - (search.t + search.b) / 2) < 4 && score.r <= innerWidth,
    cards: [...document.querySelectorAll(".board-today .today-home-projects .tcard[data-id]")].map((c) => c.dataset.id),
    rowInPage: !!document.querySelector(".board-today .home-filter, .board-today .ui-filter-pick"),
    tab: document.querySelector('.board-switch [data-tab="projects"]').textContent.trim(),
    kept: localStorage.getItem("home-project") || "",
    over: document.documentElement.scrollWidth <= innerWidth,
  };
});

// The dropdown, opened from the bar's button: its rows (words, detail, a dot, checked).
const open = async (p) => {
  await p.evaluate(() => document.querySelector(".board-head .board-filter .ui-filter-pick").click());
  await until(p, () => !!document.querySelector(".ui-dropdown .ui-drop-row"));
  return p.evaluate(() => [...document.querySelectorAll(".ui-dropdown .ui-drop-row")].map((r) => [r.querySelector("b").textContent,
    (r.querySelector("small") || {}).textContent || "", !!r.querySelector(".ui-dot"), r.getAttribute("aria-checked") === "true"]));
};
const pick = (p, label) => p.evaluate((label) => {
  const r = [...document.querySelectorAll(".ui-dropdown .ui-drop-row")].find((x) => x.querySelector("b").textContent === label);
  if (r) r.click();
  return !!r;
}, label);

const toProjects = (p) => p.evaluate(() => boardTab("projects"))
  .then(() => until(p, () => board.tab === "projects" && !!document.querySelector(".board-today .today-home-projects")));

async function run(browser, layout, port) {
  const where = layout;
  const phone = layout === "phone";
  const p = await page(browser, layout, port);
  await p.goto("/#/today");
  await ready(p);
  await p.evaluate(() => localStorage.removeItem("home-project"));
  check(where, await toProjects(p), "Projects");
  await until(p, () => !document.querySelector(".board-head .board-filter").hidden);
  const NOW = `Projects${await p.evaluate(() => document.querySelectorAll(".board-today .today-now .tcard[data-id]").length)}`;
  check(where, NOW !== "Projects0", `some in Now (${NOW})`);

  // On the bar, right of the search: All projects (All on a phone), not lit; nothing over the chats.
  let s = await state(p);
  check(where, s.button && s.button.words === (phone ? "All" : "All projects") && !s.button.on && !s.button.dot,
        `on the bar: ${phone ? "All" : "All projects"} ▾, not lit (${JSON.stringify(s.button)})`);
  check(where, s.placed && s.over, "right of the search, in its row, the score after it, all in the width");
  check(where, !s.rowInPage, "nothing over the chats: it's on the bar");
  const everyone = s.cards;
  check(where, everyone.includes("proj-done2") && everyone.includes("proj-ask") && s.tab === NOW, `every project's chats, the tab counting those in Now (${s.tab}, ${everyone.join(", ")})`);

  // Its list: All projects, Proj (yours first), Other (not ordered: after); how many chats, and how many need you.
  let rows = await open(p);
  check(where, same(rows, [["All projects", "9 chats · 3 need you", false, true], ["Proj", "8 chats · 3 need you", true, false], ["Other", "1 chat", true, false]]),
        `a tap: All projects (checked), then each project, its dot, its chats and what needs you in it (${JSON.stringify(rows)})`);
  check(where, (await state(p)).button.expanded === "true", "the button says it's open");
  await sleep(400);      // (it fades in)
  await p.screenshot({ path: path.join(SHOTS, `project-filter-${layout}-open.png`) });

  // Other: only its chat; the button names it, lit, its dot; Projects' tab as ever.
  check(where, await pick(p, "Other"), "Other picked");
  await until(p, () => !document.querySelector('.board-today .today-home-projects .tcard[data-id="proj-ask"]'));
  s = await state(p);
  check(where, same(s.cards, ["proj-done2"]), `Other: only its chat (${s.cards.join(", ")})`);
  check(where, s.button.words === "Other" && s.button.on && s.button.dot && s.tab === NOW && !(await p.evaluate(() => !!document.querySelector(".ui-dropdown"))),
        `the list closed; the button says Other, lit, its dot; Projects' tab counts every project's still (${JSON.stringify(s.button)}, ${s.tab})`);
  check(where, s.kept === "other", "kept on this device");
  check(where, s.placed && s.over, "still right of the search, in the width");
  await p.screenshot({ path: path.join(SHOTS, `project-filter-${layout}-other.png`) });

  // A reload: the same.
  await p.reload();
  await ready(p);
  await toProjects(p);
  await until(p, () => !document.querySelector(".board-head .board-filter").hidden);
  s = await state(p);
  check(where, same(s.cards, ["proj-done2"]) && s.button && s.button.words === "Other" && s.button.on, `a reload: still Other only (${s.cards.join(", ")})`);
  rows = await open(p);
  check(where, same(rows.map((r) => r[3]), [false, false, true]), "its list checks Other");

  // All projects: all of them, the button as it was.
  check(where, await pick(p, "All projects"), "All projects picked");
  await until(p, () => !!document.querySelector('.board-today .today-home-projects .tcard[data-id="proj-ask"]'));
  s = await state(p);
  check(where, same(s.cards, everyone) && !s.button.on && s.kept === "", `All projects: all of them, the button not lit (${s.cards.length})`);

  // Proj: its chats only, in their places.
  await open(p);
  await pick(p, "Proj");
  await until(p, () => !document.querySelector('.board-today .today-home-projects .tcard[data-id="proj-done2"]'));
  s = await state(p);
  const heads = await p.evaluate(() => [...document.querySelectorAll(".board-today .today-home-projects .tsec .tsec-title")].map((t) => t.textContent));
  check(where, same(s.cards, everyone.filter((id) => id !== "proj-done2")) && same(heads, ["At work", "Now", "For later"]) && s.button.words === "Proj",
        `Proj: its chats only, At work, Now and For later as ever (${s.cards.join(", ")}; ${heads.join(", ")})`);

  // Never on Agents, nor on New chat; New chat from Other's chats starts in Other.
  await p.evaluate(() => boardTab("agents"));
  check(where, await until(p, () => document.querySelector(".board-head .board-filter").hidden), "not on Agents");
  await toProjects(p);
  await open(p);
  await pick(p, "Other");
  await until(p, () => !document.querySelector('.board-today .today-home-projects .tcard[data-id="proj-ask"]'));
  await p.evaluate(() => { localStorage.setItem("last-project", "proj"); boardNew(); });
  check(where, await until(p, () => board.composing && desk.newChat && desk.newChat.repo() === "other"), "New chat from Other's chats starts in Other");
  check(where, await p.evaluate(() => document.querySelector(".board-head .board-filter").hidden), "not on New chat");
  await p.evaluate(() => boardTab("projects"));

  // Other's chat gone (closing): all of them again, no button with one project left.
  await p.evaluate(() => { window.__rows = { ...(window.__rows || {}), "proj-done2": { setup: true } }; app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "proj-done2" ? { ...x, setup: true } : x)) }; refresh(); });
  await until(p, () => document.querySelector(".board-head .board-filter").hidden);
  s = await state(p);
  check(where, s.button === null && s.cards.includes("proj-ask") && !s.cards.includes("proj-done2"),
        `a project with no chat left: all of them, and no button with one project only (${s.cards.join(", ")})`);
  await p.evaluate(() => { delete window.__rows["proj-done2"]; app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "proj-done2" ? { ...x, setup: false } : x)) }; refresh(); });
  await until(p, () => !document.querySelector(".board-head .board-filter").hidden);
  s = await state(p);
  check(where, same(s.cards, ["proj-done2"]) && s.button.words === "Other", `back: as you left it (${s.cards.join(", ")})`);

  await p.evaluate(() => { localStorage.removeItem("home-project"); todayUI.project = null; });
  check(where, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await p.context().close();
}

(async () => {
  const pw = loadPlaywright();
  const home = homes.home("project-filter-view");
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    for (const layout of ["phone", "wide"]) {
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
