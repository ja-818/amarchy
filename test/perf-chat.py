#!/usr/bin/env python3
"""Backend performance & correctness tests for chat open, delta resume, and watch loop:
- turn_start() matches both compact Claude JSON and spaced Gemini/Codex JSON, reads in
  expanding chunks, and never falls back to byte 0 on multi-turn spaced transcripts.
- AppConversation avoids dragging a second giant turn when the latest turn already exceeds APP_CHUNK.
- app_items() omits unused non-error result text for Read/Edit/MultiEdit/Write/NotebookEdit
  while preserving error text, diffs, and Bash output.
- AppConversation & /api/session/<id>/stream support ?after=<offset>&sig=<sig> delta resume
  (same -> no payload, appended -> delta only, reply_fix / sig mismatch -> safe reset).
- live_claude_sessions() / claude_agents() / all_background_sessions() stay < 5 ms warm even
  with 3,000 dead session JSON files in ~/.claude/sessions.
- last_words() and chat_reply() stay exact across incremental tool-only appends.
"""

import importlib.machinery
import importlib.util
import json
import os
import sys
import tempfile
import threading
import time
import urllib.request
import uuid
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BIN = ROOT / "bin" / "amarchy"

failures = []


def check(ok, what):
    print(f"  {'ok  ' if ok else 'FAIL'} {what}")
    if not ok:
        failures.append(what)


def load_amarchy(home):
    os.environ["HOME"] = str(home)
    os.environ["XDG_STATE_HOME"] = str(home / "state")
    os.environ["XDG_CONFIG_HOME"] = str(home / "config")
    loader = importlib.machinery.SourceFileLoader("amarchy_perf_test", str(BIN))
    spec = importlib.util.spec_from_loader(loader.name, loader)
    mod = importlib.util.module_from_spec(spec)
    loader.exec_module(mod)
    return mod


def make_rec(kind, content, extra=None, ts="2026-12-17T22:00:00.000Z"):
    r = {
        "parentUuid": None,
        "isSidechain": False,
        "type": kind,
        "uuid": str(uuid.uuid4()),
        "timestamp": ts,
        "message": {"role": kind, "content": content},
    }
    if extra:
        r.update(extra)
    return r


