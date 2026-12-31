// How the trackpad scrolls on an Omarchy desktop, told to the page: its swipe
// sideways (app/ui.js uiSwipe) is left to right for back, and a page only
// hears where it scrolls. With natural scrolling (natural_scroll) what's on
// the page goes with the fingers; without it, Omarchy's default, it goes the
// other way, and so would the swipe. And how fast (scroll_factor, Omarchy's
// 0.4): the same swipe is as long in the fingers whatever it is.
//
// Hyprland is asked (its own words: input:touchpad:...), and asked again as it
// reloads (glass.rs follows it) and as each page loads. Not there, or it
// doesn't say: nothing told, and back is where the content goes right, as
// in a browser.

use std::sync::Mutex;

use tauri::{AppHandle, Manager};

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Touchpad {
    pub natural: bool,
    /// scroll_factor: 1, as it comes.
    pub speed: f64,
}

/// Hyprland's answers (j/getoption): natural_scroll's, scroll_factor's.
fn read(natural: &str, speed: &str) -> Option<Touchpad> {
    let json = |s: &str| serde_json::from_str::<serde_json::Value>(s).ok();
    let n = json(natural)?;
    let natural = n.get("bool").and_then(|b| b.as_bool()).or_else(|| n.get("int").and_then(|i| i.as_i64()).map(|i| i != 0))?;
    let speed = json(speed).and_then(|v| v.get("float").and_then(|f| f.as_f64())).filter(|f| f.is_finite() && *f > 0.0);
    Some(Touchpad { natural, speed: speed.unwrap_or(1.0).clamp(0.05, 20.0) })
}

fn read_here() -> Option<Touchpad> {
    let ask = |what: &str| crate::glass::hypr_ask(&format!("j/getoption input:touchpad:{what}"));
    read(&ask("natural_scroll")?, &ask("scroll_factor").unwrap_or_default())
}

/// As the page was told (read the first time it's asked).
static NOW: Mutex<Option<Option<Touchpad>>> = Mutex::new(None);

pub fn now() -> Option<Touchpad> {
    *NOW.lock().unwrap().get_or_insert_with(read_here)
}

/// What the page is told: window.amarchyDesktopTouchpad, or nothing.
pub fn script() -> String {
    script_of(now())
}

fn script_of(t: Option<Touchpad>) -> String {
    match t {
        Some(t) => format!("window.amarchyDesktopTouchpad = Object.freeze({{ natural: {}, speed: {} }});", t.natural, t.speed),
        None => "delete window.amarchyDesktopTouchpad;".into(),
    }
}

/// Read again: changed, the page knows now, and every page it loads after.
pub fn check(app: &AppHandle) {
    let read = read_here();
    {
        let mut now = NOW.lock().unwrap();
        if *now == Some(read) {
            return;
        }
        *now = Some(read);
    }
    if let Some(t) = read {
        log::info!("the trackpad scrolls {} (its speed {}): a swipe left to right is back", if t.natural { "naturally" } else { "the traditional way" }, t.speed);
    }
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.eval(script_of(read));
        crate::platform::page_script(&w, crate::glass::script(&crate::glass::now()) + &script_of(read));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn answers() {
        // Hyprland's, before and since its options are booleans.
        let was = read(r#"{"option": "input:touchpad:natural_scroll", "int": 1, "set": true}"#, r#"{"option": "x", "float": 0.400000, "set": true}"#);
        assert_eq!(was, Some(Touchpad { natural: true, speed: 0.4 }));
        let is = read(r#"{"option": "input:touchpad:natural_scroll", "bool": false, "set": true}"#, r#"{"option": "x", "float": 1.0}"#);
        assert_eq!(is, Some(Touchpad { natural: false, speed: 1.0 }));
        assert_eq!(read(r#"{"int": 0}"#, "no such option"), Some(Touchpad { natural: false, speed: 1.0 }));
        assert_eq!(read("no such option", ""), None);
        assert_eq!(read(r#"{"int": 1}"#, r#"{"float": 0.0}"#).unwrap().speed, 1.0);
    }

    #[test]
    fn page() {
        assert_eq!(script_of(Some(Touchpad { natural: false, speed: 0.4 })), "window.amarchyDesktopTouchpad = Object.freeze({ natural: false, speed: 0.4 });");
        assert!(script_of(None).starts_with("delete "));
    }
}
