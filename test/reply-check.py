# The blocks' catalog on the server, without a browser: the guidance Claude
# gets is made from it (every block it has, with its example, each example
# passing the check); a reply's blocks are read and checked (what can't be
# drawn, said so Claude can fix it); when a turn ends, the Stop hook sends a
# reply back to be written again, or asks for its goal block alone, or lets
# it be; the reply sent back isn't shown once it's written again (read as it
# grows, as the app's stream reads it: withdrawn just before the new one; in
# the list's preview line and the search too), nor the hook's words, and
# they aren't something you said; never written again, it stays; a reply
# that's only its goal block doesn't hide the questions of the one before
# it from Today. (test/reply-rewrite-view.js: the same in a browser.)
#
#   python3 test/reply-check.py         exits 0 when every check passed

import importlib.machinery, importlib.util, json, os, sys, tempfile
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import homes      # (test/homes.py: its home gone with it, however it ends)
home = homes.home("reply-check")
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config")
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", str(Path(__file__).resolve().parent.parent / "bin/amarchy"))
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)

failed = []
def check(ok, what):
    print(f"  {'ok  ' if ok else 'FAIL'} {what}")
    if not ok:
        failed.append(what)

# The guidance, made from the catalog.
cat = am.block_catalog()["blocks"]
kinds = [b["kind"] for b in cat]
check({"whatsapp", "email", "slack", "sms", "command", "link", "event", "todos", "fields", "chart", "contact", "place", "session", "file",
       "xpost", "brief", "actions", "choices", "goal"} == set(kinds), f"the catalog's blocks ({kinds})")
check(all(f"```{b['kind']}" in am.REPLY_FORMAT for b in cat if not b.get("old")) and "```actions" not in am.REPLY_FORMAT, "the guidance shows every block it asks for")
check(all(b["rule"] in am.REPLY_FORMAT for b in cat if b.get("rule")), "and every block's rule")
check(am.REPLY_FORMAT.startswith("amarchy shows"), "it starts as a Claude's format is recognized by (claude_format_version)")
for b in cat:
    ex = b["example"]
    text = f"```{b['kind']} {ex['attrs']}\n{ex.get('body') or 'the message'}\n```"
    issues = am.block_issues(am.reply_blocks(text)[0], lambda sid: True)
    check(not issues, f"the {b['kind']} example passes its own check {issues or ''}")

# A reply's blocks read and checked.
reply = '''Done, here's all of it.

```whatsapp to="Felipe" phone="+57 300 111 2233" colour="red"
Hola
```

```event title="Panel" when="tomorrow at 3"
```

```choices question=“Ship?”
- Yes
```

```chart type="pie" title="Load"
| Day | A | B |
|---|---|---|
| Mon | 1,200 | 2 |
| Tue | $3.5 | 40% |
```

```fields title="Number"
Number: +1 628 296 2190
oops
```

```session id="nope-nope"
```

```link
javascript:alert(1)
```

```js
```goal not a block, code
```
'''
blocks = am.reply_blocks(reply)
check([b["kind"] for b in blocks] == ["whatsapp", "event", "choices", "chart", "fields", "session", "link"], f"its blocks, in order, code skipped ({[b['kind'] for b in blocks]})")
chart = blocks[3]
check(chart["series"] == ["A", "B"] and chart["points"] == [{"label": "Mon", "values": [1200.0, 2.0]}, {"label": "Tue", "values": [3.5, 40.0]}],
      f"a chart's table: series and numbers ($, %, commas) ({chart['points']})")
issues, has_goal = am.reply_issues(reply, lambda sid: sid != "nope-nope")
text = "\n".join(issues)
for what, needle in [("an attribute it doesn't take", "takes no 'colour'"), ("a date that isn't one", "'tomorrow at 3' isn't a date and time"),
                     ("curly quotes", "isn't key=\"value\""), ("a question with no question", "needs question="),
                     ("a chart type it doesn't draw", "type is 'pie'"), ("a line that isn't a field", "'oops'"),
                     ("a chat that isn't there", "'nope-nope' isn't a chat's id"), ("an address not to open", "isn't one to open")]:
    check(needle in text, f"said: {what}")
