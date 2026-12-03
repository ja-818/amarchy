// A reply the reply check sends back, written again: you see the new one in
// its place, never both (Julian, 2026-12-03: "You're sometimes sending me
// repeated messages"). Against a real app server, its conversation written
// as Claude Code writes it and its live state as the chat engine's broker
// does, step by step, in a browser:
//
//   - an agent's chat (bubbles): you ask; its reply streams in and lands; the
//     Stop hook sends it back (a message over 60 words); it stays as it is
//     until the new one comes, then the new one streams in where it was (the
//     old out of sight) and lands; only the new one is there, its four
//     messages, the old one gone from the page. The list's preview line is
//     the new one's last message (the API's and the home's row). After a
//     reload, the same; and the API's conversation has the old one aside;
//   - opened before, closed while the reply was sent back and written again:
//     opened again, only the new one;
//   - sent back and never written again (the turn stopped): the reply stays,
//     once, after a reload too; and one whose new one had begun to stream
//     in when it stopped is back once that's over;
//   - a working chat (not an agent): a wall of text sent back, written again
//     with its brief and sections: only the new one, after a reload too.
//
// Phone and wide, the same messages in both; with screenshots.
//
//   node test/reply-rewrite-view.js          both layouts
//   node test/reply-rewrite-view.js phone    one layout (phone | wide)
//
// Needs what test/today-view.js needs (Chromium, playwright-core: PLAYWRIGHT_CORE=<its folder>).
// It starts its own app server from this checkout's bin/amarchy, with a home,
// state and tmux of its own. Exits 0 when every check passed.

"use strict";

const { spawn, execFileSync } = require("child_process");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const homes = require("./homes");      // (test/homes.js: its home gone with it, however it ends)
const { loadPlaywright, freePort, findChrome, sleep, check, failures } = require("./today-view.js");

const ROOT = path.resolve(__dirname, "..");
const BIN = path.join(ROOT, "bin", "amarchy");
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "reply-rewrite-view-"));
const ONLY = process.argv[2];
const USER = "tester@test";
const TMUX = `amarchy-test-${process.pid}-rewrite`;
homes.whenDone(() => { try { execFileSync("tmux", ["-L", TMUX, "kill-server"], { stdio: "ignore" }); } catch (e) { /* none */ } });

const SHIM = `
import importlib.machinery, importlib.util, json, os, sys, threading, time, http.server
bin, port, home, sock = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4]
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config", AMARCHY_WORK=home + "/Work", AMARCHY_TMUX=sock)
os.environ.pop("AMARCHY_SESSION", None)
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", bin)
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)
import sys as _sys; _sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(bin)), "..", "test")); import isolate; isolate.timers(am); isolate.downloads(am)      # (test/isolate.py: none of this machine's automations, nor its big downloads)
am.app_key(); am.migrate()
am.host_start = lambda s, wake=False: None      # (no Claude here: what it writes, the test writes)
paths = {}
for sid, repo in [("gil-gil", "gil"), ("proj-a", "proj")]:
    os.makedirs(home + "/Work/" + repo, exist_ok=True)
    os.makedirs(home + "/wt/" + sid, exist_ok=True)
    am.save_session({"id": sid, "repo": repo, "name": sid.split("-", 1)[1], "branch": "b", "base": "main", "path": home + "/wt/" + sid,
                     "engine": "chat", "created": int(time.time()) - 3600})
    am.STATUS.mkdir(parents=True, exist_ok=True)
    (am.STATUS / sid).write_text("idle")
    paths[sid] = {"projects": str(am.projects_dir(home + "/wt/" + sid)), "claude": str(am.claude_dir(sid)), "status": str(am.STATUS / sid)}
am.main(["agents", "gil-gil"])
st = am.AppState(); st.transcriber = None
Handler = am.app_handler(st, ["${USER}"], "127.0.0.1")
class Local(Handler):
    def parse_request(self):
        ok = super().parse_request()
        if ok and not self.headers.get("Tailscale-User-Login"):
            self.headers["Tailscale-User-Login"] = "${USER}"
        if ok and self.headers.get("Origin"):
            self.headers.replace_header("Origin", "https://" + self.headers.get("Host", ""))
        return ok
server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Local)
server.daemon_threads = True
threading.Thread(target=am.app_watch, args=(st,), daemon=True).start()
print("PATHS " + json.dumps(paths), flush=True)
server.serve_forever()
`;

