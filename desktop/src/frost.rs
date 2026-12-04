// What the desktop blurs behind the window. On an Omarchy desktop the
// window can be see-through (glass.rs: Hyprland fades it as the terminals,
// or its page paints as see-through as theirs in Glassy). Left to itself,
// Hyprland blurs everything behind a see-through window; a terminal there
// (foot) tells it what to blur instead (Wayland's ext-background-effect-v1,
// which Hyprland has since 0.53, KWin too). So does this window: in Glassy
// all of it, frosted as Glassy's terminals are; else nothing, the wallpaper
// sharp behind the whole window, what floats on the page reading on its dark
// ground (app.css). (Julian tried its boxes frosted alone, 2026-12-03, and
// wanted them dark and the wallpaper sharp instead.)
//
// The page says it (app/ui.js uiFrost: {"whole": true} or {"boxes": []}, to
// window.webkit.messageHandlers.amarchyFrost); it could name boxes too, each
// a rectangle of the page with its corners' radius, which the window would
// turn into its surface's region (the page's zoom applied, where the page is
// in the window added, round corners as steps inside their curve). Wayland
// applies it with the surface's next commit. Set again on a new surface
// (shown again), cleared while a page loads (the desktop's own way till one
// says).
//
// Where the desktop can't be told (X11, a compositor without the protocol,
// macOS, Windows) the page is told so (amarchyDesktopGlass.frost false) and
// sends nothing. Hyprland blurs only when its blur is on
// (decoration:blur:enabled) and the window has no no_blur rule: the log says
// which (frost::hypr_check).

use serde::Deserialize;

/// What the page asks frosted, in its own (CSS) pixels.
#[derive(Clone, Debug, PartialEq)]
pub enum Ask {
    /// Nothing (a page that's loading, Opaque windows, a page that never says).
    Nothing,
    /// All of the page (Glassy).
    Whole,
    /// Its floating boxes.
    Boxes(Vec<Area>),
}

/// A box: where it is in the page, and its corners' radius.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize)]
pub struct Area {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    #[serde(default)]
    pub r: f64,
}

/// A rectangle of the window's surface: x, y, width, height.
pub type Rect = (i32, i32, i32, i32);

/// At most this many boxes are taken from a page (a long chat sends only
/// what's in sight; more is a page gone wrong).
const MOST: usize = 400;

/// The page's message: {"whole": true}, {"boxes": [[x, y, w, h, r], ...]}
/// (r optional), or {"boxes": []} for nothing. None: not one of those.
pub fn parse(said: &str) -> Option<Ask> {
    #[derive(Deserialize)]
    struct Said {
        #[serde(default)]
        whole: bool,
        #[serde(default)]
        boxes: Option<Vec<Vec<f64>>>,
    }
    let s: Said = serde_json::from_str(said).ok()?;
    if s.whole {
        return Some(Ask::Whole);
    }
    let boxes = s.boxes?;
    let areas: Vec<Area> = boxes
        .iter()
        .take(MOST)
        .filter_map(|b| match b.as_slice() {
            [x, y, w, h] => Some(Area { x: *x, y: *y, w: *w, h: *h, r: 0.0 }),
            [x, y, w, h, r, ..] => Some(Area { x: *x, y: *y, w: *w, h: *h, r: *r }),
            _ => None,
        })
        .filter(|a| [a.x, a.y, a.w, a.h, a.r].iter().all(|v| v.is_finite()) && a.w >= 1.0 && a.h >= 1.0)
        .collect();
    Some(if areas.is_empty() { Ask::Nothing } else { Ask::Boxes(areas) })
}

/// Where the page is in the window: its zoom (CSS pixels to the window's),
/// its top left corner and its size, in the window's surface.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Place {
    pub zoom: f64,
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

/// What's asked, as rectangles of the window's surface (inside the page).
pub fn region(ask: &Ask, at: Place) -> Vec<Rect> {
    match ask {
        Ask::Nothing => Vec::new(),
        Ask::Whole => {
            if at.w > 0 && at.h > 0 {
                vec![(at.x, at.y, at.w, at.h)]
            } else {
                Vec::new()
            }
        }
        Ask::Boxes(areas) => areas.iter().flat_map(|a| rects(a, at)).collect(),
    }
}

