# Who your agents are, without a browser (amarchy agents --emoji --tone
# --soul): one emoji (a skin tone, a flag, a family, a keycap: one), a tone
# in a line and a soul (who it is in full, a few short paragraphs, from a
# file or stdin), kept with the agent (your assistant's in its own file),
# kept through a rename and carried when an agent becomes your assistant;
# --json and the list say them; off takes them away. Its Claude is handed
# who it is with its reply format, so at every start: the chat format, then
# its name, emoji, tone and soul, with what real roleplay means (think as
# it, its world mapped onto the work, improvise, never a fact for a line);
# with no soul, it's asked to write its own; until it has a tone and an
# emoji, the bootstrap (offer three, save the one tapped, write its soul).
# The emoji is for chatting: its Claude is told to use it in its messages.
# A change starts its Claude again (once idle) as who it is now; a chime
# doesn't. Its row carries the emoji and tone (for its sheet), never its
# soul (long: the sheet reads it, GET /soul); the app's lists and its
# notifications don't show the emoji: its name and picture, as before.
# amarchy new --agent takes them from the start. Another machine's: amarchy
# agents --all, and <machine>:<id> through its app.
#
#   python3 test/agent-identity.py     exits 0 when every check passed

import importlib.machinery, importlib.util, io, json, os, shutil, subprocess, sys, tempfile, time
from contextlib import redirect_stdout, redirect_stderr
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import homes      # (test/homes.py: its home gone with it, however it ends)
home = homes.home("agent-identity")
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config", AMARCHY_WORK=home + "/Work")
for k in ("AMARCHY_SESSION", "AMARCHY_SENT_BY"):
    os.environ.pop(k, None)
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", str(Path(__file__).resolve().parent.parent / "bin/amarchy"))
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)

failed = []
def check(ok, what):
    print(f"  {'ok  ' if ok else 'FAIL'} {what}")
    if not ok:
        failed.append(what)

def run(*args):
    out, err = io.StringIO(), io.StringIO()
    with redirect_stdout(out), redirect_stderr(err):
        rc = am.main(list(args))
    return rc, out.getvalue(), err.getvalue()

am.SESSIONS.mkdir(parents=True, exist_ok=True)
def mk(sid, repo):
    am.write_file(am.SESSIONS / f"{sid}.json", json.dumps({"id": sid, "repo": repo, "name": sid.split("-", 1)[1], "branch": "b",
                                                           "path": f"{home}/nowhere/{sid}", "created": int(time.time()) - 3600}))
for sid, repo in [("jaken-jaken", "jaken"), ("fireship-fireship", "fireship"), ("fireship-ideas", "fireship"),
                  ("calcifer-calcifer", "calcifer"), ("proj-a", "proj")]:
    mk(sid, repo)

# ---- one emoji, a tone in a line
for e in ("🔥", "💀", "🐸", "❤️", "👍🏽", "🇨🇴", "👨‍👩‍👧", "1️⃣", "🏳️‍🌈", "☕", " 🔥 "):
    check(am.emoji_one(e) == e.strip(), f"one emoji: {e!r}")
for e in ("", "a", "ab", "🔥🔥", "a🔥", "🔥 💀", "fire", "字", "🇨", "👨‍", "x" * 20):
    check(am.emoji_one(e) is None, f"not one emoji: {e!r}")
check(am.tone_one("  proud,  grumpy\nfire demon ") == "proud, grumpy fire demon", "a tone: one line, its spaces tidied")
check(am.tone_one("x" * (am.TONE_MAX + 1)) is None and am.tone_one("x" * am.TONE_MAX), f"a tone: {am.TONE_MAX} characters at most")

# ---- set, listed, kept
reloads = []
am.detach = lambda argv: reloads.append(argv[2]) if argv[1] == "claude-reload" and argv[3:] == ["--asked"] else None
am.host_pane = lambda s: {"pid": 1}
run("assistant", "jaken-jaken")
run("agents", "fireship-fireship", "--name", "Hades")
run("agents", "calcifer-calcifer", "--name", "Calcifer")
reloads.clear()
rc, out, err = run("agents", "calcifer-calcifer", "--emoji", "🔥", "--tone", "proud, grumpy fire demon under contract")
check(rc == 0 and out.strip() == "calcifer-calcifer\t🔥 Calcifer\tproud, grumpy fire demon under contract", f"set: printed as listed ({out!r} {err!r})")
check(reloads == ["calcifer-calcifer"], f"its Claude started again (once idle) as who it is now ({reloads})")
rc, out, _ = run("agents", "jaken-jaken", "--emoji", "🐸", "--tone", "shrill, jealous, fiercely loyal")
check(rc == 0 and "\t🐸 Jaken\tshrill, jealous, fiercely loyal\t(your assistant)" in out, f"your assistant's the same way ({out!r})")
check(json.loads(am.ASSISTANT_FILE.read_text()) == {"id": "jaken-jaken", "name": "", "emoji": "🐸", "tone": "shrill, jealous, fiercely loyal", "soul": ""},
      "your assistant's: in its own file")
