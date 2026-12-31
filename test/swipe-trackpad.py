#!/usr/bin/env python3
"""A real trackpad's swipe (app/ui.js uiSwipe), in the real app: two fingers on
a Wayland desktop, into Chromium as Omarchy starts it and WebKitGTK, the
desktop app's.

test/swipe-view.js checks all a swipe does and doesn't, on wheel events made
up in the page's browser. This one checks what those can't: what each browser
makes of a trackpad's own events. For each, on a desktop of its own (sway
with no screen, a trackpad on its seat: axis events from fingers, 8 ms apart,
as libinput sends them):

- the fingers' travel, as the app reads it, is the travel they made (each
  browser multiplies it its own way: SWIPE_UNIT);
- in a chat, left to right (natural scrolling): the board; right to left:
  the chat again; there and back several times, and the page is still
  amarchy's (Chromium's own Back never takes it);
- half as far: nothing; up and down: the chat scrolls, and stays;
- scrolling the traditional way, slowed as Omarchy does (0.4), told so by the
  desktop app (desktop/src/touchpad.rs): left to right is back too.

Needs what test/input-method-view.py needs, but fcitx5 (its browsers and its
app server are used here). Both browsers at once, about 40 seconds.

    python3 test/swipe-trackpad.py               # both
    python3 test/swipe-trackpad.py webkit        # one: chromium | webkit

Exits 0 when every check passed, 1 when one failed, 2 when it can't run here.
"""
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent)); import homes      # (test/homes.py: its home gone with it, however it ends)

REPO = Path(__file__).resolve().parent.parent
ONLY = sys.argv[1] if len(sys.argv) > 1 else None

spec = importlib.util.spec_from_file_location("input_method_view", REPO / "test/input-method-view.py")
view = importlib.util.module_from_spec(spec)
argv, sys.argv = sys.argv, sys.argv[:1]
spec.loader.exec_module(view)
sys.argv = argv
check, until = view.check, view.until

# (A chat long enough to scroll.)
view.ITEMS[-1]["text"] = "The plan is done.\n\n" + "\n\n".join(f"Paragraph {i}: words enough to fill a line of it." for i in range(60))

# ---- a trackpad on the seat

VP_XML = """<?xml version="1.0" encoding="UTF-8"?>
<protocol name="wlr_virtual_pointer_unstable_v1">
  <interface name="zwlr_virtual_pointer_v1" version="2">
    <request name="motion"><arg name="time" type="uint"/><arg name="dx" type="fixed"/><arg name="dy" type="fixed"/></request>
    <request name="motion_absolute"><arg name="time" type="uint"/><arg name="x" type="uint"/><arg name="y" type="uint"/><arg name="x_extent" type="uint"/><arg name="y_extent" type="uint"/></request>
    <request name="button"><arg name="time" type="uint"/><arg name="button" type="uint"/><arg name="state" type="uint"/></request>
    <request name="axis"><arg name="time" type="uint"/><arg name="axis" type="uint"/><arg name="value" type="fixed"/></request>
    <request name="frame"/>
    <request name="axis_source"><arg name="axis_source" type="uint"/></request>
    <request name="axis_stop"><arg name="time" type="uint"/><arg name="axis" type="uint"/></request>
    <request name="axis_discrete"><arg name="time" type="uint"/><arg name="axis" type="uint"/><arg name="value" type="fixed"/><arg name="discrete" type="int"/></request>
    <request name="destroy" type="destructor" since="1"/>
  </interface>
  <interface name="zwlr_virtual_pointer_manager_v1" version="2">
    <request name="create_virtual_pointer"><arg name="seat" type="object" interface="wl_seat" allow-null="true"/><arg name="id" type="new_id" interface="zwlr_virtual_pointer_v1"/></request>
    <request name="destroy" type="destructor" since="1"/>
  </interface>
</protocol>
"""

