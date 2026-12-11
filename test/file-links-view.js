// Inline file:// links (as Gemini writes them) and the file sheet, on a phone
// and on a wide screen: clean compact inline badges instead of raw file:///...
// paths, no nested buttons in folded headings, safe escaping, tapping opens
// the file sheet scrolled to the highlighted lines, Show earlier / Show more,
// directory browsing, missing & blocked files, and light theme contrast.
//
//   node test/file-links-view.js          both layouts
//   node test/file-links-view.js phone    one layout (phone | wide)

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const homes = require("./homes");
const { loadPlaywright, freePort, startServer, findChrome, page, ready, until, sleep, check, failures } = require("./today-view.js");

const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "file-links-view-"));
const ONLY = process.argv[2];

function makeFixtures(home) {
  const worktree = path.join(home, "Work", ".worktrees", "houston-os", "feral-graeber");
  const src = path.join(worktree, "packages", "engine", "src");
  fs.mkdirSync(src, { recursive: true });
  const docLines = [];
  for (let i = 1; i <= 320; i++) {
    if (i === 168) docLines.push("export async function readPhotoOnce(media: PhotoInput): Promise<PhotoNote> {");
    else if (i === 169) docLines.push("  const raw = await loadImageBytes(media.path);");
    else if (i === 170) docLines.push("  const extracted = await geminiVisionExtract(raw, { mode: 'listing-or-house' });");
    else if (i === 171) docLines.push("  if (extracted.isListingScreenshot) {");
    else if (i === 172) docLines.push("    return { document: true, summary: extracted.text, facts: extracted.facts };");
    else if (i === 173) docLines.push("  }");
    else if (i === 174) docLines.push("  return { document: false, summary: extracted.houseDescription, signs: extracted.signs };");
    else if (i === 175) docLines.push("}");
    else if (i === 176) docLines.push("// Cached per photo id so later agent turns reuse the note.");
    else docLines.push(`// line ${i}: helper implementation detail for photo document pipeline`);
  }
  const docPath = path.join(src, "documents.ts");
  fs.writeFileSync(docPath, docLines.join("\n") + "\n");

  const notesLines = [];
  for (let i = 1; i <= 60; i++) notesLines.push(`export const noteLine${i} = "line ${i}";`);
  const notesPath = path.join(src, "file-notes.ts");
  fs.writeFileSync(notesPath, notesLines.join("\n") + "\n");

  const mdPath = path.join(worktree, "README.md");
  fs.writeFileSync(mdPath, "# Houston Engine\n\nPhoto ingestion notes.\n");

  const jsPath = path.join(src, "chat.js");
  fs.writeFileSync(jsPath, "export function render() {}\n");

  const cssPath = path.join(src, "ui.css");
  fs.writeFileSync(cssPath, ".file-ref { border: 0; }\n");

  const pyPath = path.join(src, "check.py");
  fs.writeFileSync(pyPath, "print('ok')\n");

  const binPath = path.join(worktree, "amarchy");
  fs.writeFileSync(binPath, "#!/usr/bin/env python3\n");

  // Register a real session JSON in XDG_STATE_HOME so /api/session/houston-gem/file works against the real server!
  const sessionsDir = path.join(home, "state", "amarchy", "sessions");
  fs.mkdirSync(sessionsDir, { recursive: true });
  fs.writeFileSync(path.join(sessionsDir, "houston-gem.json"), JSON.stringify({
    id: "houston-gem", repo: "houston-os", name: "feral-graeber", branch: "feral-graeber",
    path: worktree, engine: "chat", harness: "gemini", status: "idle",
  }));
  return { worktree, src, docPath, notesPath, mdPath, jsPath, cssPath, pyPath, binPath };
}

