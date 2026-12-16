# Archived missions, without a browser: completed missions stay archived for 30
# days (hardlinked transcript, full metadata), backfill imports surviving past
# missions from the last 30 days across Claude/Gemini/Codex, expired ones
# disappear automatically after 30 days, transcripts/images/earlier messages
# stay readable even if Claude Code pruned ~/.claude/projects, and revive
# recreates the worktree (reattaching a kept unmerged branch or cutting a fresh
# branch off main) and restores conversation state — preserving the archive if
# setup fails.
#
#   python3 test/archive.py          exits 0 when every check passed

import base64, importlib.machinery, importlib.util, json, os, shutil, subprocess, sys, time, uuid
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import homes

home = homes.home("archive")
os.environ.update(
    HOME=home,
    XDG_STATE_HOME=home + "/state",
    XDG_CONFIG_HOME=home + "/config",
    AMARCHY_WORK=home + "/Work",
    GIT_AUTHOR_NAME="t",
    GIT_AUTHOR_EMAIL="t@t",
    GIT_COMMITTER_NAME="t",
    GIT_COMMITTER_EMAIL="t@t",
)
loader = importlib.machinery.SourceFileLoader(
    "amarchy_under_test", str(Path(__file__).resolve().parent.parent / "bin/amarchy")
)
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)

failed = []


def check(ok, what):
    print(f"  {'ok  ' if ok else 'FAIL'} {what}")
    if not ok:
        failed.append(what)


def git(*a, cwd):
    r = subprocess.run(["git", *a], cwd=cwd, capture_output=True, text=True)
    assert r.returncode == 0, (a, r.stderr)
    return r.stdout.strip()


def make_transcript(path, conv_id, messages):
    pdir = am.projects_dir(path)
    pdir.mkdir(parents=True, exist_ok=True)
    f = pdir / f"{conv_id}.jsonl"
    lines = []
    parent = None
    for i, m in enumerate(messages):
        rec_id = m.get("uuid") or str(uuid.uuid4())
        ts = m.get("ts") or "2026-12-15T12:00:00.000Z"
        rec = {
            "type": m["type"],
            "uuid": rec_id,
            "parentUuid": parent,
            "sessionId": conv_id,
            "timestamp": ts,
            "message": {"role": m["type"], "content": m["content"]},
        }
        if m.get("model"):
            rec["message"]["model"] = m["model"]
        lines.append(json.dumps(rec))
        parent = rec_id
    f.write_text("\n".join(lines) + "\n")
    return f


# Set up a real project repo.
repo = Path(home) / "Work" / "proj"
repo.mkdir(parents=True)
git("init", "-q", "-b", "main", cwd=repo)
(repo / "a.txt").write_text("hello\n")
git("add", ".", cwd=repo)
git("commit", "-qm", "initial", cwd=repo)

now = int(time.time())

# 1. Backfill from missions.jsonl: last 30 days imported (Claude, Gemini, Codex),
# older than 30 days skipped, active sessions skipped.
claude_conv = str(uuid.uuid4())
gemini_conv = str(uuid.uuid4())
codex_conv = str(uuid.uuid4())
old_conv = str(uuid.uuid4())

w_claude = am.WORKTREES / "proj" / "past-claude"
w_gemini = am.WORKTREES / "proj" / "past-gemini"
w_codex = am.WORKTREES / "proj" / "past-codex"
w_old = am.WORKTREES / "proj" / "past-old"

make_transcript(w_claude, claude_conv, [
    {"type": "user", "content": "Fix the header"},
    {"type": "assistant", "content": "Fixed the header spacing.\n\n```goal state=\"done\"\nFix header spacing\n```"},
])
make_transcript(w_gemini, gemini_conv, [
    {"type": "user", "content": "Check auth"},
    {"type": "assistant", "content": "Auth looks solid."},
])
am.agy_conversation_file(gemini_conv).parent.mkdir(parents=True, exist_ok=True)
am.agy_conversation_file(gemini_conv).write_text("db")

make_transcript(w_codex, codex_conv, [
    {"type": "user", "content": "Add test"},
    {"type": "assistant", "content": "Added test suite.", "model": "gpt-6.3-astra"},
])
codex_dir = am.codex_home() / "sessions/2026/12/15"
codex_dir.mkdir(parents=True, exist_ok=True)
(codex_dir / f"rollout-{codex_conv}.jsonl").write_text("{}\n")

make_transcript(w_old, old_conv, [
    {"type": "user", "content": "Ancient"},
    {"type": "assistant", "content": "Too old."},
])

