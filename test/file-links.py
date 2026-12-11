#!/usr/bin/env python3
"""File links (file:///...) in replies: parsed cleanly for previews, search,
word counts and brief rows, and read safely for the app's file sheet (text
windowing, huge files, folders, pictures, binary, missing, outside home/tmp,
symlinks and secrets).

    python3 test/file-links.py
"""
import importlib.machinery
import importlib.util
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import homes      # (test/homes.py: its home gone with it, however it ends)

home = homes.home("file-links")
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config")
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", str(Path(__file__).resolve().parent.parent / "bin/amarchy"))
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)

failed = []


def check(ok, what):
    print(f"  {'ok  ' if ok else 'FAIL'} {what}")
    if not ok:
        failed.append(what)


# ---- parse_file_url

p = am.parse_file_url("file:///home/ja/Work/.worktrees/houston-os/feral-graeber/packages/engine/src/documents.ts#L168-L176")
check(p == {"path": "/home/ja/Work/.worktrees/houston-os/feral-graeber/packages/engine/src/documents.ts",
            "start": 168, "end": 176, "dir": False}, f"range #L168-L176 ({p})")

p = am.parse_file_url("file:///home/ja/Work/notes.md#L10")
check(p == {"path": "/home/ja/Work/notes.md", "start": 10, "end": 10, "dir": False}, f"single line #L10 ({p})")

p = am.parse_file_url("file:///home/ja/Work/notes.md#L10C5-L20C12")
check(p == {"path": "/home/ja/Work/notes.md", "start": 10, "end": 20, "dir": False}, f"line + column ({p})")

p = am.parse_file_url("file:///home/ja/Work/notes.md:12-18")
check(p == {"path": "/home/ja/Work/notes.md", "start": 12, "end": 18, "dir": False}, f"colon range ({p})")

p = am.parse_file_url("file:///home/ja/My%20Files/my%20file.md#L4")
check(p == {"path": "/home/ja/My Files/my file.md", "start": 4, "end": 4, "dir": False}, f"percent-decoded path ({p})")

p = am.parse_file_url("file://localhost/tmp/a.py#L20-L10")
check(p == {"path": "/tmp/a.py", "start": 10, "end": 20, "dir": False}, f"localhost + reversed range ({p})")

p = am.parse_file_url("file:///tmp/src/")
check(p == {"path": "/tmp/src/", "start": None, "end": None, "dir": True}, f"directory ({p})")

check(am.parse_file_url("https://example.com/a") is None and am.parse_file_url("javascript:alert(1)") is None,
      "non-file URLs ignored")

# ---- plain_links

sample = (
    "In [documents.ts](file:///home/ja/Work/.worktrees/houston-os/feral-graeber/packages/engine/src/documents.ts#L168-L176) "
    "and [file-notes.ts](file:///home/ja/Work/.worktrees/houston-os/feral-graeber/packages/engine/src/file-notes.ts#L12-L43), "
    "Gemini reads the photo **once** before the agent runs:"
)
check(am.plain_links(sample) == "In documents.ts:168-176 and file-notes.ts:12-43, Gemini reads the photo **once** before the agent runs:",
      f"markdown file links collapsed cleanly ({am.plain_links(sample)})")

check(am.plain_links("See [`documents.ts`](file:///a/b/documents.ts#L10-L12) and `[raw.ts](file:///a/b/raw.ts#L1)`.")
      == "See documents.ts:10-12 and `[raw.ts](file:///a/b/raw.ts#L1)`.",
      "backticks inside label unwrapped; inline code spans preserved")

check(am.plain_links("[documents.ts:168-176](file:///a/b/documents.ts#L168-L176)") == "documents.ts:168-176",
      "line range already in label not duplicated")

check(am.plain_links("[/home/ja/Work/src/documents.ts](file:///home/ja/Work/src/documents.ts#L5)") == "documents.ts:5",
      "absolute path label shortened to basename")

check(am.plain_links("See file:///home/ja/Work/documents.ts#L12-L14.") == "See documents.ts:12-14.",
      "bare file:/// URL collapsed without eating trailing period")

