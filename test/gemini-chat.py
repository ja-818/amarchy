# A chat on Gemini: its broker (GeminiAgent, `amarchy agent <id>` for a chat
# whose harness is gemini) drives the Antigravity CLI over ACP, and the chat
# reads as any other: the same live state (its questions, permissions and
# plans waiting on you), the same transcript (Claude Code's format, agy's
# tools named as Claude's), the same status. Run against test/fake-agy (ACP
# as agy 1.5.24 speaks it, answers scripted), the broker as amarchy runs it:
# a process of its own, talked to on its socket.
#
#   python3 test/gemini-chat.py         exits 0 when every check passed

import importlib.machinery, importlib.util, json, os, shutil, subprocess, sys, time
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import homes      # (test/homes.py: its home gone with it, however it ends)
home = homes.home("gemini-chat")
here = Path(__file__).resolve().parent
fake = here / "fake-agy"
bindir = Path(home) / "bin"
bindir.mkdir()
(bindir / "claude").write_text("#!/bin/sh\nexit 1\n")     # (no Claude to name the chat: agy's name is the fallback)
(bindir / "claude").chmod(0o755)
log = Path(home) / "agy.log"
env = {**os.environ, "HOME": home, "XDG_STATE_HOME": home + "/state", "XDG_CONFIG_HOME": home + "/config",
       "AMARCHY_AGY": str(fake), "FAKE_AGY_LOG": str(log), "PATH": f"{bindir}:{os.environ['PATH']}",
       "AMARCHY_TMUX": "amarchy-test-gemini",
       "AMARCHY_CLAUDE_ARGS": "--permission-mode default"}      # (asks, as agy does: "Don't ask" below)
for k in ("AMARCHY_SESSION", "AMARCHY", "CLAUDECODE"):
    env.pop(k, None)
os.environ.update({k: env[k] for k in ("HOME", "XDG_STATE_HOME", "XDG_CONFIG_HOME", "AMARCHY_AGY", "PATH", "AMARCHY_TMUX")})
os.environ.pop("AMARCHY_SESSION", None)
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", str(here.parent / "bin/amarchy"))
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)

failed = []
def check(ok, what):
    print(f"  {'ok  ' if ok else 'FAIL'} {what}")
    if not ok:
        failed.append(what)


def until(cond, secs=15, what=""):
    end = time.time() + secs
    while time.time() < end:
        try:
            v = cond()
        except Exception:
            v = None
        if v:
            return v
        time.sleep(0.05)
    return None


sid = "proj-gem"
wt = Path(home) / "wt"
wt.mkdir()
for d in (am.SESSIONS, am.STATUS):
    d.mkdir(parents=True, exist_ok=True)
record = {"id": sid, "repo": "proj", "name": "gem", "branch": "gem", "base": "main", "path": str(wt), "engine": "chat",
          "harness": "gemini", "created": int(time.time()) - 5}
(am.SESSIONS / f"{sid}.json").write_text(json.dumps(record))
am.agent_remember(sid, model="gemini-4-neon", effort="high")
secret = am.SECRETS / "proj" / "TOKEN"
env["FAKE_AGY_SECRET"] = str(secret)
s = am.session(sid)
check(am.harness(s) == "gemini" and am.agent_class(s) is am.GeminiAgent, "a chat made with a Gemini model runs on GeminiAgent")
check(am.gemini_model("gemini-4-neon") and not am.gemini_model("opus"), "Gemini models are told from Claude's")

broker = None
def start():
    global broker
    out = open(Path(home) / "pane.txt", "a")
    broker = subprocess.Popen([str(here.parent / "bin/amarchy"), "agent", sid], env=env, stdin=subprocess.DEVNULL,
                              stdout=out, stderr=subprocess.STDOUT, cwd=str(wt))
    return until(lambda: am.agent_up(sid) and am.agent_live(sid).get("state") == "idle" and am.agent_live(sid).get("model"), 20)


def stop():
    try:
        am.agent_call(sid, {"op": "stop"}, timeout=5)
    except OSError:
        pass
    try:
        broker.wait(15)
    except subprocess.TimeoutExpired:
        broker.kill()


def call(r, timeout=20):
    return am.agent_call(sid, r, timeout=timeout)


def live():
    return am.agent_live(sid)


def status():
    return (am.STATUS / sid).read_text().strip() if (am.STATUS / sid).exists() else ""


def records():
    f = am.transcript(am.session(sid))
    return [json.loads(l) for l in f.read_text().splitlines()] if f else []


def items():
    return am.app_items(records(), am.session(sid), hidden=[])


def sent():
    return [json.loads(l) for l in log.read_text().splitlines()] if log.exists() else []


def prompts():
    return [" ".join(b.get("text", "") for b in e["params"]["prompt"] if b.get("type") == "text")
            for e in sent() if e.get("method") == "session/prompt"]


