// The desktop's wallpaper, blurred, for the page to show behind what floats
// on it. On an Omarchy desktop the window can be see-through (glass.rs), and
// a busy wallpaper behind it makes the chat's boxes (bubbles, the box you
// write in, buttons, cards) hard to read. Omarchy's own Hyprland blurs
// nothing (its blur is off but in Glassy), and amarchy changes none of its
// settings; so the page draws the frost itself: behind each box, a blurred
// copy of the wallpaper, where the wallpaper is behind the window (app/ui.js
// uiBackdrop). Hyprland's fade still lets a little of the sharp one through,
// over it: about half a blur (Julian, 2026-12-03: "put back the blur but just
// half of it", "without special omarchy settings").
//
// This gives the page what it needs for that:
// - the wallpaper Omarchy shows (~/.local/state/omarchy/current/background,
//   drawn by its shell cropped to cover the screen, centered), cut to the
//   screen the window is on, blurred (made small, then as big as the screen
//   again) and darkened as Hyprland's blur darkens (to 75%), as a JPEG: once,
//   and again when the wallpaper or the screen changes. A video wallpaper:
//   none (nothing to copy).
// - where the window is on that screen (Hyprland's clients and monitors), in
//   the page's pixels: again on each of Hyprland's events that can move it
//   (a window opened or closed, moved, floated, made full screen, another
//   workspace or screen, a reload) and when the window's size changes.
// Told to the page as window.amarchyDeskWall {src, w, h} and
// window.amarchyDeskAt {x, y}, then uiBackdropSoon(); again when a page loads.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use tauri::{AppHandle, Manager};

/// Where the window is on its screen, and the screen's size (logical pixels).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct At {
    pub x: f64,
    pub y: f64,
    pub screen_w: f64,
    pub screen_h: f64,
}

/// The blurred wallpaper, as made for a screen of a size.
#[derive(Clone, Debug, PartialEq)]
struct Wall {
    /// The wallpaper file and when it last changed: made again when it does.
    from: (PathBuf, Option<std::time::SystemTime>),
    size: (u32, u32),
    src: String,
}

struct Now {
    at: Option<At>,
    wall: Option<Wall>,
    /// Said once: why there's none.
    none_said: bool,
}

static NOW: Mutex<Now> = Mutex::new(Now { at: None, wall: None, none_said: false });
static ASKED: AtomicBool = AtomicBool::new(false);

/// How small the wallpaper is made before it's made big again: its blur.
const BLUR: f64 = 10.0;
/// How dark the frost is (Hyprland's blur brightness on Omarchy: 0.75).
const DARKEN: f64 = 0.75;
/// The biggest the image is made (a big screen's frost is blurry anyway).
const MOST: f64 = 1920.0;

/// Where the window is on its screen, from Hyprland: its client (by this
/// process) and its monitor.
pub fn at() -> Option<At> {
    let clients: serde_json::Value = serde_json::from_str(&crate::glass::hypr_ask("j/clients")?).ok()?;
    let pid = std::process::id() as u64;
    let me = clients.as_array()?.iter().find(|c| c.get("pid").and_then(|p| p.as_u64()) == Some(pid) && c.get("mapped").and_then(|m| m.as_bool()) != Some(false))?;
    let pos = me.get("at")?.as_array()?;
    let (x, y) = (pos.first()?.as_f64()?, pos.get(1)?.as_f64()?);
    let mon = me.get("monitor")?.as_i64()?;
    let monitors: serde_json::Value = serde_json::from_str(&crate::glass::hypr_ask("j/monitors")?).ok()?;
    let m = monitors.as_array()?.iter().find(|m| m.get("id").and_then(|i| i.as_i64()) == Some(mon))?;
    let scale = m.get("scale").and_then(|s| s.as_f64()).filter(|s| *s > 0.0).unwrap_or(1.0);
    let (mut w, mut h) = (m.get("width")?.as_f64()? / scale, m.get("height")?.as_f64()? / scale);
    if m.get("transform").and_then(|t| t.as_i64()).is_some_and(|t| t % 2 == 1) {
        std::mem::swap(&mut w, &mut h);
    }
    let (mx, my) = (m.get("x")?.as_f64()?, m.get("y")?.as_f64()?);
    Some(At { x: x - mx, y: y - my, screen_w: w.round(), screen_h: h.round() })
}

/// The wallpaper Omarchy shows now: its file, and when it changed.
fn wallpaper() -> Option<(PathBuf, Option<std::time::SystemTime>)> {
    let home = std::env::var_os("HOME").map(PathBuf::from)?;
    let link = home.join(".local/state/omarchy/current/background");
    let file = std::fs::canonicalize(link).ok()?;
    let changed = std::fs::metadata(&file).and_then(|m| m.modified()).ok();
    Some((file, changed))
}