check(am.plain_links("[my file.md](<file:///home/ja/My Files/my file.md#L3>)") == "my file:3",
      "angle-bracketed .md link drops .md and keeps line")

check(am.plain_links("[components.md](file:///home/ja/docs/components.md#L92) and [README.md](file:///home/ja/README.md) and [.md](file:///home/ja/.md)")
      == "components:92 and README and .md",
      "drops .md at the end unless stem would be empty")

# ---- app_icons & Nerd Font flag in theme.css
icons = am.app_icons()
check({0xF06E6, 0xF031E, 0xF0354, 0xE73C, 0xE749}.issubset(icons),
      f"app_icons sweeps filetype glyphs from chat.js ({len(icons)} total)")
check("--fileref-ic: inline-block;" in am.app_theme_css(), "theme.css enables --fileref-ic on Nerd Font")
orig_choice = am.look_choice
am.look_choice = lambda: {**orig_choice(), "font": "system"}
am._worn.clear()
try:
    check("--fileref-ic" not in am.app_theme_css(), "theme.css omits --fileref-ic on System font")
finally:
    am.look_choice = orig_choice
    am._worn.clear()

# ---- reply_outline / reply_issues / last_words / search_snippet

long_link = "[documents.ts](file:///home/ja/Work/.worktrees/houston-os/feral-graeber/packages/engine/src/documents.ts#L168-L176)"
long_link2 = "[file-notes.ts](file:///home/ja/Work/.worktrees/houston-os/feral-graeber/packages/engine/src/file-notes.ts#L12-L43)"
reply_with_links = (
    f"Fixed photo loading in {long_link} and {long_link2}.\n\n"
    f"```brief\n"
    f"Checked: Read {long_link} and {long_link2} on phone and wide\n"
    f"You: Nothing\n"
    f"```\n\n"
    f"## Updated {long_link}\n\n"
    f"Reads photos once.\n\n"
    f"```goal state=\"done\"\nFix photo loading\n```"
)
issues, has_goal = am.reply_issues(reply_with_links)
check(issues == [] and has_goal, f"long file:// URLs don't trip brief/heading/word limits ({issues})")
o = am.reply_outline(reply_with_links)
check(o["lead"] < 15 and o["sections"][0]["title"] == "Updated documents.ts:168-176",
      f"outline measures visible text ({o})")

# last_words + search_snippet
f = Path(home) / "chat.jsonl"
f.write_text(json.dumps({
    "type": "assistant", "uuid": "u1", "timestamp": "2026-12-10T22:00:00.000Z",
    "message": {"content": [{"type": "text", "text": sample}]},
}) + "\n")
saved = (am.transcript, am.turns_hidden)
am.transcript, am.turns_hidden = (lambda _s: f), (lambda _s: ([], None))
try:
    w = am.last_words({"id": "x", "path": home})
    check(w["said"] == "In documents.ts:168-176 and file-notes.ts:12-43, Gemini reads the photo once before the agent runs:",
          f"last_words preview is clean ({w['said']})")
finally:
    am.transcript, am.turns_hidden = saved

snip = am.search_snippet(sample, sample.lower(), ["photo"])
check("file://" not in snip and "file-notes.ts:12-43" in snip and "photo" in snip,
      f"search_snippet hides file:// URL ({snip})")
snip2 = am.search_snippet(sample, sample.lower(), ["documents.ts"])
check("file://" not in snip2 and "documents.ts:168-176" in snip2,
      f"search_snippet around filename ({snip2})")

# ---- session_file_view

proj = Path(home) / "worktree"
src_dir = proj / "packages" / "engine" / "src"
src_dir.mkdir(parents=True)
doc_lines = [f"export const line_{i} = {i};" for i in range(1, 321)]
doc_file = src_dir / "documents.ts"
doc_file.write_text("\n".join(doc_lines) + "\n")