/// One box as rectangles of the surface: inside its edges (a part of a pixel
/// left out, never one past it), clipped to the page; round corners as steps
/// inside their curve, a step every two pixels or so (six at most), each
/// step's edges on whole pixels the next one shares (no line between two
/// left unblurred).
pub fn rects(a: &Area, at: Place) -> Vec<Rect> {
    let z = if at.zoom.is_finite() && at.zoom > 0.0 { at.zoom } else { 1.0 };
    let (x0, y0) = (a.x * z + f64::from(at.x), a.y * z + f64::from(at.y));
    let (x1, y1) = (x0 + a.w * z, y0 + a.h * z);
    // Its edges on whole pixels, inside it.
    let (left, top, right, bottom) = (x0.ceil(), y0.ceil(), x1.floor(), y1.floor());
    // Clipped to the page.
    let (cx0, cy0, cx1, cy1) = (f64::from(at.x), f64::from(at.y), f64::from(at.x + at.w), f64::from(at.y + at.h));
    let clip = |l: f64, t: f64, r: f64, b: f64| -> Option<Rect> {
        let (l, t, r, b) = (l.max(cx0), t.max(cy0), r.min(cx1), b.min(cy1));
        (r - l >= 1.0 && b - t >= 1.0).then_some((l as i32, t as i32, (r - l) as i32, (b - t) as i32))
    };
    let rad = (a.r * z).min((right - left) / 2.0).min((bottom - top) / 2.0);
    if rad.is_nan() || rad < 1.0 {
        return clip(left, top, right, bottom).into_iter().collect();
    }
    let steps = ((rad / 2.0).ceil() as usize).clamp(1, 6);
    // Where each step starts, from the corner's tip, in whole pixels (the
    // last: where the middle starts).
    let at_step = |i: usize| (i as f64 * rad / steps as f64).round();
    let mut out = Vec::with_capacity(2 * steps + 1);
    // The middle, between the corners, edge to edge.
    out.extend(clip(left, top + at_step(steps), right, bottom - at_step(steps)));
    for i in 0..steps {
        let (d, next) = (at_step(i), at_step(i + 1));
        if next <= d {
            continue;
        }
        // As wide as the curve is at the step's edge nearest the tip (where
        // it comes in most).
        let inset = (rad - (rad * rad - (rad - d) * (rad - d)).max(0.0).sqrt()).ceil();
        out.extend(clip(left + inset, top + d, right - inset, top + next));
        out.extend(clip(left + inset, bottom - next, right - inset, bottom - d));
    }
    out
}

/// The page script's word for it: whether the desktop frosts what the
/// page asks (the window bound the protocol, and blur is one of the
/// compositor's capabilities).
pub fn able() -> bool {
    #[cfg(target_os = "linux")]
    return linux::able();
    #[cfg(not(target_os = "linux"))]
    false
}

/// Bound once, as the window is about to be made (GTK up, on its thread):
/// the compositor's protocol, if it has it; said in the log.
pub fn bind() {
    #[cfg(target_os = "linux")]
    linux::bind();
}

/// Hyprland asked how it stands (its blur on, this window's no_blur), said
/// in the log when that changes: off a thread (a socket).
pub fn hypr_check() {
    #[cfg(target_os = "linux")]
    linux::hypr_check();
}

/// For the tests: what the window last asked blurred, in its surface
/// ({"able", "region": [[x, y, w, h]...], "surface": bound to one}).
#[cfg(feature = "test-hooks")]
pub fn state() -> serde_json::Value {
    #[cfg(target_os = "linux")]
    return linux::state();
    #[cfg(not(target_os = "linux"))]
    serde_json::json!({ "able": false })
}

#[cfg(target_os = "linux")]
pub mod linux {
    use super::{parse, region, Ask, Place, Rect};
    use std::cell::RefCell;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Mutex;

