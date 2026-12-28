# Closing (completing) a chat, without a browser: it closes for good, however
# its delete was stopped. On 2026-12-16 the app restarted for an update while
# `git worktree remove` was deleting a chat's folder: git no longer knew what
# was left of it as a worktree, every close after failed with nobody told, and
# the chat came back each time the app was opened, 15 completions long. Now
# its folder goes in one step (worktree_drop), one left half deleted closes
# (and only one with no work in it, unasked), and a chat that can't close says
# why on its card (close_error) and isn't written down as completed.
#
#   python3 test/close.py            exits 0 when every check passed

import contextlib, importlib.machinery, importlib.util, io, json, os, shutil, subprocess, sys
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import homes

home = homes.home("close")
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config", AMARCHY_WORK=home + "/Work",
                  GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@t", GIT_COMMITTER_NAME="t", GIT_COMMITTER_EMAIL="t@t")
for k in ("AMARCHY", "AMARCHY_SESSION", "AMARCHY_WORKTREES", "GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"):
    os.environ.pop(k, None)
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", str(Path(__file__).resolve().parent.parent / "bin/amarchy"))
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


# No tmux, no Claude: the rest of a close is the real one.
am.host_pane = am.term_pane = lambda s: None
am.host_stop = lambda s: None
am.stop_background = lambda s, only_idle=True: None
am.detach = lambda argv: None       # (the reap is run by each test, when it wants it)
told = []
am.mission_tell = lambda s, closed=False: told.append((s["id"], closed))

repo = Path(home) / "Work" / "proj"
repo.mkdir(parents=True)
git("init", "-q", "-b", "main", cwd=repo)
(repo / ".gitignore").write_text("node_modules/\n")
(repo / "a.txt").write_text("hello\n")
(repo / "sub").mkdir()
(repo / "sub/.gitignore").write_text("out/\n")
(repo / "sub/b.txt").write_text("b\n")
git("add", ".", cwd=repo)
git("commit", "-qm", "initial", cwd=repo)


def mk(name):
    """A chat, its worktree with files git ignores (what a delete takes long over)."""
    path = am.WORKTREES / "proj" / name
    git("worktree", "add", "-q", "-b", name, str(path), "main", cwd=repo)
    for d in ("node_modules/x", "sub/out"):
        (path / d).mkdir(parents=True)
        (path / d / "big.js").write_text("x")
    s = {"id": f"proj-{name}", "repo": "proj", "name": name, "branch": name, "base": "main", "path": str(path),
         "title": name, "created": 1, "engine": "chat"}
    am.save_session(s)
    return s, path


def reap(s):
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        code = am.cmd_reap(s["id"])
    return code, err.getvalue()


def missions(s):
    lines = am.MISSIONS.read_text().splitlines() if am.MISSIONS.exists() else []
    return [r for r in map(json.loads, lines) if r["id"] == s["id"] and not r.get("kind")]


def gone(s, path):
    return (not am.session(s["id"]) and not path.exists() and not (am.CLOSING / f"{s['id']}.json").exists()
            and str(path) not in git("worktree", "list", cwd=repo))


def trash():
    return [x.name for x in (am.WORKTREES / "proj" / am.TRASH).glob("*")]


print("a chat closes")
s, path = mk("plain")
check(am.close(s["id"]) is None and not am.session(s["id"]), "off the list at once")
check(not missions(s) and not told, "not written down as completed before it is")
check(reap(s) == (0, "") and gone(s, path) and not trash(), "its folder gone, git's record of it too, nothing left in the trash")
check(not git("branch", "--list", "plain", cwd=repo), "its merged branch gone")
check(len(missions(s)) == 1 and told == [(s["id"], True)], f"completed once, its agent told ({missions(s)}, {told})")

print("half deleted by the amarchy before (the app restarted while git was deleting it)")
s, path = mk("half")
for f in (".git", ".gitignore", "a.txt", "sub/.gitignore", "sub/b.txt"):
    (path / f).unlink()
git("worktree", "prune", cwd=repo)
check(subprocess.run(["git", "worktree", "remove", str(path)], cwd=repo, capture_output=True).returncode != 0, "git itself won't remove it")
check(am.uncommitted(s) == [] and am.app_closing(s)["changes"] == 0, f"nothing in it to lose: only what git ignores ({am.uncommitted(s)})")
check(am.close(s["id"]) is None and reap(s) == (0, "") and gone(s, path) and not trash(), "it closes, for good")
check(len(missions(s)) == 1, "completed once")

print("half deleted, with work in it")
s, path = mk("work")
for f in (".git", ".gitignore", "a.txt"):
    (path / f).unlink()
