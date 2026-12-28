# Your agents' missions, without a browser (docs/plan-agents-and-projects.md):
# a chat an agent starts (amarchy new from its chat, or from a mission of
# its) keeps whose it is (by); --by names an agent, --agent is nobody's
# mission, and a chat you start yourself is yours. Each chat's owner in the
# list: the agent that started it while it's still an agent, else the agent
# whose folder it's in, else none (another machine's agent kept as named).
# The /api/new of another machine passes it on. The agent hears when its
# mission says it's done (once for each goal), and when you complete it,
# from the mission (an automatic message); a chat you started, or one whose
# agent is gone, tells no one.
#
#   python3 test/agent-missions.py         exits 0 when every check passed

import importlib.machinery, importlib.util, io, json, os, shutil, subprocess, sys, time
from contextlib import redirect_stdout, redirect_stderr
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import homes      # (test/homes.py: its home gone with it, however it ends)
home = homes.home("agent-missions")
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config", AMARCHY_WORK=home + "/Work")
os.environ.pop("AMARCHY_SESSION", None)
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", str(Path(__file__).resolve().parent.parent / "bin/amarchy"))
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)
import isolate; isolate.timers(am); isolate.downloads(am)      # (test/isolate.py: none of this machine's automations, nor its big downloads)

failed = []
def check(ok, what):
    print(f"  {'ok  ' if ok else 'FAIL'} {what}")
    if not ok:
        failed.append(what)

def run(*args, me=None):
    out, err = io.StringIO(), io.StringIO()
    if me:
        os.environ["AMARCHY_SESSION"] = me
    try:
        with redirect_stdout(out), redirect_stderr(err):
            rc = am.main(list(args))
    finally:
        os.environ.pop("AMARCHY_SESSION", None)
    return rc, out.getvalue(), err.getvalue()

am.SESSIONS.mkdir(parents=True, exist_ok=True)
def mk(sid, repo, **more):
    am.save_session({"id": sid, "repo": repo, "name": sid.split("-", 1)[1], "branch": "b", "base": "main",
                     "path": f"{home}/nowhere/{sid}", "created": int(time.time()) - 3600, **more})
for sid, repo, more in [("jaken-jaken", "jaken", {}), ("gilfoyle-gilfoyle", "gilfoyle", {}), ("proj-a", "proj", {}),
                        ("gilfoyle-tools", "gilfoyle", {}), ("proj-b", "proj", {"by": "gilfoyle-gilfoyle"}),
                        ("proj-c", "proj", {"by": "ja:calcifer-calcifer"})]:
    mk(sid, repo, **more)
run("assistant", "jaken-jaken")
run("agents", "gilfoyle-gilfoyle", "--name", "Gilfoyle")

# ---- whose: by, else the agent's folder, else none
own = lambda sid: am.mission_owner(am.session(sid))
check(own("proj-a") == "", f"a chat you started: nobody's mission ({own('proj-a')!r})")
check(own("proj-b") == "gilfoyle-gilfoyle", f"one Gilfoyle started: his ({own('proj-b')!r})")
check(own("gilfoyle-tools") == "gilfoyle-gilfoyle", f"one in his folder: his ({own('gilfoyle-tools')!r})")
check(own("gilfoyle-gilfoyle") == "" and own("jaken-jaken") == "", "an agent, your assistant: nobody's mission")
check(own("proj-c") == "ja:calcifer-calcifer", f"another machine's agent: kept as named ({own('proj-c')!r})")
rows = {s["id"]: s for s in am.session_view()}
check(rows["proj-b"]["owner"] == "gilfoyle-gilfoyle" and rows["gilfoyle-tools"]["owner"] == "gilfoyle-gilfoyle" and rows["proj-a"]["owner"] == "",
      f"the list says each one's owner ({ {k: v['owner'] for k, v in rows.items()} })")
check("owner" not in json.loads((am.SESSIONS / "proj-b.json").read_text()), "the owner is the list's, never written into the chat's file")
run("agents", "gilfoyle-gilfoyle", "off")
check(own("proj-b") == "", f"Gilfoyle no longer an agent: his chats nobody's ({own('proj-b')!r})")
run("agents", "gilfoyle-gilfoyle", "--name", "Gilfoyle")
check(own("proj-b") == "gilfoyle-gilfoyle", "an agent again: his again")