check(not has_goal, "no goal block: the one in code doesn't count")
ok, goal = am.reply_issues('All good.\n\n```todos title="Open"\n- [ ] One (today)\n```\n\n```goal state="done"\nShip it\n```')
check(ok == [] and goal, f"a good reply: nothing to fix ({ok})")
check(am.reply_issues("```chart title=\"x\"\nMon: 1\n```\n```goal state=\"done\"\nx\n```")[0] == ["The chart block needs at least 2 values to chart."], "a chart needs two values")
check(am.reply_issues("```choices question=\"Q?\"\n- a\n- b\n- c\n- d\n- e\n```")[0] == ["The choices block has 5 options: at most 4 (one question per block)."], "at most 4 options")
check(am.reply_issues("```event title=\"x\" when=\"2026-10-29T15:40:00-05:00\" end=\"2026-10-29T14:00:00-05:00\"\n```")[0] == ["The event block ends before it starts."], "an event ending before it starts")
check(am.reply_issues("```whatsapp\nhola")[0] == ["The whatsapp block isn't closed with ```."], "a block not closed")

# A post for X (xpost): its handle, its pictures here (only pictures and
# videos, in your home or /tmp, at most 4), a reply's or quote's address on X,
# its text or a picture.
media = Path(home) / "media"
media.mkdir()
(media / "a.png").write_bytes(b"\x89PNG\r\n\x1a\n" + b"\0" * 32)
(media / "b.jpg").write_bytes(b"\xff\xd8\xff\xe0" + b"\0" * 32)
(media / "clip.mp4").write_bytes(b"\0\0\0\x20ftypisom" + b"\0" * 32)
(media / "song.m4a").write_bytes(b"\0\0\0\x20ftypM4A " + b"\0" * 32)
(media / "notes.txt").write_text("hola")
xp = lambda attrs, body="Hola": "\n".join(am.reply_issues(f"```xpost {attrs}\n{body}\n```")[0])
check(xp(f'handle="ja818_" name="Julian" avatar="{media}/b.jpg" media="{media}/a.png, ~/media/clip.mp4" reply_to="https://x.com/vercel/status/1628832338187636740" id="fs-007"') == "",
      "a post with its avatar, a picture and a video here, a reply's address: nothing to fix")
check(xp('handle="@ja818_" media="https://pbs.twimg.com/media/x.jpg" quote="https://twitter.com/i/web/status/123456"', "") == "",
      "@ or not; a picture on the web (https); a quote of x.com/i/web/status; no text with a picture")
check("isn't an X handle" in xp('handle="Julian Arango"') and "needs handle=" in xp('name="x"'), "a handle, as X has them, and always one")
check("isn't a post's address on X" in xp('handle="a" reply_to="https://example.com/status/1"') and "isn't a post's address on X" in xp('handle="a" quote="1628832338187636740"'),
      "a reply or a quote: an x.com status address")
check("isn't a file here" in xp(f'handle="a" media="{media}/gone.png"'), "a picture that isn't there")
check("isn't a picture or a video" in xp(f'handle="a" media="{media}/notes.txt"') and "isn't a picture or a video" in xp(f'handle="a" media="{media}/song.m4a"'),
      "a file that isn't a picture or a video (by what it starts with), sound only included")
check("isn't in your home folder or /tmp" in xp('handle="a" avatar="/etc/hostname"'), "nothing outside your home or /tmp")
check("isn't https" in xp('handle="a" avatar="http://example.com/a.png"') and "isn't a path on this machine" in xp('handle="a" avatar="ftp://x/a.png"'),
      "a picture on the web only by https")
check("has 5 in media: at most 4" in xp(f'handle="a" media="{media}/a.png,{media}/a.png,{media}/a.png,{media}/a.png,{media}/a.png"'), "at most 4 pictures")
check("needs its text or media" in xp('handle="a"', ""), "its text, or a picture")
check(am.media_type(b"\x89PNG\r\n\x1a\n") == "image/png" and am.media_type(b"GIF89a") == "image/gif" and am.media_type(b"RIFF\0\0\0\0WEBPVP8 ") == "image/webp"
      and am.media_type(b"\0\0\0\x14ftypqt  ") == "video/quicktime" and am.media_type(b"\x1a\x45\xdf\xa3") == "video/webm" and am.media_type(b"%PDF-1.7") is None,
      "pictures and videos known by their first bytes")