git("worktree", "prune", cwd=repo)
(path / "new.txt").write_text("written since\n")
(path / "sub/b.txt").write_text("changed since\n")
left = am.uncommitted(s)
check(sorted(l[3:] for l in left) == ["new.txt", "sub/b.txt"], f"its new and its changed file, not what the delete took ({left})")
check(am.close(s["id"]) == "uncommitted changes" and am.session(s["id"]) and (path / "new.txt").exists(), "asked first")
check(am.close(s["id"], force=True) is None and reap(s) == (0, "") and gone(s, path), "discarded when you say so")

print("its project cloned again: its worktree points nowhere")
s, path = mk("orphan")
git("commit", "-q", "--allow-empty", "-m", "x", cwd=path)
shutil.rmtree(repo / ".git/worktrees/orphan")
git("branch", "-D", "orphan", cwd=repo)
check(am.uncommitted(s) == [], "compared with its base: nothing changed")
(path / "a.txt").write_text("mine\n")
check([l[3:] for l in am.uncommitted(s)] == ["a.txt"], "its changed file is work")
s2 = {**s, "base": "nowhere"}
check(len(am.uncommitted(s2)) == 1, "nothing to compare with: any file is work")
(path / "a.txt").write_text("hello\n")
check(am.close(s["id"]) is None and reap(s) == (0, "") and gone(s, path), "it closes")

print("stopped halfway (the app restarting), at each step")


class Killed(BaseException):
    pass


def killed(*a, **k):
    raise Killed


def reap_killed_at(s, name):
    real = getattr(am, name)
    setattr(am, name, killed)
    try:
        am.cmd_reap(s["id"])
        return False
    except Killed:
        return True
    finally:
        setattr(am, name, real)


for step in ("mission_merges", "worktree_drop", "mission_done", "set_trust", "trash_empty"):
    s, path = mk(f"cut-{step.replace('_', '-')}")
    am.close(s["id"])
    check(reap_killed_at(s, step) and not am.session(s["id"]), f"{step}: stopped there, not back in the list")
    whole = (path / "node_modules/x/big.js").exists() and (path / "a.txt").exists()
    check(whole or not path.exists(), f"{step}: its folder whole, or gone")
    again = reap(s)     # (resume_closing, as the app starts)
    am.trash_empty()    # (app_serve, the same)
    check(again == (0, "") and gone(s, path) and not trash(), f"{step}: finished the next time ({again}, {trash()})")
s, path = mk("cut-between")
am.close(s["id"])
am.save_session(s)      # stopped after its closing file, before its row went
check(reap(s) == (0, "") and gone(s, path), "stopped between its two files: gone all the same")

print("folders it may not write in")
s, path = mk("readonly")
(path / "node_modules/x").chmod(0o555)
path.chmod(0o555)
check(am.close(s["id"]) is None and reap(s) == (0, "") and gone(s, path) and not trash(), "closed, and deleted")

print("one that can't close says why")
s, path = mk("locked")
git("worktree", "lock", str(path), cwd=repo)
told.clear()
am.close(s["id"])
code, err = reap(s)
row = am.session(s["id"]) or {}
check(code == 1 and "locked" in err and "locked" in (row.get("close_error") or {}).get("error", ""), f"back in the list, with why ({row.get('close_error')})")
check((path / "a.txt").exists() and not missions(s) and not told, "whole, not written down as completed, no agent told it was")
check(not (am.ARCHIVE / f"{s['id']}.json").exists(), "not in Archived")
check(am.cmd_close([s["id"], "--dismiss"]) == 0 and "close_error" not in am.session(s["id"]), "--dismiss: read, off its card")
with contextlib.redirect_stderr(io.StringIO()):
    check(am.cmd_close(["--dismiss"]) == 1 and am.cmd_close(["proj-nope", "--dismiss"]) == 1 and am.cmd_close([s["id"], "--dismiss", "--force"]) == 1
          and am.session(s["id"]), "--dismiss needs its chat, and closes nothing")
am.close(s["id"]), reap(s)
git("worktree", "unlock", str(path), cwd=repo)
check(am.close(s["id"]) is None and "close_error" not in json.loads((am.CLOSING / f"{s['id']}.json").read_text()), "completed again: a clean start")
check(reap(s) == (0, "") and gone(s, path) and len(missions(s)) == 1, "and it closes, completed once")

s, path = mk("late")
am.close(s["id"])
(path / "late.txt").write_text("written as it closed\n")
code, err = reap(s)
check(code == 1 and (path / "late.txt").exists() and "uncommitted" in am.session(s["id"])["close_error"]["error"], "written to after it was looked at: kept, and said")

print("never the project's own checkout")
s = {"id": "proj-main", "repo": "proj", "name": "main", "branch": "main", "base": "main", "path": str(repo), "title": "m", "created": 1, "engine": "chat"}
am.save_session(s)
am.close(s["id"], force=True)
code, err = reap(s)
check(code == 1 and (repo / "a.txt").exists() and (repo / ".git").is_dir(), f"left where it is ({err.strip()})")

if failed:
    print(f"\n{len(failed)} failed:\n  " + "\n  ".join(failed))
    sys.exit(1)
print("\nall passed")