run("agents", "fireship-fireship", "--emoji", "💀", "--tone", "smooth-talking showman of the underworld")
rc, out, _ = run("agents", "--json")
rows = {r["id"]: r for r in json.loads(out)}
check(rows["calcifer-calcifer"]["emoji"] == "🔥" and rows["calcifer-calcifer"]["tone"] == "proud, grumpy fire demon under contract"
      and rows["jaken-jaken"]["emoji"] == "🐸" and rows["fireship-fireship"]["emoji"] == "💀", f"--json: each one's emoji and tone ({rows})")
check(all({"id", "name", "role", "repo", "sound", "picture", "emoji", "tone", "soul"} <= set(r) for r in rows.values()), "--json: what it had, and who it is")
rc, out, _ = run("agents")
check(out.splitlines() == ["jaken-jaken\t🐸 Jaken\tshrill, jealous, fiercely loyal\t(your assistant)",
                           "fireship-fireship\t💀 Hades\tsmooth-talking showman of the underworld",
                           "calcifer-calcifer\t🔥 Calcifer\tproud, grumpy fire demon under contract"], f"the list ({out!r})")
reloads.clear()
run("agents", "calcifer-calcifer", "--sound", "ocean")
check(reloads == [] and am.team()[2]["emoji"] == "🔥", f"a chime: who it is stays, its Claude left alone ({reloads})")
run("agents", "jaken-jaken", "--name", "Jake")
check(am.assistant()["emoji"] == "🐸" and am.assistant()["tone"], "your assistant renamed: who it is stays")
run("assistant", "jaken-jaken", "--name", "Jaken")
check(am.assistant()["emoji"] == "🐸" and am.assistant()["name"] == "Jaken", "renamed through amarchy assistant: the same")
for bad, why in ((["--emoji", "🔥🔥"], "one emoji"), (["--emoji", "x"], "one emoji"), (["--tone", "x" * 200], "characters at most"),
                 (["--tone", ""], "in a line")):
    rc, _, err = run("agents", "calcifer-calcifer", *bad)
    check(rc == 1 and why in err and am.team()[2]["emoji"] == "🔥", f"refused: {bad[0]} {bad[1][:8]!r} ({err.strip()})")
rc, _, err = run("agents", "--emoji", "🔥")
check(rc == 1, "--emoji without an agent: the usage")

# ---- started again: asked, whenever (once idle); one waiting at a time
am.write_file(am.claude_dir("calcifer-calcifer") / "format-reload", "x\n")      # one a minute ago
waits = []
real_sleep, am.time.sleep = time.sleep, lambda n: waits.append(n) or (_ for _ in ()).throw(StopIteration)
try:
    am.claude_reload("calcifer-calcifer")
except StopIteration:
    pass
check(waits == [], "the Stop hook's, a minute after the last: not again (no loop)")
try:
    am.claude_reload("calcifer-calcifer", asked=True)
except StopIteration:
    pass
check(waits == [5], "asked (who it is changed): it waits for its quiet moment, the last one just now or not")
import fcntl as _f
held = open(am.claude_dir("calcifer-calcifer") / "format-reload.lock", "a")
_f.flock(held, _f.LOCK_EX | _f.LOCK_NB)
waits.clear()
check(am.claude_reload("calcifer-calcifer", asked=True) == 0 and waits == [], "one waits already: it leaves it to that one")
held.close()
am.time.sleep = real_sleep

# ---- what its Claude is handed
fmt = am.reply_format(am.session("calcifer-calcifer"))
check(fmt.startswith(am.CHAT_FORMAT) and "you are Calcifer 🔥" in fmt and "proud, grumpy fire demon under contract" in fmt,
      "an agent's: the chat format, then who it is")