/// Where a picture of size (iw, ih) is cut to cover a screen (sw, sh),
/// centered, as Omarchy's shell draws it: (x, y, w, h) in the picture.
pub fn cover(iw: f64, ih: f64, sw: f64, sh: f64) -> (f64, f64, f64, f64) {
    let k = (sw / iw).max(sh / ih);
    let (w, h) = ((sw / k).min(iw), (sh / k).min(ih));
    ((iw - w) / 2.0, (ih - h) / 2.0, w, h)
}

/// The image's size for a screen: the screen's, at most MOST wide or tall.
pub fn image_size(sw: f64, sh: f64) -> (u32, u32) {
    let k = (MOST / sw.max(sh)).min(1.0);
    ((sw * k).round().max(1.0) as u32, (sh * k).round().max(1.0) as u32)
}

/// The wallpaper cut to the screen, blurred and darkened: a JPEG, as a data: URL.
#[cfg(target_os = "linux")]
fn make(file: &std::path::Path, sw: f64, sh: f64) -> Result<String, String> {
    use gtk::gdk_pixbuf::{InterpType, Pixbuf};
    let pic = Pixbuf::from_file(file).map_err(|e| e.to_string())?;
    let (iw, ih) = (f64::from(pic.width()), f64::from(pic.height()));
    let (x, y, w, h) = cover(iw, ih, sw, sh);
    let cut = pic.new_subpixbuf(x as i32, y as i32, (w as i32).max(1), (h as i32).max(1));
    let (ow, oh) = image_size(sw, sh);
    // Small (each pixel the mean of those it covers), then big again in two
    // steps (smoother than one): blurred.
    let (tw, th) = (((f64::from(ow)) / BLUR).round().max(2.0) as i32, ((f64::from(oh)) / BLUR).round().max(2.0) as i32);
    let small = cut.scale_simple(tw, th, InterpType::Tiles).ok_or("couldn't make it small")?;
    let mid = small.scale_simple(tw * 3, th * 3, InterpType::Bilinear).ok_or("couldn't make it bigger")?;
    let big = mid.scale_simple(ow as i32, oh as i32, InterpType::Bilinear).ok_or("couldn't make it big")?;
    let big = big.copy().ok_or("couldn't copy it")?;
    // Darkened, as Hyprland's blur darkens what's behind.
    let channels = big.n_channels() as usize;
    let (stride, rows, width) = (big.rowstride() as usize, big.height() as usize, big.width() as usize);
    // SAFETY: big is our own copy, not shared; the bytes written are its pixels'.
    let px = unsafe { big.pixels() };
    for r in 0..rows {
        for c in 0..width {
            let i = r * stride + c * channels;
            for k in 0..3 {
                if let Some(v) = px.get_mut(i + k) {
                    *v = (f64::from(*v) * DARKEN).round() as u8;
                }
            }
        }
    }
    let jpeg = big.save_to_bufferv("jpeg", &[("quality", "80")]).map_err(|e| e.to_string())?;
    Ok(format!("data:image/jpeg;base64,{}", gtk::glib::base64_encode(&jpeg)))
}

#[cfg(not(target_os = "linux"))]
fn make(_file: &std::path::Path, _sw: f64, _sh: f64) -> Result<String, String> {
    Err("only on Linux".into())
}

/// The page told where the window is, and the wallpaper (when it's new to
/// it, or all of it again: a page that loaded).
fn tell(app: &AppHandle, at: Option<At>, wall: Option<&Wall>) {
    let Some(w) = app.get_webview_window("main") else { return };
    let mut js = String::new();
    if let Some(wall) = wall {
        js.push_str(&format!(
            "window.amarchyDeskWall = Object.freeze({{ src: {}, w: {}, h: {} }});",
            serde_json::to_string(&wall.src).unwrap_or_default(),
            wall.size.0,
            wall.size.1
        ));
    }
    if let Some(a) = at {
        js.push_str(&format!(
            "window.amarchyDeskAt = Object.freeze({{ x: {}, y: {}, w: {}, h: {} }});",
            a.x, a.y, a.screen_w, a.screen_h
        ));
    }
    if js.is_empty() {
        return;
    }
    js.push_str("if (typeof uiBackdropSoon === 'function') uiBackdropSoon();");
    let _ = w.eval(&js);
}