am.MISSIONS.parent.mkdir(parents=True, exist_ok=True)
am.MISSIONS.write_text("\n".join(json.dumps(x) for x in [
    {"at": now - 2 * 86400, "id": "proj-past-claude", "repo": "proj", "task": "Header: spacing", "created": now - 3 * 86400, "merged": 1},
    {"at": now - 5 * 86400, "id": "proj-past-gemini", "repo": "proj", "task": "Auth: audit", "created": now - 6 * 86400, "merged": 0},
    {"at": now - 10 * 86400, "id": "proj-past-codex", "repo": "proj", "task": "Tests: unit", "created": now - 11 * 86400, "merged": 1},
    {"at": now - 35 * 86400, "id": "proj-past-old", "repo": "proj", "task": "Old: expired", "created": now - 36 * 86400, "merged": 1},
]) + "\n")

items = am.archive_list()
by_id = {x["id"]: x for x in items}
check(len(items) == 3, f"backfill imported 3 recent missions and skipped 35d-old one ({len(items)})")
check(by_id["proj-past-claude"]["harness"] == "claude" and by_id["proj-past-claude"]["merged"] == 1
      and "Fixed the header spacing." in by_id["proj-past-claude"]["said"]
      and by_id["proj-past-claude"]["goal"] == "Fix header spacing",
      f"Claude backfill metadata & tail info ({by_id['proj-past-claude']})")
check(by_id["proj-past-gemini"]["harness"] == "gemini", f"Gemini backfill detected ({by_id['proj-past-gemini']['harness']})")
check(by_id["proj-past-codex"]["harness"] == "codex", f"Codex backfill detected ({by_id['proj-past-codex']['harness']})")
check("proj-past-old" not in by_id, "mission older than 30 days not backfilled")

# Verify hardlink used zero extra inode duplication on the same filesystem.
src_inode = (am.projects_dir(w_claude) / f"{claude_conv}.jsonl").stat().st_ino
arch_inode = (am.ARCHIVE / "proj-past-claude.jsonl").stat().st_ino
check(src_inode == arch_inode, "archived transcript is hardlinked (zero duplicate disk space)")

# 2. Reading archived transcript & embedded image still works even after Claude Code prunes ~/.claude/projects!
img_bytes = b"\x89PNG\r\n\x1a\nfake"
img_rec_id = "rec-img-12345678"
live_conv = str(uuid.uuid4())
w_live = am.WORKTREES / "proj" / "live-feat"
git("worktree", "add", "-q", "-b", "live-feat", str(w_live), "main", cwd=repo)
(w_live / "feat.txt").write_text("unmerged work\n")
git("add", ".", cwd=w_live)
git("commit", "-qm", "wip feature", cwd=w_live)