function startServer(port, home) {
  return new Promise((ok, no) => {
    const py = spawn("python3", ["-c", SHIM, BIN, String(port), home, TMUX], { stdio: ["ignore", "pipe", "pipe"] });
    let err = "", out = "";
    py.stderr.on("data", (d) => { err += d; });
    py.stdout.on("data", (d) => {
      out += d;
      const line = out.split("\n").find((l) => l.startsWith("PATHS ") && out.includes(`${l}\n`));
      if (line) ok({ py, paths: JSON.parse(line.slice(6)) });
    });
    py.on("exit", (code) => no(new Error(`the app server stopped (${code}): ${err.slice(-600)}`)));
  });
}

const getJSON = (base, url) => new Promise((ok, no) => {
  http.get(new URL(url, base), { headers: { "Tailscale-User-Login": USER } }, (res) => {
    let b = "";
    res.on("data", (d) => { b += d; });
    res.on("end", () => { try { ok(JSON.parse(b)); } catch (e) { no(e); } });
  }).on("error", no);
});

async function until(p, fn, arg, ms = 8000) {
  const t0 = Date.now();
  try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch (e) { if (process.env.DEBUG) console.log("   until:", Date.now() - t0, "ms", e.message.split("\n")[0]); return false; }
}

const LAYOUTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1280, height: 800 } },
};

// ---- a chat's conversation and live state, as Claude Code and the broker write them

let seq = 0;
const uid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const stamp = () => new Date().toISOString();

class Convo {
  constructor(paths, sid) {
    this.sid = sid;
    this.p = paths[sid];
    this.id = uid();
    this.last = null;
    fs.mkdirSync(this.p.projects, { recursive: true });
    fs.mkdirSync(this.p.claude, { recursive: true });
    this.file = path.join(this.p.projects, `${this.id}.jsonl`);
    fs.writeFileSync(this.file, "");
    this.put(path.join(this.p.claude, "conversation"), this.id);
    this.live({ state: "idle" });
  }

  put(file, text) {
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, file);
  }

  rec(type, o) {
    const r = { type, uuid: uid(), parentUuid: this.last, timestamp: stamp(), sessionId: this.id, ...o };
    this.last = r.uuid;
    fs.appendFileSync(this.file, JSON.stringify(r) + "\n");
    return r;
  }

  you(text) { return this.rec("user", { message: { role: "user", content: text } }); }
  said(text) { return this.rec("assistant", { message: { role: "assistant", content: [{ type: "text", text }] } }); }
  thought() { return this.rec("assistant", { message: { role: "assistant", content: [{ type: "thinking", thinking: "", signature: "x" }] } }); }
  // The Stop hook sending it back (amarchy's reply_fix), and what Claude Code writes with it.
  sentBack(why) {
    const r = this.rec("user", { isMeta: true, message: { role: "user", content: `Stop hook feedback:\namarchy: your reply can't be shown as it is:\n- ${why}\n` +
      "Write your whole reply again with them fixed, as if for the first time (don't mention the fix): the person sees it in place of the one you wrote." } });
    this.rec("attachment", { attachment: { type: "hook_blocking_error" } });
    this.rec("system", { subtype: "stop_hook_summary", hookCount: 1 });
    return r;
  }

  // The broker's live.json, and the list's status.
  live(o) {
    const state = o.state || "idle";
    this.put(path.join(this.p.claude, "live.json"), JSON.stringify({ state, partial: "", pending: [], queue: [], thinking: false, activity: null,
      working_since: state === "working" ? Date.now() / 1000 : null, ...o }));
    this.put(this.p.status, state === "working" ? "working" : "idle");
  }
}

// What the chat on screen shows of Claude's: its messages (and what streams
// in) with a word in them, those you see and those on the page at all.
const SEEN = (word) => {
  const chat = [...document.querySelectorAll(".chat")].find((x) => x.getClientRects().length && x.querySelector(".chat-conv"));
  if (!chat) return null;
  const msgs = [...chat.querySelectorAll(".msg.claude:not(.typing)")].filter((m) => m.textContent.includes(word));
  return { shown: msgs.filter((m) => m.getClientRects().length).length, there: msgs.length,
           streaming: msgs.filter((m) => m.matches(".streaming") && m.getClientRects().length).length };
};
// The turn's messages as you see them, their first words: what phone and wide must both show.
const SHAPE = () => {
  const chat = [...document.querySelectorAll(".chat")].find((x) => x.getClientRects().length && x.querySelector(".chat-conv"));
  const words = (m) => { const c = m.cloneNode(true); c.querySelectorAll(".stamp, .stamp-room").forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, " ").trim(); };
  return chat ? [...chat.querySelectorAll(".chat-conv .msg.claude, .chat-conv .msg.user")].filter((m) => m.getClientRects().length)
    .map((m) => `${m.matches(".user") ? "you" : "it"}: ${words(m).slice(0, 40)}`) : [];
};