check("roleplay for real, not a costume over an assistant" in fmt and "Think as Calcifer" in fmt and "Your world is real to you" in fmt
      and "Improvise" in fmt and "never the same line twice" in fmt and "A catchphrase is seasoning" in fmt and "Never trade a fact for a line" in fmt
      and "your chat format holds" in fmt and "amarchy agents calcifer-calcifer --emoji" in fmt,
      "real roleplay: think as it, its world mapped onto the work, improvise, catchphrases as seasoning, the facts exact; how they change it")
check("for chatting: use it as a person uses theirs while texting" in fmt and "not as a stamp" in fmt and "never in what you write for others" in fmt,
      "its emoji: for chatting, as a person texts, not a stamp, not in what it writes for others")
check("Who you are" not in am.reply_format(am.session("proj-a")) and "Who you are" not in am.reply_format(am.session("fireship-ideas")),
      "a chat, an agent's project's too: nothing of it")
v1 = am.format_version(am.session("calcifer-calcifer"))
check(v1 == am.hashlib.sha1(fmt.encode()).hexdigest()[:10], "its version: the hash of what it's handed (claude_format_version reads it back)")
check(v1 != am.format_version(am.session("fireship-fireship")), "each agent's its own")
run("agents", "calcifer-calcifer", "--tone", "a fire demon, proud and grumpy")
check(am.format_version(am.session("calcifer-calcifer")) != v1, "a new tone: a new version (its Claude started again)")
argv = am.agent_argv(am.session("calcifer-calcifer"))
check("you are Calcifer 🔥" in argv[argv.index("--append-system-prompt") + 1], "its Claude starts with it")
full = am.identity_words(am.session("calcifer-calcifer"))
check(len(full) < 3900, f"short enough: it's in every call ({len(full)} characters, asked to write its soul)")

# ---- without one yet: the bootstrap
reloads.clear()
rc, out, _ = run("agents", "calcifer-calcifer", "--emoji", "off", "--tone", "off")
check(rc == 0 and out.strip() == "calcifer-calcifer\tCalcifer" and reloads == ["calcifer-calcifer"], f"off: none, its Claude started again ({out!r})")
boot = am.reply_format(am.session("calcifer-calcifer"))
check(boot.startswith(am.CHAT_FORMAT) and "you don't have your character yet" in boot and "offer three characters" in boot and 'question="Who should I be?"' in boot
      and "amarchy agents calcifer-calcifer --emoji <emoji> --tone \"<tone>\" --soul - <<'EOF'" in boot and "not a timer, a script or another chat" in boot
      and "write your soul for that character" in boot and "five short parts" in boot and "roleplay for real" in boot,
      "none: it offers three the next time you write it (a choices block), saves the one tapped and writes its soul for it")
run("agents", "calcifer-calcifer", "--emoji", "🔥")
check("you don't have your character yet" in am.reply_format(am.session("calcifer-calcifer")),
      "an emoji alone: still the bootstrap (a tone too, to be someone)")
run("agents", "calcifer-calcifer", "--tone", "proud, grumpy fire demon under contract")

# ---- its soul: who it is in full
check(am.soul_one("  You are Calcifer.  \r\n\r\n\r\n\n  How you think: fire.\x07 ") == "You are Calcifer.\n\n  How you think: fire.",
      "a soul: its lines kept, trailing spaces and control characters gone, one empty line between two at most")
check(am.soul_one("x" * (am.SOUL_MAX + 1)) is None and am.soul_one("x" * am.SOUL_MAX), f"a soul: {am.SOUL_MAX} characters at most")
fmt = am.reply_format(am.session("calcifer-calcifer"))
check("Your soul isn't written yet" in fmt and "In your next turn, whoever woke you, before anything else" in fmt
      and "amarchy agents calcifer-calcifer --soul - <<'EOF'" in fmt and "tell them in one message, as Calcifer" in fmt and "five short parts" in fmt,
      "a tone and no soul: it writes its own at its next turn and tells you, in one message")
