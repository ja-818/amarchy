// ---- dictation: what you say, written into the box you type in
//
// The mic button of a box (a session's, the new-session bar's): hold it while
// you speak, or tap it to talk and tap again when you're done. The words come
// into the box as you talk, after what's typed there, to send from there.
// Two ways to write them down, the first one there is unless Settings picks
// one (per device: dictationWay):
//
//   host:   the host writes it down ("dictation on the host" in amarchy: a
//           speech model there that tells Spanish from English by itself),
//           or, on a host without one, another machine of yours that has it
//           (the board's dictation.via): the host passes it on.
//           The phone's or the computer's microphone (micOpen), on a WebSocket
//           to /api/dictate.
//   device: the browser's own speech recognition (Web Speech: Apple's in
//           Safari, Google's in Chrome), in one language you pick. Not in
//           the home-screen app on an iPhone, where WebKit's misses words or
//           never answers, nor in the desktop app on Linux (WebKitGTK has none).
//
// The mic is always there. Where it can't work (no speech model anywhere,
// the desktop app without GStreamer's microphone), it's dimmed, and a tap
// says why in a line, with what to do (dictationWhyNot).
//
// The host's speech model comes with the first tap: a host without it that
// can fetch it by itself (the board's dictation.auto: amarchy has the
// engine for its processor) fetches it the first time a mic is tapped,
// unless this device was set to the browser's own recognition. Where the
// tap can dictate some other way meanwhile (another machine of yours, this
// browser's), it does, and the model comes behind it; where it can't, the
// mic fills a ring as the model comes, and says when it's ready.

const DICTATE_TAP = 350;      // ms: let go sooner and it's a tap: it listens until tapped again
const DICTATE_STOP = 6000;    // ms the browser's recognition may take to finish once stopped
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
const iPhoneApp = standaloneApple();
const live = new Set();       // the dictations under way, in any box (dictationUnderWay)

// Words being written down, or listened to, anywhere: a reload would lose them.
function dictationUnderWay() {
  return live.size > 0 || document.body.classList.contains("dictating");
}

function standaloneApple() {
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return apple && (window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true);
}

// The host writes it down: itself, or through another machine of yours (via).
function dictationHost() {
  const d = app.view && app.view.dictation;
  return !!(d && (d.ready || d.via));
}

// This machine, in words: its name with others on the board, else "your host".
function dictationHere() {
  const many = typeof machinesShown === "function" && machinesShown().length > 1;
  return (many && machineOf("").label) || "your host";
}

// ---- the model, with the first tap

const mics = new Set();       // every box's Dictate (WeakRefs), drawn again as the board changes
let fetching = false;         // this page asked the host for its model: say when it's there
let wanted = false;           // a tap while another setup ran (an install's, the engine alone): the model next

// The host's setup under way, or null.
function dictationSetup() {
  const d = app.view && app.view.dictation;
  return d && !d.ready && d.setup && !d.setup.error ? d.setup : null;
}

// How far the model's come: 0 to 1, and in MB as Settings says it.
function dictationGot() {
  const s = dictationSetup(), d = app.view.dictation;
  const size = (s && s.size) || d.size || 0;
  return { part: size ? Math.min(1, (s && s.done || 0) / size) : 0,
           words: `${Math.round((s && s.done || 0) / 1e6)} of ${Math.ceil(size / 1e7) * 10} MB` };
}

// Whether a tap should have the host fetch its model now.
function dictationFetchable() {
  const d = app.view && app.view.dictation;
  return !!(d && !d.ready && d.auto && !dictationSetup() && store.get("dictation") !== "device");
}

// The host fetches its model (its engine too), in the background there.
async function dictationFetch() {
  fetching = true;
  try {
    await api("/api/dictate/setup", {});
    const d = app.view && app.view.dictation;
    if (d && !d.ready) d.setup = { pid: null, done: 0, size: d.size };     // (the board says so in a moment)
  } catch (e) {
    fetching = false;
    toast(`Dictation couldn't start getting ready: ${e.message}`);
  }
  dictationViewed();
}