def idle():
    return live().get("state") == "idle" and status() == "idle"


try:
    print("start")
    check(start(), "the broker starts agy, and is idle on the chat's model")
    lv = live()
    check(lv.get("model") == "gemini-4-neon", f"on the model chosen for the chat (agy starts on its own): {lv.get('model')}")
    check(lv.get("effort") == "high", f"at the thinking level chosen: {lv.get('effort')}")
    conv = am.conversation_id(sid)
    check(len(conv) == 36, "agy's conversation is the chat's conversation")
    told = json.loads((am.claude_dir(sid) / "gemini.json").read_text())
    check([m["value"] for m in told["models"]][:1] == ["gemini-4-neon"] and told.get("harness") == "gemini",
          "its models are kept for the composer (gemini.json, never Claude's agent.json)")
    check(not (am.claude_dir(sid) / "agent.json").exists(), "Claude's lists don't see it")
    new = next(e for e in sent() if e.get("method") == "session/new")
    system = ((new["params"].get("_meta") or {}).get("antigravity") or {}).get("systemPrompt", {}).get("append", "")
    check("amarchy shows" in system and "on Gemini" in system and "amarchy send" in system,
          "agy is given the reply format and where it runs, as its system prompt")
    info = am.composer_info(am.session(sid))
    check(info.get("harness") == "gemini" and all(am.gemini_model(m["value"]) for m in info["models"]),
          "the composer offers Gemini models only")

    print("a message")
    r = call({"op": "send", "content": "hello there"})
    check(r.get("ok"), "a message goes in")
    check(until(lambda: any(i["kind"] == "claude" and "Echo: hello there" in i["text"] for i in items())),
          "agy's reply is in the chat (the transcript, as Claude Code's)")
    check(until(idle), "idle once its turn ends")
    its = items()
    check([i["kind"] for i in its if i["kind"] in ("user", "claude")][:2] == ["user", "claude"], "you, then Gemini")
    check(am.session(sid) and (am.claude_dir(sid) / "stream.jsonl").exists() and not am.turn_cut(sid),
          "the turn reads as ended (not cut off)")

    print("an edit it asks for")
    call({"op": "send", "content": "edit notes"})
    p = until(lambda: (live().get("pending") or [None])[0])
    check(p and p["tool"] == "Edit" and p["input"].get("file_path", "").endswith("notes.txt"),
          f"its permission waits on you, as Claude's Edit: {p and p['tool']}")
    check(until(lambda: status() == "waiting"), "the chat waits on you")
    check(p and p.get("suggestions") and p["suggestions"][0].get("mode") == "acceptEdits", "Always: accept edits")
    r = call({"op": "answer", "request_id": p["request_id"], "choice": "allow"})
    check(r.get("ok"), "allowed")
    check(until(lambda: any(i["kind"] == "claude" and i["text"].startswith("Done.") for i in items())), "it goes on")
    res = next((i for i in items() if i["kind"] == "result" and i.get("diff")), None)
    check(res and res["diff"][0]["add"] == 1 and res["diff"][0]["del"] == 1, "its edit's diff shows (structuredPatch)")
    tool = next((i for i in items() if i["kind"] == "tool" and i["name"] == "Edit"), None)
    check(tool and tool["input"].get("old_string") == "beta", "the step reads as an Edit")
    check(until(idle), "idle again")

    print("always allow a command")
    call({"op": "send", "content": "run ls -la"})
    p = until(lambda: (live().get("pending") or [None])[0])
    check(p and p["tool"] == "Bash" and p["input"].get("command") == "ls -la", "a command asks, as Bash")
    r = call({"op": "answer", "request_id": p["request_id"], "choice": "always"})
    check(r.get("ok"), "always allowed")
    check(until(idle), "done")
    call({"op": "send", "content": "run ls -la"})
    check(until(lambda: prompts().count("run ls -la") == 2) and until(idle) and not live().get("pending"),
          "the same command again doesn't ask")

    print("a secret's folder")
    call({"op": "send", "content": "secret please"})
    check(until(lambda: any(i["kind"] == "claude" and "Not allowed." in i["text"] for i in items())) and not live().get("pending"),
          "reading the secrets' folder is refused without asking you")
    check(until(idle), "idle")

    print("its question")
    call({"op": "send", "content": "ask me something"})
    p = until(lambda: (live().get("pending") or [None])[0])
    check(p and p["tool"] == "AskUserQuestion" and p["input"]["questions"][0]["options"][1]["label"] == "Tabs",
          "agy's ask_question waits on you as Claude's question card")
    check(until(lambda: status() == "waiting"), "the chat waits on you")
    check(not any(i["kind"] == "claude" and "[1] Spaces" in i["text"] for i in items()),
          "agy's copy of the question in words isn't shown (the card is)")
    r = call({"op": "answer", "request_id": p["request_id"], "choice": "allow", "answers": {"Tabs or spaces?": "Tabs"}})
    check(r.get("ok"), "answered")
    check(until(lambda: any("My answers" in x and "Tabs" in x for x in prompts())), "agy hears the answer")
    res = next((i for i in items() if i["kind"] == "result" and i.get("answers")), None)
    check(res and res["answers"].get("Tabs or spaces?") == "Tabs", "the chat shows the answer, as Claude's")
    check(until(idle), "idle")

    print("its plan")
    r = call({"op": "control", "request": {"subtype": "set_permission_mode", "mode": "plan"}})
    check(r.get("ok") and until(lambda: live().get("permission_mode") == "plan"), "plan mode")
    call({"op": "send", "content": "plan it"})
    p = until(lambda: (live().get("pending") or [None])[0])
    check(p and p["tool"] == "ExitPlanMode" and "hello.py" in p["input"].get("plan", ""), "its plan waits on you as Claude's")
    r = call({"op": "answer", "request_id": p["request_id"], "choice": "allow", "mode": "acceptEdits"})
    check(r.get("ok"), "approved, accepting edits")
    check(until(lambda: live().get("permission_mode") == "acceptEdits"), "it goes on accepting edits")
    check(until(lambda: any("approve the plan" in x for x in prompts())), "agy hears it's approved")
    check(until(idle), "idle")

    print("the reply format")
    call({"op": "send", "content": "badformat"})
    check(until(lambda: any(x.startswith(am.HOOK_FEEDBACK) for x in prompts())), "a reply without its goal block goes back once")
    check(until(idle), "idle once it's written again")
    check(not any(i["kind"] == "user" and am.HOOK_FEEDBACK in i["text"] for i in items()), "the chat doesn't show it")

    feedback = sum(1 for x in prompts() if x.startswith(am.HOOK_FEEDBACK))
    call({"op": "send", "content": "stubborn reply"})
    check(until(idle) and until(lambda: sum(1 for x in prompts() if x.startswith(am.HOOK_FEEDBACK)) == feedback + 1),
          "a reply that's still wrong once sent back isn't sent back again")
    time.sleep(1)
    check(sum(1 for x in prompts() if x.startswith(am.HOOK_FEEDBACK)) == feedback + 1 and idle(), "and the chat is idle")

    print("Stop, and what waits")
    call({"op": "send", "content": "slow one"})
    check(until(lambda: live().get("activity")), "at work")
    r = call({"op": "send", "content": "after that"})
    check(r.get("queued"), "a message while it works waits")
    call({"op": "interrupt"})
    check(until(lambda: any(e.get("method") == "session/cancel" for e in sent())), "Stop cancels agy's turn")
    check(until(lambda: "after that" in prompts()), "what waited goes in once it stopped")
    check(until(idle), "idle")

    print("Stop while it asks")
    call({"op": "send", "content": "edit notes again"})
    p = until(lambda: (live().get("pending") or [None])[0])
    check(p and p["tool"] == "Edit", "it asks")
    call({"op": "interrupt"})
    check(until(lambda: not live().get("pending")), "Stop takes its card away (agy's request cancelled)")
    check(until(idle), "idle, not waiting on you")

    print("a picture")
    png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    call({"op": "attach", "images": [{"type": "image/png", "data": png}]})
    call({"op": "send", "content": "what is this"})
    check(until(lambda: any(i["kind"] == "claude" and "1 image(s) (image/png)" in i["text"] for i in items())),
          "a picture goes to agy as ACP's image")
    check(until(idle), "idle")

    print("asleep, and awake again")
    n = len(records())
    stop()
    check(live().get("state") == "exited", "its broker stopped")
    check(start(), "started again")
    check(am.conversation_id(sid) == conv and any(e.get("method") == "session/resume" for e in sent()),
          "the same conversation, picked up (session/resume)")
    check(live().get("permission_mode") == "acceptEdits", f"in the mode it was in: {live().get('permission_mode')}")
    call({"op": "send", "content": "still there?"})
    check(until(lambda: any(i["kind"] == "claude" and "still there?" in i["text"] for i in items())), "it goes on")
    rs = records()
    check(len(rs) > n and rs[n]["parentUuid"] == rs[n - 1]["uuid"], "the transcript goes on from where it was")
    check(until(idle), "idle")

    print("what was said in agy's own terminal")
    stop()
    db = Path(home) / ".gemini/antigravity-cli/conversations" / f"{conv}.db"
    convo = json.loads(db.read_text())
    convo += [{"user": "typed in the TUI"}, {"agent": "answered in the TUI"}]
    db.write_text(json.dumps(convo))
    later = time.time() + 30
    os.utime(db, (later, later))
    check(start(), "started again")
    check(any(e.get("method") == "session/load" for e in sent()), "a conversation that went on elsewhere is loaded")
    its = items()
    check(any(i["kind"] == "user" and i["text"] == "typed in the TUI" for i in its)
          and any(i["kind"] == "claude" and i["text"] == "answered in the TUI" for i in its),
          "what was said there is in the chat")
    check(sum(1 for i in its if i["kind"] == "user" and i["text"] == "hello there") == 1, "nothing said twice")

    print("agy's conversation gone (a chat moved here)")
    stop()
    db.unlink()
    check(start(), "started again")
    new_conv = am.conversation_id(sid)
    check(new_conv != conv, "a new conversation")
    its = items()
    check(any(i["kind"] == "user" and i["text"] == "hello there" for i in its), "the chat still shows what was said")
    call({"op": "send", "content": "where were we"})
    check(until(lambda: any("where were we" in x and "conversation so far" in x and "hello there" in x for x in prompts())),
          "agy goes on from the old conversation's words")
    check(until(idle), "idle")

    print("Don't ask, as your Claude chats")
    check(am.start_mode(["--dangerously-skip-permissions"]) == "bypassPermissions"
          and am.start_mode(["--permission-mode", "acceptEdits"]) == "acceptEdits"
          and am.start_mode(["--permission-mode=plan"]) == "plan" and am.start_mode(["--model", "opus"]) == "default",
          "a chat starts in the mode your claude arguments say")
    stop()
    chosen = json.loads((am.claude_dir(sid) / "chosen.json").read_text())
    chosen.pop("mode", None)
    (am.claude_dir(sid) / "chosen.json").write_text(json.dumps(chosen))
    env["AMARCHY_CLAUDE_ARGS"] = "--dangerously-skip-permissions"
    check(start(), "started again")
    check(live().get("permission_mode") == "bypassPermissions",
          f"with no mode chosen, Gemini starts in Don't ask when your Claude chats do: {live().get('permission_mode')}")
    check(am.composer_info(am.session(sid)).get("bypass") is True, "the composer offers Don't ask for a Gemini chat")
    asked = sum(1 for e in sent() if e.get("permission"))
    def says(start):
        return sum(1 for i in items() if i["kind"] == "claude" and i["text"].startswith(start))
    done = says("Done.")
    call({"op": "send", "content": "edit notes in bypass"})
    check(until(lambda: says("Done.") > done), "an edit goes through")
    check(not live().get("pending") and status() != "waiting", "without asking you")
    check([e.get("chosen") for e in sent() if e.get("permission")][asked:] == ["allow"], "agy was answered allow, by amarchy")
    check(until(idle), "idle")
    refused = says("Not allowed.")
    call({"op": "send", "content": "secret in bypass"})
    check(until(lambda: says("Not allowed.") > refused) and not live().get("pending"),
          "the secrets' folder is still refused in Don't ask")
    check(until(idle), "idle")

    print("Don't ask, picked while a card waits")
    r = call({"op": "control", "request": {"subtype": "set_permission_mode", "mode": "default"}})
    check(r.get("ok") and live().get("permission_mode") == "default", "back to asking")
    call({"op": "send", "content": "edit notes once more"})
    p = until(lambda: (live().get("pending") or [None])[0])
    check(p and p["tool"] == "Edit" and until(lambda: status() == "waiting"), "it asks")
    done = says("Done.") - 1
    r = call({"op": "control", "request": {"subtype": "set_permission_mode", "mode": "bypassPermissions"}})
    check(r.get("ok") and live().get("permission_mode") == "bypassPermissions", "Don't ask")
    check(until(lambda: not live().get("pending")), "the card waiting goes, answered")
    check(until(lambda: says("Done.") > done + 1), "and Gemini goes on")
    check(until(idle), "idle, not waiting on you")
    stop()
    env["AMARCHY_CLAUDE_ARGS"] = "--permission-mode default"
    check(start(), "started again, with claude arguments that ask")
    check(live().get("permission_mode") == "bypassPermissions", "the mode you picked stays (chosen.json), whatever they say")

    print("the app's state")
    view = am.gemini_state()
    check(view["installed"] and view["ready"], f"Gemini is ready here: {view}")
    check(any(m.get("value") == "gemini-4-neon" for m in am.gemini_models()), "the new chat's picker has Gemini's models")
finally:
    if broker and broker.poll() is None:
        stop()

print(f"\n{'all passed' if not failed else f'{len(failed)} failed'}")
if failed:
    print((Path(home) / "pane.txt").read_text()[-3000:] if (Path(home) / "pane.txt").exists() else "")
sys.exit(1 if failed else 0)