# ---- from where it's started: the agent it runs in, or the one whose mission that is
os.environ["AMARCHY_SESSION"] = "gilfoyle-gilfoyle"
check(am.mission_owner_env() == "gilfoyle-gilfoyle", "from Gilfoyle's chat: his")
os.environ["AMARCHY_SESSION"] = "proj-b"
check(am.mission_owner_env() == "gilfoyle-gilfoyle", "from a mission of his: his too")
os.environ["AMARCHY_SESSION"] = "proj-a"
check(am.mission_owner_env() == "", "from a chat of yours: nobody's")
os.environ.pop("AMARCHY_SESSION", None)
check(am.mission_owner_env() == "", "from a terminal of yours: nobody's")

# ---- amarchy new: by kept (a real project, its Claude not started here)
repo = Path(home) / "Work" / "proj"
repo.mkdir(parents=True, exist_ok=True)
for cmd in (["git", "init", "-q", "-b", "main"], ["git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "first"]):
    subprocess.run(cmd, cwd=repo, check=True)
am.host_start = lambda s: None
def made(sid):
    try:
        return json.loads((am.SESSIONS / f"{sid}.json").read_text())
    except OSError:
        return {}
rc, out, err = run("new", "proj", "m1", "--asked", me="gilfoyle-gilfoyle")
check(rc == 0 and out.strip() == "proj-m1" and made("proj-m1").get("by") == "gilfoyle-gilfoyle", f"new from Gilfoyle's chat: his mission ({out.strip()} {err.strip()} {made('proj-m1')})")
rc, out, err = run("new", "proj", "m2", "--asked", me="proj-b")
check(rc == 0 and made("proj-m2").get("by") == "gilfoyle-gilfoyle", f"new from a mission of his: his too ({err.strip()})")
rc, out, err = run("new", "proj", "m3", me="proj-a")
check(rc == 0 and "by" not in made("proj-m3"), f"new from a chat of yours: nobody's ({err.strip()})")
rc, out, err = run("new", "proj", "m4", "--by", "gilfoyle-gilfoyle", "--asked")
check(rc == 0 and made("proj-m4").get("by") == "gilfoyle-gilfoyle", f"--by names his ({err.strip()})")
rc, out, err = run("new", "proj", "m5", "--by", "not an id!")
check(rc == 1 and not made("proj-m5") and "--by" in err, f"--by with no id: refused ({err.strip()})")
rc, out, err = run("new", "proj", "m6", "--agent", "Scout", "--asked", me="gilfoyle-gilfoyle")
check(rc == 0 and "by" not in made("proj-m6"), f"--agent: an agent is nobody's mission ({err.strip()})")
check("--by <agent>" in am.usage("new") and "--asked" in am.usage("new"), "amarchy new's usage says --by and --asked")
# An agent never starts one by itself: not from its chat, nor from a mission
# of its, nor in its name; --asked, only in a turn you started.
for name, args, me in (("n1", (), "gilfoyle-gilfoyle"), ("n2", (), "proj-b"), ("n3", ("--by", "gilfoyle-gilfoyle"), None),
                       ("n4", ("--agent", "Scout2"), "gilfoyle-gilfoyle")):
    rc, out, err = run("new", "proj", name, *args, me=me)
    check(rc == 1 and not made(f"proj-{name}") and "--asked" in err and "amarchy board card" in err, f"not asked for ({me or 'by'} {args}): refused, and what to do instead ({err.strip()[:90]})")
real_live = am.agent_live
for turn, ok, what in (({"elsewhere": "timer"}, False, "a timer's turn"), ({"elsewhere": "timer", "asked": True}, True, "a timer's turn you answered in"),
                       ({}, True, "your own turn"), (None, True, "between turns")):
    am.agent_live = lambda sid, turn=turn: {"turn": turn}
    name = f"t{len(what)}"
    rc, out, err = run("new", "proj", name, "--asked", me="gilfoyle-gilfoyle")
    check((rc == 0) == ok and bool(made(f"proj-{name}")) == ok and (ok or "didn't start this turn" in err), f"--asked in {what}: {'started' if ok else 'refused'} ({err.strip()[:80]})")
am.agent_live = real_live
g, a = am.starting_chats(am.session("gilfoyle-gilfoyle")), am.starting_chats({"id": "other-x", "repo": "other", "name": "x"})
check("never start one by yourself" in g and "--asked" in g and "never" not in a, f"told so at every start; a chat of yours isn't ({g!r} {a!r})")

# ---- another machine's /api/new: --by passed on
st = am.AppState(); st.transcriber = None
seen = []
real_run = am.run_amarchy
def run_amarchy(*args, **kw):
    seen.append(list(args))
    return subprocess.CompletedProcess(args, 0, "proj-m7\n", "")
am.run_amarchy = run_amarchy
Handler = am.app_handler(st, ["tester@test"], "127.0.0.1")
class Fake(Handler):
    def __init__(self): pass
    def send(self, code, body): self.answer = (code, body)
    def error(self, code, why): self.answer = (code, {"error": why})
st.view = {"projects": [{"name": "proj"}]}
h = Fake()
try:
    h.new({"repo": "proj", "prompt": "do it", "by": "ja:calcifer-calcifer"})
except Exception as e:      # (what comes after starting it waits for the list: not this test's)
    pass
check(any("--by" in a and a[a.index("--by") + 1] == "ja:calcifer-calcifer" for a in seen), f"/api/new passes --by on ({seen})")
h = Fake(); seen.clear()
h.new({"repo": "proj", "prompt": "do it", "by": "bad id!"})
check(h.answer[0] == 400 and not seen, f"/api/new: a bad by refused ({h.answer})")
am.run_amarchy = real_run

# ---- its agent told: done (once for each goal), and when you complete it
sent = []
real_popen = am.subprocess.Popen
def FakePopen(argv, **kw):
    """An amarchy send written down; anything else (tmux) as it is."""
    if len(argv) > 2 and argv[2] == "send":
        sent.append({"argv": argv, "env": kw.get("env") or {}})
        return None
    return real_popen(argv, **kw)
def faked(fn):
    """fn() with Popen (what sends it) written down instead: only there."""
    am.subprocess.Popen = FakePopen
    try:
        return fn()
    finally:
        am.subprocess.Popen = real_popen
b = {**am.session("proj-b"), "task": "CTO: review the agent", "today": {"state": "done", "goal": "Review the agent integration", "goal_at": 100}}
faked(lambda: am.mission_tell(b))
check(len(sent) == 1 and sent[0]["argv"][2:4] == ["send", "gilfoyle-gilfoyle"] and "--no-wait" in sent[0]["argv"]
      and "says it's done: Review the agent integration" in sent[0]["argv"][4] and "NO_REPLY" in sent[0]["argv"][4],
      f"done: Gilfoyle told, and that he may say nothing ({sent[-1:] and sent[-1]['argv'][2:]})")
check(sent and sent[0]["env"].get("AMARCHY_SESSION") == "proj-b", "from the mission (he sees From it)")
faked(lambda: am.mission_tell(b))
check(len(sent) == 1, "the same goal done again: not told twice")
faked(lambda: am.mission_tell({**b, "today": {**b["today"], "goal_at": 200}}))
check(len(sent) == 2, "a new goal done: told")
faked(lambda: am.mission_tell({**b, "today": {**b["today"], "state": "working", "goal_at": 300}}))
check(len(sent) == 2, "working: nothing told")
faked(lambda: am.missions_tell([{**am.session("proj-a"), "today": {"state": "done", "goal": "x", "goal_at": 5}}]))
check(len(sent) == 2, "a chat of yours, done: no one told")
faked(lambda: am.missions_tell([{**b, "today": {**b["today"], "goal_at": 400}}]))
check(len(sent) == 3, "the app's list each second: a mission done, its agent told (missions_tell)")
run("agents", "gilfoyle-gilfoyle", "off")
faked(lambda: am.mission_tell({**b, "today": {**b["today"], "goal_at": 500}}))
check(len(sent) == 3, "its agent no longer an agent: no one told")
run("agents", "gilfoyle-gilfoyle", "--name", "Gilfoyle")

# Where what they were told is kept, a file instead of a folder: the streak's
# reminder and the week's recap were written there by mistake for a while
# (both went by MISSION_TOLD), and every second the app logged "File exists"
# and told no one. Told all the same; those days back where the reminder
# looks (the latest of each); the file gone, the folder in its place.
check(am.MISSION_AGENT_TOLD != am.MISSION_TOLD, f"the reminder's days and what agents were told: apart ({am.MISSION_TOLD}, {am.MISSION_AGENT_TOLD})")
def leftover():
    shutil.rmtree(am.MISSION_AGENT_TOLD, ignore_errors=True)
    am.write_file(am.MISSION_TOLD, json.dumps({"reminder": "2026-11-20", "recap": "2026-11-30"}))
    am.MISSION_AGENT_TOLD.write_text(json.dumps({"reminder": "2026-11-28", "recap": "2026-11-23"}))
leftover()
err = io.StringIO()
with redirect_stderr(err):
    faked(lambda: am.missions_tell([{**b, "today": {**b["today"], "goal_at": 600}}]))
check(len(sent) == 4 and "says it's done" in sent[-1]["argv"][4] and not err.getvalue(),
      f"a file where the folder goes: his mission done, Gilfoyle told all the same ({len(sent)}, {err.getvalue()!r})")
check(am.MISSION_AGENT_TOLD.is_dir() and (am.MISSION_AGENT_TOLD / "proj-b").read_text() == "600", "kept that he was told, in the folder")
check(json.loads(am.MISSION_TOLD.read_text()) == {"reminder": "2026-11-28", "recap": "2026-11-30"},
      f"the file's days back with the reminder's, the latest of each ({am.MISSION_TOLD.read_text()})")
faked(lambda: am.missions_tell([{**b, "today": {**b["today"], "goal_at": 600}}]))
check(len(sent) == 4, "the next second: not told again")
# The app's start mends it too, before the sync looks at what was told.
leftover()
am.mission_told_mend()
check(am.MISSION_AGENT_TOLD.is_dir() is False and not am.MISSION_AGENT_TOLD.exists()
      and json.loads(am.MISSION_TOLD.read_text())["reminder"] == "2026-11-28", "mended on its own (the app's start)")
leftover()

# Completed (closed): told so once it's gone (its reap: test/close.py), merged
# or not (a file where the folder goes never stops it).
am.preview_close = lambda s: []
reaped = []
am.detach = lambda argv: reaped.append(argv)
check(faked(lambda: am.close("proj-b")) is None and reaped and reaped[-1][-2:] == ["reap", "proj-b"], f"you complete his mission: closed, reaped ({reaped})")
check(len(sent) == 4, "not told before it's gone (it may not close)")
faked(lambda: am.mission_done(b))
check(not am.MISSION_AGENT_TOLD.is_file(), "the file gone there too")
check(len(sent) == 5 and "completed your mission" in sent[-1]["argv"][4] and "proj-b" in sent[-1]["argv"][4] and "not merged" in sent[-1]["argv"][4] and sent[-1]["argv"][3] == "gilfoyle-gilfoyle",
      f"completed: Gilfoyle told, not merged ({len(sent)}: {sent[-1]['argv'][4] if sent else ''})")
a = am.session("proj-a")
check(faked(lambda: am.close("proj-a")) is None and faked(lambda: am.mission_done(a)) is None and len(sent) == 5, "a chat of yours completed: no one told")

# Telling him failing never stops the close.
mk("proj-d", "proj", by="gilfoyle-gilfoyle")
d = am.session("proj-d")
real_tell = am.mission_tell
def broken(s, closed=False):
    raise OSError("disk gone")
am.mission_tell = broken
err = io.StringIO()
with redirect_stderr(err):
    r = am.mission_done(d)
am.mission_tell = real_tell
check(r is None and "disk gone" in err.getvalue(), f"telling him failed: it goes on all the same, said in the log ({err.getvalue()!r})")

if failed:
    print(f"\n{len(failed)} failed:\n  " + "\n  ".join(failed))
    sys.exit(1)
print("\nall passed")