# move <x> <y>: the pointer there; swipe <dx> <dy> <n> <ms>: n events of
# that much each, ms apart, then the fingers off.
VP_C = r"""
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <wayland-client.h>
#include "vp-protocol.h"
static struct wl_seat *seat; static struct zwlr_virtual_pointer_manager_v1 *m;
static void g(void *d, struct wl_registry *r, uint32_t n, const char *i, uint32_t v) {
  if (!strcmp(i, "wl_seat")) seat = wl_registry_bind(r, n, &wl_seat_interface, 1);
  else if (!strcmp(i, "zwlr_virtual_pointer_manager_v1")) m = wl_registry_bind(r, n, &zwlr_virtual_pointer_manager_v1_interface, 1); }
static void gr(void *d, struct wl_registry *r, uint32_t n) {}
static const struct wl_registry_listener L = { g, gr };
static uint32_t now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000 + t.tv_nsec / 1000000; }
int main(void) {
  struct wl_display *d = wl_display_connect(NULL); if (!d) return 1;
  struct wl_registry *r = wl_display_get_registry(d); wl_registry_add_listener(r, &L, NULL); wl_display_roundtrip(d);
  if (!m) { fprintf(stderr, "no virtual pointer\n"); return 1; }
  struct zwlr_virtual_pointer_v1 *p = zwlr_virtual_pointer_manager_v1_create_virtual_pointer(m, seat);
  wl_display_roundtrip(d); printf("ready\n"); fflush(stdout);
  char s[256];
  while (fgets(s, sizeof s, stdin)) {
    double dx, dy; int x, y, n, ms;
    if (sscanf(s, "move %d %d", &x, &y) == 2) { zwlr_virtual_pointer_v1_motion_absolute(p, now(), x, y, 1280, 800); zwlr_virtual_pointer_v1_frame(p); }
    else if (sscanf(s, "swipe %lf %lf %d %d", &dx, &dy, &n, &ms) == 4) {
      for (int i = 0; i < n; i++) {
        zwlr_virtual_pointer_v1_axis_source(p, 1);
        if (dx) zwlr_virtual_pointer_v1_axis(p, now(), 1, wl_fixed_from_double(dx));
        if (dy) zwlr_virtual_pointer_v1_axis(p, now(), 0, wl_fixed_from_double(dy));
        zwlr_virtual_pointer_v1_frame(p); wl_display_roundtrip(d); usleep(ms * 1000);
      }
      zwlr_virtual_pointer_v1_axis_source(p, 1);
      if (dx) zwlr_virtual_pointer_v1_axis_stop(p, now(), 1);
      if (dy) zwlr_virtual_pointer_v1_axis_stop(p, now(), 0);
      zwlr_virtual_pointer_v1_frame(p);
    } else { printf("no\n"); fflush(stdout); continue; }
    wl_display_roundtrip(d); printf("ok\n"); fflush(stdout);
  }
  return 0;
}
"""


def build_trackpad(work):
    d = work / "vp"
    d.mkdir()
    (d / "vp.xml").write_text(VP_XML)
    (d / "tp.c").write_text(VP_C)
    try:
        for what, to in (("client-header", "vp-protocol.h"), ("private-code", "vp-protocol.c")):
            subprocess.run(["wayland-scanner", what, "vp.xml", to], cwd=d, check=True, capture_output=True)
        flags = subprocess.run(["pkg-config", "--cflags", "--libs", "wayland-client"], check=True, capture_output=True, text=True).stdout.split()
        subprocess.run(["cc", "-O1", "-o", "tp", "tp.c", "vp-protocol.c", *flags], cwd=d, check=True, capture_output=True, text=True)
    except (subprocess.CalledProcessError, FileNotFoundError) as e:
        raise RuntimeError(f"can't build the trackpad: {getattr(e, 'stderr', '') or e}")
    return d / "tp"


class Trackpad(view.Keyboard):
    def move(self, x, y):
        return self.send(f"move {x} {y}")

    def swipe(self, x, y=0, events=20, speed=1, natural=True):
        """The fingers x to the right and y down; the desktop's scroll_factor and natural_scroll."""
        by = (-1 if natural else 1) * speed / events
        ok = self.send(f"swipe {x * by:.4f} {y * by:.4f} {events} 8")
        time.sleep(0.45)
        return ok


