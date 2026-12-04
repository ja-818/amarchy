# The desktop app on an Omarchy desktop, given a new build of the app's (an
# update, a ship): started again for it, not its page loaded in place
# (desktop/src/main.rs renew). Loaded in place, on Julian's M5 (Asahi's GPU
# driver, the window see-through) the window drew nothing more, the app alive,
# until it was quit (2026-12-04). In a real Hyprland:
#
#   - away: its window on workspace 2, you typing in a window on workspace 1:
#     a new process (its log says so), its window back on workspace 2, the keys
#     still in your window, you still on workspace 1; started for the new
#     build (--fresh: its first page past what its service worker kept) on
#     the chat it was on (--route); on workspace 2, its page drawn;
#   - here: its window on the workspace you're on, with the keys: back there,
#     the keys its;
#   - a new build in its first minute (RENEW_AFTER; this test's 20 s): loaded
#     in place, no new process (never a loop of starts);
#   - the tray's Reload: started again the same way, where it was.
#
#   python3 desktop/test/renew-hypr.py
#
# Needs what desktop/test/frost-hypr.py needs (a Hyprland 0.53+ to run in:
# its top says how, on a computer with no screen), and the build with
# --features test-hooks (AMARCHY_DESKTOP_BIN). Exits 0 when every check
# passed, 2 when there's no Hyprland to run in.

import importlib.util
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1] / "test"))
import homes  # noqa: E402  (test/homes.py: its folders gone with it, however it ends)

spec = importlib.util.spec_from_file_location("frost_hypr", HERE / "frost-hypr.py")
fh = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fh)
OnHyprland, hyprctl, free_port = fh.OnHyprland, fh.hyprctl, fh.free_port

failed = []
SHOTS = Path(os.environ.get("SHOTS") or homes.temp_dir("renew-hypr-shots"))
SHOTS.mkdir(parents=True, exist_ok=True)
RENEW_AFTER = 20
# A window of another app's: a terminal you type in.
TERM = r"""
import gi, sys; gi.require_version('Gtk', '3.0'); from gi.repository import Gtk, GLib
GLib.set_prgname('renew-term')
w = Gtk.Window(title='renew-term'); w.set_default_size(500, 400); w.connect('destroy', Gtk.main_quit); w.show_all(); Gtk.main()
"""


def check(ok, what):
    print(f"  {'ok  ' if ok else 'FAIL'} {what}", flush=True)
    if not ok:
        failed.append(what)


def lua(dispatcher):
    return hyprctl("dispatch", dispatcher).strip()


def clients(cls):
    return [c for c in json.loads(hyprctl("-j", "clients") or "[]") if c.get("class") == cls]


def active():
    return json.loads(hyprctl("-j", "activewindow") or "{}").get("class")


def on_workspace():
    return json.loads(hyprctl("-j", "activeworkspace") or "{}").get("id")


def until(fn, timeout=30, every=0.25):
    end = time.time() + timeout
    while time.time() < end:
        v = fn()
        if v:
            return v
        time.sleep(every)
    return None


def cmdline(pid):
    try:
        return Path(f"/proc/{pid}/cmdline").read_bytes().decode().split("\0")
    except OSError:
        return []


def arg(argv, name):
    return argv[argv.index(name) + 1] if name in argv and argv.index(name) + 1 < len(argv) else None


def gone(pid):
    """Ended (gone, or a zombie its parent hasn't collected)."""
    try:
        return Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()[0] in ("Z", "X")
    except (OSError, IndexError):
        return True


def kill(pid):
    try:
        os.kill(pid, 15)
    except OSError:
        pass
    until(lambda: gone(pid), 10)


class Bump:
    """The app's pages, a copy the server serves (APP_PAGES): changed as an update changes them."""

    def __init__(self, pages):
        self.pages, self.n = Path(pages), 0

    def __call__(self):
        self.n += 1
        with open(self.pages / "app.css", "a") as f:
            f.write(f"\n/* renew-hypr: build {self.n} */\n")


def ready(w):
    """The page up, on the board, nothing in the way of an update's load (a sheet)."""
    w.wait("typeof app !== 'undefined' && !!app.view && !!document.querySelector('.tcard[data-id]')", timeout=60)
    w.js("closeSheets(); 1")
    return w.wait("!reloadWait()", timeout=10)