    use wayland_client::globals::GlobalListContents;
    use wayland_client::protocol::{wl_compositor, wl_region, wl_registry, wl_surface};
    use wayland_client::{delegate_noop, Connection, Dispatch, EventQueue, Proxy, QueueHandle, WEnum};
    use wayland_protocols::ext::background_effect::v1::client::{
        ext_background_effect_manager_v1::{self as manager, ExtBackgroundEffectManagerV1},
        ext_background_effect_surface_v1::ExtBackgroundEffectSurfaceV1,
    };

    /// Whether the compositor blurs (its capability, as last said).
    static ABLE: AtomicBool = AtomicBool::new(false);

    struct State {
        blur: bool,
    }

    impl Dispatch<wl_registry::WlRegistry, GlobalListContents> for State {
        fn event(_: &mut Self, _: &wl_registry::WlRegistry, _: wl_registry::Event, _: &GlobalListContents, _: &Connection, _: &QueueHandle<Self>) {}
    }

    impl Dispatch<ExtBackgroundEffectManagerV1, ()> for State {
        fn event(state: &mut Self, _: &ExtBackgroundEffectManagerV1, event: manager::Event, _: &(), _: &Connection, _: &QueueHandle<Self>) {
            if let manager::Event::Capabilities { flags } = event {
                state.blur = match flags {
                    WEnum::Value(f) => f.contains(manager::Capability::Blur),
                    WEnum::Unknown(bits) => bits & 1 == 1,
                };
            }
        }
    }

    delegate_noop!(State: ignore wl_compositor::WlCompositor);
    delegate_noop!(State: ignore wl_region::WlRegion);
    delegate_noop!(State: ignore ExtBackgroundEffectSurfaceV1);

    struct Frost {
        conn: Connection,
        queue: EventQueue<State>,
        state: State,
        compositor: wl_compositor::WlCompositor,
        manager: ExtBackgroundEffectManagerV1,
        /// The surface it's bound to (GTK's, by its address) and its effect.
        effect: Option<(usize, ExtBackgroundEffectSurfaceV1)>,
        /// What the page asked last (applied again on a new surface), and
        /// whether a page of amarchy's has said anything since it loaded.
        asked: Ask,
        said: bool,
        /// What was set last, in the surface.
        set: Option<Vec<Rect>>,
    }

    thread_local! {
        static FROST: RefCell<Option<Frost>> = const { RefCell::new(None) };
        static BOUND: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
        /// Frames the window has drawn (its surface committed with each),
        /// and how many it had when a region was set last.
        static DRAWN: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
        static SET_AT: std::cell::Cell<Option<u64>> = const { std::cell::Cell::new(None) };
        /// The frame clock counted (the window's, once).
        static CLOCK: RefCell<Option<gtk::gdk::FrameClock>> = const { RefCell::new(None) };
    }

    pub fn able() -> bool {
        ABLE.load(Ordering::SeqCst)
    }

    /// The display GTK talks to, when it's Wayland's.
    fn display() -> Option<*mut std::ffi::c_void> {
        use gtk::glib::translate::ToGlibPtr;
        use gtk::prelude::*;
        let d = gtk::gdk::Display::default()?;
        if d.type_().name() != "GdkWaylandDisplay" {
            return None;
        }
        let raw: *mut gtk::gdk::ffi::GdkDisplay = d.to_glib_none().0;
        // SAFETY: a GdkWaylandDisplay (checked above), alive while GTK is.
        let p = unsafe { gdk_wayland_sys::gdk_wayland_display_get_wl_display(raw.cast()) };
        (!p.is_null()).then_some(p)
    }

