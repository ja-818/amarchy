# The amarchy guide

Everything amarchy does, in detail. New here? The [README](../README.md) is the
two-minute version.

**Stop babysitting your agents. Manage them.** One Claude Code at a time, you
babysit it: you watch it, wait on it and read every word. A dozen at once, you
manage them: the board says which chat needs you and what for, every reply opens
with a briefing, and you answer with a tap.

amarchy runs Claude Code on a machine that stays on, and you talk to it in a
**chat**: from your phone (an app on the home screen) or from a computer's
browser. Each chat is a conversation with Claude about one project. The words
**branch** and **worktree** appear in the app only in a chat's Details and when
you ship its work; everything else is in plain words. (The command line calls a
chat a **session**, and its commands and ids say so.)

## Quick start

You need:

- **A Linux machine that stays on**: a server, or a PC at home. It needs
  `python3`, `git`, `tmux` 3.5 or newer, and systemd (for the timers).
- **[Claude Code](https://docs.claude.com/en/docs/claude-code)**, installed and
  logged in (`claude` on its `PATH`).
- **[Tailscale](https://tailscale.com)** on that machine and on the devices you
  use, with HTTPS certificates turned on for your tailnet (in the Tailscale admin
  console: DNS → HTTPS Certificates). It's how your phone and browser reach the
  app, privately.
- Optional: [`gh`](https://cli.github.com), logged in, to pick your GitHub repos
  when you add a project.

```sh
git clone https://github.com/ja-818/amarchy ~/.local/share/amarchy && ~/.local/share/amarchy/install.sh
amarchy app on
```

`amarchy app on` prints the app's address (`https://<machine>.<tailnet>.ts.net`).
Open it on your phone in Safari, tap **Share → Add to Home Screen**, and open
amarchy from there; or open it in a computer's browser. Then add a project:
amarchy offers every git repo in `~/Work` (set `AMARCHY_WORK` to use another
folder, see [Configure](#configure)), and **New project** clones one of your
GitHub repos, any git URL, or starts an empty one.

Update with `amarchy update` (it also does it by itself every few minutes). To
remove amarchy, run `install.sh --uninstall`; your projects and chats are left alone.

### The tour

**amarchy in 100 seconds**: why amarchy (stop babysitting your agents, manage
them: a dozen Claude Codes on a computer that never sleeps, from your pocket), how it works (a website that computer serves,
private over Tailscale), how to make it an app from Safari (on an iPhone and on a
Mac), then its features, a few to a slide, each a joke and what it does (chats in
parallel, each in its worktree; napping chats; briefings with buttons; dictation;
notifications; Ship it; previews; a terminal per chat; Agents | Projects | Todo;
what your agents need from you, a line each; secrets; streaks and badges; the keys), then making it yours: a theme, and
agents next to projects, with **New project…** and **New agent…**. Eleven slides
with pixel art in your theme's own colors; nothing on installing it. It opens by itself the first time an empty
amarchy (no project, no chat yet) is opened on a device, over the welcome; any time
after, it's **Tour** in the Amarchy menu (the **Ⓐ**), **Take the tour** on the
welcome, and **Settings → Help**. Next, Back, a swipe sideways, the arrow keys or a
tap on the bar at its top go along it; Esc, its ✕ or a swipe down close it. Its
themes slide wears a theme the moment you tap it, on every phone and browser of
yours, as the Look sheet does.

## How it works

Every chat is its own git worktree and branch, made from the latest `main` of
its project, so each one changes its own copy of the code. Claude works in that
copy, and the project's terminal (the one you run it in) opens in the same copy.
The project's main checkout is not changed by a chat until its work is shipped
(merged into main).

The list shows your chats. Each row says what the chat is about in a few words,
keyword first, so you find the one you want by the word in bold: Claude Code's
title for the conversation ("Fix login redirect loop after OAuth callback") cut
down by Haiku to **Login:** redirect loop. It happens once per title, in the
background, through your own `claude` login; until it's done, and with
`AMARCHY_SHORT_NAMES=off`, Claude's title shows as it is. A name you give the
chat yourself (**Rename**) always wins, and the search still finds a chat by any
word of Claude's whole title.

Each row also shows its state in words, its project and branch, its age and its
priority:

- **Needs your answer**: Claude is asking you something, or waiting for a
  permission or a plan to approve.
- **Working**: Claude is at it (the row says what, when it can: "Running the tests").
- **Done**: it finished and you haven't opened it yet.
- **Ready**: it's idle; nothing is waiting for you.
- **Asleep**: its Claude isn't running, to free its memory (see [Sleep](#sleep)).

Start everything at once, then say what you're on. The home has three tabs, the same on
the phone and on a computer, each with one number: on **Agents**, how many of your agents
wrote to you (one each, however much they wrote); on **Projects**, how many chats are in
**Now**, across all your projects; on **Todo**, how many things you have to do now.

- **Agents**: every agent of yours on top, your assistant first, as a messaging
  app lists its chats (its picture, its last message; what it asks you, with the
  answers right there), so you write to any of them in a tap. A **dot** on one
  says it has something new: a message or a question. The dots add up to the tab's
  number; open its chat and both go. What it needs you to do is on Todo. See
  [Your agents](#your-agents).
- **Projects**: your chats, in lists you decide, every card naming its project. A
  chat an agent started (its mission) is here too, its agent's face on its card.
  - **At work**: on top, folded, every chat Claude is working on. Once it stops, a chat is back in its place in Now or For later. A chat goes
    there the moment you send it something, a sleeping one too, while its Claude
    wakes with it.
  - **Now**: what you're working on. Every new chat starts here. **Pinned** ones
    (the flag) always stay on top: what matters most.
  - **For later**: under Now, folded. A chat you put here stays until you bring it
    back, wherever it was.

  Inside each, the chat you last wrote to comes first. A chat's state (Asks you,
  New, Done) is a label on its card and never moves it, so nothing shifts while you
  read. What waits on you is lit on its card.
  - **One project at a time**: with chats in two projects or more, **All
    projects ▾** sits on the bar, right of the search (**All** on a phone). Tap
    it for your projects, in your order, each with its color's dot, its
    chats and how many need you; pick one and Projects shows only its chats, its
    name lit on the bar. The tab still counts Now in every project. **New chat** from there starts in that project; **All
    projects** shows every one again. This device keeps your pick.

- **Todo**: what you have to do, a line each: what your agents need from you, and your
  commitments due. **Done**, or **Work with <agent>**: a box right there, to tell it what
  you want done with it. See [Todo](#todo).

Your score (the streak, today's merges) is on the bar, by the search. The app's icon
has a mark when something notified you that you haven't opened, or an agent wrote, never
how many: the numbers are the tabs'. `Tab` goes from one tab to the other,
and `Ctrl+Alt+↑` / `↓` go through them; the board is on the one you were on
(the first time, Agents; Projects when you have no agent yet). Hold a
card (a right click on a computer) to pin it or put it for later. Every chat
still notifies you, wherever it is.

Your projects come in the order you choose, not alphabetically: on the home, and
in a new chat's list of projects. **Order projects…** (in
Settings, or the menu) puts them in order one at a time: up, down, to the top or
bottom, or right before another one. A project you haven't placed comes after the
ones you have, by name.

**New chat** is a screen of its own, as ChatGPT's, and the one the app opens on
(see [Opening the app](#opening-the-app)): **What do you want to do?**, the box, and
under it what the chat starts with, each a tap to change: the project, where it
runs (with two or more machines), the model and the effort. Say what you want and
send (`Enter` with a keyboard; `Shift+Enter` is a new line). The chat starts in the
project under the box (a tap on it: your projects, in your order, and **New
project…**): the one you pick, else the last one you used. With a keyboard, **Tab**
in the box opens that list, ready to type in: a few letters of the project's name,
`Enter`, and you're back in the box. What you write never changes it: a project's
name in your words is just words. **Agents** or **Projects** on the bar (or
`Ctrl+Alt+←`) is the board again, and `Esc` the board on Agents, your words kept in
the box for the next time. Started, you're
on Projects, where the chat shows up at once, with a
spinning row while it sets up: it fetches the latest of the base branch, makes the
worktree, and starts Claude. If that fails (say, a bad base branch), it says why
and the chat goes away; without a network it starts from what was fetched last.

### Opening the app

Opening amarchy is for something new, as ChatGPT's: it's on **New chat**, not the
chat you left nor the board, whether it's the phone's app launched, the desktop
app's window closed and opened again, or the bare address in a browser tab. On
the phone, back after 10 minutes or more away, it's on New chat again (back
sooner, where you were). The rest open what they name: a notification you tap
its chat, a link its chat or board (`#/today` the board), a reload where it was,
and a chat with words or an answer you haven't sent stays. With no project yet,
it's the welcome, to add one.

**Close** a chat when you're done with it. Closing asks first if it has uncommitted
changes, and says what would be lost. Its Claude exits as if you had quit it, any
process still running from its worktree is stopped (a dev server Claude started in
the background, say), its preview is stopped and checked gone (Preview, below), the worktree is removed, and the branch is deleted if it was
merged. Close is the only thing that ends a chat for good.

## The chat

A chat is a conversation, and it works the same on the phone and in a browser.

- **The conversation**: what you said is in bubbles. What Claude says is formatted
  text (code blocks have a **Copy** button). A long reply isn't a wall of text: it
  comes as three parts. **Briefing**: what it comes to, how it was checked, what's
  open, and what you need to do or decide. **Action items**: what to tap, when there
  is something: Claude's questions as buttons, a draft, a link (a post for X shows
  the way X will show it, with X's count, **Copy text** and **Copy image**: posting
  it by hand is two taps, then paste each in X; several pictures: a number for
  each; a video can't be copied, so **Save video**: on a phone the share sheet,
  **Save Video** puts it in Photos for X, on a computer a download; a file block's
  video plays in place, with **Save video** too). **Content**:
  everything else, each idea folded under a heading that says its point (tap one to
  open it, **Open all** for every one). A chat you open shows its latest message,
  every time: the top of Claude's last reply (that Briefing) when it's longer
  than the screen, else the very end; the end while Claude works. Opened again,
  it doesn't stay on the reply you read last time: what came while you were away
  lands it on the newest. What Claude did and said on the way is one line over
  the reply ("Worked 6 min · 14 steps"), a tap away. Once you scroll, the conversation stays on what you're reading:
  the keyboard coming up, typing a long message, the app reconnecting (the phone
  woke, amarchy restarted) or a turn ending while you write don't move it. amarchy asks every Claude for that shape and sends back a
  reply that doesn't have it, so no project needs its own rule for it. Its steps are folded into one line in
  words ("Read app.js, edited 2 files and ran 3 commands"): tap it to see each step,
  and a step's own detail (the command and its output, an edit's changes in red and
  green). Claude's checklist shows as one, ticked off as it goes. While Claude
  works, its words come in as it writes them, and a line under the conversation
  says what it's doing and how long it's been at it.
- **Cards**: Claude's questions, permissions and plans come up as cards with
  buttons, and stay in the conversation once answered. A permission ("Claude wants
  to run a command") has **Allow**, a way to **always allow** it in words (e.g.
  "Always allow commands starting with “npm test” in this project"), and **Don't
  allow…**, where you can say why. Several questions go one by one, with a tab for
  each and **Back**, then your answers to look over and send together; an option
  with a preview (a mockup, some code) shows it, and you can add a note to your
  choice. A plan reads as a document, with **Approve and start** (in the mode Claude
  planned from, named), **Approve another way** (accept edits without asking, ask
  before each change, Auto) and **Keep planning…** with what to change. Anything
  else Claude asks shows with its choices as they are. With an agent of yours
  around, a permission goes to it first
  ([Permissions your agents answer](#permissions-your-agents-answer)).
- **The box you type in** takes more than words:
  - **+** adds **Photos** (or **A picture** on a computer), **Take a photo** (on a
    phone) or **A file**. Pasting a picture into the box, or dropping pictures and
    files on the chat (on a computer), does the same, and so does **Add a picture
    or a file…** in a chat's menu. They wait over the box (each with its ✕) and go
    with what you send. A picture goes to Claude as a picture (a big photo is made
    smaller first); it shows in your bubble, and tapping it shows it whole. Any
    other file is saved in the project, in `.amarchy/uploads/` (which git ignores,
    so it's never committed), the box says where, and your message names it for
    Claude to read; taking it off before sending deletes it again.
  - **/** at the start of the box opens Claude Code's commands that work in a chat,
    in words: **Compact the conversation** (`/compact`), **Start fresh** (`/clear`),
    **How full is the conversation?** (`/context`), **Change the model**, **Change how
    Claude asks**, **How hard Claude thinks** (`/effort`), **How much of your plan is
    used** (`/usage`), **Write notes about this project** (`/init`); then the
    project's own commands and skills, then every other skill. Type to narrow it
    down; the arrows and Enter (or a tap) pick one. One that needs no more runs at
    once; the others go into the box, with what they take shown under it. Commands
    that need Claude's own terminal (`/config`, `/mcp`, `/resume`, logins…) aren't
    listed; for those see [Chat and terminal](#chat-and-terminal).
  - **The model** (Opus, Sonnet, Haiku… in words) and **how Claude asks** ("Ask
    before changes", "Accept edits", "Plan first", "Auto", each explained) are two
    menus over the box, for this chat only (asleep, it wakes in them). The wide
    layout's Details has them too (**Change**).
  - **The mic** writes what you say into the box: see [Dictation](#dictation).
  - **Send** turns into **Stop** while Claude works. What you send while it works
    waits over the box, "Will send when Claude finishes", with **Send now**, **Edit**
    (back into the box, its pictures too) and ✕ (not sent). **Stop** brings what
    was waiting back into the box, as Esc does in Claude Code.
- **On a computer, Enter sends and Shift+Enter is a new line**; on a phone, the
  Send button sends. Typing goes into the box when the keys aren't on a message.

Claude runs as a chat: Claude Code runs as `claude -p` behind a small broker, so
what it asks (a permission, its questions, a plan to approve) reaches the app as
data, answers go straight to it, Stop stops it, pictures go with your message as
pictures, the model and the mode change from the box, and messages queue until
Claude is free. Every chat runs on it: new ones from the start, and an older one
moves over when it's idle with nothing waiting (or asleep); its conversation carries
on. Details in [the chat engine's protocol](agent-protocol.md).

## Chat and terminal

With **Show terminals** on (Settings → Terminals; the host's, for every phone and
browser: off for a new install, on for one from before), a chat has **Chat |
Terminal** above it. **Terminal** is the chat's own terminal, where its project
runs, on the phone too:

- **Run** starts the project's run command (`bin/dev`, `npm run dev`, `cargo run`...,
  guessed from the repo until you set one; it asks when it can't tell). Again
  restarts it. **Commands…** runs, changes or forgets the project's other saved
  commands, or saves a new one.
- Under it, on a phone, the keys a phone's keyboard hasn't: Esc, Tab, **Ctrl** (it
  waits for the next key), the arrows, ^C, ^D, `|` `~` `/` `-`, and **A−**/**A+** for
  the text size.
- Under those, on the phone and on a computer, a **message line**: the chat's own box,
  for the terminal. Write there as you would in a message (your phone's keyboard, its
  autocorrect and dictation, the mic, holding it to **Paste**) and send it: it goes to
  the terminal as one paste (a new line in it runs nothing) and then Enter, so a command
  runs. Sent empty (**⏎**), it's Enter alone. `Enter` sends, `Shift+Enter` is a new
  line; what you were writing stays. Scrolled back, the terminal comes back to its
  prompt first.
- **+** on it: **Paste** and **Select text** (below), and a picture or a file: saved in
  the project (`.amarchy/uploads/`, never committed) and its path typed into the line,
  quoted. A picture or a file pasted into the line, or pasted or dropped on the
  terminal, goes the same way.
- **Hold a finger on the terminal** (right-click on a computer; `Shift`+right-click for
  the browser's own menu): **Paste** puts what you copied into the terminal where its
  cursor is, without Enter (the phone asks first: tap its Paste); **Select text** shows
  what the terminal printed (its last 3000 lines, each line whole even where the
  terminal wrapped it) as text, at its end: hold a word and drag to select, as in any
  message, and Copy; its addresses are links. **Copy all**, **Done** (or `Esc`).
- **Swipe** the terminal on a phone to scroll back through what it printed (a flick
  goes on a while), as the wheel does on a computer. A tap is still the terminal's:
  its keyboard, a link.

**Claude's classic terminal** is Claude Code's own interactive app, on the same
conversation. It is for what the chat can't do yet: `/login`, `/config`, `/rewind`,
and logging in to an MCP server. It's under **Advanced** in a chat's menu and shows
only while Show terminals is on. Opening it holds the chat there while you have it
open; the chat goes back when you leave it, or on your next message. Over it, the
keys for Claude's menus (⇧Tab, ⏎, 1 2 3) are on the phone. Its message line writes to
Claude (capitals and autocorrect on): `/login` and send, or paste the code it asks for;
a picture there (+, or pasted) goes into Claude's prompt, as `Ctrl+V` does.
With Show terminals off, a chat's menu still opens its project terminal, under
**Advanced**, and Claude's classic terminal is not offered.

## Your phone

The app is a web app you add to the home screen, made for an iPhone (any phone
with a current browser works). It opens on [the home](#today), the same as a
computer's, one part under the other: **Agents** first (your assistant and your
agents, each as a messaging app lists a conversation, with what it needs from you
under it), then **Projects** (each project's chats: their name, their state in
words, what they ask you or the last thing their Claude wrote, a dot while you
haven't read what they finished, the flag if pinned). See [Your
assistant](#your-assistant), [Your agents](#your-agents) and [Chatting with your
assistant and your agents](#chatting-with-your-assistant-and-your-agents). The
search reads names, projects and branches.

- **Hold a chat** (or its ••• menu) to pin it or put it for later, rename it, add a picture or a secret, make it an agent or your assistant, or close
  it. Closing asks first, as on a computer, and says if uncommitted work would go
  with it.
- **Settings** (the gear) picks the chimes, your assistant and agents, your projects, the
  look, the sleep time, what tells you, dictation, secrets, the terminals and the
  links. **New project…** is there too, and at the end of a new chat's projects.
- **New chat** (the **+** at the top) is a screen of its own, **What do you want
  to do?**, with the box at the bottom, over the keyboard: say it, typed or
  dictated with its mic, and send with the arrow (the keyboard's return is a new
  line). Under it, the project (tap it for another), the model (**on Opus 5.5 ▾**)
  and the effort: the model you pick there stays the one every new chat starts on,
  on every phone and browser of yours, until you pick another (Opus until you do; a
  chat's own model is still its composer's to change). With no project yet, the app opens on a welcome (and, the first time on that
  phone, [the tour](#the-tour) over it): what it
  does in a sentence, and **Add a project from GitHub** or **Start an empty
  project**.
- **Opening the app is for something new** (see [Opening the app](#opening-the-app)):
  launched, or back after 10 minutes or more away, it's on New chat, not the chat
  you left (back sooner, the same chat; a notification you tap still opens its
  chat, and a chat with an answer half given stays).
- **Share to Amarchy**: a screenshot or photo, from the phone's share sheet to a
  chat. Open Amarchy and **Send it to a chat** is waiting, on every screen of
  yours: **Send** by a chat sends it as it is; a chat tapped opens with it in the
  box, to say more first; closed, it's let go. On an iPhone it goes through a
  Shortcut (a web app can't be in Apple's share sheet itself): **Settings → Share
  to Amarchy** has its address (with your share key in it) and the steps (a
  Shortcut with one action, Get Contents of URL, shown in the share sheet). On
  Android, the installed app is in the share sheet itself.
- **Notifications** (in Settings, iOS 16.4 or newer; iPhones only notify home screen
  apps) say when a chat needs you or is done, at the same moments as a computer's
  chime: "Asks: …", "Wants to run a command: Install the packages", "Needs your
  OpenAI API key: to run the tests", "Has a plan for you to approve", or "Done:" and
  the start of its answer, then its project. Tapped, it opens that chat, on the card
  when it asks something, whether the app was open or not. Your assistant's and
  your agents' always reach you (see [Your assistant](#your-assistant)); **Settings
  → Tell me** says which of the others do.
- **When they stop reaching a device**, the home says so, on the phone and on a
  computer alike: a card above your chats, "Notifications are off", with **Turn
  on** (one tap) and **Not now** (it stays away on that device). It shows where
  notifications were never decided, and where they were on and the browser or the
  system dropped them since; blocked in the system's settings, it says where to
  allow them. A subscription the push service ended is made again by itself the
  next time that device opens the app. The app's log says each time a device is
  added, turned off or dropped, and why (`journalctl --user -u amarchy-app | grep
  notifications`); `amarchy app --status` counts the devices notified.

The phone asks whether amarchy may use the microphone the first time you dictate
after opening the app. After a dictation it keeps the microphone, turned off, for
30 seconds, so the next dictation starts at once without asking. Then, or as soon
as you leave the app, it lets the microphone go entirely, so the microphone
indicator goes away and music playing alongside isn't turned down. The phone may
ask again after that.

It needs [Tailscale](https://tailscale.com) on the host and on the phone (see
[Quick start](#quick-start)). Only your own Tailscale login reaches it (see
[Configure](#configure) for `APP_USERS=`).

### The phone apps

amarchy's app for iPhone and Android is the same app inside a thin native shell
([phone/](../phone/README.md)): the same board, chats and Settings. It adds only
what a home-screen web app can't do:

- **Answer from the notification.** Allow, Deny, a question's answer, Ship it:
  on the notification itself, without opening the app. On a locked phone it asks
  for Face ID (or your code) first. If it can't reach your amarchy, a
  notification says so and opens the chat. It rings the chime picked in
  **Settings → Sound** (your assistant's, its own); a sound of your own
  rings the phone's default.
- **The share sheet.** A screenshot, a photo, a link or some text: tap
  **Amarchy** in the share sheet and **Send it to a chat** is waiting in the app.
  No Shortcut to set up.
- **A widget.** "2 need you" and their names, on the home screen and (iPhone)
  the lock screen.

**First open**: on the phone's browser, **Settings → The phone app → Open in the
app** opens it on that machine; or type its address
(`amarchy.your-tailnet.ts.net`). It reaches your machine through the Tailscale
app when its VPN is on; a build that has amarchy's own Tailscale node signs in
inside the app instead. Then **Turn on notifications**, as in the web app. Had
Amarchy on the home screen as a web app? Remove it (hold its icon, **Remove
App**): it would notify you too, and each notification would come twice.

**Private**: each notification is encrypted on your machine for that phone
alone (the same encryption as Web Push). It goes through amarchy's push relay
([relay/](../relay/README.md)), a tiny open-source service that hands it to
Apple's or Google's push. The relay keeps nothing and can't read it: it sees
the phone's push token and which machine may send to it, never what a
notification says. Anyone can run their own.

## In a browser on your computer

The same app on a computer's wide screen is **the board**: your agents and your
projects, a tab each, as cards, the whole window. Open one and the chat takes the window, with the
**side panel** beside it. Each is a see-through pane over your wallpaper, in your
theme and font. A Mac, or any computer with Tailscale and a browser, can use the
host's chats without anything else installed.

- **The bar**, as Omarchy's, the same over the board and over an open chat:
  where you are on the left, what you look at in the middle, icons and one
  outlined action on the right. On the board: the **Ⓐ** (`Ctrl+Alt+M`),
  the **Amarchy menu**: New chat, Automations (a dot on
  the Ⓐ when one failed), theme, font and wallpaper, sound, a new project,
  Settings, the [Tour](#the-tour), Keys, and any chat as you type its name; then
  **Agents** or **Projects**; the
  **search** (`/`: a chat by its name or anything said in it, and your agents' cards,
  every word found, the lines that have them lit; `Enter` opens the first, `Esc`
  empties it); and **New chat** (`Ctrl+Alt+↵`). On the phone the same, the search under
  it and New chat a +; the menu a sheet.
- **Agents**: every agent of yours, its question's buttons on its row, a dot on one
  that has something new for you. What it needs from you is on its board, beside its
  chat.
- **Projects**: every chat a card (its project, its state, its goal and what it
  last said, its question's buttons), in **At work** (folded), **Now** and **For
  later**: pinned on top, then the one you last wrote to. What asks you, what's
  blocked, what was interrupted (**Resume**) and what finished that you haven't
  opened yet are lit as yours. A done chat's
  **Review** opens the link its last reply gave, **Complete mission** closes it,
  with Undo; **Complete all**, on Now's head, closes every done one.
- **An agent's chat** is the conversation and nothing else: what it needs you to do is
  a line on **[Todo](#todo)**.
- **Missions count once they're merged.** amarchy looks at every open chat each
  minute: its branch merged into its project's main (a merge commit naming the
  branch, or a fast-forward: amarchy's own "ship it"), or a GitHub pull request
  from it merged (`gh`, every two minutes; a branch the chat moved, renamed or
  pushed to counts too). Each merge is on your score as it happens, with its time: a flash by the
  score, **Merged ✓**, and **Daily goal** when it gets you there. A closing chat
  is looked at once more before its worktree goes. Chats with no code (your
  assistant, research, call notes) and a commitment's **Done** don't count.
  - **Merged ✓ 3:42 PM** on its card (and in its chat, over the box you type in,
    with its pull request's link and **Complete**, one tap); a chat merged with
    nothing new since is done. Newer commits not merged yet are said there too.
  - **Complete** a merged chat: confetti in your theme's colors, its sound (a
    step higher for each in a combo: merges within 15 minutes of each other),
    your day's merges and what they earned (**Combo ×3**, **Record**, **Goal
    5/5**, **Day 5 streak**, your rank); **All clear** when nothing else needs
    you. Completing one that wasn't merged closes it quietly, **Closed**: it
    doesn't count.
  - **Your score**, on the bar: the streak's flame (days in a row with a
    merge: dim and pulsing while today has none yet; cooled while chats are
    stalled) and today's merges, a ring filling to your daily goal. Answering a
    question or permission within 2 minutes is a **fast reply**: a flash by the
    score.
  - **Your missions** (a tap on the score): your rank (Cadet, Ensign, Pilot,
    Lieutenant, Commander, Captain, Admiral, Legend, by all your merges) and how
    far to the next; today, the streak, the best day, all of them; the week in
    bars; your **daily goal** (− and +; `amarchy missions --goal 8`); your
    replies; your **40 badges**, each with its own moment when earned:
    milestones (First merge, 10, 50, Century, 250, 500; your first pull request,
    25 of them; Polyglot: 5 projects), big days (Hat trick, High five, Ten and
    Twenty in a day, Goal hit, Double goal, Two and Three fronts: projects in a
    day), streaks (3, 7, 14 and 30 days; Full week, Weekend warrior, Goal week,
    Comeback), the time of day (Dawn patrol, Early bird, Lunch break, Last call,
    Night owl), speed (Speedrun: merged within 10 minutes of opening the chat,
    Quick fix: within the hour, Combo ×3, ×5, ×10, Marathon: over a day,
    Iterate: one chat merged 3 times) and how you work (Five at once, Quick
    draw, Clean week); and what you merged today, with how long each took and
    its pull request.
  - Your phones are told at **8pm** when your streak is at risk, and on **Monday**
    morning your assistant sends last week's recap.
  - It's all written down on the server (`~/.local/state/amarchy/missions.jsonl`,
    each chat's merges in `merges.json`): the same on the phone and the computer.
    `amarchy missions` prints it; `amarchy missions --reset` starts from 0, the
    old score kept in `missions-backup-<date>/`.
- **A card** is one surface: it lights as a whole under the pointer, and under the
  keys. A click anywhere on it opens the chat; its buttons do their own thing.
- **One card is always lit**, the one the keys are on: the first as the board
  opens, then wherever you left it (the home, a board, a search each their own). A click
  elsewhere, another window, a card that went: it stays lit (or the one in its
  place), and the keys go on from it.
- **The keys move**, on the first card as the board opens: `j` / `k` (or `↓` /
  `↑`) from card to card (and to the head of a folded group: `Enter` unfolds it),
  `g` / `G` (or `Home` / `End`) to the first and last, `Enter` opens, `l` (or `→`)
  goes into the card and along its buttons, `h` (or `←`) back and out of it,
  `Enter` presses the button you're on, `1`-`9` pick the card's answer (as on
  Claude's own menu), `Tab` is the next tab: Agents, Projects, Todo (`Shift+Tab` the one before), `/` the search.
  A plain key never does more: what does something is `Ctrl+Alt` and a key, on
  the card lit (see [Keys](#keys)).
- **New chat** is a screen of its own, in the middle of the window: **What do you
  want to do?** over the box, and under it the project, where it runs, the model
  (it stays the default of every new chat, as on the phone) and the effort; the
  mic, and the picture button. The app opens on it, and so does the desktop app's
  window closed and opened again (see [Opening the app](#opening-the-app)). A **screenshot
  pasted** into it (`⌘V`, `Ctrl+V`), or a picture dropped on it or picked, goes
  with what you wrote: Claude sees it with its first message. `Enter` starts it
  (`Shift+Enter`, a new line), even in a window too narrow for this layout, and
  you're on the board's Projects, on with the rest (as after sending any chat
  something): it works under **At work**, and is lit as yours once it's done.
  `Tab` in its box opens your projects with the keys in their search (type, `Enter`).
  **Agents** or **Projects** on the bar (or `Ctrl+Alt+←`) is the board again, and
  `Esc` the board on Agents (there's no Claude there to stop), what you wrote kept
  in the box.
- **A chat opened**, with a click or the keys (`Enter` on its card), takes the
  whole window, the keys in its box: write (or, when it asks you something, on
  its card: answer, approve). `↑` with nothing above it in the box goes up onto
  the latest message; `Page Up` / `Page Down` scroll the conversation while you
  write. On the messages, as on the board's cards: `j` / `k` (or `↓` / `↑`) from
  message to message, `l` (or `→`) into one, along its buttons and links, `h`
  (or `←`) back and out, `Enter` on a button presses it, `g` / `G` the first and
  the latest, `d` / `u` half a page, and `i` (or `↓` on the latest) the box
  again. On a message the letters are these keys, not words. As on the board,
  one message is lit (the latest, until you move): a click elsewhere, the bar,
  another window leave it lit, and the keys go on from it.
- **`Esc` stops Claude**, as in Claude Code, wherever the keys are in the chat
  (on its question, that's a no: Claude takes it back), and does nothing else:
  never back, never out of the box, so an `Esc` pressed out of habit can't stop
  a chat you only looked at, and one pressed to stop always does. What's open
  over the chat takes it first (a menu, a dictation), and a terminal has its own.
- **Back** is **‹**, or `Ctrl+Alt+←` (or `H`) from anywhere: the board, where you were,
  the keys on the card you opened (what you were writing stays); so is sending
  it something, the next thing that's your move lit. `Ctrl+Alt+→` goes back
  into it. So does a swipe: two fingers on the trackpad, left to right, is back, and
  right to left into the chat you left ([Swiping](#swiping)). The browser's Back is the board too, a reload stays on the chat, and
  a link to a chat opens it. `Ctrl+Alt+↑` / `↓` (or `J` / `K`) go through the board's
  tabs, Agents, Projects and Todo (from a chat too), and `Ctrl+Alt+M` opens any chat by its name
  (not the chat before or after: the board's order changes as they work). Dictating, the
  keys go to the box: `Enter` stops it, the next `Enter` sends.
- **Over the chat**, one row of boxes of one height, neutral: **‹** (Back), its
  project and name (click: rename), where it stands (its tone a dot), `⋯` its
  menu (the side panel's **Terminal** (`Ctrl+Alt+T`), **Changes** and
  **Details**; rename, pin, a secret…), and **Complete** (its mission: closed, with
  Undo), last. The board's bar is built the same way: the **Ⓐ** a box as ‹ is,
  **New chat** as Complete.
- **The side panel** has three tabs, a click away (the terminal: `Ctrl+Alt+T`),
  as wide as you drag its left edge (double-click: back to its width), or the
  whole window (`⤢`); `✕` closes it. Short of room, the panel lies over the chat.
  - **Terminal**: the chat's own terminal (Run and the saved commands over it), or
    **Claude's classic terminal** (see [Chat and terminal](#chat-and-terminal)).
    Both are the real thing: terminals (xterm.js) attached to the chat's tmux on the
    host, so the phone and every browser show the same chat at once. Typing, the
    mouse wheel (tmux's scrollback), selecting (it copies to your clipboard),
    resizing and the Nerd Font icons work as in a terminal of its own; links open in
    a new tab.
  - **Changes**: everything the chat changed, committed or not, new files too,
    against where its branch left its base: a list of the files (New, Edited,
    Deleted, Moved, with their `+`/`−`), then each file's lines, side by side where
    the panel is wide enough (Auto), or as you pick (Side by side, Stacked); the
    branch's own commits above. It reads them again every few seconds while Claude
    works.
  - **Details**: the project, the branch and worktree, the base (commits ahead and
    behind), what's not committed, the last commit; how Claude runs (the chat, or
    Claude's classic terminal, with the switch), its model and mode, the plan's use,
    background sessions and tasks, and the ids. This is where the branch and the
    worktree belong.
- **Show terminals** (Settings → Terminals) decides whether the Terminal tab shows
  at all. Off, it's still in the chat's menu under **Advanced**.

It picks the layout by the window: a wide one with a mouse gets the board, a phone
Today and the chat. Settings can fix it to either (**Layout**), change the
terminals' font size, turn on WebGL drawing (faster; the DOM is the default), and
choose whether Option is Alt in the terminals or types characters (for accented
letters).

**Notifications**: Settings turns them on, as on the phone (in Safari, add the app
to the Dock first: File → Add to Dock; Chrome: Install). While the page is open it
also plays the chime (the one picked in [Sound](#sound)) when a chat needs you or is
done, unless it's the one you're looking at. The tab says when something's new, `•
Amarchy` (never how many), and its icon gets a dot, red for one that needs you;
installed (Add to Dock, Install), the app's icon carries the mark, as the home screen
app's does on the phone.

**Links** (in what Claude says, and in the terminals: click one) open in the
default browser, where the device lets a web page get there. In a Mac's Dock
app that's the default browser too, not Safari: the app follows the link in
place and macOS hands it over (a new window would be a Safari one). macOS keeps
some links in the app's window whatever is done with them (one that reads like
a sign-in page, `…/login`; one to a name like the app's own, as a preview's
`http://<host>:3471`), so in the Dock app every link goes through the host
first: its number address (`http://100.x.y.z:7398/…`, your tailnet only; the
port is `APP_LINKS=` in `~/.config/amarchy/host`), which sends the browser on
to the link. On an iPhone or
iPad, the Home Screen app opens them in a Safari sheet whatever the default is,
and Settings → "Open links in" picks a browser for that device (Safari, Chrome,
Firefox, Edge or Brave, through the browser's own address, so it has to be
installed); "As iOS does" is the sheet.

**Pasting an image**: `⌘V` in the chat's box (`Ctrl+V` on other computers), or
dropping it (or any file) on the chat, and it goes with your message (see "The box
you type in" above). In Claude's classic terminal, `⌘V` or `Ctrl+V` pastes it into
Claude's own prompt, and Claude's `Ctrl+V` gets it from amarchy's `wl-paste`. In the
chat's terminal, a picture or a file pasted or dropped is saved in the project and
its path typed (see [Chat and terminal](#chat-and-terminal)). The
host keeps what you last pasted, from any browser or phone, as its clipboard (the
**web clipboard**, `~/.local/state/amarchy/clipboard/web.clip`, yours only), text you
paste or copy in its terminals too, so `wl-paste` in any chat (Claude's own, or
yours in the terminal) prints it.

### Keys

Four rules, the same in every layout:

- **`Ctrl+Alt` and a key does things**, from anywhere, even while you type in a
  box or a terminal, as Super does on Omarchy (its keys copy Omarchy's where
  there's a twin: `↵` a new thing, `W` close; `M` is the menu, `/` the keys).
  The arrows move, and so do `h` and `l` (back and in, as vim's `←` and `→`);
  `j` and `k` are `↑` and `↓` (the board's tabs: Agents, Projects, Todo).
  Never `Space`: `Alt+Space` and Right Alt are Omarchy's dictation, and a desktop
  can take `Ctrl+Alt+Space` for it too.
  `Ctrl+Alt` because nothing else has it: Omarchy only `Ctrl+Alt+Del` and `Tab`,
  a browser lets a page have it, a Mac too (Control+Option: Option alone types
  é and ñ and jumps words), and a box or a terminal types nothing with it.
  In a box, your input method steps aside for them: on Omarchy, fcitx5 has
  `Ctrl+Alt+H` (its word hints), `J` and `P` of its own, and gets the keys
  before the page. While `Ctrl` and `Alt` are down, amarchy's box stops
  taking text for a moment, so the key is amarchy's; the next key you type
  goes in as typed, and the input method is back for the rest. `Ctrl+Alt+Shift`
  stays the input method's (its Unicode entry, `Ctrl+Alt+Shift+U`).
- **`Ctrl` twice dictates**, the one thing done with a lone modifier, as it's
  what you do most: tap `Ctrl`, then hold it while you speak, or tap it twice
  and tap `Ctrl` again when you're done. Only `Ctrl` alone counts (another key
  or a click between makes it a chord's: `Ctrl+C` twice never dictates), and
  nothing else has it: not Omarchy, a browser or a terminal; your input method
  lets it through.
- **`Esc` stops Claude**, as in Claude Code, and nothing else (see
  [the chat](#in-a-browser-on-your-computer)). The one place without a Claude to
  stop, New chat, it leaves: the board on Agents, your words kept in the box.
- **Every other key only moves**, or types.

| Key | |
| --- | --- |
| `Ctrl+Alt+←` / `→` (or `H` / `L`) | Back to the board (from the phone's terminal: its chat) / into the chat lit on the board. |
| `Ctrl+Alt+↑` / `↓` (or `J` / `K`) | The board's Agents / Projects tab, the keys on its first card (from a chat or a board: the board first). |
| `Ctrl+Alt+↵` | New chat ("What do you want to do?"). |
| `Ctrl+Alt+M` | The amarchy menu: everything else (Changes, Details, rename, pin, the look, a new project, Ghostty…), and any chat as you type its name. |
| `Ctrl+Alt+W` | Complete the chat's mission, with Undo (on the board: the chat lit). |
| `Ctrl+Alt+T` | The chat's terminal, the keyboard in it; again, back to the chat. |
| `Ctrl+Alt+O` | Open the chat's preview (of several: its dropdown, to pick one). |
| `Ctrl` twice, or `Ctrl+Alt+D` | Dictate into the chat's box (or the new chat's): hold the second `Ctrl` (or `Ctrl+Alt+D`) while you speak, or tap it, and tap `Ctrl` again when you're done. Omarchy's own dictation (`Alt+Space`) types into it too. |
| `Ctrl+Alt+/` | All the keys (`Ctrl+Alt+?` too). |
| `Esc` | Stop Claude (on its question: no). On New chat: back to Agents, your words kept. |

### Swiping

Two fingers sideways on a trackpad, or one on a phone's screen, go through
amarchy as they do through a browser or an iPhone's apps:

- **Left to right is back**: from a chat (or an agent's board, or New chat) to
  the board, where you were, what you were writing kept; from the phone's
  terminal, its chat. What's open over the page goes first: a menu, a sheet.
- **Right to left, on the board, is into the chat you left** (only that one: a
  swipe never opens a chat you hadn't).
- On a picture, the one before and the next; in the tour, its slides; on a
  phone, a board's columns (before the first, back).

An arrow comes in from the side as you go, and lights once it's far enough: a
finger does it as it lifts (drag it back and it doesn't), a trackpad right
then. What scrolls sideways (code, a wide table) scrolls first; a swipe up or
down never goes back, nor does a mouse's wheel.

Left to right is back however your trackpad scrolls: on Omarchy, whose default
is the traditional way (`natural_scroll = false`), the desktop app asks
Hyprland. A page in a browser can't know, so there it goes by the page, as the
browser's own does: back is what moves the page to the right.

With **Settings → Suggestions** on, once Claude has replied, what you'd likely
answer shows in gray in the chat's empty box ("Yes, ship it"): `Tab` takes it,
`→` a word of it, and a tap takes it (a phone has no `Tab`). Typing what it says
eats it; typing anything else, moving the cursor or leaving the box drops it.
Nothing is suggested while you write. `Esc` stays Claude's, and `Enter` sends
only what you wrote. Haiku writes it, from the chat and how you write, on your
Claude subscription (nothing more to pay), the moment the reply comes: it's
there when you get to the box. `amarchy suggest` says how it's going: how long
you waited, how many you took.

On an agent's card (on the home, or on its board), `1`–`4` press its buttons; on
a board, `Ctrl+Alt+←` goes back where you opened it from. Every menu takes the keys: a chat's menu (its •••), closing
one, settings, the order of your projects, the project for a
new chat, Claude's questions, and the phone's list itself. `↑`/`↓` go from line to
line (buttons side by side, as High · Normal · Low, are one line: `←`/`→` go along
it), `Home`/`End` to the ends, `↵` or `Space` picks, `Tab` stays inside, `Esc`
closes and gives the keys back where they were. In Claude's question a choice's
number picks it, as in Claude's own. On the board, the menu key
(or `Shift+F10`) on a chat's card opens its menu, and `↓` from the search goes to the first card.

## Machines

amarchy runs on every computer you have: your always-on server, your Omarchy
desktop, a laptop. Pair them and every machine's chats are on one board, in
the app on any of them, on your phone and in any browser. A chat lives on its
machine (its worktree, its Claude, its terminal and previews are there); the
board, its pass-through and every chat action reach it wherever it runs.

```
amarchy machines                  # this machine, then the paired ones: on, off, or update
amarchy machines add omarchy      # pair with another machine of yours (its Tailscale name, or its address)
amarchy machines rename omarchy "Desktop"
amarchy machines remove omarchy   # both forget the other
```

- **Pairing** needs both machines on your tailnet and amarchy's app on the
  one you add (`amarchy app on` there). It checks the other is yours (the same
  Tailscale login) and on the same version of the contract between machines;
  else it says what to update. Both machines keep the other in
  `~/.config/amarchy/machines.json` (readable by you only), with one key the
  pair shares.
- **The board** shows each chat's machine, once there are two or more: its
  icon on the right of its card, by where the chat stands, and over the open
  chat by its state. Each machine has an icon of its own (a server, a desktop,
  a laptop, a cloud, a tower, a mini), picked to fit it until you pick another
  (Settings → Machines, or `amarchy machines icon <name> <icon>`; kept on that
  machine, so every machine shows the same). Hover it for the machine's name,
  or hold the card (its menu says where it runs); or show machines by name
  instead (Settings → Machines → Names, `amarchy machines show name`). Every chat action
  works wherever the chat runs: its conversation, its questions, its terminal,
  its previews, its changes, search and your agents' boards, all through the
  machine you opened the app on. A machine that doesn't answer (shut, asleep,
  off the network: silent for 45 s) keeps its chats as last seen: their cards
  dimmed, "<name> is off", no buttons, and its chats say so in place of the box
  until it's back. It comes back by itself.
- **Settings → Machines**: each machine with its icon and how it stands
  (This machine, On, Off, Update needed), Icons or Names on the cards, **Add a
  machine…** (the machines of yours on the tailnet that answer as amarchy, or
  one by its name or address), and on each one, its icon, Rename and Remove.
- **A new chat's Where** (by the model, with two or more machines): the
  machine it runs on. The last one you used for that project comes first; a
  project that isn't on the machine you pick is cloned there first, from
  GitHub ("cloned on <name> first"). The new chat's projects are every
  machine's. From the command line: `amarchy new <project> --on <machine>`.
- **Two Tailscale logins, one person** (a work tailnet and a personal one):
  list the other login in `APP_USERS=` (see [Configure](#configure)); a
  machine's owner is always one of yours. A machine whose address changes
  (it moved to another tailnet) is found again at its name, and tells the
  others where it is now.
- **Moving a chat** to another machine is yours to do, never amarchy's on its
  own (a chat that changes this machine, its Omarchy config say, is only
  testable here): **Move to <machine>…** in its menu, or `amarchy move [<id>]
  --to <machine>`. The sheet says what goes with it, then:
  - It moves once its Claude's step is over. At work, asking you something,
    running something in the background or with a message on its way in, it
    says so and offers **Move when it's free** (`--when-free`); its box says it
    moves once it's free, with Cancel.
  - What it hadn't committed goes as one commit, `WIP: moving to <machine>
    (amarchy move)`, on its branch, pushed to origin (GitHub); the other
    machine makes its worktree from that branch, in the same place
    (`~/Work/.worktrees/<project>/<name>`), cloning the project first when it
    isn't there. A file that holds a key (`.env`, `credentials.json`...) is
    never committed: it's carried as it is, with what git ignores, but for
    dependencies and builds (`node_modules`, `.venv`, `dist`...), which you
    make again there. A changed file with one of your secrets in it stops the
    move, saying so.
  - Its conversation goes too: its Claude picks it up there, and is told, with
    your next message, that it moved and what the WIP commit is. So do its
    name, priority, seen and unread, its card's place on the board, the
    project's run commands that machine hasn't got, and its preview (stopped
    here, ready there at that machine's address). The secrets it asked you for
    only when you say so (the sheet asks; `--secrets` or `--no-secrets`).
  - It leaves this machine only once it's up on the other one; anything wrong
    before that, and it's here as it was (the WIP commit undone, origin's
    branch as it was, its preview started again), saying what happened on its
    card and in its box. Old links and notifications open it where it is now,
    and `amarchy send <old id>` goes on there.
  - Your assistant and your agents live on their machine: they don't move.
- **From the command line**: `amarchy list --all` (every machine's chats,
  each with its machine), `amarchy send <machine>:<id> "<text>"`,
  `amarchy close <machine>:<id>` (closed there as the app's Complete closes
  it: its preview stopped first, refused while it has uncommitted changes
  unless `--force`; `amarchy close <id> --on <machine>` is the same),
  `amarchy move [<id>] --to <machine>` (`--check` says what it would do).
  A chat that moved is followed: `amarchy close <old id>` closes it where it
  is now.
- **Your stuff is the same on every machine**: the look (your own wallpaper
  and themes too; Omarchy (live) goes its own way, below), the order of your projects, what
  a new chat starts on (model, effort), what tells you, your chimes, Show
  terminals, how machines show, and your missions: every machine's merges,
  streaks and badges count once, the same score everywhere, and a reset is
  everyone's. Change it on any machine, in the app or from the command line,
  and the others have it in a moment; one that was off catches up when it's
  back (through any other). Two changes made apart: the later one wins. What
  stays a machine's own: when its idle chats sleep, its dictation, its
  secrets, the phones it notifies, its automations. A browser keeps its own
  layout, notifications and drafts.
- **A machine's label** (what the app calls it) is kept on that machine, so
  every machine shows the same; renaming another one asks it to rename itself.
- **Versions**: machines on another version of the contract say "Update
  amarchy on <label>" instead of breaking.

### A cloud machine

No box that stays on? Get one in your **own** cloud account, in one tap:
**Settings → Machines → Add a cloud machine…**. amarchy never runs a machine or
bills anyone: the provider bills you, and Remove deletes it there.

1. **The provider**: Hetzner Cloud, DigitalOcean or Hostinger VPS. The first
   time, its API token, in the sheet's own field (with a link to the page where
   it's made; it's checked with the provider at once). Hetzner: your project →
   Security → API tokens, Read & Write. DigitalOcean: API → Generate New Token
   (droplet, regions, sizes, image, tag and account scopes, or Full Access).
   Hostinger: hPanel → your profile → API (it pays with your default payment
   method).
2. **Where and how big**, with the provider's own monthly price for each size
   (Hetzner's with its IPv4 address). 8 GB is the floor for a dozen chats: the
   cheapest size from there is picked for you, marked Recommended.
3. **A name** (`cloud` to start with): its name on your tailnet, on the board
   and at the provider.
4. **A one-off Tailscale key**, so it joins your tailnet with no hand work:
   the sheet links straight to Tailscale's Keys page; Generate auth key, one-off,
   pre-approved, a day's expiry, no tags. It's used once and forgotten. (Why a
   key like that: it can add one machine, once, then it's spent; nothing with
   standing power over your tailnet is kept anywhere, nor handed to the
   provider.)
5. **Create**, its price on the button. Its sheet then shows each step as it
   comes: created at the provider, started up, installing, on your tailnet,
   paired with this machine (about 10 minutes). Close it whenever: Settings →
   Machines says where it stands.

What it gets, by cloud-init (Hostinger: its post-install script), from
`cloud/bootstrap.sh`: Debian 13, Tailscale (on your tailnet, Tailscale SSH on),
git, tmux, python3, gh, security upgrades by themselves, a swap file, a user of
your login name with sudo and your git name and email, Claude Code (its own
installer) and amarchy (cloned from GitHub, kept up to date as every machine
is), its app on. **Nothing listens on the public internet**: the firewall lets
in only your tailnet, and sshd is off (`tailscale ssh <you>@<name>` instead).
It reports each step to the machine that made it; if one fails, its sheet says
what, in words, with the end of its log, and offers Remove.

Then, on its sheet: **Sign in to Claude** (Anthropic's sign-in page opens; paste
the code it gives you) and **Sign in to GitHub** (copy the code it shows, paste
it on GitHub's page; its chats then clone, push and move through it). Each
machine signs in on its own: no credential is copied between machines. Any
machine whose Claude isn't signed in says **Sign in to Claude** in Settings →
Machines, with the same sheet. One more thing, once: on Tailscale's Machines
page, its ⋯ → **Disable key expiry**, or it drops off your tailnet in 180 days.

**The cost** is where it matters: on each size, on Create, on its row in
Settings → Machines, on its sheet, and on Remove. Hetzner and DigitalOcean bill
by the hour, never more than the monthly price; Hostinger is paid ahead each
month.

**Remove** (its sheet, or `amarchy machines cloud remove`) says what goes with
it (its chats: their worktrees, what isn't pushed, their conversations) and
offers to **move its chats here first** (each once it's free; your assistant and
agents live on their machine and can't). Then it leaves your tailnet, both
machines forget each other, and it's deleted at the provider, which stops its
billing. Hostinger can't delete one at once: it's stopped, and its subscription
isn't renewed. Its node stays in Tailscale's Machines list as offline: remove it
there.

Its tokens stay on the machine that made it, in
`~/.config/amarchy/secrets/cloud.env` (yours only), never given to a chat's
commands, masked wherever the app would show one. From a chat, Claude asks you
for one with a card (`amarchy secret ask HCLOUD_TOKEN --cloud`), never in the
chat; making one costs money, so it's never done without your say (`--yes`).

```
amarchy machines cloud                      # the cloud machines made here: size, price, where each stands
amarchy machines cloud providers            # each provider, connected or not
amarchy machines cloud token hetzner        # its API token (typed, not shown); `tailscale`: the one-off key
amarchy machines cloud sizes hetzner fsn1   # a region's sizes and their monthly prices
amarchy machines cloud add --provider hetzner --region fsn1 --size cx33 --name cloud --yes --wait
amarchy machines cloud status cloud         # each step, and its log when it failed
amarchy machines cloud remove cloud --move-chats --yes
```

**Tailscale, set up for you.** Your machines and devices meet on Tailscale, each
on your own account. `amarchy tailscale` takes a machine through it, a step at
a time. With no Tailscale on it yet, it offers **amarchy's own node** first
(`amarchy-tailnet`: Tailscale without installing it, built here and run as a
service of yours, started for you; see "Tailscale inside the apps" in the plan),
and installing the system's Tailscale as the other way (on Omarchy with Omarchy's
own installer, which also puts its Tailscale panel in the bar; on Arch with
pacman). Then: its service running, amarchy allowed to drive it, signed in (it
gets the sign-in link and opens it), on, and
your tailnet's MagicDNS and HTTPS certificates on (it opens the admin page where
each is turned on). What needs root it asks before doing, in a terminal; run by
Claude or a script, it says what to run instead. **Settings → Tailscale** in the
app shows the same, with the sign-in link and the admin pages as buttons and the
root commands to copy.

More than one Tailscale account on a machine (fast user switching): it says which
one is in use, and when your other machines are on another tailnet than this one.
`amarchy tailscale switch <account>` switches, as does Settings → Tailscale in the
desktop app on that machine (from another device it would cut that device off,
so there it only says how), or Omarchy's Tailscale panel.

```
amarchy tailscale                 # where it stands, and the next step, done or said
amarchy tailscale switch          # the accounts signed in here; switch <account> to use another
```

**No Tailscale installed? amarchy's own node.** On a computer without the
system's Tailscale, `install.sh` builds amarchy's own Tailscale node
(`amarchy-tailnet`, on Tailscale's tsnet; Go builds it, offered with pacman or
mise) and runs it as your user service `amarchy-tailnet.service`: a node of
this computer's on your tailnet, nothing installed system-wide. Sign it in
with `amarchy-tailnet login` (Tailscale's own sign-in page, in your browser),
or the desktop app's **Sign in to Tailscale**.
Then everything amarchy does with Tailscale works through it, unchanged: your
phone and your other machines reach this computer's amarchy (`amarchy app on`
serves it there, with your tailnet's HTTPS certificates), its chats'
previews, and its calls to your other machines (through the node's proxy, for
the tailnet only). The system's Tailscale always comes first: while it
answers, amarchy uses it and its own node stays off (its sign-in kept).

```
amarchy-tailnet login             # sign this computer's node in to Tailscale
amarchy-tailnet status            # where it stands
amarchy-tailnet cli <...>         # Tailscale's own CLI, on this node (as `tailscale <...>`)
```

## The desktop app

amarchy's app in a window of its own, on Linux first (Omarchy), with macOS and
Windows built from the same code. It's the same app as on your phone and in a
browser, not another one: the window shows the board and the chats your
amarchy serves, drawn by the system's own web view (WebKitGTK on Linux). It
adds what a page can't: its own window and launcher entry, `amarchy://` links,
a tray, the microphone for dictation, and notifications that come with its
window closed.

- **Install**: on a computer with a desktop (Omarchy, or any Wayland or X
  session), `install.sh` builds it there (`desktop/install.sh`: Rust and
  WebKitGTK; a few minutes the first time). On Arch it offers to install what
  the build needs with pacman (sudo asks for your password); the GStreamer
  plugins its sounds and microphone need are asked for apart and never stop
  the build: when pacman can't get them, the app is built anyway and says it
  has no microphone (dictation) and no video until they're in (it plays its
  chimes itself meanwhile). When pacman can't get Rust, it offers mise's
  instead (just for you).
  It never runs a system update (`pacman -Syu`): when your package list is too
  old for your mirror, or a system update was left half done ("breaks
  dependency"), it says so, with the command to finish it (on Apple Silicon,
  its own kernel and boot packages held back), and leaves that to you. Its install ends by
  saying how it went ("The desktop app: …"). It's **Amarchy** in your launcher,
  or `amarchy-desktop`. `install.sh --desktop` builds it anywhere (over SSH,
  say); `--no-desktop` leaves it out.
- **Updates**: with amarchy. An update builds it again in the background when
  it changed, and a running one starts again on the new build, where it was.
- **What it opens**: this computer's amarchy when it has chats (or merges your
  other machines' in); else the first machine you paired that's on; else the
  address you gave it (`amarchy-desktop --server <address>`, or typed into its
  window); else it looks for your amarchy on your tailnet: one found is paired
  (`amarchy machines add`) and opened, of several it asks which, once. When it
  finds nothing, or the one it opens doesn't answer, its window says why, takes
  an address, and has Try again.
- **No Tailscale installed?** With amarchy's own Tailscale node (see
  [Machines](#machines)), its window, its notices and their buttons reach your
  server through that node, nothing else installed. Until the node is signed
  in, its window says so, with **Sign in to Tailscale** (Tailscale's own page,
  in your browser), and goes on by itself once you have.
- **Links**: `amarchy-desktop amarchy://chat/<machine>/<id>` opens that chat,
  in the window already open (there's only ever one). The bar's Ⓐ, Super +
  Shift + R and the Omarchy menu open it this way ([On Omarchy](#on-omarchy)).
- **Notifications**: the same ones your phone gets (what **Tell me** in
  Settings says), as your desktop's own, window open or closed. A chat that asks
  for a permission has **Allow** and **Deny** on its notification, a question its
  answers, a plan **Approve**, and a finished reply's choices (**Ship it**) are
  there too; a click opens the window on that chat, at its card. Its chime rings
  with it (the window's page rings none of its own, so nothing rings twice).
  The app's server counts it as a device notified (`amarchy notify`, Settings →
  Send a test, which rings your chime there). A secret is only ever asked for in the app.
- **The tray**: closing the window keeps it running in the tray (Open, Reload,
  Quit; its tooltip says when something's new), and it starts there at login
  (`~/.config/autostart/amarchy.desktop`; delete it and it isn't put back), so
  its notifications reach you.
- **This computer runs chats too**: the first time `install.sh` puts the
  desktop app on a computer, it turns that computer's app server on (`amarchy
  app on`: for this computer alone until Tailscale is up, then on your tailnet
  too). `amarchy app off` turns it off, and it stays off.
- **Links out** (a reply's, a preview's) open in your browser, not in the window.
- **Its window's size and place** are kept. On NVIDIA it turns off WebKit's
  DMA-BUF renderer by itself (`WEBKIT_DISABLE_DMABUF_RENDERER=1`). On a
  computer with no GPU to draw with (a new GPU whose Linux driver isn't
  there yet, a virtual machine), it paints its page on the CPU, the way a CPU
  does it best, so a chat at work doesn't take a core and the keys you hold
  don't stick (`amarchy-desktop --graphics` says which; `AMARCHY_DESKTOP_GPU=1`
  draws through GL anyway). On Omarchy, where Hyprland fades its window, it
  draws the whole window again for a moment after each big change (a chat
  opened or closed, the other tab, a sheet), so nothing from the screen
  before is left showing; `AMARCHY_DESKTOP_WHOLE_FRAMES=1` draws every frame
  whole, at three or four times the CPU on a computer with no GPU. There it
  also frosts what floats on its page with a blurred copy of your wallpaper
  ([On Omarchy](#on-omarchy)).
- **Sounds**: its window plays them through GStreamer. On a computer without
  GStreamer's plugins (`gst-plugins-good`, `gst-plugins-base`,
  `gst-plugin-pipewire`), where a sound would crash its page, the app plays
  them itself (with PipeWire's `pw-play`) and its page plays no media; it says
  so once in a notification and in Settings → Sound, with the command that
  installs them (dictation needs them too). Once they're installed it starts
  again by itself.
- **When something goes wrong**: its log is
  `~/.local/state/amarchy/desktop/desktop.log` (the tray's **Its log**). A
  start always brings its window up: if its window is gone it's made again,
  if its page crashed it loads again and the log says why (what the page
  wrote last; twice with no sign why on a computer with a GPU, it draws
  without the GPU from then on; `AMARCHY_DESKTOP_GPU=1` tries the GPU again),
  and if it's stuck it starts
  again by itself. What goes wrong in its page (an error, with where) is
  in the log too, as `page: …`.
- **Uninstall**: `install.sh --uninstall` takes it away with amarchy
  (`desktop/install.sh --uninstall` takes only it).

## On Omarchy

On an [Omarchy](https://omarchy.org) desktop (Omarchy 4), `install.sh` makes
amarchy at home there. It finds Omarchy by itself; `install.sh --uninstall`
takes every piece away again (all of it is in `omarchy/install.sh`, which keeps
a backup of each file it changes).

- **The Ⓐ in the bar** turns red (your theme's red, as the bar's own alerts)
  when a chat needs you, and is the bar's plain color when none does: no
  number on it. Hover it for which chats and what each waits on. Click it and the desktop app opens on the
  first of them; with none waiting, on your chats. A right click always opens
  your chats. It's the shell plugin `amarchy.chats`, put among Omarchy's icons
  on the bar's right side (after the tray) the first time; move it or take it
  off like any widget (Setup › Plugins, or drag it), and an update leaves it
  where you put it. One an older amarchy put at the end of the left side moves
  to the right once. An update that changes the Ⓐ has the bar load it (the
  bar doesn't see changes through the plugin's link by itself): Omarchy's
  plugin reload where it has one, and when the old Ⓐ is still running after
  it, a restart of Omarchy's shell (never while the screen is locked); one
  that doesn't take is tried again by every `amarchy update`.
- **Super + Shift + R** brings amarchy to the front: the desktop app's window
  if it has one, else the app started. Super + Shift and a letter is how
  Omarchy opens its apps; Omarchy leaves R free, and one hand reaches it.
  It's a setting: `amarchy key Super+Ctrl+M` picks another (one Omarchy uses
  gives way to amarchy while it's picked), `amarchy key off` none, `amarchy key
  default` Super + Shift + R again; it changes at once. `amarchy key` (and the
  install) says when this machine's Hyprland has something else on it, your
  own bindings say. A machine that never picked a key follows the default when
  it changes (until 2026-11-25 it was Super + D: `amarchy key Super+D` keeps
  that one).
- **Amarchy in the Omarchy menu** (Super + Space) does the same, with the key
  under it.

All three run `amarchy open`, which takes a chat too (`amarchy open
amarchy://chat/<machine>/<id>`). Without the desktop app it opens your chats in
a browser window (an Omarchy web app).

**A chat in Ghostty.** On a machine with Ghostty and a desktop, a chat of that
machine's opens in a real Ghostty window from its menu → Advanced → Open in
Ghostty (on the phone too: the window opens on
the machine). The window is tmux attached to the chat's terminal, as the app's
own terminal is, so both show the same; again, that window comes to the front
instead of a second one. `amarchy ghostty [<id>] [term|claude]` does it from a
terminal (from a chat's own, that chat; `claude`: Claude's pane).

**The theme live**: a theme called **Omarchy (live)** made from the desktop's
look as it is now: its colors and what its menus and popups look like (your
own `~/.config/omarchy/shell.toml` over the theme's, as the shell reads it),
the corners Hyprland draws, the wallpaper on the desktop (cut for a phone and a
computer) and the font Omarchy set. Pick it in **Settings → Look** on any of
your devices (its font comes with it). When the desktop's look changes (a theme
switched, a wallpaper, the font, your shell.toml or `looknfeel.lua`), it's made
again and sent on, and every app wearing it changes too: Omarchy's `theme-set`
hook and a systemd path unit (`amarchy-omarchy-look.path`, the kernel telling it
a file changed) run `amarchy theme --omarchy`; nothing checks every few seconds.
It's kept on the desktop and sent to every machine paired with it (the server
the desktop app shows), which keeps the last one it got. A machine that's off
then gets it as soon as it's back (the desktop's app sends it), so only one
that refuses it makes `amarchy-omarchy-look.service` fail, saying why in its
journal.

**The window, one of the desktop's**: the desktop app's window looks as a
terminal does, in each of Omarchy's window modes (Appearance › Windows ›
Window Opacity): its background the theme's terminal background, with no
wallpaper painted inside whatever look or wallpaper you picked. In
Transparent, Omarchy's default, it's see-through by itself, as a terminal
with a see-through background: its background at 80%, your wallpaper sharp
through it, its text solid in the terminal's own colors, what floats on it
in its own colors (the window tells Hyprland to blur nothing behind it).
Omarchy's transparency key (Super + Backspace) fades it over that, as it
fades any window. In Opaque it's solid; in Glassy as see-through as the
terminals' backgrounds, Hyprland frosting what's behind. A switch of mode
shows at once (Settings › Look says which).

**Which chats**: the board the desktop app shows. This machine's own amarchy
when it has chats (or merges your other machines' in); else the first machine
you paired with it that answers (`amarchy machines add <your server>`; see
[Machines](#machines)). The Ⓐ follows that board's events as they come (it
never asks every few seconds), and dims when the board doesn't answer: its
tooltip says why, and it comes back by itself. `amarchy bar` prints what it
shows.

Notifications come from the desktop app, not the bar.

## Sleep

Every Claude Code holds a few hundred MB of memory, also while it waits for you. So
a chat you're not using **sleeps**: once it has been idle and open nowhere (no
phone and no browser showing it) for the time set in **Settings → Sleep** (1
minute by default; 1, 5, 15 minutes or an hour, or Never), its Claude exits and
lets go of all of it. The conversation stays, and so does the chat's place in the
list.

Go to a sleeping chat and send something: amarchy starts Claude again on the same
conversation (`claude --resume`), with your message as its next one. Typing in the
chat's terminal in a browser wakes it too. Moving through your chats doesn't wake
them; only sending (or typing in the terminal) does.

A chat never sleeps while something would be lost with its Claude:

- it's working, or it's asking you something (a permission, a question);
- a command Claude started is still running in the background and runs to an end
  (a build, a test run, a CI watch like `gh pr checks --watch`: what waits for
  something to end is a run, never a server, `--watch` or not);
- background agents are still at it (its conversation is still moving, or Claude is
  busy);
- a `/loop` or a scheduled task is due to wake it;
- Remote Control is on;
- you're looking at it.

Claude Code **background sessions** (`/bg`) started from a chat are listed in its
Details. When the chat sleeps, those with nothing left to do are stopped as well
(Claude Code keeps their conversations: `claude attach <id>` brings one back).
Running ones are left alone.

What the chat left running goes with it, so a chat you've left holds no memory at
all: the dev servers and watchers its Claude started (in the background, or let go
of with `(pnpm dev &)`), a headless browser a script left behind, and what runs in
its terminal (its run command). amarchy finds them by the chat's own process group
on the host (each pane's systemd scope), so nothing of another chat's is touched.
One thing keeps them: **its page open** in a browser on your phone or computer
(a dev server's page holds a connection to it while it's open). Then they stay,
and stop once you've closed it. Closing a chat stops all of it too. Its
**preview** is the exception: it's the chat's, not its Claude's, and sleep never
touches it (below).

A chat whose turn was **cut off** before it finished (the machine ran out of
memory, or restarted, or Claude crashed) says **Interrupted**, asleep or not,
instead of its last time or Ready. So does one whose Claude stopped while what it
waited on still ran in the background (a CI watch, a test run): that stopped too,
before it ended, and its Claude would wait forever for it. Its chat says what
stopped, over the box you type in ("Stopped before it ended: Watch the PR's CI
checks"), and the next thing it's sent tells its Claude, unseen in the chat, so it
runs it again. Either way it needs you: it's lit as yours on Projects. **Resume**, on its
card and in the chat, tells it to carry on where it was cut off (and wakes it if it
sleeps) (`amarchy list`: `interrupted`, and `cut`: what stopped).

```sh
amarchy sleep              # this chat, now (it says why not, if something would be lost)
amarchy sleep --all        # every chat that can, except those open on a phone or in a browser
amarchy sleep --after 5    # minutes before an idle chat sleeps on its own (default 1, or off)
amarchy wake [id]          # without typing in it
```

`amarchy list` says which ones sleep (`sleeping`). The timer is a systemd user
timer that `install.sh` adds (`amarchy-sleep.timer`): it checks every 30 seconds and
runs nothing in between. After a reboot a chat comes back asleep: opening it doesn't
start its Claude, sending it something does. **Settings → Sleep** has the minutes,
**Never**, and **Put idle chats to sleep now**; a chat's menu has **Wake** and **Put
to sleep**.

**The machine's own sleep.** While a chat on a machine works (in its turn, or
running what it started), amarchy's app there holds off the machine's idle sleep,
and lets go as soon as none does: a desktop or a laptop doesn't doze off under a
chat that's working. It's a `systemd-inhibit` lock of the kind "idle" only, so the
screen still locks (Omarchy's idle only locks it), and closing the lid or choosing
Suspend still sleeps the machine. If amarchy's app stops, the lock goes with it.

```sh
amarchy awake              # whether it's held now, and for how many chats
amarchy awake off          # never hold it (on: again)
```

## Chats on Gemini

A chat can run on **Gemini** instead of Claude: Google's
[Antigravity CLI](https://antigravity.google/docs/cli/reference/) (`agy`, the
successor of Gemini CLI) does the work, and amarchy runs it the way it runs
Claude Code. Everything else is the same chat: its card on the board, its
briefings, its questions, permissions and plans as buttons, Stop, the queue,
pictures, sleep, moves. Only its name changes ("Gemini wants to run a command").

**Starting one.** In New chat, the model picker lists Gemini's models after
Claude's once agy is set up on that machine (Gemini 4 Neon first). On a machine
without it (your laptop's desktop app, say), it lists those of another machine
of yours that has it, each saying where ("On amarchy"): pick one and the chat
runs there. Pick one and
the chat runs on Gemini for good: its model menu then offers Gemini's models
only, as a conversation can't move between the two. From the CLI:
`amarchy new <project> --model gemini-4-neon --prompt "..."`. The effort picker
sets Gemini's thinking level (low, medium, high, extra high).

**Setting it up on a machine.** `amarchy gemini install` installs `agy` (Google's
own build, its checksum checked) in `~/.local/bin`, then `amarchy gemini check`
asks it which models you have. agy signs in one of three ways:

- **Its own sign-in** (the cleanest): run `agy` once in a terminal (a Gemini
  chat's classic terminal will do) and pick Google OAuth (a Google AI Pro or
  Ultra plan includes Gemini 4 Neon) or Use a Google Cloud project (that
  project's credits pay, through Vertex AI). It shows a link: sign in on any
  device and paste the code it gives you back. Nothing else to set.
- **gcloud's sign-in** (Application Default Credentials, `gcloud auth
  application-default login`) and a Google Cloud project:
  `amarchy gemini env AGY_ADC_AUTH=true GOOGLE_CLOUD_QUOTA_PROJECT=<project>`.
  agy reads only gcloud's own credentials file (not
  `GOOGLE_APPLICATION_CREDENTIALS`), as your account. A Cloud project's credits
  pay for Vertex AI, not for AI Studio keys. The app signs it in too, from any
  device: Settings → Machines → the machine → Sign in to Google (Gemini), a
  link and then the code Google gives you. A Google Workspace account's
  session length ends this sign-in now and then (gcloud then says
  "Reauthentication failed"): its admin sets how long, in the Admin console's
  Google Cloud session control.
- **A Gemini API key** (paid tier for Neon): `"modelProvider": "gemini"` in
  `~/.gemini/antigravity-cli/settings.json` and the key as `GEMINI_API_KEY`
  (`amarchy gemini env GEMINI_API_KEY=...`, kept in a file only you can read).

`amarchy gemini` says how it stands (gcloud's sign-in too: signed in, or
ended). Settings in the app has a Gemini line too.

**When its sign-in ends.** A Gemini chat never shows "Working" for nothing, and
never stays stuck on stale credentials after you sign back in. When agy can't
start its conversation, or a turn stops, on a sign-in error ("Authentication
required", or agy's mid-session warning `⚠ Authentication expired. Please log
back in.` / invalid OAuth credentials), the chat waits on you: its card on the
board says **Sign in**, and its chat has a card, "Sign in to Google again", over
what you sent (it waits, and you can add to it). Sign in there (a link, then the
code Google gives you; or, signed in already some other way, it just goes on),
and every Gemini chat on that machine that waited starts again by itself: the
same conversation, what you sent going in, a turn the sign-in stopped tried
again (or resumed without redoing tools that already ran). Other awake Gemini
chats started before the sign-in reload once idle so their agy picks up the
fresh credentials too — and if an already-running chat hits an expired-auth
warning after Google is already signed in again, it restarts once automatically
to pick them up. Signed in with agy's own sign-in instead, sign in in the chat's
classic terminal, then Try again.
What `amarchy gemini env` sets reaches agy, and agy passes it on to the commands
it runs: with `GOOGLE_CLOUD_QUOTA_PROJECT`, a Google client library in one of
them (a dev server's) bills that project too. agy's own sign-in has no such
side effect.

**How it asks.** A Gemini chat starts in the mode your Claude chats start in:
with `--dangerously-skip-permissions` in your claude arguments
(`~/.config/amarchy/claude-args`), **Don't ask**, so Gemini does everything
without a card; with `--permission-mode <mode>`, that one. The mode menu (the
shield under the box) changes it for that chat, Don't ask included, and picking
Don't ask while a permission card waits answers it. In Don't ask amarchy still
refuses what it always refuses (its secrets' and boards' folders): agy asks,
and amarchy answers for you.

**How it works.** A Gemini chat's broker speaks ACP (the Agent Client Protocol:
`agy acp`) instead of Claude's stream-json: agy's permission requests become
your cards, or are answered by the mode you're in (its Always allow lasts the
conversation), its questions and its plans
(plan mode) wait on you as Claude's do, and the reply format is its system
prompt. Its conversation is written where Claude Code writes Claude's, in the
same format, so the chat, search and moves read it as any other. agy keeps its
own copy too: a chat that wakes picks it back up; one that went on in agy's own
terminal (the chat's classic terminal, for agy's logins and settings) has what
was said there added; one whose agy files are gone (moved from another machine)
starts a new agy conversation that goes on from the old one's words. agy keeps
the environment it started with, so a secret saved during a Gemini chat
(`amarchy secret ask`) reaches its commands run as `amarchy secret exec --
<command>`; it knows to.

## Chats on Codex

A chat can run on **Codex** instead of Claude or Gemini: OpenAI's
[Codex CLI](https://developers.openai.com/codex/cli/) (`codex`), using your
OpenAI / ChatGPT subscription, does the work and amarchy runs it the way it runs
Claude Code. Everything else is the same chat: its card on the board, its
briefings, its questions, permissions and plans as buttons, Stop, the queue,
pictures, sleep, moves. Only its name changes ("Codex wants to run a command").

**Starting one.** In New chat, the model picker lists OpenAI's Codex models
after Claude's and Gemini's once `codex` is set up on that machine (the default
model, e.g. GPT-6.3-Astra, first; legacy versions under Other versions…). On a
machine without it, it lists those of another paired machine that has it, each
saying where ("On amarchy"): pick one and the chat runs there. Pick one and the
chat runs on Codex for good: its model menu then offers Codex models only. From
the CLI: `amarchy new <project> --model gpt-6.3-astra --prompt "..."`. The
effort picker sets Codex's reasoning effort (including Ultra and Persistent when
the model supports them).

**Setting it up on a machine.** `amarchy codex install` installs or updates
`@openai/codex` in `~/.local/bin`, links the amarchy skill into
`~/.codex/skills`, and asks `codex` which models your account has (`amarchy
codex check`). Sign in with your ChatGPT / OpenAI subscription from the app
(Settings → Machines → the machine → Sign in to OpenAI: copy the one-time code,
open `auth.openai.com/codex/device`, and it finishes by itself) or in a terminal
with `codex login --device-auth`. `amarchy codex` says how it stands; Settings
in the app has a Codex line too.

**When its sign-in ends.** If Codex can't authenticate (signed out, or an
expired session returns 401), the chat waits on you: its card on the board says
**Sign in**, and its chat has a card, "Sign in to OpenAI again", over what you
sent. Sign in there (or, if you already signed in from a terminal or another
chat, it goes on automatically), and every Codex chat on that machine that
waited starts again on the same conversation with what you sent.

**How it asks and works.** A Codex chat starts in the mode your Claude chats
start in (`start_mode`: Don't ask if your claude arguments have
`--dangerously-skip-permissions`, else your `--permission-mode` or Ask before
changes). Every command and file change goes through amarchy's broker
(`codex app-server --stdio`) with `approvalPolicy: "untrusted"` and
`approvalsReviewer: "user"`, so amarchy's guards on the secrets' and boards'
folders hold in every mode, Don't ask included. Plan mode uses Codex's native
plan collaboration mode and shows an approval card; `requestUserInput` shows
your question card; `/compact` compacts the thread; and Codex's own classic
terminal (`codex resume`) syncs any turns back into the chat when you return.
A secret saved during a Codex chat (`amarchy secret ask`) reaches its commands
run as `amarchy secret exec -- <command>`; it knows to.

## Claude knows it's in amarchy

**Preview.** What a chat serves for you to look at (a dev server) is its
**preview**. Its Claude registers it once, with the command that serves it, its
address and the ports it takes:

```sh
amarchy preview --run 'pnpm dev --host 127.0.0.1 --port 5180' https://amarchy.tail1234.ts.net:5180 \
  --port 24680 --stop 'docker compose down'
```

**Over HTTPS.** Its server listens on `127.0.0.1`, and while it runs amarchy has
`tailscale serve` put its ports (the address's and each `--port`) on your tailnet
over HTTPS, each at the same number. That's HTTP/2, which is what makes a dev
server fast on your phone: its page is hundreds of files, and over plain http a
browser fetches them a few at a time, each a round trip to the machine (a Vite app
took 16 s at 148 ms away; 3 s this way). It needs HTTPS certificates on your
tailnet, which the app already does (`amarchy app on`). A preview registered the
old way (`http://amarchy:5180`, its server on the tailnet address) works as it did.
The server and its live reload must listen on `127.0.0.1` only: amarchy says so
when one doesn't, or its log says a port was in use.

amarchy runs the command as a systemd user service of the chat's own
(`amarchy-preview-<chat>`), outside Claude, so the chat sleeping doesn't stop it;
capped at 2 GB of memory (`--memory`), and among the first things the kernel kills
when memory runs out, before any chat. A **Preview** button appears on the chat's
head and its card, and stays whichever reply you're on:

| It says | When | A tap |
| --- | --- | --- |
| **Preview** | it answers | opens it |
| **Start preview** | it isn't running (stopped, the machine restarted) | starts it where you are: the button turns and says **Starting…**, and a toast says when it's ready (a tap on it opens it) |
| **Starting…** | its service runs, nothing answers yet | its sheet: what it writes as it comes up |
| **Preview failed** | it stopped with an error | its sheet: what it wrote, **Try again**, **Ask Claude to fix it** |
| **Restart preview** | an address only (registered before, or a deploy) and nothing answers | asks its Claude to start it (and register it) |

**Several.** A chat can serve more than one thing to look at (an app and its
admin, a storybook): its Claude registers each with a name (`--name Storybook`),
and each runs as a service of its own (`amarchy-preview-<chat>--<name>`), with
its own ports and log. The button is then **Previews ▾**: a tap opens a dropdown
under it, each preview by its name with where it stands (**Open**, **Not running:
start it**, **Starting…**, **Failed: see why**), and a tap on one does what its own
button would. It turns while one starts and is red when one failed. A tap outside
or Esc closes it without pressing anything else; from the keys (`Ctrl+Alt+O`,
Enter on it) it opens with its first one lit, ↑ ↓ to move, ↵ to open.

The chat's menu has **Preview…** (**Previews…** with several: pick one): its sheet,
with where it stands (memory, since when), its command and ports, what it wrote, and
Start, Restart and Stop. Details shows each too, and **Automations** lists every
preview running with its memory.

It stops by itself after **3 hours unused** (`--idle`): nobody had its page open,
and the chat sat idle. **Complete** stops it (every one, with several; its `--stop`
command too) and checks it's really gone: its service, and every one of its ports free. If something still
holds one, the chat stays open and says what: **Ask Claude to stop it**, then
complete it. A preview served elsewhere (a deploy) is an address only:
`amarchy preview <url>`. `Ctrl+Alt+O` (on the board: the chat lit's) opens it.

Each chat's Claude starts knowing where it is: which chat, worktree and branch it's
on, where the project's main checkout is, and that the terminal runs the project.
amarchy's `SessionStart` hook tells it, and does so again after a `/clear` or a
compaction. The **amarchy skill** (`skill/SKILL.md`, which `install.sh` links into
`~/.claude/skills`) has the rest, loaded only when the work calls for it:

- what it can do with the CLI: restart the dev server with `amarchy run`, see the
  other chats, ask you for a secret;
- what it leaves to you: anything that changes what you see, and closing its own
  chat;
- how to merge back into main (**ship**);
- how to talk to the other chats: they are Claude Code instances too, so Claude can
  message them with Claude Code's `ListAgents` and `SendMessage` (`amarchy list`
  gives each one's `agent` name for that), and start a new chat with a task of its
  own (`amarchy new <project> [name] --prompt "..."`).

Claude and the terminal also carry the chat's id in their environment: `AMARCHY=1`,
`AMARCHY_SESSION` (its id) and the variables run commands get (below). So scripts
can tell too, and from there `amarchy run`, `rename` and `close` act on that chat.

## Theme

The look is the app's, on every phone and browser of yours, and it's picked in the
app: **Settings → Look → Theme, font, wallpaper…**, or the amarchy menu
(`Ctrl+Alt+M`). Every phone and browser wears it at once.

- **Theme**: Omarchy's 23 themes (Tokyo Night, Catppuccin, Gruvbox, Nord, Rosé
  Pine, Hackerman...), each a card in its own colors with its wallpaper. A theme
  colors the app, the terminals (the chat's and Claude's) with its 16 terminal
  colors, and Claude Code itself in the chats started after it (its own theme,
  `custom:amarchy`).
- **Font**: JetBrains Mono (Omarchy's), Caskaydia Mono or Fira Code, the Nerd Font
  builds with the icons the list uses, or System (the device's own monospace, SF
  Mono on Apple's).
- **Omarchy (live)**: your Omarchy desktop's own look, as it is now (see
  [On Omarchy](#on-omarchy)): it changes when the desktop's does. Picked, it
  wears the desktop's font too. In the desktop app on that desktop, its
  wallpaper is the desktop's own, behind the window, never drawn twice.
- **Wallpaper**: one of Omarchy's own for the theme, every one Omarchy ships with it
  (a little picture of each to pick from; a theme remembers which), your own
  (choose a picture: it's cut to a phone's screen and a computer's, in the browser),
  or none. The app is a window over it with the gaps around it and a see-through
  background.

  Omarchy's wallpapers aren't amarchy's to hand out, so the host fetches them from
  Omarchy's own repository on GitHub (`basecamp/omarchy`, at the commit
  `themes/backgrounds.json` names, each checked against its hash) and keeps them in
  `~/.local/state/amarchy/wallpapers`, with a phone's cut and a thumbnail of each.
  `install.sh` starts that in the background (about 60 MB) and the app does when one
  is missing; the picker shows how far it is, and what couldn't be fetched, with a
  button to try again (`amarchy theme --refresh-wallpapers` on the host). Once they're
  there it needs no internet. Until one is, its theme wears a wallpaper drawn for it.

On the host, `amarchy theme` does the same:

```sh
amarchy theme --list                          # the themes, fonts and wallpapers, and what's worn
amarchy theme nord --font "fira code" --wallpaper ~/beach.jpg
amarchy theme retro-82 --wallpaper "zen boat"
amarchy theme --show                          # what's picked now
```

The host keeps what's picked in `~/.local/state/amarchy/app/theme`; the themes and
fonts are amarchy's (`themes/`, `fonts/`, with their credits). A look an Omarchy
desktop sent the app from before stays in the list as a theme of its own, marked
"yours", with its colors and its wallpaper, and `amarchy migrate` keeps it. With
nothing ever picked, the app wears Tokyo Night.

How it stays yours: the app listens on the host's localhost only, and `tailscale
serve` puts it on your tailnet over HTTPS, never on the internet (it's not Funnel).
Tailscale tells it who each request comes from, and it answers only the Tailscale
account that owns the host (to let in others, list their logins as `APP_USERS=` in
`~/.config/amarchy/host`). It only takes changes from its own pages, so a website
open on your phone can't drive your chats. A process on the host itself could talk
to it as you, but anything running as you there can drive the chats anyway.

## Sound

The chime plays in a computer's browser, while the app is open, when a chat needs
you or is done. A phone's notifications ring with the phone's own sound. Pick the
chime in the app: **Settings → Sound**, which plays each sound as you tap it, or as
the keys land on it. The host keeps the pick, for the chats, your assistant or each agent, and
**Add your own…** there uploads a file from the phone or the computer into
`~/.config/amarchy/sounds/`.

```sh
amarchy sound              # what it is now
amarchy sound tine         # set one: kalimba (the default), vibraphone, tine, fairy, ocean, elementary, herald
amarchy sound --list       # every sound: amarchy's, then yours
amarchy sound off
```

Any sound of your own works: put a `.wav`, `.ogg`, `.oga`, `.opus`, `.flac` or `.mp3`
in `~/.config/amarchy/sounds/` and it shows up in the list under its file name. One
named like one of amarchy's replaces it. Keep it short: it plays in full with every
notification. A browser plays the chime while the app is open; the Ogg ones are made
WAV for it once (Safari plays no Ogg).

`alerts` decides what the other chats tell you about:

```sh
amarchy alerts needs-you   # the default: a chat tells you only when it asks you something
amarchy alerts all         # when one needs you and when one is done
amarchy alerts assistant   # nothing but your assistant and your agents
```

With `needs-you`, a chat that asks a question or a permission notifies you (a
permission, once none of [your agents](#permissions-your-agents-answer) answered it); one
that's done doesn't, and is marked done in the list (the filled check) until you
open it. **Settings → Tell me** in the app is the same setting.

Done is a turn that ended on its own. A new chat is at work from the moment you
make it until its first turn ends; one that only started, or that you stopped,
isn't done, and says nothing.

`sounds/CREDITS` says where amarchy's come from; `sounds/make.py` makes its own
ones again.

## Dictation

The mic button by a box in the app (a chat's, the new-chat box) writes what you say
into that box: hold it while you speak, or tap it and tap again when you're done. The
words come up as you talk, and the box is yours to edit and send. Two things can
write them down; the app takes the first one there is, and **Settings → Dictation**
on each phone or browser picks another:

- **On the host** (`amarchy dictation setup`, or **Set up dictation on the host** in
  Settings). A speech-to-text model on the host, NVIDIA's
  [Parakeet TDT 0.6B v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) through
  [transcribe.cpp](https://github.com/handy-computer/transcribe.cpp) (the engine
  Hex and Handy write speech down with), writes it down. It knows 25 European
  languages, Spanish and English among them, and tells them apart by itself: dictate
  in either, or start in one and go on in the other after a pause. It costs nothing,
  and the audio never leaves your machines. Nothing to install or build, on x86_64 and
  aarch64 Linux alike (an Apple Silicon Mac on Omarchy too): the engine comes with
  amarchy (a release of transcribe.cpp pinned by its hash, its CPU code, about 20 MB;
  the package carries it, a checkout's `install.sh` fetches it), and the model (740
  MB) is fetched the first time it's wanted, into `~/.local/state/amarchy/dictation`.
  The model is loaded (about 1 GB of memory) when a dictation starts, while you
  speak, and let go of ten minutes after the last one. It writes with as many of the
  processor's threads as are free at that moment: on a busy server (other chats'
  builds and tests) more would only wait on each other. While you talk, each piece between your pauses is written down
  for you to see; what's kept is written again from longer stretches with their
  context, and once you let go the text is there in about half a second.
- **On another machine of yours**: a host without the model (not set up yet, or a
  laptop you'd rather not give 1 GB to) sends what you say to a paired machine that has
  it ([Machines](#machines)), a server first, over your own tailnet; the words come back
  as they would from the host itself. Nothing to set up: pair them, and the mic works.
  Settings → Dictation says which machine writes it down, and that machine's
  `amarchy dictation log` says for which one.
- **This browser's**: the browser's own speech recognition (Web Speech: Apple's in
  Safari, Google's in Chrome), in one language you pick in Settings, and sending what
  you say to Apple or Google. It's the fallback where no machine of yours has the
  model. Not in the home-screen app on an iPhone, where WebKit's often hears nothing,
  nor in the desktop app on Linux (its WebKitGTK has none).

The mic is always there, and the model comes with your first tap on it: a host
without it fetches it then, by itself (*Getting dictation ready on your host: 770 MB,
once*). A ring around the mic fills as it comes (a tap meanwhile says how far, and
Settings → Dictation too), and *Dictation is ready* says when you can speak. Where the
tap can dictate some other way meanwhile (another machine of yours, this browser's
own recognition), it does, and the host's model comes behind it; a phone or browser
set to **This browser's** in Settings never fetches it. Where the mic can't work (a
processor amarchy has no engine for, or the desktop app on a computer without
GStreamer's microphone, `gst-plugin-pipewire`), it's dimmed, and a tap says why in a
line, with what to do: **Set it up** (Settings → Dictation), or **Copy the command**
that installs what's missing.

The keyboard's own dictation (its mic key) works in every box too. On a computer,
`Ctrl` twice dictates into the chat's box: tap `Ctrl`, then hold it while you speak
(let go and it's written down), or tap it twice and tap `Ctrl` again when you're
done. Only `Ctrl` alone counts: `Ctrl+C` twice never dictates. `Ctrl+Alt+D` does
the same (not `Alt+Space`: that's Omarchy's own dictation, which types into the box
as well). The phone asks for the microphone the first time you dictate, in that
very tap (an iPhone starts the audio only once your finger lifts, so the microphone is
asked for first, and the audio started on the lift), and a microphone that gives only
silence once held is opened afresh on the spot. `amarchy dictation log` lists each
dictation, and each one whose microphone didn't start, with why.

How the host did on recordings with known text, on this project's 16-vCPU server
(October 2026, through whisper.cpp then; transcribe.cpp writes the same words, three
to four times faster on a busy server: JFK's 11 seconds in 3.6 against 14.1): 2.5% of
the words wrong in Latin American Spanish (Google's FLEURS, 15 clips), 8.5% in English
read by native Spanish speakers (the Speech Accent Archive, 13 speakers), writing
about 10 seconds of speech per second. Whisper small did 3.4% and
9.3%, three times slower; Whisper large-v3-turbo 1.7% and 6.9%, but slower than real
time on that CPU (a 10-second dictation would take 15 to write down).

```sh
amarchy dictation [--status]          # whether it's set up, where it's written down, and how to set it up if not
amarchy dictation setup               # fetch the engine (about 20 MB, where no package brought it) and the model (740 MB)
amarchy dictation log [--json]        # the last dictations, from any phone or browser: which way, for which machine, what came of it
amarchy dictation transcribe [--on <machine>] <file>   # write down a recording, as a dictation would be (here, or where it goes)
amarchy dictation remove              # delete the model and the engine fetched here
```

## Secrets

A key or password a project needs (an OpenAI key for its tests, a Stripe secret) is
given in the app, never in the chat: the transcript keeps everything said there, and
Claude reads it all.

- **Claude asks**: when it needs one, a chat's Claude runs `amarchy secret ask
  OPENAI_API_KEY --why "..."` (the amarchy skill tells it to, instead of asking in the
  chat). The chat needs you, as for a question (a notification says what for), and
  shows a card: *Claude needs your OpenAI API key*, why, a password field (**Show** to
  check it), for this project only or **All projects**, and **Save** (or **Don't give
  it…**, with why if you like). Claude hears only that it's saved, or what you said.
- **You add one**: **Settings → Secrets…** lists them by name (never a value), each
  with **Forget**, and **Add a secret…** (a name, with the usual ones to tap, its
  value, for which project). A chat's menu has **Add a secret…** too. Or on the host:
  `echo "$value" | amarchy secret set NAME --project <name>` (or `--all`; in a
  terminal it asks for the value).
- **Kept** in `~/.config/amarchy/secrets/` (a 0700 folder, 0600 files), outside every
  repo, so nothing commits them: `projects/<project>.env` for one project, `all.env`
  for every one (a project's own wins).
- **Delivered** by name, as environment variables (`$OPENAI_API_KEY`): to Claude's
  commands from the next one, no restart (Claude Code sources them before each Bash
  command); to the chat's terminal from its next prompt (bash: other shells when the
  terminal starts); to its run commands (`amarchy run`). A program already running (a
  dev server) gets one when it starts again (**Run**). Forgotten, it's gone from each
  the same way.
- **Never shown**: Claude can't read the folder (its Read and Edit of it are denied, a
  command reading it is refused), the app masks a secret's value wherever it would
  show (the chat, notifications, the chat engine's log), and `amarchy secret list`
  prints names only.
- **`ANTHROPIC_API_KEY` is refused** (and Claude's other credentials): with one in its
  environment Claude Code bills that API account instead of your subscription. A
  project that calls Anthropic's API keeps its key under a name of its own.

```sh
amarchy secret ask NAME [--why "..."] [--all] [--again]   # from a chat's Claude: the card, and wait
amarchy secret list [--json]                              # names, and for which project
amarchy secret set NAME [--project <name>|--all]          # its value from stdin
amarchy secret forget NAME [--project <name>|--all]       # also: secret rm
```

## Today

**Today** is the app's home, the same on the phone and on a computer: the board,
its bar (the **Ⓐ**, **Agents** | **Projects**, the search, **New chat**: a **+** on
the phone; your score by the search), then the tab you're on. It's what to do, without reading
any chat, each thing on the card of whoever needs it (never on a tab of its own), and
each tab with its number (the agents that wrote to you; the chats in Now):

- **What's your move** is on its card, with its buttons: what a chat asks you (tap
  one and the answer goes to the chat; **Other…** opens it to say more), a
  permission's **Allow** and **Deny** (while one of [your agents](#permissions-your-agents-answer)
  looks at it, the card says so and isn't your move), a secret to give (**Answer** opens the chat
  at its card), a chat that's blocked: on Projects, lit as yours. What an agent
  needs from you is a line on [Todo](#todo). The people to
  chase today and your commitments due by tomorrow (late ones in red) are your
  assistant's, on its board, with their buttons (**Follow up**: it drafts the
  message).
- **Finish**: a chat exists to reach its goal and be closed. A chat whose goal is
  reached says **Done** with **Complete mission**; one stalled two days or more
  offers **Ask status** (it asks the chat where it stands, and to finish or say what
  it needs) and **Complete mission**. With two or more done, **Complete all** on the
  Projects head. A close with nothing to lose happens at once, with **Undo**; one
  that would lose work not committed (or that amarchy runs from) asks first.
- **At work**: a chat Claude is on says **Working** on its card, where it is. A chat
  whose turn ended while what it started still runs (a test run, a helper) is at
  work too: **Running · what runs**, never Done, and completing it asks first, as it
  would stop the run. A dev server it left serving doesn't count: it never ends. A
  watch that ends (`gh pr checks --watch`, "until they finish") is a run.

Closing a chat is completing its mission (**Complete mission**, wherever Close used
to be): your theme's colors burst over your wallpaper, a tick lands, **MISSION
COMPLETE**, how many you've merged today and how many still need you, a short
fanfare (not when your chimes are off), and **Next mission**. Undo stays under it.

What you answer, allow or close goes after a few
seconds with **Undo** at the bottom of the screen, so a slip costs nothing. A close
goes at once if you leave the app meanwhile. One that can't finish (something wrote
to its worktree as it closed) comes back by itself, its card saying **Didn't close**
and why, and isn't counted as completed; **OK** takes that off. A chat you
open from the board comes back to the board once you send it something. Held down
on the phone (a right click on a computer), a chat's card opens its menu: pin, for later,
name, commands, **Complete mission**.

Each chat knows its goal and where it stands because every reply ends with a goal
block (amarchy's reply format asks for it): the goal in a sentence, and working,
waiting, blocked or done. It isn't shown in the reply: the goal is under the chat's
name, and a done chat shows **Done · Close chat** over the box you type in.

Your commitments come from a **loops file** of yours (a Markdown file your assistant
keeps), one loop a line:

```text
- [ ] 2026-10-30 · Demo to Felipe · nudge 10-29 · → log/2026-10-27.md
- [ ] waiting · Felipe · the valuation doc · since 10-23 · chase 10-27
- [ ] someday · Pick a gym
- [x] 2026-10-20 · a loop that's done
```

The file stays on the machine of the assistant that keeps it; what it says shows on
every machine paired with it, a line two of them have only once.

```sh
amarchy today --loops ~/notes/loops.md   # Today reads your loops from there (Settings → Today too)
amarchy today --loops off                # no loops file: Today shows your chats only
amarchy today [--json]                   # Today in a terminal
```

Today only reads that file. **Done** on a loop, **Follow up**, **Ask** and
**New chat** go to [your assistant](#your-assistant) as a message (`Loop done: …`,
`Chase Felipe on: …`, `About this loop: …`, `Start a session for this loop: …`
with your note, if you wrote one), and it ticks the line and keeps the file; the
loop shows **Sent** until it does. **New chat** has your assistant start a chat
just for that loop, with its brief, and write the chat on the loop's line
(`(chat jaken-adidas-refund)`): from then on the loop has **Open chat** instead.
Today adds no notifications of its own.

## Automations

**Automations** (the clock beside the gear in the phone's list; on a computer the
clock in the list's bar, or **Automations** in the Amarchy menu; and Settings) lists
what runs for you by itself on the host: every systemd user timer, your projects'
scheduled jobs and amarchy's own (**Sleep**, **Updates**). Grouped by whose it is (the
project its unit file or its program is in, amarchy's own last), each one says what it
does, when it runs ("Every 15 minutes, 7:00–21:45", "Weekdays at 18:00"), when it runs
next and how the last run went. The clock wears a red dot while one's last run failed.
Tap one for:

- what it does, when, next, its last run (when, ok or why it failed, how long it took)
  and its last ten runs as marks;
- **Run now**: its job, at once, whatever its schedule;
- **Pause…** (it asks first) and **Resume**. Paused, it doesn't run, not even after a
  restart, until you resume it. Nothing is changed or removed: the timer is stopped,
  and a drop-in of amarchy's own (`~/.config/systemd/user/<timer>.d/zz-amarchy-paused.conf`)
  keeps it from starting again, even when a project's install enables it. Uninstalling
  amarchy leaves what you paused paused, and says how to resume each one;
- the timers it armed for itself, under it (a meeting's push and ring under the job
  that reads the calendar), rather than in the list;
- its recent log (the journal's lines for it, systemd's own in grey, errors in red).

It's generic: amarchy knows nothing of a project's jobs. A unit explains itself with
lines systemd ignores (any `X-` key), in its timer or its service:

```ini
[Unit]
Description=Jaken: heartbeat every 15 minutes, 07:00-21:45
X-Amarchy-Name=Heartbeat
X-Amarchy-About=Quick checks every 15 minutes during the day, silent unless something's up.
# Also, if you like:
# X-Amarchy-When=Every 15 minutes, in the day     (else said from OnCalendar=)
# X-Amarchy-Owner=Jaken                           (else the project the unit is in)
# X-Amarchy-Children=meet-*.timer                 (the timers it makes, with systemd-run: shown under it)
```

Without them, `Description=` is its name (less the project's "Jaken: " before it). A
timer made with `systemd-run` shows its `--description`. The system's own timers
(`/usr/lib/systemd/user`, as systemd-tmpfiles-clean) aren't listed unless they have
such lines.

```sh
amarchy automations [--json]          # each one, as the app lists them
amarchy automations log <timer>       # its last lines in the journal
amarchy automations run <timer>       # run its job now
amarchy automations pause <timer>     # until it's resumed, even across restarts
amarchy automations resume <timer>    # back on its schedule
```

## Your assistant

One chat can be your **assistant**: a Claude that keeps your day rather than writing
code (it briefs you in the morning, reminds you of meetings, answers on your phone).
With thirty coding chats in the list it would get lost among them, and so would what
it tells you. So it has a place of its own:

```sh
amarchy assistant <id> [--name <name>]   # this chat is your assistant (named after its project unless you name it)
amarchy assistant                        # which one it is: id, then name
amarchy assistant off                    # a chat like the others again
```

- **In every list** it comes first, above the groups, as a messaging app lists a
  conversation: its picture (an imp of a retainer with his staff of two heads,
  `app/assistant.svg`, or yours), its name, its last message under it (**typing…**
  while it works, what it asks you when it does, with the answers right there), when
  it wrote, and a dot when it has something new for you. Opening it anywhere (the
  phone, the browser) clears it everywhere. Its chat is a
  messaging app's too: see [Chatting with your assistant and your
  agents](#chatting-with-your-assistant-and-your-agents). The box says "Message
  Jaken".
- **It always tells you** when it needs you or is done, whatever `amarchy alerts`
  lets through of the others: under its name and picture (in a computer's browser it
  stays until you dismiss it), with what it said as the body (its first words),
  and with a chime of its own, `herald` (a knock of the staff and two horn notes;
  `amarchy sound --assistant <name|off>` picks another). What it sends with `amarchy
  notify` goes under its name too, and a tap opens it. Chrome (Android, a computer)
  shows its picture by the notification; an iPhone and Safari on a Mac always show
  the app's icon instead, whatever a notification asks, so there its name is what
  sets it apart.

Its picture can be yours rather than amarchy's imp:

```sh
amarchy assistant --picture ~/Pictures/jaken.png                    # the middle of it, as big as it goes
amarchy assistant --picture ~/Pictures/jaken.png --crop 400,0,990   # the square at x 400, y 0, 990 pixels across
amarchy assistant --picture off                                     # amarchy's own again
```

It's cut round and square (with ffmpeg, else ImageMagick) and kept in
`~/.config/amarchy` (`assistant.png`, and `assistant-192.png` for the phones'
notifications), not in amarchy. Every list shows it, and the notifications. It goes by
a hash of itself, so a new one shows at once everywhere, the phone's saved copy of the
app included.

In the app all of it is a chat's menu away (its ••• on the phone, a hold on its card on
the board, or the menu in a browser): **Make it my assistant…** with its name, and on your
assistant **name, picture, chime…**: rename it, pick its chime, go back to amarchy's
imp, or **Not my assistant any more**. **Choose…** a picture from the phone's photos or
the computer, drag it into the circle and zoom (the slider, the wheel, two fingers, or
the arrows and `+`/`-`), and the page cuts it there and sends the host what's in the
circle. **Settings** has your assistant too.

## Your agents

Your assistant isn't the only chat that should live on. One that keeps your social
media, one that watches your inbox for a client: each has a job of its own that never
finishes, and each would get lost among the coding chats just as your assistant would.
Make them **agents**:

```sh
amarchy agents <id> [--name <name>]          # this chat is an agent (named after its project unless you name it)
amarchy agents                               # your assistant, then your agents: id, emoji and name, tone
amarchy agents --json                        # with each one's role, emoji, tone, soul, chime and picture
amarchy agents --all [--json]                # every machine's, each with its machine
amarchy agents <id> --emoji 🔥 --tone "proud, grumpy fire demon under contract"
amarchy agents <id> --soul calcifer.md       # who it is in full (- reads it from stdin; off for none: it writes its own)
amarchy agents <id> --emoji off --tone off   # none: it offers you three again
amarchy agents <id> --picture <file> [--crop x,y,size] | --picture off
amarchy agents <id> --sound <name>|off       # its chime
amarchy agents <id> off                      # a chat like the others again (its picture deleted)
amarchy agents ja:calcifer-calcifer --emoji 🔥   # one on another machine of yours (its name, emoji, tone)
```

An agent has everything your assistant has but your loops file (Today's loops and
their **Done**, **Follow up**, **Ask** and **New chat**, and Monday's recap stay your
assistant's); it has [boards of its own](#your-agents-boards) instead:

- **Its place**: on top of the home's **Agents**, right under your assistant, in
  the order you made them, whatever it does (asking you, it stays there, with the
  answers on its row). Its row is a conversation's, as your assistant's is (its
  picture, its name, its last message, when, a dot when something's new). What it
  needs you to do is on [Todo](#todo).
- **Its missions**: a chat it starts because you asked for one (`amarchy new --asked`
  from its chat, or from a mission of its) is its mission, and so is any chat in its own folder. It
  shows on Projects with your other chats, its agent's face on its card. It asks you
  on its own card, never through the agent, and the agent gets an automatic message
  when it says it's done and when you complete it (from the mission: **From** it),
  so it carries on with what that unblocks, or says nothing (`NO_REPLY`). `amarchy
  new <project> --by <agent>` makes one of another agent's.
- **Its chat is a messaging app's**, not a working chat's: see [Chatting with your
  assistant and your agents](#chatting-with-your-assistant-and-your-agents).
- **Who it is**: a character, as OpenClaw's IDENTITY.md and SOUL.md give an agent.
  Its tone is who it is and how it talks, in a line ("proud, grumpy fire demon under
  contract", 120 characters at most). Its soul is who it is in full, a few short
  paragraphs (3000 characters at most): where it comes from, how it thinks, its world
  (the people and places of its life, each standing for a piece of its job: who its
  timers, scripts and boards are), how it talks, and what it never does. Its emoji (one:
  🔥) is for chatting: it uses it in its own messages, as a person uses theirs while
  texting. None of them is an icon: its picture and name show it in the app and by its
  notifications.
- **It plays that character for real**, not as an emoji and a catchphrase on top of an
  assistant's reply. amarchy hands its Claude the tone, the soul and what playing a
  character means, with the format it writes in, at every start and through compactions:
  think as the character (its worldview, its way of solving things), let its world stand
  for the work, improvise (never the same line twice; catchphrases and the emoji are
  seasoning), keep its heart on your side, and never trade a fact for a line: numbers,
  commands, links and what failed stay exact, and what it writes for others (a post, an
  email) is in the voice that needs. Its project's own instructions (its `CLAUDE.md`)
  can say more about its character. A change starts its Claude again once idle, the same
  conversation, as who it is now.
- **It picks it with you.** Until it has a tone and an emoji, the next time you write it,
  it says hi and offers you three characters as buttons; it saves the one you tap (or
  your own idea), writes its soul for it and introduces itself: a new agent always starts
  that way, unless `amarchy new --agent <name> --emoji --tone [--soul <file>]` gave it
  one. One with a tone and no soul writes its own at its next turn (from its tone, its
  job and its project's instructions) and tells you in a message; read it, or rewrite
  it, in its sheet.
- **Its picture**: yours (cut round, kept in `~/.config/amarchy/agents/`), else its
  initial on its project's color, so two agents never look alike.
- **Its chime**: one of its own, picked as it's made from the chimes nothing else
  rings with (the chats', your assistant's, your other agents'), and yours to change.
- **It always tells you** when it needs you or is done, under its name and picture,
  whatever `amarchy alerts` lets through of the others (`assistant` there means your
  assistant and your agents alone). What it sends with `amarchy notify` goes under its
  name too.
- **It's never a mission**: no **Complete** on its card, its bar, its menu or its
  keys, no Done strip in its chat, never **Stalled** or new for your move, and its
  merges don't count on your score. Asking you something, it's your move like any chat.
  It sleeps when idle like every chat, and wakes when you or a timer write to it.

`amarchy agents <id>` takes your assistant's id too: its name, emoji, tone, picture
and chime set the same way (`--name`, `--emoji`, `--tone`, `--picture`, `--sound`). An
agent you make your assistant (`amarchy assistant <id>`) keeps its name and who it is,
and is no longer an agent.

In the app: **New agent…** (the Amarchy menu, **Settings → Agents**, the tour) makes
one from scratch: what it's called, its job (its first message; none, and it waits
for you to text it) and where it lives, a folder of its own (a new, empty project
named after it, the usual) or one of your projects; it's an agent from its start
(`amarchy new <project> --agent <name>`), its chat open. A chat's menu, **Make it
an agent…**, makes one of a chat you have (or your assistant, in place of the one
you have); on an agent, **who it is, picture, chime…**: rename it, set the tone, the
emoji it chats with and its soul (**Who it is**: the soul in a box of its own, read as
the sheet opens), choose its picture
(cut in the circle as your assistant's is), pick its chime, or **Not an agent any
more**. **Settings → Agents** lists them, your assistant first, and **Settings →
Sound** has a tab for each.

## Chatting with your assistant and your agents

Your assistant and your agents are people you text, not work you review. Their
chats look and read like a messaging app's, in your theme's colors and its square
corners; every other chat keeps the working view (the Briefing, the folded
sections, the steps, the buttons).

- **Bubbles**: what it says on the left, what you say on the right, square as every
  card of the app, each with its time in its corner; yours with ticks (one while it's on its way, two once its
  Claude has it). Several in a row sit close together. The day goes between them
  (Today, Yesterday, Monday, Nov 12).
- **Typing…**: while it works, three dots in a bubble at the end, and **typing…**
  under its name on the bar and on its row. No state box on the bar.
- **Its steps**: one quiet line in the middle where it worked ("Worked 2m · 14
  steps"), a tap away, never open by themselves. What it says between them is a
  message like any other.
- **What it didn't get from you**: what a timer, a script or another chat sent it
  (`amarchy send`, another Claude's message) is a quiet line in the middle,
  **Automatic** or **From** the chat that sent it, with its first words; a tap opens
  all of it. Your buttons (a task's, a loop's on Today) are yours: on the right.
- **Routines with nothing for you don't show**: when what a timer, a script or another
  chat sent it leaves nothing you'd want to see (a merge not worth a post, a check that
  found nothing), its Claude ends the turn with `NO_REPLY`, and that whole run is gone
  from what you see, as if it never ran: no message, no notification, nothing unread,
  its row and Today as they were. While a run like that works, the chat stays as it
  was (no typing…), and opens on what you and it said before, however long that run
  is; if it ends with something to say, it all shows at once, with what woke it. A run you started, or one that asks you something, always shows: `NO_REPLY`
  to it is sent back to be answered. Its Claude still has the run in its
  conversation (ask it what it skipped), and `amarchy quiet <id>` lists them, with the
  few words it said why. Working chats do the same. (OpenClaw's idea.)
- **The box alone**: its model, effort and mode menus show while you write.
- **How it writes**: amarchy starts its Claude with a format of its own (bin/amarchy
  `CHAT_FORMAT`): WhatsApp with superpowers. Several short messages rather than one
  long one, the answer first: a line holding only `---` ends a message and starts the
  next, and each is a bubble of its own (as it's written too). No brief, no headings,
  no goal block (it lives on). Markdown (bold, lists, tables, links) and its blocks
  are the same as any chat's (a link, a draft, a picture, an X post, a date, a
  chart), and a question with a few clear answers is buttons. The end of a turn
  sends back a message over 60 words (to split it), a heading, or a block that can't
  be drawn: you read it as it was until the one written again comes in, in its
  place, and then only that one (never both; if none comes, the turn stopped, it
  stays). A chat you make an agent (or your assistant), or one that stops being
  one, is started again once idle, the same conversation, with the format it writes
  in now.
- **Only you start chats**: an agent never makes a new chat by itself, so your list
  is only what you decided. One that thinks some work needs its own (code to write,
  something to build) says so, and starts it when you say yes (`amarchy new --asked`):
  its mission, which has the working view. amarchy refuses it otherwise, and always in
  a turn a timer, a script or another chat started. What you need to do later goes on
  your [Todo](#todo), a line with Done and Work with it.
- **One notification, until you open it**: whatever it writes or asks meanwhile waits
  in its chat; the next one comes after you open it (or answer
  from the notification). So does every other chat of yours. Only what an agent marks
  urgent (`amarchy notify --urgent`) goes anyway. Its row has a dot meanwhile, and the
  app's icon a mark: never how many. What comes while its chat is on your screen you've
  seen already; from the moment you leave it, what comes is new.

## Permissions your agents answer

A chat that stops at a permission doesn't wait for you when the answer is plain:
one of your agents looks at it first. It's the one whose mission the chat is, else
the chat that manages its project for you (below), else
your assistant, else another agent of that machine; never the chat itself, nor one
that's waiting on you too. It gets the whole request, why it stopped and what the
chat is working on, and it:

- **allows** it;
- **changes** the command and allows that one: it runs instead, and the chat's
  Claude is told what changed and why;
- **doesn't allow** it, with what to do instead;
- **leaves it to you**, with a line on the card that says what it does.

The limits it's given: allow only what touches nothing but that chat's own files or test
copies, once it checked that it does. Yours, always: production, money, sending
anything to people, and deleting what can't be rebuilt. And when it isn't sure.

While it looks, the chat isn't your move: its card says **Jaken checks it**, it
doesn't count on Projects and nothing notifies you. It has 5 minutes; then the
permission is yours, as any other. You can answer first at any time, on the same card,
and with the chat open on your screen it's you it asks. What an agent answered stays in the
chat where it happened, with who and why. Questions and plans are always yours.

```sh
amarchy permission              # what your chats wait for, and who looks at it
amarchy permission <id>         # the whole request
amarchy permission manager houston-os houston-2-planner "Houston manager"   # that chat answers a project's first
amarchy permission manager houston-os off                                    # nobody in particular again
amarchy permission agents off   # each goes straight to you (on: your agents first, the default)
```

**A project's manager**: when one chat runs a project's others for you (it plans, starts
them and merges), tell your assistant that it's the manager, or run the command above.
That project's permissions then go to it first, with the same limits, and it
answers that project's only; never your agents' own. While it waits on you, or once it's
closed, they go to your agents as before.

Only you turn it on or off: from a chat, it's refused. It's a rule your agents
follow, not a wall: they run as you on that machine, as every chat does.

## Todo

What you have to do, on the home's third tab, a line each: what your agents put up
for you, and your commitments that are due (your loops file, your assistant's). The
tab's number is how many there are now.

- **A line** has whose it is (its picture), what it is and when it's due, and two
  buttons. **Done**: it goes, with **Undo** for a few seconds, and its agent is told
  you did it. **Work with <agent>**: a box opens in the line, the keys in it. Write
  (or dictate) what you want ("cancel it") and send: the agent gets the line and what
  you said about it, and you stay on Todo, the line saying **Sent to <agent>** with
  **Open chat** beside Done. Send it empty and that agent's chat opens with "Let's work
  on: <the line>" sent, to go through it together. The line stays until it's done.
- **Tap a line** to read all of it: its note, its links, its board.
- **A board of cards that go through steps** (posts to review, leads to call) is one
  line, however many wait ("Post board: 4 for review"), with **Open**: the board.
- **What's due comes first**, then the one that's been there longest. The first
  you haven't sent has its **Work with** lit: start there.
- Under it, **Later**: your commitments with a day further on, open, so what's coming
  is in sight. Under that, folded: **Waiting on others** (who owes you something; the
  day to chase them comes, it's a line on top) and **Someday**. The number never
  counts those.
- **Several machines**: every machine's Todo has all your commitments, whichever one
  keeps the loops file. Their buttons go to the assistant that keeps them, there.
- A commitment's line is the first part of what your loops file says; what follows a
  ` · ` there is its details, shown when you tap it.
- **One notification for all of it**: a card your agent marks for your phone notifies
  you once, whoever put it up, and opens Todo; the next one goes after you've looked
  there. An agent's row and number are only for what it wrote to you.
- You can just tell the agent you did it, too: it takes the line down.

## Your agents' boards

A board is an agent's, of what depends on you. Your assistant and every agent of
yours keep them (an agent's posts to review, a lead to call, a form to sign), and you
work through them there, on the phone as on a computer: press a card's buttons,
**comment** on it (the agent answers by revising the card), **edit** it in place,
move it, or add a card for the agent to help you get done.

- **On the home**, a board with cards of yours is one line on [Todo](#todo), with how
  many wait and **Open**; a one-off task of an agent's is a line of its own. To give an
  agent something to do, text it.
- **A board, open** (`#/b/<board>`): from its line on Todo, or from its agent's menu. Its columns side by side on a computer, one at a time on the
  phone (their tabs, or a swipe sideways), every card, a box to add one in a column
  of yours, and **Message <agent>** to open its chat. **Back** or `Ctrl+Alt+←` is
  where you opened it from: Todo, or the agent's chat.
- **A card**: its title, its block as a reply draws it (a post as X shows it, with
  **Copy text**, **Copy image** and **Save video**; an email, a list, any block), its
  note, its links, its thread (what you said, what the agent answered, what was done),
  then its buttons, **Comment** (the bubble), **Edit** (the pencil) and its menu
  (**Move to**, **Rename it** for a post, **Take it down**). Keys: `1`–`4` its buttons.
- **Comment**: what you write goes to the card's agent as your own message, naming
  the card (`About “<card>” (board posts, card fs-12): …`), and stays on the card's
  thread. Its answer comes there too, and the card lights up, **Answered** or
  **Revised**.
- **A button**: its column's (the same on every card in it) or the card's own. It
  sends its message to the agent (`amarchy send`: an agent asleep wakes for it),
  moves the card, asks you for a word first (**Discard** asks why, and the reason
  goes with it), or does only that (quiet). Pressed, the card ticks and goes, with
  **Undo** for a few seconds.
- **A post's text is edited right in the post**, no Edit first: tap (click) in it and
  the caret is where you tapped; type. X's count shows live under it; past 280 it says
  so quietly ("Show more in the feed": Premium takes it), nothing marked red, and no
  spelling marks. It's saved when you're done: tap elsewhere, **Done**, or
  `Ctrl+Enter`; `Esc` puts it back. The pencil puts the caret at its end. Refused (the
  board's check, or the agent changed it meanwhile), what you wrote stays, with why:
  **Save** again or **Put it back**. **Rename it** (its menu) changes its title.
- **Edit** (any other card): its title and its text, in a box in its place.
  Saved, nothing is sent: the agent finds it on the card and in the log.
- **Approving is yours alone.** A column can need your approval (**Ready to post**): a
  card gets there only by your hand (a button, or **Move to**), never an agent's. Its
  approval says who (your Tailscale login), when, and the sha256 of exactly what it
  has, signed with a key only amarchy reads (in the secrets' folder); changed since
  you looked (the agent revised it a moment ago), your Approve is refused. Any change to it
  (your edit, the agent's revision) drops it, and the card goes back where it was. A
  board can have a check (its agent's lint): it runs on your edit and your approval
  first, and can refuse either, in its words. An agent's tools can't reach the app's
  board actions or the boards' files.

An agent keeps its boards with `amarchy board`:

```sh
# a board: its columns, in order; each column's buttons after it
amarchy board set posts --title "Post board" \
  --column "For review" --yours \
    --button "Approve" --to "Ready to post" --quiet \
    --button "Discard" --asks "Why discard it?" --to "Discarded" \
  --column "Ready to post" --approval \
    --button "Back to review" --to "For review" --quiet \
    --button "Posted by hand=Posted {key} by hand: {words}" --asks "Its link?" --to "Posted" \
  --column "Posted" --done \
  --column "Discarded" --done --button "Restore" --to "For review" \
  --check 'bin/fireship lint -'

# a card (prints its id); --key again changes it in place
amarchy board card posts --key fs-12 --title "Agents: stop babysitting" \
  --xpost - --handle ja818_ --media ~/x/fs-12.png --note "Slot: Tue 9:00" < post.txt
amarchy board comment posts fs-12 "Led with the hook, cut it to two lines"
amarchy board move posts fs-12 Posted          # never into a column that needs approval
amarchy board show posts [--card fs-12] --json # cards, threads, approvals {by, at, sha256}
amarchy board approved posts fs-12 --text post.txt   # exit 0 only if you approved exactly that
amarchy board log posts --json                 # every edit (before, after), press, reason, comment
amarchy board rm posts fs-12 | amarchy board drop posts
amarchy board list
```

- **Whose**: any of your team keeps boards (`$AMARCHY_SESSION`, or `--agent <id>`); a
  plain chat is refused. The one that makes a board is its lead: it hears what you do
  on a card of its own, as each agent does on its own cards.
- **Columns**: `--yours` (its cards wait on you: each lit on the board, a new one a dot on the agent's row), `--done`
  (finished: kept a month), `--approval` (above). Without columns a new board has
  **To do**, **Doing** and **Done**. A column's `--button <label>[=<message>]`
  (`{title}`, `{key}`, `{board}`, `{column}`, `{words}` in it; none:
  `<label>: “<title>” (board <b>, card <key>)`), `--to <column>`, `--asks <words>`,
  `--quiet` (nothing sent).
- **Cards**: a block the app draws (`--xpost <text|->`, or `--block <kind> --body
  <text|->` with `--attr <name>=<value>`), checked as a reply's are; a note, links
  (up to 3), buttons of its own (up to 4; one without `--to` moves it to the done
  column), `--until`, `--notify`. An agent's update over your edit is refused until
  it says `--over-edit` (it sees your text); `--base <sha256>` refuses one over any
  change since.
- **A script that acts on your approval** (posting it) checks `amarchy board approved`
  first. The hash is the card's block as JSON (`kind`, `attrs`, `body`), keys in
  order, no spaces, UTF-8.

### Your agents' tasks

A one-off (a post worth replying to now) is a task: a card on the agent's own board
(its id's: **For you**, **Done**), with buttons that answer it:

```sh
amarchy task add --title "Reply: @levelsio's AI-reply spam list" \
  --note "45 min old, 46 replies; worth it until 10:12" \
  --link "Open post=https://x.com/levelsio/status/123" \
  --button "Replied=Replied to https://x.com/levelsio/status/123" \
  --button "Skipped=Skipped https://x.com/levelsio/status/123" \
  --until 45m --key https://x.com/levelsio/status/123 --notify
# prints the task's id, e.g. 3fa9c1

amarchy task list [--agent <id>] [--json]     # what's open: id, agent, until, title
amarchy task done <id>... | --agent <id>      # take it down (or all of an agent's): nothing is sent
```

- **`--link [<label>=]<url>`** (up to 3; a bare URL is **Open**): the page in a new
  tab. The task stays.
- **`--button <label>[=<message>]`** (up to 4; none gives **Done**): pressed, its
  message goes to the agent and the task is done. Without a message it sends
  `<label>: <title>`.
- **`--until`**: a date and time (`2026-11-19T10:12-05:00`; the host's zone without
  one), a time today (`10:12`), or how long from now (`45m`, `2h`, `1h30m`, `1d`).
  Past it, the task goes by itself (red its last ten minutes; one with no time says
  how old it is). A button pressed just before still goes.
- **`--key`**: the same agent's task with that key is changed in place.
- **`--notify`**: a notification on your phones too, under the agent's name and
  picture; a tap opens its board. Not when you have one from that agent you haven't
  opened yet: one each, and the command says so.
- An agent has 30 open at most. One that's no longer an agent keeps its board out of
  sight; a closed one's tasks go. The search finds cards too.

## From scripts and agents

Two commands do what you'd do from the phone, for a script, a timer or another
chat's Claude (an assistant that keeps your day, say):

```sh
amarchy send <id> "<text>"                                     # to a chat's Claude, as if typed and sent
amarchy notify "<title>" "<body>" [--session <id>] [--urgent]  # to your phones
```

(An agent that needs you to do something puts it on a board of its own instead, a
card with buttons that answer it, under the agent on your home: `amarchy board card`
or `amarchy task add`, see [Your agents' boards](#your-agents-boards).)

**`amarchy send`** types the text into the chat's Claude the way the phone does
(pasted, then Enter), `-` reading it from stdin. It waits until Claude is free: not in
the middle of a turn, not asking you something (the text would answer it), and nobody
typing in its prompt. A chat whose Claude isn't running (asleep, exited, or after a
reboot) starts again with the message as its first one. Messages for one chat wait
their turn, so they arrive one at a time, in the order sent. It prints `sent to <id>`
once Claude has started on it, and fails (exit 1, saying why) if Claude wasn't free
within an hour (`--timeout <minutes>`) or the chat was closed. `--no-wait` returns at
once, leaving a process of its own to deliver it (a transient systemd unit, so it
outlives whatever called it); from the chat's own Claude it never waits, since the
turn it would wait for is its own. It needs no terminal, so a systemd user timer can
run it, e.g. a morning check-in:

```ini
# ~/.config/systemd/user/morning-brief.service
[Service]
Type=oneshot
ExecStart=%h/.local/bin/amarchy send jaken-jaken "Morning brief, please."

# ~/.config/systemd/user/morning-brief.timer
[Timer]
OnCalendar=Mon..Fri 07:30
Persistent=true
[Install]
WantedBy=timers.target
```

A routine doesn't have to decide whether its news is worth a message: send it, and
the chat's Claude decides. What leaves nothing for you to see it ends with
`NO_REPLY`, and you never see that run (see [Chatting with your assistant and your
agents](#chatting-with-your-assistant-and-your-agents)); `amarchy quiet <id>` lists them.

**`amarchy notify`** sends a notification of your own to every phone (and browser)
the app notifies, through the same Web Push as the app's own ones (`amarchy app
--test`). Tapping it opens the chat it was sent from (a chat's Claude sending it), or
`--session <id>`'s; from elsewhere, the app's list. A chat notifies you once until you
open it: a second one fails and says so, and its Claude writes it in the chat instead.
From outside any chat (a script of yours) each one goes. It fails too when no phone has
turned notifications on. `--urgent` always goes, and asks for all a web app may: a push sent at the highest urgency, and on a
computer's browser a notification that stays on screen until you dismiss it. iOS
gives a home screen app nothing more: an urgent one looks and sounds like any other,
stays silent in silent mode, and waits out a Focus that holds back the app's
notifications.

## Install

See [Quick start](#quick-start) for what it needs. `install.sh` is safe to run
again, and keeps a backup of every file of yours it changes (`<file>.amarchy-bak.<time>`,
the last three). It:

- links `bin/amarchy` into `~/.local/bin`, and a `wl-paste` that reads what you paste
  in the app, for the chats' Claude (unless the machine has one of its own);
- installs the amarchy skill for Claude Code (`~/.claude/skills/amarchy`), which
  `skill/` links, so it follows the checkout;
- adds two systemd user timers: `amarchy-sleep.timer`, which puts idle chats to sleep,
  and `amarchy-update.timer`, which keeps amarchy up to date;
- restarts the app if it's on, fetches Omarchy's wallpapers in the background, and
  says whether dictation is set up;
- on an Omarchy desktop, puts amarchy in its bar, its keys and its menu (see
  [On Omarchy](#on-omarchy)); elsewhere, takes away what an amarchy from before left
  there. It brings the state of an amarchy from before up to date (`amarchy migrate`).
- on a computer with a desktop, builds and installs the desktop app (see
  [The desktop app](#the-desktop-app)); an update builds it in the background.

`install.sh --host` does the same (it's from when there were desktops too), and
`amarchy app on` starts the app's service (see [Quick start](#quick-start)).

**Updates**: a timer runs `amarchy update` every 5 minutes, which pulls what was
shipped to GitHub into the checkout it runs from (only when it's on main, with nothing
uncommitted) and installs it. Open app pages offer to load the new one. `AUTO_UPDATE=off`
in `~/.config/amarchy/host` stops it; `amarchy update` does it now. `amarchy protocol-check`
runs the chat engine's test against the Claude Code installed, about three minutes and a
few cheap turns on your login, and records the result; a failure shows in Settings. The
update starts it when Claude Code has changed.

**As Arch packages** (`packaging/arch`: `amarchy-git`, and the desktop app's
`amarchy-desktop-git`), amarchy lives in `/usr/share/amarchy` and `amarchy setup`
is `install.sh`, run as you: it sets up your part (the timers, the skill, Omarchy's
pieces). A package updates with your packages, never from git; after an update
your part is set up again by itself within five minutes (`amarchy update`), and
the app reloads. `amarchy setup --uninstall` takes your part away before you
remove the package. How they're built and published: `packaging/README.md`.

`install.sh --uninstall` takes all of that out again (the chats' previews stop, and come
off your tailnet); your worktrees, your chats,
`~/.local/state/amarchy` and the secrets you gave in the app are left alone (the
installer tells you where the secrets are, so you can delete them).

Every install points all of it at the checkout it runs from. While it points at another
chat's worktree (that chat is trying its changes on the machine), `install.sh` says
whose it is and asks before replacing it; with no terminal to ask in (Claude running it,
a script) it changes nothing. `--force` goes on without asking. Closing a chat whose
worktree amarchy runs from puts amarchy back on the project's main checkout first, so
nothing is left pointing at a removed worktree.

## Configure

Everything you pick in the app is kept on the host (**Settings**): the sleep time, the
chimes, what tells you, your assistant, the look, the dictation way, the links, Show
terminals, and the projects' order. From the command line, the same settings are the
commands above.

The host's own settings are in `~/.config/amarchy/host`, one `KEY=value` line each:

| Setting | Default | |
| --- | --- | --- |
| `NAME=` | this machine's Tailscale name | How your devices reach what a chat serves. |
| `BIND=` | this machine's Tailscale address | The same. Without Tailscale, a chat serves on localhost only, and you forward the port (`ssh -L 3000:localhost:3000 <host>`). |
| `APP_USERS=` | (none) | Your other Tailscale logins the app lets in, besides this machine's owner (comma separated: yours on another tailnet). Also who a machine you pair with may belong to. |
| `TAILSCALE=` | (the system's, when it answers) | `own`: amarchy uses its own Tailscale node (`amarchy-tailnet`) even on a computer that has the system's (to try it; its service then needs `amarchy-tailnet run --beside-system`). |
| `APP_PORT=` | `7397` | The app's port, on localhost. |
| `APP_HTTPS=` | `443` | The port on your tailnet (443, 8443 or 10000). |
| `URL=` | `https://<this machine>.<tailnet>.ts.net` | The address your other machines reach this one's app at (see [Machines](#machines)). |
| `AUTO_UPDATE=off` | on | Stops the timer that keeps amarchy up to date. |

### Who gets in

- **Your phone and your browsers**, through Tailscale: the app's server listens
  on `127.0.0.1:7397` only, and `tailscale serve` puts it on
  `https://<this machine>.<tailnet>.ts.net`, saying whose request it is. Only your
  login gets in (`APP_USERS=`), and only the app's own pages can change anything
  (their `Origin`), so a website open on your phone can't drive your chats.
- **The desktop app on this machine** comes straight to `127.0.0.1:7397`, no
  Tailscale needed (it works offline). It reads the **local key**,
  `~/.local/state/amarchy/app/local.key` (made by the app's server, readable by
  you only), and opens `http://127.0.0.1:7397/local?key=<the key>`: that sets a
  cookie (HttpOnly, SameSite=Strict, for that port) and sends it on to the app,
  the key gone from the address. With the cookie it's let in from you only (the
  kernel says whose the connection is: another user on this machine is refused,
  even with the key), never through a proxy, and changes only from its own page
  (`Origin http://127.0.0.1:7397`). Delete the file and restart the app's server
  for a new key: every cookie made from the old one stops working. Don't open
  that address in an ordinary browser: its history would keep the key.

- **Your other machines** (see [Machines](#machines)), through this one's
  `tailscale serve` as you, with their name (`X-Amarchy-Peer`) and the key the
  pair shares (`Authorization: Bearer`): a web page can't send those. Through
  one machine, the app reaches a chat on another: `/api/m/<machine>/<path>` is
  `<path>` there (requests, event streams, terminals), and nothing passes a
  request on twice.

The app's server runs without Tailscale too: `amarchy app on` always starts it
for this machine (the desktop app), and puts it on your tailnet when Tailscale
is up with HTTPS certificates (else it says what's missing). It takes the
tailnet as soon as Tailscale is up, and keeps the last address and login
Tailscale gave while it signs in again.

Environment variables (set them where your login environment reads them, so that
the app's service and the chats inherit them):

| Variable | Default | |
| --- | --- | --- |
| `AMARCHY_WORK` | `~/Work` | Every git repo directly inside is offered. |
| `AMARCHY_WORKTREES` | `$AMARCHY_WORK/.worktrees` | Worktrees go to `<this>/<repo>/<name>`. |
| `AMARCHY_CLAUDE_ARGS` | `--permission-mode auto` | Extra arguments for `claude`. Unset, they come from `~/.config/amarchy/claude-args` when it exists (one line, e.g. `--dangerously-skip-permissions`), so every way a chat starts gets them. |
| `AMARCHY_SHORT_NAMES` | `on` | `off` to list chats by Claude Code's titles as they are, not cut down to "Keyword: a few words". |

Projects you add are the git repos in `AMARCHY_WORK`. A project's run command and
its saved commands are kept per project (`amarchy run --set` and `--save`), so every
chat of the project shares them.

## CLI

Every action in the app is a command, in the Omarchy spirit: anything you can do
with a tap or a key, a script or an AI agent can do too. Commands print results to
stdout (JSON with `--json`) and exit non-zero on failure. `amarchy help` lists them
all, and `amarchy <command> --help` (or `amarchy help <command>`) prints one
command's usage without running it; an option a command doesn't know is an error, so
a typo never acts on a chat. The CLI says **session** for a chat.

```
amarchy help [command]                the commands, or the usage of one

Projects (git repos directly inside AMARCHY_WORK):
amarchy projects [--json]             your projects and their session counts
amarchy projects --github [--json]    your GitHub repos (✓ = already added)
amarchy projects order [project...]   the order your projects come in: prints it, or puts these first
amarchy projects move <project> up|down|top|bottom
amarchy projects move <project> before|after <other>
amarchy add <owner/repo|git url>      clone a project (prints its path)
amarchy add --new <name> [--github]   start an empty project (and a private GitHub repo)

Sessions (chats):
amarchy new <project> [name]          create a session (a name like wobbly-bakunin if omitted); prints its id
amarchy new <project> [name] --prompt <text|->   the same, with the first thing its Claude is asked (- reads stdin)
amarchy new <project> [name] --model <model>     on that model (opus, sonnet, haiku, a model id) instead of the
                                      new chat's default (the app's new chat picks it; Opus until you do);
                                      a Gemini model (gemini-4-neon...) makes it a chat on Gemini; a Codex model
                                      (gpt-6.3-astra...) makes it a chat on Codex
amarchy new <project> [name] --effort <effort>   thinking that hard (low, medium, high, xhigh, max, ultra, persistent, auto) instead
                                      of the new chat's (the app's new chat picks it, beside the model)
amarchy new <project> [name] --agent <name>      one of your agents from its start, called that (the app's
                                      New agent); --prompt gives it its job
amarchy new <project> [name] --by <agent>        an agent's mission (from its own chat, its own): shown with
                                      its face, and it hears when the mission is done or completed
amarchy new <project> [name] --asked             from an agent's chat or a mission of its: you asked for this
                                      chat (refused without it: agents never start one by themselves)
amarchy send <id> <text|-> [--no-wait] [--timeout <minutes>]   a message for its Claude, once Claude is free
amarchy gemini [--json]               chats on Gemini (Google's Antigravity CLI): how it stands on this machine
amarchy gemini install | check        install or update agy / ask it which models you have
amarchy gemini env [KEY=VALUE...] [--unset KEY] [--clear]   what agy signs in with (~/.config/amarchy/gemini.env)
amarchy codex [--json]                chats on Codex (OpenAI's Codex CLI): how it stands on this machine
amarchy codex install | check         install or update codex / ask it which models you have
amarchy codex env [KEY=VALUE...] [--unset KEY] [--clear]   what codex runs with (~/.config/amarchy/codex.env)
amarchy list [--compact]              sessions as JSON, in list order (task, age, agent, engine...)
amarchy close [id] [--force]          close a session (the current one if no id); --force discards uncommitted changes
amarchy close <id> --dismiss          one that couldn't close (its card says why) stays: that off its card
amarchy close <machine>:<id> [--force]   the same for a chat on another machine of yours (or <id> --on <machine>)
amarchy rename <title>                name the current session
amarchy rename --id <id> <title>      the same for another; --reset goes back to the name from Claude's title
amarchy run                           run the project in the session's terminal (again: restart it)
amarchy run --show | --set <command>  the project's run command (guessed from the repo until you set one)
amarchy run <name>                    run another saved command of the project, the same way
amarchy run --save <name> <command>   save one; --forget <name> drops it
amarchy run --list                    the project's saved commands, name and command
amarchy priority [high|normal|low|up|down] [--id <id>]   high: pinned first in its project; normal; low: For later (prints it without a level)
amarchy sleep [id] [--force]          put a session to sleep (says why not when something would be lost)
amarchy sleep --all [--force]         every session that can sleep, except those open on a phone or in a browser
amarchy sleep --after [minutes|off]   how long an idle session waits before it sleeps on its own (default 1)
amarchy wake [id]                     wake a session without typing in it

The app:
amarchy app on | off                  serve the app on your tailnet (https://<this machine>.<tailnet>.ts.net), now and after every reboot
                                      (without Tailscale: this machine only, for the desktop app)
amarchy app [--status]                whether it's on, where, and how many phones and browsers it notifies
amarchy app --test                    send each phone a test notification
amarchy notify <title> [body] [--session <id>] [--urgent]   a notification of your own on each phone (and browser)

Machines (every machine's chats on one board):
amarchy machines [--json]             this machine, then the paired ones: name, label, address, on | off | update
amarchy machines add <name|address>   pair with another machine of yours on the tailnet
amarchy machines remove <name>        unpair (both forget the other)
amarchy machines rename <name> <label>   what the app calls a machine (kept on that machine)
amarchy machines icon <name> <icon>   a machine's icon: server, desktop, laptop, cloud, tower or mini
amarchy machines show icon|name       how the board shows a chat's machine
amarchy machines found [--json]       machines of yours that answer as amarchy, not paired yet
amarchy machines cloud [--json]       the cloud machines made here, in your own accounts: size, price, step
amarchy machines cloud providers | regions <p> | sizes <p> <region>   what each provider offers, its prices
amarchy machines cloud token <provider|tailscale> [--forget]   a provider's API token, or the one-off Tailscale key
amarchy machines cloud add [--provider p] [--region r] [--size s] [--name n] [--yes] [--wait]   make one (it costs money)
amarchy machines cloud status <name> | remove <name> [--move-chats|--lose-chats] [--yes] | user-data <name>
amarchy move [<id>] --to <machine> [--when-free] [--secrets|--no-secrets]   move a chat to another machine of yours
amarchy move [<id>] --check --to <machine> [--json]   what moving it would do; --cancel | --dismiss

On Omarchy (see On Omarchy):
amarchy open [<id>|<machine>/<id>|amarchy://chat/<machine>/<id>]   the desktop app at the front, on that chat
amarchy bar [--follow]                what the Ⓐ in the bar shows (JSON); --follow: again on every change
amarchy theme --omarchy [--force]     make "Omarchy (live)" from the desktop's look and send it to your machines
amarchy awake [on|off] [--json]       whether idle sleep is held off for the chats working here; off stops it
amarchy tailscale [--json] [--no-open]   Tailscale here, step by step: install, sign in, MagicDNS, HTTPS
amarchy ghostty [<id>] [term|claude]  a chat of this machine's in a Ghostty window (tmux attached to it)
amarchy key [<keys>|off|default]      the key that brings amarchy to the front on Omarchy (Super+Shift+R)
amarchy tailscale switch [<account>]  the accounts signed in here, or switch to one

Look and sound:
amarchy theme [--show]                print the theme, the font and the wallpaper
amarchy theme <name>                  wear one of amarchy's themes
amarchy theme --font <name>           the font
amarchy theme --wallpaper theme|<one of the theme's>|own|none|<picture>
amarchy theme --list [--json]         the themes, fonts and wallpapers, and what's worn
amarchy theme --refresh-wallpapers [--in-background]   fetch Omarchy's wallpapers that aren't here yet
amarchy sound [--show]                print the chime
amarchy sound <name> | off            set it (one of --list, or off)
amarchy sound --list [--json]         every sound: amarchy's, then yours

Your assistant, your agents and alerts:
amarchy assistant                     which session it is, or none
amarchy assistant <id> [--name <name>]   make a session your assistant
amarchy assistant off                 no assistant: a session like the others again
amarchy assistant --picture <file>|off [--crop x,y,size]   its picture
amarchy sound --assistant [name|off]  its chime
amarchy agents [--json]               your assistant, then your agents
amarchy agents <id> [--name <name>] [--picture <file>|off [--crop x,y,size]] [--sound <name>|off]
                                      make a session an agent, or change one (your assistant too)
amarchy agents <id> off               not an agent any more
amarchy alerts [all|needs-you|assistant]   what the other sessions tell you about (prints it without one)

Dictation:
amarchy dictation [--status]          whether it's set up, where it's written down, and how to set it up if not
amarchy dictation setup               fetch the speech engine (transcribe.cpp, about 20 MB, where no package brought it) and the model (Parakeet TDT 0.6B v3, 740 MB)
amarchy dictation remove              delete the model and the engine fetched here again
amarchy dictation log [--json]        the last dictations and how each went
amarchy dictation transcribe [--on <machine>] <file>   write down a recording, as a dictation would be

Today:
amarchy today [--json]                what needs you, what's due, who you wait on, each chat's goal and state
amarchy today --loops [<file>|off]    your loops file, or none (prints it without one)

Your agents' boards (amarchy board --help has every option):
amarchy board [list] [--json]         the boards: id, lead, name, each column's count
amarchy board set <board> [--title <text>] [--check <command>] [--column <name> [--yours|--approval|--done]
                  [--button <label>[=<message>] [--to <column>] [--asks <words>] [--quiet]]...]...
amarchy board card <board> [--key <key>] [--title <text>] [--column <name>] [--xpost <text|->]
                  [--block <kind> --body <text|->] [--note <text|->] [--link ...] [--button ...]   a card; prints its id
amarchy board move <board> <card> <column> | comment <board> <card> <text|->
amarchy board show <board> [--card <card>] [--json] | approved <board> <card> [--text <file|->] | log [<board>]
amarchy board rm <board> <card>... | drop <board>
amarchy task add --title <text> [--note <text>] [--link [<label>=]<url>]... [--button <label>[=<message>]]...
                 [--until <when>] [--key <key>] [--notify] [--agent <id>]   a task on the agent's board; prints its id
amarchy task list [--agent <id>] [--json]   what's open
amarchy task done <id>... | --agent <id>   take tasks down (nothing is sent)

Automations:
amarchy automations [--json]          what runs by itself (systemd user timers): what, when, next, last
amarchy automations log <timer>       its last lines in the journal
amarchy automations run|pause|resume <timer>   run it now; stop it until resumed; back on its schedule

Secrets:
amarchy secret ask <NAME> [--why <text>] [--all] [--again] [--timeout <seconds>]
amarchy secret list [--json]          the secrets' names and for which project (never a value)
amarchy secret set <NAME> [--project <name>|--all]
amarchy secret forget <NAME> [--project <name>|--all]   (also: secret rm)

Terminals and updating:
amarchy terminals [on|off]            Show terminals: whether the app shows the chats' terminals
amarchy protocol-check [--broker]     run the chat engine's protocol test for the Claude Code installed, and record it
amarchy update                        to the latest amarchy on GitHub (origin's main), and install it
amarchy migrate                       bring the state from before (a desktop's) up to date, once

Engine (for the chat engine's own use and for debugging):
amarchy agent engine <id> [chat|terminal] [--force]   which engine a session's Claude runs on
amarchy agent state|watch <id>        its live state (JSON) / everything Claude says, as it comes
amarchy agent send <id> <text|-> [--next|--now|--later]
amarchy agent answer <id> <request> allow|always|deny [why]     (your agents use amarchy permission)
amarchy agent interrupt <id> [--all]  Stop (--all: and drop what's queued)
amarchy agent mode|model <id> <value> switch the permission mode or the model
```

The app, the timers and Claude's hooks use the rest of the commands (`attach`,
`shell`, `hook`, `seen`, `paste`, `reap`, `held`, `shorten`, the `claude`, `asleep`
and `woke` steps of a chat's Claude pane). `amarchy help` lists them with what they do.

Run commands can use `$AMARCHY_PATH` (the worktree), `$AMARCHY_NAME`,
`$AMARCHY_BRANCH`, `$AMARCHY_REPO` and `$AMARCHY_ROOT` (the project's main checkout),
so one command fits every chat of the project. amarchy's own, to try a worktree as the
installed copy:

```
amarchy run --set '$AMARCHY_PATH/install.sh && systemctl --user restart amarchy-app'
```

A project can have more saved commands next to its run command, each with a name:
`amarchy run <name>` runs one, and the terminal's **Commands…** lists them. amarchy's
own, to put the installed copy back on the main checkout once a change is done:

```
amarchy run --save main '$AMARCHY_ROOT/install.sh && systemctl --user restart amarchy-app'
```

Trying a worktree while another chat's is the installed copy asks first (see
[Install](#install)), so one chat doesn't silently take over another's live build.

Each new worktree is pre-trusted in `~/.claude.json` so Claude starts without the
folder trust prompt, and the entry is removed again on close.

## License

[MIT](../LICENSE). The notification sounds in `sounds/` keep their own licenses,
listed in [`sounds/CREDITS`](../sounds/CREDITS).
