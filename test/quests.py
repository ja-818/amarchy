# Quests, without a browser: what your agents wait on you for, as a game
# (the panel beside an agent's chat). A card in a column of yours is worth
# XP, more for each day it waited, up to a most; dealing with it (a button
# that moves it, Move to) writes the quest down with it, once for each
# column until its agent sends it back; a button that leaves it there, your
# comment, or its agent's own move earn nothing. A commitment's Done is a
# quest too. The third of a day brings a bonus; nothing takes XP away; it
# never counts as a merge (the score and its streak stay as they were).
#
#   python3 test/quests.py         exits 0 when every check passed

import datetime, importlib.machinery, importlib.util, io, json, os, sys, time
from contextlib import redirect_stdout, redirect_stderr
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import homes      # (test/homes.py: its home gone with it, however it ends)
home = homes.home("quests")
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config", AMARCHY_WORK=home + "/Work")
os.environ.pop("AMARCHY_SESSION", None)
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", str(Path(__file__).resolve().parent.parent / "bin/amarchy"))
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)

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
sid = "jaken-jaken"
os.makedirs(f"{home}/wt/{sid}", exist_ok=True)
am.write_file(am.SESSIONS / f"{sid}.json", json.dumps({"id": sid, "repo": "jaken", "name": "jaken", "branch": "b",
                                                       "path": f"{home}/wt/{sid}", "created": int(time.time()) - 3600}))
rc, _, err = run("assistant", sid)
check(rc == 0, f"an assistant ({err.strip()})")
sent = []
am.board_tell = lambda agent, text: sent.append((agent, text))
class Told: returncode, stderr, stdout = 0, "", ""
am.run_amarchy = lambda *a, **k: Told()
quests = lambda: am.missions_view()["quests"]

print("what a quest is worth")
DAY = 86400
check([am.quest_xp(d * DAY) for d in (0, 0.9, 1, 3, 8, 30)] == [10, 10, 15, 25, 50, 50], "10, and 5 more for each day it waited, 50 at most")
levels = am.quest_levels()
check([l["at"] for l in levels[:5]] == [0, 50, 150, 300, 500] and levels[0]["name"] == "Novice" and levels[-1]["name"] == "Legend",
      "the levels start at 0, 50, 150, 300, 500...")
q = quests()
check(q["xp"] == 0 and q["today"] == [] and q["trio"] == 3 and q["bonus"] == 25, "nothing cleared yet: 0 XP")

print("cards")
rc, _, err = run("board", "set", "posts", "--title", "Posts", "--column", "To review", "--yours", "--button", "Approve", "--to", "Ready",
                 "--button", "Change it", "--asks", "What?", "--column", "Ready", "--yours", "--button", "Posted", "--to", "Out",
                 "--column", "Out", "--done", me=sid)
check(rc == 0, f"a board with two columns of yours ({err.strip()})")
for k in ("a", "b", "c"):
    rc, _, err = run("board", "card", "posts", "--key", k, "--title", f"Post {k}", "--column", "To review", me=sid)
    check(rc == 0, f"card {k} ({err.strip()})")
ids = {c["key"]: c["id"] for c in am.board_get("posts")["cards"]}
def back(key, days):
    def go(boards):
        c = next(x for x in boards["posts"]["cards"] if x["key"] == key)
        c["moved"] = time.time() - days * DAY - 60
        return True, None
    am.boards_change(go)
back("a", 2)
view = {c["key"]: c for col in am.board_whole("posts")["columns"] for c in col.get("cards", [])} if "cards" in am.board_whole("posts")["columns"][0] \
    else {c["key"]: c for c in am.board_whole("posts")["cards"]}
check(view["a"]["xp"] == 20 and view["b"]["xp"] == 10, f"a card says what it's worth: 2 days waiting, 20 ({view['a']['xp']}, {view['b']['xp']})")
check(am.board_press("posts", ids["a"], 1, "shorter", "me") is None and quests()["xp"] == 0, "Change it: still there, nothing earned")
check(am.board_comment_you("posts", ids["a"], "hm") is None and quests()["xp"] == 0, "a comment: nothing earned")
check(am.board_press("posts", ids["a"], 0, "", "me") is None, "Approve")
q = quests()
check(q["xp"] == 20 and len(q["today"]) == 1 and q["today"][0]["task"] == "Post a" and q["today"][0]["agent"] == sid and q["today"][0]["xp"] == 20,
      f"cleared: 20 XP, today's first ({q['xp']}, {q['today']})")
check(am.board_press("posts", ids["a"], 0, "", "me") is None and quests()["xp"] == 30, "its next column is yours too: a quest of its own")
check(am.board_move_you("posts", ids["a"], "To review", "me") is None and quests()["xp"] == 30, "you put it back: nothing")
check(am.card_xp(am.board_get("posts"), am.card_find(am.board_get("posts"), "a")) == 0 and am.board_press("posts", ids["a"], 0, "", "me") is None
      and quests()["xp"] == 30, "the same column again: worth nothing, no XP twice")