    pub fn bind() {
        if BOUND.with(|b| b.replace(true)) {
            return;
        }
        let Some(dpy) = display() else {
            log::info!("frost: not a Wayland window (X11): the desktop blurs behind it as it sees fit");
            return;
        };
        // SAFETY: GTK's wl_display, which outlives the app's windows; the
        // backend only borrows it (from_foreign_display never closes it).
        let backend = unsafe { wayland_backend::client::Backend::from_foreign_display(dpy.cast()) };
        let conn = Connection::from_backend(backend);
        let (globals, mut queue) = match wayland_client::globals::registry_queue_init::<State>(&conn) {
            Ok(g) => g,
            Err(e) => {
                log::warn!("frost: the desktop's globals couldn't be read ({e}): the desktop blurs behind the window as it sees fit");
                return;
            }
        };
        let qh = queue.handle();
        let compositor = globals.bind::<wl_compositor::WlCompositor, _, _>(&qh, 1..=4, ());
        let manager = globals.bind::<ExtBackgroundEffectManagerV1, _, _>(&qh, 1..=1, ());
        let (Ok(compositor), Ok(manager)) = (compositor, manager) else {
            log::info!("frost: this desktop can't be told what to blur behind the window (no ext-background-effect-v1): it does as it sees fit");
            return;
        };
        let mut state = State { blur: false };
        // Its capabilities come as it's bound.
        if let Err(e) = queue.roundtrip(&mut state) {
            log::warn!("frost: the desktop didn't answer ({e}): it blurs behind the window as it sees fit");
            return;
        }
        ABLE.store(state.blur, Ordering::SeqCst);
        log::info!(
            "frost: {}",
            if state.blur {
                "the desktop takes what to blur behind the window from it (ext-background-effect-v1): nothing (the wallpaper sharp), all of it in Glassy"
            } else {
                "the desktop has ext-background-effect-v1 but doesn't blur: nothing blurred behind the window, Glassy too"
            }
        );
        FROST.with(|f| {
            *f.borrow_mut() = Some(Frost { conn, queue, state, compositor, manager, effect: None, asked: Ask::Nothing, said: false, set: None });
        });
    }

    /// Where the page is in its window, and the window's surface (its
    /// address), when it has one (shown).
    fn place(view: &webkit2gtk::WebView) -> Option<(Place, *mut std::ffi::c_void)> {
        use gtk::glib::translate::ToGlibPtr;
        use gtk::prelude::*;
        use webkit2gtk::WebViewExt;
        let top = view.toplevel()?;
        let gdk_window = top.window()?;
        if gdk_window.type_().name() != "GdkWaylandWindow" {
            return None;
        }
        let raw: *mut gtk::gdk::ffi::GdkWindow = gdk_window.to_glib_none().0;
        // SAFETY: a GdkWaylandWindow (checked above), alive (we hold it).
        let surface = unsafe { gdk_wayland_sys::gdk_wayland_window_get_wl_surface(raw.cast()) };
        if surface.is_null() {
            return None;
        }
        let (x, y) = view.translate_coordinates(&top, 0, 0)?;
        let a = view.allocation();
        Some((Place { zoom: view.zoom_level(), x, y, w: a.width(), h: a.height() }, surface))
    }

    impl Frost {
        /// The effect for this surface: made (and the old one let go) when
        /// it's a new one. None when the desktop won't make one.
        fn effect_for(&mut self, surface: *mut std::ffi::c_void) -> Option<&ExtBackgroundEffectSurfaceV1> {
            let at = surface as usize;
            if self.effect.as_ref().is_some_and(|(s, _)| *s != at) {
                self.forget();
            }
            if self.effect.is_none() {
                // SAFETY: GTK's live wl_surface proxy (just asked of its
                // GdkWindow, on its thread); borrowed, never destroyed here.
                let id = unsafe { wayland_backend::client::ObjectId::from_ptr(wl_surface::WlSurface::interface(), surface.cast()) }.ok()?;
                let ws = wl_surface::WlSurface::from_id(&self.conn, id).ok()?;
                let e = self.manager.get_background_effect(&ws, &self.queue.handle(), ());
                self.effect = Some((at, e));
                self.set = None;
            }
            self.effect.as_ref().map(|(_, e)| e)
        }

        /// The effect let go (its surface gone, or going).
        fn forget(&mut self) {
            if let Some((_, e)) = self.effect.take() {
                e.destroy();
            }
            self.set = None;
            let _ = self.conn.flush();
        }