# A picture from the web: only https, only from a public address; one kept here is shown without fetching it again.
check(am.media_fetch("http://example.com/a.png") == (None, "only https"), "fetched only by https")
check(am.media_fetch("https://127.0.0.1/a.png") == (None, "not a public address") and am.media_fetch("https://localhost/a.png")[0] is None
      and am.media_fetch("https://10.1.2.3/a.png")[0] is None and am.media_fetch("https://100.89.29.4/a.png")[0] is None and am.media_fetch("https://[::1]/a.png")[0] is None,
      "never from this machine, its network or the tailnet")
kept_url = "https://pbs.twimg.com/profile_images/1/me_400x400.jpg"
am.MEDIA_CACHE.mkdir(parents=True, exist_ok=True)
(am.MEDIA_CACHE / am.hashlib.sha1(kept_url.encode()).hexdigest()).write_bytes(b"\xff\xd8\xff\xe0" + b"\0" * 32)
found, kind = am.media_fetch(kept_url)
check(found is not None and kind == "image/jpeg", f"a picture fetched before: kept a day, shown at once ({kind})")

# A reply's shape: a long one opens with its outcome and its brief, then what
# they need to do, then every idea under a heading; a short one is let be.
GOAL = '\n\n```goal state="done"\nX\n```'
BRIEF = '\n\n```brief\nChecked: Both view tests pass\nOpen: Algolia isn\'t wired\nYou: Say whether to ship it\n```'
ACTS = '\n\n```choices question="Ship it?"\n- Ship it\n- Not yet\n```\n\n```link label="PR"\nhttps://github.com/x/1\n```'
words = lambda n: " ".join(["word"] * n) + "."
shape = lambda text: "\n".join(am.reply_issues(text + GOAL)[0])
check(shape("Done, it works. " + words(60)) == "", "a short reply: no sections, no brief asked")
check(shape("Done, it works. " + words(60) + '\n\n```choices question="Ship it?"\n- Ship it\n- Not yet\n```') == "", "a short reply's question, at its end")
wall = shape("Done. " + words(100))
check("in one piece" in wall and "brief block" in wall, f"a long reply in one piece: sections and a brief asked ({wall[:60]})")
body = "\n\n## It filters as you type\n\n" + words(70) + "\n\n## Tests pass on phone and wide\n\n- " + words(50) + "\n\n## Sources\n\n- [a](https://a.b)"
good = "Done, it works." + BRIEF + ACTS + body
check(shape(good) == "", f"the outcome and its brief, what to tap, its sections: nothing to fix ({shape(good)})")
check(shape("Done, it works." + BRIEF + body) == "", "nothing to tap: the brief, then the sections")
check("no brief block" in shape("Done, it works." + body), "sections but no brief: asked for it")
check("no opening sentence" in shape(BRIEF.strip() + body), "a brief with no opening before it: asked for it")
lead = shape(words(60) + BRIEF + "\n\n## One\n\n" + words(40))
check("60 words come before your first" in lead, f"a long opening: said ({lead[:50]})")
long = shape("Done." + BRIEF + "\n\n## One point\n\n" + words(130))
check('The section "One point" is 130 words' in long, f"a section that runs on: said ({long[:50]})")
check("characters: at most 70" in shape("Done." + BRIEF + "\n\n## " + "A heading that goes on and on " * 4 + "\n\nShort."), "a heading that isn't a few words: said")
late = shape("Done, it works." + body + BRIEF + ACTS)
check(all(f"Your {k} block comes after" in late for k in ("brief", "choices")) and "link" not in late, f"the brief or a question after a heading: said ({late[:60]})")
table = "Done.\n\n## Numbers\n\n" + "\n".join(["| a b c d e f g h | 1 |"] * 40) + "\n\n```js\n" + words(300) + "\n```\n\n```whatsapp to=\"A\"\n" + words(300) + "\n```"
check(shape(table) == "", f"a table, code and a draft aren't prose: not counted ({shape(table)[:60]})")
check(shape("Done.\n\n```js\n## not a heading\n" + words(10) + "\n```") == "" and am.reply_outline("```js\n## x\n```")["sections"] == [], "a heading in code isn't one")
o = am.reply_outline(good)
check([s["title"] for s in o["sections"]] == ["It filters as you type", "Tests pass on phone and wide", "Sources"] and o["lead"] == 3 and o["brief"] == 3 and not o["late"], f"its outline ({o})")
brief = lambda body: "\n".join(am.reply_issues(f"```brief\n{body}\n```")[0])
check(brief("You: Nothing") == "" and brief("Checked: y\nOpen: z\nNext: w\nYou: Tap Ship") == "" and brief("Done: x\nYou: Nothing") == "", "a brief's rows (an older one's too)")
check('needs its "You: ..." row' in brief("Checked: x"), "a brief without You: said")
check("takes no 'Summary' row (its rows: Checked, Open, Next, You)" in brief("Summary: x\nYou: x"), f"a row it doesn't take: said ({brief('Summary: x')})")
check("over 200 characters" in brief("Checked: " + words(60) + "\nYou: Nothing"), "a row that runs on: said")
check("aren't \"Label: value\"" in brief("You: x\n- and more"), "a line that isn't a row: said")
check("is empty" in brief(""), "an empty brief: said")
acts = am.reply_blocks("```actions\n- Open the PR (today)\n- [x] Pay\n```")[0]
check(acts["items"] == [{"text": "Open the PR", "due": "today", "done": False}, {"text": "Pay", "due": "", "done": True}] and am.reply_issues("```actions\n```")[0] == ["The actions block is empty."],
      f"an older reply's actions block is still read ({acts['items']})")

