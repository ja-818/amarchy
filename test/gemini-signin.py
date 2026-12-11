# A Gemini chat whose Google sign-in has ended (a Workspace's session length
# ends gcloud's now and then): it never shows "working" for nothing. Its
# broker (GeminiAgent) can't start agy's conversation, or a turn fails, on
# "Authentication required": the chat waits on you to sign in (live's
# signin, the row's signin, Needs you), what you sent waits in its queue
# (and in send, for a broker started again), and once you're signed in it
# goes on, the conversation the same, your message never shown twice. Run
# against test/fake-agy, signed out while $HOME/.fake-agy-signed-out is there.
#
#   python3 test/gemini-signin.py       exits 0 when every check passed

import importlib.machinery, importlib.util, json, os, subprocess, sys, time
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import homes      # (test/homes.py: its home gone with it, however it ends)
home = homes.home("gemini-signin")
here = Path(__file__).resolve().parent
fake = here / "fake-agy"
bindir = Path(home) / "bin"
bindir.mkdir()
(bindir / "claude").write_text("#!/bin/sh\nexit 1\n")
(bindir / "claude").chmod(0o755)
log = Path(home) / "agy.log"
env = {**os.environ, "HOME": home, "XDG_STATE_HOME": home + "/state", "XDG_CONFIG_HOME": home + "/config",
       "AMARCHY_AGY": str(fake), "FAKE_AGY_LOG": str(log), "PATH": f"{bindir}:{os.environ['PATH']}",
       "AMARCHY_TMUX": "amarchy-test-gemini-signin"}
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


sid = "proj-gem"
wt = Path(home) / "wt"
wt.mkdir()
for d in (am.SESSIONS, am.STATUS):
    d.mkdir(parents=True, exist_ok=True)
(am.SESSIONS / f"{sid}.json").write_text(json.dumps({
    "id": sid, "repo": "proj", "name": "gem", "branch": "gem", "base": "main", "path": str(wt), "engine": "chat",
    "harness": "gemini", "created": int(time.time()) - 5}))
am.agent_remember(sid, model="gemini-4-neon", effort="high")
# Gemini signs in with gcloud's sign-in here (amarchy gemini env), as on a server billed to a Cloud project.
am.GEMINI_ENV.parent.mkdir(parents=True, exist_ok=True)
am.GEMINI_ENV.write_text("AGY_ADC_AUTH=true\nGOOGLE_CLOUD_QUOTA_PROJECT=some-project\n")
signed_out = Path(home) / ".fake-agy-signed-out"
d = am.claude_dir(sid)
d.mkdir(parents=True, exist_ok=True)

broker = None
def start():
    global broker
    out = open(Path(home) / "pane.txt", "a")
    broker = subprocess.Popen([str(here.parent / "bin/amarchy"), "agent", sid], env=env, stdin=subprocess.DEVNULL,
                              stdout=out, stderr=subprocess.STDOUT, cwd=str(wt))
    return until(lambda: am.agent_up(sid) and am.agent_live(sid).get("state") == "idle", 20)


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


def you_said():
    return [i["text"] for i in items() if i["kind"] == "user"]


def sent():
    return [json.loads(l) for l in log.read_text().splitlines()] if log.exists() else []


def prompts():
    return [" ".join(b.get("text", "") for b in e["params"]["prompt"] if b.get("type") == "text")
            for e in sent() if e.get("method") == "session/prompt"]


def queued():
    return [m.get("text") for m in live().get("queue") or []]


def row():
    return next((r for r in am.session_view() if r["id"] == sid), None)


def send_file():
    try:
        return (d / "send").read_text()
    except OSError:
        return None


