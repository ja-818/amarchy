// The window on an Omarchy desktop is what a terminal is there, in each of
// Omarchy's window modes (Appearance › Windows › Window Opacity; `omarchy
// hyprland window transparency`): its page paints the terminal's background
// (app.css, html.on-omarchy[data-omarchy-windows]), as see-through as the
// terminals' own background is in that mode, and Hyprland fades the window
// as it fades them (omarchy/hypr/amarchy.lua). This says the mode.
//
// - Opaque: solid (1); the window solid too.
// - Transparent, Omarchy's default: solid, as the terminals' backgrounds
//   (nothing said: app.css's); the window faded as theirs, a little.
// - Glassy: as see-through as Omarchy's terminals are then, the window
//   unfaded (its text solid). What Glassy
//   writes into the current theme's terminal files (Omarchy before November
//   2026: foot's alpha=0.65, Alacritty's opacity = 0.65), the terminal you
//   use first (xdg-terminals.list); else the fade Glassy's own rule gives
//   every window (Omarchy since: 0.75); else the theme's own terminal alpha;
//   else 0.75.
//
// Omarchy switches mode (or theme), then reloads Hyprland: the window hears
// it on Hyprland's event socket (configreloaded), reads it again and its page
// changes at once; a page that loads after wears it from its first paint
// (platform::page_script). Read again as each page loads too, should a
// reload have been missed (Hyprland's socket gone a moment).

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::{AppHandle, Manager};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mode {
    Opaque,
    Transparent,
    Glassy,
}

impl Mode {
    pub fn name(self) -> &'static str {
        match self {
            Mode::Opaque => "opaque",
            Mode::Transparent => "transparent",
            Mode::Glassy => "glassy",
        }
    }
}

/// Omarchy's window mode now, and how much of the window its panes cover.
#[derive(Clone, Debug, PartialEq)]
pub struct Glass {
    pub mode: Mode,
    /// 0.2 to 1, or None: solid, nothing said (Transparent).
    pub alpha: Option<f32>,
    /// Where it came from, for the log.
    pub from: String,
}

impl Glass {
    fn transparent() -> Glass {
        Glass { mode: Mode::Transparent, alpha: None, from: "Omarchy's default".into() }
    }

    /// What the log says of it.
    pub fn said(&self) -> String {
        match (self.mode, self.alpha) {
            (Mode::Opaque, _) => "Omarchy's windows are opaque: its panes solid".into(),
            (Mode::Glassy, Some(a)) => {
                format!("Omarchy's windows are glassy: its panes {}% see-through ({}), their text solid", pct(1.0 - a), self.from)
            }
            _ => "Omarchy's windows are transparent: its panes solid, as the terminals' backgrounds".into(),
        }
    }
}

/// Where Omarchy keeps what's read here.
pub struct Dirs {
    /// Its window modes' toggles (window-opaque.lua, window-glassy.lua).
    pub toggles: PathBuf,
    /// The current theme, as rendered (its terminals' files).
    pub theme: PathBuf,
    /// xdg-terminals.list's folder.
    pub config: PathBuf,
    /// The desktops XDG_CURRENT_DESKTOP names (lowercase): their own list first.
    pub desktops: Vec<String>,
}

impl Dirs {
    /// This desktop's, from the environment, as Omarchy's own scripts find them.
    pub fn here() -> Option<Dirs> {
        let var = |k: &str| std::env::var_os(k).filter(|s| !s.is_empty()).map(PathBuf::from);
        let home = var("HOME");
        let state = var("XDG_STATE_HOME").or_else(|| home.as_ref().map(|h| h.join(".local/state")))?;
        let config = var("XDG_CONFIG_HOME").or_else(|| home.as_ref().map(|h| h.join(".config")))?;
        // The current theme under $HOME, as Omarchy's scripts keep it; else
        // $XDG_STATE_HOME's (as platform::omarchy finds it).
        let theme = home
            .map(|h| h.join(".local/state/omarchy/current/theme"))
            .filter(|t| t.is_dir())
            .unwrap_or_else(|| state.join("omarchy/current/theme"));
        let desktops = std::env::var("XDG_CURRENT_DESKTOP")
            .unwrap_or_default()
            .split(':')
            .filter(|d| !d.is_empty())
            .map(|d| d.to_lowercase())
            .collect();
        Some(Dirs { toggles: state.join("omarchy/toggles/hypr"), theme, config, desktops })
    }
}

