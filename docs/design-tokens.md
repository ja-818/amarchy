# Design tokens

Everything the app draws (app/app.css, app/desk.css, and the colors the
scripts read) styles against these CSS custom properties, never a color,
corner or font of its own. A theme is a set of values for them: today every
theme is a terminal palette mapped onto them; an app theme (see
[plan-chat-app.md](plan-chat-app.md), section 3) will set them directly.

They come in two tiers, both on `:root`:

- **Base tokens**: what a theme gives. app.css holds Tokyo Night's as the
  default; `/theme.css` puts the worn theme's over them. For one of amarchy's
  themes (themes/, Omarchy's palettes) `app_look_vars` in bin/amarchy maps the
  palette onto them, with the Omarchy shell's choices for menus, popups and
  controls. A theme of your own (app/custom/&lt;key&gt;/theme.json, as `amarchy
  migrate` keeps a desktop's look) stores them as they are; one saved with the
  names from before these tokens is read through `look_tokens`.
- **Role tokens**: what one part of the app wears (a bubble, code, a popup's
  corners). app.css makes each from base tokens, so a palette needs only the
  base ones, and an app theme may set any role token too (theme.css comes
  after app.css, so its value wins).

Set tokens on `:root` only: a role token takes its base token's value there,
so overriding a base token on an inner element doesn't reach the roles made
from it.

## Base tokens

| Token | What it is | From a terminal palette |
| --- | --- | --- |
| `--surface` | The theme's background: under the wallpaper, menus, sheets, popups | `background` (the shell's `menu.background`) |
| `--surface-sunken` | A darker shade of it | `dark_background` |
| `--surface-raised` | A lighter shade of it | `lighter_background` |
| `--scrim` | The shade behind a sheet or menu card | `background` at 50% |
| `--ground-alpha` | The most of the wallpaper the page's ground covers (`--surface-glass`, `--pane-bg`): 1, as solid as each is made; a light theme's thinner, as a pale ground over a picture at 88% reads as fog, not glass. The cards keep their own (`--box-alpha`) | 1; a light theme's 0.46 (theme.css, `GROUND_LIGHT` in bin/amarchy), unless the theme sets it |
| `--float-box` | Whether words with nothing behind them get a box of their own on that thin ground (ui.css `--float-*`: a list's heading, the tab not on, Claude's words outside a card…) | 0; a light theme's 1 (theme.css), unless the theme sets it |
| `--ground-thin` | Whether the ground lets the wallpaper (or the desktop) through here: `--float-box` applies only then | 1; 0 in the desktop app's solid window on Omarchy (app.css), 1 again in its Transparent and Glassy modes |
| `--text` | Text | `foreground` (`menu.text`) |
| `--text-muted` | Secondary text: meta lines, hints, placeholders | `foreground` dimmed as Qt's `darker(140)`, eased off until it has 5:1 on the surface (WCAG AA, with a margin) |
| `--text-selection` | Behind text you select | `selection` |
| `--accent` | The theme's accent as it is, as the Omarchy shell paints it: what fills, outlines or marks (a button, the focus ring, a dot, an edge, what's in use) | `accent` |
| `--accent-text` | The accent as text on the surfaces: titles, links, status words | `accent` darkened (or on a dark theme lightened) in OKLCH, its hue kept, until it has 4.5:1 on the surface and its raised and sunken shades (`readable`); `accent` itself when it has that already. A theme that doesn't give it wears `--accent` |
| `--on-accent` | Text on an accent fill (the primary button, the on segment, the mic while it listens, "New") | `background` or `foreground`, whichever reads better on `accent`, pushed further from it (hue kept) when neither has 4.5:1. A theme that doesn't give it wears `--surface` |
| `--border-faint` | Hairlines: under a bar, around code | `foreground` at 12% |
| `--border` | Rules: between groups, in tables | `foreground` at 20% |
| `--border-menu` | A menu's border | `menu.border` (the active border's foreground) |
| `--border-popup` | A popup's border: a color or a gradient | Hyprland's `active-border` |
| `--border-popup-solid` | The same as one color (where a gradient can't go) | its first color |
| `--selected-bg` / `--selected-text` / `--selected-border` | What's under the cursor: a row, a menu's item, a question's option | `menu.selected-*` (foreground at 8%, accent, foreground at 25%) |
| `--control-bg` / `--control-border` | A button or field at rest | `foreground` at 4% / 40% |
| `--control-hover` / `--control-selected` / `--control-pressed` | Hovered, on, pressed | `foreground` at 8% / 18% / 22% |
| `--radius` | Corners | the theme's `rounding` (0: square) |
| `--red` `--yellow` `--green` `--blue` `--magenta` `--cyan` `--orange` | The theme's hues, for what needs a color by name | the same names, made readable on the surfaces as `--accent-text` is (hue kept) |
| `--font` | The font picked in the app | Settings, Look (not the theme) |

`color-scheme` (light or dark) comes with them, from the palette's `mode` or
its background's lightness.

## Role tokens

The components' own (a card's border, a pill's corners, a button's fill) are
in `app/ui.css`: see [components.md](components.md).