# When a turn ends: sent back, asked for its goal, or let be.
def turn(*records):
    f = Path(home) / f"t{len(os.listdir(home))}.jsonl"
    f.write_text("\n".join(json.dumps(r) for r in records) + "\n")
    return str(f)
you = {"type": "user", "message": {"role": "user", "content": "Do it"}}
step = {"type": "assistant", "message": {"content": [{"type": "text", "text": "Looking."}, {"type": "tool_use", "id": "t1", "name": "Bash", "input": {}}]}}
result = {"type": "user", "message": {"content": [{"type": "tool_result", "tool_use_id": "t1", "content": "ok"}]}}
said = lambda t: {"type": "assistant", "message": {"content": [{"type": "text", "text": t}]}}
bad = 'Done.\n\n```event title="x" when="soon"\n```\n\n```goal state="done"\nX\n```'
ask = am.reply_fix({"transcript_path": turn(you, step, result, said(bad))})
check(ask and ask.startswith(am.FIX_MARK) and "'soon' isn't a date and time" in ask and "Looking." not in ask, f"a broken block: the reply sent back, with what's wrong ({ask and ask[:90]})")
check(am.turn_reply(turn(you, step, result, said("Part one."), said(bad))) == "Part one.\n\n" + bad, "the reply is all its words after the last step")
check(am.reply_fix({"transcript_path": turn(you, said("Done."))}) == am.GOAL_ASK, "no goal block: asked for it alone")
check(am.reply_fix({"last_assistant_message": 'Done.\n\n```goal state="done"\nX\n```'}) is None, "a good reply: let be")
check(am.reply_fix({"transcript_path": turn(you, step)}) is None, "a turn that ended without words: let be")
ask = am.reply_fix({"last_assistant_message": "Done. " + words(100) + GOAL})
check(ask and ask.startswith(am.FIX_MARK) and "in one piece" in ask, f"a wall of text: sent back ({ask and ask[:70]})")
old_fb = {"type": "user", "isMeta": True, "message": {"role": "user", "content": f"{am.HOOK_FEEDBACK}\namarchy: some blocks in your reply can't be drawn, so their buttons won't work:\n- x"}}
check(am.fix_feedback(old_fb) and am.user_item(old_fb["message"]["content"]) is None, "what the hook said before is still known as its own")