class Desktop:
    """sway with no screen, all of it in sessions of their own, stopped whole at the end."""

    def __init__(self, work, m):
        self.work, self.m, self.procs = work, m, []
        run = work / "run"
        run.mkdir(mode=0o700)
        (work / "bus.conf").write_text(m.BUS_CONF.format(sock=work / "bus"))
        bus = self.start(["dbus-daemon", f"--config-file={work / 'bus.conf'}", "--nofork", "--nopidfile", "--print-address=1"],
                         stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        self.env = {k: v for k, v in os.environ.items() if k not in ("WAYLAND_DISPLAY", "DISPLAY", "GTK_IM_MODULE")}
        self.env.update(XDG_RUNTIME_DIR=str(run), DBUS_SESSION_BUS_ADDRESS=bus.stdout.readline().strip(), NO_AT_BRIDGE="1")
        (work / "sway.conf").write_text("output HEADLESS-1 resolution 1280x800\ndefault_border none\n")
        self.start(["sway", "-c", str(work / "sway.conf")], env=dict(self.env, WLR_BACKENDS="headless", WLR_RENDERER="pixman", WLR_LIBINPUT_NO_DEVICES="1"),
                   stdout=open(work / "sway.log", "w"), stderr=subprocess.STDOUT)
        for _ in range(200):
            socks = [s for s in run.glob("wayland-*") if not s.name.endswith(".lock")]
            if socks:
                break
            time.sleep(0.05)
        else:
            raise RuntimeError(f"sway didn't start: {(work / 'sway.log').read_text()[-400:]}")
        self.env["WAYLAND_DISPLAY"] = socks[0].name

    start, spawn, close = view.Desktop.start, view.Desktop.spawn, view.Desktop.close


def run(where, b, pad):
    until(b, "typeof app !== 'undefined' && app.view && !!row('proj-keys')", 20000)
    if not check(where, b.js("app.desk") is True, "the app, in the wide layout"):
        return
    home = b.js("location.origin")
    b.js("boardTab('projects'); true")
    at = lambda: b.js("desk.current")
    opened = lambda: until(b, "desk.current === 'proj-keys' && __chat().scroller.isConnected && !!document.querySelector('.chat .msg.claude')")

    def open_chat():
        b.js("boardOpen('proj-keys'); true")
        opened()
        time.sleep(0.5)
    open_chat()
    pad.move(600, 380)
    pad.move(640, 400)
    time.sleep(0.3)

    # The travel, as the app reads it.
    b.js("""(() => { window.__went = 0; addEventListener("wheel", (e) => { __went += Math.hypot(e.deltaX, e.deltaY) * SWIPE_UNIT; }, { capture: true, passive: true }); return true; })()""")
    pad.swipe(60)
    went = b.js("__went")
    check(where, 50 < went < 72, f"60 of the fingers' travel is 60 to the app ({went:.0f}: a pixel is 1/{1 / b.js('SWIPE_UNIT'):.0f})")
    check(where, until(b, "!document.querySelector('.ui-swipe')", 1500) and at() == "proj-keys", "that's half a swipe: nothing done, its arrow gone")

    # (Chromium's own Back takes less: from the address too, nothing moved.)
    b.js("window.__where = location.href; true")
    for up, n in ((0.5, 1), (1, 2), (-1, 3)):
        pad.send(f"swipe 0 {up} {n} 8")
        pad.swipe(60)
    check(where, at() == "proj-keys" and b.js("location.href === window.__where"), "the same, begun a little crooked: nothing, nor the browser's own Back")

    top = lambda: b.js("Math.round(__chat().scroller.scrollTop)")
    b.js("__chat().scroller.scrollTop = 500; true")
    time.sleep(0.2)
    was = top()
    pad.swipe(12, 90)
    time.sleep(0.6)
    check(where, at() == "proj-keys" and was - top() > 100, f"up the page: the chat scrolls ({was} to {top()}) and stays")

    ok = True
    for _ in range(3):
        pad.swipe(180)
        ok = ok and until(b, "!desk.current", 1500)
        pad.swipe(-180)
        ok = ok and opened()
        time.sleep(0.4)
    check(where, ok, "left to right the board, right to left the chat again, three times over")
    pad.swipe(180)
    pad.swipe(180)
    pad.swipe(180)
    time.sleep(0.6)
    check(where, b.js("location.origin") == home and b.js("typeof boardOpen === 'function' && !desk.current && location.hash === '#/today'"), "on the board, on and on: still there, never the browser's own Back")

    open_chat()
    b.js("window.amarchyDesktopTouchpad = { natural: false, speed: 0.4 }; true")
    pad.swipe(-180, speed=0.4, natural=False)
    check(where, at() == "proj-keys", "the traditional way, at Omarchy's 0.4, right to left: nothing")
    pad.swipe(180, speed=0.4, natural=False)
    check(where, until(b, "!desk.current", 1500), "...left to right: the board")


def main():
    need = [t for t in ("sway", "dbus-daemon", "cc", "wayland-scanner", "pkg-config") if not shutil.which(t)]
    if need:
        print("can't run here, needs: " + ", ".join(need))
        return 2
    m = view.keys_of_amarchy()
    try:
        import gi
        gi.require_version("Gtk", "3.0")
        gi.require_version("WebKit2", "4.1")
        webkit = True
    except (ImportError, ValueError):
        webkit = False
    chrome = os.environ.get("CHROME") or shutil.which("chromium") or shutil.which("chromium-browser")
    browsers = [("chromium", "Chromium", chrome and (lambda d, url, init: view.Chromium(d, url, init, ["--ozone-platform=wayland"], "omarchy"))),
                ("webkit", "WebKitGTK (the desktop app's)", webkit and (lambda d, url, init: view.WebKitGTK(d, url, init, "webkit")))]
    work = Path(homes.temp_dir("swipe-trackpad-"))
    home = work / "home"
    home.mkdir()
    server = proxy = None
    ran = []
    try:
        vk, tp = view.build_keyboard(work), build_trackpad(work)
        port = view.free_port()
        server = view.app_server(home, port)
        proxy = view.Proxy(port)
        threading.Thread(target=proxy.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{proxy.server_address[1]}/"

        def one(key, where, make):
            # (WebKitGTK's is the desktop app's page: it says so, as there, and hears the wheel as there.)
            init = view.INIT % json.dumps(view.demo_chats())
            if key == "webkit":
                init = 'window.amarchyDesktop = Object.freeze({ version: "0", platform: "linux", omarchy: false, gpu: true });\n' + init
            d = work / key
            d.mkdir()
            desktop = kb = pad = b = None
            try:
                desktop = Desktop(d, m)
                kb = view.Keyboard(vk, desktop.env)      # (first: a seat with no keyboard crashes Chromium)
                pad = Trackpad(tp, desktop.env)
                b = make(desktop, url, init)
                run(where, b, pad)
                ran.append(key)
            except Exception as e:
                check(where, False, f"couldn't run: {e}")
            finally:
                for x in (b, pad, kb, desktop):
                    if x:
                        x.close()
        threads = []
        for key, where, make in browsers:
            if ONLY and ONLY != key:
                continue
            if not make:
                print(f"{where}: not here, skipped")
                continue
            threads.append(threading.Thread(target=one, args=(key, where, make)))
            threads[-1].start()
        for t in threads:
            t.join()
    finally:
        if proxy:
            proxy.shutdown()
        if server:
            server.terminate()
    if not ran and not view.failed:
        print("no browser here to test")
        return 2
    print(f"\n{len(view.failed)} failed:\n  " + "\n  ".join(view.failed) if view.failed else "\nAll good.")
    return 1 if view.failed else 0


if __name__ == "__main__":
    sys.exit(main())