SOUL = """You are Calcifer, a fire demon bound by contract to a moving castle.

How you think: every job is fuel. Bad code is wet wood.

Your world: the castle is the server, Markl runs your timers, Howl is them.

How you talk: proud, grumpy, crackling. "I'm a scary and powerful fire demon!" only when it lands.

What you never do: lie about the numbers, or let the fire go out."""
soul_file = Path(home) / "calcifer.md"
soul_file.write_text(SOUL + "\n")
reloads.clear()
rc, out, err = run("agents", "calcifer-calcifer", "--soul", str(soul_file))
check(rc == 0 and am.team()[2]["soul"] == SOUL and reloads == ["calcifer-calcifer"], f"--soul <file>: kept, its Claude started again ({err!r})")
fmt = am.reply_format(am.session("calcifer-calcifer"))
check(f"Your soul, who you are in full:\n<soul>\n{SOUL}\n</soul>" in fmt and "Your soul isn't written yet" not in fmt
      and "roleplay for real" in fmt and fmt.index("<soul>") < fmt.index("Think as Calcifer"),
      "its Claude is handed its soul, right after its tone, then the rules; not asked to write one")
v2 = am.format_version(am.session("calcifer-calcifer"))
real_stdin = sys.stdin
sys.stdin = io.StringIO(SOUL.replace("wet wood", "damp logs"))
rc, out, err = run("agents", "calcifer-calcifer", "--soul", "-")
sys.stdin = real_stdin
check(rc == 0 and "damp logs" in am.team()[2]["soul"] and am.format_version(am.session("calcifer-calcifer")) != v2,
      f"--soul -: from stdin, a new version ({err!r})")
rc, out, _ = run("agents", "--json")
check({r["id"]: r for r in json.loads(out)}["calcifer-calcifer"]["soul"].startswith("You are Calcifer"), "--json: its soul")
rc, out, _ = run("agents")
check("You are Calcifer" not in out, "the list: its tone, not its soul (it's long)")
too_long = Path(home) / "long.md"
too_long.write_text("x" * (am.SOUL_MAX + 5))
empty = Path(home) / "empty.md"
empty.write_text(" \n\n ")
for bad, why in (([str(too_long)], f"{am.SOUL_MAX} at most"), ([str(empty)], "empty"), ([str(Path(home) / "none.md")], "can't read"), ([], "takes a file")):
    rc, _, err = run("agents", "calcifer-calcifer", "--soul", *bad)
    check(rc == 1 and why in err and "damp logs" in am.team()[2]["soul"], f"refused: --soul {bad[0][-8:] if bad else ''} ({err.strip()})")
rc, _, err = run("agents", "calcifer-calcifer", "--picture", "-", "--soul", "-")
check(rc == 1 and "can't both read stdin" in err, "--soul - and --picture -: refused (one stdin)")
run("agents", "jaken-jaken", "--soul", str(soul_file))
check(json.loads(am.ASSISTANT_FILE.read_text())["soul"] == SOUL, "your assistant's: in its own file")
reloads.clear()
rc, _, _ = run("agents", "jaken-jaken", "--soul", "off")
check(rc == 0 and am.assistant()["soul"] == "" and reloads == ["jaken-jaken"] and "Your soul isn't written yet" in am.reply_format(am.session("jaken-jaken")),
      "--soul off: none, its Claude asked to write its own again")
# A soul they wrote, and no tone yet: it offers three true to it, and keeps it.
run("agents", "calcifer-calcifer", "--emoji", "off", "--tone", "off")
boot = am.reply_format(am.session("calcifer-calcifer"))
check("they wrote your soul" in boot and "Keep your soul as it is" in boot and "damp logs" in boot and 'question="Who should I be?"' in boot,
      "a soul and no tone: three true to its soul, the soul kept")
run("agents", "calcifer-calcifer", "--emoji", "🔥", "--tone", "proud, grumpy fire demon under contract")

# ---- the list's rows, the notifications
view = am.session_view()
row = {s["id"]: s for s in view}
check(row["calcifer-calcifer"]["emoji"] == "🔥" and row["calcifer-calcifer"]["tone"].startswith("proud"), "its row: its emoji and tone")
check(all("soul" not in s for s in view), "no soul in any row: it's long, and the list goes out every second (the sheet reads it)")
check(row["fireship-ideas"]["emoji"] == "" and row["fireship-ideas"]["tone"] == "", "another chat of its project: neither (they're the agent's own voice)")
check(row["proj-a"]["emoji"] == "" and row["proj-a"]["tone"] == "", "a chat: none")
am.save_session(dict(am.session("calcifer-calcifer"), emoji="x", tone="y"))
check("emoji" not in json.loads((am.SESSIONS / "calcifer-calcifer.json").read_text()), "the list's, never saved in its file")
sent = []
am.push_all = lambda payload, desktop=None: sent.append(payload) or 1
am.notified_anywhere = lambda: True
os.environ["AMARCHY_SESSION"] = "calcifer-calcifer"
run("notify", "Your build is done", "All green")
os.environ.pop("AMARCHY_SESSION")
check(sent and sent[-1]["title"] == "Calcifer: Your build is done", f"amarchy notify from it: under its name and picture, no emoji ({sent[-1:]})")
am.app_subscriptions = lambda: [{}]
am.mark_seen("calcifer-calcifer")     # (one notification until you open it: test/tell-once.py)
am.board_notify({"id": "calcifer-calcifer", "lead": "calcifer-calcifer"}, {"id": "c1", "title": "Approve the post", "note": "n", "agent": "calcifer-calcifer"})
check(sent[-1]["title"] == "Calcifer: Approve the post", f"a card on your phones: the same ({sent[-1]['title']})")
am.mark_seen("calcifer-calcifer")     # (you opened it: its next notification may go)