try:
    print("signed out as it starts, with your first message")
    signed_out.touch()
    (d / "send").write_text("please fix the bug")
    check(start(), "the broker is up")
    check(until(lambda: live().get("signin") == "google"), "it waits on you to sign in to Google (live's signin)")
    check(until(lambda: status() == "waiting"), "the chat waits on you, never 'working' for nothing")
    check("Authentication required" in (live().get("error") or ""), "agy's words are kept (live's error)")
    check(queued() == ["please fix the bug"], f"your message waits, shown in its queue: {queued()}")
    check(send_file() == "please fix the bug", "and in send, for a broker started again")
    r = row()
    check(r and r.get("signin") == "google" and r.get("status") == "waiting", "its row says so (signin), for the board")
    check(am.ask_line(r) == am.SIGNIN_ASK["google"], f"what it asks, in words: {am.ask_line(r)}")
    check(am.notice_actions(r) == [], "no buttons on a notification: signing in is the app's")
    check(am.asks_you(r), "it counts as needing you")
    check(am.gemini_waiting_signin() == [sid], "amarchy knows which Gemini chats wait on a sign-in")
    check(not prompts(), "nothing was sent to agy")

    print("another message while signed out")
    res = call({"op": "send", "content": "and also this"})
    check(res.get("ok") and res.get("queued"), "it's taken, and waits")
    check(until(lambda: queued() == ["please fix the bug", "and also this"]), f"both wait, in order: {queued()}")
    check(send_file() == "please fix the bug\n\nand also this", "both kept in send")
    check(status() == "waiting" and not prompts(), "still waiting on you, nothing sent")

    print("signed in again: the next message starts it")
    signed_out.unlink()
    call({"op": "send", "content": "third"})
    check(until(lambda: prompts() == ["please fix the bug", "and also this", "third"], 30),
          f"what waited goes first, then this, one turn each: {prompts()}")
    check(until(lambda: status() == "idle" and live().get("state") == "idle", 20), "idle once done")
    check(not live().get("signin") and not live().get("error"), "no longer waiting on a sign-in")
    check(send_file() is None and not queued(), "nothing left waiting")
    check(you_said() == ["please fix the bug", "and also this", "third"], f"each message shown once: {you_said()}")
    conv = am.conversation_id(sid)
    check(len(conv or "") == 36, "agy's conversation is the chat's")

    print("the sign-in ends mid-chat")
    signed_out.touch()
    seen = []
    import threading
    watching = threading.Event()
    def watch():
        while not watching.is_set():
            seen.append(status())
            time.sleep(0.005)
    threading.Thread(target=watch, daemon=True).start()
    call({"op": "send", "content": "go on please"})
    check(until(lambda: live().get("signin") == "google"), "the turn ends on it: the chat waits on you to sign in")
    until(lambda: status() == "waiting")
    time.sleep(0.3)
    watching.set()
    after = seen[next((i for i, x in enumerate(seen) if x != "idle"), len(seen)):]      # (from when it took it)
    check("idle" not in after, f"never idle (done) on the way: {sorted(set(after))}")
    check(until(lambda: status() == "waiting"), "Needs you")
    check(until(lambda: any(i["kind"] == "claude" and "sign in again" in i["text"] for i in items())),
          "the chat says why it stopped")
    retry = json.loads((d / "gemini-retry").read_text())
    check(retry.get("content") == "go on please", "the message it stopped on is kept to try again")

    print("signed in: started again (as gemini_reload does), it goes on from that message")
    signed_out.unlink()
    stop()
    check(start(), "started again")
    check(until(lambda: prompts().count("go on please") == 2, 20), "agy is given the message again")
    check(until(lambda: any(i["kind"] == "claude" and "Echo: go on please" in i["text"] for i in items())), "and answers it")
    check(until(lambda: status() == "idle", 20) and not live().get("signin"), "idle, signed in")
    check(you_said().count("go on please") == 1, "your message shown once")
    check(am.conversation_id(sid) == conv, "the same conversation")
    check(not (d / "gemini-retry").exists(), "nothing left to try again")

    print("signed out as a chat with a conversation starts again")
    stop()
    signed_out.touch()
    (d / "send").write_text("after the restart")
    check(start(), "up")
    check(until(lambda: live().get("signin") == "google") and until(lambda: status() == "waiting"), "it waits on you to sign in")
    check(am.conversation_id(sid) == conv, "its conversation is kept, never a new one for a sign-in")
    check(not any(e.get("method") == "session/new" for e in sent()[-3:]), "no new conversation tried")
    check(queued() == ["after the restart"], "your message waits")
    print("signed in, started again")
    signed_out.unlink()
    stop()
    check(start(), "up")
    check(until(lambda: "after the restart" in prompts(), 20), "what waited goes in")
    check(until(lambda: status() == "idle", 20) and am.conversation_id(sid) == conv, "on the same conversation, idle")
    check(you_said().count("after the restart") == 1, "shown once")

    print("Google's sign-in, as gcloud says it")
    gcloud_out = Path(home) / ".fake-gcloud-signed-out"
    (bindir / "gcloud").write_text("#!/bin/sh\n"
        f"if [ -e {signed_out} ] || [ -e {gcloud_out} ]; then echo 'ERROR: (gcloud.auth.application-default.print-access-token) There was a problem "
        "refreshing your current auth tokens: Reauthentication failed. cannot prompt during non-interactive execution.' >&2; exit 1; fi\n"
        "echo ya29.fake-token\n")
    (bindir / "gcloud").chmod(0o755)
    import io, urllib.request
    asked = []
    def tokeninfo(url, timeout=None):
        asked.append(url)
        return io.BytesIO(b'{"email": "you@example.com"}')
    urllib.request.urlopen = tokeninfo
    st = am.google_status()
    check(st["signed_in"] is True and st["who"] == "you@example.com", f"signed in, and as whom: {st}")
    check(asked and "access_token=ya29.fake-token" in asked[0] and asked[0].startswith("https://oauth2.googleapis.com/tokeninfo"),
          "who it is, from Google's tokeninfo")
    check(am.google_status(st)["who"] == "you@example.com" and len(asked) == 1, "asked once: known after")
    signed_out.touch()
    check(am.google_status(st)["signed_in"] is False, "ended (Reauthentication failed): signed out")
    am.GEMINI_ENV.write_text("GEMINI_API_KEY=x\n")
    check(am.google_status()["signed_in"] is None, "not how Gemini signs in here: not shown")
    out = subprocess.run([str(here.parent / "bin/amarchy"), "gemini"], env=env, capture_output=True, text=True, timeout=60)
    check("Traceback" not in out.stderr, f"amarchy gemini says how it stands ({out.stderr.strip()[-200:]})")
    am.GEMINI_ENV.write_text("AGY_ADC_AUTH=true\n")
    out = subprocess.run([str(here.parent / "bin/amarchy"), "gemini"], env=env, capture_output=True, text=True, timeout=60)
    check("Google: signed out" in out.stdout and out.returncode == 1 and "Traceback" not in out.stderr,
          f"signed out, amarchy gemini says so ({out.stdout.strip()[-160:]})")
    signed_out.unlink()
    out = subprocess.run([str(here.parent / "bin/amarchy"), "gemini"], env=env, capture_output=True, text=True, timeout=60)
    check("Google: signed in" in out.stdout and "Traceback" not in out.stderr, f"signed in, amarchy gemini says so ({out.stderr.strip()[-200:] or out.stdout.strip()[-120:]})")

    print("mid-chat agy warning chunk (⚠ Authentication expired, end_turn, no JSON-RPC error)")
    expired_warn = Path(home) / ".fake-agy-expired-warn"
    gcloud_out.touch()      # gcloud reports signed out while agy runs session/prompt and emits warning chunk
    expired_warn.touch()
    before_prompts = len(prompts())
    seen2 = []
    watching2 = threading.Event()
    def watch2():
        while not watching2.is_set():
            seen2.append(status())
            time.sleep(0.005)
    threading.Thread(target=watch2, daemon=True).start()
    call({"op": "send", "content": "mid-turn expire test"})
    check(until(lambda: live().get("signin") == "google"), "warning chunk detected: waits on Google sign-in")
    until(lambda: status() == "waiting")
    time.sleep(0.3)
    watching2.set()
    after2 = seen2[next((i for i, x in enumerate(seen2) if x != "idle"), len(seen2)):]
    check("idle" not in after2, f"never flashes idle (done) on warning chunk: {sorted(set(after2))}")
    new_prompts = prompts()[before_prompts:]
    check(new_prompts == ["mid-turn expire test"], f"no bogus Stop hook feedback sent: {new_prompts}")
    check(not any("Stop hook feedback" in p for p in new_prompts), "never triggers reply-format check on auth warning")
    last_claude = [i["text"] for i in items() if i["kind"] == "claude"][-1:]
    check(last_claude and "sign in again" in last_claude[0] and "Authentication expired" in last_claude[0],
          f"clean sign-in explanation recorded (not raw duplicate): {last_claude}")
    check(not any(i["kind"] == "claude" and i["text"].strip() == "⚠ Authentication expired. Please log back in." for i in items()),
          "raw ⚠ warning chunk stripped from assistant replies")
    retry = json.loads((d / "gemini-retry").read_text())
    check(retry.get("content") == "mid-turn expire test", f"prompt saved in gemini-retry: {retry}")

    print("sending messages while waiting on mid-chat sign-in (session_id already set)")
    expired_warn.unlink()   # even if file cleared, this old agy process stays latched expired in memory!
    res = call({"op": "send", "content": "I just logged back in"})
    check(res.get("ok") and res.get("queued"), f"queued instead of sent into dead agy: {res}")
    check(queued() == ["I just logged back in"], f"shown in queue: {queued()}")
    check(send_file() == "I just logged back in", f"saved in send: {send_file()!r}")
    check(len(prompts()) == before_prompts + 1, "dead agy was NOT sent the message")
    check(live().get("signin") == "google" and status() == "waiting", "still waiting on sign-in")

    print("restarted after sign-in: fresh agy recovers and runs retry + queued message")
    gcloud_out.unlink()
    stop()
    check(start(), "restarted fresh agy")
    check(until(lambda: "I just logged back in" in prompts() and prompts().count("mid-turn expire test") == 2, 20),
          f"retry went first, then queued message: {prompts()[before_prompts:]}")
    check(until(lambda: status() == "idle" and live().get("state") == "idle", 20), "idle after recovery")
    check(not live().get("signin") and not live().get("error"), "signin cleared after recovery")
    check(you_said().count("mid-turn expire test") == 1 and you_said().count("I just logged back in") == 1,
          "neither message shown twice")
    check(am.conversation_id(sid) == conv, "same conversation kept")

    print("mid-turn auth expiry AFTER tool calls ran (invalid OAuth credentials warning)")
    gcloud_out.touch()
    call({"op": "send", "content": "work-then-expire"})
    check(until(lambda: live().get("signin") == "google" and status() == "waiting", 20),
          "invalid credentials warning after tool call sets signin + waiting")
    retry_mid = json.loads((d / "gemini-retry").read_text())
    check("continue where you left off" in (retry_mid.get("content") or "").lower()
          and retry_mid.get("content") != "work-then-expire",
          f"mid-turn tool expiry saves continuation prompt instead of redoing tools: {retry_mid}")
    gcloud_out.unlink()
    stop()
    check(start(), "fresh agy started after mid-turn tool expiry")
    check(until(lambda: status() == "idle" and not live().get("signin"), 20), "resumed and finished cleanly")

    print("non-auth warnings and prose mentioning ⚠ Authentication expired never false-positive")
    call({"op": "send", "content": "plugin-warn"})
    check(until(lambda: status() == "idle" and any("Done with plugin note" in i["text"] for i in items() if i["kind"] == "claude"), 20),
          "plugin sign-in warning completes normally")
    check(not live().get("signin"), "plugin sign-in warning does NOT trigger Google sign-in")
    call({"op": "send", "content": "prose-warn"})
    check(until(lambda: status() == "idle" and any("caught in turn_end" in i["text"] for i in items() if i["kind"] == "claude"), 20),
          "normal prose discussing ⚠ Authentication expired completes normally")
    check(not live().get("signin"), "prose discussing ⚠ Authentication expired does NOT trigger Google sign-in")

    print("late auth warning after turn ended (background task completed)")
    gcloud_out.touch()
    call({"op": "send", "content": "late-expire"})
    check(until(lambda: live().get("signin") == "google" and status() == "waiting", 20),
          "late ⚠ Authentication expired outside prompt sets signin + waiting")
    check((d / "gemini-retry").exists(), "late warning saves continuation in gemini-retry")
    gcloud_out.unlink()
    stop()
    check(start(), "fresh agy recovers after late warning")
    check(until(lambda: status() == "idle" and not live().get("signin"), 20), "idle after late-warning recovery")

    print("gemini_signed_in refreshes stale awake Gemini chats and respects signin_adc")
    adc_dir = Path(home) / ".config/gcloud"
    adc_dir.mkdir(parents=True, exist_ok=True)
    adc_file = adc_dir / "application_default_credentials.json"
    adc_file.write_text("{}\n")
    t_adc = adc_file.stat().st_mtime
    check(abs(am.google_adc_mtime() - t_adc) < 1, "google_adc_mtime reads gcloud ADC file mtime")
    # Set up extra sessions: a stale awake Gemini chat, a fresh awake Gemini chat, a waiting chat with signin_adc == t_adc, and a Claude chat.
    fake_drivers = {}
    for xid, xharness, drv_since, xlive in [
        ("proj-stale", "gemini", t_adc - 600, {"state": "idle", "signin": None}),
        ("proj-fresh", "gemini", t_adc + 60, {"state": "idle", "signin": None}),
        ("proj-reauth", "gemini", t_adc - 10, {"state": "idle", "signin": "google", "signin_adc": t_adc}),
        ("proj-claude", "claude", t_adc - 600, {"state": "idle"}),
    ]:
        (am.SESSIONS / f"{xid}.json").write_text(json.dumps({
            "id": xid, "repo": "proj", "name": xid, "branch": xid, "base": "main", "path": str(wt),
            "engine": "chat", "harness": xharness, "created": int(time.time()) - 5}))
        xd = am.claude_dir(xid)
        xd.mkdir(parents=True, exist_ok=True)
        fake_drivers[xid] = {"pid": 999999, "claude_pid": 999998, "engine": "chat", "since": drv_since}
        (xd / "live.json").write_text(json.dumps(xlive))
    detached = []
    real_detach, real_pane, real_driver = am.detach, am.host_pane, am.claude_driver
    am.detach = lambda argv, **kw: detached.append(argv)
    am.host_pane = lambda s: {"pid": os.getpid()} if s["id"].startswith("proj-") else None
    am.claude_driver = lambda x: fake_drivers[x] if x in fake_drivers else real_driver(x)
    try:
        restarted_check = am.gemini_signed_in(only_fresh_adc=True)
        check("proj-reauth" not in restarted_check,
              f"signin_check skips waiting chat that already failed with current ADC: {restarted_check}")
        check(any(a[1:] == ["claude-reload", "proj-stale", "--asked"] for a in detached),
              f"stale awake Gemini chat scheduled for idle reload: {detached}")
        check(not any("proj-fresh" in a for a in detached), "fresh awake Gemini chat untouched")
        check(not any("proj-claude" in a for a in detached), "Claude chat untouched")
        detached.clear()
        restarted_code = am.gemini_signed_in(refresh_awake=True, only_fresh_adc=False)
        check("proj-reauth" in restarted_code,
              f"fresh sign-in (signin_code) restarts signin_adc chat too: {restarted_code}")
        os.utime(adc_file, (t_adc + 5, t_adc + 5))
        detached.clear()
        restarted_after_gcloud = am.gemini_signed_in(only_fresh_adc=True)
        check("proj-reauth" in restarted_after_gcloud,
              f"after new gcloud ADC written, signin_check restarts signin_adc chat too: {restarted_after_gcloud}")
    finally:
        am.detach, am.host_pane, am.claude_driver = real_detach, real_pane, real_driver
        for xid in ("proj-stale", "proj-fresh", "proj-reauth", "proj-claude"):
            (am.SESSIONS / f"{xid}.json").unlink(missing_ok=True)

    print("auto-reload in tmux when Google is already signed in and old agy hits ⚠ Authentication expired")
    stop()
    # Start this session in an isolated test tmux server so gemini_reload really stops & respawns the broker.
    tmux_sid = "proj-auto"
    (am.SESSIONS / f"{tmux_sid}.json").write_text(json.dumps({
        "id": tmux_sid, "repo": "proj", "name": "auto", "branch": "auto", "base": "main", "path": str(wt),
        "engine": "chat", "harness": "gemini", "created": int(time.time()) - 5}))
    am.agent_remember(tmux_sid, model="gemini-4-neon", effort="high")
    tmux_base = ["tmux", "-u", "-L", env["AMARCHY_TMUX"], "-f", "/dev/null"]
    am.ENTRY = str(here.parent / "bin/amarchy")
    loop = am.host_loop(tmux_sid)
    tmux_env_args = [f"-e{k}={env[k]}" for k in ("HOME", "XDG_STATE_HOME", "XDG_CONFIG_HOME", "AMARCHY_AGY",
                                                  "FAKE_AGY_LOG", "PATH", "AMARCHY_TMUX")]
    r_tmux = subprocess.run([*tmux_base, "new-session", "-d", "-s", tmux_sid, "-x", "120", "-y", "40",
                             "-c", str(wt), *tmux_env_args, *loop], env=env, capture_output=True, text=True)
    check(r_tmux.returncode == 0, f"isolated tmux pane started ({r_tmux.stderr.strip()})")
    check(until(lambda: am.agent_up(tmux_sid) and am.agent_live(tmux_sid).get("state") == "idle", 25),
          "tmux broker is up and idle")
    old_pid = am.agent_live(tmux_sid).get("claude_pid")
    # Simulate stale agy process while gcloud IS already signed in!
    expired_warn.touch()
    # Remove the marker 0.6s after sending so the OLD agy hits it (and latches expired), while the NEW respawned agy succeeds!
    def clear_warn():
        time.sleep(0.6)
        expired_warn.unlink(missing_ok=True)
    threading.Thread(target=clear_warn, daemon=True).start()
    am.agent_call(tmux_sid, {"op": "send", "content": "auto recover please"}, timeout=20)
    check(until(lambda: am.agent_up(tmux_sid) and am.agent_live(tmux_sid).get("claude_pid") not in (None, old_pid), 30),
          f"stale agy auto-restarted to a new pid (old={old_pid}, new={am.agent_live(tmux_sid).get('claude_pid')})")
    check(until(lambda: am.agent_live(tmux_sid).get("state") == "idle"
                        and (am.STATUS / tmux_sid).read_text().strip() == "idle", 25),
          "auto-reloaded broker finished the turn and returned to idle")
    auto_records = [json.loads(l) for l in am.transcript(am.session(tmux_sid)).read_text().splitlines()]
    auto_items = am.app_items(auto_records, am.session(tmux_sid), hidden=[])
    check(any(i["kind"] == "claude" and "Echo: auto recover please" in i["text"] for i in auto_items),
          "fresh agy transparently answered the prompt")
    check(not any(i["kind"] == "claude" and "sign in again" in i["text"] for i in auto_items),
          "no scary 'sign in again' error shown during transparent auto-recovery")
    check(not am.agent_live(tmux_sid).get("signin"), "no signin card left behind")

    print("auto-reload stops after 1 attempt if fresh agy STILL fails auth (no infinite loop)")
    expired_warn.touch()    # keep expired across restart!
    pid_before_loop = am.agent_live(tmux_sid).get("claude_pid")
    am.agent_call(tmux_sid, {"op": "send", "content": "still broken"}, timeout=20)
    check(until(lambda: am.agent_live(tmux_sid).get("signin") == "google"
                        and (am.STATUS / tmux_sid).read_text().strip() == "waiting", 35),
          "after 1 failed auto-reload, stops looping and asks user to sign in")
    pid_after_loop = am.agent_live(tmux_sid).get("claude_pid")
    check(pid_after_loop not in (None, pid_before_loop), "tried a fresh agy once before giving up")
    check(am.agent_live(tmux_sid).get("signin_adc") is not None, "records signin_adc so clicking Sign in opens OAuth sheet")
    expired_warn.unlink(missing_ok=True)
finally:
    try:
        stop()
    except Exception:
        pass
    subprocess.run(["tmux", "-u", "-L", env["AMARCHY_TMUX"], "kill-server"], capture_output=True)

print(f"\n{'FAILED: ' + str(len(failed)) if failed else 'all passed'}")
sys.exit(1 if failed else 0)
