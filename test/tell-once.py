# One notification a chat, until you open it (tell_once), without a browser:
# whatever it writes or asks meanwhile, by any way there is (the app's own,
# amarchy notify), you get the first only; opening it (or answering it from the
# notification) lets the next one go; --urgent always does; one no phone took
# doesn't count. The cards agents put up (a card's --notify) are one
# notification among them all, until you look at Todo. The badge is a mark,
# never a number. The dot on an agent's row: a message since you last looked.
#
#   python3 test/tell-once.py         exits 0 when every check passed

import importlib.machinery, importlib.util, io, json, os, sys, threading, time, types
from contextlib import redirect_stdout, redirect_stderr
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import homes      # (test/homes.py: its home gone with it, however it ends)
home = homes.home("tell-once")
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
for sid, more in (("saul-saul", {"agent": {"name": "Saul"}}), ("proj-a", {}), ("proj-b", {})):
    repo, name = sid.split("-")
    path = Path(home, "Work", ".worktrees", repo, name); path.mkdir(parents=True)
    (am.SESSIONS / f"{sid}.json").write_text(json.dumps({"id": sid, "repo": repo, "name": name, "branch": name, "path": str(path),
                                                         "engine": "chat", "claude_id": sid, "created": 1, **more}))
if not am.is_agent(am.session("saul-saul")):
    run("agents", "saul-saul", "--name", "Saul")
check(am.is_agent(am.session("saul-saul")), "Saul is one of your agents")

pushed, phones = [], [1]
def push_all(payload, desktop=None):
    pushed.append(payload)
    return phones[0]
am.push_all = push_all
am.app_subscriptions = lambda: [{"endpoint": "x"}]
am.notified_anywhere = lambda: True
am.app_asking = lambda s: s.get("_ask") or []
am.finished_now = lambda sid: True
am.notice_chime = lambda s, mine: ""
am.notice_actions = lambda *a, **k: []
def went():
    """What was sent since the last time asked (a push goes out on its own thread)."""
    time.sleep(0.15)
    got = list(pushed); pushed.clear()
    return got

# ---- one at a time, however many write at once
got = []
ts = [threading.Thread(target=lambda: got.append(am.tell_once("proj-b"))) for _ in range(20)]
[t.start() for t in ts]; [t.join() for t in ts]
check(got.count(True) == 1 and am.told("proj-b"), f"20 at once: one goes ({got.count(True)})")
am.mark_seen("proj-b")
check(not am.told("proj-b") and am.tell_once("proj-b"), "you opened it: the next one may")
am.untell("proj-b")

# ---- a chat of yours: finished, asking, finished again
run("alerts", "all")                    # (every chat of yours tells you, not only your agents)
def moment(sid, was, now, **more):
    st = types.SimpleNamespace(statuses={sid: was}, asked={}, seen={}, left={})
    row = {"id": sid, "repo": sid.split("-")[0], "name": sid.split("-")[1], "task": "Fix: login", "status": now, "said": "All set", **more}
    if am.is_agent(am.session(sid)):
        row.update(assistant="agent", assistant_name="Saul")
    am.app_moments(st, [row])
    return row
row = moment("proj-a", "working", "idle"); sent = went()
check(len(sent) == 1 and sent[0]["tag"] == "proj-a" and sent[0]["waiting"] == 1 and row.get("told"), f"it finished: one notification, a mark on the icon ({sent})")
moment("proj-a", "working", "idle"); moment("proj-a", "working", "waiting")
check(went() == [], "it finishes again and asks something, unopened: no more")
am.mark_seen("proj-a"); moment("proj-a", "working", "idle")
check(len(went()) == 1, "opened, then it finishes: told again")
am.mark_seen("proj-a")

# ---- an agent: its message and its own notify are one; every card you have, from
# whoever, is one more, until you look at Todo
moment("saul-saul", "working", "idle"); sent = went()
check(len(sent) == 1 and sent[0]["title"] == "Saul" and sent[0]["url"] == "/#/s/saul-saul", f"Saul wrote: one ({sent})")
for i in range(3):
    rc, out, err = run("task", "add", "--title", f"Post {i}", "--notify", me="saul-saul")