function makeReply(fx) {
  return [
    `In [documents.ts](file://${fx.docPath}#L168-L176) and [file-notes.ts](file://${fx.notesPath}#L12-L43), Gemini reads the photo **once** before the agent runs.`,
    "",
    "```brief",
    `Checked: Verified [chat.js](file://${fx.jsPath}#L1), [ui.css](file://${fx.cssPath}#L1), [README.md](file://${fx.mdPath}#L3), [check.py](file://${fx.pyPath}), and [amarchy](file://${fx.binPath}#L1)`,
    "You: Nothing",
    "```",
    "",
    "```file path=\"README.md\"",
    "Engine overview",
    "```",
    "",
    `## Photo pipeline in [documents.ts](file://${fx.docPath}#L168-L176)`,
    "",
    `- **Listing screenshot** (Metrocuadrado, Instagram, C21 site): transcribes every visible word in [documents.ts](file://${fx.docPath}#L168-L176).`,
    `- **Physical house photo**: marks \`document: false\` in [\`file-notes.ts\`](file://${fx.notesPath}#L12-L43) and keeps literal \`[not-a-link.ts](file://${fx.docPath}#L1)\` as code.`,
    `- **Source folder**: browse [packages/engine/src/](file://${fx.src}/) or read bare file://${fx.mdPath}#L3.`,
    `- **Safety check**: [<img src=x onerror="window.__pwned=1">](file://${fx.docPath}#L1), [missing.ts](file://${fx.src}/missing.ts#L5), [passwd](file:///etc/passwd#L1), and [\`web\`](https://example.com).`,
    "",
    "```goal state=\"done\"",
    "Explain photo ingestion",
    "```",
  ].join("\n");
}

const sse = (events) => `retry: 600000\n\n${events.map(([t, d]) => `event: ${t}\ndata: ${JSON.stringify(d)}\n\n`).join("")}`;