# The real pushes: one of your team here that finished its turn, and one on
# another machine (from its row there), each under its name and picture,
# never its emoji (that's for chatting).
import types
pushed = []
am.push_all = lambda payload, desktop=None: pushed.append(payload) or 1
am.finished_now = lambda sid: True
am.app_asking = lambda s: []
am.notice_chime = lambda s, mine: ""
am.notice_actions = lambda *a, **k: []
st = types.SimpleNamespace(statuses={"calcifer-calcifer": "working"}, asked={}, seen={}, left={})
rows = [dict(r, status="idle", said="The build's done, no thanks to you") for r in am.session_view() if r["id"] == "calcifer-calcifer"]
am.app_moments(st, rows)
for _ in range(50):
    if pushed:
        break
    time.sleep(0.05)
check(pushed and pushed[-1]["title"] == "Calcifer" and pushed[-1]["body"] == "The build's done, no thanks to you",
      f"done, here: its push under its name, no emoji ({pushed[-1:]})")
pushed.clear()
st = types.SimpleNamespace(peer_statuses={"ja:calcifer-calcifer": ("working", False)}, seen={}, left={})
row = {"id": "calcifer-calcifer", "machine": "ja", "status": "idle", "unseen": True, "assistant": "agent", "assistant_name": "Calcifer",
       "emoji": "🔥", "said": "Logs burned. You're welcome", "picture": "62310b2f6206"}
am.peer_moments(st, {"machine": am.machine_name(), "sessions": [row], "machines": [{"name": "ja", "label": "Castle"}]})
for _ in range(50):
    if pushed:
        break
    time.sleep(0.05)
check(pushed and pushed[-1]["title"] == "Calcifer" and pushed[-1]["icon"].endswith("/picture/62310b2f6206-192.png"),
      f"done, on another machine: the same, its picture by it ({pushed[-1:]})")
pushed.clear()
def peer(**k):
    am.peer_moments(st, {"machine": am.machine_name(), "sessions": [dict(row, **k)], "machines": []})
    time.sleep(0.2)


peer(status="working", unseen=False)
peer()
check(not pushed, f"it finishes again before you opened it: no second notification ({pushed[-1:]})")
peer(unseen=False)      # opened over there
peer(status="working", unseen=False)
am.peer_moments(st, {"machine": am.machine_name(), "sessions": [{k: v for k, v in row.items() if k != "emoji"}], "machines": []})
for _ in range(50):
    if pushed:
        break
    time.sleep(0.05)
check(pushed and pushed[-1]["title"] == "Calcifer", f"a machine with an older amarchy (no emoji in its row): the same ({pushed[-1:]})")

# Monday's recap: your assistant's, under its name.
import datetime
am.missions_view = lambda: {"streak": 0, "today": []}
am.missions_last_week = lambda today: {"n": 4, "best": (today, 3), "fast": 0}
monday = datetime.date.today() - datetime.timedelta(days=datetime.date.today().weekday())
r = am.missions_nudge(datetime.datetime(monday.year, monday.month, monday.day, 9, 30))
check(r and r["title"] == "Jaken: your week", f"Monday's recap: under your assistant's name ({r})")

# ---- made your assistant: it keeps who it is
run("assistant", "calcifer-calcifer")
check(am.assistant()["emoji"] == "🔥" and am.assistant()["tone"].startswith("proud") and am.assistant()["name"] == "Calcifer"
      and "damp logs" in am.assistant()["soul"], "an agent made your assistant: by its name and who it is, its soul too")