// The board changed: every mic as it stands, and a word once the model's here.
function dictationViewed() {
  for (const ref of [...mics]) {
    const t = ref.deref();
    if (!t) mics.delete(ref);
    else if (t.opts.button.isConnected) t.draw();
  }
  const d = app.view && app.view.dictation;
  if (wanted && d && !dictationSetup()) {
    wanted = false;
    if (dictationFetchable()) return dictationFetch();     // that setup ended without the model: now it
  }
  if (!fetching || !d) return;
  if (d.ready) {
    fetching = false;
    toast("Dictation is ready: hold the mic and speak");
  } else if (d.setup && d.setup.error) {
    fetching = false;        // (the next tap says why, and tries again)
  }
}

// Why the mic can't work here, as a line and what to do about it ({text,
// label, act, report}), or null when it can. kind: "blocked" (dimmed), or,
// where the host can fetch its model by itself, "start" (the tap fetches
// it) and "getting" (it's on its way: the mic fills a ring).
function dictationWhyNot() {
  const way = dictationWay();
  const lacks = window.amarchyDesktopMedia;
  if (lacks && !lacks.dictation && way !== "device") {
    return { text: `Dictation here needs ${lacks.packages}`, label: "Copy the command",
             act: () => copyText(lacks.fix).then(() => toast(`Copied: ${lacks.fix}`)),
             report: { engine: "host", said_s: 0, error: `the microphone didn't start: this computer lacks ${lacks.packages}` } };
  }
  if (way) return null;
  if (!app.view) return { text: "Not connected to your host yet" };
  const d = app.view.dictation || {};
  const settings = () => openSettings({ at: "dictation" });
  if (dictationSetup()) return { kind: "getting", text: `Getting dictation ready on ${dictationHere()}: ${dictationGot().words}`, label: "See how far", act: settings };
  if (d.auto && store.get("dictation") !== "device") {
    const stopped = d.setup && d.setup.error ? `The last try stopped (${d.setup.error}). ` : "";
    return { kind: "start", text: `${stopped}Getting dictation ready on ${dictationHere()}: ${Math.ceil((d.size || 0) / 1e7) * 10} MB, once. The mic works as soon as it's here.` };
  }
  return { kind: "blocked", text: `Dictation needs a speech model on ${dictationHere()}`, label: "Set it up", act: settings };
}

// The way this device writes dictation down: host, device, or null (no mic button).
function dictationWay() {
  const ok = { host: dictationHost(), device: !!SpeechRec };
  const pick = store.get("dictation");
  if (ok[pick]) return pick;
  if (ok.host) return "host";
  if (ok.device && !iPhoneApp) return "device";
  return ok.device ? "device" : null;
}

function dictationLang() {
  return store.get("dictation-lang") || navigator.language || "en-US";
}

function dictationStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}

// What the browser's recognition did, for amarchy dictation log on the host.
function dictationReport(entry) {
  api("/api/dictate/log", { ...entry, standalone: dictationStandalone() }).catch(() => {});
}