| Token | Made from | Used for |
| --- | --- | --- |
| `--surface-glass` | `--surface` at 88% (at most `--ground-alpha`: a light theme's 46%) | The app over your wallpaper, edge to edge |
| `--on-hue` | `--surface` | Text on a fill of a hue (the tick on `--success`, the count on `--danger`): each hue is readable on the surface, so the surface reads on it |
| `--link` | `--accent-text` | Links, actions in words (`[ browse ]`) |
| `--focus-ring` | `--accent` | The keyboard's focus outline |
| `--danger` `--warning` `--success` `--info` | red, yellow, green, blue | Errors, closing, a tool that failed or worked |
| `--bubble-user-bg` / `--bubble-user-text` / `--bubble-user-edge` / `--bubble-user-mark` | `--selected-bg`, `--text`, `--accent`, `--text-muted` | What you said: its band, text, left edge and `>` |
| `--claude-mark` | `--text` | Claude's `●` |
| `--code-text` | `--accent-text` | `inline code` |
| `--code-bg` / `--code-border` | `--control-bg`, `--border-faint` | A code block |
| `--diff-add` / `--diff-del` | green, red | Added and removed lines (for B2) |
| `--diff-add-bg` / `--diff-del-bg` | green, red at 15% | Their background, as Claude Code's |
| `--diff-add-text` / `--diff-del-text` | `--text`, `--text-muted` | Their text: a removed line dimmed (and struck through), so it reads as gone even where red is green (Hackerman) |
| `--bubble-user-border` | `--bubble-user-edge` at 40% | Your bubble's outline in the chat |
| `--chat-them-bg` / `--chat-them-text` / `--chat-them-border` | the box (`--box-bg`), `--text`, the box's rule | Your assistant's or an agent's bubbles (its chat, a messaging app's) |
| `--chat-you-bg` / `--chat-you-text` / `--chat-you-border` | `--accent` at 24% on `--surface`, `--text`, `--accent` at 45% | Yours there |
| `--chat-bubble-radius` | `--radius-bubble` | Their corners: square as the app's, unless a theme rounds them (and the day's mark, the quiet lines) |
| `--chat-stamp` / `--chat-read` | `--text-muted`, `--accent-text` | A message's time; your ticks once its Claude has it |
| `--chat-day-bg` | `--surface` at 90% | The day between messages, the quiet lines in the middle (steps, what a script sent) |
| `--unread-bg` / `--unread-text` | `--accent`, `--on-accent` | How many messages you haven't read (a round count), and a row's time while there are some |
| `--step-icon` | `--text-muted` | The icon of one of Claude's steps |
| `--ask-bg` / `--ask-border` | `--surface`, `--accent` | A card in the chat's dock: Claude's question, a permission, a plan |
| `--primary-bg` / `--primary-text` | `--accent`, `--on-accent` | The button that does what a card is for (Allow, Approve), and Send |
| `--radius-control` | `--radius` | Buttons, fields, the search |
| `--radius-card` | `--radius` | Popups (sheets, menus, toasts, the picker) and tiles (the bar you type in, Claude's question) |
| `--radius-item` | `--radius` | Rows, menu items, options, code blocks, theme cards |
| `--radius-bubble` | `--radius` | What you said |
| `--shadow-popup` / `--shadow-card` | `none` | A popup's shadow, a tile's |
| `--popup-border-width` | `2px` | A popup's border |
| `--tile-border` / `--tile-width` | `--control-border`, `2px` | A tile's border |
| `--font-ui` | `--font` | The app's text |
| `--font-code` | `--font` | Code and the terminals |

## One box

Whatever floats on the page is one box (ui.css `--box-*`): a message
bubble (yours and an agent's, in agents' chats and projects' alike), a card,
a reply's briefing, sections, blocks and code, the box you write in, every
button, tab and menu row. `--box-bg` (the surface at 88%, `--box-alpha`) and its states
(`--box-hover`, `--box-on`, `--box-pressed`: the text over it; what's lit, under
the pointer or the keys, isn't filled with them but ringed: `--lit-border`,
`--lit-on-border`), `--box-border`,
and for what you said `--box-you-bg` and `--box-you-border` (the accent in
it). The role and component tokens take their grounds from these
(`--chat-them-bg`, `--bubble-user-bg`, `--code-bg`, `--ask-bg`, `--card-bg`,
`--button-bg`, `--composer-bg`...), and no rule paints a box with the base
`--control-*` tints any more: a change to the box is one change everywhere.

## Not colors: the type scale and layout

`--caption` `--body` `--title` `--display` `--icon-large` (font sizes; the
wide layout sets its own in `.desk-root`), `--gap`, and the safe areas `--top`
`--bottom`; `--chat-column`, the chat's readable column (760px unless a
layout sets it). The scripts set `--vvh`, `--vv-top`, `--screen-size`, the wide
layout's `--sidebar` and `--side` (the list's and the side panel's widths),
and the theme cards' `--card-bg` `--card-fg` `--dot` `--thumb`. The wide
layout's panes wear `--pane-bg` (`.desk-root`: `--surface` as see-through as
the terminals, `--term-alpha`, at most `--ground-alpha`) and `--head-height`
(their heads).

