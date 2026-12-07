// Projects, one project at a time (today.js projectsFilter): over Projects'
// chats, with two projects or more, a row of them: All, then each project
// with a chat there, in your order (amarchy projects; one you haven't
// ordered after), each with its color's dot and how many of its chats wait
// on you (as the tabs count). A tap shows only that project's chats (At
// work, Now and For later as ever), the same tap again or All shows them
// all; the Projects tab still counts every project's. Kept on this device
// (a reload shows the same); New chat from there starts in it; a project
// with no chat left shows them all, and with one project only there's no
// row. Never over Agents. The same row, words and counts on the phone and
// on a computer. With screenshots.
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

// The row as it shows: each tab's words, count, dot and whether it's on;
// the chats' cards under it (by id); the Projects tab's count.
const state = (p) => p.evaluate(() => {
  const part = document.querySelector(".board-today .today-home-projects");
  const row = part && part.querySelector(":scope > .home-filter > .ui-tabs.scroll");
  return {
    first: !!part && !!part.firstElementChild && part.firstElementChild.matches(".home-filter"),
    tabs: row ? [...row.querySelectorAll(".control")].map((b) => [b.firstChild && b.firstChild.nodeType === 3 ? b.firstChild.textContent : (b.childNodes[1] || {}).textContent,
      (b.querySelector(".tab-count") || {}).textContent || "", !!b.querySelector(".ui-tab-dot"), b.classList.contains("on") && b.getAttribute("aria-selected") === "true"]) : null,
    dots: row ? [...row.querySelectorAll(".ui-tab-dot")].map((d) => getComputedStyle(d).backgroundColor) : [],
    cards: part ? [...part.querySelectorAll(".tcard[data-id]")].map((c) => c.dataset.id) : [],
    tab: (document.querySelector('.board-switch [data-tab="projects"] .tab-count') || {}).textContent || "",
    kept: localStorage.getItem("home-project") || "",
    over: document.documentElement.scrollWidth <= innerWidth,
    rowFits: !row || row.getBoundingClientRect().left >= 0 && row.getBoundingClientRect().right <= innerWidth + 1,
  };
});

// A tap on the row's tab with these words.
const tap = (p, label) => p.evaluate((label) => {
  const b = [...document.querySelectorAll(".board-today .home-filter .control")].find((x) => x.textContent.replace(/\d+$/, "").trim() === label);
  if (b) b.click();
  return !!b;
}, label);

const toProjects = (p) => p.evaluate(() => boardTab("projects"))
  .then(() => until(p, () => board.tab === "projects" && !!document.querySelector(".board-today .today-home-projects")));

