# Codex sign-in & recovery: a Codex chat whose OpenAI sign-in is missing or
# expired waits on you (signin="openai", status="waiting", message kept in
# queue + send), never "Working" for nothing; `signin_start("openai")` runs
# `codex login --device-auth` in amarchy-signin tmux and reads the URL and
# one-time code; once signed in, `signin_state("openai")` and
# `signin_check("openai")` detect it, refresh models, and restart waiting chats.
#
#   python3 test/codex-signin.py        exits 0 when every check passed

import importlib.machinery, importlib.util, json, os, subprocess, sys, time
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import homes
home = homes.home("codex-signin")
here = Path(__file__).resolve().parent
fake = here / "fake-codex"
bindir = Path(home) / "bin"
bindir.mkdir()
(bindir / "claude").write_text("#!/bin/sh\nexit 1\n")
(bindir / "claude").chmod(0o755)
codex_home = Path(home) / "codex-home"
codex_home.mkdir()
auth_file = Path(home) / "auth-state"
auth_file.write_text("out")
log = Path(home) / "codex.log"
unauth_once = Path(home) / "unauth-once"

env = {**os.environ, "HOME": home, "XDG_STATE_HOME": home + "/state", "XDG_CONFIG_HOME": home + "/config",
       "CODEX_HOME": str(codex_home), "AMARCHY_CODEX": str(fake), "FAKE_CODEX_LOG": str(log),
       "FAKE_CODEX_AUTH_FILE": str(auth_file), "FAKE_CODEX_UNAUTH_ONCE": str(unauth_once),
       "PATH": f"{bindir}:{os.environ['PATH']}", "AMARCHY_TMUX": f"amarchy-test-cdx-signin-{os.getpid()}",
       "AMARCHY_CLAUDE_ARGS": "--permission-mode default"}
for k in ("AMARCHY_SESSION", "AMARCHY", "CLAUDECODE"):
    env.pop(k, None)
os.environ.update({k: env[k] for k in ("HOME", "XDG_STATE_HOME", "XDG_CONFIG_HOME", "CODEX_HOME", "AMARCHY_CODEX",
                                       "FAKE_CODEX_AUTH_FILE", "FAKE_CODEX_UNAUTH_ONCE", "PATH", "AMARCHY_TMUX")})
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


sid = "proj-cdx-auth"
wt = Path(home) / "wt"
wt.mkdir()
for d in (am.SESSIONS, am.STATUS):
    d.mkdir(parents=True, exist_ok=True)
record = {"id": sid, "repo": "proj", "name": "cdx-auth", "branch": "cdx-auth", "base": "main",
          "path": str(wt), "engine": "chat", "harness": "codex", "created": int(time.time()) - 5,
          "prompt": "First message while signed out"}
(am.SESSIONS / f"{sid}.json").write_text(json.dumps(record))
am.agent_remember(sid, model="gpt-6.3-astra", effort="high")

broker = None
def start():
    global broker
    out = open(Path(home) / "pane.txt", "a")
    broker = subprocess.Popen([str(here.parent / "bin/amarchy"), "agent", sid], env=env, stdin=subprocess.DEVNULL,
                              stdout=out, stderr=subprocess.STDOUT, cwd=str(wt))
    return until(lambda: am.agent_up(sid) and am.agent_live(sid).get("state") in ("idle", "waiting"), 20)


def stop():
    try:
        am.agent_call(sid, {"op": "stop"}, timeout=5)
    except OSError:
        pass
    try:
        broker.wait(15)
    except subprocess.TimeoutExpired:
        broker.kill()