code, d = am.session_file_view(str(doc_file), base=str(proj), start=168, end=176)
check(code == 200 and d["kind"] == "text" and d["name"] == "documents.ts"
      and d["short"] == "packages/engine/src/documents.ts"
      and d["total"] == 320 and d["start"] == 168 and d["end"] == 176
      and d["from"] == 108 and d["to"] == 320 and d["lines"][168 - d["from"]] == "export const line_168 = 168;",
      f"windowed text file around lines 168-176 ({code}, from={d.get('from')}, to={d.get('to')}, short={d.get('short')})")

code, d2 = am.session_file_view(str(doc_file), base=str(proj), offset=1, limit=107)
check(code == 200 and d2["from"] == 1 and d2["to"] == 107 and len(d2["lines"]) == 107
      and d2["lines"][0] == "export const line_1 = 1;",
      f"offset/limit pagination ({code}, {d2.get('from')}..{d2.get('to')})")

# Relative path resolved against base
code, drel = am.session_file_view("packages/engine/src/documents.ts", base=str(proj), start=5, end=5)
check(code == 200 and drel["name"] == "documents.ts" and drel["start"] == 5, "relative path resolves against chat base")

# Large file (> 2 MB) streamed cleanly
big = proj / "huge.log"
big_chunk = ("x" * 99 + "\n") * 25000      # 2.5 MB, 25,000 lines
big.write_text(big_chunk)
code, dbig = am.session_file_view(str(big), base=str(proj), start=22000, end=22005)
check(code == 200 and dbig["kind"] == "text" and dbig["from"] <= 22000 <= dbig["to"] and len(dbig["lines"]) <= am.FILE_VIEW_PAGE,
      f"large >2MB file streams cleanly to deep line ({code}, {dbig.get('from')}..{dbig.get('to')}, lines={len(dbig.get('lines', []))})")

# Directory listing (dirs first)
(src_dir / "nested").mkdir()
(src_dir / "alpha.ts").write_text("export const a = 1;\n")
code, ddir = am.session_file_view(str(src_dir), base=str(proj))
names = [(e["name"], e["dir"]) for e in ddir["entries"]]
check(code == 200 and ddir["kind"] == "dir" and names[0] == ("nested", True)
      and ("alpha.ts", False) in names and ("documents.ts", False) in names and ddir["parent"] == str(src_dir.parent),
      f"directory listing sorted dirs first ({names})")

# Image and binary
pic = proj / "shot.png"
pic.write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 32)
code, dpic = am.session_file_view(str(pic), base=str(proj))
check(code == 200 and dpic["kind"] == "image" and dpic["mime"] == "image/png", f"image file ({dpic})")

binf = proj / "data.bin"
binf.write_bytes(b"ELF\x00\x01\x02\x03")
code, dbin = am.session_file_view(str(binf), base=str(proj))
check(code == 200 and dbin["kind"] == "binary", f"binary file ({dbin})")

# Missing, outside allowed roots, symlink escape, and secrets guard
check(am.session_file_view(str(proj / "gone.ts"), base=str(proj))[0] == 404, "missing file -> 404")
check(am.session_file_view("/etc/passwd", base=str(proj))[0] == 403, "outside home/tmp -> 403")
esc_link = proj / "evil.txt"
esc_link.symlink_to("/etc/passwd")
check(am.session_file_view(str(esc_link), base=str(proj))[0] == 403, "symlink outside home/tmp -> 403")

am.SECRETS.mkdir(parents=True, exist_ok=True)
sec = am.SECRETS / "all.env"
sec.write_text("SECRET=1\n")
check(am.session_file_view(str(sec), base=str(proj)) == (403, "Secrets aren't shown here"),
      "secrets folder blocked -> 403")
code, dparent = am.session_file_view(str(am.SECRETS.parent), base=str(proj))
check(code == 200 and not any(e["name"] == am.SECRETS.name for e in dparent["entries"]),
      "secrets folder hidden from parent directory listing")

print("\nAll passed." if not failed else f"\n{len(failed)} failed:\n  " + "\n  ".join(failed))
raise SystemExit(1 if failed else 0)