/// Looked at again: where the window is, the wallpaper; the page told what
/// changed (all of it when again is true: a page that loaded).
pub fn check(app: &AppHandle, again: bool) {
    let at = at();
    let paper = wallpaper();
    let mut now = NOW.lock().unwrap();
    let mut wall_new = None;
    if let (Some(a), Some(from)) = (at, paper.clone()) {
        let size = image_size(a.screen_w, a.screen_h);
        let same = now.wall.as_ref().is_some_and(|w| w.from == from && w.size == size);
        if !same {
            match make(&from.0, a.screen_w, a.screen_h) {
                Ok(src) => {
                    log::info!("backdrop: the wallpaper ({}) blurred for the page's boxes, {}x{}", from.0.display(), size.0, size.1);
                    let w = Wall { from, size, src };
                    now.wall = Some(w.clone());
                    wall_new = Some(w);
                }
                Err(e) => {
                    if !now.none_said {
                        log::info!("backdrop: the wallpaper ({}) can't be copied ({e}): its boxes not frosted", from.0.display());
                        now.none_said = true;
                    }
                }
            }
        }
    } else if !now.none_said {
        log::info!(
            "backdrop: {}: its boxes not frosted",
            if paper.is_none() { "no Omarchy wallpaper found" } else { "Hyprland didn't say where the window is" }
        );
        now.none_said = true;
    }
    let at_new = at.filter(|a| again || now.at != Some(*a));
    now.at = at.or(now.at);
    let wall = if again { now.wall.clone() } else { wall_new };
    drop(now);
    tell(app, at_new, wall.as_ref());
}

/// Looked at again soon (a burst of Hyprland's events is one look), and once
/// more after a window's move has settled.
pub fn soon(app: &AppHandle) {
    if ASKED.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(60));
        ASKED.store(false, Ordering::SeqCst);
        check(&app, false);
        std::thread::sleep(std::time::Duration::from_millis(500));
        check(&app, false);
    });
}

/// Which of Hyprland's events can move the window or change the screen.
pub fn moves(event: &str) -> bool {
    let name = event.split(">>").next().unwrap_or("");
    matches!(
        name,
        "openwindow" | "closewindow" | "movewindow" | "movewindowv2" | "changefloatingmode" | "fullscreen" | "workspace" | "workspacev2"
            | "moveworkspace" | "moveworkspacev2" | "focusedmon" | "focusedmonv2" | "monitoradded" | "monitoraddedv2" | "monitorremoved"
            | "monitorremovedv2" | "configreloaded" | "minimized" | "togglegroup" | "moveintogroup" | "moveoutofgroup" | "activespecial"
            | "activespecialv2" | "pin"
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn covers() {
        // A wide picture on a 16:10 screen: its sides cut off, centered.
        let (x, y, w, h) = cover(3840.0, 1600.0, 2560.0, 1600.0);
        assert_eq!((x.round(), y, w.round(), h), (640.0, 0.0, 2560.0, 1600.0));
        // A tall one: top and bottom cut.
        let (x, y, w, h) = cover(1000.0, 2000.0, 1280.0, 800.0);
        assert_eq!((x, y.round(), w, h.round()), (0.0, 688.0, 1000.0, 625.0));
        assert_eq!(image_size(1280.0, 800.0), (1280, 800));
        assert_eq!(image_size(3840.0, 2160.0), (1920, 1080));
        assert!(moves("openwindow>>a,1,b,c") && moves("configreloaded>>") && !moves("windowtitle>>a") && !moves("activewindow>>a,b"));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn blurs() {
        use gtk::gdk_pixbuf::{Colorspace, Pixbuf};
        let dir = std::env::temp_dir().join(format!("amarchy-backdrop-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        // A striped picture, 3:2: sharp lines, as a busy wallpaper.
        let pic = Pixbuf::new(Colorspace::Rgb, false, 8, 1200, 800).unwrap();
        pic.fill(0x202020ff);
        for x in (0..1200).step_by(40) {
            pic.new_subpixbuf(x, 0, 4, 800).fill(0xffffffff);
        }
        let file = dir.join("wall.png");
        pic.savev(&file, "png", &[]).unwrap();
        let src = make(&file, 1280.0, 800.0).unwrap();
        assert!(src.starts_with("data:image/jpeg;base64,"), "{}", &src[..40]);
        let bytes = gtk::glib::base64_decode(&src["data:image/jpeg;base64,".len()..]);
        let out = dir.join("out.jpg");
        std::fs::write(&out, &bytes).unwrap();
        let got = Pixbuf::from_file(&out).unwrap();
        assert_eq!((got.width(), got.height()), (1280, 800));
        // Blurred: no pixel row has the stripes' full contrast left; darkened too.
        let px = got.read_pixel_bytes();
        let row: Vec<u8> = (0..1280usize).map(|c| px[400 * got.rowstride() as usize + c * got.n_channels() as usize]).collect();
        let (lo, hi) = (*row.iter().min().unwrap(), *row.iter().max().unwrap());
        assert!(hi < 200 && hi - lo < 120, "still sharp: {lo}..{hi}");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