        /// What's asked, set on the window's surface (when it has one: else
        /// kept, and set once it's shown).
        fn apply(&mut self, view: &webkit2gtk::WebView) {
            let _ = self.queue.dispatch_pending(&mut self.state);
            ABLE.store(self.state.blur, Ordering::SeqCst);
            let Some((at, surface)) = place(view) else { return };
            let rects = region(&self.asked, at);
            if self.effect.is_some() && self.set.as_ref() == Some(&rects) {
                return;
            }
            // No page of amarchy's has said anything (one loading, the
            // window's own page): no effect made for it, the desktop does as
            // it always has. Once one says "nothing", it's made all the same,
            // its region empty: else Hyprland blurs a see-through window whole.
            if self.effect.is_none() && rects.is_empty() && !self.said {
                return;
            }
            let qh = self.queue.handle();
            let compositor = self.compositor.clone();
            let Some(effect) = self.effect_for(surface) else { return };
            let r = compositor.create_region(&qh, ());
            for (x, y, w, h) in &rects {
                r.add(*x, *y, *w, *h);
            }
            effect.set_blur_region(Some(&r));
            r.destroy();
            // On the wire before GTK commits the frame the page draws next
            // (the same connection, in order): set with it.
            let _ = self.conn.flush();
            self.set = Some(rects);
            // A change with no frame to come (a page that only asked):
            // committed soon all the same.
            commit_soon(view);
        }
    }

    /// The window drawn again soon (its surface committed, the region with
    /// it), unless it draws a frame by itself meanwhile (the page that moved
    /// draws one: nearly always). Never a frame more while it's drawing.
    fn commit_soon(view: &webkit2gtk::WebView) {
        use gtk::prelude::*;
        let pending = SET_AT.with(|s| s.replace(Some(DRAWN.with(|d| d.get())))).is_some();
        if pending {
            return;
        }
        let v = view.clone();
        gtk::glib::timeout_add_local_once(std::time::Duration::from_millis(120), move || {
            let since = SET_AT.with(|s| s.take());
            if since == Some(DRAWN.with(|d| d.get())) {
                if let Some(top) = v.toplevel() {
                    top.queue_draw();
                }
            }
        });
    }

    /// The window's frames counted (its frame clock's, after each is drawn).
    fn count_frames(top: &gtk::Widget) {
        use gtk::prelude::*;
        let Some(fc) = top.frame_clock() else { return };
        let same = CLOCK.with(|c| c.borrow().as_ref() == Some(&fc));
        if same {
            return;
        }
        fc.connect_after_paint(|_| DRAWN.with(|d| d.set(d.get().wrapping_add(1))));
        CLOCK.with(|c| *c.borrow_mut() = Some(fc));
    }

    /// The page's message (amarchyFrost): what to blur behind it, applied.
    pub fn asked(view: &webkit2gtk::WebView, said: &str) {
        static WARNED: AtomicBool = AtomicBool::new(false);
        let Some(ask) = parse(said) else {
            if !WARNED.swap(true, Ordering::SeqCst) {
                log::warn!("frost: a message from the page that isn't one (said once): {}", said.chars().take(120).collect::<String>());
            }
            return;
        };
        let first = FROST.with(|f| {
            let mut f = f.borrow_mut();
            let Some(fr) = f.as_mut() else { return false };
            let first = fr.set.is_none() && fr.effect.is_none();
            fr.asked = ask;
            fr.said = true;
            fr.apply(view);
            first && fr.effect.is_some()
        });
        // Hyprland asked whether it blurs this window at all, once it's asked to.
        if first {
            std::thread::spawn(hypr_check);
        }
    }

    /// A page starting to load: the desktop's own way until it says.
    pub fn loading(view: &webkit2gtk::WebView) {
        FROST.with(|f| {
            if let Some(fr) = f.borrow_mut().as_mut() {
                fr.asked = Ask::Nothing;
                fr.said = false;
                fr.apply(view);
            }
        });
    }