def started(w):
    """Its pid."""
    return w.do("pid")


def await_restart(old_pid, timeout=60):
    """A new amarchy window, not the old pid's: its client."""
    return until(lambda: next((c for c in clients("amarchy") if c.get("pid") != old_pid), None), timeout)


def main():
    if not os.environ.get("WAYLAND_DISPLAY") or not os.environ.get("HYPRLAND_INSTANCE_SIGNATURE"):
        print("No Hyprland to run in (WAYLAND_DISPLAY, HYPRLAND_INSTANCE_SIGNATURE): see desktop/test/frost-hypr.py's top.")
        return 2
    for need in ("grim", "dbus-daemon"):
        if not shutil.which(need):
            print(f"needs {need}")
            return 2
    home = homes.home("renew-hypr")
    (Path(home) / ".local/state/omarchy/current/theme").mkdir(parents=True)     # an Omarchy desktop (platform::omarchy), Transparent
    (Path(home) / ".local/state/omarchy/toggles/hypr").mkdir(parents=True)
    pages = Path(homes.temp_dir("renew-hypr-pages")) / "app"
    shutil.copytree(HERE.parents[1] / "app", pages)
    bump = Bump(pages)
    srv_home, port = homes.home("renew-hypr-server"), free_port()
    server = subprocess.Popen([sys.executable, str(HERE / "server.py"), str(port), srv_home], stdout=subprocess.PIPE,
                              stderr=subprocess.PIPE, text=True, env={**os.environ, "APP_PAGES": str(pages)})
    if not server.stdout.readline().startswith("listening"):
        print("the test server didn't start:", server.stderr.read()[-600:])
        return 1
    url = f"http://127.0.0.1:{port}/"
    term = subprocess.Popen([sys.executable, "-I", "-c", TERM], env={**os.environ, "GDK_BACKEND": "wayland"},
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    logf = Path(home) / ".local/state/amarchy/desktop/desktop.log"
    left = []       # the processes started again (not this test's children): stopped at the end
    try:
        check(until(lambda: clients("renew-term")), "a terminal of yours, on workspace 1")

        # ---- away: the window on workspace 2, you typing on workspace 1.
        print("away")
        with OnHyprland(url, home=home, env={"AMARCHY_DESKTOP_RENEW_AFTER": str(RENEW_AFTER)}) as w:
            t0 = time.time()
            pid = started(w)
            mine = until(lambda: next((c for c in clients("amarchy") if c.get("pid") == pid), None))
            check(mine, f"its window ({pid})")
            ready(w)
            lua(f'hl.dsp.window.move({{ workspace = 2, window = "address:{mine["address"]}" }})')
            lua('hl.dsp.focus({ workspace = 1 })')
            term_c = clients("renew-term")[0]
            lua(f'hl.dsp.focus({{ window = "address:{term_c["address"]}" }})')
            check(until(lambda: next((c for c in clients("amarchy") if c["pid"] == pid and c["workspace"]["id"] == 2), None), 5)
                  and active() == "renew-term" and on_workspace() == 1,
                  f"set: it on workspace 2, you on 1 in your terminal ({active()}, on {on_workspace()})")
            route = w.js("location.hash")
            time.sleep(max(0, RENEW_AFTER + 2 - (time.time() - t0)))
            before = w.js("app.build")
            bump()
            new = await_restart(pid)
            check(new, f"a new build ({before} → new): started again, a new process ({new and new['pid']})")
            if new:
                left.append(new["pid"])
                argv = cmdline(new["pid"])
                check(new["workspace"]["id"] == 2, f"its window back on workspace 2 ({new['workspace']})")
                time.sleep(1.5)
                check(active() == "renew-term" and on_workspace() == 1,
                      f"the keys still in your terminal, you still on workspace 1 ({active()}, on {on_workspace()})")
                fresh = arg(argv, "--fresh")
                check(fresh and fresh != before, f"started for the new build: --fresh {fresh} (the page had {before})")
                check(arg(argv, "--route") == route, f"on where it was: --route {arg(argv, '--route')} ({route})")
                check(str(pid) == arg(argv, "--after") and "--hidden" not in argv, "after this one, shown")
                log = logf.read_text()
                check("starting again for it" in log and "starting again through Hyprland: on workspace 2, the keys left where they are" in log,
                      f"its log says so ({[l for l in log.splitlines() if 'again' in l][-2:]})")
                check(until(lambda: gone(pid), 15), "the old one ended")
                lua('hl.dsp.focus({ workspace = 2 })')
                time.sleep(3)
                shot = w.shot(SHOTS / "away-ws2.png")
                spread = float(fh.magick(shot, "-colorspace", "gray", "-format", "%[fx:standard_deviation]", "info:") or 0)
                check(spread > 0.02, f"on workspace 2, its page drawn (not an empty window: {spread:.3f})")
                lua('hl.dsp.focus({ workspace = 1 })')
                kill(new["pid"])

        # ---- here: its window with the keys, on the workspace you're on.
        print("here")
        with OnHyprland(url, home=home, env={"AMARCHY_DESKTOP_RENEW_AFTER": str(RENEW_AFTER)}) as w:
            pid = started(w)
            mine = until(lambda: next((c for c in clients("amarchy") if c.get("pid") == pid), None))
            ready(w)
            lua('hl.dsp.focus({ workspace = 1 })')
            lua(f'hl.dsp.window.move({{ workspace = 1, window = "address:{mine["address"]}" }})')
            lua(f'hl.dsp.focus({{ window = "address:{mine["address"]}" }})')
            check(until(lambda: active() == "amarchy", 5), f"set: it has the keys, on workspace 1 ({active()})")
            time.sleep(RENEW_AFTER + 2)
            bump()
            new = await_restart(pid)
            check(new, "a new build: started again")
            if new:
                left.append(new["pid"])
                time.sleep(1.5)
                check(new["workspace"]["id"] == 1 and active() == "amarchy",
                      f"back on workspace 1, the keys its ({new['workspace']['id']}, {active()})")
                check("starting again through Hyprland: on workspace 1\n" in logf.read_text() or
                      any(l.endswith("starting again through Hyprland: on workspace 1") for l in logf.read_text().splitlines()),
                      "its log says so")
                kill(new["pid"])

        # ---- a new build in its first minute: loaded in place, no new process.
        print("its first minute")
        with OnHyprland(url, home=home, env={"AMARCHY_DESKTOP_RENEW_AFTER": "600"}) as w:
            pid = started(w)
            ready(w)
            before = w.js("app.build")
            time.sleep(16)      # (past app.js's 15 s of use: the page loads it at once)
            bump()
            loaded = w.wait(f"typeof app !== 'undefined' && !!app.build && app.build !== {json.dumps(before)}", timeout=40)
            check(loaded, f"the new build loaded in place ({before} → {w.js('app.build')})")
            check([c["pid"] for c in clients("amarchy")] == [pid], f"the same process, no other started ({[c['pid'] for c in clients('amarchy')]})")

        # ---- the tray's Reload: started again the same way.
        print("the tray's Reload")
        with OnHyprland(url, home=home) as w:
            pid = started(w)
            mine = until(lambda: next((c for c in clients("amarchy") if c.get("pid") == pid), None))
            ready(w)
            lua(f'hl.dsp.window.move({{ workspace = 3, window = "address:{mine["address"]}" }})')
            lua('hl.dsp.focus({ workspace = 1 })')
            lua(f'hl.dsp.focus({{ window = "address:{clients("renew-term")[0]["address"]}" }})')
            time.sleep(1)
            w.do("reload")
            new = await_restart(pid)
            check(new, "Reload: started again")
            if new:
                left.append(new["pid"])
                time.sleep(1.5)
                check(new["workspace"]["id"] == 3 and active() == "renew-term" and on_workspace() == 1,
                      f"on its workspace (3), the keys left in your terminal ({new['workspace']['id']}, {active()}, on {on_workspace()})")
                check(arg(cmdline(new["pid"]), "--fresh") == "reload", "its page loaded fresh")
                kill(new["pid"])
    finally:
        for p in left:
            kill(p)
        term.terminate()
        server.terminate()
        server.wait()
    print(f"\n{len(failed)} failed:\n  " + "\n  ".join(failed) if failed else f"\nAll passed. Screenshots: {SHOTS}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
