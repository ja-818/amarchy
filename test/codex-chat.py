# A chat on Codex: its broker (CodexAgent, `amarchy agent <id>` for a chat
# whose harness is codex) drives OpenAI's Codex CLI over app-server v2, and the
# chat reads as any other: the same live state (questions, permissions and plans
# waiting on you), the same transcript (Claude Code's format), the same status.
# Run against test/fake-codex.
#
#   python3 test/codex-chat.py          exits 0 when every check passed

import importlib.machinery, importlib.util, json, os, subprocess, sys, time
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import homes
home = homes.home("codex-chat")
here = Path(__file__).resolve().parent
fake = here / "fake-codex"
bindir = Path(home) / "bin"
bindir.mkdir()
(bindir / "claude").write_text("#!/bin/sh\nexit 1\n")
(bindir / "claude").chmod(0o755)
log = Path(home) / "codex.log"
codex_home = Path(home) / "codex-home"
codex_home.mkdir()
env = {**os.environ, "HOME": home, "XDG_STATE_HOME": home + "/state", "XDG_CONFIG_HOME": home + "/config",
       "CODEX_HOME": str(codex_home), "AMARCHY_CODEX": str(fake), "FAKE_CODEX_LOG": str(log),
       "PATH": f"{bindir}:{os.environ['PATH']}", "AMARCHY_TMUX": "amarchy-test-codex",
       "AMARCHY_CLAUDE_ARGS": "--permission-mode default"}
for k in ("AMARCHY_SESSION", "AMARCHY", "CLAUDECODE"):
    env.pop(k, None)
os.environ.update({k: env[k] for k in ("HOME", "XDG_STATE_HOME", "XDG_CONFIG_HOME", "CODEX_HOME", "AMARCHY_CODEX", "PATH", "AMARCHY_TMUX")})
os.environ.pop("AMARCHY_SESSION", None)
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", str(here.parent / "bin/amarchy"))
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)

failed = []
def check(ok, what):
    print(f"  {'ok  ' if ok else 'FAIL'} {what}")
    if not ok:
        failed.append(what)


def until(cond, secs=15):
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


sid = "proj-cdx"
wt = Path(home) / "wt"
wt.mkdir()
for d in (am.SESSIONS, am.STATUS):
    d.mkdir(parents=True, exist_ok=True)
record = {"id": sid, "repo": "proj", "name": "cdx", "branch": "cdx", "base": "main", "path": str(wt), "engine": "chat",
          "harness": "codex", "created": int(time.time()) - 5}
(am.SESSIONS / f"{sid}.json").write_text(json.dumps(record))
am.agent_remember(sid, model="gpt-6.3-astra", effort="ultra")
secret = am.SECRETS / "proj" / "TOKEN"
env["FAKE_CODEX_SECRET"] = str(secret)
s = am.session(sid)

check(am.harness(s) == "codex" and am.agent_class(s) is am.CodexAgent, "a chat made with a Codex model runs on CodexAgent")
check(am.agent_word(s) == "Codex", "agent_word says Codex")
check(am.codex_model("gpt-6.3-astra") and am.codex_model("o3") and not am.codex_model("opus") and not am.codex_model("gemini-4-neon"),
      "Codex models are told from Claude's and Gemini's")
check(am.claude_effort("ultra") == "max" and am.claude_effort("persistent") == "max" and am.claude_effort("high") == "high",
      "Claude effort clamps Codex's ultra/persistent safely to max")

# `amarchy codex check` and `amarchy codex --json`
r = subprocess.run([str(here.parent / "bin/amarchy"), "codex", "check"], env=env, capture_output=True, text=True)
check(r.returncode == 0 and "GPT-6.3-Astra" in r.stdout, f"amarchy codex check lists GPT-6.3-Astra ({r.stdout.strip()})")
r2 = subprocess.run([str(here.parent / "bin/amarchy"), "codex", "--json"], env=env, capture_output=True, text=True)
st_json = json.loads(r2.stdout or "{}")
check(r2.returncode == 0 and st_json.get("ready") and st_json.get("openai") is True and "gpt-6.3-astra" in (st_json.get("models") or []),
      f"amarchy codex --json reports ready + OpenAI signed in + gpt-6.3-astra ({st_json})")
check((codex_home / "skills/amarchy/SKILL.md").exists(), "amarchy skill linked into CODEX_HOME/skills")