/// Omarchy's terminals: their desktop id (xdg-terminals.list), the file the
/// theme renders for them, and the key there that makes them see-through.
const TERMINALS: [(&str, &str, &str); 4] = [
    ("Alacritty.desktop", "alacritty.toml", "opacity"),
    ("foot.desktop", "foot.ini", "alpha"),
    ("com.mitchellh.ghostty.desktop", "ghostty.conf", "background-opacity"),
    ("kitty.desktop", "kitty.conf", "background_opacity"),
];

/// Glassy's fade, as Omarchy has it now (its rule for every window).
const GLASSY: f32 = 0.75;

/// Omarchy's window mode, read from its files.
pub fn read(d: &Dirs) -> Glass {
    // As omarchy-hyprland-window-transparency's current_mode: Opaque first.
    if d.toggles.join("window-opaque.lua").is_file() {
        return Glass { mode: Mode::Opaque, alpha: Some(1.0), from: "Opaque".into() };
    }
    let glassy = d.toggles.join("window-glassy.lua");
    if !glassy.is_file() {
        return Glass::transparent();
    }
    let at = |a: f32, from: String| Glass { mode: Mode::Glassy, alpha: Some(a.max(0.2)), from };
    let terminals = terminals(d);
    for (file, key) in &terminals {
        if let Some(a) = terminal_alpha(&d.theme.join(file), key, true) {
            return at(a, format!("as Glassy's {file}"));
        }
    }
    if let Some(a) = std::fs::read_to_string(&glassy).ok().and_then(|s| every_window(&s)) {
        return at(a, "as Glassy fades every window".into());
    }
    for (file, key) in &terminals {
        if let Some(a) = terminal_alpha(&d.theme.join(file), key, false) {
            return at(a, format!("as the theme's {file}"));
        }
    }
    at(GLASSY, "as Glassy's windows".into())
}

/// The terminals' files to read, the one you use first (Omarchy's
/// xdg-terminals.list, a desktop's own list before it).
fn terminals(d: &Dirs) -> Vec<(&'static str, &'static str)> {
    let lists = d.desktops.iter().map(|x| d.config.join(format!("{x}-xdg-terminals.list"))).chain([d.config.join("xdg-terminals.list")]);
    let first = lists.filter_map(|l| std::fs::read_to_string(l).ok()).find_map(|s| {
        s.lines()
            .map(str::trim)
            .filter(|l| !l.is_empty() && !l.starts_with('#'))
            .find_map(|l| TERMINALS.iter().position(|t| l.trim_start_matches(['+', '-']).starts_with(t.0)))
    });
    let mut order: Vec<usize> = (0..TERMINALS.len()).collect();
    if let Some(i) = first {
        order.retain(|&x| x != i);
        order.insert(0, i);
    }
    order.into_iter().map(|i| (TERMINALS[i].1, TERMINALS[i].2)).collect()
}

/// A terminal's see-through in its file (the last one set, as they read
/// them): only what Glassy wrote in (between its "# omarchy-glass" markers),
/// or anywhere. None when it sets none, or a solid one.
fn terminal_alpha(file: &Path, key: &str, glass_only: bool) -> Option<f32> {
    let text = std::fs::read_to_string(file).ok()?;
    let mut inside = false;
    let mut found = None;
    for line in text.lines().map(str::trim) {
        if line.starts_with("# omarchy-glass begin") {
            inside = true;
            continue;
        }
        if line.starts_with("# omarchy-glass end") {
            inside = false;
            continue;
        }
        if line.is_empty() || line.starts_with('#') || line.starts_with(';') || (glass_only && !inside) {
            continue;
        }
        let cut = line.find(|c: char| c == '=' || c.is_whitespace()).unwrap_or(line.len());
        if line[..cut].trim() != key {
            continue;
        }
        let value = line[cut..].trim_start_matches(|c: char| c == '=' || c.is_whitespace());
        let value = value.split(|c: char| c.is_whitespace() || c == '#').next().unwrap_or("").trim_matches(['"', '\'']);
        if let Ok(a) = value.parse::<f32>() {
            found = Some(a);
        }
    }
    found.filter(|a| a.is_finite() && *a > 0.0 && *a < 1.0)
}