const words = (n, w = "word") => Array.from({ length: n }, (_, i) => `${w}${i}`).join(" ");
// Gil's reply about UTM, as the hook saw it: its third message is 69 words.
const ASK = "She already has UTM installed. Is that the hardest way?";
const REJECTED = "Keep UTM. It's free, already installed, and she has Windows in it. 🤘\n---\nParallels is smoother, not necessary.\n---\n" +
                 `LONGVERSION Before class, so nothing surprises her: ${words(60)}`;
const REWRITE = "Keep UTM. It's free, already installed, and she has Windows in it. 🤘\n---\nParallels is smoother, not necessary.\n---\n" +
                "Before class, have her open Windows once and let it update.\n---\nAnd plug in the charger: REWRITTEN, UTM eats battery.";
const ASK2 = "And the mouse?", REJECTED2 = `SECONDLONG The mouse works: ${words(70)}`, REWRITE2 = "The mouse works as is. 🤘\n---\nSECONDNEW Right click is two fingers.";
const ASK3 = "Will it be slow?", REJECTED3 = `THIRDKEPT A bit: ${words(65)}`;
const ASK4 = "And the keyboard?", REJECTED4 = `FOURTHKEPT Fine: ${words(65)}`, REWRITE4 = "Fine as is.\n---\nFOURTHNEW the Windows key is Command.";
const WALL = `WALLMARK Done. ${words(100)}\n\n\`\`\`goal state="done"\nFix the login\n\`\`\``;
const FIXED = "The login works again. FIXEDMARK\n\n```brief\nChecked: signed in on phone and wide\nYou: Nothing\n```\n\n## The cookie was stale\n\nIt's renewed on sign-in now.\n\n" +
              "```goal state=\"done\"\nFix the login\n```";

const shapes = {};

async function openChat(p, id) {
  // (A reload of the chat's own address opens it by itself; else once the home is drawn.)
  await until(p, (id) => typeof row === "function" && !!row(id) && (decodeURIComponent(location.hash) === `#/s/${id}` || (typeof board !== "undefined" && !!board.scroll)), id, 15000);
  await p.evaluate((id) => { if (decodeURIComponent(location.hash) !== `#/s/${id}`) todayOpen(row(id)); }, id);
  return until(p, () => { const c = [...document.querySelectorAll(".chat")].find((x) => x.getClientRects().length && x.querySelector(".chat-conv")); return !!c; });
}
const home = (p) => p.evaluate(() => (app.desk ? boardBack() : go("#/")));