async function run(browser, layout, port) {
  const where = layout;
  let p = await page(browser, layout, port);
  await p.goto("/#/today");
  await ready(p);
  await p.evaluate(() => localStorage.removeItem("home-project"));
  check(where, await toProjects(p), "Projects");

  // All, Proj (yours first: amarchy projects), Other (not ordered: after).
  let s = await state(p);
  check(where, s.first && same(s.tabs, [["All", "", false, true], ["Proj", "3", true, false], ["Other", "", true, false]]),
        `over its chats: All (on), then each project with its dot and what waits on you there (${JSON.stringify(s.tabs)})`);
  check(where, s.dots.length === 2 && s.dots[0] !== s.dots[1], `each project its own color (${s.dots.join(" / ")})`);
  const everyone = s.cards;
  check(where, everyone.includes("proj-done2") && everyone.includes("proj-ask") && s.tab === "3", `All: every project's chats (${everyone.join(", ")})`);
  check(where, s.over && s.rowFits, "in the width");
  await p.screenshot({ path: path.join(SHOTS, `project-filter-${layout}-all.png`) });

  // Other: only its chat; its tab on; Projects still counts every project's.
  check(where, await tap(p, "Other"), "Other tapped");
  await until(p, () => !document.querySelector('.board-today .today-home-projects .tcard[data-id="proj-ask"]'));
  s = await state(p);
  check(where, same(s.cards, ["proj-done2"]), `Other: only its chat (${s.cards.join(", ")})`);
  check(where, same(s.tabs.map((t) => t[3]), [false, false, true]) && s.tab === "3" && s.tabs[1][1] === "3",
        `its tab on; Proj still says 3 wait on you, and so does Projects (${JSON.stringify(s.tabs)}, ${s.tab})`);
  check(where, s.kept === "other", "kept on this device");
  await p.screenshot({ path: path.join(SHOTS, `project-filter-${layout}-other.png`) });

  // A reload: the same.
  await p.reload();
  await ready(p);
  await toProjects(p);
  await until(p, () => !!document.querySelector(".board-today .home-filter"));
  s = await state(p);
  check(where, same(s.cards, ["proj-done2"]) && s.tabs && s.tabs[2][3], `a reload: still Other only (${s.cards.join(", ")})`);

  // The same tap again: all of them.
  check(where, await tap(p, "Other"), "Other tapped again");
  await until(p, () => !!document.querySelector('.board-today .today-home-projects .tcard[data-id="proj-ask"]'));
  s = await state(p);
  check(where, same(s.cards, everyone) && s.tabs[0][3] && s.kept === "", `tapped again: all of them, All on (${s.cards.length})`);

  // Proj: its chats only, in their places (At work, Now, For later).
  check(where, await tap(p, "Proj"), "Proj tapped");
  await until(p, () => !document.querySelector('.board-today .today-home-projects .tcard[data-id="proj-done2"]'));
  s = await state(p);
  const heads = await p.evaluate(() => [...document.querySelectorAll(".board-today .today-home-projects .tsec .tsec-title")].map((t) => t.textContent));
  check(where, same(s.cards, everyone.filter((id) => id !== "proj-done2")) && same(heads, ["At work", "Now", "For later"]),
        `Proj: its chats only, At work, Now and For later as ever (${s.cards.join(", ")}; ${heads.join(", ")})`);
  await p.screenshot({ path: path.join(SHOTS, `project-filter-${layout}-proj.png`) });

  // All: all of them.
  check(where, await tap(p, "All"), "All tapped");
  await until(p, () => !!document.querySelector('.board-today .today-home-projects .tcard[data-id="proj-done2"]'));
  check(where, same((await state(p)).cards, everyone), "All: all of them");

  // New chat from Other's chats: in Other.
  await tap(p, "Other");
  await until(p, () => !document.querySelector('.board-today .today-home-projects .tcard[data-id="proj-ask"]'));
  await p.evaluate(() => { localStorage.setItem("last-project", "proj"); boardNew(); });
  check(where, await until(p, () => board.composing && desk.newChat && desk.newChat.repo() === "other"),
        "New chat from Other's chats starts in Other");
  await p.evaluate(() => boardTab("projects"));

  // Other's chat gone (closing): all of them again, and no row with one project.
  await p.evaluate(() => { window.__rows = { ...(window.__rows || {}), "proj-done2": { setup: true } }; app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "proj-done2" ? { ...x, setup: true } : x)) }; refresh(); });
  await until(p, () => !document.querySelector(".board-today .home-filter"));
  s = await state(p);
  check(where, s.tabs === null && s.cards.includes("proj-ask") && !s.cards.includes("proj-done2"),
        `a project with no chat left: all of them, and no row with one project only (${s.cards.join(", ")})`);
  await p.evaluate(() => { delete window.__rows["proj-done2"]; app.view = { ...app.view, sessions: app.view.sessions.map((x) => (x.id === "proj-done2" ? { ...x, setup: false } : x)) }; refresh(); });
  await until(p, () => !!document.querySelector(".board-today .home-filter"));
  s = await state(p);
  check(where, same(s.cards, ["proj-done2"]) || same(s.cards, everyone), `back: as you left it (${s.cards.length})`);

  // Never over Agents.
  await p.evaluate(() => boardTab("agents"));
  await sleep(100);
  check(where, await p.evaluate(() => !document.querySelector(".board-today .home-filter")), "not over Agents");
  await p.evaluate(() => { localStorage.removeItem("home-project"); todayUI.project = null; });
  check(where, !p.errors.length, `no page errors (${p.errors.join("; ")})`);
  await p.context().close();
  return s;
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
