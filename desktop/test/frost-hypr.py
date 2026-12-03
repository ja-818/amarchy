# Frosted boxes on a real Hyprland: the desktop app's window asks Hyprland
# to blur what's behind what floats on its page, and nothing else
# (desktop/src/frost.rs, app/ui.js uiFrost). On a see-through window over a
# busy wallpaper (faded 0.86, as a rule of Calcifer's on ja does), the page
# says where its boxes are, the window sets that region on its surface
# (Wayland's ext-background-effect-v1), and Hyprland blurs behind them: in
# a screenshot the wallpaper's lines are gone behind a card, sharp beside
# it; with nothing asked, they're as sharp behind the card as beside it.
# The region is the page's boxes, where they are in the window; told again
# as the page scrolls; Glassy (Omarchy switched mode: Hyprland reloads) all
# of the window; hidden and shown again (its surface made anew), set again.
# The log says Hyprland blurs behind them (its blur on, no no_blur).
#
#   python3 desktop/test/frost-hypr.py
#
# Needs a Hyprland 0.53 or later to run in (WAYLAND_DISPLAY,
# HYPRLAND_INSTANCE_SIGNATURE and XDG_RUNTIME_DIR in the environment, hyprctl
# on PATH or HYPRCTL=), its blur on, a busy wallpaper behind (swaybg), and a
# rule fading the window: hl.window_rule({ match = { class = "amarchy" },
# opacity = "0.86 0.86" }). On a computer with no screen, Hyprland runs on
# the kernel's virtual display (vkms) on the CPU (llvmpipe), as on an M5:
# desktop/test/README.md says how. And grim, ImageMagick, dbus-daemon, the
# build with --features test-hooks (AMARCHY_DESKTOP_BIN). Exits 0 when every
# check passed, 2 when there's no Hyprland to run in.

import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "test"))
import homes  # noqa: E402  (test/homes.py: its folders gone with it, however it ends)
from shell import BIN, Shell  # noqa: E402

failed = []
SHOTS = Path(os.environ.get("SHOTS") or homes.temp_dir("frost-hypr-shots"))
SHOTS.mkdir(parents=True, exist_ok=True)
HYPRCTL = os.environ.get("HYPRCTL") or shutil.which("hyprctl") or "hyprctl"


def check(ok, what):
    print(f"  {'ok  ' if ok else 'FAIL'} {what}", flush=True)
    if not ok:
        failed.append(what)


def hyprctl(*args):
    r = subprocess.run([HYPRCTL, *args], capture_output=True, text=True, timeout=10)
    return r.stdout


