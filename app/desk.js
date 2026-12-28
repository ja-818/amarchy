// amarchy on your computer: the app in a browser on a wide screen (its wide
// layout). The board (tasks.js) has the window: your chats and tasks as
// cards. A chat opened takes the window over it (chat.js, the phone's), and
// beside it a side panel with its Terminal (the
// session's own, and Claude's classic one: real terminals, xterm.js, attached
// to the session's tmux on the host), its Changes and its Details. The phone
// and every browser show the same session at once. The keys are amarchy's
// (Ctrl+Alt+…), the look the one picked in the app (openLook). Loaded before
// app.js, whose helpers it uses (h, glyph, api, toast, sessionRow…); app.js
// starts it on a wide screen (deskStart).
"use strict";

const desk = {
  current: null,        // the session on screen
  archived: null,       // an archived mission open read-only over the board
  archivedItem: null,   // its metadata
  chat: null,           // its chat (chat.js's Chat)
  focus: "chat",        // where the keyboard is: chat, side (the panel), term (a terminal in it)
  focusPane: null,      // the terminal (TermPane) with the keyboard
  sideTab: null,        // the side panel's tab you left open: term, changes, details, none (closed)
  sideWide: false,      // the side panel over the whole width
  sideWidth: 0,
  sideOn: null,         // the tab and the chat the side panel's view was opened on
  revealed: false,      // a terminal asked for with Show terminals off: shown, for this session
  terminal: null,       // the side panel's views
  changes: null,
  details: null,
  statuses: null,       // each session's status as last seen, for the chime
  el: null,
};
const enc = new TextEncoder();

// The terminals style themselves with <style> elements of their own, which
// the app's CSP takes only with this page's nonce (the server's, each time).
const STYLE_NONCE = (document.querySelector('meta[name="style-nonce"]') || {}).content || "";
if (STYLE_NONCE && !STYLE_NONCE.startsWith("{")) {
  const make = document.createElement.bind(document);
  document.createElement = (tag, opts) => {
    const el = make(tag, opts);
    if (String(tag).toLowerCase() === "style") el.nonce = STYLE_NONCE;
    return el;
  };
}

// ---- xterm.js, loaded when a terminal is first shown (vendor/, pinned)

const XTERM = ["vendor/xterm-6.0.0.js", "vendor/xterm-addon-fit-0.11.0.js",
               "vendor/xterm-addon-unicode11-0.9.0.js", "vendor/xterm-addon-web-links-0.12.0.js"];
const WEBGL = "vendor/xterm-addon-webgl-0.19.0.js";
// The terminals draw with the DOM unless you ask for WebGL in the settings
// (faster, but not tried on every GPU: in a headless test at 2x it drew the
// text twice too big).
const webgl = () => store.get("renderer") === "webgl";
let xtermLoading = null;

// All at once, run in their order (async off: the addons after xterm.js).
function loadXterm() {
  if (xtermLoading) return xtermLoading;
  const css = h("link", { rel: "stylesheet", href: "vendor/xterm-6.0.0.css" });
  document.head.prepend(css);
  const one = (src) => new Promise((ok, fail) => {
    const s = h("script", { src });
    s.async = false;
    s.addEventListener("load", ok);
    s.addEventListener("error", () => fail(new Error(`couldn't load ${src}`)));
    document.head.append(s);
  });
  xtermLoading = (async () => {
    await Promise.all((webgl() ? [...XTERM, WEBGL] : XTERM).map(one));
    // The look's monospace font, before the terminals measure it. Its Nerd
    // Font icons are a file of their own (theme.css), fetched when one is
    // drawn; WebGL draws each glyph once, so it has them first.
    const family = termFont();
    const icons = webgl() ? [""] : [];
    try {
      await Promise.all(["", "bold "].flatMap((b) => [document.fonts.load(`${b}16px ${family}`),
                                                     ...icons.map((c) => document.fonts.load(`${b}16px ${family}`, c))]));
    } catch (e) { /* its fallback, then */ }
  })();
  return xtermLoading;
}

// On the way while the board is up: a chat's terminal opens without
// waiting for them (fetched only, not run until one is shown).
function preloadXterm() {
  if (xtermLoading) return;
  document.head.append(h("link", { rel: "preload", as: "style", href: "vendor/xterm-6.0.0.css" }),
    ...(webgl() ? [...XTERM, WEBGL] : XTERM).map((href) => h("link", { rel: "preload", as: "script", href })));
}

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
}

function termFont() { return cssVar("font-code") || "ui-monospace, Menlo, monospace"; }

// The terminals' font size: yours if you changed it here, else the look's.
function termSize() {
  const mine = parseFloat(store.get("term-size") || "");
  if (mine >= 6 && mine <= 40) return mine;
  const sent = parseFloat(cssVar("term-size"));
  return sent >= 6 && sent <= 40 ? sent : 12;
}