try:
    # 1. Signed out status before login
    st0 = am.signin_status("openai", fresh=True)
    check(st0["signed_in"] is False, f"openai signed_in is False when signed out ({st0})")
    check(am.signin_brief("openai") == "out", "signin_brief('openai') == 'out'")

    # 2. Starting a Codex chat while signed out waits on signin="openai", keeps message in queue + send
    check(bool(start()), "CodexAgent starts while signed out")
    check(bool(until(lambda: am.agent_live(sid).get("signin") == "openai")),
          f"live.signin is 'openai' ({am.agent_live(sid).get('signin')})")
    check((am.STATUS / sid).read_text().strip() == "waiting", "status is waiting, never working")
    check(sid in am.codex_waiting_signin(), "codex_waiting_signin includes this chat")
    row = next(r for r in am.session_view() if r["id"] == sid)
    check(row.get("signin") == "openai", f"session_view row carries signin='openai' ({row.get('signin')})")
    check("Sign in to OpenAI again" in am.ask_line(row), f"ask_line says sign in to OpenAI ({am.ask_line(row)})")
    send_txt = (am.claude_dir(sid) / "send").read_text() if (am.claude_dir(sid) / "send").exists() else ""
    check("First message while signed out" in send_txt, f"queued prompt kept in send ({send_txt!r})")

    # 3. Device-code sign-in via amarchy-signin tmux (`codex login --device-auth`)
    login = am.signin_start("openai")
    check(login.get("url") == "https://auth.openai.com/codex/device" and login.get("code") == "TEST-12345",
          f"signin_start('openai') captured URL and device code ({login})")
    st_mid = am.signin_state("openai")
    check(st_mid.get("signed_in") is False and (st_mid.get("login") or {}).get("code") == "TEST-12345",
          "signin_state shows login in progress with code")

    # Complete the device login (fake-codex sees auth_file == "in" and exits 0)
    auth_file.write_text("in")
    st_done = until(lambda: am.signin_state("openai") if am.signin_state("openai").get("signed_in") else None, 15)
    check(bool(st_done) and st_done.get("signed_in") is True and st_done.get("who") == "you@example.com"
          and st_done.get("plan") == "prolite" and st_done.get("login") is None,
          f"signin_state detects completion, email, and plan ({st_done})")

    # 4. Restart broker now signed in -> delivers queued message from send!
    stop()
    check(bool(start()), "CodexAgent starts after OpenAI sign-in")
    check(bool(until(lambda: am.agent_live(sid).get("state") == "idle" and am.agent_live(sid).get("conversation")
                     and am.agent_live(sid).get("signin") is None, 20)),
          "after sign-in, Codex gets conversation and clears signin")
    f = am.transcript(am.session(sid))
    items = am.app_items([json.loads(l) for l in f.read_text().splitlines()], am.session(sid), hidden=[]) if f else []
    check(any(x["kind"] == "user" and "First message while signed out" in x["text"] for x in items)
          and any(x["kind"] == "claude" and "Handled on gpt-6.3-astra" in x["text"] for x in items),
          "queued first message ran automatically once signed in")

    # 5. Mid-turn 401 unauthorized -> enters signin="openai" and writes codex-retry!
    auth_file.write_text("out")
    am.agent_call(sid, {"op": "send", "content": "FAIL_UNAUTH mid turn"})
    check(bool(until(lambda: am.agent_live(sid).get("signin") == "openai", 20)),
          "mid-turn 401 sets live.signin = 'openai'")
    check((am.STATUS / sid).read_text().strip() == "waiting", "mid-turn 401 sets status waiting")
    retry_file = am.claude_dir(sid) / "codex-retry"
    check(retry_file.exists() and "FAIL_UNAUTH mid turn" in retry_file.read_text(),
          "mid-turn 401 saves failed message to codex-retry")

    # Sending another message while waiting on mid-turn sign-in queues cleanly instead of hitting stale process
    r_q = am.agent_call(sid, {"op": "send", "content": "Queued while signed out"})
    check(r_q.get("ok") and r_q.get("queued"), f"message sent while waiting mid-turn queues cleanly ({r_q})")
    check("Queued while signed out" in (am.claude_dir(sid) / "send").read_text(), "queued message persisted in send")
finally:
    am.signin_cancel("openai")
    subprocess.run(["tmux", "-L", am.SIGNIN_TMUX, "kill-server"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if broker and broker.poll() is None:
        stop()

if failed:
    print(f"\n{len(failed)} failed: {failed}")
    sys.exit(1)
print("\nAll codex-signin checks passed.")
