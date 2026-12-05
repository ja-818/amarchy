# Plan: amarchy as a chat app

Status: **finished**. Phases A1 to D1 shipped (D1 shipped in the final-pass session).
Approved by Julian on 2026-10-22, with the decisions in [Decisions](#decisions)
(app themes postponed).

Goal: the amarchy web app looks and works like a polished everyday app, on the
phone and in Safari on a Mac, for someone who has never used a terminal. You
talk to Claude in a chat; questions, permissions and plans are buttons; tool
calls are short friendly lines you can open; the look comes from real app
themes (light and dark, normal fonts) as well as today's terminal palettes.
The terminal stays, one tap away, for the people and the moments that need it.

The plan has five parts: how Claude runs (the engine), the chat UI, themes,
where the terminal goes (plus a safe way to give a secret), and the phases.

---

## 1. How Claude runs: the engine

### Today

Each session's tmux window runs the interactive `claude` TUI
(`claude_argv`/`cmd_claude`). The app gets its data three ways:

- **The transcript** (`~/.claude/projects/<cwd>/<id>.jsonl`), read by
  `AppConversation` and turned into items by `app_items`. Good data, but only
  once a message is complete, and nothing about what's pending.
- **Screen scraping** of the tmux pane: `claude_dialog` finds permission
  prompts, AskUserQuestion and menus by regex on the drawn screen and answers
  them by sending keystrokes (`app_keys`); `claude_prompt` reads what's typed
  in the prompt box; `app_type` pastes messages in. This is fragile (a
  redesign of Claude Code's dialogs breaks it) and lossy (no option
  descriptions in full, no previews, no multi-select, no plan text).
- **Hooks** from `hook_settings`: SessionStart, UserPromptSubmit, PreToolUse,
  Notification, Stop, which only set the state (working / waiting / idle).

### The three options

**A. Claude Agent SDK** (TypeScript or Python package driving Claude Code).
**B. `claude -p --input-format stream-json --output-format stream-json`** as a
long-lived process per session, answered over the same control protocol the
SDKs use (`--permission-prompt-tool stdio`). The SDKs are a wrapper around
exactly this process and protocol.
**C. Keep the TUI**, and read hooks + transcript instead of the screen.

I tested B live against the installed Claude Code 2.1.309 on this machine
(small haiku runs). What I verified myself is marked ✅; what comes from
the docs only is marked 📄; what's still unknown is marked ❓.

| Need | A. Agent SDK | B. stream-json (own broker) | C. TUI + hooks |
| --- | --- | --- | --- |
| Messages, tool calls, results as JSON | ✅ same stream as B | ✅ `assistant`, `user`/`tool_result` (with `tool_use_result`: structured output, patches), `result` with cost and usage | transcript only, after the fact |
| Live text as it's written | 📄 `includePartialMessages` | ✅ `--include-partial-messages`: `stream_event` deltas that add up exactly to the final text (A1) | no |
| Permission requests | 📄 `canUseTool` | ✅ `control_request` `can_use_tool` with tool, input, a human `description`, and `permission_suggestions` ("always allow `touch made.txt`", "accept edits for the session") | scrape, or a `PermissionRequest` hook that blocks the turn until the app answers (600 s cap) |
| AskUserQuestion | 📄 via `canUseTool` | ✅ arrives as `can_use_tool` for `AskUserQuestion` with all questions, options, descriptions, `multiSelect` (previews 📄); answered with `updatedInput.answers` | scrape only (a hook sees the questions but can't answer) |
| Plan approval | same as B | ✅ `ExitPlanMode` arrives as `can_use_tool` with the plan's full markdown and its file; allow = approved | scrape |
| Interrupt (Stop) | 📄 `interrupt()` | ✅ `control_request` `interrupt` stops a turn at once while it writes, while a tool runs, and while a permission waits (that request is withdrawn with `control_cancel_request`); `cancel_queued` also drops what's queued (A1) | Esc key |
| Switch model / permission mode / effort | 📄 `setModel`, `setPermissionMode`, `applyFlagSettings` | ✅ `set_model` (and `/model`); ✅ `set_permission_mode` applies to the next tool call, no restart (A1) | `/model`, Shift+Tab keystrokes |
| Slash commands | 📄 skills and most commands | ✅ `/context`, `/compact` (emits `compact_boundary`), `/clear` (new session id) all work sent as a message; `initialize` returns every command with its description, every model, and the account | all, including terminal-only ones |
| Terminal-only commands (`/login`, `/config` menu, `/resume` picker, `/voice`, `/bg`, `/rewind` menu) | no | no | yes |
| Resume a TUI conversation | 📄 yes | ✅ a conversation made in the TUI resumed in stream-json and remembered its context | native |
| …and back (TUI resumes a stream-json one) | 📄 `--resume <id>` yes (`--continue` skips them) | ✅ TUI → `-p` → TUI on one conversation id and file, context kept both ways (A1) | native |
| Background tasks | 📄 | ✅ `background_tasks_changed`, `task_started`, `task_notification`; the process stays up while they run, and Claude takes a turn of its own when one ends (over the composer: one line, "4 helpers in the background · 12 min", that opens to name each and say for how long; the broker notes when it first saw each) | pane only |
| Subagents | 📄 `parent_tool_use_id` | ✅ the Agent tool's messages carry `parent_tool_use_id` (A1); `--forward-subagent-text` for their text 📄 | transcript sidechains |
| SendMessage / ListAgents between sessions | 📄 | ✅ listed by `ListAgents`, messages arrive as `<cross-session-message>` (echoed with `--replay-user-messages`) and an idle `-p` Claude takes a turn on them; replies work. But by default a message from a session in another permission class (bypass ↔ prompting) is **held**, and a `-p` host can't approve it, so it's dropped (`peer_message_hold`). The broker sets `crossSessionInbound: accept`; TUI sessions need it too for a broker's replies to reach them (A2) | works today |
| amarchy's hooks (`--settings`) | 📄 | ✅ SessionStart, PreToolUse, Stop fire; `--include-hook-events` mirrors them into the stream. Notification doesn't fire for permissions: not needed, the request itself arrives | works today |
| Images in a message | 📄 base64 image blocks | ✅ a base64 `image` block beside the text; Claude sees it, the transcript keeps it (A1) | clipboard shim (`amarchy-paste`) |
| Usage limits | same | ✅ `rate_limit_event`: five-hour and weekly utilization, reset times | statusline only |
| Login / cost | subscription login 📄 *works*, but see below | ✅ used Julian's **Claude Max** login (`apiKeySource: none`, account in `initialize`), no API key; with `ANTHROPIC_API_KEY` set, `-p` uses the key instead (A1), so the broker strips it | the subscription, as today |
| New dependency | yes: a package (and the TS one bundles its own CLI copy) | none: amarchy is stdlib-only Python, this is JSON lines on a pipe | none |
| Protocol stability | documented API | the SDK's wire protocol, not documented on its own; the open-source SDKs are the reference | Claude's screen layout: least stable |

**Login and terms.** `claude -p` with no `ANTHROPIC_API_KEY` uses the logged-in
subscription (verified). If `ANTHROPIC_API_KEY` is in the environment, `-p`
uses it instead and bills the API, so the broker must strip it from Claude's
environment (and the secrets flow below must never put it there). The Agent
SDK docs say third-party developers may not *offer* claude.ai login in their
products without approval. amarchy runs the official `claude` binary with
each user's own login on their own machine, which is ordinary Claude Code
use, as today with the TUI; option B keeps it that way better than A (no
SDK, no bundled CLI). If amarchy is ever offered to other people as a
product, revisit this with Anthropic. Usage limits for `-p` and the TUI are
the same plan limits (no documented difference).

### Decided: B, through a small broker per session

Going with **B** (Julian decided, 2026-10-22). It gives everything the UI needs as clean data (the questions,
permissions and plans as real requests, not pictures of them), keeps amarchy
dependency-free, and uses Julian's subscription. A would add a package and a
second copy of Claude Code for the same protocol; C can't answer questions
or interrupt without keystrokes, so the scraping would stay.

How it fits together:

```
tmux window "claude" of a session
  └─ amarchy agent <sid>          (the broker: new, stdlib Python, in bin/amarchy)
       ├─ claude -p --input-format stream-json --output-format stream-json --verbose
       │         --include-partial-messages --include-hook-events
       │         --permission-prompt-tool stdio --resume <conversation> --settings <hooks>
       ├─ live.jsonl  : the pending requests, partial text, state (small, rewritten)
       ├─ a unix socket: the app server sends messages, answers, interrupts
       └─ draws a readable log of the conversation in the pane (so the tmux pane
          still shows something sensible, for `amarchy attach` and the terminal view)
```

- **The broker lives in the session's tmux window**, like Claude does today,
  so `systemctl --user restart amarchy-app` never kills a Claude, and every
  existing piece (sleep, reap, close, `amarchy attach`) still finds it there.
- **History stays the transcript.** Claude writes the same JSONL either way,
  so `app_items` keeps working for old and new sessions alike, and for
  sessions still on the TUI. The broker adds only what the transcript can't
  have: what's pending (a question, a permission, a plan), partial text,
  the current activity, background tasks, usage, model and mode.
- **Messages queue in the broker.** `amarchy send` and the app's composer
  hand the broker a message; it goes in when Claude is free (today's rule),
  or right away if you choose "send now" (stream-json queues it into the
  turn). No more pasting and pressing Enter.
- **Sleep becomes simple.** Asleep = the broker stops Claude (the
  conversation is on disk); waking = `--resume`. No prompt hand-over through
  the editor shim, no frozen screen; the draft lives in the app.
- **One driver per conversation.** A lock file per session so a TUI and a
  broker never run the same conversation at once.

### The engine switch, and the fallback

Each session gets an `engine`: `chat` (the broker) or `terminal` (today's
TUI). Both write the same conversation, and both can resume each other, so
switching is: stop one at an idle moment, start the other with `--resume`.

- **"Open Claude's classic terminal"** in a session's menu switches it to the
  TUI for whatever the chat can't do (`/login`, `/config` menus, `/rewind`,
  an MCP login, a dialog we don't know). "Back to chat" switches back.
- The scraping code (`claude_dialog`, `claude_prompt`) stays only for sessions
  on the terminal engine, so they keep working as today.

### Migrating existing sessions

1. New engine behind a per-session opt-in ("Try the new chat").
2. Once it has every feature below (dictation and images especially), new
   sessions start on `chat`.
3. Existing sessions switch the next time they're idle or wake from sleep;
   a turn under way is never cut. Their conversation carries over (verified).
4. A setting keeps the old default for anyone who wants the TUI.

### What the TUI gave that the chat engine must replace

| TUI feature | Replacement |
| --- | --- |
| Voice mode (`/voice`, used for hold-to-talk dictation) | see "Dictation" below: must land before the default flips |
| Ctrl+V image paste through `amarchy-paste` | images sent as image blocks in the message |
| Shift+Tab mode cycling | a mode picker (`set_permission_mode`) |
| Esc to stop | Stop button (`interrupt`) |
| Prefilled draft, Ctrl+G editor | the composer keeps drafts (already does) |
| `! command` | the session's terminal, or "Run a command" |
| `/bg` background sessions | background tasks in the chat engine; `/bg` stays on the terminal engine |
| Claude's TUI theme (`look_claude`) | the app's themes; the TUI keeps getting it for the fallback |

---

## 2. The chat UI

One chat component (`app/chat.js`, `app/chat.css`) used by **both** layouts,
so the phone and the Mac show the same conversation, cards and composer.
Today the phone has its own chat in `app.js` and the wide layout shows only
terminals; after this, the wide layout is chat-first too.

### Layouts

- **Phone**: the session list → a session's chat, full screen. Its header:
  back, the session's name and status, and a **Chat | Terminal** switch.
- **Mac (desk.js)**: a sidebar with the sessions on the left, the chat in the
  middle (a readable column, about 760 px), and a **side panel** on the right
  that opens when you want it: *Terminal*, *Changes* (the files this session
  changed), *Details* (model, mode, context and plan usage, background
  tasks). Zen mode hides the sidebar, as today. Keyboard shortcuts stay.

### What Claude says: one view, as it wrote it

The chat has one view, the conversation, on the phone and on a computer.
(Until 2026-11 there was a second one, the *brief*: each turn as a card built
from Claude's reply, its sections folded, its blocks lifted out, the rest
under *More*. It moved and hid what Claude wrote, so you opened the
transcript anyway: it's gone.) Claude's reply is shown **as it wrote it**,
every word in its order, rendered as markdown, with amarchy's affordances in
the places Claude put them:

- **Guidance, not translation.** amarchy gives every Claude a reply format
  when it starts (`REPLY_FORMAT`, `--append-system-prompt`, both engines):
  the outcome in its first sentence, then markdown (`## ` sections, lists,
  tables for comparisons, links, code), and fenced blocks named for what
  they hold. The format holds over any other reply style (a persona's, a
  project's closing line). Nothing is rewritten, summarized or moved.
- **Read at a glance, not a wall of text.** Shown whole, a long reply
  wasn't read at all. So a reply over 80 words of prose is written, and
  shown, as three parts, each under its small head (`uiSection`):
  **Briefing**, its opening sentence (at most 40 words) and its `brief`
  block's rows (`Checked`, `Open`, `Next`, `You`, one short line each) in
  one card (`briefView`, `uiBrief`), what you need to do or decide (`You`)
  lit: the completion report projects used to ask for in their own
  CLAUDE.md. **Action items**, what to tap, when there's something: its
  questions (every decision is one) and what to use (a link, a draft, a
  command). **Content**, every idea under its own `## ` heading that
  states its point ("Tests pass on phone and wide", not "Testing"), at
  most 120 words under each, all folded (`replyOutline`, `uiFolds` /
  `uiFold`): one box of heads that tell the story, a tap opens one, **Open
  all** every one, and what you opened stays open. Claude writes them in
  that order, so nothing is moved; every word is still there, folding
  hides, it doesn't cut. While a reply is written it comes as it is,
  nothing folded. Replies written in the format's first hours (2026-11-10:
  the brief after the sections; an `actions` block, a list of things to
  do, now the brief's `You`) show as they were written, that list in the
  Briefing.
- **You open a chat on the Briefing.** A turn's work (`intoWork`,
  `drawWork`), Claude's steps and what it said between them on the way to
  its reply, is all there as it comes while Claude works, and folds to one
  line once it's done ("Worked 6 min · 14 steps", a tap opens it), so
  nothing but that line is over the reply. What Claude says is its reply
  until a step follows it: then it was a word on the way and goes in with
  the steps. One run of steps with nothing said between keeps its own line
  only. A chat you open, and a turn that just ended while you were at the
  bottom, land on the top of the reply (`toReply`) when it doesn't fit the
  screen, not on its end.
- **Blocks, where it wrote them** (`replyParts`, `claudeView`,
  `blockView` in app/chat.js): `whatsapp`, `email`, `slack`, `sms` (a draft:
  Copy, Open in WhatsApp / mail / Messages, filled in), `command` (Copy),
  `link` (folded to its row: Copy and Open; its address a tap away), `event` (Add to Google Calendar, Map), `todos`, `fields`,
  `chart`, `contact`
  (Call, WhatsApp, Email), `place` (Map, Call, Website), `session` (Open the
  chat), `file` (its path; a picture shown, a tap from full screen; a video
  played in place, muted with its controls, and Save video), `xpost`
  (a post as X will show it, below). Each is a row (its kind, name, quick action) with
  all of it open under it; a tap folds it. Links open only on the web, mail,
  a call, a text message or a chat of yours. Any other fence is code, with
  its Copy.
- **Questions** (`choices` blocks) are buttons, together where the first one
  is: a tap sends that option's message (several questions: a tap each, they
  go together). Once you or Claude say something newer, they stay as they
  were, your pick lit, no longer to tap.
- **Tables**: a real table on a wide screen, a little card per row on the
  phone (its cells under their column's name).
- **The goal block** each reply ends with isn't shown: it's the chat's goal,
  under its name and on Today, and its state (a done chat offers to close).
- **Old replies** written with `update_brief` (the tool the brief used; no
  longer served) show as the text they held (`brief_text` in bin/amarchy:
  title, points, explanation, tables, its blocks, its questions, goal).
- A Claude started with an older format (or none) is started again at an
  idle moment, the same conversation (`claude-reload`, `FORMAT_VERSION`, at
  most every ten minutes): the format is given at start, so the new Claude
  has it. A chat that's always open, like an assistant, gets it too.
- **One catalog** (`app/blocks.json`): every block's kind, what it's for,
  its attributes (their types: text, phone, email, datetime, url, path, a
  chat's id, one of a list; aliases), its body's shape (text, code, url,
  todos, options, fields, series), an example and its rule. From it come the
  guidance Claude gets (`blocks_guidance` in bin/amarchy: the examples and
  rules in `REPLY_FORMAT`), what the app reads (served as `blocks.js`;
  `replyParts`, `blockBody` in app/chat.js) and the check when a turn ends
  (`reply_blocks`, `block_issues`). The app and the server read a reply the
  same way (test/reply-view.js compares them). A new block is a catalog
  entry and its drawing (`artifactParts`); the test fails for a kind the app
  doesn't draw.
- **Checked when a turn ends** (`reply_fix`, the Stop hook): a block the app
  can't draw (a date that isn't one, curly quotes, an attribute the block
  doesn't take, a question with no options or more than 4, a chart's row
  that isn't numbers, a chat id that isn't one, an address not to open, a
  block not closed) sends the reply back to Claude with what's wrong, to
  write it again whole; the chat stays Working meanwhile, and the reply
  sent back is replaced by the one written again (`fix_feedback`: its words
  go aside once that one comes; none, and they stay). The app has had it
  as it streamed in: the stream says `sentback` and then `withdrawn`, just
  before the new one (`app_items`' carry), and the app hides it while the
  new one streams in where it was, then takes it away (chat.js
  `settleBack`); a reload, the list's preview line and the search have the
  new one only (test/reply-rewrite-view.js). So does a
  shape that reads as a wall of text (`reply_shape`, `reply_outline`): a
  long reply in one piece, with a long opening or none, without its brief
  block (or one with rows it doesn't take, without `You`, or a row over 200 characters), a
  section over 120 words, a heading over 70 characters, a brief or
  choices block after a heading (it would be under the folds). Blocks, code
  and tables aren't counted as prose. A reply
  without its goal block gets asked for that block alone, added to it.
  Once a turn (`stop_hook_active`), and only for a Claude that has the
  current format. The hook's words aren't something you said.
- **Fields** (`fields`): the details of one thing, a label and its value a
  row each, with Copy. **Charts** (`chart`, `type` bar or line, `unit`):
  "Label: number" lines, or a markdown table for several series. Drawn by
  the dataviz method (`chartView`): one axis; bars from one baseline, a row
  each, the value at the tip; lines 2px, the end dot ringed, round ticks,
  the first, middle and last labels; a legend for two or more series; the
  series' colors in a fixed order validated for color-blind readers
  (`--chart-1..8` in ui.css, light steps from theme.css on a light theme;
  one series wears the accent); under the pointer or the finger, a
  crosshair and every series' value; *Numbers* shows it as a table.
- **Posts for X** (`xpost`, app/xpost.js): a draft shown the way X's
  timeline will show it, so it's approved by seeing it. The body is the
  exact text (newlines kept; Copy text copies it); `handle` (needed), `name`,
  `avatar`, `media` (up to 4, comma-separated: X's grid, one at its own
  shape no taller than 4:5, two side by side, three with the first tall,
  four in a square; a tap on a picture shows them full screen, a video has
  X's play button and its length), `reply_to` ("Replying to @user") and
  `quote` (a quoted post's frame with its address: X's own words aren't
  fetched), `id` (the draft's, under it). X's look, not the theme's: its
  font, 15px on 20px, a 40px round avatar, links, @mentions, #tags and
  $cashtags in X's blue (twitter-text's rules; a link shortened as X does),
  the action row only drawn; X's dark colors, or its light ones on a light
  theme (`--xpost-*`, ui.css; theme.css). Under it the count X keeps
  (twitter-text's parseTweet: a link 23, an emoji 2, CJK 2); past 280 it
  says so quietly ("Show more in the feed": Julian is on Premium, which
  takes 25,000), nothing red, nothing marked in the text. Beside it what
  posting it by hand takes, two taps: **Copy text** and **Copy image**
  (several pictures: "Copy image" and a number for each, its place in the
  grid; none for a video, nor for a picture that can't be shown), and **Save
  video** for a video, which no browser puts on a clipboard (xpostSaveVideo:
  a phone's share sheet with the file, Save Video to Photos or X itself; a
  second tap when the fetch took the first one's moment; else a download).
  On a board's card its text is edited right in the post (boards.js
  boardsPostText). Copy image puts the
  picture itself on the clipboard (xpostCopyImage, xpost.js): a PNG, the one
  kind every browser takes (a JPEG or WebP drawn to one, at most 4096 on its
  long side, what an iPhone's canvas takes), asked for in the tap itself
  with the picture as a promise (`ClipboardItem`), as Safari requires. A GIF
  (it would be a still) or a browser that won't: a toast says so and the
  picture opens full screen, to hold (right-click) and save or copy it.
  Pictures and videos
  come from the server (`/api/session/<id>/media?src=`): a file in your
  home or /tmp that is one (by its first bytes; Range for Safari's video),
  or an https picture fetched there from a public address only and kept a
  day, as the page takes pictures only from its own server (APP_CSP). The
  Stop hook checks the handle, the addresses, and that each picture is
  there and is one. test/xpost-view.js draws it on a phone and wide, dark
  and light, reads Copy image's picture back off the clipboard, and runs
  the copies again in WebKit (Safari's engine); test/reply-check.py has the
  checks.

### The conversation

- **You**: right-aligned bubbles, with images as thumbnails.
- **Claude**: plain text on the page (no bubble), real markdown: headings,
  lists, tables, code blocks with a copy button, links.
- **Streaming**: Claude's words appear as they're written, with a soft
  "Working…" line under them naming what it's doing ("Reading app.js",
  "Running the tests"), taken from the tool call under way.
- **Tool calls, collapsed and in words**: consecutive steps fold into one line,
  "Worked for 2 min · read 5 files, edited 2, ran 3 commands ▸". Opened,
  each step is one friendly line:

  | Tool | Shown as |
  | --- | --- |
  | Read | Read `app.js` |
  | Edit / Write | Edited `app.js` · +12 −3 (opens a diff) / Created `notes.md` |
  | Bash | the `description` Claude gives ("Create empty file made.txt"), the command under Details |
  | Grep / Glob | Searched the code for "claude_dialog" |
  | WebSearch / WebFetch | Searched the web for "…" / Read a page on docs.python.org |
  | Agent (Task) | Asked a helper: "…" (its own steps nested inside) |
  | TodoWrite | a checklist card that updates in place (✓ done, ◌ next) |
  | Skill | Used the amarchy skill |
  | SendMessage | Messaged session *fancy-durruti* |
  | ToolSearch, bookkeeping | hidden |

  Errors show in red words ("The command failed"), with the output under
  Details.
- **Diffs**: Edit's input and its structured patch render as a small
  side-by-side (Mac) or stacked (phone) diff, red and green, syntax-coloured
  where cheap. The *Changes* panel shows the whole session's `git diff`
  against its base, file by file.
- **Notes**: "Conversation compacted", "Interrupted", "/model → Sonnet" as
  quiet centred lines.

### Questions, permissions, plans: cards with buttons

They sit above the composer, the newest one in focus, and stay in the
conversation once answered (showing the answer).

- **AskUserQuestion**: the question in large type, each option a button with
  its description, multi-select as checkboxes with a Done button, previews
  shown under the option, and "Something else…" opening a text field.
  Several questions step through one by one ("1 of 3").
- **Permission**: "Claude wants to run a command: *Install the packages*",
  the exact command under Details, and three buttons: **Allow**, **Always
  allow** (the suggestion Claude offers, in words: "Always allow `npm
  install` in this project"), **Don't allow** (with an optional "tell
  Claude why" field). File edits show the diff right in the card.
- **Plan approval**: the plan as a document card (markdown, scrollable),
  with **Approve and start**, **Approve, and accept edits without asking**,
  and **Keep planning** (with a field for what to change).
- In terminal-engine sessions the same cards are drawn from today's scraped
  dialogs, with the keystrokes behind them, so nothing regresses.

### The composer

- A rounded box with the text, **+** (photo, take a picture, file), the
  microphone, and Send, which turns into **Stop** while Claude works.
- While Claude is working, what you send waits in a chip ("Will send when
  Claude finishes · Send now · Edit"), today's rule made visible.
- **Images**: paste, drag-and-drop (Mac), the photo picker or camera (phone);
  sent as image blocks. Other files are uploaded into the worktree
  (`.amarchy/uploads/`, git-ignored) and named in the message.
- **/** opens a menu of commands and skills with their descriptions (from
  `initialize`), friendliest first: *Compact the conversation*, *Start
  fresh*, *Change model*, the project's own skills.
- A small pill row above the box: **model** (Opus · Sonnet · Haiku, in
  plain names) and **mode** ("Ask before changes", "Accept edits", "Plan
  first", "Auto"), each a menu.

### Dictation

Hold-to-talk today feeds the phone's microphone into Claude Code's own
voice mode, which the chat engine doesn't have. Options, in order:

1. **The keyboard's dictation** (iPhone and Mac) works in the composer with
   no work at all: say so in the empty composer's hint.
2. **Web Speech** (`SpeechRecognition`, on-device on Apple) for hold-to-talk,
   if it works in the home-screen app on Julian's iPhone (❓ test first).
3. **Speech-to-text on the server** (whisper.cpp, small model) behind the
   same mic button, reusing today's audio pipeline from the phone.

Keep Claude's voice mode for terminal-engine sessions. This must be in place
before new sessions default to the chat engine.

### The session list

- Each row: the session's name (its task title), project as a small label,
  a status in words with a colour ("Needs your answer", "Working · running
  the tests", "Done 5 min ago", "Asleep"), and the last line Claude said.
  Needing you sorts to the top.
- **New chat**: one big "What do you want to do?" box with the project
  picker under it (today's new-session bar, restyled), dictation included.
- An empty list explains the app in one sentence and offers "Add a project".

### Status and notifications

- The chat header shows the state; Details shows model, mode, context used
  (from `/context` data or usage), the plan's five-hour and weekly use
  (`rate_limit_event`), background tasks with a stop button each.
- Notifications (the Web Push the app already sends) say what's wanted:
  "*app-plan* asks: Which theme should be the default?", "*app-plan* wants
  to run `npm install`", "*app-plan* is done: Wrote the plan". Tapping opens
  that session at that card.

### What a non-technical person sees, and what's behind Details

| Always shown | Behind "Details" (or a setting "Show technical details") |
| --- | --- |
| the conversation, in plain text | raw tool input and output |
| steps as one folded line in words | each command, path, search pattern |
| cards with buttons | the keystrokes / exact permission rule |
| "Edited 2 files" with the diffs one tap away | the full `git diff`, the terminal |
| status in words | model ids, token counts, session ids, branch names |

Branch and worktree words disappear from the main UI: a session is "a
chat in a project"; "branch" appears only in Details and in Ship.

---

## 3. Themes

### Tokens

Today `app.css` uses palette tokens taken straight from Omarchy themes
(`--bg`, `--fg`, `--accent`, the ANSI colours), a monospace `--font` and
`--radius: 0`. Add a **semantic layer** both kinds of theme fill:

- surfaces: `--surface`, `--surface-raised`, `--surface-sunken`, `--scrim`
- text: `--text`, `--text-muted`, `--text-on-accent`
- `--accent`, `--accent-soft`, `--border`, `--focus`
- states: `--success`, `--warning`, `--danger`, `--info` (separate from the accent)
- chat: `--bubble-you`, `--bubble-you-text`, `--code-bg`, `--diff-add`, `--diff-del`
- shape and type: `--radius-s/m/l`, `--shadow-1/2`, `--font-ui`,
  `--font-mono`, `--font-reading`, a type scale, `--density`

Components use only these. `app_look_vars` maps a terminal palette onto them
(as it maps onto today's tokens), and app themes set them directly.

### App themes (postponed)

**Decided: postponed.** Julian will design the app themes with us later.
Until then **Hackerman** stays his look and the default for new installs,
and B1 builds only the token layer, so app themes can be added later without
touching components.

What they're meant to become, as input for that design session: clean,
regular-app looks (the system font, rounded corners, soft shadows, mono only
for code), each a light and dark pair following the device, each also
defining the 16 terminal colours so the terminal panel and Claude's TUI
match. They'd live in `themes/` like the others, with `kind = "app"` and a
`light` and `dark` block in `colors.toml`.

### Terminal themes (kept)

The 25 Omarchy palettes stay as they are, under their own heading, with
their monospace fonts and wallpapers. A terminal theme keeps today's look
(square, mono) unless you turn on "rounded".

### The picker

For now the picker stays as it is (the terminal themes, fonts, wallpaper).
When app themes arrive it gains: **Light · Dark · Match device** at the top,
an **App themes** section above the terminal ones, and cards that show a
tiny chat (a bubble, a reply, a button) in each theme instead of swatches.
The choice stays per server, as today (`amarchy theme`).

---

## 4. The terminal, as a secondary view

Two different terminals exist per session, and both stay:

- **The project terminal** (the session's own `term` window): running the
  project, a command, typing a password. Phone: the **Terminal** tab in the
  session header. Mac: the side panel's **Terminal** tab (it's beside Claude
  today; it moves into the panel, open by default for Julian, closed for a
  new user). Run / saved commands sit on its toolbar.
- **Claude's classic terminal** (the TUI): the fallback. "Open Claude's
  classic terminal" switches the session's engine (section 1) and shows it
  in the same Terminal tab; a banner offers "Back to chat".

A setting **Show terminals** (on for Julian, off by default for new users)
decides whether these are visible at all; off, the session menu still has
"Open terminal" under Advanced.

### Giving a secret without a terminal

Never through the chat (the transcript keeps everything, and Claude reads it).

- **Claude asks**: a new `amarchy secret ask NAME --why "..."` that Claude
  runs (the amarchy skill says when). The app shows a card: "Claude needs
  your **OpenAI API key** to run the tests. It's stored on your server and
  never shown in the chat." A password field and **Save**.
- **You add one**: Settings → Secrets, or the session menu → *Add a secret*:
  a name (with suggestions: `OPENAI_API_KEY`, `STRIPE_SECRET_KEY`…), the
  value, and the scope (this project, or all projects).
- **Stored** in `~/.config/amarchy/secrets/projects/<project>.env` (and
  `all.env` for every project), mode 0600 in a 0700 folder, outside every
  repo. Never written into the worktree, so it can't be committed.
- **Delivered** to the project terminal (`amarchy shell` starts its shell
  with them, and bash takes them again at each prompt when they change),
  its run commands, and Claude's commands without a restart, through Claude
  Code's `CLAUDE_ENV_FILE`: ✅ (C3, 2.1.309, TUI and `-p`) the SessionStart
  hook's file is sourced before every Bash command, so the line amarchy's
  hook writes there (it sources the secret files, never a value) gives a
  secret saved or forgotten mid-session from the next command on. Claude is
  told the *name* is available as `$NAME`, never the value; its Read/Edit
  of the folder are denied, and a Bash command reading it is refused (the
  PreToolUse hook).
- **Never** `ANTHROPIC_API_KEY` or other Claude credentials: refused with an
  explanation, since it would switch Claude from the subscription to API
  billing.
- The app masks a known secret value wherever it would appear in the chat
  (tool output), as a backstop.
- `amarchy secret ask | list | set | forget` for the CLI and for scripts
  (done in C3: see docs/guide.md, "Secrets").

---

## 5. Phases

Each phase is one session's work and ships something you can see or use.
Three lanes can run in parallel; arrows are hard dependencies.

**Lane B: look (works on today's data, ships first)**

- **B1. The token layer only** (reduced: app themes postponed). The semantic
  tokens in `app.css`/`desk.css`, every component moved onto them, and
  `app_look_vars` mapping the terminal palettes onto them; the look stays
  exactly as it is (Hackerman by default). *Ships: no visible change, and
  every later phase styles through tokens, so app themes can come later.*
- **B2. The chat component on the phone.** `chat.js`/`chat.css` built from
  the phone's chat in `app.js`: bubbles, markdown, folded steps with
  friendly labels, diffs from Edit inputs, the TodoWrite checklist, the
  new composer look, today's scraped dialogs as the new cards. *Ships: the
  phone's chat looks finished, still on the TUI.*  (after B1's tokens)
- **B3. The Mac becomes chat-first.** desk.js uses `chat.js` in the middle,
  the side panel (Terminal, Changes, Details), the restyled sidebar list.
  *Ships: Safari on a Mac is a chat app with the terminal one click away.*
  (after B2)

**Lane A: engine**

- **A1. Broker spike and protocol test.** `amarchy agent <sid>`: spawns
  `claude -p` stream-json, live state file, socket, pane log. A conformance
  script (`bin/amarchy-protocol-test`, cheap haiku runs) covering everything
  in section 1, including what's still ❓: interrupt, images, SendMessage
  replies, partial messages, set_permission_mode. Behind a flag, for test
  sessions only. *Ships: proof, plus `docs/agent-protocol.md`.*
- **A2. Structured API and per-session opt-in.** Server routes: the live
  stream merged with transcript items, answer a request (permission,
  question, plan), interrupt, model, mode, send with images; the engine
  switch both ways with the lock; sleep, wake, send, close, reap and hooks
  working for chat-engine sessions. *Ships: "Try the new chat" on any
  session.* (after A1)

**Lane C: features on the structured data** (after A2 and B2)

- **C1. Real cards.** Questions (multi-select, previews, several at once),
  permissions with "always allow", plan approval, all from the structured
  requests; partial-text streaming; the "Working…" activity line.
- **C2. Composer.** Native image blocks (paste, picker, camera, drop), file
  upload, the `/` menu, model and mode pills, Stop, the queued-message chip.
- **C3. Terminal tab and secrets.** The Chat | Terminal switch on the phone
  (the project terminal on the phone for the first time), "Open Claude's
  classic terminal", Show terminals setting, `amarchy secret` and its cards.
  (C3's terminal part needs only B2/B3, so it can start earlier.)
- **C4. Dictation for the chat engine.** Test Web Speech in the home-screen
  app; else server speech-to-text. (Can start any time; must finish before A3.)
- **C5. List, new chat, notifications.** Restyled list rows with status in
  words and last line, the "What do you want to do?" new chat, notifications
  that say what's wanted and open the card.

**Then**

- **A3. Chat engine by default.** New sessions on `chat`; existing ones
  switch when idle or on waking; the setting to keep the TUI. (after A2, C1,
  C2, C4)
- **D1. Clean-up and docs.** *Done (shipped in the final-pass session).* Scraping kept only for the terminal engine,
  dead paths removed, `docs/guide.md` and `docs/parity.md` updated, an
  onboarding screen for a first-time user, accessibility pass (VoiceOver
  labels, focus, contrast in every theme).

**Running in parallel**

| Wave | Sessions at once |
| --- | --- |
| 1 | B1 (tokens), A1 (agent-spike), C4 (dictation): running |
| 2 | B2, A2 |
| 3 | B3, C1, C3 |
| 4 | C2, C5 |
| 5 | A3, then D1 |

Files to watch for collisions: `app/app.js` (B2 moves the chat out first,
so later phases touch `chat.js` instead), `app/app.css` (B1 owns the
tokens), and `app_handler` in `bin/amarchy` (A2 adds routes in one block;
C-phases add theirs after it).

## Risks

- **The control protocol isn't documented on its own.** The conformance
  script runs on `amarchy update` and when Claude Code's version changes; a
  failure keeps new sessions on the terminal engine and says why.
- **Two drivers on one conversation** would corrupt it: the per-session lock,
  checked by both engines.
- **Dictation** is the one feature without a ready replacement: C4 first.
- **Terms**: fine for amarchy as each user's own Claude Code (section 1);
  revisit if it's ever offered as a product.

## Decisions

Julian's answers, 2026-10-22:

1. **Engine: our own broker on `claude -p` stream-json** (option B), not
   the Agent SDK.
2. **App themes: postponed.** Julian designs them with us later. Hackerman
   stays his look and the default for now; B1 is the token layer only (no
   Paper/Graphite yet).
3. **Terminals: hidden behind "Show terminals" for new users** (on for
   Julian); off, the session menu keeps "Open terminal" under Advanced.
4. **Dictation: Web Speech first, server speech-to-text as the fallback**
   (C4); the keyboard's dictation works regardless.