run("assistant", "jaken-jaken", "--name", "Jaken")
check(am.assistant()["emoji"] == "", "another one made your assistant: it picks who it is with you")
run("agents", "jaken-jaken", "--emoji", "🐸", "--tone", "shrill, jealous, fiercely loyal")
run("agents", "calcifer-calcifer", "--name", "Calcifer", "--emoji", "🔥", "--tone", "proud, grumpy fire demon under contract")

# ---- a new agent with who it is, or without
repo = Path(home) / "Work" / "inbox"
repo.mkdir(parents=True)
for cmd in (["init", "-q", "-b", "main"], ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "Initial commit"]):
    subprocess.run(["git", *cmd], cwd=repo, check=True)
started = []
am.host_start = lambda s: started.append((s["id"], am.reply_format(am.session(s["id"]))))
am.agent_remember = lambda *a, **k: None
rc, out, err = run("new", "inbox", "owl", "--agent", "Owl", "--emoji", "🦉", "--tone", "wise, dry, a little smug")
check(rc == 0 and started and "you are Owl 🦉" in started[-1][1], f"made with who it is: its Claude starts as it ({err.strip()})")
rc, out, err = run("new", "inbox", "fox", "--agent", "Fox")
check(rc == 0 and "Who should I be?" in started[-1][1], "made without: the bootstrap")
rc, _, err = run("new", "inbox", "plain", "--emoji", "🦊")
check(rc == 1 and "go with --agent" in err, "--emoji for a chat that isn't an agent: refused")
rc, _, err = run("new", "inbox", "bad", "--agent", "Bad", "--emoji", "nope")
check(rc == 1 and "one emoji" in err, "--emoji that isn't one: refused")
rc, out, err = run("new", "inbox", "newt", "--agent", "Newt", "--emoji", "🦎", "--tone", "anxious, brilliant, loves creatures", "--soul", str(soul_file))
check(rc == 0 and f"<soul>\n{SOUL}\n</soul>" in started[-1][1], f"made with a soul: its Claude starts with it ({err.strip()})")
rc, _, err = run("new", "inbox", "both", "--agent", "Both", "--soul", "-", "--prompt", "-")
check(rc == 1 and "can't both read stdin" in err, "--soul - and --prompt -: refused (one stdin)")
rc, _, err = run("new", "inbox", "plain2", "--soul", str(soul_file))
check(rc == 1 and "go with --agent" in err, "--soul for a chat that isn't an agent: refused")