sent = went()
check(len(sent) == 1 and sent[0]["title"] == "Saul: Post 0" and sent[0]["url"] == "/#/tasks" and sent[0]["tag"] == "todo", f"three cards: the first only, a tap opens Todo ({sent})")
check(rc == 0 and "haven't looked at Todo since" in err, f"the others each a line there all the same, and he's told why ({err.strip()[:80]})")
rc, out, err = run("notify", "Look at this", me="saul-saul")
check(rc == 1 and went() == [] and "not sent" in err and "--urgent" in err, f"amarchy notify: not sent, said so ({err.strip()[:80]})")
rc, out, err = run("notify", "The server's down", "--urgent", me="saul-saul"); sent = went()
check(rc == 0 and len(sent) == 1 and sent[0].get("urgent") and sent[0]["waiting"] == 1, f"--urgent: always ({sent})")
check(am.today_view()["told"], "the app knows one went")
am.todo_seen()
check(not am.today_view()["told"], "Todo looked at: known too")
rc, out, err = run("task", "add", "--title", "Post 4", "--notify", me="saul-saul"); sent = went()
check(len(sent) == 1 and sent[0]["url"] == "/#/tasks" and sent[0]["tag"] == "todo",
      f"then the next card tells you, in the place of the one before ({sent})")
check(am.told("saul-saul"), "looking at Todo isn't opening his chat: his message still waits")
am.todo_seen(); am.mark_seen("saul-saul")

# ---- on a screen: nothing new; off it: at once (a page says when it leaves the chat)
st = object.__new__(am.AppState)
st.seen, st.left, st.pages, st.pages_lock = {}, {}, {}, threading.Lock()
saul = lambda **k: {"id": "saul-saul", "assistant": "agent", "status": "idle", **k}
st.looks("saul-saul", "phone", 1)
check(am.looked_at(st, saul(news=True)), "his chat on the phone: what he writes is seen")
st.looks("saul-saul", "phone", 2, on=False)
check(not am.looked_at(st, saul(news=True)), "you left it: what he writes a second later is new")
st.looks("saul-saul", "phone", 1)
check(not am.looked_at(st, saul(news=True)), "an older 'on screen' that comes in late changes nothing")
st.looks("saul-saul", "phone", 3); st.looks("saul-saul", "computer", 1); st.looks("saul-saul", "phone", 4, on=False)
check(am.looked_at(st, saul(news=True)), "still open on the computer: seen")
st.looks("saul-saul", "computer", 2, on=False)
check(not am.looked_at(st, saul(news=True)), "left there too: new")
words, am.last_words = am.last_words, lambda s, deep=False: {"said_at": said_at}
said_at = time.time() - 1
check(am.looked_at(st, saul()) and not am.looked_at(st, saul(status="waiting")), "his turn ends just after you left, all of it read: nothing new; a question is")
said_at = time.time() + 1
check(not am.looked_at(st, saul()), "words he wrote after you left: new")
am.last_words = words
st.looks("saul-saul")
check(am.looked_at(st, saul(news=True)), "an app from before this: seen for a while, as it was")

# ---- none took it: it doesn't count
phones[0] = 0
rc, out, err = run("notify", "Hello", me="saul-saul"); went()
check(rc == 1 and not am.told("saul-saul"), "no phone took it: not told, so the next one may go")
moment("proj-a", "working", "idle"); went()
check(not am.told("proj-a"), "nor for a chat of yours")
phones[0] = 1

# ---- outside any chat: each goes (a script's own, nothing to open)
run("notify", "Backup done"); run("notify", "Backup done again"); sent = went()
check(len(sent) == 2 and sent[0]["tag"] != sent[1]["tag"] and "waiting" not in sent[0], f"from no chat: each on its own ({[p['tag'] for p in sent]})")

# ---- the badge: a mark
B = lambda **k: {"id": "x", "assistant": "", "status": "idle", **k}
check([am.app_badge(x) for x in ([], [B()], [B(told=True)], [B(told=True)] * 9, [B(assistant="agent", unread=40)], [B(assistant="agent", news=True)])] == [0, 0, 1, 1, 1, 0],
      "the icon: nothing, or a mark; a card put up quietly doesn't light it")

# ---- the dot on an agent's row
am.mark_seen("saul-saul")
row = lambda: next(r for r in am.session_view() if r["id"] == "saul-saul")
check(not row().get("news") and not row().get("told"), "nothing new since you looked: no dot")
time.sleep(1.1)
run("task", "add", "--title", "Post 5", me="saul-saul")
check(not row().get("news") and not row().get("told") and went() == [], "a card put up quietly: a line on Todo, no dot on his row, no notification")
am.mark_seen("saul-saul"); went()
moment("saul-saul", "working", "waiting", said="")
check(len(went()) == 1 and row().get("news"), "he asks you something, not a word with it: told once, his row's dot (and one on Agents)")
am.mark_seen("saul-saul")
check(not row().get("news"), "his chat opened: gone")

print(f"\n{len(failed)} failed" if failed else "\nall ok")
sys.exit(1 if failed else 0)
