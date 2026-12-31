# A chat whose end isn't shown still opens on its conversation. Another chat
# gives it work: that turn is held (turn_hold) until it ends, an hour and tens
# of megabytes later. Its page used to be cut from the end of the file, all
# held: the chat opened with nothing but "Show earlier messages", which
# brought nothing either; and the list read whole conversations again and
# again to find its last words. A page now counts only what's shown
# (conversation_page), and what's hidden is passed over unread (records_back).
# Claude Code writes some records out of their order in time (75 s seen):
# none of those is lost at a hidden turn's edges.
#
#   python3 test/held-turn.py          exits 0 when every check passed

import datetime, importlib.machinery, importlib.util, json, os, sys, time
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import homes      # (test/homes.py: its home gone with it, however it ends)
home = homes.home("held-turn")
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

def iso(t):
    return datetime.datetime.fromtimestamp(t, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
def rec(kind, content, t, uid):
    return json.dumps({"type": kind, "uuid": uid, "timestamp": iso(t), "isSidechain": False, "message": {"role": kind, "content": content}}, separators=(",", ":")) + "\n"
def user(text, t, uid): return rec("user", text, t, uid)
def said(text, t, uid): return rec("assistant", [{"type": "text", "text": text}], t, uid)
def step(t, uid, size):
    return rec("assistant", [{"type": "tool_use", "id": f"t-{uid}", "name": "Bash", "input": {"command": f"echo {uid}"}}], t, f"{uid}-a") \
         + rec("user", [{"type": "tool_result", "tool_use_id": f"t-{uid}", "content": "x" * size}], t + 0.5, f"{uid}-r")
def words(items):
    return [i["key"].split(":")[0] for i in items if i["kind"] in ("user", "claude")]

sid = "proj-held"
for d in (am.SESSIONS, am.STATUS, am.QUIET_TURNS):
    d.mkdir(parents=True, exist_ok=True)
(Path(home) / "wt").mkdir()
am.write_file(am.SESSIONS / f"{sid}.json", json.dumps({"id": sid, "repo": "proj", "name": "held", "branch": "b", "path": home + "/wt",
                                                       "engine": "chat", "created": int(time.time()) - 99999}))
am.claude_dir(sid).mkdir(parents=True, exist_ok=True)
f = Path(home, "held.jsonl")
am.transcript = lambda s: f if s and s.get("id") == sid else None
s = am.session(sid)
def state(status, since=None):
    (am.STATUS / sid).write_text(status)
    am.write_file(am.agent_live_file(sid), json.dumps({"state": status, "pending": [], "queue": [],
        "turn": {"since": since, "elsewhere": True, "asked": False, "what": "From the planning chat"} if since else None}))
def quiet(spans):
    am.write_file(am.QUIET_TURNS / f"{sid}.jsonl", "".join(json.dumps({"since": a, "until": b, "what": "a check", "note": ""}) + "\n" for a, b in spans))
def forget():
    am._replies.clear(); am._said.clear(); am._quiet.clear(); am._CONV_CACHE.clear()
def cost(fn):
    """What fn gives, and how many bytes it parsed."""
    n, loads = [0], json.loads
    def counted(x, *a, **k):
        n[0] += len(x)
        return loads(x, *a, **k)
    am.json.loads = counted
    try:
        return fn(), n[0]
    finally:
        am.json.loads = loads

t0 = time.time() - 4 * 3600
goal = "\n\n```goal state=\"working\"\nShip the tour\n```"
asks = "\n\n```choices question=\"Ship it?\"\n- Ship it\n- Not yet\n```"
head = "".join(user(f"Ask {i}", t0 + i * 60, f"h{i}") + "".join(step(t0 + i * 60 + 1 + j, f"s{i}-{j}", 4000) for j in range(6))
               + said(f"Answer {i}" + goal, t0 + i * 60 + 20, f"a{i}") for i in range(40))

print("a turn held for an hour, 12 MB of it")
hold = t0 + 3600
astray = said("Written late, begun before the turn" + asks, hold - 40, "late")      # (its time is before what's written before it)
with open(f, "w") as fh:
    fh.write(head + user("From the planning chat: build it", hold + 0.2, "p0") + astray)
    for i in range(400):
        fh.write(step(hold + 5 + i * 9, f"p{i}", 30_000))
    fh.write(said("Halfway there", hold + 3700, "p-half"))
size = f.stat().st_size
state("working", hold)
check(am.turn_hold(s) == hold, "held: another chat started it")
conv = am.AppConversation(s)
(items, mode), parsed = cost(conv.poll)
got = words(items)
check(mode is True and got[-2:] == ["h39", "a39"], f"it opens on what came before it, the latest last ({got[-4:]})")
check(not any(k.startswith("p") for k in got), "and nothing of the turn itself")
check(sum(am.record_shows(json.loads(l)) for l in head.splitlines()[-200:]) and len(items) >= am.PAGE_ITEMS, f"a whole page of it ({len(items)} items)")
check(parsed < 3_000_000, f"without parsing the 12 MB held ({parsed / 1e6:.1f} MB parsed of {size / 1e6:.0f})")
(again, _), parsed = cost(conv.poll)
check(again == [] and parsed < 20_000, f"open while it works: nothing read again ({parsed} bytes parsed)")
same = am.AppConversation(s, after=conv.offset, sig=conv.sig)
check(same.poll() == ([], "same"), "back after a moment away: the same, not sent again")
with open(f, "a") as fh:
    fh.write(step(hold + 3710, "p-more", 30_000))
check(conv.poll() == ([], False), "it writes more: still nothing")
same = am.AppConversation(s, after=conv.offset, sig=conv.sig)
check(same.poll() == ([], "same"), "back again, after it wrote more: the same")

print("the list: its words, its goal, its question")
forget()
(r, w), parsed = cost(lambda: (am.chat_reply(s), am.last_words(s, deep=True)))
check(r["goal"] == "Ship the tour" and [q["question"] for q in r["asks"]] == ["Ship it?"], f"as they were before it ({r['goal']!r}, {len(r['asks'])} asked)")
check(w["said"].startswith(("Answer 39", "Written late")), f"the last words shown ({w['said'][:40]!r})")
check(abs(r["you_at"] - (t0 + 39 * 60)) < 2, "when you last wrote")
check(parsed < 2_000_000, f"without parsing what's held ({parsed / 1e6:.1f} MB parsed)")

print("Show earlier messages")
seen, start, pages, empty = set(got), conv.start, 0, 0
while start > 0 and pages < 50:
    older, start = am.app_earlier(s, start)
    k = words(older)
    empty += not k
    check(not (set(k) & seen), f"page {pages + 1}: {len(k)} more, none twice") if set(k) & seen else None
    seen.update(k)
    pages += 1
check(pages and not empty and start == 0, f"each brings some, until the start ({pages} pages, {empty} empty)")
check(all({f"h{i}", f"a{i}"} <= seen for i in range(40)), "all of it was there")

print("it ends")
with open(f, "a") as fh:
    fh.write(said("Built, all of it." + goal, hold + 3800, "p-end"))
state("idle")
items, mode = conv.poll()
got = words(items)
check(mode is True and got[-1] == "p-end" and conv.offset == f.stat().st_size, f"with something to say: its latest page, at once ({got[-2:]})")
check(len(json.dumps(items)) < 14_000_000, "not all 12 MB as one addition")
seen, start = set(got), conv.start
while start > 0:
    older, start = am.app_earlier(s, start)
    seen.update(words(older))
check({"p0", "late", "p-half", "p-end"} <= seen, "and the rest of it is up there, what was written late too")

print("a night of quiet turns, and one long one, behind what's shown")
spans, night, t = [], [], hold + 4000
for n in range(150):
    night.append(user("Check the inbox", t + 0.1, f"q{n}") + step(t + 1, f"q{n}-s", 20_000) + said("NO_REPLY", t + 3, f"q{n}-e"))
    spans.append((t, t + 3.5))
    t += 5
long = t
night.append(user("Look at all of it", t + 0.1, "z0") + "".join(step(t + 2 + i * 10, f"z{i}", 30_000) for i in range(300)) + said("NO_REPLY", t + 3100, "z-e"))
spans.append((t, t + 3101))
late = said("Shown, and written after a quiet turn began", long - 30, "late2")
with open(f, "w") as fh:
    fh.write(head + "".join(night[:-1]) + night[-1].replace("\n", "\n" + late, 1))
quiet(spans)
forget()
conv = am.AppConversation(s)
(items, mode), parsed = cost(conv.poll)
got = words(items)
check(got[-1] == "late2" and "a39" in got, f"it opens on the last things you'd read ({got[-3:]})")
check(not any(k[0] in "qz" for k in got), "none of the quiet ones")
check(parsed < 3_000_000, f"passed over unparsed ({parsed / 1e6:.1f} MB of {f.stat().st_size / 1e6:.0f})")
older, start = am.app_earlier(s, f.stat().st_size)
check(words(older), "Show earlier messages from the very end: some, too")

print("a step bigger than a page, and a line still being written")
quiet([])
with open(f, "w") as fh:
    fh.write(head + user("Draw it", hold, "d0") + step(hold + 1, "pic", 3_000_000) + said("Drawn.", hold + 5, "d1"))
forget()
conv = am.AppConversation(s)
items, mode = conv.poll()
got = words(items)
check(got[-2:] == ["d0", "d1"] and len(items) >= am.PAGE_ITEMS, f"a picture's 3 MB doesn't leave the page near empty ({len(items)} items)")
whole = conv.offset
half = said("Half of it", hold + 9, "d2")
with open(f, "a") as fh:
    fh.write(half[:60])
fresh = am.AppConversation(s)
check(words(fresh.poll()[0])[-1] == "d1" and fresh.offset == whole, "a line half written waits")
with open(f, "a") as fh:
    fh.write(half[60:])
check(words(fresh.poll()[0]) == ["d2"] and words(conv.poll()[0]) == ["d2"], "and comes once it's whole")

print(f"\n{len(failed)} failed" if failed else "\nAll held-turn checks passed.")
sys.exit(1 if failed else 0)