rc, _, err = run("board", "card", "posts", "--key", "a", "--column", "To review", me=sid)
check(rc == 0 and quests()["xp"] == 30, f"its agent moves it: nothing earned ({err.strip()})")
check(am.card_xp(am.board_get("posts"), am.card_find(am.board_get("posts"), "a")) == 10, "sent back to you by its agent: a new quest")
check(am.board_move_you("posts", ids["b"], "Out", "me") is None, "Move to, done")
q = quests()
check(q["xp"] == 30 + 10 + 25 and len(q["today"]) == 3, f"the third of the day: its bonus ({q['xp']})")
check(am.board_press("posts", ids["c"], 0, "", "me") is None and quests()["xp"] == 75, "a fourth: its own XP, no bonus again")
check(am.board_remove_you("posts", ids["c"], "me") is None and quests()["xp"] == 75 if am.board_remove_you.__code__.co_argcount == 3
      else am.board_remove_you("posts", ids["c"]) is None and quests()["xp"] == 75, "Take down: nothing earned, nothing lost")

print("told, not pressed")
was = quests()["xp"]
rc, _, err = run("board", "card", "posts", "--key", "d", "--title", "Post d", "--column", "To review", me=sid)
rc, _, err = run("board", "move", "posts", "d", "Out", me=sid)
check(rc == 0 and quests()["xp"] == was, f"its agent moves it to done by itself: nothing ({err.strip()})")
rc, _, err = run("board", "card", "posts", "--key", "e", "--title", "Post e", "--column", "To review", me=sid)
back("e", 1)
rc, _, err = run("board", "move", "posts", "e", "Out", "--cleared", me=sid)
q = quests()
check(rc == 0 and q["xp"] == was + 15 and q["today"][-1]["task"] == "Post e" and q["today"][-1]["agent"] == sid,
      f"you said you did it, --cleared: its XP yours ({q['xp'] - was}, {err.strip()})")
rc, _, err = run("board", "move", "posts", "e", "Out", "--cleared", me=sid)
check(quests()["xp"] == was + 15, "again: nothing twice")
rc, out, err = run("task", "add", "--title", "Call the gym", "--agent", sid, me=sid)
t1 = out.strip()
rc, out, _ = run("task", "add", "--title", "Not needed any more", "--agent", sid, me=sid)
t2 = out.strip()
rc, _, err = run("task", "done", t2, me=sid)
check(rc == 0 and quests()["xp"] == was + 15, f"a task taken down: nothing ({err.strip()})")
rc, _, err = run("task", "done", t1, "--cleared", me=sid)
check(rc == 0 and quests()["xp"] == was + 25, f"a task you said you did: its XP ({quests()['xp'] - was}, {err.strip()})")
rc, _, err = run("task", "list", "--cleared", me=sid)
check(rc != 0, "--cleared is done's alone")
am.MISSIONS.write_text("".join(l for l in am.MISSIONS.read_text().splitlines(True) if "Post e" not in l and "Call the gym" not in l))

print("commitments")
ago = lambda n: (datetime.date.today() - datetime.timedelta(days=n)).isoformat()
loops = Path(home, "loops.md")
loops.write_text(f"- [ ] {ago(3)} · Pay the gym\n- [ ] waiting · Ana · the contract · since {ago(9)} · chase {ago(-2)}\n- [ ] someday · Learn to juggle\n")
rc, _, err = run("today", "--loops", str(loops))
check(rc == 0, f"a loops file ({err.strip()})")
got = {l["what"]: l for l in am.today_view()["loops"]}
check(got["Pay the gym"]["xp"] == 25 and got["the contract"]["xp"] == 10 and got["Learn to juggle"]["xp"] == 10,
      f"3 days past its date, 25; not due yet, 10 ({[(k, l['xp']) for k, l in got.items()]})")
check(am.loop_tell(got["Pay the gym"]["key"], "done") is None and quests()["xp"] == 100, f"Done: kept, its XP ({quests()['xp']})")
check(am.loop_tell(got["Pay the gym"]["key"], "done") is None and quests()["xp"] == 100, "Done again before the file is ticked: once")

print("beside the merges")
v = am.missions_view()
check(v["today"] == [] and v["total"] == 0 and v["streak"] == 0, "no quest counts as a merge")
am.MISSIONS.write_text("".join(json.dumps(r) + "\n" for r in [
    {"at": int(time.time()) - DAY, "kind": "quest", "id": "quest:x:1", "task": "T", "xp": 9999, "rid": "m:1"},
    {"at": int(time.time()) - DAY, "kind": "quest", "id": "quest:x:2", "task": "T", "xp": -5, "rid": "m:2"},
    {"at": int(time.time()) - DAY, "kind": "quest", "id": "quest:x:3", "task": "T", "rid": "m:3"},
    {"at": int(time.time()), "kind": "task", "id": "task:old", "task": "Before quests", "rid": "m:4"}]))
q = quests()
check(q["xp"] == 50 + 0 + 10 + 25 and q["today"] == [], f"a line that says too much is held to the most; a day's bonus is that day's ({q['xp']})")

print("FAILED: " + "; ".join(failed) if failed else "all passed")
sys.exit(1 if failed else 0)
