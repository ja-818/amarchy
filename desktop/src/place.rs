// Where the window is on Hyprland, kept across a start (a new build of the
// app's, a new build of this one's --restart, the tray's Reload): the one
// started again comes up on the workspace this one was on, and takes the keys
// only if this one had them. Hyprland is asked to start it (exec, with rules
// for its first window), so it never shows on the workspace you're on first,
// nor takes the keys from the window you're typing in (a terminal, mid-word).
// Hyprland 0.53+ with a Lua config (Omarchy 4: hl.dsp.exec_cmd), else the
// hyprlang form (exec [rules] command).

use crate::glass::hypr_ask;

#[derive(Debug, PartialEq)]
pub struct Place {
    /// Its workspace, as a rule names it: its number, or special:<name>.
    workspace: String,
    /// Whether it had the keys (Hyprland's active window).
    focused: bool,
}

/// What a start passes on of this one's environment (Hyprland starts it
/// with its own): where its files are, its session bus, amarchy's and
/// WebKit's settings. Not where its stderr went (it can't go through).
const KEPT: [&str; 7] = ["HOME", "PATH", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME", "DBUS_SESSION_BUS_ADDRESS"];

impl Place {
    /// This process's window (pid), as Hyprland has it; None when there's no
    /// Hyprland to ask, or no window of its shown.
    pub fn of(pid: u32) -> Option<Place> {
        let clients: serde_json::Value = serde_json::from_str(&hypr_ask("j/clients")?).ok()?;
        let active: Option<serde_json::Value> = hypr_ask("j/activewindow").and_then(|s| serde_json::from_str(&s).ok());
        Self::from(&clients, active.as_ref(), pid)
    }

    fn from(clients: &serde_json::Value, active: Option<&serde_json::Value>, pid: u32) -> Option<Place> {
        let c = clients.as_array()?.iter().find(|c| {
            c["pid"].as_u64() == Some(u64::from(pid)) && c["mapped"].as_bool() != Some(false) && c["hidden"].as_bool() != Some(true)
        })?;
        let ws = &c["workspace"];
        let (id, name) = (ws["id"].as_i64()?, ws["name"].as_str().unwrap_or(""));
        let workspace = match id {
            i if i > 0 => i.to_string(),
            _ if name.starts_with("special:") && name.len() > 8 && name[8..].chars().all(|ch| ch.is_alphanumeric() || "_-".contains(ch)) => name.to_string(),
            _ => return None,
        };
        let address = c["address"].as_str().filter(|a| !a.is_empty());
        let focused = address.is_some() && active.and_then(|a| a["address"].as_str()) == address;
        Some(Place { workspace, focused })
    }

    pub fn workspace(&self) -> &str {
        &self.workspace
    }

    pub fn focused(&self) -> bool {
        self.focused
    }

    /// Hyprland starts argv here (its first window on this workspace; the
    /// keys left where they are unless this one had them), with env on top
    /// of Hyprland's own. True when Hyprland said it did.
    pub fn start(&self, argv: &[String], env: &[(String, String)]) -> bool {
        let line = shell_line(argv, env);
        self.asks(&line).iter().any(|ask| hypr_ask(ask).is_some_and(|a| a.trim() == "ok"))
    }

    /// How to ask it: Lua's first (Hyprland 0.53+), then hyprlang's.
    fn asks(&self, line: &str) -> [String; 2] {
        let silent = if self.focused { "" } else { " silent" };
        let lua_focus = if self.focused { "" } else { ", no_initial_focus = true" };
        let old_focus = if self.focused { "" } else { ";noinitialfocus" };
        [
            format!("dispatch hl.dsp.exec_cmd({}, {{ workspace = {}{lua_focus} }})", lua_string(line), lua_string(&format!("{}{silent}", self.workspace))),
            format!("dispatch exec [workspace {}{silent}{old_focus}] {line}", self.workspace),
        ]
    }
}

/// This one's environment a start passes on (KEPT, and AMARCHY_* and
/// WEBKIT_* but where its stderr went).
pub fn env() -> Vec<(String, String)> {
    std::env::vars()
        .filter(|(k, _)| KEPT.contains(&k.as_str()) || ((k.starts_with("AMARCHY_") || k.starts_with("WEBKIT_")) && k != "AMARCHY_DESKTOP_STDERR"))
        .collect()
}

/// A command line a shell runs as given: env's assignments, then argv, each
/// word quoted.
fn shell_line(argv: &[String], env: &[(String, String)]) -> String {
    let quote = |s: &str| format!("'{}'", s.replace('\'', "'\\''"));
    let mut words: Vec<String> = Vec::new();
    if !env.is_empty() {
        words.push("env".into());
        words.extend(env.iter().filter(|(k, _)| k.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')).map(|(k, v)| quote(&format!("{k}={v}"))));
    }
    words.extend(argv.iter().map(|a| quote(a)));
    words.join(" ")
}

/// s as a Lua string, as it is: a long bracket no ']=*]' in it closes.
fn lua_string(s: &str) -> String {
    let mut level = 0;
    while s.contains(&format!("]{}]", "=".repeat(level))) {
        level += 1;
    }
    let eq = "=".repeat(level);
    format!("[{eq}[{s}]{eq}]")
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn clients() -> serde_json::Value {
        json!([
            { "address": "0xa1", "mapped": true, "hidden": false, "workspace": { "id": 1, "name": "1" }, "class": "com.mitchellh.ghostty", "pid": 10 },
            { "address": "0xb2", "mapped": true, "hidden": false, "workspace": { "id": 3, "name": "3" }, "class": "amarchy", "pid": 20 },
            { "address": "0xc3", "mapped": true, "hidden": false, "workspace": { "id": -98, "name": "special:magic" }, "class": "amarchy", "pid": 30 },
            { "address": "0xd4", "mapped": false, "hidden": false, "workspace": { "id": 2, "name": "2" }, "class": "amarchy", "pid": 40 }
        ])
    }

    #[test]
    fn its_window_and_whether_it_has_the_keys() {
        let active = json!({ "address": "0xa1" });
        assert_eq!(Place::from(&clients(), Some(&active), 20), Some(Place { workspace: "3".into(), focused: false }));
        let active = json!({ "address": "0xb2" });
        assert_eq!(Place::from(&clients(), Some(&active), 20), Some(Place { workspace: "3".into(), focused: true }));
        assert_eq!(Place::from(&clients(), None, 20), Some(Place { workspace: "3".into(), focused: false }));
        // A special workspace by its name; none shown, or none of its, nothing.
        assert_eq!(Place::from(&clients(), None, 30), Some(Place { workspace: "special:magic".into(), focused: false }));
        assert_eq!(Place::from(&clients(), None, 40), None);
        assert_eq!(Place::from(&clients(), None, 99), None);
        assert_eq!(Place::from(&json!({ "error": "no" }), None, 20), None);
    }

    #[test]
    fn asked_as_hyprland_takes_it() {
        let away = Place { workspace: "3".into(), focused: false };
        let [lua, old] = away.asks("'/bin/app' '--after' '7'");
        assert_eq!(lua, "dispatch hl.dsp.exec_cmd([['/bin/app' '--after' '7']], { workspace = [[3 silent]], no_initial_focus = true })");
        assert_eq!(old, "dispatch exec [workspace 3 silent;noinitialfocus] '/bin/app' '--after' '7'");
        let here = Place { workspace: "1".into(), focused: true };
        let [lua, old] = here.asks("x");
        assert_eq!(lua, "dispatch hl.dsp.exec_cmd([[x]], { workspace = [[1]] })");
        assert_eq!(old, "dispatch exec [workspace 1] x");
    }

    #[test]
    fn words_quoted_for_a_shell_and_lua() {
        let line = shell_line(&["/a b/app".into(), "--route".into(), "#/s/it's".into()], &[("HOME".into(), "/home/j".into()), ("BAD KEY".into(), "x".into())]);
        assert_eq!(line, "env 'HOME=/home/j' '/a b/app' '--route' '#/s/it'\\''s'");
        assert_eq!(shell_line(&["app".into()], &[]), "'app'");
        assert_eq!(lua_string("a]]b"), "[=[a]]b]=]");
        assert_eq!(lua_string("a]]b]=]c"), "[==[a]]b]=]c]==]");
    }
}