live_s = {
    "id": "proj-live-feat",
    "repo": "proj",
    "name": "live-feat",
    "branch": "live-feat",
    "base": "main",
    "path": str(w_live),
    "title": "Feature: live archive test",
    "created": now - 1200,
    "engine": "chat",
}
am.save_session(live_s)
am.set_conversation_id("proj-live-feat", live_conv)
am.agent_remember("proj-live-feat", model="claude-opus-4-6", effort="high", mode="auto")
am.write_file(am.claude_dir("proj-live-feat") / "title", "Live feature work")
make_transcript(w_live, live_conv, [
    {"type": "user", "uuid": img_rec_id, "content": [
        {"type": "text", "text": "Look at this screenshot"},
        {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": base64.b64encode(img_bytes).decode()}},
    ]},
    {"type": "assistant", "content": "Got it, built the feature.\n\n```goal state=\"done\"\nBuild live feature\n```"},
])

# Archive it (as close() does), remove worktree and claude_dir, keeping the unmerged branch.
archived = am.archive_save(live_s)
check(archived is not None and archived["model"] == "claude-opus-4-6" and archived["effort"] == "high" and archived["mode"] == "auto",
      f"archive_save captured chosen model/effort/mode ({archived})")
(am.SESSIONS / "proj-live-feat.json").unlink()
git("worktree", "remove", str(w_live), cwd=repo)
shutil.rmtree(am.claude_dir("proj-live-feat"), ignore_errors=True)
# Simulate Claude Code's 30-day cleanup deleting ~/.claude/projects/<dir>/<conv>.jsonl!
(am.projects_dir(w_live) / f"{live_conv}.jsonl").unlink()
check(not (am.projects_dir(w_live) / f"{live_conv}.jsonl").exists(), "original Claude projects jsonl deleted")

tr = am.archive_transcript("proj-live-feat")
check(tr is not None and len(tr["items"]) >= 2 and tr["item"]["has_branch"] is True,
      f"archive_transcript still readable after original jsonl pruned ({tr and len(tr['items'])}, branch={tr and tr['item']['has_branch']})")
img = am.archive_image("proj-live-feat", img_rec_id, 0)
check(img == ("image/png", img_bytes), "archive_image serves embedded image from archived transcript")

# 3. Summary & search
summ = am.archive_summary()
check(summ["count"] == 4 and summ["by_repo"].get("proj") == 4 and summ["days"] == 30,
      f"archive_summary counts accurately ({summ})")
found = am.search_archived("live archive")
check(len(found) == 1 and found[0]["id"] == "proj-live-feat", f"search_archived finds mission by title ({found})")
found_said = am.search_archived("header spacing")
check(len(found_said) == 1 and found_said[0]["id"] == "proj-past-claude", f"search_archived finds mission by last reply ({found_said})")

# 4. Revive with kept unmerged branch: restores jsonl, claude_dir, worktree, and branch commits!
sid, err = am.archive_revive("proj-live-feat", start=False)
check(sid == "proj-live-feat" and err is None, f"archive_revive succeeded ({sid}, {err})")
check((am.projects_dir(w_live) / f"{live_conv}.jsonl").is_file(), "revive restored pruned transcript back to ~/.claude/projects")
check(am.conversation_id("proj-live-feat") == live_conv, "revive restored conversation id")
chosen = json.loads((am.claude_dir("proj-live-feat") / "chosen.json").read_text())
check(chosen == {"model": "claude-opus-4-6", "effort": "high", "mode": "auto"}, f"revive restored chosen.json ({chosen})")
check("proj-live-feat" not in {x["id"] for x in am.archive_list()}, "active revived session hidden from archive_list")
# Run make_worktree + setup drop (without tmux).
mw_err = am.make_worktree(am.session("proj-live-feat"))
check(mw_err is None and (w_live / "feat.txt").read_text() == "unmerged work\n",
      f"revived worktree reattached kept unmerged branch with commits intact ({mw_err})")
s_now = am.session("proj-live-feat")
if s_now.pop("reviving", None):
    am.save_session(s_now)
    am.archive_drop("proj-live-feat")
check(not (am.ARCHIVE / "proj-live-feat.json").exists() and not (am.ARCHIVE / "proj-live-feat.jsonl").exists(),
      "archive files removed after successful setup")

# 5. Revive a merged mission whose branch was deleted: cuts a fresh branch off main!
sid2, err2 = am.archive_revive("proj-past-claude", start=False)
check(sid2 == "proj-past-claude" and err2 is None, f"revive merged backfilled mission ({sid2}, {err2})")
s2 = am.session("proj-past-claude")
check(s2["title"] == "Header: spacing" and am.conversation_id("proj-past-claude") == claude_conv,
      f"backfilled mission preserved title and conversation ({s2})")
mw_err2 = am.make_worktree(s2)
check(mw_err2 is None and (w_claude / "a.txt").read_text() == "hello\n",
      f"merged mission worktree cut cleanly off main ({mw_err2})")

# 6. If setup fails (e.g. repo missing), archive stays intact and isn't lost!
bad_rec = json.loads((am.ARCHIVE / "proj-past-gemini.json").read_text())
bad_rec["repo"] = "missing-repo"
am.write_file(am.ARCHIVE / "proj-past-gemini.json", json.dumps(bad_rec))
sid_bad, err_bad = am.archive_revive("proj-past-gemini", start=False)
check(sid_bad is None and "isn't on this machine" in (err_bad or ""), f"revive refuses missing repo cleanly ({err_bad})")
check((am.ARCHIVE / "proj-past-gemini.json").exists(), "archive preserved on revive error")

# 7. Auto-expiry after 30 days: expires cleanly and removes both .json and .jsonl.
exp_rec = json.loads((am.ARCHIVE / "proj-past-codex.json").read_text())
exp_rec["archived_at"] = now - (am.ARCHIVE_DAYS * 86400 + 60)
am.write_file(am.ARCHIVE / "proj-past-codex.json", json.dumps(exp_rec))
pruned = am.archive_prune(now=now)
check(pruned == 1, f"archive_prune removed 1 expired mission ({pruned})")
check(not (am.ARCHIVE / "proj-past-codex.json").exists() and not (am.ARCHIVE / "proj-past-codex.jsonl").exists(),
      "expired mission .json and .jsonl both deleted")
check("proj-past-codex" not in {x["id"] for x in am.archive_list()}, "expired mission gone from archive_list")
check(am.archive_read("proj-past-codex") is None, "archive_read returns None for expired mission")

# 8. CLI `amarchy archive --json` runs cleanly.
am.write_file(am.ARCHIVE / "proj-past-gemini.json", json.dumps({**bad_rec, "repo": "proj"}))
am._archive_cache["stamp"] = None
import io, contextlib
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    rc = am.cmd_archive(["--json"])
cli_items = json.loads(buf.getvalue())
check(rc == 0 and any(x["id"] == "proj-past-gemini" for x in cli_items), f"cmd_archive --json works ({len(cli_items)} items)")

print(f"\n{'PASS' if not failed else 'FAIL'} ({len(failed)} failed)")
sys.exit(1 if failed else 0)