// opts: field (the textarea), button (its mic), changed() after the words
// change, state(text) for what's going on (null: nothing).
class Dictate {
  constructor(opts) {
    this.opts = opts;
    mics.add(new WeakRef(this));
    this.run = null;          // the dictation under way
    this.locked = false;      // tapped: listening until tapped again
    this.ends = null;         // what ends it then, in words: the mic, else the key that started it ("Ctrl")
    const el = opts.button;
    el.uiSwipe = (dir, { finger }) => (finger ? false : undefined);      // held to talk: a finger that slides isn't a swipe
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (this.locked) {      // tapped again: done
        this.locked = false;
        this.stop();
        return;
      }
      if (this.run) return;     // still writing the last one down
      if (this.tellWhyNot()) return;      // it can't work here: why, and what to do
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
      this.down = e.timeStamp;      // when it was touched, however long starting takes
      this.start();
    });
    for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) {
      el.addEventListener(end, (e) => {
        if (this.down === null || this.down === undefined) return;
        const tapped = e.timeStamp - this.down < DICTATE_TAP;
        this.down = null;
        if (end === "pointerup" && this.run && this.run.way === "host") micNudge();      // the lift starts the phone's audio
        if (tapped && end === "pointerup" && this.run && this.run.held) {
          this.locked = true;
          this.ends = null;
          this.say(this.listening());
          el.classList.add("on");
          return;
        }
        this.stop();
      });
    }
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  way() { return dictationWay(); }

  // What it says while it listens; tapped, how it ends.
  listening() {
    return this.locked ? `Listening… ${this.ends || "tap the mic"} when you're done` : "Listening…";
  }

  on() { return !!this.run; }

  available() { return !this.run && !dictationWhyNot(); }

  // The mic as it stands: always there, dimmed where it can't work, a ring
  // filling while the host's model comes (behind another way, too).
  draw() {
    const el = this.opts.button;
    const why = this.run ? null : dictationWhyNot();
    el.hidden = false;
    el.classList.toggle("cant", !!why && (why.kind || "blocked") === "blocked");
    const getting = !!dictationSetup() && !(why && why.kind === "blocked");
    el.classList.toggle("getting", getting);
    if (getting) el.style.setProperty("--got", dictationGot().part.toFixed(3));
    el.title = why ? why.text : getting ? `Dictate (the host's speech model is on its way: ${dictationGot().words})` : "Dictate (hold, or tap and tap again)";
  }

  // When it can't work here: says why (a toast, with what to do) and true.
  // Where the host can fetch its model, this tap has it do so.
  tellWhyNot() {
    const why = dictationWhyNot();
    if (!why) return false;
    if (why.kind === "start") dictationFetch();
    if (why.kind === "getting") wanted = true;
    toast(why.text, why.act ? { label: why.label, act: why.act } : {});
    if (why.report) dictationReport(why.report);
    this.draw();
    return true;
  }

  // Enter or Esc while dictating: it stops, and what was said stays in the box,
  // unsent (a second Enter sends, once the words are in). True when the key was
  // the dictation's, so the box leaves it be; while the words are still being
  // written down, the key is held back all the same.
  keyStops(e) {
    if (!this.run || e.isComposing || (e.key !== "Enter" && e.key !== "Escape")) return false;
    this.stop();
    return true;
  }

  start() {
    if (this.run) return;
    const way = this.way();
    if (!way) return;
    if (way !== "host" || !app.view.dictation.ready) {
      if (dictationFetchable()) dictationFetch();      // dictating another way: the host's model comes behind it
    }
    const field = this.opts.field;
    const base = field.value.replace(/\s+$/, "");
    const r = this.run = { way, base, first: base, held: true, words: "", wrote: false, started: Date.now() };
    live.add(r);
    this.keys();
    this.opts.button.classList.add("on");
    if (this.opts.changed) this.opts.changed();
    if (way === "host") this.host(r);
    else this.device(r);
  }

  stop() {
    const r = this.run;
    if (!r || !r.held) return;
    r.held = false;
    this.locked = false;
    this.opts.button.classList.remove("on");
    r.letGo = Date.now();
    if (r.stop) r.stop();
  }

  // Leaving the box (the session closed): what's under way is dropped.
  cancel() {
    const r = this.run;
    if (!r) return;
    this.locked = false;
    if (r.way === "claude") {
      this.stop();
      return;
    }
    r.held = false;
    r.cancelled = true;
    if (r.cancel) r.cancel();
    this.done(r);
  }

  write(r, words) {
    if (r.cancelled || this.run !== r) return;
    r.words = words;
    r.wrote = r.wrote || !!words;
    const field = this.opts.field;
    field.value = r.base && words ? `${r.base} ${words}` : r.base || words;
    if (this.opts.changed) this.opts.changed();
  }

  say(text) {
    if (this.opts.state) this.opts.state(text);
  }

  done(r) {
    live.delete(r);
    if (this.run !== r) return;
    this.run = null;
    this.locked = false;
    this.ends = null;
    this.opts.button.classList.remove("on");
    this.say(null);
    if (this.opts.changed) this.opts.changed();
    if (!r.cancelled) this.keys();
  }

  // On a computer, the keys go to the box being dictated into: Enter stops
  // the dictation there, and the next Enter sends (no click in the box
  // first). Not on a phone: its keyboard would come up over the words.
  keys() {
    const field = this.opts.field;
    if (!field.isConnected || document.activeElement === field || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const at = document.activeElement;
    if (at && at !== document.body && at.matches("input, textarea, [contenteditable]")) return;      // you're typing elsewhere
    field.focus({ preventScroll: true });
    const end = field.value.length;
    try { field.setSelectionRange(end, end); } catch (e) { /* not a text field */ }
  }

  // ---- written down on the host
  async host(r) {
    this.say("Starting the microphone…");
    const queue = [];
    let ws = null;
    mic.hears = () => { if (r.held) this.say(this.listening()); };
    try {
      await micOpen();
    } catch (e) {
      this.done(r);
      // No microphone at all (WebKit says "Invalid constraint"), or one another app holds.
      const none = e.name === "NotFoundError" || e.name === "OverconstrainedError";
      dictationReport({ engine: "host", said_s: 0, error: `the microphone didn't start: ${e.name === "NotAllowedError" ? "not allowed" : none ? `no microphone found (${e.message})` : e.message}` });
      toast(e.name === "NotAllowedError" ? "Amarchy may not use the microphone: allow it in Settings"
          : none ? "No microphone found on this computer: plug one in, or turn it on in its sound settings"
          : e.name === "NotReadableError" ? "The microphone can't be read: another app may have it"
          : `The microphone didn't start: ${e.message}`);
      return;
    }
    if (r.cancelled || this.run !== r) {
      micRelease();
      return;
    }
    mic.take = (pcm) => {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(pcm);
      else if (queue.length < 15000) queue.push(pcm);      // 5 minutes, as long as one can be
    };
    let ended = false, heard = false;
    const end = () => {
      if (ended || !ws || ws.readyState !== WebSocket.OPEN) return;
      ended = true;
      ws.send("end");
      this.say("Writing it down…");
    };
    r.stop = async () => {
      await new Promise((ok) => setTimeout(ok, MIC_TAIL));       // the end of the last word
      if (mic.take) micRelease();
      if (ws && ws.readyState === WebSocket.OPEN) end();
      else this.say("Writing it down…");
    };
    r.cancel = () => {
      if (mic.take) micRelease();
      if (ws) ws.close();
    };
    if (!r.held) r.stop();      // let go already (while the phone asked about the microphone)
    const url = `/api/dictate${dictationStandalone() ? "?standalone=1" : ""}`;
    ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${url}`);
    ws.binaryType = "arraybuffer";
    ws.onopen = () => {
      for (const pcm of queue) ws.send(pcm);
      queue.length = 0;
      if (!r.held && !mic.take) end();
    };
    ws.onmessage = (e) => {
      let d = {};
      try { d = JSON.parse(e.data); } catch (err) { return; }
      heard = true;
      if (d.state === "transcribing") this.say("Writing it down…");
      if (typeof d.interim === "string") this.write(r, d.interim);
      if (typeof d.text === "string") {
        this.write(r, d.text);
        this.done(r);
      }
      if (d.error) {
        this.write(r, "");
        this.done(r);
        toast(d.error);
      }
    };
    ws.onclose = async () => {
      if (r.held && mic.take) micRelease();       // gone while still listening
      r.held = false;
      const was = this.run === r;
      this.done(r);
      if (!heard && was && !r.cancelled) {        // it didn't take it: ask why
        try {
          const res = await fetch("/api/dictate", { headers: { Accept: "application/json" } });
          const d = await res.json();
          const can = d.ready || d.via;
          toast(can ? `Dictation didn't connect${d.via ? ` to ${d.via.label}` : ""}` : `Dictation needs a speech model on ${dictationHere()}`,
                can ? {} : { label: "Set it up", act: () => openSettings({ at: "dictation" }) });
          if (can) dictationReport({ engine: "host", error: `the dictation's connection closed before any answer${d.via ? ` (through ${d.via.label})` : ""}` });
        } catch (err) {
          toast("Can't reach Amarchy");
        }
      }
    };
  }

  // ---- written down by the browser itself (Web Speech)
  device(r) {
    let rec;
    try {
      rec = new SpeechRec();
    } catch (e) {
      this.done(r);
      toast(`This browser's speech recognition didn't start: ${e.message}`);
      return;
    }
    const lang = rec.lang = dictationLang();
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let error = null, finished = false, results = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(r.timer);
      const value = this.opts.field.value;
      const words = r.wrote && value.startsWith(r.first) ? value.slice(r.first.length).trim() : "";
      if (!r.cancelled) {
        if (!words) {
          this.write(r, "");
          toast(error ? deviceError(error) : "No words heard");
        }
        dictationReport({ lang, said_s: ((r.letGo || Date.now()) - r.started) / 1000,
                          wait_ms: r.letGo ? Date.now() - r.letGo : null, text: words,
                          error: error || (words ? null : results ? "no words" : "no answer from the browser") });
      }
      this.done(r);
    };
    rec.onstart = () => { if (!r.cancelled) this.say(this.listening()); };
    // Each time, the whole of it again from what it has (adding to what came
    // before repeats words on iOS, which hands some of them in twice).
    rec.onresult = (e) => {
      results = true;
      let said = "";
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      this.write(r, said.replace(/\s+/g, " ").trim());
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" && r.held) return;      // a pause while you hold it: it goes on (onend)
      if (e.error !== "aborted" || !r.cancelled) error = error || e.error || "error";
    };
    rec.onend = () => {
      if (r.held && !error && !finished) {      // it stopped by itself (a pause, Chrome's limit): on again
        r.base = this.opts.field.value.replace(/\s+$/, "");
        r.words = "";
        try { rec.start(); return; } catch (err) { /* finish */ }
      }
      finish();
    };
    r.stop = () => {
      this.say("Writing it down…");
      setTimeout(() => {
        try { rec.stop(); } catch (err) { finish(); }
      }, MIC_TAIL);
      r.timer = setTimeout(() => { try { rec.abort(); } catch (err) { /* gone */ } finish(); }, MIC_TAIL + DICTATE_STOP);
    };
    r.cancel = () => { try { rec.abort(); } catch (err) { /* gone */ } };
    this.say("Starting the microphone…");
    try {
      rec.start();      // in the touch itself: iOS starts it only then
    } catch (e) {
      error = e.message || "didn't start";
      finish();
    }
  }
}