/// The opacity Glassy's own rule gives every window (window-glassy.lua:
/// `o.window(".*", { opacity = "0.75 0.75" })`), its active one.
fn every_window(rule: &str) -> Option<f32> {
    rule.lines().map(str::trim).filter(|l| !l.starts_with("--")).find_map(|l| {
        let flat: String = l.chars().filter(|c| !c.is_whitespace()).collect();
        if !flat.starts_with("o.window(\".*\"") && !flat.starts_with("o.window('.*'") {
            return None;
        }
        let rest = &l[l.find("opacity")? + "opacity".len()..];
        let rest = rest.trim_start_matches(|c: char| c == '=' || c.is_whitespace() || c == '"' || c == '\'');
        let n: String = rest.chars().take_while(|c| c.is_ascii_digit() || *c == '.').collect();
        n.parse::<f32>().ok().filter(|a| a.is_finite() && *a > 0.0 && *a < 1.0)
    })
}

/// A share, in percent (no needless decimals).
fn pct(a: f32) -> String {
    let p = (a * 1000.0).round() / 10.0;
    if p.fract() == 0.0 { format!("{p:.0}") } else { format!("{p:.1}") }
}

/// What the page is told: <html data-omarchy-windows="glassy"
/// style="--omarchy-glass: 0.65">, and window.amarchyDesktopGlass (its
/// frost: whether the desktop blurs what the page says floats on it,
/// frost.rs). Before the page's own first element, as soon as there is one;
/// on a page already up, its whole window drawn again (app/ui.js uiWhole:
/// the see-through window's old frames) and what floats on it said again
/// for the new mode (uiFrostSoon).
pub fn script(g: &Glass) -> String {
    script_with(g, crate::frost::able())
}

fn script_with(g: &Glass, frost: bool) -> String {
    let alpha = g.alpha.map(|a| format!("{}", (a * 1000.0).round() / 1000.0)).unwrap_or_else(|| "null".into());
    format!(
        "(() => {{ const g = Object.freeze({{ mode: {:?}, alpha: {alpha}, frost: {frost} }}); window.amarchyDesktopGlass = g; \
           const on = () => {{ const r = document.documentElement; if (!r) return false; r.dataset.omarchyWindows = g.mode; \
             if (g.alpha === null) r.style.removeProperty('--omarchy-glass'); else r.style.setProperty('--omarchy-glass', String(g.alpha)); \
             return true; }}; \
           if (!on()) new MutationObserver((_, o) => {{ if (on()) o.disconnect(); }}).observe(document, {{ childList: true }}); \
           else {{ if (typeof uiWhole === 'function' && document.body) uiWhole(); if (typeof uiFrostSoon === 'function') uiFrostSoon(true); }} }})();",
        g.mode.name()
    )
}

/// The mode the window wears now (read the first time it's asked).
static NOW: Mutex<Option<Glass>> = Mutex::new(None);

fn read_here() -> Glass {
    Dirs::here().map(|d| read(&d)).unwrap_or_else(Glass::transparent)
}

pub fn now() -> Glass {
    NOW.lock().unwrap().get_or_insert_with(read_here).clone()
}

/// Omarchy's mode read again: changed, the window wears it now (its page,
/// and every page it loads after).
pub fn check(app: &AppHandle) {
    let read = read_here();
    {
        let mut now = NOW.lock().unwrap();
        if now.as_ref() == Some(&read) {
            return;
        }
        *now = Some(read.clone());
    }
    log::info!("{}", read.said());
    if let Some(w) = app.get_webview_window("main") {
        let js = script(&read);
        let _ = w.eval(&js);
        crate::platform::page_script(&w, js);
    }
}

