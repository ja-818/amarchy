# The desktop app

amarchy's app in a window of its own: a thin [Tauri 2](https://tauri.app)
shell around the same app the phone and the browser show (`app/`, served by an
amarchy app server), never a second UI. Linux first (WebKitGTK), with macOS
(WKWebView) and Windows (WebView2) built from the same code. What it does for
someone using it: [the guide](../docs/guide.md#the-desktop-app). What it opens
and how it's opened is part of the contract between machines and apps:
[the plan](../docs/plan-omarchy-and-machines.md) ("The desktop app: how it's
opened, what it opens").

| | |
| --- | --- |
| `src/main.rs` | The window, its navigation rule (amarchy's pages in it, anything else in your browser), the permissions it answers (the microphone yes, the app's own notifications no), links, closing to the tray, `--restart` after an update; on an Omarchy desktop a new build of the app's (its page about to load it in place, `?fresh=`) starts it again instead, fresh (`--fresh`), on the chat it was on, as the tray's Reload does there (loaded in place, the window on Julian's M5 drew nothing more until it was quit; in its first minute a new build loads in place: never a loop of starts) |
| `src/place.rs` | Where its window is on Hyprland, kept across a start (`--restart`, a new build, Reload): Hyprland starts the new one (`hl.dsp.exec_cmd` with rules; hyprlang's `exec [rules]` before 0.53), on the workspace it was on, the keys left where they are unless it had them |
| `src/target.rs` | What it opens (the contract's order), through amarchy's CLI; this machine's amarchy with the local key (its cookie asked for natively, never in an address) |
| `src/links.rs` | `amarchy://chat/<machine>/<id>`, and the app's route to it |
| `src/platform.rs` | Linux: the app id `amarchy`, NVIDIA, the PulseAudio guard, WebKitGTK's settings (the microphone), its load failures, its page's process ending and why (drawing the safe way only after crashes with no sign why), its page's errors in its log, what draws its GL (no GPU: its page painted on the CPU, the page told, `--graphics`), whether it's on an Omarchy desktop (the page told, `amarchyDesktop.omarchy`: its page painted as a terminal there, the theme's terminal background, no wallpaper, as see-through as the terminals' in Omarchy's mode (`glass.rs`), Hyprland fading the window as theirs; every frame drawn whole when asked, `AMARCHY_DESKTOP_WHOLE_FRAMES=1`, WebKit's settings set as they're made) |
| `src/frost.rs` | On a Wayland desktop that can be told what to blur behind a window (Hyprland, KWin: ext-background-effect-v1, bound on GTK's own connection), what its page says: nothing (left to itself Hyprland blurs a see-through window whole), all of it in Glassy (`app/ui.js` uiFrost, `amarchyFrost`; it could name boxes, each set as its surface's region with round corners as steps). Bound again on a new surface (shown again), the desktop's own way while a page loads. Its log says what Hyprland does (its blur on, no `no_blur` rule on the window); elsewhere (X11) the page is told it can't (`amarchyDesktopGlass.frost`) |
| `src/glass.rs` | On an Omarchy desktop, Omarchy's window mode, so the page paints as a terminal there: see-through by itself at 80% in Transparent (as a terminal with a see-through background), solid in Opaque, and in Glassy as see-through as the terminals' backgrounds (what Glassy wrote into the theme's terminal files, else its fade of every window), the window unfaded; told to the page (`<html data-omarchy-windows>`, `--omarchy-glass`) before its first paint, and again at once when Omarchy switches mode (Hyprland's event socket, `configreloaded`) |
| `src/touchpad.rs` | On an Omarchy desktop, how the trackpad scrolls (Hyprland's `natural_scroll`, `scroll_factor`), told to the page (`amarchyDesktopTouchpad`) so a swipe left to right is back whichever way it scrolls (`app/ui.js` uiSwipe); again as Hyprland reloads |
| `src/sound.rs` | What its page can play: GStreamer asked at start; without its plugins, no media in the page (one would end it), its sounds played by the app (`pw-play`), said once, and a start again once they're installed |
| `src/notify.rs` | Its notifications: it follows `GET /api/notices` of what it opens (the contract's "Its notifications"), shows each natively with its buttons, does what a button says as the page would, opens the chat on a click, rings the chat's chime |
| `src/tray.rs` | The tray: Open, Reload, Its log, Quit, and whether something's new |
| `src/journal.rs` | Its log (below) |
| `src/tailnet.rs` | amarchy's own Tailscale node, when it's this computer's: its sign-in (the own page's **Sign in to Tailscale**) and its proxy, for the window (WebKit's proxy settings, never for 127.0.0.1) and the notices |
| `dist/` | Its own page, while the window isn't showing amarchy: looking for it, which one, why not |
| `install.sh` | Built and installed on the machine it runs on (amarchy's `install.sh` runs it on a computer with a desktop) |
| `amarchy.desktop` | Its launcher entry (and `amarchy.desktop.hbs`, the same for Tauri's packages) |
| `test/` | Its tests, on the real window |

## Its log, and how it heals itself

`~/.local/state/amarchy/desktop/desktop.log` (the last 2 MB, then
`desktop.log.1`; the tray's **Its log** opens it): what it does and why
(which board it opens, a start handed over, a notice's button that didn't
go), the machine and its GPU driver, everything GTK, WebKit and GStreamer
write to stderr, a panic too, and what goes wrong in its page (`page: …`:
an error nothing caught, with where; a promise nothing caught;
`console.error`; at most 60 a minute). Readable without a terminal open.

- **A start never does nothing.** A second start hands its arguments to the
  running one and ends at once (asking GStreamer nothing, logging only that
  it started); the running one takes them up on its window's thread, and
  makes its window again if it's gone. One it starts in its place
  (`--restart`, the watchdog) writes its stderr where this one's went, never
  into this one's pipe, which ends with it (`AMARCHY_DESKTOP_STDERR=given`
  says so). Started in another's place by a build before 2026-11-22 22:48,
  which handed over its own pipe, it writes to the journal itself (a stream
  of its own, as `amarchy-desktop`). Wherever its stderr goes, a line goes on
  only when it's taken at once: a pipe nobody reads, full, never holds it up
  (its log has every line).
- **Its page's process crashes**: the page loads again, and the log says
  why, by what that process wrote last. GStreamer's words before it: a sound
  or a video ended it (below), so its page loads no media from then on and
  the GPU isn't blamed. No sign why: twice in ten minutes, it draws the safe
  way from then on (WebKit's DMA-BUF renderer and compositing off, its
  hardware acceleration never), kept in `rendering.json` beside the log;
  `AMARCHY_DESKTOP_GPU=1` tries the GPU again. With no GPU here (its GL the
  CPU's) there's no driver to blame, and that way is slower still: it draws
  on as it does. Three crashes in two minutes:
  its own page says so, with the log's path.
- **GStreamer without its plugins** (`gst-plugins-good`: WebKit's audio
  sink; `gst-plugins-base`: the `.oga` chimes; `gst-plugin-pipewire`: the
  microphone): WebKit aborts its page's process when a page's `<audio>` or
  `<video>` loads with no audio sink. So at start it asks GStreamer (the
  library and plugins WebKit's page process uses) what it has, in a few
  milliseconds; when the page's sounds can't play, its page loads no media
  (a `media-src 'none'` policy, before the page's scripts), and the page's
  sounds (`window.amarchyDesktopMedia.play`) and its notifications' chimes
  are played by the app itself, with `pw-play` (or `paplay`). It says what's
  missing and the command in its log, once in a notification, in Settings,
  and when dictation can't start; once they're installed it sees GStreamer's
  plugins change and starts again by itself. `AMARCHY_DESKTOP_SOUND=1` lets
  the page play them even so.
- **No GPU to draw with** (a GPU whose Linux driver isn't there yet, as
  Apple's M5 today; a virtual machine): Mesa runs WebKit's GL on the CPU
  (llvmpipe), every frame a GPU's work emulated. It asks EGL what draws its
  GL before the window, in a process of its own (`amarchy-desktop
  --graphics` says it too), and there its page's tiles are painted with
  Skia's CPU raster (`WEBKIT_SKIA_ENABLE_CPU_RENDERING=1`), compositing kept
  (without it WebKit 2.54 paints on the page's own thread, and held keys came
  out seconds late). `AMARCHY_DESKTOP_GPU=1` paints through GL anyway. The
  page itself draws as few frames as it can, anywhere: what moves for as long
  as it's on screen moves with the spinners' tick (app.js, the beat).
- **Old frames on Omarchy**: WebKit (2.50 and later) draws
  only what changed in a frame into buffers it takes turns with, and tells
  the window only that part changed. In the window on Omarchy (then see-through)
  with no GPU (an M5), back from a chat, one of them kept the chat's head
  under the board's bar, and the two took turns on screen, many times a
  second (WebKit bug 305758 is one of this kind). After each big change (a
  chat opened or closed, the other tab, a board, the side panel, a sheet, a
  menu or a toast come or gone) its page draws the whole window again for a
  few frames, through every buffer (`app/ui.js` `uiWhole`: a veil of black
  at 1 or 2 of 255, a color WebKit counts as changed, too little to see),
  then only what changes. Every frame drawn whole costs a computer with no
  GPU three or four times the CPU, so it's there to ask for when the page's
  own way isn't enough: `AMARCHY_DESKTOP_WHOLE_FRAMES=1` (set as WebKit makes
  its settings: it reads them once, as it sets its page up). Its log says
  which way it draws.
- **Its window's thread stuck** (a start handed over not taken up in 8 s, or
  no answer for 45 s): it starts again as a new process, on the chat it was
  asked for, and the stuck one ends.

## Build and run

Needs Rust, WebKitGTK 4.1 and libayatana-appindicator (on Arch: `rust
webkit2gtk-4.1 libayatana-appindicator`, and `gst-plugins-good
gst-plugins-base gst-plugin-pipewire` for its sounds and microphone).

```sh
cargo run -- --url https://<your amarchy>.ts.net     # a server, by hand
cargo run                                           # what it finds (the contract's order)
./install.sh                                        # built and installed as amarchy's install.sh does
```

## Tests

```sh
cargo test                                          # links, addresses, arguments, colors
cargo build --features test-hooks                   # the build the window tests drive
python3 test/shell-test.py                          # the real window under Xvfb: what it opens, the
                                                    # local key, pairing, the chooser, links, the tray,
                                                    # its size, no white flash, its page's own words, its
                                                    # notifications (buttons, a click, closed, a chime,
                                                    # a restart), its self-healing, amarchy's own
                                                    # Tailscale node (its sign-in, through its proxy),
                                                    # on an Omarchy desktop (painted as a terminal in each
                                                    # of Omarchy's modes, a switch followed live; the desktop
                                                    # through it under picom when it's installed; drawn whole a
                                                    # moment after a big change, every frame when asked), how it draws
                                                    # (no GPU: painted on the CPU, light at work, held keys
                                                    # in as pressed), its stderr (a pipe nobody reads)
python3 test/renew-hypr.py                          # in a real Hyprland (below): a new build of the app's
                                                    # starts it again, back on its workspace, the keys left
                                                    # in your terminal (or its, if it had them), fresh, on
                                                    # its chat; in its first minute loaded in place; Reload
python3 test/frost-hypr.py                          # in a real Hyprland (below): nothing blurred behind
                                                    # the window (a screenshot), Glassy all of it, bound
                                                    # again shown from the tray, its log
python3 test/sound-test.py                          # GStreamer without its plugins (Julian's M5; its core
                                                    # elements only; none at all): no media in the page,
                                                    # nothing ends it, its sounds played by the app, said
                                                    # once; installed: it starts again; a sound's crash
                                                    # isn't blamed on the GPU
python3 ../test/desktop-notices.py                  # the server's side: kept, streamed, the buttons
python3 test/install-test.py                        # install.sh when pacman can't get a package (a 404,
                                                    # a system update half done): built anyway without
                                                    # the sounds' and mic's, mise's Rust, why
python3 test/compare.py                             # the window next to Chromium, phone and wide: the
                                                    # same layout (boxes to 3 px), side by side pictures
```

`test/shell.py` runs the app in an X server of its own (Xvfb) with a D-Bus of
its own, real keys and clicks (xdotool), JavaScript in its window (the
`test-hooks` feature: never in a build for people), screenshots and its memory,
and a notification daemon on that bus (`test/notifyd.py`, PyGObject) that
records what it shows and presses its buttons.
`test/frost-hypr.py` runs the app in a Hyprland you give it (its
`WAYLAND_DISPLAY`, `HYPRLAND_INSTANCE_SIGNATURE`, `XDG_RUNTIME_DIR`; `HYPRCTL=`),
with its blur on, a busy wallpaper behind (swaybg) and a rule fading the window
(`hl.window_rule({ match = { class = "amarchy" }, opacity = "0.86 0.86" })`),
and grim for screenshots. On a computer with no screen (amarchy's server),
Hyprland runs on the kernel's virtual display, on the CPU as on an M5: its
packages unpacked into a folder of their own (`pacman -Sp hyprland` gives
their addresses), `sudo modprobe vkms`, the device opened to you
(`sudo chmod 666 /dev/dri/card0`), `sudo seatd -g $USER`, then
`LIBSEAT_BACKEND=seatd LD_LIBRARY_PATH=<it>/usr/lib <it>/usr/bin/Hyprland -c <config>`
with a short `XDG_RUNTIME_DIR` (its socket's path has a limit) and
`hl.monitor({ output = "Virtual-1", mode = "2560x1600@59.99", scale = 2 })`
(a screen smaller than the window's least size squeezes it and the frost
lands off). `sudo modprobe -r vkms` after.
`test/server.py` is an amarchy app server with a home and tmux of its own, as a
server through Tailscale or as this machine's own (`--local`, the real local
key). Nothing in them reaches a real machine: amarchy's CLI there is a made-up
one, or this checkout's on a test home with pairing refused. Its homes go under
`~/.cache/amarchy-tests` (unless `TMPDIR` says) and away at the end, however
the test ends (`test/homes.py`, as every amarchy test's: a Ctrl-C or a kill too;
`KEEP=1` keeps them). Needs Xvfb,
xdotool, ImageMagick, dbus, tmux and PyGObject (and for compare.py, Chromium
with playwright-core, as the app's view tests).

## Packages

CI (`.github/workflows/desktop.yml`) builds and tests it on Linux (x86_64 and
aarch64), macOS and Windows, and keeps its packages (deb, rpm, AppImage, dmg,
the Windows installer) as the run's artifacts. The deb and the rpm depend on
GStreamer's good, base and PipeWire plugins (its sounds and microphone); it
stays up without them all the same. `packaging/arch/PKGBUILD` is
`amarchy-desktop-git` for the AUR and omarchy-pkgs, built from amarchy's main
(`makepkg -si`). Nothing is published: that's Julian's call.
