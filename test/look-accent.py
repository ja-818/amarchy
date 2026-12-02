# A theme's accent and hues as the app wears them (app_look_vars), without a
# browser, for every theme in themes/ and for Kokirish Light (Julian's: gold
# on cream, its text forest green), Omarchy's palettes as they are:
# - --accent is the theme's accent as it is (as the Omarchy shell paints it),
#   for what fills, outlines or marks;
# - --accent-text is the same hue as text: itself when it reads (4.5:1 on
#   the surface and its raised and sunken shades), else darker on a light
#   theme, lighter on a dark one, its hue kept (Kokirish Light's gold was
#   once mixed toward its green text into olive);
# - --on-accent, words on a fill of it, reads on it (4.5:1);
# - the named hues read on every surface, their hue kept the same way;
# - a theme whose accent and hues already read wears them as they are.
#
#   python3 test/look-accent.py         exits 0 when every check passed

import importlib.machinery, importlib.util, math, os, sys
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import homes      # (test/homes.py: its home gone with it, however it ends)
home = homes.home("look-accent")
os.environ.update(HOME=home, XDG_STATE_HOME=home + "/state", XDG_CONFIG_HOME=home + "/config")
ROOT = Path(__file__).resolve().parent.parent
loader = importlib.machinery.SourceFileLoader("amarchy_under_test", str(ROOT / "bin/amarchy"))
am = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
loader.exec_module(am)

failed = []
def check(ok, what):
    print(f"  {'ok  ' if ok else 'FAIL'} {what}")
    if not ok:
        failed.append(what)

KOKIRISH_LIGHT = """mode = "light"
accent = "#d8a020"
background = "#f6eacf"
lighter_background = "#fbf3e1"
dark_background = "#efe0bf"
foreground = "#1f2a10"
"""
themes = {"kokirish-light": KOKIRISH_LIGHT}
for d in sorted((ROOT / "themes").iterdir()):
    if (d / "colors.toml").is_file():
        themes[d.name] = (d / "colors.toml").read_text()
P = am.parse_color


def hue_gap(a, b):
    """How far apart two colors' hues are, in degrees (OKLCH)."""
    return abs((math.degrees(am.oklch(a)[2] - am.oklch(b)[2]) + 540) % 360 - 180)


for name, text in themes.items():
    colors = am.theme_colors(text)
    v, mode = am.app_look_vars(colors, am.look_shell(colors, {}), 0)
    bg, fg = P(v["surface"]), P(v["text"])
    surfaces = [bg, P(v["surface-raised"]), P(v["surface-sunken"])]
    reads = lambda c: min(am.wcag_contrast(c, s) for s in surfaces)
    raw = P(colors.get("accent") or "#7aa2f7")
    accent, text_, on = P(v["accent"]), P(v["accent-text"]), P(v["on-accent"])
    print(f"{name} ({mode}): accent {v['accent']}, as text {v['accent-text']}, words on it {v['on-accent']}")
    check(accent[:3] == raw[:3], f"{name}: the accent is the theme's own ({v['accent']})")
    check(reads(text_) >= 4.5, f"{name}: as text it reads on every surface ({reads(text_):.2f}:1)")
    if reads(raw) >= 4.5:
        check(text_ == accent, f"{name}: it reads already, so as text it's the same ({v['accent-text']})")
    else:
        darker = am.oklch(text_)[0] < am.oklch(raw)[0]
        check(darker == (am.oklch(fg)[0] < am.oklch(raw)[0]), f"{name}: as text it moves toward the text's side ({v['accent-text']})")
        check(text_[:3] == fg[:3] or am.oklch(text_)[1] < 0.02 or hue_gap(text_, raw) < 6,
              f"{name}: its hue kept ({hue_gap(text_, raw):.1f}° off)")
    check(am.wcag_contrast(on, accent) >= 4.5, f"{name}: words on it read ({am.wcag_contrast(on, accent):.2f}:1)")
    for key in ("red", "yellow", "green", "blue", "magenta", "cyan", "orange"):
        if key not in colors:
            continue
        own, worn = P(colors[key]), P(v[key])
        check(reads(worn) >= 4.5, f"{name}: {key} reads on every surface ({v[key]}, {reads(worn):.2f}:1)")
        if reads(own) >= 4.5:
            check(worn[:3] == own[:3], f"{name}: {key} reads already, so it's its own ({v[key]})")
        else:
            check(worn[:3] == fg[:3] or am.oklch(worn)[1] < 0.02 or am.oklch(own)[1] < 0.02 or hue_gap(worn, own) < 6,
                  f"{name}: {key} keeps its hue ({colors[key]} → {v[key]}, {hue_gap(worn, own):.1f}° off)")

k = am.app_look_vars(am.theme_colors(KOKIRISH_LIGHT), am.look_shell(am.theme_colors(KOKIRISH_LIGHT), {}), 0)[0]
check(k["accent"] == "#d8a020" and k["on-accent"] == "#1f2a10",
      f"Kokirish Light: its gold fills, its green text on it ({k['accent']}, {k['on-accent']})")
check(hue_gap(P(k["accent-text"]), P("#d8a020")) < 3 and am.oklch(P(k["accent-text"]))[1] > 0.08,
      f"Kokirish Light: as text a darker gold, not olive ({k['accent-text']})")
t = am.app_look_vars(am.theme_colors((ROOT / "themes/tokyo-night/colors.toml").read_text()), {}, 0)[0]
css = (ROOT / "app/app.css").read_text()
check(all(f"--{n}: {t[n]};" in css for n in ("accent", "surface", "text")) and "--accent-text: var(--accent);" in css
      and "--on-accent: var(--surface);" in css and t["accent-text"] == t["accent"] and t["on-accent"] == t["surface"],
      "Tokyo Night's are app.css's own: the accent, as text the same, words on it the surface")

print(f"\n{len(failed)} check(s) failed" if failed else "\nall checks passed")
sys.exit(1 if failed else 0)