    /// The window shown again (a new surface): what was asked, set on it.
    pub fn shown(view: &webkit2gtk::WebView) {
        use gtk::prelude::*;
        if let Some(top) = view.toplevel() {
            count_frames(&top);
        }
        FROST.with(|f| {
            if let Some(fr) = f.borrow_mut().as_mut() {
                fr.apply(view);
            }
        });
    }

    /// The window hidden (its surface goes): its effect let go.
    pub fn hidden() {
        FROST.with(|f| {
            if let Some(fr) = f.borrow_mut().as_mut() {
                fr.forget();
            }
        });
    }

    /// The page's message handler, and the window's comings and goings.
    pub fn watch(view: &webkit2gtk::WebView) {
        use gtk::prelude::*;
        use webkit2gtk::{LoadEvent, UserContentManagerExt, WebViewExt};
        if let Some(ucm) = view.user_content_manager() {
            ucm.register_script_message_handler("amarchyFrost");
            let v = view.clone();
            ucm.connect_script_message_received(Some("amarchyFrost"), move |_, r| {
                if let Some(js) = r.js_value() {
                    asked(&v, &js.to_string());
                }
            });
        }
        view.connect_load_changed(|v, e| {
            if e == LoadEvent::Committed {
                loading(v);
            }
        });
        if let Some(top) = view.toplevel() {
            let v = view.clone();
            top.connect_map(move |_| shown(&v));
            top.connect_unmap(|_| hidden());
            // Moved in its window (a resize, the page's place in it).
            let v = view.clone();
            view.connect_size_allocate(move |_, _| shown(&v));
        }
    }

    /// What Hyprland says of it, as said last (so it's said once).
    static SAID: Mutex<String> = Mutex::new(String::new());