class OnHyprland(Shell):
    """The desktop app in the Hyprland this runs in (not an X server of its
    own): a session bus of its own, Wayland's display, Hyprland's."""

    def __enter__(self):
        self.bus = subprocess.Popen(["dbus-daemon", "--session", "--nofork", "--print-address=1",
                                     f"--address=unix:tmpdir={tempfile.gettempdir()}"],
                                    stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        address = self.bus.stdout.readline().strip()
        env = {**os.environ, "GDK_BACKEND": "wayland", "NO_AT_BRIDGE": "1", "DBUS_SESSION_BUS_ADDRESS": address,
               "XDG_CURRENT_DESKTOP": "Hyprland", **self.extra_env}
        env.pop("DISPLAY", None)
        if self.home:
            env.update(HOME=self.home, XDG_CONFIG_HOME=f"{self.home}/.config", XDG_DATA_HOME=f"{self.home}/.local/share",
                       XDG_STATE_HOME=f"{self.home}/.local/state", XDG_CACHE_HOME=f"{self.home}/.cache")
        self.env = env
        self.proc = subprocess.Popen([str(BIN), "--url", self.url, *self.args], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                     stderr=subprocess.STDOUT, env=env, text=True, bufsize=1)
        threading.Thread(target=self._read, daemon=True).start()
        self.window = None
        return self

    def shot(self, path):
        subprocess.run(["grim", str(path)], check=True, env=self.env)
        return path


def magick(*args):
    tool = ["magick"] if shutil.which("magick") else ["convert"]
    return subprocess.run([*tool, *map(str, args)], capture_output=True, text=True, check=True).stdout


def window_at():
    """Where the window is on the screen, and the screen's scale: the
    page's pixels to the screenshot's ((x, y) of its top left, scale)."""
    clients = json.loads(hyprctl("-j", "clients") or "[]")
    c = next((c for c in clients if c.get("class") == "amarchy"), None)
    mon = json.loads(hyprctl("-j", "monitors") or "[]")
    scale = float(mon[0].get("scale", 1)) if mon else 1.0
    return ((c or {}).get("at") or [0, 0]), scale


def sharpness(shot, box):
    """How much fine detail a part of a screenshot has (the wallpaper's lines
    through it): its edges' mean, 0 to 1. box: in the page's pixels."""
    (wx, wy), k = window_at()
    x, y, w, h = (int(round(v * k)) for v in (box[0] + wx, box[1] + wy, box[2], box[3]))
    return float(magick(shot, "-crop", f"{w}x{h}+{x}+{y}", "+repage", "-colorspace", "gray", "-morphology", "Edge", "Diamond",
                        "-format", "%[fx:mean]", "info:") or 0)


def main():
    if not os.environ.get("WAYLAND_DISPLAY") or not os.environ.get("HYPRLAND_INSTANCE_SIGNATURE"):
        print("No Hyprland to run in (WAYLAND_DISPLAY, HYPRLAND_INSTANCE_SIGNATURE): see the top of this file.")
        return 2
    for need in ("grim", "dbus-daemon"):
        if not shutil.which(need):
            print(f"needs {need}")
            return 2
    home = homes.home("frost-hypr")
    # An Omarchy desktop's state (platform::omarchy), in Transparent mode (no toggles).
    (Path(home) / ".local/state/omarchy/current/theme").mkdir(parents=True)
    toggles = Path(home) / ".local/state/omarchy/toggles/hypr"
    toggles.mkdir(parents=True)
    srv_home, port = homes.home("frost-hypr-server"), free_port()
    server = subprocess.Popen([sys.executable, str(Path(__file__).parent / "server.py"), str(port), srv_home],
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    line = server.stdout.readline()
    if not line.startswith("listening"):
        print("the test server didn't start:", server.stderr.read()[-600:])
        return 1
    url = f"http://127.0.0.1:{port}/"
    # Omarchy (live) as a dark theme, no wallpaper of its own: the page painted as a terminal.
    live = Path(srv_home) / ".local/state/amarchy/app/custom/omarchy-live"
    live.mkdir(parents=True, exist_ok=True)
    (live / "theme.json").write_text(json.dumps({
        "name": "Omarchy (live)", "mode": "dark", "terminal": {}, "font": None, "wallpaper": None, "from": "a dark theme on the test",
        "omarchy": {"theme": "dark", "machine": "test"},
        "vars": {"surface": "#121216", "text": "#d6d2c8", "text-muted": "#a8a397", "accent": "#c8553d", "term-background": "#121216",
                 "term-foreground": "#d6d2c8", "border": "rgb(214 210 200 / 0.2)"}}))
    logf = Path(home) / ".local/state/amarchy/desktop/desktop.log"
    try:
        with OnHyprland(url, home=home) as w:
            w.wait("!!document.querySelector('#look') && typeof app !== 'undefined' && !!app.view", timeout=60)
            w.js("lookWorn(await api('/api/look', {theme: 'omarchy-live', wallpaper: 'none'})); return 1;")
            w.wait("!!document.querySelector('.tcard[data-id]')", timeout=30)
            time.sleep(1.5)
            told = w.js("window.amarchyDesktopGlass")
            check(isinstance(told, dict) and told.get("frost") is True and told.get("mode") == "transparent",
                  f"the page is told the desktop frosts what floats on it, in Transparent ({told})")
            f = w.do("frost")
            check(isinstance(f, dict) and f.get("able") and f.get("surface") and f.get("region"),
                  f"the window bound Hyprland's blur behind its surface, and set a region ({json.dumps(f)[:200]})")
            said = w.js("JSON.parse(uiFrostState.sent || 'null')")
            boxes = (said or {}).get("boxes") or []
            # The region is the page's boxes, inside their edges (the page fills the window: no offset).
            want = sorted([[int(-(-x // 1)), int(-(-y // 1)), int((x + bw) // 1) - int(-(-x // 1)), int((y + bh) // 1) - int(-(-y // 1))]
                           for x, y, bw, bh, r in boxes if r < 1])
            got = sorted(f.get("region") or [])
            square = [b for b in want if b in got]
            check(boxes and len(square) == len(want), f"its region is the page's boxes, where they are in the window ({len(square)} of {len(want)}; {got[:3]} for {want[:3]})")
            check("frost: the desktop blurs behind what floats on the page" in logf.read_text(), "its log says the desktop blurs behind what floats on it")
            hyprctl("reload")       # (what it says of Hyprland is asked again on a reload)
            time.sleep(1.5)
            check("frost: Hyprland blurs behind its boxes" in logf.read_text(),
                  f"and that Hyprland does: its blur on, no no_blur on the window ({[l for l in logf.read_text().splitlines() if 'frost' in l][-1:]})")

            # In a screenshot: behind a card, the wallpaper's lines gone; beside it, sharp.
            w.js("boardTab('projects'); 1")
            card = w.wait("(() => { const c = [...document.querySelectorAll('.tcard[data-id]')].find((c) => { const r = c.getBoundingClientRect();"
                          " return c.offsetParent && r.top > 40 && r.bottom < innerHeight && r.height > 40; });"
                          " if (!c) return null; const r = c.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()", timeout=20)
            time.sleep(1)
            x, y, cw, ch = card
            inside = [x + cw * 0.55, y + 4, cw * 0.3, min(ch - 8, 30)]           # its empty right half, under its title's line
            beside = [8, y + 4, max(16, x - 16), min(ch - 8, 30)] if x > 40 else [x + cw + 8, y + 4, 40, min(ch - 8, 30)]
            on = w.shot(SHOTS / "frost-on.png")
            # Nothing asked: the page's tracker hushed, an empty region set.
            w.js("window.uiFrostSoon = () => {}; window.webkit.messageHandlers.amarchyFrost.postMessage(JSON.stringify({boxes: []})); 1")
            time.sleep(1)
            off = w.shot(SHOTS / "frost-off.png")
            s = {"in_on": sharpness(on, inside), "in_off": sharpness(off, inside), "by_on": sharpness(on, beside), "by_off": sharpness(off, beside)}
            check(s["in_off"] > 0 and s["in_on"] < s["in_off"] * 0.5, f"behind a card, the wallpaper blurred (its fine lines: {s['in_on']:.4f} frosted, {s['in_off']:.4f} not)")
            check(abs(s["by_on"] - s["by_off"]) <= max(0.002, s["by_off"] * 0.25), f"beside it, as sharp either way ({s['by_on']:.4f}, {s['by_off']:.4f})")
            w.js("location.reload(); 1")
            w.wait("!!document.querySelector('.tcard[data-id]') && typeof uiFrostState !== 'undefined' && !!uiFrostState.sent", timeout=40)
            time.sleep(1)

            # A long chat open, scrolled: the region where its boxes are now; what it costs a frame.
            w.js("boardOpen('desk-long'); 1")
            w.wait("[...document.querySelectorAll('.chat-scroll')].some((s) => s.offsetParent && s.scrollHeight > s.clientHeight + 400)", timeout=30)
            time.sleep(1.5)
            cost = w.js("""
              const s = [...document.querySelectorAll('.chat-scroll')].find((x) => x.offsetParent);
              const was = uiFrostNow; let n = 0, ms = 0;
              window.uiFrostNow = () => { const t = performance.now(); was(); ms += performance.now() - t; n++; };
              for (let i = 0; i < 30; i++) { s.scrollTop -= 40; await new Promise((r) => requestAnimationFrame(() => r())); }
              await new Promise((r) => setTimeout(r, 400));
              window.uiFrostNow = was;
              return [n, ms / Math.max(n, 1)];""", timeout=30)
            time.sleep(0.8)
            f = w.do("frost")
            said = w.js("JSON.parse(uiFrostState.sent || 'null')")
            boxes = (said or {}).get("boxes") or []
            want = sorted([[int(-(-x // 1)), int(-(-y // 1)), int((x + bw) // 1) - int(-(-x // 1)), int((y + bh) // 1) - int(-(-y // 1))]
                           for x, y, bw, bh, r in boxes if r < 1])
            got = sorted(f.get("region") or [])
            check(len(boxes) > 3 and all(b in got for b in want), f"a long chat scrolled: its region where its boxes are now ({len(want)} boxes, {len(got)} rects)")
            check(cost and cost[0] >= 10 and cost[1] < 4, f"told on every frame it scrolled, a few milliseconds at most each, on the CPU ({cost and cost[0]} frames, {cost and round(cost[1], 2)} ms)")
            bubble = w.js("(() => { const b = [...document.querySelectorAll('.chat .msg.user .bubble')].map((e) => e.getBoundingClientRect())"
                          ".find((r) => r.top > 80 && r.bottom < innerHeight - 160 && r.width > 120); return b ? [b.left, b.top, b.width, b.height] : null; })()")
            if bubble:
                bx, by, bw, bh = bubble
                inside = [bx + 4, by + 2, min(bw - 8, 60), max(4, min(bh - 4, 6))]
                on = w.shot(SHOTS / "chat-on.png")
                check(sharpness(on, inside) < 0.006, f"behind your bubble, the wallpaper blurred ({sharpness(on, inside):.4f})")
            w.js("boardBack(); 1")
            time.sleep(1)

            # Glassy: Omarchy writes its toggle and reloads Hyprland: all of the window frosted.
            (toggles / "window-glassy.lua").write_text('o.window(".*", { opacity = "0.75 0.75" })\n')
            hyprctl("reload")
            g = None
            for _ in range(40):
                time.sleep(0.25)
                g = w.do("frost")
                if g and g.get("region") and len(g["region"]) == 1:
                    break
            size = w.js("[innerWidth, innerHeight]")
            check(g and g.get("region") == [[0, 0, size[0], size[1]]], f"Glassy (Omarchy switched, Hyprland reloaded): all of the window frosted ({g and g.get('region')})")
            (toggles / "window-glassy.lua").unlink()
            hyprctl("reload")
            back = None
            for _ in range(40):
                time.sleep(0.25)
                back = w.do("frost")
                if back and back.get("region") and len(back["region"]) > 1:
                    break
            check(back and len(back.get("region") or []) > 1, f"back to Transparent: its boxes again ({len((back or {}).get('region') or [])})")

            # Hidden (closed to the tray) and shown again: a new surface, the region set on it.
            before = w.do("frost").get("region")
            w.do("close")
            time.sleep(1)
            hidden = w.do("frost")
            check(hidden and not hidden.get("surface"), f"closed to the tray: its surface gone, the effect let go ({hidden})")
            code, out = w.again()
            again = None
            for _ in range(40):
                time.sleep(0.25)
                again = w.do("frost")
                if again and again.get("surface"):
                    break
            now = w.js("JSON.parse(uiFrostState.sent || 'null')")
            check(again and again.get("surface") and again.get("region"),
                  f"shown again: a region set on its new surface ({(again or {}).get('surface')}, {len((again or {}).get('region') or [])} boxes; before: {len(before or [])}; the page says {len((now or {}).get('boxes') or [])})")
            # Still, it draws nothing: setting a region makes no frames of its own.
            time.sleep(2)
            a = w.do("frost").get("drawn", 0)
            time.sleep(3)
            b = w.do("frost").get("drawn", 0)
            check(b - a <= 12, f"left alone, it draws no frames of its own: a caret's blink at most, never a loop ({b - a} in 3 s)")
            errs = [l for l in logf.read_text().splitlines() if "frost" in l and ("isn't one" in l or "couldn't" in l or "didn't answer" in l)]
            check(not errs, f"nothing went wrong on the way ({errs[:2]})")
            print("\n".join(l for l in logf.read_text().splitlines() if "frost" in l))
    finally:
        server.terminate()
        server.wait()
    print(f"\n{len(failed)} failed:\n  " + "\n  ".join(failed) if failed else f"\nAll passed. Screenshots: {SHOTS}")
    return 1 if failed else 0


def free_port():
    import socket
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


if __name__ == "__main__":
    sys.exit(main())