# The reply sent back isn't shown, nor the hook's words, and they aren't yours.
ask = am.reply_fix({"transcript_path": turn(you, step, result, said(bad))})
feedback = {"type": "user", "uuid": "f", "isMeta": True, "message": {"role": "user", "content": f"{am.HOOK_FEEDBACK}\n{ask}"}}
fixed = said('Done.\n\n```event title="x" when="2026-10-29T15:40:00-05:00"\n```\n\n```goal state="done"\nX\n```')
items = am.app_items([you, step, result, said("Part one."), said(bad), feedback, fixed], {"id": "x", "path": home})
shown = [(i["kind"], i.get("text", "")[:9], bool(i.get("aside"))) for i in items if i["kind"] in ("user", "claude", "note")]
check(shown == [("user", "Do it", False), ("claude", "Looking.", False), ("claude", "Part one.", True), ("claude", "Done.\n\n``", True),
                ("claude", "Done.\n\n``", False)], f"the words sent back aside, the hook's not shown, the new reply is ({shown})")
check(not am.human_turn(feedback) and not am.human_message(feedback["message"]["content"]), "the hook's words aren't something you said")
goal_fb = {"type": "user", "isMeta": True, "message": {"role": "user", "content": f"{am.HOOK_FEEDBACK}\n{am.GOAL_ASK}"}}
items = am.app_items([you, said("Done, ship it?"), goal_fb, said('```goal state="waiting"\nShip\n```')], {"id": "x", "path": home})
check([i.get("aside", False) for i in items if i["kind"] == "claude"] == [False, False] and not any(i["kind"] == "user" and "Stop hook" in i["text"] for i in items),
      "asked for its goal alone: the reply stays, the hook's words don't show")
other = am.user_item(f"{am.HOOK_FEEDBACK}\nlint failed")
check(other == {"kind": "note", "text": f"{am.HOOK_FEEDBACK}\nlint failed"}, "another hook's words: a quiet line")

# Read as it grows (AppConversation: the app's stream), the reply sent back
# is said so ("sentback"), and withdrawn just before the one written again:
# the app shows only that one. Never written again (the turn stopped, a
# message of yours next): it stays. The list's preview line and the search
# have the one written again.
import uuid
def rec(r):
    return {**r, "uuid": str(uuid.uuid4()), "timestamp": "2026-12-03T13:47:30.000Z"}