    pub fn hypr_check() {
        if !able() || crate::glass::hypr_socket(".socket.sock").is_none() {
            return;
        }
        let ask = |q: &str| crate::glass::hypr_ask(q);
        let on = ask("j/getoption decoration:blur:enabled").and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok()).map(|v| {
            v.get("int").and_then(|i| i.as_i64()).map(|i| i != 0).or_else(|| v.get("bool").and_then(|b| b.as_bool())).unwrap_or(true)
        });
        let pid = std::process::id();
        let no_blur = ask(&format!("j/getprop pid:{pid} no_blur"))
            .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
            .and_then(|v| v.get("no_blur").and_then(|b| b.as_bool()));
        let said = match (on, no_blur) {
            (Some(false), _) => "frost: Hyprland's blur is off (decoration:blur:enabled): nothing blurred behind the window, Glassy too".to_string(),
            (_, Some(true)) => "frost: a window rule gives this window no_blur, so Hyprland blurs nothing behind it, Glassy's frost included".to_string(),
            (Some(true), Some(false)) => "frost: Hyprland blurs what the window asks (its blur on, no no_blur on this window): nothing, all of it in Glassy".to_string(),
            _ => return,
        };
        let mut last = SAID.lock().unwrap();
        if *last != said {
            log::info!("{said}");
            *last = said;
        }
    }

    #[cfg(feature = "test-hooks")]
    pub fn state() -> serde_json::Value {
        FROST.with(|f| {
            let f = f.borrow();
            match f.as_ref() {
                None => serde_json::json!({ "able": false, "bound": false }),
                Some(fr) => serde_json::json!({
                    "able": able(),
                    "bound": true,
                    "surface": fr.effect.is_some(),
                    "region": fr.set.as_ref().map(|r| r.iter().map(|(x, y, w, h)| [*x, *y, *w, *h]).collect::<Vec<_>>()),
                    "drawn": DRAWN.with(|d| d.get()),
                }),
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PAGE: Place = Place { zoom: 1.0, x: 0, y: 0, w: 1280, h: 800 };

    #[test]
    fn said() {
        assert_eq!(parse(r#"{"whole":true}"#), Some(Ask::Whole));
        assert_eq!(parse(r#"{"boxes":[]}"#), Some(Ask::Nothing));
        assert_eq!(
            parse(r#"{"boxes":[[10,20,300,40],[1,2,3,4,8],[1,2,0.5,9],[1,2]]}"#),
            Some(Ask::Boxes(vec![Area { x: 10.0, y: 20.0, w: 300.0, h: 40.0, r: 0.0 }, Area { x: 1.0, y: 2.0, w: 3.0, h: 4.0, r: 8.0 }]))
        );
        assert_eq!(parse("nonsense"), None);
        assert_eq!(parse(r#"{"other":1}"#), None);
        let many = format!("{{\"boxes\":[{}]}}", vec!["[0,0,10,10]"; 900].join(","));
        assert!(matches!(parse(&many), Some(Ask::Boxes(b)) if b.len() == MOST));
    }

    #[test]
    fn square_boxes() {
        // Inside its edges: a part of a pixel left out, never one past it.
        let a = Area { x: 10.4, y: 20.6, w: 100.0, h: 30.0, r: 0.0 };
        assert_eq!(rects(&a, PAGE), vec![(11, 21, 99, 29)]);
        // The page's zoom and its place in the window.
        let at = Place { zoom: 2.0, x: 5, y: 40, w: 800, h: 600 };
        assert_eq!(rects(&Area { x: 10.0, y: 10.0, w: 50.0, h: 20.0, r: 0.0 }, at), vec![(25, 60, 100, 40)]);
        // Clipped to the page; out of it, nothing.
        assert_eq!(rects(&Area { x: -20.0, y: 790.0, w: 60.0, h: 40.0, r: 0.0 }, PAGE), vec![(0, 790, 40, 10)]);
        assert!(rects(&Area { x: 1300.0, y: 10.0, w: 60.0, h: 40.0, r: 0.0 }, PAGE).is_empty());
        assert_eq!(region(&Ask::Whole, at), vec![(5, 40, 800, 600)]);
        assert!(region(&Ask::Nothing, at).is_empty());
    }

    #[test]
    fn round_boxes() {
        let a = Area { x: 0.0, y: 0.0, w: 100.0, h: 60.0, r: 12.0 };
        let rs = rects(&a, PAGE);
        // The middle edge to edge, and bands for the corners, all inside the curve.
        assert!(rs.contains(&(0, 12, 100, 36)), "{rs:?}");
        let inside = |px: f64, py: f64| {
            let (cx, cy) = (px.clamp(12.0, 88.0), py.clamp(12.0, 48.0));
            (px - cx).powi(2) + (py - cy).powi(2) <= 144.0 + 1e-6
        };
        for (x, y, w, h) in &rs {
            for (px, py) in [(*x, *y), (x + w, *y), (*x, y + h), (x + w, y + h)] {
                assert!(inside(f64::from(px), f64::from(py)), "{px},{py} out of the round box ({rs:?})");
            }
        }
        // Covers most of it: a round box's area, less a little at the corners.
        let area: i32 = rs.iter().map(|(_, _, w, h)| w * h).sum();
        let round = 100.0 * 60.0 - (4.0 - std::f64::consts::PI) * 144.0;
        assert!(f64::from(area) > round - 150.0 && f64::from(area) <= round, "{area} of {round}");
        // Every row of it has some of the box blurred: no line between two steps left out.
        for frac in [0.0, 0.3, 0.5, 0.7] {
            let b = Area { x: 10.0 + frac, y: 20.0 + frac, w: 300.0, h: 41.0 + frac, r: 14.0 };
            let rs = rects(&b, PAGE);
            let (top, bottom) = ((20.0 + frac as f64).ceil() as i32, (61.0 + 2.0 * frac as f64).floor() as i32);
            for y in top..bottom {
                assert!(rs.iter().any(|(_, ry, _, rh)| y >= *ry && y < ry + rh), "row {y} left out at {frac} ({rs:?})");
            }
        }
        // A radius bigger than the box: as round as it can be, still inside.
        assert!(!rects(&Area { x: 0.0, y: 0.0, w: 20.0, h: 10.0, r: 99.0 }, PAGE).is_empty());
    }
}