function deviceError(code) {
  return {
    "not-allowed": "Amarchy may not use the microphone or speech recognition: allow it in Settings",
    "service-not-allowed": "This browser's speech recognition isn't allowed here (on an iPhone: turn on Siri & Dictation, or use the host's)",
    "no-speech": "No words heard",
    "audio-capture": "No microphone was found",
    network: "This browser's speech recognition needs the internet",
    "language-not-supported": `It doesn't know ${dictationLang()}: pick another language in Settings`,
  }[code] || `This browser's speech recognition failed (${code})`;
}

// Settings → Dictation.
function dictationSettings(draw) {
  const d = (app.view && app.view.dictation) || {};
  const here = dictationHere(), Here = here === "your host" ? "Your host" : here;      // (a machine's name as it is)
  const via = !d.ready && d.via;
  const kids = [h("div", { class: "section", "data-section": "dictation" }, "Dictation")];
  const now = dictationWay();
  const ways = [["auto", "Automatic"]];
  if (dictationHost()) ways.push(["host", via ? `On ${via.label}` : "On the host"]);
  if (SpeechRec) ways.push(["device", "This browser's"]);
  const pick = store.get("dictation") || "auto";
  if (ways.length > 2) {
    kids.push(h("div", { class: "seg wrap" }, ...ways.map(([value, label]) =>
      h("button", { class: `control${pick === value || (value === "auto" && !ways.some(([v]) => v === pick)) ? " on" : ""}`,
                    onclick: () => { store.set("dictation", value === "auto" ? "" : value); draw(); } }, label))));
  }
  const langs = "Spanish, English and 23 more languages, told apart by themselves";
  const hold = "Hold the mic while you speak, or tap it and tap again when you're done.";
  const mb = `${Math.ceil((d.size || 0) / 1e7) * 10} MB`;
  const say = {
    host: via ? `${hold} ${Here} has no speech model, so it sends what you say to ${via.label}, another machine of yours, which writes it down (${via.engine || "a speech model"}): ${langs}. The audio stays on your machines.`
              : `${hold} ${Here} writes it down (${d.engine || "a speech model"}): ${langs}. The audio stays on ${here}.`,
    device: `${/Chrome/.test(navigator.userAgent) ? "Google's" : "Apple's"} speech recognition, in this browser, in one language (below): it sends what you say to ${/Chrome/.test(navigator.userAgent) ? "Google" : "Apple"}.${iPhoneApp ? " In the home-screen app on an iPhone it often hears nothing." : ""}`,
  };
  kids.push(h("p", {}, now ? say[now] : `No way to dictate here yet: set it up on ${here} (below).`));
  if (now === "device" || pick === "device") {
    const langs = [["es-CO", "Español"], ["en-US", "English"]];
    const lang = dictationLang();
    if (!langs.some(([v]) => v === lang)) langs.push([lang, lang]);
    kids.push(h("div", { class: "seg" }, ...langs.map(([value, label]) =>
      h("button", { class: `control${lang === value ? " on" : ""}`, onclick: () => { store.set("dictation-lang", value); draw(); } }, label))));
  }
  if (!d.ready && app.view && app.view.dictation) {
    const setup = d.setup;
    if (setup && !setup.error) {
      kids.push(h("p", {}, setup.checking ? "Checking the speech model…"
        : `Fetching the speech model: ${Math.round((setup.done || 0) / 1e6)} of ${mb}.`));
      clearTimeout(dictationSettings.timer);
      dictationSettings.timer = setTimeout(() => { if (document.querySelector(".sheet-back.settings")) draw(); }, 1000);
    } else if (d.lib || d.auto) {
      const stopped = setup && setup.error ? ` The last try stopped: ${setup.error}.` : "";
      kids.push(h("p", {}, `${Here} can write down what you say${via ? " itself" : `, in ${langs}`}, once it has the speech model (${mb}).${stopped}`),
        h("button", { class: `control wide${via ? "" : " accent"}`, onclick: async (e) => {
          e.currentTarget.disabled = true;
          try {
            await api("/api/dictate/setup", {});
            if (app.view && app.view.dictation) app.view.dictation.setup = { done: 0, size: d.size };
          } catch (err) { toast(err.message); }
          draw();
        } }, `Set up dictation on ${here}`));
    } else {
      kids.push(h("p", {}, `To write down what you say on ${here}${via ? " itself" : ""}: ${d.how || "amarchy dictation setup, there"}.`));
      if (d.fix) kids.push(h("button", { class: "control wide", onclick: () => copyText(d.fix).then(() => toast(`Copied: ${d.fix}`)) }, "Copy the command"));
    }
  }
  kids.push(h("p", {}, matchMedia("(hover: hover) and (pointer: fine)").matches ? "Ctrl twice dictates into the chat (Ctrl+Alt+D too): hold the second, or tap it and tap Ctrl again. The keyboard's own dictation (its mic key, or Omarchy's Alt+Space) works in every box too."
                                : "The keyboard's own dictation (its mic key) works in every box too."));
  return kids;
}