broker = None
def start(extra_env=None):
    global broker
    out = open(Path(home) / "pane.txt", "a")
    e = {**env, **(extra_env or {})}
    broker = subprocess.Popen([str(here.parent / "bin/amarchy"), "agent", sid], env=e, stdin=subprocess.DEVNULL,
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


def call(req, timeout=20):
    return am.agent_call(sid, req, timeout=timeout)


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


def idle():
    return until(lambda: live().get("state") == "idle" and not live().get("pending"), 20)


try:
    check(bool(start()), "CodexAgent starts, connects to app-server, and lands idle")
    lv = live()
    check(lv.get("model") == "gpt-6.3-astra" and lv.get("effort") == "ultra",
          f"restored model and ultra effort ({lv.get('model')} / {lv.get('effort')})")
    comp = am.composer_info(am.session(sid))
    check(comp.get("harness") == "codex" and comp.get("bypass") is True
          and any(m["value"] == "gpt-6.3-astra" and "ultra" in m.get("supportedEffortLevels", []) for m in comp.get("models", []))
          and any(c["name"] == "codex-review" for c in comp.get("commands", [])),
          "codex_composer returns codex harness, models with ultra/persistent, and skills")

    # 1. Normal turn: commentary, Read (auto-allowed!), TodoWrite, final answer, usage, fallback title
    call({"op": "send", "content": "Say hello and check README"})
    check(bool(idle()), "normal turn completes without asking for read-only command")
    its = items()
    check(any(x["kind"] == "tool" and x["name"] == "Read" for x in its), "read-only commandExecution recorded as Read")
    check(any(x["kind"] == "tool" and x["name"] == "TodoWrite" for x in its), "turn/plan/updated recorded as TodoWrite")
    check(any(x["kind"] == "claude" and "Handled on gpt-6.3-astra (ultra)" in x["text"] for x in its),
          "reply reflects model gpt-6.3-astra and ultra effort")
    check(live().get("context", {}).get("size") == 200000 and bool(live().get("rate_limits")),
          "context window and rate limits captured in live state")
    check(live().get("title") == "Codex test task", f"fallback title from thread/name/updated ({live().get('title')})")

    # 2. Command approval: Allow, Always allow, Deny with reason
    call({"op": "send", "content": "RUN_CMD"})
    p = until(lambda: (live().get("pending") or [None])[0])
    check(bool(p) and p["tool"] == "Bash" and p["input"].get("command") == "npm test", f"command permission card shows unwrapped command ({p})")
    check(status() == "waiting", "status is waiting on command permission")
    call({"op": "answer", "request_id": p["request_id"], "choice": "always"})
    check(bool(idle()), "always-allow finishes command turn")
    check(any(x["kind"] == "claude" and "Command passed" in x["text"] for x in items()), "command executed after always-allow")

    # Second RUN_CMD should NOT ask again (session always-allowed)
    call({"op": "send", "content": "RUN_CMD again"})
    check(bool(idle()), "always-allowed command runs without asking again")

    # 3. File edit approval + structured diff + Accept edits
    call({"op": "send", "content": "EDIT_FILE"})
    p = until(lambda: (live().get("pending") or [None])[0])
    check(bool(p) and p["tool"] == "Edit" and p["input"].get("file_path", "").endswith("app.py"), f"fileChange permission card shows Edit ({p})")
    call({"op": "answer", "request_id": p["request_id"], "choice": "allow"})
    check(bool(idle()), "file edit completes after allow")
    check(any(x["kind"] == "result" and x.get("diff") for x in items()), "fileChange diff written as structuredPatch for chat UI")

    # 4. AskUserQuestion mid-turn via item/tool/requestUserInput
    call({"op": "send", "content": "ASK_QUESTION"})
    p = until(lambda: (live().get("pending") or [None])[0])
    check(bool(p) and p["tool"] == "AskUserQuestion" and p["input"]["questions"][0]["question"] == "Which database should we use?",
          f"requestUserInput becomes AskUserQuestion card ({p})")
    call({"op": "answer", "request_id": p["request_id"], "choice": "allow",
          "answers": {"Which database should we use?": "Postgres"}})
    check(bool(idle()), "AskUserQuestion answered mid-turn and turn finishes")
    check(any(x["kind"] == "claude" and "Using Postgres" in x["text"] for x in items()), "Codex received exact Postgres answer")

    # 5. Plan mode -> ExitPlanMode card -> Approve & start
    call({"op": "control", "request": {"subtype": "set_permission_mode", "mode": "plan"}})
    call({"op": "send", "content": "MAKE_PLAN"})
    p = until(lambda: (live().get("pending") or [None])[0])
    check(bool(p) and p["tool"] == "ExitPlanMode" and "Update config" in p["input"].get("plan", ""),
          f"plan mode produces ExitPlanMode card ({p})")
    turn_starts = [e for e in sent() if e.get("method") == "turn/start"]
    check((turn_starts[-1]["params"].get("collaborationMode") or {}).get("mode") == "plan"
          and (turn_starts[-1]["params"].get("sandboxPolicy") or {}).get("type") == "readOnly",
          "plan mode sends collaborationMode=plan and readOnly sandboxPolicy")
    call({"op": "answer", "request_id": p["request_id"], "choice": "allow", "mode": "acceptEdits"})
    check(bool(idle()), "approving plan switches mode and runs implementation turn")
    check(live().get("permission_mode") == "acceptEdits", f"mode switched to acceptEdits ({live().get('permission_mode')})")

    # 6. Reply format check sends bad reply back once
    call({"op": "send", "content": "BAD_REPLY"})
    check(bool(idle()), "bad reply sent back and fixed")
    check(any(x["kind"] == "claude" and "Fixed the reply format" in x["text"] for x in items()), "Stop reply check caught unformatted long reply")

    # 7. Image attachment sent as data: URI
    call({"op": "send", "content": [{"type": "text", "text": "CHECK_IMAGE"},
                                    {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": "iVBORw0KGgo="}}]})
    check(bool(idle()), "image turn completes")
    check(any(x["kind"] == "claude" and "Image seen: True" in x["text"] for x in items()), "base64 image delivered as data URI")

    # 8. /compact calls thread/compact/start
    call({"op": "send", "content": "/compact"})
    check(bool(idle()), "/compact completes")
    check(any(e.get("method") == "thread/compact/start" for e in sent()), "/compact sent thread/compact/start")

    # 9. Stop (interrupt) cancels waiting permission and ends turn cleanly
    call({"op": "send", "content": "SLOW_TURN"})
    p = until(lambda: (live().get("pending") or [None])[0])
    check(bool(p), "slow turn has pending approval")
    call({"op": "interrupt"})
    check(bool(idle()), "Stop cancels pending approval and returns to idle")
    check(any(e.get("method") == "turn/interrupt" for e in sent()), "Stop sent turn/interrupt")

    # 10. Security guard holds EVEN in Don't ask (bypassPermissions) mode + settling waiting card
    call({"op": "control", "request": {"subtype": "set_permission_mode", "mode": "default"}})
    call({"op": "send", "content": "EDIT_FILE again"})
    p = until(lambda: (live().get("pending") or [None])[0])
    check(bool(p) and p["tool"] == "Edit", "edit asks in default mode")
    call({"op": "control", "request": {"subtype": "set_permission_mode", "mode": "bypassPermissions"}})
    check(bool(idle()), "switching to Don't ask settles waiting edit card immediately")

    call({"op": "send", "content": "SECRET_CMD"})
    check(bool(idle()), "secret read attempt finishes")
    check(any(x["kind"] == "claude" and "Secret command was blocked" in x["text"] for x in items()),
          "codex_guard blocks secrets folder even in Don't ask mode")

    # 11. Model & effort switching + wake resume + classic terminal sync + carry fallback
    r_m = call({"op": "control", "request": {"subtype": "set_model", "model": "gpt-6.2-sol"}})
    check(r_m.get("ok") and live().get("model") == "gpt-6.2-sol", "set_model switches to gpt-6.2-sol")
    r_bad = call({"op": "control", "request": {"subtype": "set_model", "model": "opus"}})
    check(not r_bad.get("ok"), "set_model refuses Claude model in Codex chat")
    r_e = call({"op": "effort", "effort": "persistent"})
    # gpt-6.2-sol supports up to ultra, so persistent clamps cleanly to ultra!
    check(r_e.get("ok") and live().get("effort") == "ultra", f"effort clamps persistent->ultra for gpt-6.2-sol ({live().get('effort')})")

    conv = am.conversation_id(sid)
    stop()

    # Simulate a turn added in Codex's classic terminal while away!
    tf = codex_home / "fake-threads.json"
    td = json.loads(tf.read_text())
    td[conv]["turns"].append({"id": "classic-1", "status": "completed", "items": [
        {"type": "userMessage", "id": "cu1", "content": [{"type": "text", "text": "From classic terminal"}]},
        {"type": "agentMessage", "id": "ca1", "text": "Classic terminal reply", "phase": "final_answer"},
    ]})
    tf.write_text(json.dumps(td))

    check(bool(start()), "CodexAgent restarts and resumes thread")
    check(am.conversation_id(sid) == conv, "same conversation id kept across resume")
    check(any(x["kind"] == "claude" and "Classic terminal reply" in x["text"] for x in items()),
          "classic terminal turn synced into chat transcript on resume")
    check(live().get("permission_mode") == "bypassPermissions", "Don't ask kept across restart")

    # Simulate lost Codex thread (e.g. moved from another machine) -> new thread with carry context
    stop()
    tf.unlink(missing_ok=True)
    check(bool(start()), "CodexAgent starts new thread when old Codex state is gone")
    check(am.conversation_id(sid) != conv, "new conversation id recorded")
    call({"op": "send", "content": "Continue after move"})
    check(bool(idle()), "turn succeeds after move")
    last_ts = [e for e in sent() if e.get("method") == "turn/start"][-1]
    all_t = " ".join(x.get("text", "") for x in last_ts["params"]["input"] if x.get("type") == "text")
    check("The conversation so far" in all_t and "Classic terminal reply" in all_t,
          "carried previous conversation words into new thread after move")
finally:
    if broker and broker.poll() is None:
        stop()

if failed:
    print(f"\n{len(failed)} failed: {failed}")
    sys.exit(1)
print("\nAll codex-chat checks passed.")