/// Hyprland's reloads followed (Omarchy reloads it after it switches mode or
/// theme): its event socket, configreloaded. Hyprland not there (yet, or
/// gone): looked for again, a little later each time (up to a minute).
#[cfg(unix)]
pub fn follow(app: &AppHandle) {
    use std::io::{BufRead, BufReader};
    use std::os::unix::net::UnixStream;
    let app = app.clone();
    std::thread::spawn(move || {
        let mut wait = 2;
        loop {
            if let Some(stream) = hypr_socket(".socket2.sock").and_then(|p| UnixStream::connect(p).ok()) {
                wait = 2;
                check(&app); // (a change while it wasn't listening)
                crate::frost::hypr_check();
                for line in BufReader::new(stream).lines() {
                    let Ok(line) = line else { break };
                    // (What can move the window on its screen: the page's frost follows, backdrop.rs.)
                    if crate::backdrop::moves(&line) {
                        crate::backdrop::soon(&app);
                    }
                    if line.starts_with("configreloaded>>") {
                        check(&app);
                        // (Its blur, or a rule's no_blur on this window, changed with it.)
                        crate::frost::hypr_check();
                    }
                }
            }
            std::thread::sleep(std::time::Duration::from_secs(wait));
            wait = (wait * 2).min(60);
        }
    });
}

#[cfg(not(unix))]
pub fn follow(_app: &AppHandle) {}

/// One of Hyprland's sockets (.socket2.sock: its events; .socket.sock: what
/// it's asked): its instance's ($HYPRLAND_INSTANCE_SIGNATURE), else the one
/// that started last (an app started from a service has none).
#[cfg(unix)]
pub fn hypr_socket(name: &str) -> Option<PathBuf> {
    let run = std::env::var_os("XDG_RUNTIME_DIR")
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(format!("/run/user/{}", unsafe { libc::getuid() })));
    let hypr = run.join("hypr");
    if let Some(sig) = std::env::var_os("HYPRLAND_INSTANCE_SIGNATURE").filter(|s| !s.is_empty()) {
        let p = hypr.join(sig).join(name);
        if p.exists() {
            return Some(p);
        }
    }
    std::fs::read_dir(&hypr)
        .ok()?
        .flatten()
        .map(|e| e.path().join(name))
        .filter(|p| p.exists())
        .max_by_key(|p| p.metadata().and_then(|m| m.modified()).ok())
}

/// Hyprland asked something (hyprctl's words: "j/getoption ...", "j/getprop
/// ..."), its answer; None when it isn't there or doesn't answer in a second.
#[cfg(unix)]
pub fn hypr_ask(what: &str) -> Option<String> {
    use std::io::{Read, Write};
    let mut s = std::os::unix::net::UnixStream::connect(hypr_socket(".socket.sock")?).ok()?;
    let second = Some(std::time::Duration::from_secs(1));
    s.set_read_timeout(second).ok()?;
    s.set_write_timeout(second).ok()?;
    s.write_all(what.as_bytes()).ok()?;
    let mut out = String::new();
    s.take(1 << 20).read_to_string(&mut out).ok()?;
    Some(out)
}

#[cfg(not(unix))]
pub fn hypr_socket(_name: &str) -> Option<PathBuf> {
    None
}