## The wallpaper

theme.css gives the look's wallpaper as `--wallpaper` (a phone's) and
`--wallpaper-wide` (a computer's), drawn behind it all (`body::before`), over
`--wallpaper-ground` (the color under it, and the page's own: `--surface`
unless set). In the desktop app's window on an Omarchy desktop
(`html.on-omarchy`), app.css paints what a terminal does there, whatever the
look: no wallpaper, and the ground, `--surface-glass` and `--pane-bg` the
terminal's background. Opaque: solid. Transparent (Omarchy's default),
see-through by itself, as a terminal with a see-through background: the
ground transparent, `--surface-glass` and `--pane-bg` the terminal's
background at `--backdrop-alpha` (0.8; a light theme's at most its
`--ground-alpha`, 0.46, the terminals' boxes still at 0.8), `--text` the terminal's foreground
(`--text-muted` it toward the background), Hyprland's fade over that when
Omarchy's transparency key asks it. Glassy (the window marks
`<html data-omarchy-windows="glassy">` and says how see-through the
terminals' backgrounds are, `--omarchy-glass`: `desktop/src/glass.rs`):
that alpha, a light theme's too (Omarchy's own number), the ground transparent.

## The terminals

The real terminals (xterm.js, desk.js) wear their own group, from the
palette's terminal colors: `--term-foreground`, `--term-background`,
`--term-cursor`, `--term-selection-foreground`,
`--term-selection-background`, `--term-0` … `--term-15`, with `--term-alpha`
(their opacity over the wallpaper), `--term-size` and `--term-pad`. Without
them a terminal falls back on `--text`, `--surface` and `--text-selection`.

## Adding a token

1. Base or role? If a palette can't say it, it's a role made from base tokens.
2. Base: give app.css Tokyo Night's value and `app_look_vars` its mapping
   (every theme then has it), and add it here.
3. Role: define it in app.css's role block from base tokens, so it looks the
   same as before until a theme sets it, and add it here.
4. Use it in the component. A component never uses a hue or a base token
   for a role that has its own token (a link is `--link`, not `--accent`).
   The accent as text (a title, a status word, an icon beside words) is
   `--accent-text`; `--accent` only fills, outlines or marks, and words on
   a fill of it are `--on-accent`.

`app_look_vars` for every theme in themes/ gives exactly the base tokens in
app.css, and Tokyo Night's values are app.css's defaults: keep it so.