# ---- over the app's routes: its sheet reads the soul (GET /soul) and saves it with the rest (POST /agent)
import http.server, threading, urllib.request, urllib.error
am.app_key()
am.migrate()
st = am.AppState()
st.transcriber = None
Handler = am.app_handler(st, ["tester@test"], "127.0.0.1")
class Local(Handler):
    def parse_request(self):
        ok = super().parse_request()
        if ok and not self.headers.get("Tailscale-User-Login"):
            self.headers["Tailscale-User-Login"] = "tester@test"
        if ok and self.headers.get("Origin"):
            self.headers.replace_header("Origin", "https://" + self.headers.get("Host", ""))
        return ok
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Local)
server.daemon_threads = True
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_address[1]}"
def http_get(path):
    try:
        with urllib.request.urlopen(base + path, timeout=10) as res:
            return res.status, json.loads(res.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")
def http_post(path, body):
    req = urllib.request.Request(base + path, data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "Origin": base})
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            return res.status, json.loads(res.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")
run("agents", "calcifer-calcifer", "--soul", str(soul_file))
code, d = http_get("/api/session/calcifer-calcifer/soul")
check(code == 200 and d.get("soul") == SOUL and d.get("max") == am.SOUL_MAX, f"GET /soul: its soul, for its sheet ({code})")
code, d = http_get("/api/session/proj-a/soul")
check(code == 409, f"GET /soul of a chat: none, it isn't an agent ({code} {d})")
code, d = http_post("/api/session/calcifer-calcifer/agent", {"name": "Calcifer", "emoji": "🔥", "tone": "proud, grumpy fire demon under contract",
                                                             "soul": SOUL + "\n\nThe sheet's own line."})
check(code == 200 and am.team()[2]["soul"].endswith("The sheet's own line.") and am.team()[2]["emoji"] == "🔥",
      f"POST /agent with a soul: saved, with the rest ({code} {d})")
code, d = http_post("/api/session/calcifer-calcifer/agent", {"name": "Calcifer", "soul": "x" * (am.SOUL_MAX + 1)})
check(code == 400 and "soul" in d.get("error", "") and am.team()[2]["soul"].endswith("The sheet's own line."), f"too long: refused, kept ({code})")
code, d = http_get("/api/session/jaken-jaken/soul")
check(code == 200 and d.get("soul") == "", f"GET /soul of your assistant, none yet: empty ({code} {d})")
code, d = http_post("/api/session/calcifer-calcifer/agent", {"name": "Calcifer", "tone": "a fire demon"})
check(code == 200 and am.team()[2]["soul"].endswith("The sheet's own line."), "a save without a soul (not read): the soul stays")
code, d = http_post("/api/session/calcifer-calcifer/agent", {"name": "Calcifer", "soul": ""})
check(code == 200 and am.team()[2]["soul"] == "", f"an empty soul: none (it writes its own) ({code} {d})")
code, d = http_post("/api/new", {"repo": "inbox", "soul": SOUL})
check(code == 400 and "for an agent" in d.get("error", ""), f"/api/new: a soul only for an agent ({code} {d})")
server.shutdown()
run("agents", "calcifer-calcifer", "--tone", "proud, grumpy fire demon under contract", "--soul", str(soul_file))

# ---- another machine's
me = am.machine_name()
am.list_all = lambda: [{**s, "machine": me} for s in am.session_view()] + [
    {"id": "calcifer-calcifer", "machine": "ja", "assistant": "agent", "assistant_name": "Calcifer", "emoji": "🔥", "tone": "proud",
     "repo": "calcifer", "chime": "fairy", "picture": "62310b2f6206"},
    {"id": "ja-chat", "machine": "ja", "assistant": "", "assistant_name": "", "repo": "x"}]
rc, out, _ = run("agents", "--all", "--json")
rows = json.loads(out)
there = [r for r in rows if r.get("machine") == "ja"]
check(len(there) == 1 and there[0]["emoji"] == "🔥" and there[0]["picture"].endswith("/picture/62310b2f6206-512.png"),
      f"--all: every machine's agents, each with its machine ({there})")
check(all(r.get("machine") == me for r in rows if r["id"] == "jaken-jaken"), "this machine's: with its machine too")
rc, out, _ = run("agents", "--all")
check("ja:calcifer-calcifer\t🔥 Calcifer\tproud" in out, f"--all: listed as <machine>:<id> ({out!r})")
calls = []
am.machine_find = lambda name: {"name": name, "label": "Castle"} if name == "ja" else None
def peer_json(m, method, path, body=None, timeout=None):
    calls.append((method, path, body))
    if method == "POST":
        return 200, {}
    return 200, {"sessions": [{"id": "calcifer-calcifer", "assistant": "agent", "assistant_name": "Calcifer", "emoji": "🔥", "tone": "proud"}]}
am.peer_json = peer_json
rc, out, err = run("agents", "ja:calcifer-calcifer", "--emoji", "🔥", "--tone", "proud")
check(rc == 0 and calls[0] == ("POST", "/api/session/calcifer-calcifer/agent", {"emoji": "🔥", "tone": "proud"})
      and out.strip() == "ja:calcifer-calcifer\t🔥 Calcifer\tproud", f"<machine>:<id>: set through its app ({calls} {out!r} {err!r})")
calls.clear()
rc, out, err = run("agents", "ja:calcifer-calcifer", "--soul", str(soul_file))
check(rc == 0 and calls[0] == ("POST", "/api/session/calcifer-calcifer/agent", {"soul": SOUL}), f"<machine>:<id> --soul: through its app ({calls[:1]})")
rc, _, err = run("agents", "ja:calcifer-calcifer", "--sound", "ocean")
check(rc == 1 and "Castle's" in err, "its chime and picture: that machine's to set")
rc, _, err = run("agents", "nowhere:calcifer-calcifer", "--emoji", "🔥")
check(rc == 1 and "no machine nowhere" in err, "a machine that isn't paired: said so")
rc, out, _ = run("agents", f"{me}:calcifer-calcifer", "--emoji", "🔥")
check(rc == 0 and out.startswith("calcifer-calcifer\t🔥 Calcifer"), "this machine's own name: here")

print(f"\n{len(failed)} failed" if failed else "\nAll passed")
sys.exit(1 if failed else 0)