def main():
    with tempfile.TemporaryDirectory(prefix="perf-chat-") as tmp:
        home = Path(tmp)
        am = load_amarchy(home)
        sys.path.insert(0, str(ROOT / "test"))
        import isolate
        isolate.timers(am)
        isolate.downloads(am)

        # ---- 1. turn_start() on spaced Gemini/Codex JSON & compact Claude JSON
        print("turn_start & pagination")
        for label, sep in (("spaced (legacy Gemini/Codex)", (", ", ": ")), ("compact (Claude/new)", (",", ":"))):
            f = home / f"transcript-{label.split()[0]}.jsonl"
            lines = []
            # 12 turns, ~100 KB each (~1.2 MB total)
            for t in range(12):
                lines.append(json.dumps(make_rec("user", f"Turn {t}: please inspect module_{t}.py"), separators=sep))
                for step in range(8):
                    tid = f"call_{t}_{step}"
                    lines.append(json.dumps(make_rec("assistant", [
                        {"type": "tool_use", "id": tid, "name": "Read", "input": {"file_path": f"/wt/src/m{t}_{step}.py"}}
                    ]), separators=sep))
                    lines.append(json.dumps(make_rec("user", [
                        {"type": "tool_result", "tool_use_id": tid, "content": "x" * 10000}
                    ]), separators=sep))
                lines.append(json.dumps(make_rec("assistant", [
                    {"type": "text", "text": f"Finished turn {t}.\n\n```goal state=\"working\"\nFinish module {t}\n```"}
                ]), separators=sep))
            f.write_text("\n".join(lines) + "\n")
            fsize = f.stat().st_size

            t0 = time.perf_counter()
            with open(f, "rb") as fh:
                end = fh.seek(0, 2)
                last = am.turn_start(fh, end)
                prev = am.turn_start(fh, last)
            dt_ms = (time.perf_counter() - t0) * 1000
            check(0 < prev < last < end, f"{label}: turn_start finds last two turns cleanly (prev={prev}, last={last}, end={end})")
            check(dt_ms < 50, f"{label}: expanding-chunk turn_start is fast ({dt_ms:.1f} ms)")

            s = {"id": f"proj-{label.split()[0]}", "path": "/wt"}
            saved_tr = am.transcript
            am.transcript = lambda _s, p=f: p
            try:
                conv = am.AppConversation(s)
                items, mode = conv.poll()
            finally:
                am.transcript = saved_tr
            check(mode is True and conv.start > 0, f"{label}: AppConversation paginates instead of start=0 (start={conv.start}/{fsize})")
            users = [it["text"] for it in items if it.get("kind") == "user"]
            check(any("Turn 11:" in u for u in users) and not any("Turn 0:" in u for u in users),
                  f"{label}: initial page includes latest turns and omits Turn 0 ({len(users)} user turns)")

        # ---- 2. Giant single turn (> APP_CHUNK) doesn't drag in previous giant turn
        print("giant autonomous turn cap")
        f_giant = home / "giant.jsonl"
        lines = []
        for t in (0, 1):
            lines.append(json.dumps(make_rec("user", f"Giant turn {t}"), separators=(",", ":")))
            for step in range(45):
                tid = f"g_{t}_{step}"
                lines.append(json.dumps(make_rec("assistant", [
                    {"type": "tool_use", "id": tid, "name": "Bash", "input": {"command": f"echo {step}"}}
                ]), separators=(",", ":")))
                lines.append(json.dumps(make_rec("user", [
                    {"type": "tool_result", "tool_use_id": tid, "content": "y" * 10000}
                ]), separators=(",", ":")))
            lines.append(json.dumps(make_rec("assistant", [{"type": "text", "text": f"Done giant {t}"}]), separators=(",", ":")))
        f_giant.write_text("\n".join(lines) + "\n")
        saved_tr = am.transcript
        am.transcript = lambda _s: f_giant
        try:
            conv = am.AppConversation({"id": "proj-giant", "path": "/wt"})
            items, mode = conv.poll()
        finally:
            am.transcript = saved_tr
        users = [it["text"] for it in items if it.get("kind") == "user"]
        check(users == ["Giant turn 1"], f"giant turn (> APP_CHUNK) loads only itself, not previous giant turn ({users})")

        # ---- 3. Quiet tool result slimming
        print("app_items quiet result slimming")
        recs = [
            make_rec("user", "Inspect and edit"),
            make_rec("assistant", [
                {"type": "tool_use", "id": "t_read", "name": "Read", "input": {"file_path": "/wt/a.py"}},
                {"type": "tool_use", "id": "t_read_err", "name": "Read", "input": {"file_path": "/wt/missing.py"}},
                {"type": "tool_use", "id": "t_edit", "name": "Edit", "input": {"file_path": "/wt/a.py", "old_string": "a", "new_string": "b"}},
                {"type": "tool_use", "id": "t_bash", "name": "Bash", "input": {"command": "pytest"}},
            ]),
            make_rec("user", [{"type": "tool_result", "tool_use_id": "t_read", "content": "huge file body " * 200}]),
            make_rec("user", [{"type": "tool_result", "tool_use_id": "t_read_err", "is_error": True, "content": "ENOENT: no such file"}]),
            make_rec("user", [{"type": "tool_result", "tool_use_id": "t_edit", "content": "Edited ok"}],
                     extra={"toolUseResult": {"filePath": "/wt/a.py", "structuredPatch": [{"oldStart": 1, "newStart": 1, "lines": ["-a", "+b"]}]}}),
            make_rec("user", [{"type": "tool_result", "tool_use_id": "t_bash", "content": "3 passed in 0.1s"}]),
        ]
        its = am.app_items(recs, {"id": "proj-slim", "path": "/wt"}, hidden=([], None))
        by_tool = {it["tool"]: it for it in its if it.get("kind") == "result"}
        check(by_tool["t_read"]["text"] == "", "non-error Read result text omitted")
        check("ENOENT" in by_tool["t_read_err"]["text"], "error Read result text preserved")
        check(by_tool["t_edit"]["text"] == "" and by_tool["t_edit"].get("diff"), "non-error Edit omits text but preserves diff")
        check("3 passed" in by_tool["t_bash"]["text"], "Bash output text preserved")

        # ---- 4. Delta resume in AppConversation & live SSE /api/session/<id>/stream
        print("delta resume")
        f_delta = home / "delta.jsonl"
        f_delta.write_text("\n".join([
            json.dumps(make_rec("user", "Hello"), separators=(",", ":")),
            json.dumps(make_rec("assistant", [{"type": "text", "text": "Hi there!"}]), separators=(",", ":")),
        ]) + "\n")
        saved_tr = am.transcript
        am.transcript = lambda _s: f_delta
        try:
            s_d = {"id": "proj-delta", "path": "/wt"}
            c1 = am.AppConversation(s_d)
            i1, m1 = c1.poll()
            check(m1 is True and len(i1) == 2 and c1.offset == f_delta.stat().st_size and bool(c1.sig),
                  f"initial poll returns reset with offset & sig ({c1.offset}, {c1.sig})")

            # Unchanged resume -> "same"
            c2 = am.AppConversation(s_d, after=c1.offset, sig=c1.sig)
            i2, m2 = c2.poll()
            check(m2 == "same" and i2 == [] and c2.offset == c1.offset, f"unchanged resume returns same ({m2}, {len(i2)})")

            # Append a new turn -> delta only (not reset)
            with open(f_delta, "a") as fh:
                fh.write(json.dumps(make_rec("user", "Second question"), separators=(",", ":")) + "\n")
                fh.write(json.dumps(make_rec("assistant", [{"type": "text", "text": "Second answer"}]), separators=(",", ":")) + "\n")
            c3 = am.AppConversation(s_d, after=c1.offset, sig=c1.sig)
            i3, m3 = c3.poll()
            check(m3 is False and [x["text"] for x in i3] == ["Second question", "Second answer"],
                  f"appended resume returns only new items ({m3}, {[x.get('text') for x in i3]})")

            # Wrong sig -> safe reset
            c4 = am.AppConversation(s_d, after=c1.offset, sig="wrong-sig")
            i4, m4 = c4.poll()
            check(m4 is True and len(i4) == 4, f"mismatched sig safely resets ({m4}, {len(i4)})")

            # HOOK_FEEDBACK across seam -> safe reset
            off_before_fb = f_delta.stat().st_size
            with open(f_delta, "a") as fh:
                fh.write(json.dumps(make_rec("user", am.HOOK_FEEDBACK + " missing goal block"), separators=(",", ":")) + "\n")
                fh.write(json.dumps(make_rec("assistant", [{"type": "text", "text": "Rewritten answer"}]), separators=(",", ":")) + "\n")
            c5 = am.AppConversation(s_d, after=off_before_fb, sig=c3.sig)
            i5, m5 = c5.poll()
            check(m5 is True, f"reply_fix feedback across seam falls back to safe reset ({m5})")
        finally:
            am.transcript = saved_tr

        # ---- 5. Fast live_claude_sessions() with 3,000 dead session JSON files
        print("claude_agents / all_background_sessions scaling")
        sess_dir = home / ".claude" / "sessions"
        sess_dir.mkdir(parents=True, exist_ok=True)
        # Create 3,000 dead high-PID files + 2 alive ones (current pid & parent pid)
        for pid in range(4_000_000, 4_003_000):
            (sess_dir / f"{pid}.json").write_text(json.dumps({"pid": pid, "name": f"dead-{pid}", "cwd": "/tmp/dead", "kind": "bg"}))
        my_pid = os.getpid()
        ppid = os.getppid()
        (sess_dir / f"{my_pid}.json").write_text(json.dumps({"pid": my_pid, "name": "alive-agent", "cwd": "/wt/live", "kind": "interactive", "startedAt": 100}))
        (sess_dir / f"{ppid}.json").write_text(json.dumps({"pid": ppid, "name": "alive-bg", "cwd": "/wt/live", "kind": "bg", "startedAt": 50}))

        agents = am.claude_agents()
        bgs = am.all_background_sessions()
        check(agents.get("/wt/live") == "alive-agent" and len(agents) == 1, f"claude_agents finds only alive agent ({agents})")
        check(len(bgs) == 1 and bgs[0]["pid"] == ppid, f"all_background_sessions finds only alive bg ({bgs})")
        t0 = time.perf_counter()
        for _ in range(10):
            am.claude_agents()
            am.all_background_sessions()
        warm_ms = (time.perf_counter() - t0) * 1000 / 10
        check(warm_ms < 5.0, f"warm claude_agents + all_background_sessions with 3,000 dead files: {warm_ms:.2f} ms (< 5 ms)")

        # ---- 6. Incremental last_words() and chat_reply() on tool-only appends
        print("incremental last_words & chat_reply")
        f_inc = home / "inc.jsonl"
        f_inc.write_text("\n".join([
            json.dumps(make_rec("user", "Build the feature", ts="2026-12-17T22:00:00.000Z"), separators=(",", ":")),
            json.dumps(make_rec("assistant", [{"type": "text", "text": "Working on it.\n\n```goal state=\"working\"\nBuild the feature\n```"}],
                                ts="2026-12-17T22:00:05.000Z"), separators=(",", ":")),
        ]) + "\n")
        saved_tr = am.transcript
        am.transcript = lambda _s: f_inc
        try:
            s_i = {"id": "proj-inc", "path": "/wt"}
            lw1 = am.last_words(s_i)
            cr1 = am.chat_reply(s_i)
            check(lw1["said"] == "Working on it." and lw1["step"] is None, f"initial last_words ({lw1})")
            check(cr1["goal"] == "Build the feature" and cr1["state"] == "working", f"initial chat_reply ({cr1})")

            # Append a tool call (no text)
            time.sleep(0.01)
            with open(f_inc, "a") as fh:
                fh.write(json.dumps(make_rec("assistant", [
                    {"type": "tool_use", "id": "tu_1", "name": "Read", "input": {"file_path": "/wt/app.js"}}
                ], ts="2026-12-17T22:00:10.000Z"), separators=(",", ":")) + "\n")
            lw2 = am.last_words(s_i)
            cr2 = am.chat_reply(s_i)
            check(lw2["said"] == "Working on it." and lw2["step"] and lw2["step"]["tool"] == "Read",
                  f"incremental tool_use keeps said and sets step ({lw2})")
            check(cr2["goal"] == "Build the feature" and cr2["state"] == "working",
                  f"incremental tool_use preserves chat_reply goal ({cr2})")

            # Append tool_result -> clears step
            time.sleep(0.01)
            with open(f_inc, "a") as fh:
                fh.write(json.dumps(make_rec("user", [
                    {"type": "tool_result", "tool_use_id": "tu_1", "content": "ok"}
                ], ts="2026-12-17T22:00:11.000Z"), separators=(",", ":")) + "\n")
            lw3 = am.last_words(s_i)
            check(lw3["said"] == "Working on it." and lw3["step"] is None,
                  f"incremental tool_result clears step ({lw3})")

            # Append final reply -> updates said & goal
            time.sleep(0.01)
            with open(f_inc, "a") as fh:
                fh.write(json.dumps(make_rec("assistant", [
                    {"type": "text", "text": "All shipped!\n\n```goal state=\"done\"\nBuild the feature\n```"}
                ], ts="2026-12-17T22:00:15.000Z"), separators=(",", ":")) + "\n")
            lw4 = am.last_words(s_i)
            cr4 = am.chat_reply(s_i)
            check(lw4["said"] == "All shipped!", f"new text invalidates incremental path and updates said ({lw4['said']})")
            check(cr4["state"] == "done", f"new goal updates chat_reply state ({cr4['state']})")
        finally:
            am.transcript = saved_tr

        # ---- 7. Live HTTP SSE /api/session/<id>/stream with ?after=&sig=
        print("live SSE delta resume")
        am.app_key()
        am.migrate()
        wt = home / "wt-sse"
        wt.mkdir()
        sid = "proj-sse"
        am.SESSIONS.mkdir(parents=True, exist_ok=True)
        (am.SESSIONS / f"{sid}.json").write_text(json.dumps({
            "id": sid, "repo": "proj", "name": "sse", "branch": "sse", "path": str(wt), "engine": "chat",
        }))
        f_sse = am.projects_dir(str(wt)) / "11111111-1111-1111-1111-111111111111.jsonl"
        f_sse.parent.mkdir(parents=True, exist_ok=True)
        am.set_conversation_id(sid, "11111111-1111-1111-1111-111111111111")
        f_sse.write_text("\n".join([
            json.dumps(make_rec("user", "Initial msg"), separators=(",", ":")),
            json.dumps(make_rec("assistant", [{"type": "text", "text": "Initial reply"}]), separators=(",", ":")),
        ]) + "\n")
        st = am.AppState()
        st.transcriber = None
        st.view = {"sessions": [{"id": sid, "repo": "proj", "name": "sse", "path": str(wt), "engine": "chat", "awake": True, "status": "idle"}]}
        st.version = 1
        Handler = am.app_handler(st, ["tester@test"], "127.0.0.1")

        class Local(Handler):
            def parse_request(self):
                ok = super().parse_request()
                if ok and not self.headers.get("Tailscale-User-Login"):
                    self.headers["Tailscale-User-Login"] = "tester@test"
                return ok

        srv = am.app_server_class()(("127.0.0.1", 0), Local)
        port = srv.server_address[1]
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            def fetch_conv_event(qs=""):
                req = urllib.request.Request(f"http://127.0.0.1:{port}/api/session/{sid}/stream{qs}",
                                             headers={"Accept-Encoding": "gzip"})
                with urllib.request.urlopen(req, timeout=5) as r:
                    decomp = zlib.decompressobj(16 + zlib.MAX_WBITS) if r.headers.get("Content-Encoding") == "gzip" else None
                    buf = ""
                    while True:
                        chunk = r.read1(4096)
                        if not chunk:
                            break
                        buf += (decomp.decompress(chunk) if decomp else chunk).decode("utf-8", errors="replace")
                        if "event: conversation\n" in buf:
                            after_ev = buf.split("event: conversation\n", 1)[1]
                            if "\n\n" in after_ev:
                                data_line = after_ev.split("\n\n", 1)[0]
                                if data_line.startswith("data: "):
                                    return json.loads(data_line[6:])
                return None

            ev1 = fetch_conv_event()
            check(ev1 and ev1.get("reset") is True and len(ev1.get("items") or []) == 2 and ev1.get("offset") and ev1.get("sig"),
                  f"SSE initial open sends reset + offset + sig ({ev1 and {k: ev1.get(k) for k in ('reset','offset','sig')}})")

            ev2 = fetch_conv_event(f"?after={ev1['offset']}&sig={ev1['sig']}")
            check(ev2 and ev2.get("same") is True and not ev2.get("reset"),
                  f"SSE unchanged delta resume returns same:true ({ev2})")

            with open(f_sse, "a") as fh:
                fh.write(json.dumps(make_rec("user", "Follow up"), separators=(",", ":")) + "\n")
                fh.write(json.dumps(make_rec("assistant", [{"type": "text", "text": "Follow up reply"}]), separators=(",", ":")) + "\n")
            ev3 = fetch_conv_event(f"?after={ev1['offset']}&sig={ev1['sig']}")
            check(ev3 and not ev3.get("reset") and not ev3.get("same")
                  and [x["text"] for x in ev3.get("items") or []] == ["Follow up", "Follow up reply"],
                  f"SSE appended delta resume returns only new items ({ev3})")
        finally:
            srv.shutdown()

    print(f"\n{len(failures)} failed" if failures else "\nAll perf-chat checks passed.")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