#[cfg(not(unix))]
pub fn hypr_ask(_what: &str) -> Option<String> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dirs(root: &Path) -> Dirs {
        let d = Dirs {
            toggles: root.join("state/omarchy/toggles/hypr"),
            theme: root.join("state/omarchy/current/theme"),
            config: root.join("config"),
            desktops: vec!["hyprland".into()],
        };
        for p in [&d.toggles, &d.theme, &d.config] {
            std::fs::create_dir_all(p).unwrap();
        }
        d
    }

    fn root(name: &str) -> PathBuf {
        let r = std::env::temp_dir().join(format!("amarchy-glass-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&r);
        r
    }

    #[test]
    fn modes() {
        let r = root("modes");
        let d = dirs(&r);
        assert_eq!(read(&d), Glass::transparent());
        std::fs::write(d.toggles.join("window-opaque.lua"), "").unwrap();
        assert_eq!((read(&d).mode, read(&d).alpha), (Mode::Opaque, Some(1.0)));
        std::fs::remove_file(d.toggles.join("window-opaque.lua")).unwrap();
        // Omarchy now: Glassy fades every window; the terminals are solid.
        std::fs::write(
            d.toggles.join("window-glassy.lua"),
            "require(\"default.hypr.glass\")()\n-- o.window(\".*\", { opacity = \"0.5 0.5\" })\no.window(\".*\", { opacity = \"0.75 0.75\" })\n",
        )
        .unwrap();
        std::fs::write(d.theme.join("alacritty.toml"), "[window]\npadding.x = 14\n").unwrap();
        let g = read(&d);
        assert_eq!((g.mode, g.alpha, g.from.as_str()), (Mode::Glassy, Some(0.75), "as Glassy fades every window"));
        // Omarchy before November 2026: Glassy writes the terminals' see-through in.
        std::fs::write(d.toggles.join("window-glassy.lua"), "o.window(\"org\\\\.gnome\\\\.Nautilus\", { opacity = \"0.75 0.75\" })\n").unwrap();
        std::fs::write(d.theme.join("alacritty.toml"), "[window]\n# omarchy-glass begin\nopacity = 0.65\n# omarchy-glass end\npadding.x = 14\n").unwrap();
        std::fs::write(d.theme.join("foot.ini"), "[colors-dark]\n# omarchy-glass begin\nalpha=0.6\nblur=yes\n# omarchy-glass end\n").unwrap();
        assert_eq!(read(&d).alpha, Some(0.65));
        // The terminal you use first.
        std::fs::write(d.config.join("xdg-terminals.list"), "# Terminal emulator preference order\nfoot.desktop\nAlacritty.desktop\n").unwrap();
        assert_eq!((read(&d).alpha, read(&d).from.as_str()), (Some(0.6), "as Glassy's foot.ini"));
        std::fs::write(d.config.join("hyprland-xdg-terminals.list"), "Alacritty.desktop\n").unwrap();
        assert_eq!(read(&d).alpha, Some(0.65));
        // A theme's own (Glassy keeps it, writes none): that one.
        std::fs::remove_file(d.config.join("hyprland-xdg-terminals.list")).unwrap();
        std::fs::write(d.theme.join("foot.ini"), "[colors-dark]\nalpha=0.9\n").unwrap();
        std::fs::write(d.theme.join("alacritty.toml"), "[window]\nopacity = 0.8 # the theme's\n").unwrap();
        assert_eq!((read(&d).alpha, read(&d).from.as_str()), (Some(0.9), "as the theme's foot.ini"));
        // None anywhere: Glassy's windows.
        std::fs::write(d.theme.join("foot.ini"), "[colors-dark]\nalpha=1.0\n").unwrap();
        std::fs::write(d.theme.join("alacritty.toml"), "[window]\nopacity = 1\n").unwrap();
        assert_eq!(read(&d).alpha, Some(GLASSY));
        // Opaque comes first, as in Omarchy's own current_mode.
        std::fs::write(d.toggles.join("window-opaque.lua"), "").unwrap();
        assert_eq!(read(&d).mode, Mode::Opaque);
        let _ = std::fs::remove_dir_all(&r);
    }

    #[test]
    fn terminal_files() {
        let r = root("terminals");
        std::fs::create_dir_all(&r).unwrap();
        let f = r.join("kitty.conf");
        std::fs::write(&f, "background_opacity 0.7\n# omarchy-glass begin\nbackground_opacity   0.65\n# omarchy-glass end\n").unwrap();
        assert_eq!(terminal_alpha(&f, "background_opacity", true), Some(0.65));
        std::fs::write(&f, "background_opacity 0.7\n").unwrap();
        assert_eq!(terminal_alpha(&f, "background_opacity", true), None);
        assert_eq!(terminal_alpha(&f, "background_opacity", false), Some(0.7));
        let g = r.join("ghostty.conf");
        std::fs::write(&g, "background-opacity-cells = true\nbackground-opacity = \"0.5\"\n").unwrap();
        assert_eq!(terminal_alpha(&g, "background-opacity", false), Some(0.5));
        assert_eq!(terminal_alpha(&r.join("none"), "alpha", false), None);
        let _ = std::fs::remove_dir_all(&r);
    }

    #[test]
    fn page() {
        let g = Glass { mode: Mode::Glassy, alpha: Some(0.65), from: String::new() };
        let js = script_with(&g, true);
        assert!(js.contains("mode: \"glassy\", alpha: 0.65, frost: true }"), "{js}");
        assert!(js.contains("uiFrostSoon(true)"), "{js}");
        assert!(script_with(&Glass::transparent(), false).contains("mode: \"transparent\", alpha: null, frost: false }"));
        assert!(g.said().contains("35% see-through"), "{}", g.said());
        assert_eq!(pct(1.0 - 0.985), "1.5");
    }
}
