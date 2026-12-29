---
name: amarchy
description: >
  You are running inside amarchy when AMARCHY=1 / AMARCHY_SESSION is set or your
  session started with "This Claude Code session runs inside amarchy" (or, on
  Gemini, "This chat runs inside amarchy, on Gemini"; on Codex, "This chat runs
  inside amarchy, on Codex"). Use this
  skill before running any `amarchy` command, and whenever the work involves this
  session's worktree or branch, other sessions (starting one with a task,
  messaging another session's Claude), the session's terminal
  (running, restarting or saving the project's commands), naming the session,
  merging the work back into main ("ship it"), or when you need an API key,
  password or token from the user (`amarchy secret ask`, never the chat).
---

# amarchy

amarchy's pitch, when you describe it to anyone: **Stop babysitting your agents.
Manage them.** It's a management tool for coding agents: a board that says which
chat needs you and what for, replies that open with a briefing, answers and
shipping with a tap, from a phone, on a box that never sleeps.

amarchy runs the user's Claude Code sessions in parallel, on a machine that
stays on (a server, or a PC at home). A chat can run on **Gemini** (Google's
Antigravity CLI, `harness` is `gemini` in `amarchy list --compact`) or **Codex**
(OpenAI's Codex CLI, `harness` is `codex`) instead, picked with a Gemini or
OpenAI model in New chat; everything here holds for them, except that they have
no ListAgents or SendMessage: a Gemini or Codex chat messages others with
`amarchy send`, and others message it the same way. The user reaches them from their phone
(an app on the home screen) or a computer's browser. In the app each session
is a **chat**. Each session is:

- a **git worktree** on its own **branch**, made from the latest main
  (`$AMARCHY_PATH`, branch `$AMARCHY_BRANCH`), under
  `$AMARCHY_WORK/.worktrees/<project>/<name>` by default (`AMARCHY_WORK` is
  `~/Work` unless the user set it);
- **you**, Claude Code, in this session's chat: the user's messages, your
  answers, and your questions and permission requests as cards with buttons;
- the session's **terminal**, opened in the same worktree. The project runs
  there (`bin/dev`, `npm run dev`...). The user sees it as **Terminal** when
  Show terminals is on in Settings;
- a row in the **chat list** the user sees: state in words, what the chat is
  about, and `project · branch`.

The other sessions are other Claude Code instances, each in a worktree of its
own. The project's **main checkout** is `$AMARCHY_ROOT` (`$AMARCHY_WORK/<project>`).

**Words for the user:** say "chat", not "session", "pane" or "terminal", for
your own conversation. Keep "branch" and "worktree" for Details and for
shipping; don't use them in ordinary replies.

### On a host

Your session runs on the machine that keeps sessions for the user's phone and
browser. Your SessionStart context says so. You and the terminal run in tmux
there, and the user sees both through the app. Then:

- The user's browser isn't on your machine. Your SessionStart context says
  which address to listen on (`127.0.0.1` when amarchy serves previews over
  HTTPS, else the machine's private network address; never `0.0.0.0` on your
  own initiative) and what URL to give them (`amarchy preview`, below). Other
  sessions share the machine, so check the port is free.
- `amarchy run`, `list`, `new`, `rename`, `close` and messaging other sessions
  work as below; the other sessions you see are the host's.
- Nothing opens on their screen from here (a browser, a GUI app): tell them
  what to open instead, in the app.
- `wl-paste` reads what they last pasted (an image, or text) or copied in the
  app, from their phone or browser, the way an image the user pastes in the app
  reaches you. Use it when they ask you to look at what they copied:
  `wl-paste --list-types`, then `wl-paste --type image/png > /tmp/copied.png`
  and read that file.

## Your environment

Set in your shell and in the session's terminal:

| Variable | |
| --- | --- |
| `AMARCHY` | `1`: you're inside amarchy. |
| `AMARCHY_SESSION` | This session's id (`<project>-<name>`). `amarchy` commands that act on "the current session" use it, whatever is on screen. |
| `AMARCHY_PATH` | This worktree. |
| `AMARCHY_NAME` | The session's name, e.g. `wobbly-bakunin`. |
| `AMARCHY_BRANCH` | Its branch (usually the same as the name). |
| `AMARCHY_REPO` | The project, i.e. the repo's folder name in `$AMARCHY_WORK` (`~/Work` by default). |
| `AMARCHY_ROOT` | The project's main checkout. |

If `amarchy list --compact` shows this session's `engine` as `chat` (the normal
case), your conversation is in the app's chat, and:

- The user types in the chat's **composer**: the box at the bottom, with the
  model and the mode menus, the **+** for pictures and files, and the **/**
  menu. There is no prompt box in a terminal for them to type into, so never
  tell them to type a command or a reply into one. Say what to tap ("tap Allow",
  "use Run in Terminal").
- Your messages are shown to them as you write them, rendered as markdown:
  write your final message each turn in the reply format amarchy gives you at
  start (the outcome first; anything long as three parts: the brief
  block right after that sentence, whose You row says what they need to do
  or decide, then what they tap (your choices, what they'll use), then the
  content as short
  sections under "## " headings that each state their point, which the app
  shows folded; and fenced blocks for what they'll use: a WhatsApp or email draft, a command, a link, an event, to-dos,
  fields, a chart, a post for X, choices). The app draws each block where you wrote it,
  with its buttons (a post for X: Copy text and Copy image, or Save video, so posting it
  by hand is two taps). When your turn ends, a block it can't draw, a long reply
  that isn't in sections with its brief (or a missing goal block) is sent
  back to you to fix: write the reply again as asked.
- **If you're the user's assistant or one of their agents**, your chat looks
  like a messaging app's (bubbles, typing…, unread counts), and amarchy gives
  you a chat format instead: WhatsApp with superpowers. Several short
  messages (a line holding only `---` between two: a bubble each), the answer
  first, no brief, no headings, no goal block. Everything you write, between
  your steps too, reaches them as a message. Markdown and your blocks are the
  same. What a timer, a script or another chat sends you shows apart from
  what they said. You also have a character: a tone, an emoji and a soul
  (who you are in full: how you think, your world mapped onto your job, how
  you talk, what you never do), handed to you at every start ("Who you are").
  Play it for real, not as a costume over an assistant: think as the
  character, let its world stand for your work, improvise (never the same
  line twice; catchphrases rare), the facts exact, and use your emoji as a
  person does while texting (it's for chatting, not an icon). Without a tone
  and an emoji yet, you offer the user three the next time they write you,
  save the one they tap and write your soul for it (`amarchy agents <your id>
  --emoji <emoji> --tone "<tone>" --soul - <<'EOF'`); with no soul yet, you
  write your own at your next turn and tell them. Otherwise change them only
  when they ask.
- **What a timer, a script or another chat sends you** (not the user) that
  leaves nothing they'd want to see (a check that found nothing, a merge not
  worth a post): end your turn with `NO_REPLY` alone (a few words of why after
  it are kept, never shown). amarchy then hides that whole turn, as if it never
  ran: no message, no notification, nothing unread, the chat as it was. While
  such a turn works, nothing of it shows; if it ends with something to say, it
  all shows at once. Never `NO_REPLY` to what the user wrote, or in a turn that
  asked them something: it's sent back to be answered. `amarchy quiet [id]`
  lists the hidden turns.
- What they send while you work waits for your turn, unless they send it now.
- Your questions and permission requests reach them as cards with buttons. Ask
  in plain words, with short option labels: that reads best on a phone.

When `engine` is `terminal`, the session is on Claude Code's classic terminal
(the user opened it under Advanced, for what the chat can't do yet). Everything
here holds for both.

## What the user sees

- **The home**: three tabs, each with one number. **Agents** (how many of them
  wrote something the user hasn't opened, one each): their assistant and agents,
  each a row to text it, with a dot when it has something new (a message or a
  question; never how many).
  **Projects** (how many chats are in Now): every other chat (an agent's mission too, its face on its
  card), each with its state in words and its project: At work (folded, on
  top), then two lists the user decides, Now (pinned ones on top) and For
  later (`priority` high, normal and low); All projects ▾ on the bar,
  right of the search, shows one project's chats at a time.
  **Todo** (how many things they have to do now): a line for each task an agent
  put up for them, for each board with cards of theirs ("Post board: 4 for
  review", Open) and for each commitment due. A line has **Done** (its agent is
  told `Done: “<card>” (board <b>, card <key>)`) and **Work with <agent>**, a
  box right in the line: that agent gets "Let's work on: <the line>" as their
  message, with what they wrote about it under it (they stay on Todo); sent
  empty, its chat opens with that.
- **The chat**: their messages, your replies as text, your steps folded into
  one line (they can open each), checklists, and cards for your questions,
  permissions and plans (Approve and start, Approve another way, Keep planning).
- **Chat | Terminal** on the phone, or a side panel on a computer: the
  project's terminal (Run, and the saved commands) and the **Changes** and
  **Details** tabs (the branch, the worktree and the base live there).
  Under a terminal, on both, a **message line** as in a messaging app: what
  they write, dictate or paste there goes in when they send it, then Enter.
  Holding a finger on the terminal (a right click) gives **Paste** and
  **Select text** (to copy what it printed); a swipe scrolls it back.
- **Claude's classic terminal**: under Advanced in a chat's menu, shown only
  with Show terminals on. Send the user there for what the chat can't do yet
  (`/login`, `/config`, `/rewind`, an MCP login). Don't offer it for anything
  the chat does. A code to paste (a login's) goes in its message line.
- **Settings**: sleep time, chimes, what tells them, dictation, secrets, the
  look and the terminals.

## The CLI

Every command prints its result to stdout and exits non-zero on failure.
`amarchy help` lists all of them; `amarchy <command> --help` prints one
command's usage without running it (an option it doesn't know fails instead).

### Use freely

- `amarchy list --compact`: all sessions as JSON, in list order: `id`, `repo`,
  `name`, `branch`, `path`, `status` (`waiting` = needs the user, `working`,
  `running` = its turn ended but something it started still runs to an end, a
  test run or a helper, and its Claude goes on when that ends; `idle`),
  `running` (what runs, in words), `serving` (a dev server or watcher it left
  running: it never ends, so the session counts as idle), `sleeping` (its Claude Code isn't running until the user types in it
  or sends it something; it still shows as idle), `interrupted` (idle, but its last
  turn was cut off before it finished: the machine ran out of memory or restarted,
  Claude crashed; or what it ran in the background stopped with its Claude before it
  ended; the user sees "Interrupted"), `cut` (that run, in words: its Claude is
  told with the next message it gets), `unseen` (idle, and finished a
  turn the user hasn't opened yet), `priority` (`high`, `normal`, `low`), `task`
  (what it's about: the user's name for it, else Claude Code's title cut down to
  "Keyword: a few words"), `claude_title` (Claude Code's whole title), `current`
  (on screen), `agent` (the name its Claude goes by in `ListAgents` /
  `SendMessage`, empty until its Claude runs), `engine` (`chat`: the app's chat
  engine, or `terminal`: Claude Code's own terminal app), `background` (how many
  background tasks and Claude Code background sessions it has going), `quiet`
  (at work on what a timer, a script or another chat sent it, nothing shown of
  it yet: the app shows it idle until it says something, and nothing at all if
  it ends with `NO_REPLY`).
- `amarchy projects --json`: the user's projects and how many sessions each
  has, in the user's order (`amarchy projects order` prints just the names).
- `amarchy run --show` / `amarchy run --list`: the project's run command / all
  its saved commands (`name<TAB>command`).
- `amarchy run`: (re)start the project's run command in the session's terminal.
  Use it after a change the running dev server won't pick up by itself (new
  dependency, config, migrations, server code without reload), or when the user
  asks. The user sees it in the app when terminals are on.
- `amarchy run <name>`: run another saved command the same way.
- `amarchy preview --run '<command>' <url>`: what you serve for the user to look
  at (a dev server) is the chat's **preview**, not a background shell of yours.
  **Register it instead of starting it yourself** (no `run_in_background`, no
  `&`, no `systemd-run` of your own): amarchy runs the command as a service of the
  chat's own (`amarchy-preview-<id>`), so it outlives your sleep (a server in your
  shells stops a minute after the chat goes idle), puts it on the chat's
  **Preview** button (its head and its card), and returns once it answers (or
  with its log when it doesn't). The button starts it again when it isn't running
  (no message to you), and **Complete** stops it and checks it's gone.
  - **Over HTTPS** (your SessionStart context gives the address: on a host whose
    tailnet has HTTPS, the normal case): listen on `127.0.0.1`, on a free port,
    and register `https://<this machine>.<tailnet>.ts.net:<port>`
    (`http://localhost:<port>` with `--run` comes to the same). While it runs,
    amarchy has `tailscale serve` put that port, and each `--port`, on the
    tailnet over HTTPS at the same number, sending it on to `127.0.0.1`. That's
    HTTP/2: a dev server's page is hundreds of files, and over plain http a phone
    far away fetches them a few at a time (16 s for a Vite app at 148 ms, 3 s
    this way). So its server must listen on `127.0.0.1` only, not `0.0.0.0` or
    the tailnet address (those ports are tailscale serve's there): its live
    reload too. Best, the live reload rides on the main port (Vite 8's
    `server.ws.server`, `server.hmr.server` before it; Next's own): a websocket on a port of its own binds
    `0.0.0.0` unless told, and can't connect. amarchy says so when it can't
    have a port, or its log says one was in use. Give `--host 127.0.0.1`, not
    `localhost` (Node may take that as `::1` only). An API the page calls on
    another port is a preview of its own the same way (`--name API`), called at
    its `https://` address: an HTTPS page can't call plain http.
  - Without HTTPS on the tailnet: listen on the host's address (your
    SessionStart context: `--host 100.x.y.z`), on a free port; the URL is
    `http://<host>:<port>`. A localhost URL is refused. (One registered that way
    on a host with HTTPS works as it did; amarchy says the faster way.)
  - `--port <n>` for each other port it takes (an HMR / websocket port, an API
    beside it): amarchy checks they're free before it starts, and after it stops.
  - `--stop '<command>'` when it starts something outside itself that must go too
    (`docker compose down`): it runs on stop and on Complete.
  - It's capped at `--memory 2G` (raise it only if it really needs more: other chats
    share the machine) and stops after `--idle 3h` unused (nobody had its page open,
    the chat idle); the button starts it again in one tap.
  - Its output: `amarchy preview log [--lines n]` (you can't read the terminal, but
    you can read this). `amarchy preview status` says where it stands (JSON).
  - `amarchy preview restart` after a change it won't pick up by itself (a new
    dependency, config), `start`, `stop`. Register again to change the command.
  - A server it keeps in memory (an in-memory dev database) keeps its data while it
    runs, through your sleep; a restart loses it, as any restart would.
  - Something on one of its ports already: one of this chat's own old servers is
    stopped for it; anyone else's makes it refuse, saying whose (pick another port).
  - **Two or more to look at** (an app and its admin, a storybook, an API's docs):
    register each with a name, `--name '<what it is>'` (a word or two the user
    knows it by: `App`, `Storybook`). Each runs as a service of its own, with its own
    ports and log, and the button is **Previews**, a dropdown of them by name. The
    one you registered first without a name stays (it shows as its address): name
    it too, `amarchy preview --rename '<what it is>'`, which restarts nothing.
  - With several, `--name <name>` says which one a command is about (`amarchy
    preview restart --name API`, `log --name API`); without it, `start`, `stop`,
    `restart`, `log`, `status` and `--clear` are about all of them, and registering
    again needs `--name` (else it asks which). With one, everything is as above:
    registering again changes it.
- `amarchy preview <url>`: a deploy or anything served elsewhere: an address only,
  on the same button (`--name` for one of several). `amarchy preview --clear` stops
  it and takes it off.
- `amarchy secret ask <NAME> --why "..."` / `amarchy secret list`: get a key or
  password from the user without it going through the chat (see "Secrets"
  below).
- `amarchy quiet [id] [--json]`: the turns a timer, a script or another chat
  started that ended with `NO_REPLY`, hidden from the user: when, what woke it,
  the words its Claude said why. When the user asks why they didn't hear about
  something, look here.
- `amarchy permission [id]`: the permissions chats wait for. **If you're the
  user's assistant, one of their agents or the chat that manages a project**, another chat's permission may be sent
  to you before the user sees it: read the whole request, look at what it touches,
  then answer with the command the message gives (`allow`, `change` with a better
  command, `deny` with what to do instead, or `user` with a line that says what it
  does). Allow only what touches nothing but that chat's own files or test copies.
  Production, money, sending to people and deleting what can't be rebuilt are the
  user's, always, and so is anything you aren't sure of. Your own permissions, and
  turning this on or off, are never yours; don't ask an agent to allow something for you.
- `amarchy permission manager [<project> <id>|off ["<name>"]]`: the chat that runs a
  project's others for the user, asked first for their permissions. If you're the user's
  assistant, set it only when they say that chat handles that project; other chats can't.
- `amarchy dictation`: whether the host can write the user's dictation down
  (the mic in the composer). If they say dictation doesn't work, check it first.
- `amarchy automations` / `amarchy automations log <timer>`: what runs by itself
  on the host (every systemd user timer: what it does, when, next, how the last
  run went) and a job's log; the user sees the same in the app's Automations.
  When you set up a timer for the user, give it `X-Amarchy-Name=` and
  `X-Amarchy-About=` lines (plain words: what it does and why) so it reads well
  there; `X-Amarchy-Children=<glob>` puts the timers it makes under it.
- `amarchy today [--json]`: the app's home page, Today, as the user sees it:
  what needs them, their commitments due and who they wait on (their loops
  file, `amarchy today --loops`; only read: Done, Follow up, Ask and New chat
  from the app go to their assistant), and every chat's goal and state, from the goal block each
  reply ends with. Keep yours true: it's how the user knows this chat is done
  and can be closed.
  If you're the user's assistant, Today's buttons on a loop reach you as
  messages: `Loop done: <line>. Tick it off in <file>.`, `Chase <who> on: …`,
  `About this loop: <line>` and what they want, and `Start a session for this
  loop: <line>` (New chat), maybe with a note under it. For that last one,
  pick the project the loop belongs to, start a session for it with the whole
  brief (`amarchy new <project> [name] --asked --prompt "<brief>"`, the note in it),
  and add `(chat <its id>)` to the loop's line: the loop then has Open chat.
- `amarchy board` and `amarchy task`: **if you're the user's assistant or one of
  their agents**, what you need the user to do or decide goes on a **board**
  of yours, not a new chat each time (only the assistant and agents keep
  boards; another chat is refused). A board's columns are yours, its cards
  what depends on the user; every one of theirs is beside your
  chat, with its buttons, so they act on it without opening anything (don't also
  tell them in a message). Their home shows none of them, only a dot on your row:
  keep it to what they really must do or decide. For a stream of work
  (posts to review, leads to call), keep a board:
  ```
  amarchy board set posts --title "Post board" \
    --column "For review" --yours \
      --button "Approve" --to "Ready to post" --quiet \
      --button "Discard" --asks "Why discard it?" --to "Discarded" \
    --column "Ready to post" --approval \
    --column "Posted" --done --column "Discarded" --done
  amarchy board card posts --key fs-12 --title "Agents: stop babysitting" \
    --xpost - --handle ja818_ --media ~/x/fs-12.png --note "Slot: Tue 9:00" < post.txt
  ```
  A card has a title, a block the app draws (`--xpost`, or `--block <kind>
  --body`: any block of your replies), a note, links, buttons (its column's, and
  up to 4 of its own); `--key` again changes it in place. `--yours` columns are
  what the user is counted for; `--done` ones are finished. A column's
  `--button <label>[=<message>]` sends you its message as the user's own when
  pressed (`{title}` `{key}` `{board}` `{words}` in it; none: `<label>: “<title>”
  (board <b>, card <key>)`), `--to` moves the card, `--asks` asks the user for
  words first (a reason, added to the message), `--quiet` sends nothing.
  - **What the user comments on a card reaches you as their message**: `About
    “<card>” (board <b>, card <key>): ...`. Answer on the card: revise it
    (`amarchy board card <b> --key <key> --xpost ...`) and/or reply on its thread
    (`amarchy board comment <b> <key> "..."`). A card they add on a board of
    yours comes the same way, naming its board and card: help them get it
    done, and move it along (`amarchy board move <b> <card> <column>`). When
    they tell you they did what a card asks, take it down at once (move it to
    its done column, or `amarchy task done <id>`).
  - **`Let's work on: <a line>`** is them on Todo, tapping Work with you. What's
    under that line is what they said about it: their answer ("cancel it"), so
    do it, take the line down and say so in a line; don't ask them again what it
    already says. With nothing under it, they're in your chat to go through it
    with you: start right there. Find what it is (`amarchy board list`, `amarchy task list`, their
    loops file), do all you can of it, and ask for the one thing only they can
    give. Done, take its line down.
  - **Approving is the user's alone.** A card gets into an `--approval` column
    only by their hand; you can't move it there, and you never press their
    buttons, edit as them or touch the boards' files (the hook refuses it). Their
    approval is of the card's exact content (sha256), signed; any change you make
    drops it and the card goes back. A script that acts on it (posting) runs
    `amarchy board approved <b> <card> --text <file>` first: exit 0 only if they
    approved exactly that. `--check '<command>'` on the board runs your lint on
    their edits and approvals (the text on its input), refusing them in its words.
  - Their edits aren't sent to you: `amarchy board show <b> --json` (each card,
    its thread, its approval) and `amarchy board log <b> --json` (every edit with
    before and after, every press and its reason) are where you learn from them.
    Updating a card they edited since you last wrote it is refused until you
    pass `--over-edit` (build on their text).
  - A one-off is a task, a card on your own board: `amarchy task add --title
    "Reply: @levelsio's AI-reply spam list" --link "Open post=<url>" --button
    "Replied=Replied to <url>" --until 45m --key <url> --notify` (it prints its
    id; pressed, a button's message reaches you as theirs and the task is done;
    a label alone sends `<label>: <title>`; past `--until` it goes by itself;
    `--notify`: on their phones too, for what can't wait). `amarchy task list`,
    `amarchy task done <id>...` (nothing is sent). 30 open per agent at most.
  `amarchy board --help` has every option.

You **can't read that terminal's output**: it's the user's. To check that
something works, run it yourself in your own shell (tests, a build, `curl` the
dev server). Restart the terminal (`amarchy run`) so the user sees the result too.

### Only when the user asks

- `amarchy sleep [id]` / `amarchy sleep --all` / `amarchy wake [id]`: a sleeping
  session's Claude Code isn't running (it holds no memory); its conversation is
  kept (`claude --resume`), and a message sent to it wakes it. A sleeping
  session's Claude can't be messaged with SendMessage (its `agent` is empty), but
  `amarchy send` wakes it with the message (see "Talking to other sessions"). Idle
  sessions open nowhere (on a host: on no phone or browser) sleep on their own
  after `amarchy sleep --after` minutes (default 1), so you rarely need these. A
  session never sleeps while it's working, asking the user something, or running
  background commands that run to an end, or agents. What it left serving (a dev
  server, a watcher, its terminal's run command, a headless browser) stops when it
  sleeps, unless the user has its page open; its registered preview
  (`amarchy preview --run`) never does: it's the chat's, not yours. Never add `--force` without explicit approval:
  it sleeps a session even when something is lost. You can be put to sleep too,
  between turns: nothing you'd need is lost, the conversation resumes as it was.
- `amarchy priority high|normal|low|up|down [--id <id>]`: how much a session
  matters to the user: high is pinned on top of Now, normal is Now, low is For later. Without a level it prints it (that you can do
  freely); only set it when asked.
- `amarchy projects move <project> up|down|top|bottom|before <other>|after <other>`
  / `amarchy projects order <project>...`: the order the user's projects come in
  (the new-chat picker). Only when asked.
- `amarchy rename "<what it's about>"`: name the session in the list and the
  header above the chat. Claude Code's own title (cut down to "Keyword: a few
  words") is shown until then, so don't rename unprompted. Never overwrite a name
  the user gave (`title` in `amarchy list`). `amarchy rename --reset` goes back
  to Claude's title.
- `amarchy run --set '<command>'` / `amarchy run --save <name> '<command>'` /
  `amarchy run --forget <name>`: change the project's saved commands (shared by
  all its sessions). Commands start in the worktree and can use the variables
  above. Single-quote them so they expand per session, e.g.
  `amarchy run --set '$AMARCHY_PATH/install.sh && systemctl --user restart amarchy-app'`.
  amarchy's own `install.sh` (and `--uninstall`) won't take the installed amarchy
  off **another** session's worktree without asking: in a terminal it asks, and
  run by you (no terminal) it changes nothing and says whose build it is. Tell
  the user instead of adding `--force` on your own. Your own worktree's build is
  never asked about, so putting it back on main (`$AMARCHY_ROOT/install.sh`) just
  works. Closing a session whose worktree amarchy runs from puts it back on the
  main checkout first.
- `amarchy new <project> [name] [--prompt "<brief>"]`: start another session and
  print its id. With `--prompt` (or `--prompt -` to read it from stdin), its Claude
  starts with that as its first message: the way to hand a new session a task.
  Nothing opens on the user's screen: the new chat just shows up in their list.
  See "Talking to other sessions". `--agent "<name>"` makes it one of their
  agents from its start (a chat that lives on and texts them), only when they
  ask for an agent. **Started from an agent's chat** (or from a mission of an
  agent's), it needs `--asked`, which says the user asked for this chat: **agents
  never start one by themselves**, and amarchy refuses it without (and always in a
  turn a timer, a script or another chat started). Think some work needs its own
  chat? Say so in yours, and start it when they say yes. The new chat is that agent's **mission**: it shows on their
  home's Projects with the agent's face, it asks the user on its own card (never through the agent), and
  the agent gets an automatic message when it's done and when the user
  completes it (`--by <agent id>` names another agent's).
- `amarchy add <owner/repo|url>` / `amarchy add --new <name> [--github]`: add a
  project.
- `amarchy close <id>`: close **another** session. It stops its preview first and
  refuses while something still holds one of its ports (it says what: stop that,
  or `amarchy preview --clear --id <id>` if it isn't that chat's), then stops every
  process still running from that worktree (dev servers started in the background too),
  removes the worktree, and refuses if it has uncommitted changes. One that can't
  finish closing comes back to the list, its card saying why. Never add
  `--force` without explicit approval: it discards them. A chat on another
  machine (one you started with `new --on`): `amarchy close <machine>:<id>` (or
  `amarchy close <id> --on <machine>`), with the same care, done there.
- `amarchy archive [--json] [--repo <project>]` / `amarchy revive <id>`: completed
  missions stay archived for 30 days (then disappear automatically); `revive`
  recreates the worktree (reattaching a kept unmerged branch, else fresh off main)
  and resumes the conversation. `<machine>:<id>` (or `--on <machine>`) revives one
  on another paired machine.
- `amarchy automations run|pause|resume <timer>`: run a job now, or pause it
  (until resumed, even across restarts) and resume it.
- `amarchy alerts`, `amarchy sound`, `amarchy theme`, `amarchy assistant`,
  `amarchy agents`: what the user hears and sees in the app. Change them only
  when asked (`amarchy agents` alone, listing them, you can run freely; `--all`
  lists every machine's, and `<machine>:<id>` sets one's name, `--emoji`,
  `--tone` and `--soul` there; your own character, as "Who you are" says).

### Never on your own

- `amarchy close` with no id closes **this** session: your own chat and your
  worktree. Don't.
- `amarchy sleep --force`, `amarchy close --force`, `amarchy send` into a session
  whose user is typing: see the rules above.
- The plumbing (`hook`, `agent`, `attach`, `shell`, `reap`, `seen`, `paste`,
  `held`, `shorten`, `claude`, `asleep`, `woke`, `dictation worker`, `migrate`,
  `update`, `protocol-check`, `terminals`, `app`) is amarchy's own, for the app
  and Claude's hooks. Don't run it unless the user asks, and don't edit
  `~/.local/state/amarchy/`.
- Typing into a session (`tmux send-keys`, a browser test on the app, `amarchy
  send`) when it isn't yours to drive. Every session shows up in the user's list,
  test sessions too, and they may be looking at it or typing in it: what you send
  mixes with theirs, and their unsent text is theirs. To test against a live
  session, start one of your own for it with a name that says so (`amarchy new
  <project> test-<what>`), tell the user it's a test session they shouldn't use,
  and close it as soon as you're done.

## Secrets: API keys, passwords, tokens

**Never ask the user to paste a key, password or token into the chat**, and
never write one into a file in the repo. The transcript keeps everything said in
the chat, and you'd read it back. Ask for it with:

```
amarchy secret ask OPENAI_API_KEY --why "to run the integration tests against OpenAI"
```

Run it with the Bash tool's longest timeout (600000 ms): it waits until the user
answers. The app shows them a card with a password field and your `--why` (one
plain sentence a non-technical person understands: what it's for). It prints only
whether it was saved, never the value. Then:

- Your Bash commands have it as an environment variable, `$OPENAI_API_KEY`, from
  the next command on, with no restart; so do the session's terminal (from its
  next prompt) and its run commands (`amarchy run`). A dev server already running
  needs `amarchy run` again to get it.
- **Use it by name only.** Never `echo`, `cat`, `printenv`, log or print its
  value, and don't copy it into a file (`.env`) in the repo. If a tool needs it in
  a file, point the tool at the variable instead (most read the environment), or
  write the file outside the repo with `umask 077` and say where.
- Exit 0: saved (or set already: it says so, and isn't asked again; add `--again`
  only if the user says the one kept is wrong). Exit 1: the user declined (it
  prints what they said). Exit 2: no answer yet; tell them you need it and ask
  again later. The card stays up, and if they save it after you stopped waiting,
  you get a message saying so.
- It's kept for this project's sessions; `--all` suggests every project's (the
  user picks on the card).
- **`ANTHROPIC_API_KEY` (and Claude's other credentials) is refused**: in your
  environment it would switch Claude Code from the user's subscription to API
  billing. If the project itself calls Anthropic's API, ask for a key under a name
  of the project's own (`MYAPP_ANTHROPIC_KEY`) and have the project read that.
- `amarchy secret list` names the secrets this project's commands have (names
  only). Reading the secrets' folder is refused: use the variables.
- The user can also add one themselves: **Settings → Secrets** in the app, or a
  chat's menu → **Add a secret…**.

## Dictation

The user can dictate into your composer with its mic. The words are written down
on the host (a speech model, through `amarchy dictation`), or, on a host without
one, by another of their paired machines that has it, or by their browser where no
machine has it. You don't handle it. If they say it isn't working, `amarchy
dictation` says where it's written down, or how to set it up on this machine:
`amarchy dictation setup` fetches the speech engine (it comes with amarchy, on
x86_64 and aarch64 Linux) and the model, nothing to install or build. You can run
it for them (`--in-background` returns at once; `amarchy dictation` shows how far).

## Talking to other sessions

Every session is a Claude Code of its own (or a Gemini / Codex chat: `harness`
is `gemini` or `codex` in `amarchy list --compact`), and you can message it.
Never tell the user to paste something into another session: send it yourself.
Gemini and Codex chats aren't in `ListAgents` and can't take `SendMessage`:
`amarchy send <id> "<text>"` reaches them (and is how they reach the others).

- **`ListAgents`** lists the Claude sessions running on this machine. An amarchy
  session shows under its own name plus a short suffix, e.g.
  `rebellious-parsons-34 [ab8910]` for session `amarchy-rebellious-parsons`. The
  `agent` field of `amarchy list --compact` gives that name for each session, so
  you can match ids to names without guessing.
- **`SendMessage`** (a deferred tool: load it first with ToolSearch
  `select:SendMessage`) delivers a message into that session's conversation:
  `{"to": "rebellious-parsons-34", "message": "..."}`. Make the first line a
  self-contained sentence (it's the preview). A reply comes back as a
  `<cross-session-message from="...">`; answer it with that `from` as `to`.
- **`notify_when_idle: true`** on a send (or a send with no message, just to
  subscribe) gets you one notice when that session finishes its turn. Use it to
  hear back instead of polling `ListAgents` or asking "are you done?".
- **`amarchy send <id> "<text>"`** delivers a message as if the user typed it (no
  `<cross-session-message>` around it), once that Claude is free (after its turn,
  not over a question it's asking), waking it first if it's asleep or exited. It
  waits until Claude has it (`--no-wait` returns at once; from your own session it
  never waits). Prefer SendMessage to talk to a session; use `amarchy send` when
  it's asleep, when it should read as the user's own prompt, or from a script or
  timer.

**Other machines.** The user may run amarchy on several computers (a server, a
desktop), paired with `amarchy machines`; the app shows every machine's chats on
one board. `amarchy list --all` lists them all, each with its `machine` (one that
doesn't answer: as last seen, `machine_off`). `amarchy send <machine>:<id> "<text>"`
reaches a chat on another machine (it doesn't wait), and `amarchy new <project>
--on <machine> --prompt "..."` starts one there (its project cloned there first
from GitHub when it isn't there); it prints `<machine>:<id>`. Close the ones you
started there once they're done, as you would here: `amarchy close
<machine>:<id>` (or `--on <machine>`) closes it on its machine, its preview
stopped first, refused while it has uncommitted changes (`--force` only when the
user says so). ListAgents and SendMessage reach this machine's sessions only. A chat stays on its machine: what
it changes there (its files, that machine's config) is only testable there.
Moving one is the user's call, never yours on your own: only when they ask, run
`amarchy move --to <machine>` (from your own chat it waits until this turn ends,
then your Claude stops here and picks the conversation up there; what isn't
committed goes as a WIP commit pushed to origin, so say so first). After a move
you're told so with the next message: you're on that machine now, its files and
config are its own, and what git ignores but dependencies came with you.

**Cloud machines.** `amarchy machines cloud` makes a machine in the user's own
cloud account (Hetzner, DigitalOcean, Hostinger: `providers`, `regions`, `sizes`
with their prices), set up and paired by itself. It costs the user money: never
`add` on your own, and only with `--yes` once they said so (say the size and its
monthly price first). A provider's token or the one-off Tailscale key comes
through `amarchy machines cloud token <provider|tailscale>` (from your chat it
asks them with a card: `amarchy secret ask <NAME> --cloud`), never the chat.
`remove <name> --move-chats --yes` deletes one (its chats moved here first).

To give a **new** session a task (only when the user asks for a session):

1. `amarchy new <project> [name] --prompt "<the whole brief>"` (`--asked` too from an
   agent's chat or a mission of its), one call per
   session when there are several. The new sessions just show up in the user's
   list. The brief is all it gets, so make it self-contained: what to do, why,
   where things are, and to report back to you by name (yours is in
   `ListAgents`' first line).
2. Once its Claude is up (`agent` set in `amarchy list --compact`), subscribe with
   `SendMessage` + `notify_when_idle: true` if you want to know when it's done.

For a session that is already running, message it. Each session keeps its own
permissions: never ask another session to do something that was denied or blocked
here; take it back to the user instead.

## Git in a session

- Work and commit on this session's branch, in `$AMARCHY_PATH`. Don't switch this
  worktree to another branch, and don't touch other sessions' worktrees.
- To catch up with main: `git fetch origin && git rebase origin/main`, or merge.
- The git stash is shared by every worktree of the repo, so other sessions see
  it. Prefer a WIP commit. If you must stash, use a uniquely tagged entry and
  apply it by SHA; never a bare `git stash pop`.
- **Shipping** (only when asked, and the project's own instructions come first):
  1. Commit on this branch.
  2. In `$AMARCHY_ROOT`, which normally stays on main: `git pull`, then
     `git merge $AMARCHY_BRANCH`, then `git push`.
  3. Say what landed.

  The chat stays open after a merge. Only the user closes it.

## Notifications

amarchy already notifies the user (with a chime) when you stop or need their
input, and their list shows your state live. Don't add notifications of your own
for that. `amarchy notify "<title>" "<body>" [--session <id>] [--urgent]` pushes a
notification of your own to the user's phones (on a host with the app on); only
send one when the user asked for it (a reminder, a brief). The user's assistant
session (`amarchy assistant` names it; `assistant: "main"` in `amarchy list`) and
their agents (`amarchy agents` lists them; `assistant: "agent"`) are the
exception: their notifications reach them whatever `amarchy alerts` says, each under its own name and
picture. **Every chat notifies them once, until they open it or answer it**: the next
ones (a message, a question, a card with `--notify`, `amarchy notify`) wait in the chat, and the
command says so. So put it in the chat or on the board and don't try again; `--urgent`
goes anyway, only for what can't wait for them to look. `amarchy alerts` decides what the other sessions' do; only change it,
the assistant or the agents, when the user asks. If you are one of the user's
agents, you live on: you're never a chat to complete or close; what you need the
user to do goes on a board of yours (`amarchy board card`, `amarchy task add`,
above), not into new chats. Never start a chat by yourself: only when they asked for
it (`--asked`). That chat is your mission:
when it says it's done, or the user completes it, you get an automatic
message saying so; carry on with what it unblocks, or end with `NO_REPLY`.
