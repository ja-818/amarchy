#!/usr/bin/env python3
"""omarchy/install.sh in a home of its own, on Omarchy 4's own config files:
the Ⓐ plugin linked and put on the bar once, Super+Shift+R loaded from
hyprland.lua, Amarchy in the Omarchy menu (read by Omarchy's own menu parser),
what an amarchy from before left taken away, nothing changed on a second run,
and --uninstall leaving the files as they were.

Needs a checkout of Omarchy (basecamp/omarchy, branch quattro) in
OMARCHY_SRC (default /tmp/omarchy-src/omarchy), and node for its menu parser.
The running shell and Hyprland are fakes that log what they're asked (and the
shell writes shell.json as the real one would).

    python3 test/omarchy-install.py
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import atexit
import ctypes
import select
import signal
import struct
import threading
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent)); import homes      # (test/homes.py: a kill ends it as an exit does, its folders gone)

REPO = Path(__file__).resolve().parent.parent
SRC = Path(os.environ.get("OMARCHY_SRC", "/tmp/omarchy-src/omarchy"))
failed = []


def check(what, ok, detail=""):
    print(("ok   " if ok else "FAIL ") + what + (f": {detail}" if detail and not ok else ""))
    if not ok:
        failed.append(what)


# The running shell: logs each call; putBarWidget, moveBarWidget and
# setPluginEnabled write shell.json the way the shell does (a section's place
# as Omarchy's PluginRegistry.barTarget picks it: after its anchor, else at
# its end), unless SHELL_DOWN is there (no shell: it says so, as
# omarchy-shell does) or NOT_ANSWERING (one that times out); NO_MOVE: an
# Omarchy without moveBarWidget.
FAKE_SHELL = r'''#!/usr/bin/env python3
import json, os, signal, subprocess, sys
from pathlib import Path
home = Path(os.environ["HOME"])
def rebuild(keep=False):
    # The bar rebuilt the Ⓐ: its processes (amarchy bar --follow) end (keep:
    # outlive it), and as many new ones start.
    pids = (home / "bar-pids").read_text().split() if (home / "bar-pids").exists() else []
    for pid in [] if keep else pids:
        try:
            os.kill(int(pid), signal.SIGTERM)
        except OSError:
            pass
    new = [str(subprocess.Popen(["sleep", "600"], start_new_session=True).pid) for _ in pids]
    (home / "bar-pids").write_text(" ".join(new))
    with open(os.environ["ALL_BAR_PIDS"], "a") as f:
        f.write(" ".join(new) + "\n")
if sys.argv[1:2] == ["__rebuild"]:
    rebuild(keep="--keep" in sys.argv)
    sys.exit(0)
with open(home / "shell-calls", "a") as f:
    f.write(" ".join(sys.argv[1:]) + "\n")
with open(home / "shell-env", "a") as f:
    f.write(os.environ.get("OMARCHY_PATH", "") + "\n")
if (home / "SHELL_DOWN").exists():
    sys.stderr.write("omarchy-shell is not running\n")
    sys.exit(1)
# Running, but not reachable from here (as from a unit without the session's
# environment): omarchy-shell says "not running" though it is.
if (home / "UNREACHABLE").exists():
    sys.stderr.write("omarchy-shell is not running\n")
    sys.exit(1)
# Omarchy 4.5: no reloadPlugins over IPC.
if (home / "OLD_SHELL").exists() and sys.argv[1:3] == ["shell", "reloadPlugins"]:
    print("Function not found.")
    sys.exit(1)
# reloadPlugins rebuilds the Ⓐ, unless RELOAD_NOOP (a shell that answers and
# keeps the code it has).
if sys.argv[1:3] == ["shell", "reloadPlugins"]:
    if not (home / "RELOAD_NOOP").exists():
        rebuild()
    print("ok")
    sys.exit(0)
if (home / "NOT_ANSWERING").exists():
    sys.stderr.write("omarchy-shell is not responding\n")
    sys.exit(1)
args = [a for a in sys.argv[1:] if a != "-q"]
conf = home / ".config/omarchy/shell.json"
ANCHORS = {"left": "omarchy.workspaces", "centerEnd": "omarchy.weather", "right": "omarchy.tray"}
def place(c, section, entry):
    ws = c["bar"]["layout"].setdefault(section, [])
    ids = [w.get("id") for w in ws]
    at = ids.index(ANCHORS[section]) + 1 if ANCHORS.get(section) in ids else len(ws)
    ws.insert(at, entry)
if args[:2] == ["shell", "putBarWidget"]:
    c = json.loads(conf.read_text())
    ids = [w.get("id") for ws in c["bar"]["layout"].values() for w in ws]
    if args[2] not in ids:
        place(c, json.loads(args[3])["section"], {"id": args[2]})
        conf.write_text(json.dumps(c, indent=2) + "\n")
    print("ok")
elif args[:2] == ["shell", "moveBarWidget"] and not (home / "NO_MOVE").exists():
    c = json.loads(conf.read_text())
    where = json.loads(args[3])
    ws = c["bar"]["layout"].get(where["fromSection"], [])
    ids = [w.get("id") for w in ws]
    if args[2] not in ids:
        print("could not find widget " + args[2])
    else:
        entry = ws.pop(ids.index(args[2]))
        place(c, where["section"], entry)
        conf.write_text(json.dumps(c, indent=2) + "\n")
        print("ok")
elif args[:2] == ["shell", "moveBarWidget"]:
    print("unknown method")
elif args[:2] == ["shell", "setPluginEnabled"] and args[3] == "false":
    c = json.loads(conf.read_text())
    c["bar"]["layout"] = {k: [w for w in ws if w.get("id") != args[2]] for k, ws in c["bar"]["layout"].items()}
    c["plugins"] = [p for p in c.get("plugins", []) if p.get("id") != args[2]]
    conf.write_text(json.dumps(c, indent=2) + "\n")
    print("ok")
else:
    print("ok")
'''
FAKE_HYPRCTL = '#!/bin/sh\necho "$@" >> "$HOME/hyprctl-calls"\necho ok\n'
# Omarchy's shell runs (a quickshell process) unless SHELL_DOWN is there;
# -f 'amarchy bar --follow': the Ⓐ's processes still alive, from bar-pids.
FAKE_PGREP = r'''#!/bin/sh
echo "$@" >> "$HOME/pgrep-calls"
case " $* " in
  *" -f "*)
    found=1
    for pid in $(cat "$HOME/bar-pids" 2>/dev/null); do
      kill -0 "$pid" 2>/dev/null && { echo "$pid"; found=0; }
    done
    exit $found ;;
esac
[ -e "$HOME/SHELL_DOWN" ] && exit 1
exit 0
'''
# omarchy restart shell: refused while locked (LOCKED); a fresh shell has
# the Ⓐ's new code (rebuilt), and ORPHANS: the old Ⓐ's processes outlive it.
FAKE_RESTART = r'''#!/bin/sh
echo restart >> "$HOME/restart-calls"
[ -e "$HOME/LOCKED" ] && { echo "Refusing to restart Omarchy shell while the session is locked." >&2; exit 1; }
if [ -e "$HOME/ORPHANS" ]; then
  old=$(cat "$HOME/bar-pids"); omarchy-shell __rebuild --keep; echo "$old" > "$HOME/orphans"
else
  omarchy-shell __rebuild
fi
exit 0
'''

# Every stand-in for the Ⓐ's processes the fakes start, ended when the test does.
ALL_BAR_PIDS = tempfile.mkstemp(prefix="omarchy-install-bars-")[1]


@atexit.register
def _end_bars():
    for pid in Path(ALL_BAR_PIDS).read_text().split():
        try:
            os.kill(int(pid), signal.SIGTERM)
        except OSError:
            pass
    os.unlink(ALL_BAR_PIDS)


def bars_start(home, n=1):
    """The Ⓐ on n bars: a process each, as `amarchy bar --follow` is."""
    # Not this test's children: ended, they go as the bar's do (reaped by
    # their parent), not left as zombies.
    pids = [subprocess.run(["sh", "-c", "setsid sleep 600 >/dev/null 2>&1 & echo $!"], capture_output=True,
                           text=True).stdout.strip() for _ in range(n)]
    (home / "bar-pids").write_text(" ".join(pids))
    with open(ALL_BAR_PIDS, "a") as f:
        f.write(" ".join(pids) + "\n")
    return pids


def alive(pid):
    """Whether a process runs (a zombie, ended but not reaped, doesn't)."""
    try:
        return Path(f"/proc/{int(pid)}/stat").read_text().rsplit(")", 1)[1].split()[0] != "Z"
    except (OSError, ValueError, IndexError):
        return False


class Watcher:
    """The shell's own plugin watcher (inotify on its plugins folder, not
    through links), as an Omarchy whose watcher reloads a plugin whose entry
    changed: amarchy.chats moved in or made there rebuilds the Ⓐ."""

    def __init__(self, home):
        self.home, self.stop = home, False
        libc = ctypes.CDLL("libc.so.6", use_errno=True)
        self.fd = libc.inotify_init1(os.O_NONBLOCK)
        libc.inotify_add_watch(self.fd, str(home / ".config/omarchy/plugins").encode(), 0x80 | 0x100 | 0x8)
        self.thread = threading.Thread(target=self.run, daemon=True)
        self.thread.start()

    def run(self):
        while not self.stop:
            if not select.select([self.fd], [], [], 0.2)[0]:
                continue
            buf, i = os.read(self.fd, 4096), 0
            while i < len(buf):
                _, mask, _, n = struct.unpack_from("iIII", buf, i)
                name = buf[i + 16:i + 16 + n].rstrip(b"\0").decode()
                i += 16 + n
                if name == "amarchy.chats":
                    subprocess.run(["omarchy-shell", "__rebuild"], env={**os.environ, "HOME": str(self.home),
                                   "PATH": f"{self.home.parent / 'bin'}:/usr/bin:/bin", "ALL_BAR_PIDS": ALL_BAR_PIDS})

    def close(self):
        self.stop = True
        self.thread.join()
        os.close(self.fd)
FAKE_SYSTEMCTL = '#!/bin/sh\necho "$@" >> "$HOME/systemctl-calls"\n'

MENU_PARSE = r'''
const fs = require("fs"), vm = require("vm");
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(process.argv[1], "utf8"), ctx);
const user = ctx.readMenuJsonc(fs.readFileSync(process.argv[2], "utf8"));
const defaults = ctx.readMenuJsonc(fs.readFileSync(process.argv[3], "utf8"));
const merged = ctx.mergeMenuSources(defaults, user, "Go");
console.log(JSON.stringify({user, root: merged.itemOrder.filter(id => merged.items[id].parent === "root")}));
'''


def home_setup(base, omarchy=True):
    home = Path(base) / "home"
    cfg = home / ".config"
    (cfg / "hypr").mkdir(parents=True)
    (cfg / "omarchy/extensions").mkdir(parents=True)
    shutil.copy(SRC / "config/hypr/hyprland.lua", cfg / "hypr/hyprland.lua")
    shutil.copy(SRC / "config/omarchy/shell.json", cfg / "omarchy/shell.json")
    shutil.copy(SRC / "config/omarchy/extensions/omarchy-menu.jsonc", cfg / "omarchy/extensions/omarchy-menu.jsonc")
    fakes = Path(base) / "bin"
    fakes.mkdir()
    (fakes / "omarchy-shell").write_text(FAKE_SHELL)
    (fakes / "hyprctl").write_text(FAKE_HYPRCTL)
    (fakes / "pgrep").write_text(FAKE_PGREP)
    (fakes / "omarchy-restart-shell").write_text(FAKE_RESTART)
    (fakes / "systemctl").write_text(FAKE_SYSTEMCTL)
    for f in fakes.iterdir():
        f.chmod(0o755)
    env = {"HOME": str(home), "PATH": f"{fakes}:/usr/bin:/bin", "HYPRLAND_INSTANCE_SIGNATURE": "test",
           "AMARCHY_BAR_WAIT": "1", "ALL_BAR_PIDS": ALL_BAR_PIDS,
           "OMARCHY_PATH": str(SRC) if omarchy else str(Path(base) / "no-omarchy")}
    return home, env


def run(env, *args):
    return subprocess.run([str(REPO / "omarchy/install.sh"), *args], env=env, capture_output=True, text=True)


def snapshot(home):
    """Every file under the home's config and state (backups aside), with what it says or where it points."""
    out = {}
    for p in sorted(home.rglob("*")):
        rel = str(p.relative_to(home))
        if ".amarchy-bak." in rel or not (rel.startswith(".config") or rel.startswith(".local")):
            continue
        if p.is_symlink():
            out[rel] = "-> " + os.readlink(p)
        elif p.is_file():
            out[rel] = p.read_text()
    return out


def bar_ids(home):
    c = json.loads((home / ".config/omarchy/shell.json").read_text())
    return {k: [w.get("id") for w in ws] for k, ws in c["bar"]["layout"].items()}, [p.get("id") for p in c.get("plugins", [])]


def menu(home):
    r = subprocess.run(["node", "-e", MENU_PARSE, str(SRC / "shell/plugins/menu/MenuModel.js"),
                        str(home / ".config/omarchy/extensions/omarchy-menu.jsonc"),
                        str(SRC / "default/omarchy/omarchy-menu.jsonc")], capture_output=True, text=True)
    return json.loads(r.stdout) if r.returncode == 0 else {"error": r.stderr}


def main():
    if not (SRC / "shell").is_dir():
        print(f"skip: no Omarchy checkout in {SRC} (OMARCHY_SRC=)")
        return 0
    plugin_link = "-> " + str(REPO / "omarchy/plugin")
    load = f'dofile("{REPO}/omarchy/hypr/amarchy.lua") -- amarchy'

    # A fresh Omarchy, its shell running.
    with tempfile.TemporaryDirectory() as base:
        home, env = home_setup(base)
        before = snapshot(home)
        r = run(env)
        check("install runs", r.returncode == 0, r.stderr + r.stdout)
        check("install says what it put", "the Ⓐ in the bar" in r.stdout and "Super+Shift+R" in r.stdout
              and "Amarchy in the Omarchy menu" in r.stdout, r.stdout)
        after = snapshot(home)
        check("plugin linked to this checkout", after.get(".config/omarchy/plugins/amarchy.chats") == plugin_link,
              after.get(".config/omarchy/plugins/amarchy.chats"))
        layout, _ = bar_ids(home)
        shipped = json.loads((SRC / "config/omarchy/shell.json").read_text())["bar"]["layout"]
        shipped_right = [w["id"] for w in shipped["right"]]
        check("Ⓐ on the bar's right, after the tray, among Omarchy's icons",
              layout.get("right") == shipped_right[:1] + ["amarchy.chats"] + shipped_right[1:]
              and "amarchy.chats" not in layout.get("left", []), layout)
        calls = (home / "shell-calls").read_text()
        check("asked the running shell to rescan and place it", "shell rescanPlugins" in calls
              and 'shell putBarWidget amarchy.chats {"section":"right"}' in calls, calls)
        check("a new install doesn't move it again", "moveBarWidget" not in calls, calls)
        check("a new install doesn't reload the shell's plugins (it sees the link come)",
              "reloadPlugins" not in calls, calls)
        check("what the shell loaded is kept", (home / ".local/state/amarchy/omarchy-plugin-loaded").is_file())
        hypr = (home / ".config/hypr/hyprland.lua").read_text()
        check("hyprland.lua loads the key, at its end", hypr.rstrip().endswith(load), hypr[-200:])
        check("hyprland.lua otherwise as it was",
              hypr.replace("\n\n" + load + "\n", "\n") == before[".config/hypr/hyprland.lua"].rstrip("\n") + "\n")
        check("Hyprland reloaded", "reload" in (home / "hyprctl-calls").read_text())
        m = menu(home)
        entry = next((i for i in m.get("user", []) if i["id"] == "amarchy"), None)
        check("menu file reads as Omarchy reads it", "error" not in m, m.get("error"))
        check("Amarchy on the Omarchy menu's root", entry and entry["parent"] == "root" and "amarchy" in m["root"], m)
        check("its action runs amarchy open", entry and entry["action"] == f"'{home}/.local/bin/amarchy' open",
              entry and entry["action"])
        check("placed once (marker)", (home / ".local/state/amarchy/omarchy-bar-placed").is_file())
        check("on the right already (marker)", (home / ".local/state/amarchy/omarchy-bar-right").is_file())
        hook = home / ".config/omarchy/hooks/theme-set.d/amarchy"
        check("Omarchy's theme-set hook makes the live theme", hook.is_file() and os.access(hook, os.X_OK)
              and "amarchy-omarchy-look.service" in hook.read_text())
        units = home / ".config/systemd/user"
        path_unit = (units / "amarchy-omarchy-look.path").read_text() if (units / "amarchy-omarchy-look.path").exists() else ""
        check("a path unit follows the wallpaper, the font, the theme and your overrides",
              all(f"PathChanged=%h/{f}" in path_unit for f in (
                  ".local/state/omarchy/current\n", ".local/state/omarchy/current/theme.name",
                  ".config/fontconfig/fonts.conf", ".config/omarchy/shell.toml", ".config/hypr/looknfeel.lua")), path_unit)
        service = (units / "amarchy-omarchy-look.service").read_text() if (units / "amarchy-omarchy-look.service").exists() else ""
        check("its service runs amarchy theme --omarchy", f"ExecStart={home}/.local/bin/amarchy theme --omarchy --quiet"
              in service, service)
        sysd = (home / "systemctl-calls").read_text().splitlines()
        check("enabled, and made once now", "--user daemon-reload" in sysd and "--user enable --now amarchy-omarchy-look.path"
              in sysd and "--user start --no-block amarchy-omarchy-look.service" in sysd, sysd)
        (home / "systemctl-calls").unlink()

        backups = sorted(str(p) for p in home.rglob("*.amarchy-bak.*"))
        check("a backup of each file it changed", len(backups) == 2, backups)

        # Again: nothing new, nothing said, no backups, the shell left alone
        # (an amarchy update that changed nothing of Omarchy's: on Omarchy 4.5
        # a rescan reloads every plugin of the shell, and one on each update
        # set off a crash in Quickshell).
        calls_before = (home / "shell-calls").read_text()
        r2 = run(env)
        check("second run changes nothing", snapshot(home) == after and not r2.stdout.startswith("\x1b[1m"), r2.stdout)
        check("second run: systemd not reloaded for nothing",
              "--user daemon-reload" not in (home / "systemctl-calls").read_text(), (home / "systemctl-calls").read_text())
        check("no backup made for nothing", sorted(str(p) for p in home.rglob("*.amarchy-bak.*")) == backups)
        reloads = (home / "hyprctl-calls").read_text().count("reload")
        check("second run: Hyprland not reloaded for nothing", reloads == 1, reloads)
        check("second run: the shell's plugins not reloaded for nothing",
              "reloadPlugins" not in (home / "shell-calls").read_text())
        check("second run: the running shell isn't asked anything (no rescan)",
              (home / "shell-calls").read_text() == calls_before, (home / "shell-calls").read_text()[len(calls_before):])

        # An update that changes the Ⓐ's files: the shell doesn't see them
        # through the link, so the bar is made to load them, once, each way
        # checked by the Ⓐ's own processes ending (a rebuilt Ⓐ starts new
        # ones) before the next is tried.
        read_plugin = home / ".local/state/amarchy/omarchy-plugin-loaded"
        link = home / ".config/omarchy/plugins/amarchy.chats"
        kept = read_plugin.read_text()
        bars_start(home, 2)

        def since(name, n):
            f = home / name
            return f.read_text().splitlines()[n:] if f.exists() else []

        def stale():
            read_plugin.write_text("1 2\n")
            lines = lambda name: len((home / name).read_text().splitlines()) if (home / name).exists() else 0
            return {"calls": lines("shell-calls"), "restarts": lines("restart-calls"), "ino": os.lstat(link).st_ino,
                    "bars": (home / "bar-pids").read_text().split()}

        def rebuilt(s):
            now = (home / "bar-pids").read_text().split()
            return len(now) == len(s["bars"]) and not set(now) & set(s["bars"]) and not any(map(alive, s["bars"]))

        s = stale()
        r = run(env)
        run(env)
        check("Ⓐ changed by an update: reloadPlugins, the Ⓐ rebuilt on both bars, once, nothing more",
              since("shell-calls", s["calls"]).count("shell reloadPlugins") == 1 and rebuilt(s)
              and not since("restart-calls", s["restarts"]) and os.lstat(link).st_ino == s["ino"],
              (since("shell-calls", s["calls"]), r.stderr))
        check("Ⓐ changed by an update: says so", "the Ⓐ reloaded in the bar" in r.stdout, r.stdout)
        check("Ⓐ changed by an update: what it loaded kept", read_plugin.read_text() == kept)
        check("omarchy-shell gets OMARCHY_PATH", set((home / "shell-env").read_text().split()) == {str(SRC)},
              (home / "shell-env").read_text())

        # Omarchy 4.5 (no reloadPlugins over IPC), its watcher reloading a
        # plugin whose entry changed: the link replaced in one step does it.
        s = stale()
        (home / "OLD_SHELL").write_text("")
        w = Watcher(home)
        r = run(env)
        w.close()
        check("no reloadPlugins, a watcher that reloads: the link replaced, the Ⓐ rebuilt, no restart",
              rebuilt(s) and os.lstat(link).st_ino != s["ino"] and os.readlink(link) == str(REPO / "omarchy/plugin")
              and not since("restart-calls", s["restarts"]) and read_plugin.read_text() == kept
              and "the Ⓐ reloaded in the bar" in r.stdout, (r.stdout, r.stderr))
        check("the link replaced: nothing left beside it", sorted(x.name for x in link.parent.iterdir()) == ["amarchy.chats"])

        # Omarchy 4.5 as Castle has it: its watcher keeps the code it has.
        # Neither reload takes, so Omarchy's shell is restarted.
        s = stale()
        r = run(env)
        check("no reloadPlugins, a watcher that doesn't reload: the shell restarted, once, the Ⓐ new",
              since("restart-calls", s["restarts"]) == ["restart"] and rebuilt(s) and read_plugin.read_text() == kept
              and "the bar restarted for the new Ⓐ" in r.stdout, (r.stdout, r.stderr))
        (home / "OLD_SHELL").unlink()

        # A reloadPlugins that answers and keeps its code: the same.
        s = stale()
        (home / "RELOAD_NOOP").write_text("")
        r = run(env)
        (home / "RELOAD_NOOP").unlink()
        check("a reload that didn't rebuild the Ⓐ: the shell restarted", since("restart-calls", s["restarts"]) == ["restart"]
              and rebuilt(s) and read_plugin.read_text() == kept, (r.stdout, r.stderr))

        # The restart leaves the old Ⓐ's processes behind: they're ended.
        s = stale()
        (home / "OLD_SHELL").write_text("")
        (home / "ORPHANS").write_text("")
        r = run(env)
        (home / "ORPHANS").unlink()
        orphans = (home / "orphans").read_text().split()
        check("restarted, the old Ⓐ's processes left behind: ended", orphans and not any(map(alive, orphans))
              and read_plugin.read_text() == kept, orphans)

        # The screen locked: the restart refuses. Said, not taken as read,
        # and done by the next amarchy update (--plugin) once it can.
        s = stale()
        (home / "LOCKED").write_text("")
        r = run(env)
        check("screen locked: no restart, said, not taken as read", read_plugin.read_text() == "1 2\n"
              and "still runs the Ⓐ from before" in r.stderr and not rebuilt(s), r.stderr)
        r = run(env, "--plugin")
        check("--plugin, still locked: tried again later", read_plugin.read_text() == "1 2\n", r.stderr)
        (home / "LOCKED").unlink()
        snap_before = {k: v for k, v in snapshot(home).items() if "omarchy-plugin" not in k}
        r = run(env, "--plugin")
        check("--plugin once unlocked: the shell restarted, the Ⓐ new, and said", r.returncode == 0 and rebuilt(s)
              and read_plugin.read_text() == kept and "the bar restarted for the new Ⓐ" in r.stdout, (r.stdout, r.stderr))
        check("--plugin: only that", {k: v for k, v in snapshot(home).items() if "omarchy-plugin" not in k} == snap_before)
        (home / "OLD_SHELL").unlink()
        s = stale()
        read_plugin.write_text(kept)
        r = run(env, "--plugin")
        check("--plugin with nothing new: nothing asked, nothing said", r.stdout == "" and not since("shell-calls", s["calls"])
              and not since("restart-calls", s["restarts"]), r.stdout)

        # What an earlier amarchy kept (omarchy-plugin-read, for a reload it
        # never checked, as Castle has): not taken for the bar on this code.
        s = stale()
        read_plugin.unlink()
        (home / ".local/state/amarchy/omarchy-plugin-read").write_text(kept)
        r = run(env)
        check("the old record isn't trusted: the Ⓐ rebuilt, the old record gone", rebuilt(s) and read_plugin.read_text() == kept
              and not (home / ".local/state/amarchy/omarchy-plugin-read").exists(), (r.stdout, r.stderr))

        # The Ⓐ on no bar (taken off it): nothing to rebuild or restart.
        (home / "bar-pids").write_text("")
        s = stale()
        r = run(env)
        check("Ⓐ on no bar: no restart, taken as read", not since("restart-calls", s["restarts"])
              and read_plugin.read_text() == kept, (r.stdout, r.stderr))

        # No shell running: nothing asked; it reads the files when it starts.
        bars_start(home, 1)
        s = stale()
        (home / "SHELL_DOWN").write_text("")
        r = run(env)
        (home / "SHELL_DOWN").unlink()
        check("Ⓐ changed, no shell running: taken as read, nothing asked", read_plugin.read_text() == kept
              and "shell reloadPlugins" not in since("shell-calls", s["calls"]) and not since("restart-calls", s["restarts"]),
              since("shell-calls", s["calls"]))

        # An update that changes amarchy.lua (the window's rules), not the line
        # that loads it: Hyprland reads it again, once.
        read = home / ".local/state/amarchy/omarchy-hypr-read"
        check("what Hyprland read is kept", read.is_file() and read.read_text().split()[0]
              == subprocess.run(["cksum"], stdin=open(REPO / "omarchy/hypr/amarchy.lua"), capture_output=True,
                                text=True).stdout.split()[0], read.read_text() if read.is_file() else "none")
        read.write_text("1 2\n")
        run(env)
        run(env)
        reloads = (home / "hyprctl-calls").read_text().count("reload")
        check("amarchy.lua changed by an update: Hyprland reloaded, once", reloads == 2, reloads)
        check("and nothing else changed", snapshot(home) == after, "")

        # You took the Ⓐ off the bar: an update doesn't put it back.
        c = json.loads((home / ".config/omarchy/shell.json").read_text())
        c["bar"]["layout"]["right"] = [w for w in c["bar"]["layout"]["right"] if w.get("id") != "amarchy.chats"]
        (home / ".config/omarchy/shell.json").write_text(json.dumps(c, indent=2) + "\n")
        run(env)
        layout, _ = bar_ids(home)
        check("taken off the bar, it stays off", "amarchy.chats" not in sum(layout.values(), []), layout)

        # Uninstall: every file as it was.
        calls_before = (home / "shell-calls").read_text()
        r = run(env, "--uninstall")
        check("uninstall runs", r.returncode == 0, r.stderr)
        check("uninstall tells the shell the Ⓐ went, once",
              (home / "shell-calls").read_text()[len(calls_before):].count("shell rescanPlugins") == 1,
              (home / "shell-calls").read_text()[len(calls_before):])
        gone = snapshot(home)
        for f in (".config/hypr/hyprland.lua", ".config/omarchy/extensions/omarchy-menu.jsonc"):
            check(f"uninstall leaves {f} as it was", gone.get(f) == before.get(f),
                  "\n".join(l for l in (gone.get(f) or "").splitlines() if "amarchy" in l))
        check("uninstall takes the plugin link away", ".config/omarchy/plugins/amarchy.chats" not in gone)
        check("uninstall forgets the bar was placed", ".local/state/amarchy/omarchy-bar-placed" not in gone
              and ".local/state/amarchy/omarchy-bar-right" not in gone)
        check("uninstall forgets what the shell loaded", ".local/state/amarchy/omarchy-plugin-loaded" not in gone)
        check("uninstall forgets what Hyprland read", not (home / ".local/state/amarchy/omarchy-hypr-read").exists())
        check("uninstall says what it took", "Took away" in r.stdout, r.stdout)
        check("uninstall takes the live theme's hook and units away", not hook.exists()
              and not (units / "amarchy-omarchy-look.path").exists() and not (units / "amarchy-omarchy-look.service").exists())
        check("uninstall stops the path unit", "--user disable --now amarchy-omarchy-look.path"
              in (home / "systemctl-calls").read_text())

    # Installed, then uninstalled with the Ⓐ still on the bar: off the bar too.
    with tempfile.TemporaryDirectory() as base:
        home, env = home_setup(base)
        before = snapshot(home)
        run(env)
        run(env, "--uninstall")
        layout, plugins = bar_ids(home)
        check("uninstall takes the Ⓐ off the bar", "amarchy.chats" not in sum(layout.values(), []) + plugins, layout)
        check("shell.json back as it was", json.loads(snapshot(home)[".config/omarchy/shell.json"])
              == json.loads(before[".config/omarchy/shell.json"]))

    # No shell running (installing over ssh): shell.json itself, both ways.
    with tempfile.TemporaryDirectory() as base:
        home, env = home_setup(base)
        (home / "SHELL_DOWN").write_text("")
        r = run(env)
        check("install without a shell runs", r.returncode == 0, r.stderr)
        layout, _ = bar_ids(home)
        check("without a shell, shell.json gets the Ⓐ, on the right after the tray",
              layout.get("right", [])[:2] == ["omarchy.tray", "amarchy.chats"], layout)
        run(env, "--uninstall")
        layout, plugins = bar_ids(home)
        check("without a shell, uninstall takes it out of shell.json", "amarchy.chats" not in sum(layout.values(), []) + plugins, layout)

    # A bar as Omarchy ships it (no shell.json yet), no shell running: Omarchy's
    # defaults, with the Ⓐ.
    with tempfile.TemporaryDirectory() as base:
        home, env = home_setup(base)
        (home / ".config/omarchy/shell.json").unlink()
        (home / "SHELL_DOWN").write_text("")
        r = run(env)
        check("no shell.json and no shell: install runs", r.returncode == 0, r.stderr + r.stdout)
        made = json.loads((home / ".config/omarchy/shell.json").read_text()) \
            if (home / ".config/omarchy/shell.json").exists() else {}
        shipped = json.loads((SRC / "config/omarchy/shell.json").read_text())
        right = made.get("bar", {}).get("layout", {}).get("right", [])
        check("no shell.json: Omarchy's defaults, with the Ⓐ on the right after the tray",
              right[1:2] == [{"id": "amarchy.chats"}] and right[:1] + right[2:] == shipped["bar"]["layout"]["right"]
              and made["bar"]["layout"]["left"] == shipped["bar"]["layout"]["left"], made.get("bar"))
        check("no shell.json: the key and the menu too", "-- amarchy" in (home / ".config/hypr/hyprland.lua").read_text()
              and (home / ".config/systemd/user/amarchy-omarchy-look.path").exists())
        run(env, "--uninstall")
        check("no shell.json before: none after uninstall", not (home / ".config/omarchy/shell.json").exists())

    # Installed by an amarchy that put the Ⓐ at the end of the bar's left side
    # (placed, never moved): it goes to the right, once, through the running
    # shell; put back on the left, it stays there.
    def left_install(base):
        home, env = home_setup(base)
        c = json.loads((home / ".config/omarchy/shell.json").read_text())
        c["bar"]["layout"]["left"].append({"id": "amarchy.chats", "mine": 1})
        (home / ".config/omarchy/shell.json").write_text(json.dumps(c, indent=2) + "\n")
        (home / ".local/state/amarchy").mkdir(parents=True)
        (home / ".local/state/amarchy/omarchy-bar-placed").write_text("2026-11-22T00:00:00+00:00\n")
        # Its link, as it made it.
        (home / ".config/omarchy/plugins").mkdir(parents=True)
        (home / ".config/omarchy/plugins/amarchy.chats").symlink_to(REPO / "omarchy/plugin")
        return home, env

    def entry(home, wid="amarchy.chats"):
        c = json.loads((home / ".config/omarchy/shell.json").read_text())
        return next(([k, i, w] for k, ws in c["bar"]["layout"].items() for i, w in enumerate(ws) if w.get("id") == wid), None)

    with tempfile.TemporaryDirectory() as base:
        home, env = left_install(base)
        r = run(env)
        check("update from the left: runs", r.returncode == 0, r.stderr + r.stdout)
        layout, _ = bar_ids(home)
        check("update from the left: on the right now, after the tray",
              layout["right"][:2] == ["omarchy.tray", "amarchy.chats"] and "amarchy.chats" not in layout["left"], layout)
        calls = (home / "shell-calls").read_text()
        check("update from the left: moved by the running shell, not put again",
              'shell moveBarWidget amarchy.chats {"fromSection":"left","section":"right"}' in calls
              and "putBarWidget" not in calls, calls)
        check("update from the left: says so", "the Ⓐ to the bar's right side" in r.stdout, r.stdout)
        check("update from the left: moved once (marker)", (home / ".local/state/amarchy/omarchy-bar-right").is_file())
        check("update from the left: the shell loads the Ⓐ as it is now (it ran the old one), after the move",
              calls.count("shell reloadPlugins") == 1 and calls.index("moveBarWidget") < calls.index("reloadPlugins"), calls)
        # You put it back on the left: never moved again.
        c = json.loads((home / ".config/omarchy/shell.json").read_text())
        c["bar"]["layout"]["right"] = [w for w in c["bar"]["layout"]["right"] if w.get("id") != "amarchy.chats"]
        c["bar"]["layout"]["left"].append({"id": "amarchy.chats"})
        (home / ".config/omarchy/shell.json").write_text(json.dumps(c, indent=2) + "\n")
        (home / "shell-calls").unlink()
        r = run(env)
        asked = (home / "shell-calls").read_text() if (home / "shell-calls").exists() else ""
        check("put back on the left, it stays there, the shell not asked anything", entry(home)[0] == "left"
              and not asked, (entry(home), asked, r.stdout))

    # The same with no shell running, or one without moveBarWidget: in
    # shell.json, the entry as it was (its settings too), after the tray.
    for name, flag in (("no shell", "SHELL_DOWN"), ("an Omarchy without moveBarWidget", "NO_MOVE")):
        with tempfile.TemporaryDirectory() as base:
            home, env = left_install(base)
            (home / flag).write_text("")
            before_left = [w for w in json.loads((home / ".config/omarchy/shell.json").read_text())["bar"]["layout"]["left"]
                           if w.get("id") != "amarchy.chats"]
            r = run(env)
            c = json.loads((home / ".config/omarchy/shell.json").read_text())
            check(f"update from the left, {name}: on the right after the tray, its settings kept",
                  c["bar"]["layout"]["right"][:2] == [{"id": "omarchy.tray"}, {"id": "amarchy.chats", "mine": 1}]
                  and c["bar"]["layout"]["left"] == before_left, c["bar"]["layout"])
            check(f"update from the left, {name}: moved once (marker)",
                  (home / ".local/state/amarchy/omarchy-bar-right").is_file())
            check(f"update from the left, {name}: shell.json backed up",
                  any(home.rglob("shell.json.amarchy-bak.*")))
            calls = (home / "shell-calls").read_text()
            if flag == "SHELL_DOWN":
                check("update, no shell: nothing to reload, the files read when it starts",
                      (home / ".local/state/amarchy/omarchy-plugin-loaded").is_file(), calls)
            else:
                check(f"update from the left, {name}: the shell reloads its plugins",
                      calls.count("shell reloadPlugins") == 1, calls)

    # Moved elsewhere by you before (or taken off): left where it is, and not
    # tried again.
    with tempfile.TemporaryDirectory() as base:
        home, env = left_install(base)
        c = json.loads((home / ".config/omarchy/shell.json").read_text())
        c["bar"]["layout"]["left"] = [w for w in c["bar"]["layout"]["left"] if w.get("id") != "amarchy.chats"]
        c["bar"]["layout"]["centerEnd"].insert(0, {"id": "amarchy.chats"})
        (home / ".config/omarchy/shell.json").write_text(json.dumps(c, indent=2) + "\n")
        before = (home / ".config/omarchy/shell.json").read_text()
        r = run(env)
        check("moved elsewhere by you: stays there", (home / ".config/omarchy/shell.json").read_text() == before
              and "moveBarWidget" not in (home / "shell-calls").read_text(), entry(home))
        check("moved elsewhere by you: not tried again", (home / ".local/state/amarchy/omarchy-bar-right").is_file())

    # What an amarchy from before left: its plugin "amarchy" (on the bar and in
    # plugins[]), its load line, its menu block, and the menu with an entry of
    # the user's own after it.
    with tempfile.TemporaryDirectory() as base:
        home, env = home_setup(base)
        old_src = Path(base) / "old-checkout/omarchy/plugin"
        old_src.mkdir(parents=True)
        (home / ".config/omarchy/plugins").mkdir(parents=True)
        (home / ".config/omarchy/plugins/amarchy").symlink_to(old_src)
        c = json.loads((home / ".config/omarchy/shell.json").read_text())
        c["bar"]["layout"]["left"].append({"id": "amarchy"})
        c["plugins"] = [{"id": "amarchy"}]
        (home / ".config/omarchy/shell.json").write_text(json.dumps(c, indent=2) + "\n")
        with open(home / ".config/hypr/hyprland.lua", "a") as f:
            f.write(f'\ndofile("{base}/old-checkout/hypr/amarchy.lua") -- amarchy\n')
        menu_file = home / ".config/omarchy/extensions/omarchy-menu.jsonc"
        t = menu_file.read_text()
        i = t.rfind("}")
        menu_file.write_text(t[:i] + '  // >>> amarchy\n  "amarchy": {"label":"Amarchy","action":"old"},\n'
                             '  "amarchy.new": {"label":"New session","action":"old new"},\n  // <<< amarchy\n'
                             '  "mine": {"label":"Mine","action":"true"},\n}\n')
        (home / ".config/omarchy/hooks/theme-set.d").mkdir(parents=True)
        (home / ".config/omarchy/hooks/theme-set.d/amarchy").write_text(
            '#!/bin/bash\n# Installed by amarchy\n[[ -x x ]] && "x/amarchy" theme --refresh\nexit 0\n')
        r = run(env)
        hook = home / ".config/omarchy/hooks/theme-set.d/amarchy"
        check("old theme hook replaced by the live theme's", hook.is_file() and "theme --refresh" not in hook.read_text()
              and "amarchy-omarchy-look" in hook.read_text())
        check("install over an old one runs", r.returncode == 0, r.stderr)
        layout, plugins = bar_ids(home)
        check("old plugin off the bar and out of plugins[]", "amarchy" not in sum(layout.values(), []) + plugins,
              (layout, plugins))
        check("old plugin link gone", not (home / ".config/omarchy/plugins/amarchy").exists())
        hypr = (home / ".config/hypr/hyprland.lua").read_text()
        check("old load line replaced by the new one", "old-checkout" not in hypr and hypr.count("-- amarchy") == 1
              and load in hypr, [l for l in hypr.splitlines() if "amarchy" in l])
        m = menu(home)
        ids = [i["id"] for i in m.get("user", [])]
        check("old menu block replaced, your own entry kept", ids.count("amarchy") == 1 and "amarchy.new" not in ids
              and "mine" in ids, ids)

    # Not Omarchy (or no longer): install takes away what's left.
    with tempfile.TemporaryDirectory() as base:
        home, env = home_setup(base, omarchy=False)
        with open(home / ".config/hypr/hyprland.lua", "a") as f:
            f.write('\ndofile("/gone/hypr/amarchy.lua") -- amarchy\n')
        r = run(env)
        check("off Omarchy, install runs", r.returncode == 0, r.stderr)
        check("off Omarchy, no shell asked anything", not (home / "shell-calls").exists()
              or "rescanPlugins" not in (home / "shell-calls").read_text())
        check("off Omarchy, the old load line goes", "-- amarchy" not in (home / ".config/hypr/hyprland.lua").read_text())
        check("off Omarchy, no plugin", not (home / ".config/omarchy/plugins/amarchy.chats").exists())
        with open(home / ".config/hypr/hyprland.lua", "a") as f:
            f.write('\ndofile("/gone/hypr/amarchy.lua") -- amarchy\n')
        r = run(env, "--plugin")
        check("off Omarchy, --plugin does nothing", r.returncode == 0 and r.stdout == ""
              and "-- amarchy" in (home / ".config/hypr/hyprland.lua").read_text(), r.stdout + r.stderr)

    print(f"\n{len(failed)} failed" if failed else "\nall ok")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