// A color as xterm.js reads one (#rrggbb, or rgba() with its alpha times a).
const colorCtx = document.createElement("canvas").getContext("2d");
function termColor(c, a) {
  colorCtx.fillStyle = "#000";
  colorCtx.fillStyle = c || "#000";
  const v = colorCtx.fillStyle;
  let r, g, b, alpha = 1;
  if (v[0] === "#") [r, g, b] = [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
  else [r, g, b, alpha] = v.replace(/[^\d.,]/g, "").split(",").map(Number);
  alpha = (alpha === undefined ? 1 : alpha) * (a === undefined ? 1 : a);
  return alpha >= 1 ? `#${[r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("")}` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Your theme's terminal colors. The background is the window's (.term-box),
// as see-through as the look's terminals over the wallpaper, or the
// phone app's glass: the terminal's own is clear (what's drawn in reverse
// still takes its color, solid).
function termTheme() {
  const bg = cssVar("term-background") || cssVar("surface");
  const names = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];
  const theme = {
    foreground: termColor(cssVar("term-foreground") || cssVar("text")),
    background: termColor(bg, 0),
    cursor: termColor(cssVar("term-cursor") || cssVar("text")),
    cursorAccent: termColor(bg),
    selectionBackground: termColor(cssVar("term-selection-background") || cssVar("text-selection"), 0.5),
    selectionForeground: termColor(cssVar("term-selection-foreground") || cssVar("text")),
  };
  names.forEach((n, i) => {
    theme[n] = termColor(cssVar(`term-${i}`));
    theme[`bright${n[0].toUpperCase()}${n.slice(1)}`] = termColor(cssVar(`term-${i + 8}`));
  });
  return theme;
}

function wsURL(path) {
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${path}`;
}

// ---- a real terminal: a session's Claude or its own, attached to its tmux

const HOLD_MS = 450;         // a finger held this long on a terminal: its menu (Paste, Select text)
const TMUX_WHEEL = 5;       // lines tmux scrolls back for one turn of the wheel

class TermPane {
  // which: "claude" or "term". opts: size (its font size), hold(x, y) (a
  // finger held on it, or a right click: its menu there), files(list)
  // (pictures or files pasted or dropped on it).
  constructor(which, opts) {
    this.which = which;
    this.opts = opts || {};
    this.el = h("div", { class: `term-host ${which}` });
    this.statusEl = h("div", { class: "term-status", hidden: true });
    this.box = h("div", { class: `term-box ${which}` }, this.el, this.statusEl);
    this.sid = null;
    this.ws = null;
    this.term = null;
    this.retry = 0;
  }

  async build() {
    await loadXterm();
    if (this.term) return;
    const t = this.term = new Terminal({
      fontFamily: termFont(), fontSize: this.size(), lineHeight: 1,
      theme: termTheme(), allowTransparency: true, allowProposedApi: true,
      drawBoldTextInBrightColors: false, minimumContrastRatio: 1, rescaleOverlappingGlyphs: true,
      customGlyphs: true, cursorBlink: false, scrollback: 1000,
      macOptionIsMeta: store.get("option-meta") !== "off", macOptionClickForcesSelection: true,
      linkHandler: { activate: (e, uri) => openLink(uri), allowNonHttpProtocols: false },
    });
    this.fitter = new FitAddon.FitAddon();
    t.loadAddon(this.fitter);
    t.loadAddon(new Unicode11Addon.Unicode11Addon());
    t.unicode.activeVersion = "11";
    t.loadAddon(new WebLinksAddon.WebLinksAddon((e, uri) => openLink(uri)));
    t.open(this.el);
    this.renderer();
    // What tmux copies (a selection, set-clipboard on) to your clipboard.
    t.parser.registerOscHandler(52, (data) => {
      const b64 = data.slice(data.indexOf(";") + 1);
      if (b64 && b64 !== "?") {
        try { copyText(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))); }
        catch (e) { /* not base64 */ }
      }
      return true;
    });
    t.onData((d) => {
      // A key typed after scrolling back: the terminal back at its prompt
      // first (tmux would take it as its copy mode's), as a terminal of its
      // own would; what the mouse and the focus report isn't a key.
      if (this.back && !/^\x1b\[(<|M|I$|O$)/.test(d)) this.bottom();
      this.send(enc.encode(d));
    });
    t.onBinary((d) => this.send(Uint8Array.from(d, (c) => c.charCodeAt(0) & 0xff)));
    t.onResize(({ cols, rows }) => this.control({ resize: [cols, rows] }));
    t.attachCustomKeyEventHandler((e) => this.key(e));
    t.textarea.addEventListener("focus", () => paneFocused(this));
    t.textarea.addEventListener("blur", () => paneFocused(null));
    new ResizeObserver(() => this.fit()).observe(this.el);
    // The wheel turned back: what's typed next comes back to the prompt.
    this.el.addEventListener("wheel", (e) => { if (e.deltaY < 0) this.back = true; }, { capture: true, passive: true });
    this.pasting();
    this.touching();
    this.pointing();
    this.fit();
  }

  // WebGL when asked for (and it works); else the DOM.
  renderer() {
    if (!webgl() || typeof WebglAddon === "undefined") return;
    try {
      const gl = new WebglAddon.WebglAddon();
      gl.onContextLoss(() => gl.dispose());
      this.term.loadAddon(gl);
    } catch (e) { /* the DOM renderer */ }
  }

  fit() {
    if (!this.term || !this.el.offsetWidth || !this.el.offsetHeight) return;
    const d = this.fitter.proposeDimensions();
    if (d && d.cols > 1 && d.rows > 1 && (d.cols !== this.term.cols || d.rows !== this.term.rows)) this.fitter.fit();
  }

  // Wear the look again (it changed), or another font size.
  restyle() {
    if (!this.term) return;
    this.term.options.theme = termTheme();
    this.term.options.fontFamily = termFont();
    this.term.options.fontSize = this.size();
    this.term.options.macOptionIsMeta = store.get("option-meta") !== "off";
    this.fit();
  }

  size() {
    const s = this.opts.size;
    return (typeof s === "function" ? s() : s) || termSize();
  }

  async open(sid) {
    if (this.sid === sid && (this.ws || this.timer)) return;
    this.disconnect();
    this.sid = sid;
    this.exited = null;
    await this.build();
    // Another session's: its screen goes, not shown until this one's comes.
    if (this.sid === sid && this.drawn !== sid) {
      this.term.reset();
      this.drawn = sid;
    }
    if (this.sid === sid && !this.ws) this.connect();
  }

  connect() {
    clearTimeout(this.timer);
    this.timer = null;
    this.fit();
    const sid = this.sid;
    const q = new URLSearchParams({ cols: this.term.cols, rows: this.term.rows });
    const ws = this.ws = new WebSocket(wsURL(chatPath(sid, `/tty/${this.which}?${q}`)));
    ws.binaryType = "arraybuffer";
    let fresh = true;
    ws.onopen = () => { this.retry = 0; this.status(null); };
    ws.onmessage = (e) => {
      if (typeof e.data === "string") {
        let d = {};
        try { d = JSON.parse(e.data); } catch (err) { return; }
        if (typeof d.exit === "number") this.exited = d.exit;
        return;
      }
      // tmux draws the whole screen when it attaches: the last one's goes first.
      if (fresh) { this.term.reset(); fresh = false; }
      this.term.write(new Uint8Array(e.data));
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;     // let go of on purpose
      this.ws = null;
      if (this.exited === 3) {        // the session is gone (attach said why on the screen)
        this.status("This chat was closed");
        return;
      }
      // Back as soon as it can: the network dropped, the server restarted
      // (amarchy was updated), or tmux started over.
      const wait = this.exited !== null ? 300 : Math.min(500 * 2 ** this.retry++, 8000);
      this.exited = null;
      if (wait > 600) this.status("Reconnecting…");
      this.timer = setTimeout(() => { if (this.sid === sid && !this.ws) this.connect(); }, wait);
    };
  }

  disconnect() {
    clearTimeout(this.timer);
    this.timer = null;
    const ws = this.ws;
    this.ws = null;
    if (ws) ws.close();
    this.sid = null;
  }

  status(text) {
    this.statusEl.hidden = !text;
    this.statusEl.textContent = text || "";
  }

  send(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(data);
  }

  // Connected: what's sent now reaches it.
  live() {
    return !!(this.term && this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  control(msg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  focus() { if (this.term) this.term.focus(); }

  // The keys a browser would otherwise have, as a terminal sends them.
  key(e) {
    if (e.type !== "keydown") return true;
    const plain = !e.ctrlKey && !e.altKey && !e.metaKey;
    if (this.which === "claude") {
      // Shift+Enter: a new line in Claude's prompt, as Alt+Enter is.
      if (e.key === "Enter" && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        this.send(enc.encode("\x1b\r"));
        return false;
      }
      // Ctrl+V: Claude pastes an image, from this browser's clipboard.
      if (e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && e.code === "KeyV") {
        e.preventDefault();
        this.pasteFromClipboard();
        return false;
      }
    }
    return true;
  }

  // A picture or a file pasted (⌘V) or dropped on it: opts.files has it
  // (terminal.js: into Claude's prompt as Ctrl+V does, or uploaded and its
  // path typed). Without it, Claude's takes an image (to the host, then
  // Ctrl+V, with which Claude asks for it).
  pasting() {
    const take = (files) => {
      files = files.filter(Boolean);
      if (this.opts.files) return this.opts.files(files);
      const img = files.find((f) => /^image\//.test(f.type));
      if (img && this.which === "claude") this.pasteImage(img);
    };
    const wanted = (files) => files.length && (this.opts.files || (this.which === "claude" && files.some((f) => /^image\//.test(f.type))));
    this.box.addEventListener("paste", (e) => {
      const d = e.clipboardData;
      const files = d ? Array.from(d.items).filter((i) => i.kind === "file").map((i) => i.getAsFile()).filter(Boolean) : [];
      // Text (even with a picture of it, as from a sheet): the terminal pastes
      // it, and wl-paste on the host has it too.
      if (!wanted(files) || (d.getData("text/plain") || "").trim()) {
        clipText(d && d.getData("text/plain"), this.sid);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      take(files);
    }, true);
    this.box.addEventListener("dragover", (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files")) e.preventDefault();
    });
    this.box.addEventListener("drop", (e) => {
      const files = e.dataTransfer ? Array.from(e.dataTransfer.files || []) : [];
      if (!wanted(files)) return;
      e.preventDefault();
      this.focus();
      take(files);
    });
  }

  // A finger on it, as on a phone's messages: a swipe up or down scrolls
  // back through what it printed (tmux's scrollback, as the wheel does) and
  // a flick goes on a while; held still, its menu (opts.hold: Paste, Select
  // text) and no tap after it. A tap is a tap: the keyboard, a link.
  touching() {
    const box = this.box;
    let start = null, timer = null, held = false, swiping = false, lastY = 0, lastT = 0, speed = 0, glide = 0;
    const reset = () => { clearTimeout(timer); start = null; swiping = false; };
    box.addEventListener("touchstart", (e) => {
      cancelAnimationFrame(glide);
      reset();
      held = false;
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      start = { x: t.clientX, y: t.clientY };
      lastY = t.clientY;
      lastT = e.timeStamp;
      speed = 0;
      this.scrolled = 0;
      if (this.opts.hold) timer = setTimeout(() => { held = true; const at = start; reset(); this.opts.hold(at.x, at.y); }, HOLD_MS);
    }, { capture: true, passive: true });
    box.addEventListener("touchmove", (e) => {
      if (held) { e.preventDefault(); return; }
      if (!start || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - start.x, dy = t.clientY - start.y;
      if (!swiping) {
        if (Math.hypot(dx, dy) < 8) return;
        clearTimeout(timer);
        if (Math.abs(dy) < Math.abs(dx)) { start = null; return; }     // sideways: not ours
        swiping = true;
      }
      e.preventDefault();
      e.stopPropagation();
      const d = t.clientY - lastY, dt = Math.max(1, e.timeStamp - lastT);
      speed = 0.7 * (d / dt) + 0.3 * speed;
      lastY = t.clientY;
      lastT = e.timeStamp;
      this.scrollBy(-d, t.clientX, t.clientY);
    }, { capture: true, passive: false });
    box.addEventListener("touchend", (e) => {
      const was = swiping;
      reset();
      // Held: its menu is up, and the finger lifting isn't a tap (no keyboard).
      if (held) { e.preventDefault(); held = false; return; }
      if (!was) return;
      e.preventDefault();
      // A flick: on a while, slower and slower, as a phone's lists do.
      let v = speed, last = performance.now();
      const x = e.changedTouches[0] ? e.changedTouches[0].clientX : 0, y = e.changedTouches[0] ? e.changedTouches[0].clientY : 0;
      const step = (now) => {
        const dt = now - last;
        last = now;
        v *= Math.pow(0.995, dt);
        if (Math.abs(v) < 0.05) return;
        this.scrollBy(-v * dt, x, y);
        glide = requestAnimationFrame(step);
      };
      if (Math.abs(v) > 0.3) glide = requestAnimationFrame(step);
    }, { capture: true, passive: false });
    box.addEventListener("touchcancel", () => { reset(); held = false; }, { capture: true, passive: true });
  }

  // A right click: the same menu, where it was (not tmux's own, nor the
  // browser's). With Shift, the browser's.
  pointing() {
    const box = this.box;
    const mine = (e) => e.button === 2 && !e.shiftKey && this.opts.hold && !(e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents);
    box.addEventListener("mousedown", (e) => { if (mine(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
    box.addEventListener("mouseup", (e) => { if (mine(e)) e.stopPropagation(); }, true);
    box.addEventListener("contextmenu", (e) => {
      if (e.shiftKey || !this.opts.hold) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return;     // a finger held: touching() has it
      this.opts.hold(e.clientX, e.clientY);
    }, true);
  }

  // Scrolled by px (up when less than 0), as the wheel would: tmux scrolls
  // back (its copy mode) when it has the mouse, a turn of the wheel being
  // TMUX_WHEEL lines; else the terminal's own scrollback, line by line.
  scrollBy(px, x, y) {
    if (!this.term) return;
    const screen = this.term.element && this.term.element.querySelector(".xterm-screen");
    const cell = screen && screen.clientHeight ? screen.clientHeight / this.term.rows : 16;
    const mouse = this.term.modes.mouseTrackingMode !== "none";
    const unit = mouse ? cell * TMUX_WHEEL : cell;
    this.scrolled = (this.scrolled || 0) + px;
    // Whole turns, but a hair short of one is one: a finger's positions are
    // fractions of a pixel (a phone's, at 3x), and a swipe of three turns'
    // worth came out 239.99997 px of 240, one turn short.
    const n = Math.trunc(this.scrolled / unit + Math.sign(this.scrolled) * 1e-3);
    if (!n) return;
    this.scrolled -= n * unit;
    if (!mouse) return this.term.scrollLines(n);
    for (let i = 0; i < Math.abs(n); i++)
      screen.dispatchEvent(new WheelEvent("wheel", { deltaY: Math.sign(n), deltaMode: WheelEvent.DOM_DELTA_LINE,
                                                     clientX: x, clientY: y, bubbles: true, cancelable: true }));
  }

  // Text into it as a paste: bracketed when the program asked for that
  // (Claude, the shell: it lands whole, a new line in it doesn't run
  // anything), back at the bottom first.
  paste(text) {
    if (!this.term || !text) return;
    this.bottom();
    this.term.paste(text);
  }

  // Back at the bottom, live (out of tmux's copy mode, where scrolling back
  // left it): what's typed next lands at the prompt.
  bottom() {
    this.back = false;
    this.control({ bottom: true });
  }

  async pasteFromClipboard() {
    let blob = null;
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => /^image\//.test(t));
        if (type) { blob = await item.getType(type); break; }
        if (item.types.includes("text/plain")) clipText(await (await item.getType("text/plain")).text(), this.sid);
      }
    } catch (e) {
      // Not allowed (or nothing to read): Claude says so, as it would there.
    }
    if (blob) await this.pasteImage(blob);
    else this.send(enc.encode("\x16"));
  }

  // A picture into Claude's prompt: the host's clipboard (what wl-paste
  // gives Claude), then Ctrl+V, with which Claude asks for it ([Image #1]
  // in its prompt). True once it's there.
  async pasteImage(blob) {
    try {
      const kind = /^image\/(png|jpeg|gif|webp)$/.test(blob.type) ? blob.type : "image/png";
      const img = kind === blob.type ? blob : await asPNG(blob);
      if (img.size > 18e6) throw new Error("That image is too big (18 MB at most)");
      await api(machinePath(this.sid, "/api/clip"), { type: kind, data: await base64Of(img) });
      this.bottom();
      this.send(enc.encode("\x16"));
      return true;
    } catch (e) {
      toast(e.message);
      return false;
    }
  }
}

async function asPNG(blob) {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement("canvas");
  c.width = bmp.width;
  c.height = bmp.height;
  c.getContext("2d").drawImage(bmp, 0, 0);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("couldn't read the image"))), "image/png"));
}

// What tmux copied, to your clipboard. Safari only lets a page write it
// right after a click or a key: then a click on the notice does it. True
// when it's there already.
async function copyText(text) {
  clipText(text);       // the host's wl-paste has it too
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    toast("Copied in the terminal: click here to copy it here too");
    const t = document.querySelector(".toast:not(.stay)");
    if (t) {
      t.classList.add("action");
      t.addEventListener("click", () => { navigator.clipboard.writeText(text).catch(() => {}); t.remove(); }, { once: true });
    }
    return false;
  }
}

// ---- the layout: a chat opened from the board, and beside it the side
// panel: its Terminal, Changes and Details. An agent's has its quests on the
// other side, always there (quests.js)

const MIN_CHAT = 440;       // the chat no narrower than this beside the side panel
const SIDE_MIN = 340;       // the side panel's narrowest
const SIDE_START = 560;     // and its width until you drag its edge
const QUEST_W = 340;        // an agent's quests, left of its chat
const SIDE_TABS = [["term", "Terminal", "Ctrl+Alt+T"], ["changes", "Changes", ""], ["details", "Details", ""]];

// Whether the terminals show (Settings → Show terminals, the host's, on
// unless it says off). Off, they're under the session's menu (Advanced), and
// asking for one by its key shows it in this window until it reloads.
function showTerminals() {
  return desk.revealed || !(app.view && app.view.show_terminals === false);
}

// The side panel's tab open now, or null: the one you left open (or closed),
// else the terminal if terminals show (as the terminal beside Claude was).
// An agent's chat is the chat and its quests: the panel's closed each time
// you open it, and what you open there is for that visit (desk.agentSide).
function sideTab() {
  const t = deskAgent() ? desk.agentSide || "none" : desk.sideTab === null ? (showTerminals() ? "term" : "none") : desk.sideTab;
  if (t === "none" || (t === "term" && !showTerminals())) return null;
  return SIDE_TABS.some(([k]) => k === t) ? t : null;
}

// Whether the chat open is an agent's (or your assistant's).
function deskAgent() {
  const s = desk.current ? row(desk.current) : null;
  return !!s && isAgent(s);
}

// The tabs the side panel has.
function sideTabs() {
  return SIDE_TABS.filter(([k]) => k !== "term" || showTerminals());
}

// Whether an agent's quests fit beside its chat, with the side panel if it's open.
function questsFit() {
  const tab = sideTab();
  return !(tab && desk.sideWide) && window.innerWidth >= MIN_CHAT + QUEST_W + (tab ? SIDE_MIN : 0);
}

// Where an agent's quests are: "beside" its chat (its left; always, unless
// you hid them, kept in this browser), "over" it (no room, and you asked
// for them, this visit), or "" (away; not an agent's).
function questsAt() {
  if (!deskAgent()) return "";
  if (questsFit()) return store.get("desk-quests") === "off" ? "" : "beside";
  return desk.questsOver ? "over" : "";
}

// Quests, on the chat's bar: shown or put away.
function questsToggle() {
  const on = !!questsAt();
  if (questsFit()) store.set("desk-quests", on ? "off" : "on");
  else {
    desk.questsOver = !on;
    if (!on && desk.sideWide) desk.sideWide = false;
  }
  deskLayout();
  if (on && !desk.quests.contains(document.activeElement)) toChat();
}

function deskStart() {
  document.body.classList.add("desk");
  desk.sideTab = store.get("desk-side") || null;
  desk.agentSide = null;       // an agent's chat's, this visit: closed unless you open one
  desk.questsOver = false;     // its quests over the chat, this visit (no room beside it)
  desk.questPane = new QuestPane();
  desk.quests = h("aside", { class: "quest-panel" }, desk.questPane.el);
  desk.sideWidth = parseInt(store.get("desk-side-width"), 10) || SIDE_START;
  if (desk.sideTab === null || desk.sideTab === "term") preloadXterm();
  desk.terminal = makeTerminal();
  desk.changes = new DeskChanges();
  desk.details = new DeskDetails();
  desk.head = h("header", { class: "desk-head chat-head ui-bar" });
  desk.chatSlot = h("div", { class: "desk-chat" });
  desk.column = h("main", { class: "column" }, desk.head, desk.chatSlot);
  desk.side = buildSide();
  // The board (tasks.js), and over it the chat you open: the whole window,
  // its Terminal, Changes and Details beside it.
  desk.el = h("div", { class: "desk-root" }, boardBuild(), h("div", { class: "stage" }, desk.quests, desk.column, desk.side.el));
  root.replaceChildren(desk.el);
  // Where the keyboard is: the chat, the side panel, or a terminal in it
  // (its TermPane says so itself, paneFocused).
  desk.column.addEventListener("focusin", () => { desk.focus = "chat"; desk.focusPane = null; deskPanes(); });
  desk.quests.addEventListener("focusin", () => { desk.focus = "side"; desk.focusPane = null; deskPanes(); });
  // Quests over the chat: a click on the chat puts them away.
  desk.chatSlot.addEventListener("pointerdown", () => { if (questsAt() === "over") { desk.questsOver = false; deskLayout(); } });
  desk.side.el.addEventListener("focusin", (e) => {
    if (!e.target.closest(".term-box")) { desk.focus = "side"; desk.focusPane = null; deskPanes(); }
  });
  dropImages();
  window.addEventListener("keydown", typeToChat);
  window.addEventListener("resize", () => deskLayout());
  // A notification's card, tapped (chat.js answers it in its Chat): another
  // session's, and the chat goes there first.
  window.addEventListener("amarchy-ask", (e) => {
    const id = e.detail && e.detail.id;
    if (id && id !== desk.current && row(id)) go2(id);
  });
  window.addEventListener("focus", () => markSeen());
  // In another window, or this one put away: the chat's no longer looked at
  // (a frame of this page with the keyboard isn't another window).
  window.addEventListener("blur", () => setTimeout(() => { if (!document.hasFocus()) leftNow(); }));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") leftNow(); else markSeen(); });
  setInterval(markSeen, 10000);
  deskLayout();
  deskRoute();
}

// The widths: the side panel (if open) as wide as you dragged it, an agent's
// quests theirs, the chat the rest. Short of room, a panel goes over the chat.
function deskLayout() {
  if (!desk.el) return;
  const tab = desk.current ? sideTab() : null;
  const wide = !!tab && desk.sideWide;
  const { side, over } = sideRoom(tab, wide);
  if (desk.el.classList.contains("side-open") !== !!tab || desk.el.classList.contains("side-wide") !== wide) uiWhole();      // (ui.js)
  desk.el.classList.toggle("side-open", !!tab);
  desk.el.classList.toggle("side-over", over);
  desk.el.classList.toggle("side-wide", wide);
  desk.el.style.setProperty("--side", `${side}px`);
  const quests = questsAt();
  desk.el.classList.toggle("quests-on", !!quests);
  desk.el.classList.toggle("quests-over", quests === "over");
  desk.shows = deskShows();
  if (!quests) desk.questPane.close();
  else if (desk.questPane.id !== desk.current) desk.questPane.open(desk.current);
  renderSide();
  deskHead();
  requestAnimationFrame(() => { desk.terminal.fit(); if (desk.chat) { desk.chat.grownFor = null; desk.chat.grow(); } });      // (its width changed: measured again)
}

// What the layout follows besides the window: an agent's quests, the terminals shown.
function deskShows() { return `${showTerminals()} ${questsAt()}`; }

// The side panel's width (0: closed), and whether it goes over the chat.
function sideRoom(tab, wide) {
  const W = window.innerWidth, room = W - MIN_CHAT - (questsAt() === "beside" ? QUEST_W : 0);
  if (!tab) return { side: 0, over: false };
  if (wide) return { side: W, over: false };
  if (room >= SIDE_MIN) return { side: Math.max(SIDE_MIN, Math.min(desk.sideWidth, room)), over: false };
  return { side: Math.min(Math.max(desk.sideWidth, SIDE_MIN), W - 48), over: true };
}

// The panes' outlines: which one has the keyboard.
function deskPanes() {
  desk.column.classList.toggle("active", desk.focus === "chat");
  desk.side.el.classList.toggle("active", desk.focus !== "chat");
}

function paneFocused(pane) {
  if (pane) {
    desk.focus = "term";
    desk.focusPane = pane;
  }
  if (desk.el) deskPanes();
}

function row(id) { return app.view && app.view.sessions.find((s) => s.id === id) || null; }

// The address: a chat's (#/s/<id>) opens it over the board; a new chat's
// (#/new) is the box at the board's top; anything else, the board.
function deskRoute() {
  closeSheets();
  const am = here().match(/^#\/a\/(.+)$/);
  if (am) {
    board.waitFor = null;
    showArchived(normKey(decodeURIComponent(am[1])));
    return;
  }
  const m = here().match(/^#\/s\/(.+)$/);
  if (m) boardsUI.route = here();      // (a chat opened from a board: back from it, the board)
  if (m) {
    const id = routeKey(m[1]);       // <this machine>:<id> is <id>; a moved chat, where it is (app.js)
    if (row(id)) { board.waitFor = null; show(id); }
    else if (app.view) { board.waitFor = id; boardBack(true); }      // just started: once the list has it (boardRefresh)
    return;
  }
  board.waitFor = null;
  show(null);
  boardRoutedNew(here());      // #/new: New chat's screen (tasks.js)
  if (here() === "#/tasks") boardTasks();
  else boardsRouted(here());
}

// The chat over the board (id), or the board (null).
function show(id) {
  if (id && app.view && !row(id)) id = null;
  const wasArch = desk.archived;
  const changed = id !== desk.current || !!wasArch;
  if (changed && id && !desk.current && !wasArch) board.from = board.scroll.scrollTop;      // where the board was
  if (changed && desk.chat) letGoOf(desk.chat.el);
  if (changed) leftNow();
  if (desk.current !== id) { desk.agentSide = null; desk.questsOver = false; }     // an agent's chat opens as the chat and its quests
  desk.current = id;
  desk.archived = null;
  desk.archivedItem = null;
  desk.el.classList.toggle("chat-open", !!id);
  if (changed) uiWhole();      // the window's all of it new: drawn whole a moment (ui.js)
  if (changed) {
    // One that can't close (an error in it) is let go of all the same: the
    // next one opens (app.js route).
    if (desk.chat) try { desk.chat.close(); } catch (e) { console.error("Couldn't close the chat:", e); }
    desk.chat = id ? deskChat(id) : null;
    desk.chatSlot.replaceChildren(...(desk.chat ? [desk.chat.el] : []));
    if (desk.chat) desk.chat.open();
    if (desk.revealed && !(app.view && app.view.show_terminals !== false)) desk.revealed = false;     // shown for that session
  }
  if (id) {
    if (changed) {
      board.composing = false;
      boardComposeShow();
      deskLayout();
      toChat();
      seenNow(id, true);      // opened: seen
    }
  } else {
    desk.terminal.close();
    desk.changes.close();
    desk.details.close();
    deskLayout();
    if (changed) boardShown();
  }
}

// An archived mission opened read-only over the board (same chat renderer, no side panel).
function showArchived(id) {
  const changed = id !== desk.archived || !!desk.current;
  if (changed && !desk.current && !desk.archived) board.from = board.scroll.scrollTop;
  if (changed && desk.chat) letGoOf(desk.chat.el);
  leftNow();
  desk.current = null;
  desk.agentSide = null;
  desk.questsOver = false;
  desk.archived = id;
  desk.archivedItem = typeof archiveFind === "function" ? archiveFind(id) : null;
  desk.el.classList.toggle("chat-open", true);
  if (changed) {
    uiWhole();
    if (desk.chat) try { desk.chat.close(); } catch (e) { console.error("Couldn't close the chat:", e); }
    desk.terminal.close();
    desk.changes.close();
    desk.details.close();
    const chat = new Chat({
      id, row: desk.archivedItem, archived: true,
      onItem: (item) => { if (desk.archived === id) { desk.archivedItem = item; deskHead(); } },
      onRevive: () => { if (typeof archiveRevive === "function") archiveRevive(desk.archivedItem || { id }); },
      onGone: () => { if (desk.archived === id) { toast("That archived mission is gone."); boardBack(true); } },
    });
    desk.chat = chat;
    desk.chatSlot.replaceChildren(chat.el);
    chat.open();
    board.composing = false;
    boardComposeShow();
    deskLayout();
    toChat();
  }
}

// The new chat, in that project (one just added).
function newChatIn(name) {
  newSession();
  if (desk.newChat) desk.newChat.use(name);
}

// Off New chat (Ctrl+Alt+←): its screen goes, the board where you were,
// the keys on its card.
function leaveNewChat() {
  boardLeaveNew();
  boardRefocus();
}

// The session's chat (chat.js): its conversation, its cards, the box you
// type in, read from its stream.
function deskChat(id) {
  const chat = new Chat({
    id, row: row(id),
    onSession: (r) => { if (chat === desk.chat) { uiWhenStill("desk-head", deskHead); desk.details.sessionChanged(r); } },
    onGoal: () => { if (chat === desk.chat) deskHead(); },        // what the chat is for, under its name
    onSent: () => { if (chat === desk.chat) boardSent(id); },     // it works on it: back to the board (tasks.js)
    onUnsent: () => todayUnsent(id),                              // it didn't go: its card asks again
    onGone: (why) => {
      // Closed: back to the board. Not reachable (the host restarted): again in a moment.
      if (!why) { if (chat === desk.chat) boardBack(true); return; }
      if (chat === desk.chat) setTimeout(() => { if (chat === desk.chat && !chat.closed) chat.reopen(); }, 3000);
    },
  });
  return chat;
}

function go2(id) {
  if (!id) return;
  go(`#/s/${encodeURIComponent(id)}`);
}

function markSeen() {
  if (desk.current && document.visibilityState === "visible" && document.hasFocus())
    seenNow(desk.current, true);
}

// ---- over the chat: Back to the board, its project, its name (a click:
// rename), where it stands and what it's for; the side panel's tabs,
// Complete mission and its menu

function deskHead() {
  if (!desk.head) return;
  if (desk.archived) {
    const item = desk.archivedItem || (typeof archiveFind === "function" ? archiveFind(desk.archived) : null) || { id: desk.archived, repo: "", task: "Archived mission" };
    const reviving = typeof archiveUI !== "undefined" && archiveUI.reviving.has(desk.archived);
    uiSwap(desk.head, uiChatHead(item, {
      backTitle: "Back to the board (Ctrl+Alt+←)", back: () => boardBack(),
      archived: true, reviving,
      revive: () => { if (typeof archiveRevive === "function") archiveRevive(item); },
    }));
    return;
  }
  const s = row(desk.current);
  if (!s) { desk.head.replaceChildren(); return; }
  // The box calls your assistant or an agent by its name, as the phone's does.
  if (desk.chat && desk.chat.id === s.id) desk.chat.setPlaceholder(composerPlaceholder(s));
  // The chat's head (ui.js), as the phone's; its side panel's tabs in ⋯.
  uiSwap(desk.head, uiChatHead(s, {
    backTitle: "Back to the board (Ctrl+Alt+←)", back: () => boardBack(), rename: () => renameSession(),
    complete: () => closeCurrent(), more: () => sessionMenu(row(desk.current) || s),
    // An agent's quests, on its left (quests.js): hides them, or shows them again.
    quests: { on: !!questsAt(), toggle: () => questsToggle() } }));
}

const SIDE_ICONS = { term: "run", changes: "diff", details: "info" };

// The desk's own icons, drawn as the chat's are (chat.js's icon()).
const DESK_ICONS = {
  diff: '<path d="M12 4v8M8 8h8M8 18h8"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
  wide: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  narrow: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
};

function deskIcon(name, cls) {
  if (!DESK_ICONS[name]) return icon(name, cls);
  return h("span", { class: `ic${cls ? ` ${cls}` : ""}`, "aria-hidden": "true",
                     html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ` +
                           `stroke-linecap="round" stroke-linejoin="round">${DESK_ICONS[name]}</svg>` });
}

// ---- the side panel: the session's Terminal, Changes and Details (an
// agent's: its Board first), a tab at a time, as wide as you drag its edge
// (or the whole width)

function buildSide() {
  const side = {};
  side.tabs = h("div", { class: "side-tabs", role: "tablist" });
  side.body = h("div", { class: "side-body" });
  side.wideBtn = h("button", { class: "side-btn", type: "button", onclick: () => sideWide() });
  side.grip = h("div", { class: "side-grip", title: "Drag to resize; double-click: back to its width", role: "separator",
                         "aria-orientation": "vertical" });
  side.el = h("aside", { class: "sidepanel", "aria-label": "Side panel" }, side.grip,
    h("div", { class: "side-head" }, side.tabs, side.wideBtn,
      h("button", { class: "side-btn", type: "button", title: "Close the panel", "aria-label": "Close the panel",
                    onclick: () => sideToggle(null) }, glyph("close"))),
    side.body);
  // Its edge, dragged: its width (kept in this browser). While it moves,
  // only the width, once a frame; let go, the rest follows (deskLayout).
  side.grip.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    side.grip.setPointerCapture(e.pointerId);
    desk.el.classList.add("resizing");
    if (desk.sideWide) { desk.sideWide = false; deskLayout(); }
    let frame = 0;
    const move = (ev) => {
      desk.sideWidth = Math.max(SIDE_MIN, Math.round(window.innerWidth - ev.clientX));
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        desk.el.style.setProperty("--side", `${sideRoom(desk.current && sideTab(), false).side}px`);
      });
    };
    const up = () => {
      side.grip.removeEventListener("pointermove", move);
      side.grip.removeEventListener("pointerup", up);
      side.grip.removeEventListener("pointercancel", up);
      cancelAnimationFrame(frame);
      desk.el.classList.remove("resizing");
      store.set("desk-side-width", String(desk.sideWidth));
      deskLayout();
    };
    side.grip.addEventListener("pointermove", move);
    side.grip.addEventListener("pointerup", up, { once: true });
    side.grip.addEventListener("pointercancel", up, { once: true });
  });
  side.grip.addEventListener("dblclick", () => {
    desk.sideWidth = SIDE_START;
    store.set("desk-side-width", "");
    deskLayout();
  });
  return side;
}

// The panel's tab: open it (or close the panel with null). Asked for again,
// an open tab closes, unless keep.
function sideToggle(tab, keep) {
  const now = sideTab();
  const next = tab && (tab !== now || keep) ? tab : null;
  if (now === "term" && next !== "term") releaseClassic();      // Claude's classic terminal: back to the chat
  if (next === "term" && !showTerminals()) desk.revealed = true;
  if (deskAgent()) {
    desk.questsOver = false;
    desk.agentSide = next || "none";
  } else {
    desk.sideTab = next || "none";
    store.set("desk-side", desk.sideTab);
  }
  if (next) desk.lastTab = next;
  if (!next) desk.sideWide = false;
  deskLayout();
  // The keyboard was in what's gone (the terminal, the panel): to the chat.
  if (desk.focus !== "chat" && (!next || (desk.focus === "term" && next !== "term") || !desk.side.el.contains(document.activeElement))) toChat();
}

function sideWide(on) {
  desk.sideWide = on === undefined ? !desk.sideWide : on;
  deskLayout();
}

// What the panel shows: its tabs, and the open one's view (a view not shown
// lets go of its terminal, or stops reading). The view is opened only when
// it's another tab or another chat: a new width (the window, its edge,
// full width) leaves it as it is, the keyboard in its terminal.
function renderSide() {
  const side = desk.side, tab = desk.current ? sideTab() : null;
  side.tabs.replaceChildren(...sideTabs().map(([key, label, keys]) =>
    h("button", { class: `side-tab${tab === key ? " on" : ""}`, type: "button", role: "tab", "aria-selected": String(tab === key),
                  title: keys ? `${label} (${keys})` : label, onclick: () => sideToggle(key, true) }, label)));
  side.wideBtn.title = desk.sideWide ? "Back beside the chat" : "Full width";
  side.wideBtn.setAttribute("aria-label", side.wideBtn.title);
  side.wideBtn.replaceChildren(deskIcon(desk.sideWide ? "narrow" : "wide"));
  const views = { term: desk.terminal, changes: desk.changes, details: desk.details };
  const on = tab && desk.current ? `${tab} ${desk.current}` : null;
  for (const [key, view] of Object.entries(views)) {
    if (key === tab && desk.current) {
      if (view.el.parentNode !== side.body) side.body.replaceChildren(view.el);
      if (on !== desk.sideOn) view.open(desk.current);
    } else if (on !== desk.sideOn) {
      view.close();
    }
  }
  desk.sideOn = on;
  if (!tab) side.body.replaceChildren();
  side.body.classList.toggle("fill", tab === "term");      // (it scrolls on its own)
}

// ---- the Terminal tab: the session's own terminal, and Claude's classic
// terminal (the TUI): terminal.js's SessionTerminal.

function makeTerminal() {
  return new SessionTerminal({ id: null, phone: false, onShow: () => deskHead(), onBack: () => toChat() });
}

// ---- the Changes tab: everything the session changed (its worktree
// against where its branch left its base), file by file, side by side
// where it's wide enough. A big one (a hundred files, thousands of lines)
// mustn't hold the window: a file's lines are drawn as it comes near sight
// (the rest keep their room), the browser lays out only what's in sight
// (desk.css .change), and a file folds or unfolds on its own.

const SPLIT_AT = 760;       // the panel's width from which a diff goes side by side
const BIG_FILE = 1500;      // lines: a file this big starts folded
const ROW_PX = 18;          // a diff's line, about: the room a file not drawn yet keeps
const HEAD_PX = 31;         // a file's head
const DRAW_NOW = 600;       // lines drawn with the panel, those in sight; the rest as they come near
const NEAR = 800;           // px: how near sight a file's lines are drawn
const KEPT_CHANGES = 6;     // the last few chats' changes, kept: back on one, there at once

class DeskChanges {
  constructor() {
    this.el = h("div", { class: "changes" });
    this.id = null;
    this.data = null;
    this.kept = new Map();      // id: {data, folded, opened}, the latest last
    this.boxes = new Map();     // path: {key, box}, the files drawn (one that didn't change is kept as it is)
    this.heights = new Map();   // path: its height last time it was drawn
    this.layout = store.get("diff-layout") || "auto";      // auto, split, stacked
    new ResizeObserver(() => { if (this.data && this.split() !== this.drawnSplit) this.draw(); }).observe(this.el);
  }

  open(id) {
    if (id !== this.id) {
      // Another chat: what was being read for the last one, let go of.
      if (this.ctl) this.ctl.abort();
      this.ctl = null;
      if (this.io) this.io.disconnect();
      this.io = null;
      this.id = id;
      const k = this.kept.get(id);
      this.data = k ? k.data : null;
      this.folded = k ? k.folded : new Set();
      this.opened = k ? k.opened : new Set();
      this.boxes.clear();
      this.heights.clear();
      if (this.data) this.draw();       // as it was a moment ago, read again at once
      else this.el.replaceChildren(h("div", { class: "side-note" }, "Reading the changes…"));
    } else if (this.data) this.near();      // back on the tab: what's in sight, drawn
    if (!this.timer) { this.load(); this.tick(); }
  }

  close() {
    clearTimeout(this.timer);
    this.timer = null;
  }

  // Read again: every few seconds while Claude works, now and then while not.
  tick() {
    clearTimeout(this.timer);
    const s = row(this.id);
    this.timer = setTimeout(() => {
      if (document.visibilityState === "visible") this.load();
      this.tick();
    }, s && s.status === "working" ? 4000 : 15000);
  }

  // The changes, unless they're the same as those on screen (the server
  // says so for the sig it's given, without them).
  async load() {
    if (this.ctl) return;       // still reading
    const id = this.id, ctl = this.ctl = new AbortController();
    try {
      const sig = this.data && this.data.sig;
      const r = await fetch(chatPath(id, `/changes${sig ? `?sig=${encodeURIComponent(sig)}` : ""}`),
                            { signal: ctl.signal });
      const d = await r.json();
      if (id !== this.id) return;
      if (!r.ok) throw new Error(d.error || "Couldn't read the changes");
      if (this.data && (d.same || d.sig === this.data.sig)) return;
      this.data = d;
      this.keep();
      this.draw();
    } catch (e) {
      if (!ctl.signal.aborted && id === this.id && !this.data)
        this.el.replaceChildren(h("div", { class: "side-note" }, e instanceof TypeError ? "Can't reach Amarchy" : e.message));
    } finally {
      if (this.ctl === ctl) this.ctl = null;
    }
  }

  // This chat's changes kept, the oldest kept let go of.
  keep() {
    this.kept.delete(this.id);
    this.kept.set(this.id, { data: this.data, folded: this.folded, opened: this.opened });
    while (this.kept.size > KEPT_CHANGES) this.kept.delete(this.kept.keys().next().value);
  }

  split() {
    return this.layout === "split" || (this.layout === "auto" && this.el.clientWidth >= SPLIT_AT);
  }

  // The panel's scroller (its body), and what draws a file's lines as it
  // comes near sight in it.
  scroller() { return (desk.side && desk.side.body) || this.el.parentNode; }

  watch() {
    const root = this.scroller();
    if (this.io && this.ioRoot === root) return;
    if (this.io) this.io.disconnect();
    this.ioRoot = root;
    this.io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) this.fill(e.target); },
                                       { root, rootMargin: `${NEAR}px 0px` });
    for (const { box } of this.boxes.values()) if (!box.drawn && !box.classList.contains("folded")) this.io.observe(box);
  }

  draw() {
    const d = this.data;
    const scroller = this.el.parentNode;
    const top = scroller ? scroller.scrollTop : 0;
    this.drawnSplit = this.split();
    this.watch();
    // How tall each file was: drawn again, it keeps its room until its lines are.
    for (const [path, { box }] of this.boxes) if (box.isConnected && box.drawn) this.heights.set(path, box.offsetHeight);
    const files = d.files || [];
    const kids = [];
    const summary = files.length
      ? h("div", { class: "changes-sum" }, h("b", {}, `${files.length}${d.more ? `+${d.more}` : ""} file${files.length === 1 ? "" : "s"} changed`),
          diffChip(files) || null)
      : h("div", { class: "changes-sum" }, h("b", {}, "No changes yet"));
    const layoutSeg = h("div", { class: "seg diff-layout" }, ...[["auto", "Auto"], ["split", "Side by side"], ["stacked", "Stacked"]].map(([k, label]) =>
      h("button", { class: `control${this.layout === k ? " on" : ""}`, type: "button", onclick: () => {
        this.layout = k;
        store.set("diff-layout", k === "auto" ? "" : k);
        this.draw();
      } }, label)));
    kids.push(h("div", { class: "changes-head" }, summary,
      h("div", { class: "changes-since" }, `Since it left ${d.base || "its base"}${d.since ? ` (${d.since.slice(0, 7)})` : ""}, committed or not`),
      files.length ? layoutSeg : null));
    if (d.commits && d.commits.length)
      kids.push(h("details", { class: "changes-commits" },
        h("summary", {}, `${d.commits.length} commit${d.commits.length === 1 ? "" : "s"} on its branch`),
        ...d.commits.map((c) => h("div", { class: "commit" }, h("code", {}, c.sha), h("span", {}, c.subject),
                                  h("span", { class: "age" }, ago(c.at))))));
    const boxes = new Map();
    if (files.length) {
      const index = h("div", { class: "changes-index" });
      for (const f of files) index.append(h("button", { class: "file-row", type: "button", title: f.path,
          onclick: () => this.reveal(f.path) },
        h("span", { class: `badge ${f.status}` }, STATUS_WORD[f.status] || f.status),
        h("span", { class: "name" }, baseName(f.path)), h("span", { class: "dir" }, dirOf(f.path)), diffChip([f])));
      kids.push(index);
      // A file that's the same as it was, drawn the same way: kept as it is
      // (its lines, its Show more); the others anew.
      for (const f of files) {
        const key = `${this.drawnSplit}|${JSON.stringify(f)}`;
        const was = this.boxes.get(f.path);
        const box = was && was.key === key ? was.box : this.file(f);
        boxes.set(f.path, { key, box });
        kids.push(box);
      }
    }
    for (const [path, { box }] of this.boxes) if (!boxes.has(path) || boxes.get(path).box !== box) this.io.unobserve(box);
    this.boxes = boxes;
    this.el.replaceChildren(...kids);
    if (scroller) scroller.scrollTop = top;
    this.near();
  }

  // The lines of the files in sight (or nearly), drawn now: no blank
  // before they're there. The rest as they come near (watch).
  near() {
    const scroller = this.scroller();
    if (!scroller || !this.el.isConnected || !scroller.clientHeight) return;
    const view = scroller.getBoundingClientRect();
    const todo = [...this.boxes.values()].map(({ box }) => box).filter((box) => !box.drawn && !box.classList.contains("folded"))
      .filter((box) => { const r = box.getBoundingClientRect(); return r.bottom > view.top - 200 && r.top < view.bottom + 200; });
    let lines = 0;
    for (const box of todo) {
      if (lines > DRAW_NOW) break;
      lines += box.lines;
      this.fill(box);
    }
  }

  // A file, from the list at the top: unfolded, drawn, at the top.
  reveal(path) {
    const k = this.boxes.get(path);
    if (!k) return;
    this.fold(k.box, false);
    uiReveal(k.box, { block: "start", pad: 0 });
    // What's drawn above it as it comes near (watch) mustn't push it away.
    const scroller = this.scroller(), at = scroller && scroller.scrollTop;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (scroller && scroller.scrollTop === at && k.box.isConnected) uiReveal(k.box, { block: "start", pad: 0 });
    }));
  }

  // One file: its name, what happened to it, and its lines (folded if huge),
  // drawn when it's near sight.
  file(f) {
    const lines = (f.hunks || []).reduce((n, hk) => n + hk.lines.length, 0);
    const folded = this.folded.has(f.path) || (lines > BIG_FILE && !this.opened.has(f.path));
    const head = h("button", { class: "change-head", type: "button", onclick: () => this.fold(box, !box.classList.contains("folded")) },
      icon("chevron", "chev"), h("span", { class: `badge ${f.status}` }, STATUS_WORD[f.status] || f.status),
      h("span", { class: "name" }, baseName(f.path)),
      h("span", { class: "dir" }, f.old_path ? `from ${f.old_path}` : dirOf(f.path)), diffChip([f]));
    const box = h("section", { class: "change", "data-path": f.path }, head);
    box.file = f;
    box.lines = lines;
    this.shape(box, folded);
    return box;
  }

  // A file folded or unfolded (you asked: kept for it), where it is.
  fold(box, folded) {
    const p = box.file.path;
    if (folded) { this.folded.add(p); this.opened.delete(p); } else { this.folded.delete(p); this.opened.add(p); }
    if (folded !== box.classList.contains("folded")) this.shape(box, folded);
    if (!folded) this.fill(box);
  }

  // Folded: its head. Unfolded: the room its lines take, until they're drawn.
  shape(box, folded) {
    const head = box.firstChild, f = box.file;
    box.classList.toggle("folded", folded);
    head.setAttribute("aria-expanded", String(!folded));
    box.replaceChildren(head);
    box.drawn = false;
    if (folded) {
      if (this.io) this.io.unobserve(box);
      box.style.setProperty("--change-h", `${HEAD_PX}px`);
      return;
    }
    const tall = this.heights.get(f.path) || HEAD_PX + ROW_PX * Math.max(1, Math.min(box.lines, DIFF_SHOWN + 2));
    box.style.setProperty("--change-h", `${tall}px`);
    box.append(h("div", { class: "change-room", style: `height: ${tall - HEAD_PX}px` }));
    if (this.io) this.io.observe(box);
  }

  // Its lines, drawn.
  fill(box) {
    if (box.drawn || box.classList.contains("folded")) return;
    box.drawn = true;
    if (this.io) this.io.unobserve(box);
    const f = box.file;
    const kids = [];
    if (f.binary) kids.push(h("div", { class: "side-note" }, "A binary file: not shown"));
    else if (!box.lines) kids.push(h("div", { class: "side-note" }, f.status === "renamed" ? "Moved, unchanged" : "An empty file"));
    else kids.push(this.drawnSplit ? splitDiff(f) : stackedDiff(f));
    if (f.cut) kids.push(h("div", { class: "side-note" }, "The rest of this file's changes isn't shown here"));
    box.replaceChildren(box.firstChild, ...kids);
  }
}

const STATUS_WORD = { added: "New", untracked: "New", modified: "Edited", deleted: "Deleted", renamed: "Moved" };

function dirOf(p) {
  const s = String(p || "");
  return s.includes("/") ? s.slice(0, s.lastIndexOf("/")) : "";
}

function ago(t) {
  const s = Math.max(0, Date.now() / 1000 - t);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

// A file's lines one under the other (the chat's diff, chat.js): its first
// DIFF_SHOWN drawn, the rest only once asked for.
function stackedDiff(f) {
  const total = (f.hunks || []).reduce((n, hk) => n + hk.lines.length, 0);
  const part = (from, to) => diffView([{ ...f, hunks: diffPart(f, from, to), cut: to >= total && f.cut, created: false }])
    .querySelector(".diff-lines");
  const body = part(0, DIFF_SHOWN);
  if (total > DIFF_SHOWN) {
    const btn = h("button", { class: "diff-more", type: "button", onclick: () => {
      const rest = [];
      for (let at = DIFF_SHOWN; at < total; at += DIFF_SHOWN) rest.push(...part(at, at + DIFF_SHOWN).childNodes);
      btn.replaceWith(...rest);
    } }, `Show ${total - DIFF_SHOWN} more lines`);
    body.append(btn);
  }
  return body;
}

// f's hunks, only its lines from `from` up to `to` (counted across them),
// each part with its line numbers; a part starting a hunk after another keeps
// the ⋯ between them (diffView draws it before every hunk but the first).
function diffPart(f, from, to) {
  const out = [];
  let at = 0;
  (f.hunks || []).forEach((hk, n) => {
    const ls = hk.lines || [];
    const a = Math.max(0, from - at), b = Math.min(ls.length, to - at);
    at += ls.length;
    if (a >= b) return;
    let o = typeof hk.old === "number" ? hk.old : null, w = typeof hk.new === "number" ? hk.new : null;
    for (const raw of ls.slice(0, a)) {
      if (raw[0] !== "+" && o !== null) o++;
      if (raw[0] !== "-" && w !== null) w++;
    }
    if (!out.length && !a && n) out.push({ old: null, new: null, lines: [] });
    out.push({ old: o, new: w, lines: ls.slice(a, b) });
  });
  return out;
}

// A file's lines side by side: what it was on the left, what it is on the
// right, each change's removed lines beside the lines that replaced them.
// Its first DIFF_SHOWN rows drawn, the rest only once asked for.
function splitDiff(f) {
  const body = h("div", { class: "diff-lines split" });
  const rows = [];      // [left, right] (each [cls, n, sign, text]), or null: the ⋯ between two hunks
  (f.hunks || []).forEach((hk, n) => {
    if (n) rows.push(null);
    let o = typeof hk.old === "number" ? hk.old : null, w = typeof hk.new === "number" ? hk.new : null;
    const ls = hk.lines || [];
    for (let i = 0; i < ls.length;) {
      if (ls[i][0] !== "-" && ls[i][0] !== "+") {
        const t = ls[i].slice(1) || " ";
        rows.push([["ctx", o, "", t], ["ctx", w, "", t]]);
        if (o !== null) o++;
        if (w !== null) w++;
        i++;
        continue;
      }
      const dels = [], adds = [];
      while (i < ls.length && ls[i][0] === "-") dels.push(ls[i++].slice(1));
      while (i < ls.length && ls[i][0] === "+") adds.push(ls[i++].slice(1));
      for (let k = 0; k < Math.max(dels.length, adds.length); k++)
        rows.push([k < dels.length ? ["del", o === null ? null : o++, "−", dels[k] || " "] : ["none", null, "", ""],
                   k < adds.length ? ["add", w === null ? null : w++, "+", adds[k] || " "] : ["none", null, "", ""]]);
    }
  });
  const cell = ([cls, n, sg, text]) => [h("span", { class: `ln ${cls}` }, n === null ? "" : String(n)),
                                        h("span", { class: `tx ${cls}` }, sg ? h("span", { class: "sg" }, sg) : null, text)];
  const draw = (part) => part.flatMap((r) => (r ? [...cell(r[0]), ...cell(r[1])] : [h("span", { class: "gap" }, "⋯")]));
  body.append(...draw(rows.slice(0, DIFF_SHOWN)));
  const more = rows.slice(DIFF_SHOWN);
  if (more.length) {
    const btn = h("button", { class: "diff-more", type: "button", onclick: () => btn.replaceWith(...draw(more)) },
                  `Show ${more.filter(Boolean).length} more lines`);
    body.append(btn);
  }
  return body;
}

// ---- the Details tab: where the session works, how its Claude runs, and
// what runs in the background

// "claude-opus-5-5[1m]": "Opus 5.5 (1M context)".
function modelWords(id) {
  const m = String(id || "").match(/^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?(\[1m\])?$/i);
  if (!m) return geminiName(id) || codexName(id) || id || "";
  return `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ""}${m[4] ? " (1M context)" : ""}`;
}

class DeskDetails {
  constructor() {
    this.el = h("div", { class: "details" });
    this.id = null;
    this.data = null;
  }

  open(id) {
    if (id !== this.id) {
      this.id = id;
      this.data = null;
      this.el.replaceChildren(h("div", { class: "side-note" }, "Reading…"));
    }
    if (!this.timer) { this.load(); this.tick(); }
  }

  close() {
    clearTimeout(this.timer);
    this.timer = null;
  }

  tick() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (document.visibilityState === "visible") this.load();
      this.tick();
    }, 10000);
  }

  // The session's row changed (its engine, its state): read again, soon.
  sessionChanged(r) {
    if (!this.timer || !r || r.id !== this.id) return;
    const key = `${r.engine}|${r.status}|${r.sleeping}|${r.background}`;
    if (key === this.rowKey) return;
    this.rowKey = key;
    clearTimeout(this.soon);
    this.soon = setTimeout(() => this.load(), 600);
  }

  async load() {
    const id = this.id;
    try {
      const r = await fetch(chatPath(id, "/details"));
      const d = await r.json();
      if (id !== this.id) return;
      if (!r.ok) throw new Error(d.error || "Couldn't read it");
      if (this.data && JSON.stringify(d) === JSON.stringify(this.data)) return;
      this.data = d;
      this.draw();
    } catch (e) {
      if (id === this.id && !this.data)
        this.el.replaceChildren(h("div", { class: "side-note" }, e instanceof TypeError ? "Can't reach Amarchy" : e.message));
    }
  }

  draw() {
    const d = this.data, s = row(this.id) || {};
    const item = (label, value, extra) => value === undefined || value === null || value === "" ? null
      : h("div", { class: "kv" }, h("span", { class: "k" }, label), h("span", { class: "v" }, value, extra || null));
    const copy = (text) => h("button", { class: "text-btn", type: "button", onclick: () => copyText(text).then(() => toast("Copied")) }, "Copy");
    const chat = d.engine === "chat";
    const live = d.live || {};
    const kids = [
      h("div", { class: "section" }, "Where it works"),
      item("Project", projectName(d.repo)),
      item("Branch", h("code", {}, d.branch || d.name || "")),
      item("Made from", d.base ? h("code", {}, d.base) : null,
           d.ahead !== undefined ? h("span", { class: "muted" }, ` · ${d.ahead} commit${d.ahead === 1 ? "" : "s"} ahead, ${d.behind} behind`) : null),
      item("Not committed", d.uncommitted !== undefined ? (d.uncommitted ? `${d.uncommitted} file${d.uncommitted === 1 ? "" : "s"}` : "Nothing") : null),
      item("Last commit", d.head && d.head[1] ? h("span", {}, h("code", {}, d.head[0]), ` ${d.head[1]}`) : null),
      item("Worktree", h("code", { class: "path" }, d.path), copy(d.path)),
      h("div", { class: "section" }, agentWord(s)),
      // The model and the mode, changed in the composer's own menus (chat.js).
      h("div", { class: "kv-hook", "data-hook": "model-mode" },
        item("Model", d.model ? modelWords(d.model) : asAgent("As Claude Code's default", s), pillButton("model")),
        chat ? item("Effort", d.effort ? `${effortName(d.effort)}: ${EFFORT_WORDS[d.effort].about.toLowerCase()}` : null, d.effort ? pillButton("model") : null) : null,
        item("Mode", d.mode ? (MODE_WORDS[d.mode] || { label: d.mode }).label : asAgent("As Claude Code's default", s), chat ? pillButton("mode") : null)),
      item("State", statusWords(s)),
    ];
    if (chat) {
      const lim = (live.rate_limits && live.rate_limits.unifiedWindows) || {};
      const use = (w, label) => w && typeof w.utilization === "number"
        ? item(label, `${Math.round(w.utilization * 100)}% used`, w.resetsAt ? h("span", { class: "muted" }, ` · resets ${when(w.resetsAt)}`) : null) : null;
      kids.push(use(lim.five_hour, "Plan, 5 hours"), use(lim.seven_day, "Plan, this week"),
        live.turns ? item("This run", `${live.turns} turn${live.turns === 1 ? "" : "s"}${live.cost_usd ? ` · $${live.cost_usd.toFixed(2)} at API prices` : ""}`) : null);
    }
    // Its previews (amarchy preview): where each stands; all of one in its sheet.
    const ps = d.previews || [];
    if (ps.length) kids.push(h("div", { class: "section" }, ps.length > 1 ? `Previews · ${ps.length}` : "Preview"));
    for (const p of ps)
      kids.push(ps.length > 1 ? item("Name", h("b", {}, p.label)) : null,
        item("Address", h("code", {}, p.url), h("button", { class: "text-btn", type: "button", onclick: () => uiPreviewSheet({ ...s, id: d.id, previews: s.previews || ps }, p) }, "Open its sheet")),
        item("State", uiPreviewStatus(p)),
        item("Command", p.run ? h("code", {}, p.run) : null));
    const tasks = Array.isArray(live.tasks) ? live.tasks : [];
    const bg = d.background || [];
    kids.push(h("div", { class: "section" }, "In the background"));
    if (!tasks.length && !bg.length) kids.push(h("div", { class: "side-note left" }, "Nothing runs in the background."));
    for (const t of tasks)
      kids.push(h("div", { class: "bg-row" }, icon("clock"), h("span", { class: "what" }, cut(t.description || t.summary || t.command || t.task_id || t.id || "A task", 90)),
                  t.status ? h("span", { class: "muted" }, t.status) : null));
    for (const b of bg)
      kids.push(h("div", { class: "bg-row" }, icon("helper"), h("span", { class: "what" }, `Background task ${b.name}`),
                  h("span", { class: "muted" }, [b.status, b.started ? `since ${ago(b.started)}` : ""].filter(Boolean).join(" · "))));
    kids.push(h("div", { class: "section" }, "Ids"),
      item("Chat id", h("code", {}, d.id)),
      item("Conversation", d.conversation ? h("code", {}, d.conversation) : null));
    this.el.replaceChildren(...kids.filter(Boolean));
  }
}

// Details' Change: the composer's model or mode menu, over the chat's box.
function pillButton(which) {
  return h("button", { class: "text-btn", type: "button", onclick: () => {
    if (desk.chat && desk.chat.dock.contains(desk.chat.box)) desk.chat.openMenu(which);
    else toast(`Answer what ${desk.chat ? desk.chat.who() : "Claude"} asks first`);
  } }, "Change");
}

function when(t) {
  const d = new Date(t * 1000);
  const today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
               : d.toLocaleDateString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
}

// ---- the chat's keys on a computer

// Typing with the keyboard nowhere in particular: into the box you type in.
function typeToChat(e) {
  const c = desk.chat;
  // No chat: the new chat's box, when it's there.
  const fresh = !c && board.composing && desk.newChat && desk.newChat.el.isConnected ? desk.newChat : null;
  if ((!c && !fresh) || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.key.length !== 1) return;
  const at = document.activeElement;
  if (at && at !== document.body && (at.matches("input, textarea, [contenteditable], select") || at.closest(".term-box, .sheet-back, .picker-back, .ui-dropdown, .card")))
    return;
  if (c && c.navHere()) return;      // on its messages, the keys are commands (i to write)
  if (e.key === " " && at && at.matches("button, a, summary, [role]")) return;     // Space presses what's focused
  if (fresh) return fresh.focus();
  if (!c.dock.contains(c.input)) return;      // a card's up: its keys are its own
  c.input.focus({ preventScroll: true });
}

// A picture or file dropped on the chat goes with your message (chat.js's
// composer: the chat takes the drops on it, this the rest of the column).
function dropImages() {
  desk.column.addEventListener("dragover", (e) => {
    if (desk.chat && e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files")) {
      e.preventDefault();
      desk.column.classList.add("dropping");
    }
  });
  desk.column.addEventListener("dragleave", (e) => { if (!desk.column.contains(e.relatedTarget)) desk.column.classList.remove("dropping"); });
  desk.column.addEventListener("drop", (e) => {
    desk.column.classList.remove("dropping");
    if (e.defaultPrevented || !desk.chat) return;
    const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
    if (!files.length) return;
    e.preventDefault();
    desk.chat.addFiles(files);
    desk.chat.input.focus();
  });
}

// The keyboard to the chat: its card if it asks something, else the box
// (however it was opened: the messages are ↑ or Esc away).
function toChat() {
  const c = desk.chat;
  if (!c) return;
  // Out of the side panel first (its terminal kept the keyboard: it stays put
  // as the chat changes), so the chat can take them once it's in.
  if (desk.side.el.contains(document.activeElement)) document.activeElement.blur();
  c.takeKeys();
  desk.focus = "chat";
  desk.focusPane = null;
  deskPanes();
}

// Where the keyboard goes back to (a sheet or menu closed): where it was.
function deskRefocus() {
  if (!desk.current) return boardRefocus();      // the card the keys were on (tasks.js)
  if (desk.focus === "term" && sideTab() === "term") desk.terminal.focus();
  else toChat();
}

// The look changed: the terminals wear it again.
function deskRestyle() {
  if (desk.terminal) desk.terminal.restyle();
}

// The list changed (app.js's events): the chat open (closed: the board),
// the window's title, and the chime for a session that went on to need you
// or finished.
function deskList() {
  if (!desk.el) return;
  const v = app.view;
  if (v && desk.current && !row(desk.current)) return boardBack(true);     // closed
  chime(v);
  // (The window's title is the home's count: manage.js markWaiting.)
  // Show terminals turned on or off: the panel and the header follow.
  // So does a chat that's an agent's now, or no more (its quests).
  if (deskShows() !== desk.shows) deskLayout(); else deskHead();
}

// The chime this page plays when a session needs you or is done (the one
// you're looking at only when this window isn't), as amarchy alerts lets the
// others: your assistant's and your agents' always, each with its own chime
// (your assistant's first, when more than one rings at once).
function chime(v) {
  if (!v) return;
  const now = Object.fromEntries(v.sessions.map((s) => [s.id, s.status]));
  const was = desk.statuses;
  desk.statuses = now;
  if (!was) return;
  const rings = v.sessions.filter((s) => {
    const prev = was[s.id];
    if (!prev || prev === s.status) return false;
    const done = s.status === "idle" && prev === "working";
    if (!(s.status === "waiting" || done)) return false;
    if (s.id === desk.current && document.hasFocus()) return false;
    if (isAgent(s)) return true;
    const alerts = v.alerts || "needs-you";
    return alerts === "all" || (alerts === "needs-you" && s.status === "waiting");
  });
  if (!rings.length) return;
  if (desktopApp) return;       // the desktop app rings it with its notification (desktop/src/notify.rs)
  const agent = rings.find(isAgent);
  const sound = agent ? agentChime(agent) : v.sound || "kalimba";
  if (sound === "off") return;
  playSound(`/sound/${encodeURIComponent(sound)}`);      // app.js: never the Mac's Now Playing
}

// ---- the keys: amarchy's, Ctrl+Alt + one key
//
// As Super is Omarchy's: from anywhere (typing in a box, in a terminal too),
// on a computer's keyboard, in either layout. Ctrl+Alt because nothing else
// has it: Omarchy only Ctrl+Alt+Del and Tab, a browser lets a page have it,
// a Mac too (Option alone types é and ñ, and jumps words), a box and a
// terminal type nothing with it. The arrows move: ← back, → into the chat
// lit, ↑ ↓ the home's Agents or Projects. H and L are ← and →, as vim's; J
// and K are ↑ and ↓. (Not from chat to chat: the board's order changes as
// they work, so where that would land is anyone's guess.) The rest each do one thing; what else there
// is to do is in the menu (M), and / (or ?) shows them all. Never Space: Alt+Space (and Right Alt)
// is Omarchy's dictation, and a desktop can take Ctrl+Alt+Space for it too.
// Esc is Claude Code's: it stops Claude (chat.js navKey); plain keys only
// move, or type. In a box, the input method steps aside for them (below).

const APP_KEYS = {
  ArrowLeft: () => keysBack(), ArrowRight: () => keysInto(),
  ArrowUp: () => keysPart("agents"), ArrowDown: () => keysPart("projects"),
  KeyH: () => keysBack(), KeyL: () => keysInto(),
  KeyJ: () => keysPart("agents"), KeyK: () => keysPart("projects"),
  Enter: () => boardNew(), NumpadEnter: () => boardNew(),
  KeyM: () => deskMenu(),
  KeyW: () => closeCurrent(),
  KeyT: () => keysTerminal(),
  KeyO: () => keysPreview(),
  Slash: () => showKeys(),
};

function deskKeys(e) {
  if (!(e.ctrlKey && e.altKey) || e.metaKey) return;
  if (e.getModifierState && e.getModifierState("AltGraph")) return;      // (AltGr, as Windows has it: a character)
  if (TALK_KEYS.includes(e.code)) return talkKey(e);
  // (/ wherever a keyboard has it, ? too: Shift+7 on a Spanish one.)
  const act = APP_KEYS[e.code] || (e.key === "/" || e.key === "?" ? APP_KEYS.Slash : null);
  if (!act) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.repeat) return;
  closeSheets();
  document.querySelectorAll(".picker-back").forEach((p) => p.close && p.close());
  act(e);
}

// ---- the input method, aside while Ctrl+Alt are down
//
// On Omarchy fcitx5 is in every box (the chat's, a terminal's), and while a
// box takes text the compositor gives it the keys before the page: it keeps
// Ctrl+Alt+H (its word hints: a list under all you type, in every app, until
// pressed again) and J (one word's), amarchy's both, and P (its preedit):
// amarchy would never see them, and they'd turn its things on. So as Ctrl and Alt go down together, the box stops taking
// text (read-only: it keeps the keys, nothing moves), the input method lets
// go of the keyboard, and the key that comes next is amarchy's, whatever it
// is (5 ms after them is enough; a person is slower). A box amarchy puts the
// keys in meanwhile (into a chat, its terminal) steps aside too. They take
// text again with the next key that isn't the chord (it goes in as typed,
// past the input method; the next ones through it), a click, or the window
// left. Ctrl+Alt+Shift stays the input method's (its Unicode entry);
// amarchy's one there, ?, it lets through. Linux only: elsewhere no input
// method takes Ctrl+Alt (on Windows it's AltGr, a character).
// test/input-method-view.py presses them through fcitx5, in Chromium and
// WebKitGTK (the desktop app's).
const imAside = {
  on: /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent),
  held: false,
  boxes: new Map(),      // box -> its readOnly before
};

function imBox(el) {
  return !!el && el.matches && el.matches("textarea, input:not([type=button]):not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=range]):not([type=file])");
}

function imStepAside(el) {
  if (!imBox(el) || imAside.boxes.has(el)) return;
  imAside.boxes.set(el, el.readOnly);
  el.readOnly = true;
}

function imBack() {
  imAside.held = false;
  for (const [el, was] of imAside.boxes) el.readOnly = was;
  imAside.boxes.clear();
}

function imKeys(e) {
  if (!imAside.on) return;
  const mod = /^(Control|Alt)(Left|Right)$/.test(e.code);
  const chord = e.ctrlKey && e.altKey && !e.shiftKey && !e.metaKey && !(e.getModifierState && e.getModifierState("AltGraph"));
  if (chord) {
    if (mod && !imAside.held) { imAside.held = true; imStepAside(document.activeElement); }
    return;
  }
  if (imAside.held && !mod) imBack();      // typing again (Shift too: Ctrl+Alt+Shift is the input method's)
}

window.addEventListener("keydown", imKeys, true);
document.addEventListener("focusin", (e) => { if (imAside.held) imStepAside(e.target); }, true);
window.addEventListener("pointerdown", () => { if (imAside.held) imBack(); }, true);
window.addEventListener("blur", () => { if (imAside.held) imBack(); });
document.addEventListener("visibilitychange", () => { if (imAside.held && document.hidden) imBack(); });

window.addEventListener("keydown", deskKeys, true);
window.addEventListener("keyup", deskKeysUp, true);

// The chat open, either layout: its id, and its Chat (chat.js) while it shows.
function openId() {
  return app.desk ? (desk.current || desk.archived) : app.session ? app.session.id : app.archive ? app.archive.id : null;
}

function openChat() {
  if (app.desk) return desk.chat;
  if (app.archive) return app.archive.chat;
  return app.session && app.session.mode === "chat" ? app.session.chat : null;
}

// Ctrl+Alt+← (H): back. A chat: the board, where you were (the phone's
// terminal: its chat first, as its ‹ does); a board open: where you opened
// it from; New chat: the board again (what you wrote stays, for the next).
function keysBack() {
  if (app.desk && (desk.current || desk.archived)) return boardBack();
  if (!app.desk && app.archive) return go("#/");
  if (!app.desk && app.session) {
    if (app.session.mode !== "chat") { app.session.setMode("chat"); return app.session.chat.takeKeys(); }
    return go("#/");
  }
  if (boardsUI.open) return boardsClose();
  if (board.composing) return leaveNewChat();
}

// Ctrl+Alt+→ (L): into the chat lit on the board (back from a chat, the one you
// left: it's lit), as Enter on its card.
function keysInto() {
  if (openId()) return;
  const id = keyedId();
  if (id && row(id)) boardOpen(id);
  else if (id && typeof archiveFind === "function" && archiveFind(id)) archiveOpen(archiveFind(id));
}

// Ctrl+Alt+T: the chat's terminal, with the keyboard; again, back to the chat.
function keysTerminal() {
  if (!app.desk) {
    if (!app.session) return;
    const term = app.session.mode === "terminal";
    app.session.setMode(term ? "chat" : "terminal");
    if (term) app.session.chat.takeKeys();
    return;
  }
  if (!desk.current) return;
  if (sideTab() === "term" && desk.focus === "term") { sideToggle(null); return toChat(); }
  toTerminal();
}

// Ctrl+Alt+O: its preview (of several: which).
function keysPreview() {
  const s = row(keyedId());
  if (s) uiPreviewGo(s);
}

// Dictating into the chat's box (or the new chat's), from the keyboard: Ctrl
// twice, or Ctrl+Alt+D. Held, as its mic is: it listens until let go, and
// it's written down. Tapped: it listens until Ctrl again (or Ctrl+Alt+D,
// the mic, Enter). (Not Alt+Space: that's Omarchy's own dictation, which
// types into the box too.)
const TALK_KEYS = ["KeyD"];

// The box dictation goes into now, and its Dictate (dictate.js), or null.
function talkBox() {
  const c = openChat();
  const fresh = !c && desk.newChat && desk.newChat.el.isConnected ? desk.newChat : null;     // into the new chat's box
  if (fresh) return { t: fresh.dictate, button: fresh.dictate.opts.button, focus: () => fresh.focus() };
  if (!c || !c.dock.contains(c.input)) return null;
  return { t: c.talk, button: c.micBtn, focus: () => c.input.focus({ preventScroll: true }) };
}

// The key's press: it starts listening (or, listening until tapped again, it's done).
function talkKey(e, ends = "Ctrl+Alt+D again") {
  e.preventDefault();
  e.stopPropagation();
  const box = talkBox();
  if (e.repeat || !box) return;
  const t = box.t;
  if (t.locked) { t.stop(); return; }
  if (t.run) return;
  if (t.tellWhyNot()) return;      // it can't work here: why, and what to do
  box.focus();
  desk.talkDown = e.timeStamp;
  desk.talkCode = e.code;
  desk.talkEnds = ends;
  t.start();
}

// Its let go: held, it's written down; tapped, it listens until tapped again.
function talkLetGo(at) {
  const box = talkBox(), t = box && box.t;
  const tapped = at - desk.talkDown < DICTATE_TAP;
  desk.talkDown = null;
  if (!t || !t.run) return false;
  if (tapped && t.run.held) {       // tapped: listening until tapped again, as the mic does
    t.locked = true;
    t.ends = desk.talkEnds;
    t.say(t.listening());
    box.button.classList.add("on");
    return true;
  }
  t.stop();
  return true;
}

function deskKeysUp(e) {
  if (e.code !== desk.talkCode || desk.talkDown === undefined || desk.talkDown === null) return;
  if (talkLetGo(e.timeStamp)) e.preventDefault();
}

// Ctrl twice: dictation with one finger (what's done most gets the easiest
// key). Ctrl alone, tapped, then pressed again within CTRL_TWICE: that
// second press is the dictation key, held or tapped as above. Only Ctrl
// alone counts: another key, a click or the wheel in between makes it a
// chord's (Ctrl+C twice never dictates). The second press waits CTRL_SURE
// before it listens, so a chord that starts with it (a tap, then Ctrl+Alt+H)
// is that chord's alone; let go sooner, it's a tap (listening until Ctrl
// again), and a key a little later still drops what it began to hear. One
// tap of Ctrl alone ends a dictation listening until tapped again (and
// isn't the first of two). Nothing else has a lone Ctrl: not Omarchy
// (Castle's keys neither), not a browser, a terminal or a box; on Omarchy
// fcitx5 lets it through to the page, and a held one doesn't repeat
// (test/input-method-view.py presses it there, in Chromium and WebKitGTK).
const CTRL_TAP = 300;         // ms: Ctrl held longer is a chord's start, not a tap
const CTRL_TWICE = 400;       // ms from the first tap's let go to the second press
const CTRL_SURE = 180;        // ms the second press is held, alone, before it listens
const CTRL_CHORD = 500;       // ms after the second press that a key still makes it a chord's
const ctrlTwice = { down: null, code: "", tapped: null, pending: null, second: null };

function ctrlCode(code) {
  return code === "ControlLeft" || code === "ControlRight";
}

// The second press, sure now: it listens (as from its press).
function ctrlListen(at, code) {
  ctrlTwice.second = at;
  talkKey({ preventDefault() {}, stopPropagation() {}, repeat: false, timeStamp: at, code }, "Ctrl");
}

function ctrlPendingOff() {
  const p = ctrlTwice.pending;
  if (p) clearTimeout(p.timer);
  ctrlTwice.pending = null;
  return p;
}

// Something else pressed (at: when): no tap, and a second press a chord's.
function ctrlTwiceReset(at) {
  ctrlTwice.down = ctrlTwice.tapped = null;
  ctrlPendingOff();
  const s = ctrlTwice.second;
  if (s === null || at - s > CTRL_CHORD) return;
  ctrlTwice.second = null;          // it listened already: what it heard goes
  if (desk.talkDown === null || desk.talkDown === undefined) return;
  desk.talkDown = null;
  const box = talkBox();
  if (box && box.t.run) box.t.cancel();
}

function ctrlTwiceDown(e) {
  if (e.repeat) return;
  if (!ctrlCode(e.code) || e.altKey || e.shiftKey || e.metaKey) return ctrlTwiceReset(e.timeStamp);
  const twice = ctrlTwice.tapped !== null && e.timeStamp - ctrlTwice.tapped <= CTRL_TWICE;
  ctrlTwice.tapped = null;
  ctrlTwice.code = e.code;
  ctrlTwice.down = twice ? null : e.timeStamp;       // (the second press isn't a first tap of its own)
  if (!twice) return;
  const at = e.timeStamp, code = e.code;
  ctrlTwice.pending = { at, code, timer: setTimeout(() => { if (ctrlPendingOff()) ctrlListen(at, code); }, CTRL_SURE) };
}

function ctrlTwiceUp(e) {
  if (!ctrlCode(e.code)) return;
  const p = ctrlPendingOff();
  if (p) {                          // the second press, let go before it listened: a tap
    ctrlListen(p.at, p.code);
    ctrlTwice.second = null;
    if (desk.talkDown !== null && desk.talkDown !== undefined) talkLetGo(e.timeStamp);
    return;
  }
  if (ctrlTwice.second !== null) { ctrlTwice.second = null; return; }     // the second press let go (deskKeysUp's)
  const down = ctrlTwice.down;
  ctrlTwice.down = null;
  if (down === null || e.code !== ctrlTwice.code || e.timeStamp - down > CTRL_TAP) return;
  const box = talkBox();
  if (box && box.t.locked) { box.t.stop(); return; }        // listening until tapped again: done
  ctrlTwice.tapped = e.timeStamp;
}

window.addEventListener("keydown", ctrlTwiceDown, true);
window.addEventListener("keyup", ctrlTwiceUp, true);
for (const ev of ["pointerdown", "wheel"]) window.addEventListener(ev, (e) => ctrlTwiceReset(e.timeStamp), { capture: true, passive: true });
// Gone from the window while it's held (its let go never comes here): let go.
window.addEventListener("blur", () => {
  ctrlPendingOff();
  ctrlTwice.down = ctrlTwice.tapped = ctrlTwice.second = null;
  if (desk.talkDown !== null && desk.talkDown !== undefined) talkLetGo(Infinity);
});

// Ctrl+Alt+↑ / ↓ (J / K): the home's Agents / Projects, the keys on its
// first card (from a chat or a board: the home first).
function keysPart(part) {
  if (openId() && !app.desk) { go("#/"); return setTimeout(() => boardPart(part)); }
  boardPart(part);
}

// The side panel closed, or back on the tab it had.
function toggleSide() {
  if (sideTab()) return sideToggle(null);
  const last = desk.lastTab ? desk.lastTab : showTerminals() ? "term" : "changes";
  sideToggle(last, true);
}

// The session's terminal, in the side panel, with the keyboard.
function toTerminal(which) {
  if (!desk.current) return;
  sideToggle("term", true);
  if (which && desk.terminal.which && desk.terminal.which() !== which) desk.terminal.show(which);
  requestAnimationFrame(() => desk.terminal.focus());
}

// Claude's classic terminal (the TUI) in the side panel, a chat-engine
// session switched back onto it; asked again, back to the project's terminal.
// Claude's classic terminal is for when Show terminals is on (the host's setting).
function classicAllowed() {
  return !!(app.view && app.view.show_terminals);
}

function classicTerminal() {
  if (!desk.current || !classicAllowed()) return;
  const t = desk.terminal;
  if (sideTab() === "term" && t.which && t.which() === "claude") return toTerminal("term");
  sideToggle("term", true);
  t.classic();
  requestAnimationFrame(() => t.focus());
}

// ---- pickers: a menu card, for everything amarchy asks

// items: [{label, detail, icon, key, group (a function giving items), act,
// keep, on (the one it starts on), always, typed (only once you type)}], or text (a field to type in,
// value its start). Typing filters;
// ↑/↓ move, ↵ picks, → opens a group, ← and Esc go back.
function picker(opts) {
  const stack = [];
  const input = h("input", { type: "text", autocomplete: "off", spellcheck: "false" });
  const list = h("div", { class: "picker-list" });
  const titleEl = h("div", { class: "picker-title" });
  const shut = h("button", { class: "picker-close", "aria-label": "Close", title: "Close (Esc)", tabindex: "-1", onclick: () => close() }, glyph("close"));
  const card = h("div", { class: "picker", role: "dialog" }, h("div", { class: "picker-top" }, titleEl, shut),
    h("label", { class: "picker-input" }, input), list);
  const back = h("div", { class: "picker-back", onpointerdown: (e) => { if (e.target === back) close(); } }, card);
  let level, items = [], at = 0;
  const close = back.close = () => {
    back.remove();
    deskRefocus();
  };
  const enter = (o) => {
    level = o;
    titleEl.textContent = o.title || "";
    titleEl.hidden = !o.title;
    input.value = o.value || "";
    input.placeholder = o.placeholder || (o.text ? "" : "Search");
    const all = Array.isArray(o.items) ? o.items : [];
    at = Math.max(all.findIndex((it) => it.on), 0);
    draw();
    input.focus();
  };
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const all = typeof level.items === "function" ? level.items(input.value) : (level.items || []);
    // (typed: only once you type, and it fits: a chat in the menu.)
    const fits = (it) => `${it.label} ${it.detail || ""}`.toLowerCase().includes(q);
    items = level.text ? all : all.filter((it) => (it.typed ? !!q && fits(it) : !q || it.always || fits(it)));
    at = Math.min(at, Math.max(items.length - 1, 0));
    list.replaceChildren(...items.map((it, i) => h("button", {
      class: `picker-row${i === at ? " on" : ""}${it.danger ? " danger" : ""}`,
      onmousemove: () => { if (at !== i) { at = i; draw(); } }, onclick: () => pick(it) },
    it.icon ? glyph(it.icon, "icon") : h("span", { class: "icon" }),
    h("span", { class: "label" }, it.label, it.detail ? h("small", {}, it.detail) : null),
    it.group ? h("span", { class: "chev" }, "›") : it.key && i === at ? h("span", { class: "key" }, it.key) : null)));
    if (level.text && !items.length) list.replaceChildren(h("div", { class: "picker-note" }, level.note || "↵ to go on, Esc to cancel"));
    const on = list.querySelector(".on");
    if (on) uiReveal(on, { scroller: list, pad: 0 });
  };
  const pick = async (it) => {
    if (it.group) {
      stack.push(level);
      return enter({ ...await it.group(), back: true });
    }
    if (!it.keep) close();
    if (it.act) it.act(input.value);
  };
  input.addEventListener("input", () => { at = 0; draw(); });
  input.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.altKey) return;       // amarchy's keys (it closes)
    if (e.key === "ArrowDown" || (e.ctrlKey && e.key === "j")) { e.preventDefault(); at = Math.min(at + 1, items.length - 1); draw(); }
    else if (e.key === "ArrowUp" || (e.ctrlKey && e.key === "k")) { e.preventDefault(); at = Math.max(at - 1, 0); draw(); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (level.text && (!items.length || e.shiftKey)) { const v = input.value; close(); level.act(v); }
      else if (items[at]) pick(items[at]);
    } else if (e.key === "ArrowRight" && items[at] && items[at].group && !input.value) { e.preventDefault(); pick(items[at]); }
    else if ((e.key === "ArrowLeft" && !input.value) || e.key === "Escape") {
      e.preventDefault();
      if (stack.length) enter(stack.pop());
      else close();
    }
  });
  document.querySelectorAll(".picker-back").forEach((p) => p.close());
  document.body.append(back);
  enter(opts);
  return back;
}

function ask(title, value, act, opts) {
  return picker({ title, text: true, value: value || "", act, ...(opts || {}) });
}

// ---- what the keys do

// The new chat, in the middle: "What do you want to do?" (drawEmpty).
function newSession() {
  boardCompose();       // its own screen, #/new (tasks.js)
}

// A project: one of your GitHub repos, a git URL, or an empty one.
async function newProject() {
  let repos = null;
  const load = fetch("/api/github").then((r) => r.json()).then((d) => { repos = d.repos || []; }).catch(() => { repos = []; });
  const items = (typed) => {
    const t = typed.trim();
    const out = [];
    if (/^(https?:\/\/|git@|ssh:\/\/)\S+$/.test(t) || /^[\w.-]+\/[\w.-]+$/.test(t))
      out.push({ label: `Add ${t}`, icon: "plus", always: true, act: () => addProject({ repo: t }) });
    out.push({ label: "Empty project…", icon: "plus", always: true, act: () => emptyProject(t) });
    if (repos === null) out.push({ label: "Your GitHub repos…", detail: "loading", always: true, keep: true });
    for (const r of repos || []) if (!r.added)
      out.push({ label: r.name, detail: r.private ? "private" : "", icon: "project", act: () => addProject({ repo: r.name }) });
    return out;
  };
  const p = picker({ title: "New project", placeholder: "A GitHub repo, or paste a git URL", items });
  await load;
  if (document.body.contains(p)) p.querySelector("input").dispatchEvent(new Event("input"));
}

function emptyProject(name) {
  ask("Name of the new project", name.replace(/[^\w.-]/g, "-"), async (n) => {
    if (!n.trim()) return;
    // A GitHub repo too only where GitHub is connected: else it's just here, with no question.
    const connected = await fetch("/api/github").then((r) => r.json()).then((d) => Array.isArray(d.repos)).catch(() => false);
    if (!connected) return addProject({ new: n.trim() });
    picker({ title: `${n.trim()}: also on GitHub?`, items: [
      { label: "Only on this server", act: () => addProject({ new: n.trim() }) },
      { label: "On this server, and a private GitHub repo", act: () => addProject({ new: n.trim(), github: true }) }] });
  });
}

async function addProject(body) {
  toast("Adding the project…");
  try {
    const d = await api("/api/add", body);
    const name = (body.new || d.name || body.repo.split("/").pop()).replace(/\.git$/, "");
    const known = ((app.view && app.view.projects) || []).map((p) => p.name);
    toast(`${name} is one of your projects now`);
    newChatIn(known.includes(name) ? name : (d.name || name));
  } catch (e) {
    toast(e.message);
  }
}

// The chat the keys act on (rename, priority, close, the menu's This chat):
// the one open, else the card the keyboard is on.
function keyedId() {
  if (openId()) return openId();
  const t = document.activeElement && document.activeElement.closest(".ticket, .tcard[data-id]");
  if (t) return t.dataset.id;
  const lit = boardSel();      // the browser's focus off the board: the card lit there (tasks.js)
  const card = lit && lit.closest(".tcard[data-id]");
  return card ? card.dataset.id : null;
}

function renameSession() {
  const s = row(keyedId());
  if (!s) return;
  picker({ title: `Name for ${s.task || where(s)}`, text: true, value: s.title || "",
           note: "↵ names it; empty, it goes back to Claude's title",
           act: async (t) => {
             try { await renameNow(s, t); } catch (e) { /* said */ }
           } });
}

const LEVELS = ["low", "normal", "high"];
async function closeCurrent() {
  const s = row(keyedId());
  if (!s) return;
  // At once with Undo when nothing would be lost (today.js): then the board.
  if (s.assistant === "main") return toast("Your assistant stays: it isn't closed");
  if (isAgent(s)) return toast(`${s.assistant_name || "An agent"} stays: an agent isn't closed`);
  todayComplete(s);
}

// The Amarchy menu (the Ⓐ, Ctrl+Alt+M): everything you can do from here,
// the keys for what has one, and every chat by its name as you type. A keyboard's card on a computer, a sheet
// on the phone (ui.js uiMenu); what needs a chat open beside the board, on
// a computer only.
function deskMenu() {
  const s = row(keyedId());
  const open = openId();
  uiMenu("Amarchy", [
    { label: "New chat", icon: "plus", key: "Ctrl+Alt+↵", act: () => boardNew() },
    open ? { label: "Back to the board", icon: "back", key: "Ctrl+Alt+←", act: () => keysBack() } : null,
    s && uiPreviews(s).length > 1 ? { label: "Open a preview", icon: "preview", key: "Ctrl+Alt+O", group: () => ({ title: "Previews", items: uiPreviewItems(s, (p) => uiPreviewGo(s, p)) }) }
      : s && uiPreviews(s).length ? { label: "Open the preview", icon: "preview", key: "Ctrl+Alt+O", act: () => uiPreviewGo(s) } : null,
    s && desk.current ? { label: "View", icon: "status", desk: true, group: () => ({ title: "View", items: viewItems() }) } : null,
    s && desk.current ? { label: "This chat", icon: "more", desk: true, group: () => ({ title: s.task || where(s), items: sessionItems(s) }) } : null,
    s && isAgent(s) && boardsOf(s).length ? { label: boardsOf(s).length > 1 ? `${s.assistant_name || "Its"} boards` : `${s.assistant_name || "Its"} board`, icon: "board",
      detail: boardsOf(s).length > 1 ? "" : boardsOf(s)[0].title, group: boardsOf(s).length > 1 ? () => ({ title: "Boards",
        items: boardsOf(s).map((b) => ({ label: b.title, icon: "board", detail: boardsYoursOf(b) ? "something for you" : "", act: () => boardsGo(b.key, open === s.id ? s.id : null) })) }) : undefined,
      act: boardsOf(s).length > 1 ? undefined : () => boardsGo(boardsOf(s)[0].key, open === s.id ? s.id : null) } : null,
    { label: "Automations", icon: "clock", detail: autoState.failed ? `${autoState.failed} failed last time` : "what runs by itself", act: () => automationsSheet() },
    { label: "Theme, font and wallpaper…", icon: "image", act: () => openLook() },
    { label: "Sound…", icon: "status", detail: "the chimes", act: () => soundSheet(null) },
    { label: "New project…", icon: "plus", act: () => (app.desk ? newProject() : newProjectSheet()) },
    { label: "New agent…", icon: "plus", detail: "a chat that lives on", act: () => newAgentSheet() },
    { label: "Settings", icon: "gear", act: () => openSettings() },
    { label: "Tour", icon: "tour", detail: "amarchy in 100 seconds", act: () => tourShow() },
    { label: "Keys", icon: "keys", key: "Ctrl+Alt+/", act: () => showKeys() },
    ...menuChats(),
  ], { search: "A chat, or what to do" });
}

// Every chat, by its name, its project and where it stands: in the menu
// as you type its name (not before: the menu is what you do).
function menuChats() {
  const v = app.view;
  if (!v) return [];
  return v.sessions.filter((s) => !s.setup && !todayUI.closing.has(s.id)).map((s) => ({
    typed: true,
    label: isAgent(s) ? s.assistant_name || "Assistant" : s.task || "New chat",
    detail: [projectName(s.repo), statusWords(s)].filter(Boolean).join(" · "),
    icon: s.id === openId() ? "check" : s.status === "waiting" ? "waiting" : "project",
    act: () => boardOpen(s.id) }));
}

// What the window shows: the chat, the side panel's tabs, its width.
function viewItems() {
  const tab = sideTab(), on = (x) => (x ? "on" : "");
  return [
    { label: "The chat", act: () => toChat() },
    ...(deskAgent() ? [{ label: "Quests", detail: on(questsAt()), act: () => questsToggle() }] : []),
    ...(showTerminals() ? [
      { label: "Terminal", detail: on(tab === "term"), key: "Ctrl+Alt+T", act: () => toTerminal("term") },
      { label: `${agentWord(row(desk.current))}'s classic terminal`, detail: asAgent("Claude Code's own, same conversation", row(desk.current)),
        act: () => classicTerminal() }] : []),
    { label: "Changes", detail: on(tab === "changes"), act: () => sideToggle("changes", true) },
    { label: "Details", detail: on(tab === "details"), act: () => sideToggle("details", true) },
    { label: tab ? "Close the side panel" : "Open the side panel", act: () => toggleSide() },
    ...(tab ? [{ label: "Side panel full width", detail: on(desk.sideWide), act: () => sideWide() }] : []),
  ];
}

// What you can do to a session (the menu's This session, the header's ⋯).
function sessionItems(s) {
  const on = (x) => (x ? "on" : "");
  return [
    { label: "Rename", act: () => renameSession() },
    { label: "Add a picture or a file…", detail: "it goes with your next message",
      act: () => (desk.chat && desk.current === s.id ? desk.chat.openMenu("add") : pickImageInto({ id: s.id })) },
    { label: "Add a secret…", detail: "an API key or password, never in the chat", act: () => addSecretSheet({ project: s.repo, on: s.id }) },
    ...moveItems(s),        // Move to <machine>… (manage.js)
    ...(uiPreviews(s).length > 1 ? [{ label: "Previews", icon: "preview", detail: "start, stop, what each wrote", group: () => ({ title: "Previews", items: uiPreviewItems(s, (p) => uiPreviewSheet(s, p)) }) }]
      : uiPreviews(s).length ? [{ label: "Preview…", icon: "preview", detail: "start, stop, what it wrote", act: () => uiPreviewSheet(s, uiPreviews(s)[0]) }] : []),
    ...(s.setup || s.waking ? [] : [s.sleeping ? { label: "Wake", act: () => wakeSession(s) }
                                              : { label: "Put to sleep", act: () => sleepSession(s) }]),
    { label: s.assistant === "main" ? "Your assistant…" : s.assistant === "agent" ? `${s.assistant_name || "Agent"}, an agent…` : "Make it an agent…",
      detail: isAgent(s) ? "name, picture, chime" : "or your assistant", act: () => agentSheet(s) },
    // Its boards: each a tap away (Back: this chat again).
    ...boardsOf(s).map((b) => ({ label: b.title, icon: "board", detail: boardsYoursOf(b) ? "its board · something for you" : "its board",
                                 act: () => boardsGo(b.key, desk.current === s.id ? s.id : null) })),
    // Your assistant and your agents are on top whatever their priority.
    ...(isAgent(s) ? [] : LEVELS.slice().reverse().map((p) => ({ label: PRIORITY[p], detail: on((s.priority || "normal") === p),
                                                act: () => priorityNow(s, p).catch(() => {}) }))),
    { label: "Advanced", icon: "gear", group: () => ({ title: "Advanced", items: [
      { label: "Open terminal", detail: "this chat's own, in the side panel", key: "Ctrl+Alt+T", act: () => toTerminal("term") },
      ...(classicAllowed() ? [{ label: `Open ${agentWord(s)}'s classic terminal`, detail: asAgent("Claude Code's own, same conversation", s),
                                act: () => classicTerminal() }] : []),
      ...(ghosttyCan(s) ? [{ label: `Open in Ghostty on ${ghosttyWhere()}`, detail: "its terminal, in a window of its own", act: () => ghosttyOpen(s) }] : []),
      { label: "Details", detail: "branch, worktree, model, mode", act: () => sideToggle("details", true) }] }) },
    isAgent(s) ? null : { label: "Complete mission", key: "Ctrl+Alt+W", danger: true, act: () => closeCurrent() },
  ].filter(Boolean);
}

// A chat's ⋯: what it shows beside it (Terminal, Changes, Details, each
// with its key; on, it closes), then what you can do to it.
function sessionMenu(s) {
  const tab = desk.current === s.id ? sideTab() : null;
  const panel = sideTabs().map(([key, label, keys]) => ({
    label, icon: { term: "send", changes: "organize", details: "status" }[key], key: keys, detail: tab === key ? "open: closes it" : "",
    act: () => sideToggle(key) }));
  picker({ title: s.task || where(s), items: [...(desk.current === s.id ? panel : []), ...sessionItems(s)] });
}

// The keys, three rules: Ctrl+Alt + a key does things from anywhere (as
// Super does on Omarchy; and Ctrl twice dictates, what's done most), Esc
// stops Claude (as in Claude Code; on New chat, with no Claude to stop, it
// leaves), and the rest only move, or type.
function showKeys() {
  const part = (title, keys) => [h("div", { class: "section" }, title),
    h("div", { class: "keys-table" }, ...keys.map(([k, what]) => h("div", { class: "keys-row" }, h("kbd", {}, k), h("span", {}, what))))];
  sheet(sheetHead("Keys", "Ctrl+Alt does, Esc stops"),
    ...part("Anywhere, even typing", [["Ctrl+Alt+← / →", "Back to the board / into the chat lit"],
      ["Ctrl+Alt+↑ / ↓", "The home's Agents / Projects"], ["Ctrl+Alt+H / L", "← / →, as vim's"], ["Ctrl+Alt+J / K", "↑ / ↓, as vim's"], ["Ctrl+Alt+↵", "New chat"], ["Ctrl+Alt+M", "The menu: everything else, any chat by name"],
      ["Ctrl+Alt+W", "Complete the chat's mission, with Undo"], ["Ctrl+Alt+T", "Its terminal; again, back to the chat"],
      ["Ctrl+Alt+O", "Open its preview"], ["Ctrl twice  or  Ctrl+Alt+D", "Dictate: hold the second, or tap it and Ctrl again"], ["Ctrl+Alt+/", "These keys"]]),
    ...part("Stop", [["Esc", "Stop Claude, as in Claude Code (on its question: no). In a new chat, nothing to stop: back to Agents, your words kept."]]),
    ...part("On the board", [["j / k  or  ↓ / ↑", "Next / previous card"], ["g / G  or  Home / End", "First / last card"],
      ["l / h  or  → / ←", "Along a card's buttons / back out"], ["Enter", "Open the chat; on a button, press it"],
      ["1 – 4", "Pick that answer on the card"], ["Tab", "Agents / Projects"], ["/", "Search"],
      ["Tab  in a new chat", "Your projects: type one's name, Enter"], ["Enter  in a new chat", "Start it (Shift+Enter, a new line)"]]),
    ...part("In a chat: it opens in the box", [["Enter / Shift+Enter", "Send / a new line"],
      ["↑  with nothing above it", "Up onto the messages"], ["Page Up / Down", "Scroll the messages, still writing"],
      ["j / k  or  ↓ / ↑", "Next / previous message (↓ on the latest: the box)"], ["l / h  or  → / ←", "Along a message's buttons and links / back out"],
      ["Enter", "Open or fold a reply; on a button, press it"], ["g / G", "The first / the latest message"], ["d / u", "Half a page down / up"],
      ["i", "Back into the box"], ["⌘V / drop", "A picture goes with your message"],
      ...(suggestionsOn() ? [["Tab / →", "Take the gray answer to Claude's reply / a word of it"]] : [])]));
}

// Settings that are this browser's own (the rest is in app.js's sheet).
function deskSettings() {
  const size = termSize();
  const sizeBtn = (d) => h("button", { class: "control", onclick: () => {
    store.set("term-size", String(Math.max(6, Math.min(40, termSize() + d))));
    deskRestyle();
    openSettings();
  } }, d > 0 ? "A+" : "A−");
  const meta = store.get("option-meta") !== "off";
  return [
    h("div", { class: "section" }, "Terminals"),
    h("div", { class: "seg" }, sizeBtn(-1), h("span", { class: "control size" }, `${size}px`), sizeBtn(1),
      h("button", { class: "control", onclick: () => { store.set("term-size", ""); deskRestyle(); openSettings(); } }, "As the theme")),
    h("button", { class: `control wide${meta ? " on" : ""}`, onclick: () => {
      store.set("option-meta", meta ? "off" : "");
      deskRestyle();
      openSettings();
    } }, meta ? "Option is Alt in the terminals (on)" : "Option types characters (Option isn't Alt)"),
    h("button", { class: `control wide${webgl() ? " on" : ""}`, onclick: () => {
      store.set("renderer", webgl() ? "" : "webgl");
      location.reload();
    } }, webgl() ? "Drawn with WebGL (on): click for the DOM" : "Draw with WebGL (faster; reloads)"),
    ...layoutSettings(),
    h("button", { class: "control wide", onclick: () => showKeys() }, "Keys"),
  ];
}

// Wide or phone layout, in this browser: in the phone layout's settings too,
// once picked by hand (a computer's way back to the wide one).
function layoutSettings() {
  return [
    h("div", { class: "section" }, "Layout"),
    h("div", { class: "seg" }, ...[["", "As the window fits"], ["wide", "Wide"], ["phone", "Phone"]].map(([v, label]) =>
      h("button", { class: `control${(store.get("layout") || "").replace("desktop", "wide") === v ? " on" : ""}`, onclick: () => {
        store.set("layout", v);
        location.reload();
      } }, label))),
  ];
}