async function run(browser, port, fx, layout) {
  const where = layout;
  const gem = { id: "houston-gem", repo: "houston-os", name: "feral-graeber", task: "Photo ingestion",
                status: "idle", engine: "chat", harness: "gemini", path: fx.worktree,
                today: { goal: "Explain photo ingestion", state: "done", asks: [], links: [], at: Math.floor(Date.now() / 1000) } };
  const p = await page(browser, layout, port, { chats: [gem] });
  const items = [
    { kind: "user", text: "How does Gemini read photos?", turn: true, key: "u1:0", at: "2026-12-10T22:55:00Z" },
    { kind: "claude", text: makeReply(fx), key: "a1:0", at: "2026-12-10T22:56:00Z" },
  ];
  await p.route("**/api/session/houston-gem/stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream",
    body: sse([["session", gem], ["conversation", { reset: true, start: 0, items }],
               ["live", { state: "idle", model: "gemini-4-neon", effort: "high", permission_mode: "default", queue: [], partial: "", pending: [] }]]) }));
  await p.route("**/api/session/houston-gem/composer", (r) => r.fulfill({ json: { engine: "chat", harness: "gemini", models: [], model: "gemini-4-neon", up: true, commands: [] } }));

  await p.goto("/#/today");
  await ready(p);
  await p.evaluate(() => todayOpen(row("houston-gem")));
  check(where, await until(p, () => !!document.querySelector(".chat .file-ref")), "file references rendered in chat");

  // Take a top-of-reply screenshot showing the Briefing before scrolling down to Content.
  await p.screenshot({ path: path.join(SHOTS, `${where}-brief.png`) });

  // Open the folded section so we can inspect everything inside it too.
  await p.locator(".ufold-head").first().click();
  await until(p, () => document.querySelector(".ufold").classList.contains("open"));
  await sleep(250);

  const info = await p.evaluate(() => {
    const conv = document.querySelector(".chat-conv");
    const refs = [...conv.querySelectorAll(".file-ref")];
    const textOf = (r) => ((r.querySelector(".file-ref-name")?.textContent || "") + (r.querySelector(".file-ref-lines")?.textContent || ""));
    const iconOf = (r) => { const ic = r.querySelector(".file-ref-ic"); return ic ? { ch: ic.textContent, cls: ic.className, shown: getComputedStyle(ic).display !== "none" } : null; };
    const nestedButtons = [...conv.querySelectorAll("button button")];
    const foldRef = document.querySelector(".ufold-head .file-ref");
    const codeLiteral = [...conv.querySelectorAll("code")].find((c) => c.textContent.includes("[not-a-link.ts]"));
    const webCode = [...conv.querySelectorAll("a[href='https://example.com'] code")][0];
    const vw = window.innerWidth;
    const overflow = refs.filter((r) => r.getBoundingClientRect().right > vw + 1).length;
    const rawVisible = conv.innerText.replace(/\[not-a-link\.ts\]\(file:\/\/[^)]+\)/g, "");
    const fileBlockBtns = [...conv.querySelectorAll(".art-file .art-head .art-btn")].map((b) => b.textContent);
    const byName = Object.fromEntries(refs.map((r) => [textOf(r), { border: getComputedStyle(r).borderTopWidth, icon: iconOf(r) }]));
    return {
      count: refs.length,
      labels: refs.map(textOf),
      byName,
      nestedButtons: nestedButtons.length,
      foldTag: foldRef && foldRef.tagName,
      codeLiteral: !!(codeLiteral && codeLiteral.textContent.includes("file://")),
      webCode: webCode ? webCode.textContent : null,
      hasNul: conv.innerHTML.includes("\u0000"),
      rawFileLeak: /file:\/\//i.test(rawVisible),
      overflow,
      pwned: !!window.__pwned,
      fileBlockBtns,
    };
  });

  check(where, !info.rawFileLeak, `no raw file:// paths shown in prose (${info.labels.slice(0, 6).join(", ")})`);
  check(where, info.labels[0] === "documents.ts:168–176" && info.labels[1] === "file-notes.ts:12–43",
    `clean filename + line range badges (${info.labels[0]}, ${info.labels[1]})`);
  check(where, info.byName["documents.ts:168–176"]?.border === "0px", "borderless look (0px outer border)");
  check(where, info.byName["documents.ts:168–176"]?.icon?.shown && info.byName["chat.js:1"]?.icon?.shown
    && info.byName["ui.css:1"]?.icon?.shown && info.byName["README:3"]?.icon?.shown && info.byName["check.py"]?.icon?.shown,
    "Nerd Font filetype logos shown for .ts, .js, .css, .md, .py");
  check(where, "README:3" in info.byName && !info.labels.some((l) => /README\.md/i.test(l)),
    "drops .md at the end of markdown filenames (README:3)");
  check(where, info.byName["amarchy:1"] && info.byName["amarchy:1"].icon === null,
    "unknown filetype (amarchy) renders with no generic file icon");
  check(where, info.foldTag === "SPAN" && info.nestedButtons === 0,
    `folded heading uses <span>, zero nested buttons (${info.foldTag}, nested=${info.nestedButtons})`);
  check(where, info.codeLiteral, "literal [not-a-link.ts](file://...) inside backticks stays code");
  check(where, info.webCode === "web" && !info.hasNul, `[\`web\`](https://...) keeps <code> with no NUL (${info.webCode})`);
  check(where, !info.pwned, "XSS in file link label safely escaped");
  check(where, info.overflow === 0, "no file reference overflows viewport");
  check(where, info.fileBlockBtns.includes("Copy path") && info.fileBlockBtns.includes("Open"),
    `file block has Copy path and Open (${info.fileBlockBtns.join(", ")})`);

  await p.screenshot({ path: path.join(SHOTS, `${where}-chat.png`) });

  // Tap documents.ts:168-176 -> opens file sheet scrolled to highlighted lines 168-176.
  await p.locator(".brief-lead button.file-ref").first().click();
  check(where, await until(p, () => document.querySelectorAll(".sheet-back.file-sheet .fl.hit").length === 9),
    "file sheet opens with lines 168–176 highlighted");
  await sleep(250);

  const sheetState = await p.evaluate(() => {
    const sheet = document.querySelector(".sheet-back.file-sheet .sheet");
    const head = sheet.querySelector(".file-sheet-head");
    const pathEl = sheet.querySelector(".file-sheet-path");
    const hits = [...sheet.querySelectorAll(".fl.hit")];
    const hr = head.getBoundingClientRect();
    const first = hits[0].getBoundingClientRect();
    const sr = sheet.getBoundingClientRect();
    const actions = [...sheet.querySelectorAll(".file-sheet-actions .tbtn:not([hidden])")].map((b) => b.textContent);
    const mores = [...sheet.querySelectorAll(".file-more")].map((b) => b.textContent);
    return {
      title: sheet.querySelector(".file-sheet-name").textContent,
      range: sheet.querySelector(".file-sheet-range").textContent,
      pathText: pathEl.textContent,
      pathUpper: getComputedStyle(pathEl).textTransform,
      hitNums: hits.map((h) => +h.dataset.line),
      firstVisibleBelowHead: first.top >= hr.bottom - 2 && first.bottom <= sr.bottom + 2,
      actions,
      mores,
    };
  });
  check(where, sheetState.title === "documents.ts" && sheetState.range === "lines 168–176",
    `sheet header (${sheetState.title} | ${sheetState.range})`);
  check(where, sheetState.pathText === "packages/engine/src/documents.ts" && sheetState.pathUpper === "none",
    `relative path kept lowercase (${sheetState.pathText})`);
  check(where, sheetState.hitNums[0] === 168 && sheetState.hitNums[sheetState.hitNums.length - 1] === 176,
    `exact highlighted lines 168..176`);
  check(where, sheetState.firstVisibleBelowHead, "first highlighted line scrolled cleanly below sticky header");
  check(where, sheetState.actions.includes("Copy path") && sheetState.actions.includes("Copy lines"),
    `actions: ${sheetState.actions.join(", ")}`);
  check(where, sheetState.mores.some((m) => m.includes("Show earlier lines")), `pagination offered (${sheetState.mores.join(" | ")})`);

  await p.screenshot({ path: path.join(SHOTS, `${where}-sheet.png`) });

  // Click "Show earlier lines" -> prepends lines 1..107 cleanly.
  await p.locator(".sheet-back.file-sheet .file-more").first().click();
  check(where, await until(p, () => !!document.querySelector('.sheet-back.file-sheet .fl[data-line="1"]')),
    "Show earlier lines loads from line 1");
  await p.keyboard.press("Escape");
  await until(p, () => !document.querySelector(".sheet-back.file-sheet"));

  // Tap directory chip -> lists entries -> click file-notes.ts -> opens file-notes.ts!
  await p.locator('button.file-ref:has-text("packages/engine/src/")').click();
  check(where, await until(p, () => document.querySelectorAll(".sheet-back.file-sheet .file-dir-row").length >= 2),
    "directory link opens folder listing");
  await sleep(150);
  await p.screenshot({ path: path.join(SHOTS, `${where}-dir.png`) });
  await p.locator('.sheet-back.file-sheet .file-dir-row:has-text("file-notes.ts")').click();
  check(where, await until(p, () => document.querySelector(".sheet-back.file-sheet .file-sheet-name")?.textContent === "file-notes.ts"
    && document.querySelectorAll(".sheet-back.file-sheet .fl").length === 60),
    "tapping a file inside the folder opens it in the sheet");
  await p.keyboard.press("Escape");
  await until(p, () => !document.querySelector(".sheet-back.file-sheet"));

  // Tap missing file -> helpful message, Copy path stays usable.
  await p.locator('button.file-ref:has-text("missing.ts")').click();
  check(where, await until(p, () => /isn't there/.test(document.querySelector(".sheet-back.file-sheet .file-sheet-note")?.textContent || "")),
    "missing file shows clear error while keeping Copy path");
  await p.keyboard.press("Escape");
  await until(p, () => !document.querySelector(".sheet-back.file-sheet"));

  // Tap blocked /etc/passwd -> 403 error message, never exposes file.
  await p.locator('button.file-ref:has-text("passwd")').click();
  check(where, await until(p, () => /home folder or \/tmp/.test(document.querySelector(".sheet-back.file-sheet .file-sheet-note")?.textContent || "")),
    "outside home/tmp blocked with clear message");
  await p.keyboard.press("Escape");
  await until(p, () => !document.querySelector(".sheet-back.file-sheet"));

  // Tap Open on the file block -> opens README.md.
  await p.locator('.art-file .art-head .art-btn:has-text("Open")').click();
  check(where, await until(p, () => document.querySelector(".sheet-back.file-sheet .file-sheet-name")?.textContent === "README.md"
    && /Houston Engine/.test(document.querySelector(".sheet-back.file-sheet .file-lines")?.textContent || "")),
    "file block Open button opens README.md in sheet");
  await p.keyboard.press("Escape");

  check(where, p.errors.length === 0, `no errors${p.errors.length ? `: ${p.errors.join("; ")}` : ""}`);
  await p.context().close();
}

(async () => {
  const pw = loadPlaywright();
  const home = homes.home("file-links-view");
  const fx = makeFixtures(home);
  const port = await freePort();
  const server = await startServer(port, home);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    for (const layout of ONLY ? [ONLY] : ["phone", "wide"]) {
      console.log(`\n${layout}`);
      await run(browser, port, fx, layout).catch((e) => check(layout, false, `crashed: ${e.stack}`));
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(`\nScreenshots in ${SHOTS}`);
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : "\nAll passed.");
  process.exit(failures.length ? 1 : 0);
})();
