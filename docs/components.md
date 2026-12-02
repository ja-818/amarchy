# Components

amarchy is one app on the phone and on a computer: the same home (the board's
**Agents** beside its **Projects**: side by side where there's room, one under
the other on a phone), the same cards, words and actions; only the layout adapts
to the width. Everything is drawn from the components in `app/ui.js`, styled
by `app/ui.css`. A screen never writes its own markup or CSS for something a
component draws: it uses the component, or extends it so every screen gets
the change.

| Component | What it draws | Used by |
| --- | --- | --- |
| `uiCard({kind, hue, lead, chip, title, sub, pill, count, body, actions, open, id, unseen})` | One card for everything: a chat, a task, what a search found. Its head (project or who, name, pill), its body, its actions. The whole card opens it; a chat's card held down (a right click, the menu key) opens its menu. `unseen`: a chat that answered and you haven't opened since (by default its chat's own, whether it asks you something or not), lit (its ground washed in `--unseen`, a bar down its edge, a glow that breathes, its name bold). `sub` and `count`: a conversation's row, as a messaging app lists it (a line under its name, its pill over a `uiUnread` count at its end). | today.js (every card; `todayAgent`, your assistant's and your agents' rows), tasks.js (search results) |
| `uiUnread(n)` | How many messages you haven't read: a round count, filled (`--unread-*`), 99+ past 99; nothing for none. | a conversation's row |
| `uiChatTime(sec)` | When a message came, as a messaging app's list says it: its time today, Yesterday, its weekday this week, else its date. | a conversation's row |
| `uiPresence(s)` | What your assistant or an agent is up to, as you'd say it of someone: typing…, asks you something; else nothing (`{text, tone}`). | its row, its chat's bar |
| `avatar(s, cls)`, `isAgent(s)` | Your assistant's or an agent's picture, round: yours by its hash (`/picture/<hash>-192.png`, the 512 one for `big`), else amarchy's own for your assistant and an agent's initial on its project's color (`--ph`); `cls` its size, from the `--avatar-*` tokens: `small` (in a button), `head` (an open chat's bar), `list` (a conversation's row), `big` (an empty chat, the agent sheet); on any other card, the card's. `isAgent(s)`: your assistant or an agent, a chat that lives on (no Complete, no Stalled, no priority: on top). | cards' `lead`, an open chat's bar, the agent sheet, Settings → Agents |
| `uiPill(text, tone, {long, title})` | Where something stands: `ask`, `late`, `done`, `working`, `running` (these two spin), `accent`, `warn`, `quiet`, `new` (filled in `--unseen`, a dot beating in it: what you haven't seen). `long` cuts its words short with … where they don't fit. | every card's state |
| `uiMachine(s, {head})` | The machine a chat is on: its icon (`m-server`, `m-desktop`, `m-laptop`, `m-cloud`, `m-tower`, `m-mini`, the one picked for it) or its name (`machines_as`), its name as its label; on the right of its card (`uiCard`, before the pill; a task's: its agent's, `on`) and over its chat by its state (`uiChatHead`). Only with two or more machines. A machine that doesn't answer: its card dimmed (`machine-off`), its icon dimmed, its pill "Off", no buttons (it's read, not acted on); `uiMachineOff(s)` says why. | every chat's card and head, an agent's cards |
| `uiMovePill(s)`, `uiMoveNote(s, {dock})`, `uiMoving(s)` | A chat moving to another machine (`amarchy move`): its pill, "Moving to <label>…" (and nothing to do to it until it's there); a line on its card and in its box's place or over it: it moves once it's free (Cancel), or it didn't move and why (OK). `uiMoving(s)`: one moving now. Its look: `--move-color`, `--move-failed-color`. | every chat's card and head, an open chat's box |
| `uiMergedWords(merged)` | A chat's merge in words: "Merged ✓ 3:42 PM", "Merged ✓ ×3 · Fri 6:05 PM". | a merged chat's pill, its chat's strip |
| `uiButton(label, act, primary, cls)` | An action on a card or a section (`quiet`: words only; `complete`: Complete mission, its ✓, outlined like the rest). | cards, sections |
| `uiSection(kind, title, {count, fold, extra}, ...cards)` | A small head with a count and an action at its end, its cards; folded (kept as you left it) or not. Nothing in it: nothing drawn. | the home's Agents and Projects, each project's group, For later, search |
| `uiGroup(head, kids, {kind, hue, id})` | One card on top (`head`) and what's its under it (`kids`), indented, a rule of its color (`hue`) down their left joining them (`--group-*`). | an agent's row on the home, with the cards it needs you for and its missions |
| `uiFaces(cards, {label})` | A row of faces, each a card of its own (`uiCard` kind `face`: its picture over its name, `--avatar-face`, `--face-width`), wrapping where the row runs out. | the home's agents with nothing for you |
| `uiFolds(...folds)`, `uiFold(title, {open, toggle}, ...kids)` | What's long, folded under heads that each say their point, one box: a tap opens one (`toggle(open)` told; `fold.set(open)` opens or folds it). | A reply's sections |
| `uiBrief(rows, {lead})` | What something comes to (`lead`), then a few rows, label by label (`{label, value, tone}`): tone `you` lit, `none` quiet. | A reply's Briefing |
| `uiActions(items)` | What's yours to do, a line each (`{text, due, done}`), marked in the accent. | In a Briefing, an older reply's list of things to do |
| `uiTabs(items, on, pick, el, label, {scroll})` | One of a few, each with its count (what's your move there). `scroll`: one of many, in a row that scrolls sideways, the one that's on kept in view. | a board's columns on a phone, a new chat's projects |
| `uiFilter({label, count, on, title, act})` | Shows only some of what's there, on or off, its count in a badge; with nothing to show it can't be turned on. | Needs you |
| `uiSearch({placeholder, label, key, cls, input})` | The search box, the key that gets to it on a computer. | the board's search |
| `uiComposer({field, before, after, top, cls})`, `uiComposerButton(kind, label, content, act, extra)` | The box you write in and send from, as a messaging app's: the field (a textarea with its own keys) between the buttons before it (+) and after it (the mic, Send), and over them what goes with it (`top`: the pictures and files). Its buttons are round, a finger's size (`kind`: `attach`, `mic`, `send`, `stop`). | a chat's box (chat.js), a terminal's message line (terminal.js) |
| `uiGhost(field, {ask, said, on, key, wait, max})` | Gray text after what you've written in a box: what comes next (a suggestion), laid exactly over the field. Tab takes it all (and the next one is there at once), → at the end a word, a tap on it all; typing what it says eats it, anything else drops it. Never Esc (Claude's). `ask(text, signal)` fetches one, `said(id, outcome, took)` hears what became of it. | a chat's empty box: your answer to Claude's reply (chat.js, Settings → Suggestions) |
| `uiTool(icon, label, act, {title, cls, extra})` | A tool's icon in a bar's slot: no box until you point at it. | an open chat's Terminal, Changes, Details |
| `uiPreview(s, {head, show, hide, on, key})` | A chat's live preview (`amarchy preview`): opens it, starts it, or asks its Claude to start it again when nothing answers. With several: **Previews ▾**, a `uiDropdown` of them by name, each doing what its own button would. Over an open chat (`show`): shows it beside the chat instead (`uiPreviewBeside`: started, or its Claude asked, as the button says), lit while it is (`on`). | Over a chat, on its card |
| `PreviewPane({phone})` (preview.js) | A chat's preview beside it: its bar (which one, of several; Reload; Open in a tab) over its page in a sandboxed frame, or what stands for it (not running: Start it; starting; failed; nothing answering; a page that won't be framed, and why). Its pages stay loaded while you're elsewhere. | The side panel's Preview (desk.js), the phone's Chat \| Preview (app.js) |
| `uiAction(icon, label, act, {title, key, cls})` | A bar's one thing to do, outlined (its key beside its words; an icon alone on a phone). | New chat, Complete |
| `uiBrand(act)` | The Ⓐ: the Amarchy menu, as Omarchy's mark opens its own; its dot, an automation that failed. | the board's bar |
| `uiMenu(title, items)` | A menu: a keyboard's card on a computer (type to find, ↑ ↓ ↵), a sheet on the phone; items `{label, detail, icon, key, act, group, desk}`. | the Amarchy menu |
| `uiDropdown(anchor, items, {label, key})` | A few things to pick, under the button that opened it (over it with no room under), the same on the phone and the computer; items (or a function, drawn again by `uiDropdownRedraw()`) `{label, detail, icon, lead, bad, disabled, on, act}` (`on`: the one picked, lit and checked at its end; the keys start on it). A tap outside or Esc closes it and presses nothing else; ↑ ↓ ↵ from the keys. Its look: the `--dropdown-*` tokens. | Previews ▾, the project filter |
| `uiShot({src, label, alt, cls, shots, lazy})` | A picture's thumbnail, its label on it ("Image 1", as the words name it: `[Image #1]`); a tap opens it full screen with the others of its group (`shots()`). `uiShotLabel(b, label)` labels it again. | a message's pictures, the box's tray, a new chat's |
| `uiPhoto(shots, at)` | Pictures full screen on black (`[{src, label}]`): its label at the top, ✕ at the top right; ‹ ›, ← → or a swipe between several; ✕, Esc, a tap beside it or a swipe down closes it. | a tap on any thumbnail |
| `.ui-bar` | One bar, as Omarchy's: where you are on the left, what you look at in the middle, icons in slots of one size and one outlined action on the right. | the board's bar, an open chat's (both layouts) |
| `uiChatHead(s, {back, rename, complete, more, preview})` | Over an open chat: Back, its project and name (a tap renames it), where it stands, its menu, its preview (`preview: {show(p), hide(), on, key}`: shown beside the chat, lit while it is), an agent's **Board** (`uiBoardButton`: its boards, with how many wait on you), Complete. Your assistant's or an agent's: its picture and name with `uiPresence` under it (typing…), as a messaging app's head; no state box, no Complete. | an open chat (both layouts) |
| `uiPageHead({back, backLabel, lead, title, sub, extra})` | A page in the home's place: Back, its picture, what it is, a line under it, its actions. | an agent's board, open |
| `uiKanban(columns, on, pick, {id, label})` | A board's columns (`[{key, label, count, yours, kids}]`): side by side where there's room (each at least `--kanban-col-min`); narrow, the one that's on under the columns' tabs (`uiTabs`, a column of yours with its count in the badge), a swipe sideways to the next. The page is `--kanban-page-width` wide then. | an agent's board, open |
| `uiThread(items, {earlier})` | What was said and done on something, the latest last: yours on the right, tinted (`--thread-you-bg`), the other's on the left (`--thread-bg`), what was done a quiet line (and what was there before, folded). | a board's card |
| `uiScore({streak, today, goal, risk, cool, flash, title, act})` | Your score in a button (square, as every control): the streak's flame (dim and pulsing while it's at risk, cooled while chats are stalled), today's merges with a ring to your goal; `flash`, a moment's pill by it (a fast reply, a merge). A tap opens the rest. | the board's summary line |
| `uiProgress({label, value, max, note})` | Progress to something: its name, a bar, a note. | Your missions' rank |
| `uiSteps([{label, state, note, at}])` | Steps toward something, in order: each done (✓ and when), the one under way (it spins, its words under it), one that failed (✗, why), the ones to come (dim). | A cloud machine coming up (cloud.js) |
| `uiPick(items, {on, pick, label})` | One of a few, a row each: its words (a badge by them: Recommended), a line under them, what's at its end (a price); the one picked lit and checked. items `{key, label, detail, aside, badge, lead, dim, disabled}`. | Add a cloud machine: the provider, where, the size |
| `uiMoney(amount, currency)` | A price as people read it: €5.99, $48 (as bin/amarchy's `cloud_money`). | A cloud machine's price, wherever it shows |
| `uiStepper({label, value, min, max, show, set})` | A number to pick with − and +. | Your missions' daily goal |
| `uiBadges([{name, about, on, when}])` | Badges: the earned lit, the rest dim with how to earn them. | Your missions |
| `uiTiles([{n, label, on}])` | A few big numbers in one row, each its word under it (`on`: lit, a record). | Your missions |
| `uiChart([{n, label}])` | A few days' counts as bars, the last (today) lit. | Your missions |
| `uiSlides(slides, {key, label, start, done, shown, closed})` | Slides one at a time over everything (`[{kicker, title, art, body, features, extra, actions, burst}]`, each drawn as it comes; `features`: `[{art, title, text}]`, a few to a slide, a row each: its small picture, what it is in a line, what it does under it): a bar of segments on top (where you are; a tap goes there) and the ✕, Back · n of all · Next at the bottom (the last one's says `done`). → ← (Space, PageUp/Down), a swipe sideways or the buttons go along; Esc, ✕, the shade or a swipe down close it. A line's words take `**bold**` and `` `code` ``; `burst`: confetti as it comes; a uiScrollRow, or `.ui-slides-own-keys` on a part, takes its own arrows and swipes. | the tour (tour.js) |
| `uiPixels(rows, {scale, cls, label})`, `uiPixmap(w, h)` | Pixel art in the theme's own colors: rows of letters, one a pixel (`a` accent, `t` text, `m` muted, `k`/`s` the sunken and raised surfaces, `x` a rule, `r o y g c b p` the hues; a capital blinks), as crisp SVG squares; `cls` `bob` (`d1`–`d3` later), `flicker`. `uiPixmap` draws one with `line`, `box`, `frame`, `put`. | the tour's pictures |
| `uiScrollRow(row, {label})` | A row wider than its room, in a box with ‹ › beside it, outside the row and square as every control (each a page along, there only while there's more that way, its place kept so the row never moves; in a slide on a computer they sit in its margins); a mouse's wheel scrolls it sideways too, and the keys go along it as in any row of buttons. | the tour's themes |
| `uiBurst({bits, far})` | Confetti in the theme's hues, from the middle of its box (none with less motion asked for). | Mission complete, the tour's last slide |
| `uiFitField(field, {max, extra})` | A box you write in (a textarea) as tall as its words, up to `max` px: measured with what holds it kept at its height, so nothing around it moves meanwhile (else the conversation over a chat's box jumped up on each key of a long message in Safari). | a chat's box, a new chat's box |
| `uiSwap(box, nodes)`, `uiPatch(box, nodes)` | Drawing a box again without disturbing what's under a finger: `uiSwap` keeps all of it when nothing would change; `uiPatch` changes only the parts that differ, a part that differs only in which is on (its classes, `aria-pressed`) in place, so a tap already on it isn't lost to a redraw. | the queue over a chat's box, the Look sheet |

## Snappy

What you do is on screen the moment you do it, never after the server
answers: a message sent is in the conversation (or the queue) at once, a
card answered leaves the dock, a priority or a name is on its card
(`aheadOf` in app.js keeps it there over lists that don't say it yet), a new
chat's card says Starting…; refused, it goes back as it was and says why.
A card or button is lit the moment it's pressed (`--card-press-bg`,
`--button-press-bg`). A chat's stream is asked for as the finger lands on
its card, and a chat opened before is drawn from what was kept. The server
reads the list at once after anything a page does. `test/snappy.js` checks
all of it, in both layouts.

## Theming

Components style themselves only through the tokens at the top of
`app/ui.css`, made from the base tokens ([design-tokens.md](design-tokens.md)).
A theme can set any of them in its `vars`, and every screen changes at once:

| Token | What |
| --- | --- |
| `--card-bg`, `--card-border`, `--card-border-width`, `--card-radius` | A card's surface, its rule, its corners |
| `--card-hover-bg`, `--card-hover-border`, `--card-focus-bg`, `--card-focus-border`, `--card-press-bg` | A card under the pointer, under the keys, pressed |
| `--card-pad-x`, `--card-gap` | Inside a card, between cards |
| `--avatar-list`, `--avatar-card`, `--avatar-head`, `--avatar-inline`, `--avatar-big` | Your assistant's or an agent's picture (`avatar`): its row on the home (64px), any other card of its (40px), over its chat (40px), in a button (32px), over its empty chat and in its sheet (128px) |
| `--avatar-face`, `--face-width` | A quiet agent's face in the home's row of faces (`uiFaces`): its picture (48px) and how wide each face is (92px) |
| `--group-rule`, `--group-indent`, `--group-gap` | A group (`uiGroup`): the rule down its left, how far in what's under its head sits, and the gap between one group and the next |
| `--unseen`, `--unseen-wash` | A chat that answered and you haven't opened (an unseen card, the New pill): its color (the accent) and how much of it the card's ground has |
| `--pill-radius`, `--pill-border-width`, `--pill-border-mix` | A pill's corners and rule (square as the buttons: `--button-radius`) (how much of its tone the rule has) |
| `--machine-color`, `--machine-off-color`, `--machine-off-opacity`, `--machine-icon-size` | The machine a chat is on (`uiMachine`), its icon's size, and a card whose machine doesn't answer: dimmed this much |
| `--move-color`, `--move-failed-color` | A chat moving to another machine or waiting to (`uiMoveNote`), and the mark of one that didn't move |
| `--button-bg`, `--button-border`, `--button-hover-bg`, `--button-press-bg`, `--button-radius`, `--button-primary-bg`, `--button-primary-text` | A button at rest, hovered, pressed, the primary one |
| `--section-head`, `--section-head-yours` | A section's head, and Needs you's |
| `--fold-border`, `--fold-rule`, `--fold-radius`, `--fold-head`, `--fold-mark`, `--fold-hover-bg`, `--fold-press-bg` | Folds: the box, the line between two, a head, its mark, under the pointer or a finger |
| `--brief-bg`, `--brief-border`, `--brief-radius`, `--brief-head`, `--brief-label`, `--brief-you` | A briefing: its card, its head, a row's label, your move's |
| `--act-mark` | What's yours to do: a line's mark |
| `--tab-bg`, `--tab-border`, `--tab-on-bg`, `--tab-count-bg` | Tabs, the one that's on, a count |
| `--search-bg`, `--search-border` | The search box |
| `--composer-bg`, `--composer-border`, `--composer-border-width`, `--composer-radius`, `--composer-shadow`, `--composer-focus`, `--composer-send-bg`, `--composer-send-text`, `--composer-ghost` | The box you write in (a chat's, a terminal's message line): its ground, rule, corners, shadow, its rule while you write in it, Send, and a suggestion's gray text (uiGhost) |
| `--score-flame`, `--score-cool`, `--score-ring`, `--score-flash`, `--score-bg`, `--score-border`, `--score-radius` | Your score's flame (and cooled), its goal ring, a fast reply's flash, its button |
| `--badge-on` | An earned badge, and a badge's moment |
| `--tile-bg`, `--tile-border`, `--tile-on`, `--chart-bg`, `--chart-on` | Big numbers and bars, and the lit one |
| `--steps-done`, `--steps-now`, `--steps-failed`, `--steps-next`, `--steps-rule` | Steps (uiSteps): a done one's mark, the one under way, one that failed, the ones to come, the rule between |
| `--pick-bg`, `--pick-border`, `--pick-radius`, `--pick-on-bg`, `--pick-on-border`, `--pick-badge` | One of a few (uiPick): a row, the one picked, its badge |
| `--chart-1` … `--chart-8`, `--chart-single`, `--chart-grid`, `--chart-axis` | A chart block's series, in that order (validated together for color-blind readers; a light theme gets their light steps), one series' color, its gridlines and its zero line |
| `--dropdown-bg`, `--dropdown-border`, `--dropdown-border-width`, `--dropdown-radius`, `--dropdown-shadow`, `--dropdown-row-hover`, `--dropdown-row-on` | A dropdown (uiDropdown): its ground, its rule (a popup's, as the menu card's), its corners, its shadow, a row under the pointer and one the keys are on |
| `--chat-them-bg`, `--chat-them-text`, `--chat-them-border`, `--chat-you-bg`, `--chat-you-text`, `--chat-you-border`, `--chat-bubble-radius`, `--chat-stamp`, `--chat-read`, `--chat-day-bg` | Your assistant's and your agents' chats, a messaging app's (chat.css `.chat.bubbles`): its bubbles and yours, their corners (square as the app's: `--radius-bubble`), a message's time, your ticks once it has it, the day between them (and the quiet lines in the middle) |
| `--unread-bg`, `--unread-text` | How many you haven't read (uiUnread), and a row's time while there are some |
| `--xpost-bg`, `--xpost-text`, `--xpost-muted`, `--xpost-border`, `--xpost-link`, `--xpost-fill`, `--xpost-over`, `--xpost-radius`, `--xpost-font` | A post for X (the xpost block): X's own look, not the theme's (its dark one; a light theme gets X's light one): its ground, text, grey, lines, blue, what's behind a picture while it comes, what goes past 280, its corners and its font |
| `--control-h`, `--control-h-small` | One height for every control: a card's buttons, tabs, the search, tools, New chat, the buttons over a chat and in its side panel, the composer's menus (44px on a touch screen); words-only links in a section's head |
| `--page-width`, `--page-pad` | One column for every page: the board's bar and cards, an open chat's head, what was said and the box you type in, centered and lined up (`--chat-column` follows it) |
| `--home-page-width`, `--home-agents-width`, `--home-gap` | The home: as wide as Agents beside Projects take (1320px), how wide Agents is beside Projects (420px), the gap between them; under 1040px wide, one under the other |

## Keeping the phone and the computer together

`test/today-view.js` runs the board in both layouts and compares them: the
bar's parts, the tabs and their counts, and on each tab every section, card,
pill and button must be the same. Run it before every ship, and look at its
phone and wide screenshots side by side.
