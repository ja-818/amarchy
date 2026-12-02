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
import json, os, sys
from pathlib import Path
home = Path(os.environ["HOME"])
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
# Omarchy's shell runs (a quickshell process) unless SHELL_DOWN is there.
FAKE_PGREP = '#!/bin/sh\necho "$@" >> "$HOME/pgrep-calls"\n[ -e "$HOME/SHELL_DOWN" ] && exit 1\nexit 0\n'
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
    (fakes / "systemctl").write_text(FAKE_SYSTEMCTL)
    for f in fakes.iterdir():
        f.chmod(0o755)
    env = {"HOME": str(home), "PATH": f"{fakes}:/usr/bin:/bin", "HYPRLAND_INSTANCE_SIGNATURE": "test",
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
        check("what the shell loaded is kept", (home / ".local/state/amarchy/omarchy-plugin-read").is_file())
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

        # Again: nothing new, nothing said, no backups.
        r2 = run(env)
        check("second run changes nothing", snapshot(home) == after and not r2.stdout.startswith("\x1b[1m"), r2.stdout)
        check("second run: systemd not reloaded for nothing",
              "--user daemon-reload" not in (home / "systemctl-calls").read_text(), (home / "systemctl-calls").read_text())
        check("no backup made for nothing", sorted(str(p) for p in home.rglob("*.amarchy-bak.*")) == backups)
        reloads = (home / "hyprctl-calls").read_text().count("reload")
        check("second run: Hyprland not reloaded for nothing", reloads == 1, reloads)
        check("second run: the shell's plugins not reloaded for nothing",
              "reloadPlugins" not in (home / "shell-calls").read_text())

        # An update that changes the Ⓐ's files: the shell doesn't see them
        # through the link, so it reloads its plugins, once: through
        # reloadPlugins where it has it, its link untouched.
        read_plugin = home / ".local/state/amarchy/omarchy-plugin-read"
        link = home / ".config/omarchy/plugins/amarchy.chats"
        kept = read_plugin.read_text()

        def calls_since(n):
            return (home / "shell-calls").read_text().splitlines()[n:]

        def stale():
            read_plugin.write_text("1 2\n")
            return len((home / "shell-calls").read_text().splitlines()), os.lstat(link).st_ino

        n, ino = stale()
        r = run(env)
        run(env)
        check("Ⓐ changed by an update: the shell reloads its plugins, once",
              calls_since(n).count("shell reloadPlugins") == 1, calls_since(n))
        check("Ⓐ changed by an update: says so", "the Ⓐ reloaded in the bar" in r.stdout, r.stdout)
        check("Ⓐ changed by an update: what it loaded kept", read_plugin.read_text() == kept)
        check("Ⓐ changed by an update: reloadPlugins was enough, the link untouched", os.lstat(link).st_ino == ino)
        check("omarchy-shell gets OMARCHY_PATH", set((home / "shell-env").read_text().split()) == {str(SRC)},
              (home / "shell-env").read_text())

        # A shell without reloadPlugins over IPC (Omarchy 4.5), one that
        # doesn't answer, or one this can't reach: the link replaced in one
        # step, which the shell's own watcher takes; still to this checkout,
        # nothing left beside it.
        for flag, what in (("OLD_SHELL", "a shell without reloadPlugins"), ("NOT_ANSWERING", "a shell not answering"),
                           ("UNREACHABLE", "a shell this can't reach")):
            n, ino = stale()
            (home / flag).write_text("")
            r = run(env)
            (home / flag).unlink()
            check(f"Ⓐ changed, {what}: the link replaced for its watcher, and done", os.lstat(link).st_ino != ino
                  and os.readlink(link) == str(REPO / "omarchy/plugin") and read_plugin.read_text() == kept
                  and "the Ⓐ reloaded in the bar" in r.stdout and not r.stderr.strip(), (r.stdout, r.stderr))
            check(f"Ⓐ changed, {what}: nothing left beside the link",
                  sorted(x.name for x in link.parent.iterdir()) == ["amarchy.chats"], list(link.parent.iterdir()))

        # Neither went through (no reloadPlugins, and the folder can't take a
        # new link): said, not taken as read, and tried again by the next
        # amarchy update (--plugin), which takes it once it can.
        n, ino = stale()
        (home / "OLD_SHELL").write_text("")
        link.parent.chmod(0o555)
        r = run(env)
        check("Ⓐ changed, nothing went through: said, not taken as read",
              read_plugin.read_text() == "1 2\n" and "didn't reload the Ⓐ" in r.stderr and os.lstat(link).st_ino == ino,
              r.stderr)
        r = run(env, "--plugin")
        check("--plugin, still nothing: tried again later", read_plugin.read_text() == "1 2\n", r.stderr)
        link.parent.chmod(0o755)
        snap_before = {k: v for k, v in snapshot(home).items() if "omarchy-plugin-read" not in k}
        r = run(env, "--plugin")
        check("--plugin: done once it can, and says so", r.returncode == 0 and read_plugin.read_text() == kept
              and os.lstat(link).st_ino != ino and "the Ⓐ reloaded in the bar" in r.stdout, (r.stdout, r.stderr))
        check("--plugin: only that", {k: v for k, v in snapshot(home).items() if "omarchy-plugin-read" not in k}
              == snap_before)
        (home / "OLD_SHELL").unlink()
        n = len((home / "shell-calls").read_text().splitlines())
        r = run(env, "--plugin")
        check("--plugin with nothing new: nothing asked, nothing said", r.stdout == "" and not calls_since(n), r.stdout)

        # No shell running: nothing to reload (it reads the files when it
        # starts), and nothing asked.
        n, ino = stale()
        (home / "SHELL_DOWN").write_text("")
        r = run(env)
        (home / "SHELL_DOWN").unlink()
        check("Ⓐ changed, no shell running: taken as read, nothing reloaded", read_plugin.read_text() == kept
              and "shell reloadPlugins" not in calls_since(n) and os.lstat(link).st_ino == ino, calls_since(n))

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
        r = run(env, "--uninstall")
        check("uninstall runs", r.returncode == 0, r.stderr)
        gone = snapshot(home)
        for f in (".config/hypr/hyprland.lua", ".config/omarchy/extensions/omarchy-menu.jsonc"):
            check(f"uninstall leaves {f} as it was", gone.get(f) == before.get(f),
                  "\n".join(l for l in (gone.get(f) or "").splitlines() if "amarchy" in l))
        check("uninstall takes the plugin link away", ".config/omarchy/plugins/amarchy.chats" not in gone)
        check("uninstall forgets the bar was placed", ".local/state/amarchy/omarchy-bar-placed" not in gone
              and ".local/state/amarchy/omarchy-bar-right" not in gone)
        check("uninstall forgets what the shell loaded", ".local/state/amarchy/omarchy-plugin-read" not in gone)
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
        check("put back on the left, it stays there", entry(home)[0] == "left"
              and "moveBarWidget" not in (home / "shell-calls").read_text(), (entry(home), r.stdout))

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
                      (home / ".local/state/amarchy/omarchy-plugin-read").is_file(), calls)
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