f = Path(home) / "growing.jsonl"
f.write_text("")
s = {"id": "x", "path": home}
saved = (am.transcript, am.turns_hidden, am.sent_by_read)
am.transcript, am.turns_hidden, am.sent_by_read = (lambda _s: f), (lambda _s: ([], None)), (lambda _sid: [])
try:
    conv = am.AppConversation(s)
    def grow(*records):
        with open(f, "a") as fh:
            for r in records:
                fh.write(json.dumps(r) + "\n")
        return conv.poll()[0]
    grow()
    first = rec(said("Keep UTM. 🤘\n---\nLONG " + words(70)))
    got = grow(rec(you), first)
    check([i.get("aside", False) for i in got if i["kind"] == "claude"] == [False], "the reply, as it lands: shown")
    fb = rec({**feedback, "message": {"role": "user", "content": f"{am.HOOK_FEEDBACK}\n{am.FIX_ASK.format(issues='- 69 words')}"}})
    got = grow(fb, rec({"type": "system", "subtype": "stop_hook_summary"}))
    check([(i["kind"], i["keys"]) for i in got] == [("sentback", [f"{first['uuid']}:0"])], f"sent back: said so, its keys ({got})")
    again = rec(said("Keep UTM. 🤘\n---\nShort now."))
    got = grow(rec({"type": "assistant", "message": {"content": [{"type": "thinking", "thinking": ""}]}}), again)
    check([(i["kind"], i.get("keys")) for i in got] == [("withdrawn", [f"{first['uuid']}:0"]), ("claude", None)], f"written again: the old one withdrawn, then the new one ({got})")
    whole = [i for i in am.app_items(am.read_records(f, 0, f.stat().st_size), s) if i["kind"] == "claude"]
    check([(i["text"][:9], bool(i.get("aside"))) for i in whole] == [("Keep UTM.", True), ("Keep UTM.", False)]
          and not any(i["kind"] in am.APP_MARKS for i in am.app_items(am.read_records(f, 0, f.stat().st_size), s)),
          "read whole (a reload, the API's earlier): the old one aside, no marks")
    check(am.last_words(s)["said"] == "Keep UTM. 🤘 --- Short now." and am.last_words(s, deep=True)["said"] == "Short now.",
          f"the list's preview line: the new one's ({am.last_words(s, deep=True)['said']})")
    check(not any("LONG" in t for _, _, t, _ in am.said_in(s)) and sum("Short now" in t for _, _, t, _ in am.said_in(s)) == 1, "the search: the new one, once")
    # Never written again: a message of yours next. It stays.
    kept = rec(said("KEPT " + words(70)))
    grow(rec({**you, "message": {"role": "user", "content": "And the mouse?"}}), kept, rec(fb))
    got = grow(rec({"type": "user", "message": {"role": "user", "content": [{"type": "text", "text": "[Request interrupted by user]"}]}}),
               rec({**you, "message": {"role": "user", "content": "Ok, thanks"}}), rec(said("Anytime.")))
    check(not any(i["kind"] in am.APP_MARKS for i in got), f"never written again, your message next: nothing withdrawn ({[i['kind'] for i in got]})")
    whole = [i for i in am.app_items(am.read_records(f, 0, f.stat().st_size), s) if i["kind"] == "claude"]
    check([bool(i.get("aside")) for i in whole if i["text"].startswith("KEPT")] == [False], "and read whole: it stays")
    check(sum(t.startswith("KEPT") for _, _, t, _ in am.said_in(s)) == 1, "the search has it, once")
    fresh = am.AppConversation(s)
    got = fresh.poll()[0]
    check(not any(i["kind"] == "sentback" for i in got), "read from scratch (a stream again): no sentback once a message of yours settled it")
    # Show earlier messages: a page as small as the rewrite alone still starts at its turn.
    end = f.read_bytes().index(b'"KEPT ')
    end = f.read_bytes().rindex(b"\n", 0, end) + 1      # (the turn after the first: its message, a line before)
    end = f.read_bytes().rindex(b"\n", 0, end - 1) + 1
    chunk, am.APP_CHUNK = am.APP_CHUNK, len(json.dumps(again)) + 10
    try:
        items, start = am.app_earlier(s, end)
    finally:
        am.APP_CHUNK = chunk
    claude = [(i["text"][:9], bool(i.get("aside"))) for i in items if i["kind"] == "claude"]
    check(start == 0 and claude == [("Keep UTM.", True), ("Keep UTM.", False)], f"Show earlier messages: whole turns, the old one aside there too ({start}, {claude})")
finally:
    am.transcript, am.turns_hidden, am.sent_by_read = saved

# Today: a reply that's only its goal block keeps the one before it's questions.
q = 'Ready.\n\n```choices question="Ship it?"\n- Ship it\n- Not yet\n```'
s = {"id": "x", "path": home}
f = turn(you, said(q), goal_fb, said('```goal state="waiting"\nShip\n```'))
orig = am.transcript
am.transcript = lambda _s: Path(f)
try:
    r = am.chat_reply(s)
finally:
    am.transcript = orig
check(r["goal"] == "Ship" and r["state"] == "waiting" and r["asks"] and r["asks"][0]["question"] == "Ship it?", f"Today: its goal, and the question before it ({r.get('asks')})")
check(am.reply_choices(q) == [{"question": "Ship it?", "options": [{"label": "Ship it", "send": "Ship it"}, {"label": "Not yet", "send": "Not yet"}]}], "choices read by the catalog's parser")
check(am.reply_links('```link label="PR"\nhttps://github.com/x/1\n```') == [{"label": "PR", "url": "https://github.com/x/1"}], "links too")

print("\nAll passed." if not failed else f"\n{len(failed)} failed:\n  " + "\n  ".join(failed))
raise SystemExit(1 if failed else 0)