async function run(browser, base, layout, paths) {
  console.log(`\n${layout}`);
  const where = layout;
  const ctx = await browser.newContext({ ...LAYOUTS[layout], extraHTTPHeaders: { "Tailscale-User-Login": USER } });
  await ctx.addInitScript(() => { try { localStorage.setItem("tour", "1"); localStorage.setItem("amarchy-push", "no"); } catch (e) { /* no storage yet */ } });
  await ctx.addInitScript(`window.__seen = ${SEEN.toString()};`);      // (the app's CSP has no eval: there before it)
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));

  // ---- Gil, an agent: its chat in bubbles.
  const gil = new Convo(paths, "gil-gil");
  gil.you("My wife needs Windows on her Mac for a class today.");
  gil.said("Yes, there's a free way that works today. 🤘");
  await p.goto(base);
  check(where, await until(p, () => typeof app !== "undefined" && app.view && (app.view.sessions || []).some((s) => s.id === "gil-gil"), null, 15000), "the app is up, Gil there");
  check(where, await openChat(p, "gil-gil") && await until(p, () => !!document.querySelector(".chat.bubbles .chat-conv .msg.claude")), "Gil's chat: bubbles");

  // You ask; it types; its reply streams in, then lands.
  gil.you(ASK);
  gil.live({ state: "working" });
  gil.thought();
  gil.live({ state: "working", partial: REJECTED.slice(0, 110) });
  check(where, await until(p, () => { const s = __seen("Keep UTM"); return s && s.streaming === 1; }), "its reply streams in");
  gil.said(REJECTED);
  gil.live({ state: "working" });
  check(where, await until(p, () => { const s = __seen("LONGVERSION"); return s && s.shown === 1 && !s.streaming; }), "and lands: its three messages");
  let seen = await p.evaluate(() => __seen("Keep UTM"));
  check(where, seen.shown === 1, `once (${JSON.stringify(seen)})`);

  // Sent back: it stays as it is until the new one comes.
  gil.sentBack("Your message starting \"LONGVERSION Before class, so nothing…\" is 69 words: at most 60. Split it into short messages.");
  await sleep(900);
  seen = await p.evaluate(() => [__seen("Keep UTM"), __seen("LONGVERSION")]);
  check(where, seen[0].shown === 1 && seen[1].shown === 1, `sent back: it stays, once, until the new one comes (${JSON.stringify(seen)})`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-1-sent-back.png`) });

  // The new one streams in where it was: the old one out of sight.
  gil.thought();
  gil.live({ state: "working", partial: REWRITE.slice(0, 100) });
  check(where, await until(p, () => { const a = __seen("Keep UTM"), b = __seen("LONGVERSION"); return a && a.shown === 1 && a.streaming === 1 && !b.shown; }),
    `the new one streams in, the old one out of sight (${JSON.stringify(await p.evaluate(() => [__seen("Keep UTM"), __seen("LONGVERSION")]))})`);
  await p.screenshot({ path: path.join(SHOTS, `${where}-2-written-again.png`) });
  gil.live({ state: "working", partial: REWRITE });
  await sleep(300);
  gil.said(REWRITE);
  gil.live({ state: "idle" });
  check(where, await until(p, () => { const a = __seen("Keep UTM"), b = __seen("LONGVERSION"), c = __seen("REWRITTEN");
    return a.shown === 1 && a.there === 1 && !b.there && c.shown === 1 && !c.streaming; }),
    `landed: only the new one, the old one gone from the page (${JSON.stringify(await p.evaluate(() => [__seen("Keep UTM"), __seen("LONGVERSION"), __seen("REWRITTEN")]))})`);
  await sleep(400);
  const shape = await p.evaluate(SHAPE);
  const turn = shape.slice(shape.findIndex((x) => x.startsWith("you: She already")) + 1);
  check(where, turn.length === 4 && /^it: Keep UTM/.test(turn[0]) && /^it: And plug in/.test(turn[3]), `its four messages, in order (${JSON.stringify(turn)})`);
  shapes[`${where} gil`] = shape;
  await p.screenshot({ path: path.join(SHOTS, `${where}-3-landed.png`) });

  // The list's preview line: the new one's last message.
  await until(p, () => /REWRITTEN/.test(((app.view.sessions || []).find((s) => s.id === "gil-gil") || {}).said || ""), null, 6000);
  const listed = await p.evaluate(() => (app.view.sessions.find((s) => s.id === "gil-gil") || {}).said);
  let said = "";
  for (const end = Date.now() + 8000; Date.now() < end && !/REWRITTEN/.test(said); await sleep(300))
    said = (((await getJSON(base, "/api/state")).sessions || []).find((s) => s.id === "gil-gil") || {}).said || "";
  check(where, /REWRITTEN/.test(said) && /REWRITTEN/.test(listed || ""), `the list's preview line: the new one's last message (${said})`);
  await home(p);
  check(where, await until(p, () => /REWRITTEN/.test((document.querySelector('.board-today .tcard[data-id="gil-gil"] .tcard-sub') || {}).textContent || "")),
    `on the home, Gil's row says it (${await p.evaluate(() => (document.querySelector('.board-today .tcard[data-id="gil-gil"] .tcard-sub') || {}).textContent)})`);

  // The API's conversation: the old one aside, the new one not.
  const size = fs.statSync(gil.file).size;
  const earlier = await getJSON(base, `/api/session/gil-gil/earlier?before=${size}`);
  const claude = (earlier.items || []).filter((it) => it.kind === "claude");
  check(where, claude.some((it) => /LONGVERSION/.test(it.text) && it.aside) && claude.filter((it) => !it.aside && /Keep UTM/.test(it.text)).length === 1
    && !(earlier.items || []).some((it) => it.kind === "sentback" || it.kind === "withdrawn"),
    `the API's conversation: the old one aside, the new one once (${claude.map((it) => `${it.text.slice(0, 12)}${it.aside ? " (aside)" : ""}`).join(" | ")})`);

  // A reload: the same.
  await p.reload();
  await until(p, () => typeof app !== "undefined" && app.view && (app.view.sessions || []).some((s) => s.id === "gil-gil"), null, 15000);
  await openChat(p, "gil-gil");
  check(where, await until(p, () => { const a = __seen("Keep UTM"), b = __seen("LONGVERSION"), c = __seen("REWRITTEN"); return a && a.shown === 1 && !b.there && c.shown === 1; }),
    "after a reload: only the new one");

  // Opened before, closed while it was sent back and written again: opened again, only the new one.
  gil.you(ASK2);
  gil.live({ state: "working" });
  gil.said(REJECTED2);
  check(where, await until(p, () => __seen("SECONDLONG").shown === 1), "another reply lands");
  await home(p);
  await until(p, () => !document.querySelector(".chat .chat-conv") || ![...document.querySelectorAll(".chat")].some((x) => x.getClientRects().length));
  gil.sentBack("Your message starting \"SECONDLONG The mouse works…\" is 72 words: at most 60.");
  gil.said(REWRITE2);
  gil.live({ state: "idle" });
  await sleep(700);
  await openChat(p, "gil-gil");
  check(where, await until(p, () => { const a = __seen("SECONDLONG"), b = __seen("SECONDNEW"); return a && !a.there && b.shown === 1; }),
    `opened again after it was written again: only the new one (${JSON.stringify(await p.evaluate(() => [__seen("SECONDLONG"), __seen("SECONDNEW")]))})`);

  // Sent back and never written again (the turn stopped): it stays, once.
  gil.you(ASK3);
  gil.live({ state: "working" });
  gil.said(REJECTED3);
  gil.sentBack("Your message starting \"THIRDKEPT A bit…\" is 67 words: at most 60.");
  gil.rec("user", { message: { role: "user", content: [{ type: "text", text: "[Request interrupted by user]" }] } });
  gil.live({ state: "idle" });
  check(where, await until(p, () => __seen("THIRDKEPT").shown === 1), "sent back, never written again: it stays");
  gil.you("Ok, thanks");
  await sleep(700);
  check(where, (await p.evaluate(() => __seen("THIRDKEPT"))).shown === 1, "once, with your next message after it");
  // One whose new one had begun to stream in when it stopped: back once that's over.
  gil.live({ state: "working" });
  gil.you(ASK4);
  gil.said(REJECTED4);
  gil.sentBack("Your message starting \"FOURTHKEPT Fine…\" is 67 words: at most 60.");
  check(where, await until(p, () => __seen("FOURTHKEPT").shown === 1), "a fourth reply, sent back");
  gil.live({ state: "working", partial: "Fine as is." });
  check(where, await until(p, () => __seen("FOURTHKEPT").shown === 0 && __seen("Fine as is").streaming === 1), "its new one begins to stream in, the old out of sight");
  gil.rec("user", { message: { role: "user", content: [{ type: "text", text: "[Request interrupted by user]" }] } });
  gil.live({ state: "idle" });
  check(where, await until(p, () => __seen("FOURTHKEPT").shown === 1 && !__seen("Fine as is").shown, null, 12000),
    "stopped before it was written: the old one is back, once");
  await p.reload();
  await until(p, () => typeof app !== "undefined" && app.view && (app.view.sessions || []).some((s) => s.id === "gil-gil"), null, 15000);
  await openChat(p, "gil-gil");
  check(where, await until(p, () => __seen("THIRDKEPT").shown === 1 && __seen("FOURTHKEPT").shown === 1 && __seen("SECONDNEW").shown === 1 && !__seen("SECONDLONG").there),
    "after a reload: those two there, once each; the one written again, the new one only");
  // Your next message, and its reply streaming in: those two stay as they are.
  gil.you("One more thing?");
  gil.live({ state: "working", partial: "Sure, ask away" });
  check(where, await until(p, () => __seen("Sure, ask away").streaming === 1 && __seen("THIRDKEPT").shown === 1 && __seen("FOURTHKEPT").shown === 1),
    `your next message, its reply streaming in: those two stay (${JSON.stringify(await p.evaluate(() => [__seen("THIRDKEPT"), __seen("FOURTHKEPT")]))})`);
  gil.said("Sure, ask away.");
  gil.live({ state: "idle" });
  check(where, await until(p, () => __seen("Sure, ask away").shown === 1 && !__seen("Sure, ask away").streaming && __seen("FOURTHKEPT").shown === 1), "and once it lands");
  shapes[`${where} gil end`] = await p.evaluate(SHAPE);
  await p.screenshot({ path: path.join(SHOTS, `${where}-4-kept.png`) });
  await home(p);

  // ---- A working chat: a wall of text sent back, written again with its brief and sections.
  const proj = new Convo(paths, "proj-a");
  proj.you("Fix the login loop");
  proj.said('On it.\n\n```goal state="working"\nFix the login\n```');
  await sleep(300);
  await until(p, () => (app.view.sessions || []).some((s) => s.id === "proj-a"));
  check(where, await openChat(p, "proj-a") && await until(p, () => !!document.querySelector(".chat:not(.bubbles) .chat-conv .msg.claude")), "a working chat: no bubbles");
  proj.you("Is it fixed?");
  proj.live({ state: "working" });
  proj.said(WALL);
  check(where, await until(p, () => __seen("WALLMARK").shown === 1), "its long reply lands");
  proj.sentBack("Your reply is 102 words in one piece. Open with the outcome in a sentence, then the brief block.");
  proj.thought();
  proj.live({ state: "working", partial: FIXED.slice(0, 40) });
  check(where, await until(p, () => __seen("WALLMARK").shown === 0 && __seen("FIXEDMARK").streaming === 1), "sent back: the new one streams in, the old one out of sight");
  proj.said(FIXED);
  proj.live({ state: "idle" });
  check(where, await until(p, () => !__seen("WALLMARK").there && __seen("FIXEDMARK").shown === 1 && !__seen("FIXEDMARK").streaming),
    `landed: only the new one (${JSON.stringify(await p.evaluate(() => [__seen("WALLMARK"), __seen("FIXEDMARK")]))})`);
  shapes[`${where} proj`] = await p.evaluate(SHAPE);
  await p.screenshot({ path: path.join(SHOTS, `${where}-5-working-chat.png`) });
  await p.reload();
  await until(p, () => typeof app !== "undefined" && app.view && (app.view.sessions || []).some((s) => s.id === "proj-a"), null, 15000);
  await openChat(p, "proj-a");
  check(where, await until(p, () => !__seen("WALLMARK").there && __seen("FIXEDMARK").shown === 1), "after a reload: only the new one");
  let projSaid = "";
  for (const end = Date.now() + 8000; Date.now() < end && !/FIXEDMARK/.test(projSaid); await sleep(300))
    projSaid = (((await getJSON(base, "/api/state")).sessions || []).find((s) => s.id === "proj-a") || {}).said || "";
  check(where, /FIXEDMARK/.test(projSaid) && !/WALLMARK/.test(projSaid), `its preview line: the new one's (${projSaid.slice(0, 60)})`);

  check(where, !errors.length, `no errors on the page (${errors.join(" | ")})`);
  await ctx.close();
}

(async () => {
  const pw = loadPlaywright();
  const HOME = homes.home("reply-rewrite-view");
  const port = await freePort();
  const { py, paths } = await startServer(port, HOME);
  const browser = await pw.chromium.launch({ executablePath: findChrome() });
  try {
    for (const layout of ONLY ? [ONLY] : ["phone", "wide"]) await run(browser, `http://127.0.0.1:${port}/`, layout, paths);
    if (!ONLY) for (const what of ["gil", "gil end", "proj"]) {
      const a = JSON.stringify(shapes[`phone ${what}`]), b = JSON.stringify(shapes[`wide ${what}`]);
      check(`phone = wide (${what})`, a === b, `the same messages${a === b ? "" : ` (${a} vs ${b})`}`);
    }
  } finally {
    await browser.close();
    py.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed:\n  ${failures.join("\n  ")}` : `\nAll passed. Screenshots: ${SHOTS}`);
  process.exit(failures.length ? 1 : 0);
})();
