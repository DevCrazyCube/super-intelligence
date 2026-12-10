<div align="center">

<img src="app/si.png" alt="SI: a glossy violet ball with two eyes and a ring of pink and blue particles" width="112">

# SI

**One window for all your coding agents, and one agent that keeps an eye on the rest.**

[![Linux](https://img.shields.io/badge/linux-Arch%20%C2%B7%20Hyprland-6a4fd3?style=for-the-badge)](#install)
[![Runs Claude Code, Codex and Gemini CLI](https://img.shields.io/badge/runs-Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20Gemini-ab97ff?style=for-the-badge)](#what-it-does)
[![MIT license](https://img.shields.io/badge/license-MIT-e86bb0?style=for-the-badge)](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/si-dark.webp">
  <img src="docs/si-light.webp" alt="The SI tab. The sidebar lists New session, SI, Files and Agents, then five sessions, with the collision fix marked as waiting on you. On the page, SI, a glossy violet ball with a ring of particles, floats above its answer to What needs me?: it ran si status, si peek and si transcript, then says the collision fix in pixel-garden wants to run cargo test and can be answered from its chat, the dark mode in orbit is done with 4 files changed, the Codex export is running its tests, and the date-helper tests finished this morning" width="100%">
</picture>

</div>

## What it does

Running a few coding agents at once means a row of terminals, and sooner or later one of them has been sitting on
"Do you want to proceed?" for twenty minutes while you watched another. SI keeps them in one place:

| | |
| --- | --- |
| **Every session in one window** | Claude Code, Codex, Gemini CLI or a plain shell, each in any project. Read Claude Code and Codex sessions as a chat, use any session's real terminal, and see what it changed |
| **It notices when an agent waits** | A session that stops on a question is marked in the sidebar, and the question shows in its chat with its options as buttons |
| **SI, the agent over the agents** | The SI tab is a conversation with Claude Code running as SI. It can see every session, read their terminals and transcripts, start new ones and type into them. Ask it *What needs me?* |
| **It remembers** | SI keeps short notes on how you work and on each project, checks them before it answers, and shows every one for you to change |
| **Nothing to lose** | Every session runs in tmux, so it keeps going when SI closes. Past Claude Code and Codex conversations can be resumed from a list |
| **Your projects around it** | A file manager that knows which folders are projects, and a page for the skills and instructions your agents share |

SI runs on your machine and keeps everything there. It is a Linux app, made and used on Arch with Hyprland.

## The SI tab

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/home-dark.webp"><img src="docs/home-light.webp" alt="Home in the SI tab: SI above a box marbled in pink, violet and blue that says Ask SI how your agents are doing, or tell it what to do, with What needs me?, How is everyone doing? and Which skills do I have? inside it, and Start a session and Resume a session below" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/slash-dark.webp"><img src="docs/slash-light.webp" alt="SI's box with a slash typed: a list opens under it with /new Start a session, /resume Resume a past conversation or tmux session, /open Open a session, /project Show a project in Files, /terminal Open a terminal, /files, /agents and /skill Add a skill" width="100%"></picture></td>
  </tr>
  <tr>
    <td align="center"><b>Ask SI</b><br>How your agents are doing, or what to do next</td>
    <td align="center"><b>Type /</b><br>Start, resume or open anything</td>
  </tr>
</table>

SI is the main agent: Claude Code, running in `~/.agents/si/main`, able to read your projects, with one command of
its own, `si`, to see and steer the other sessions. It answers in the SI tab, and the conversation
carries on across restarts until you start a new one. Paste a screenshot into its box with Ctrl+V and it can see it.
Type `#` in its box to point at a session: pick one from the list and SI gets its title, project and id.

<img src="docs/paint-dark.webp" alt="A pointer drawn through SI's box in a figure of eight: the pink and violet paint swirls after it, a quick swipe pushes it back the other way, and it slowly settles into marble again while SI floats above" width="100%">

SI's box is filled with a marbled paint in SI's colours. It flows slowly by itself, and your cursor pushes it around
like thick wet paint.
A session's reply box has the same paint.

## Sessions

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/session-dark.webp"><img src="docs/session-light.webp" alt="A Claude Code session, Add a dark mode to Settings in orbit, read as a chat: the request, Read 2 files and searched once folded into one line, Claude's plan in three numbered steps, Edited 4 files and ran 2 commands, and a summary of what changed, with a question about the yellow habit colour; the marbled reply box at the bottom" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/changes-dark.webp"><img src="docs/changes-light.webp" alt="The Changes tab of the same session: 4 files changed, uncommitted, in ~/orbit; the four files on the left and the diff of SettingsPage.tsx on the right, the new theme choice added in green" width="100%"></picture></td>
  </tr>
  <tr>
    <td align="center"><b>Chat</b><br>The transcript, with tool calls folded away</td>
    <td align="center"><b>Changes</b><br>What the session changed, as a diff</td>
  </tr>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/codex-dark.webp"><img src="docs/codex-light.webp" alt="A Codex session, Export notes to Markdown in fieldnotes: the request for a fieldnotes export --format md command, Codex reading the CLI and the note model, Ran 2 commands, its plan, and Edited 3 files, ran 1 command" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/terminal-dark.webp"><img src="docs/terminal-light.webp" alt="The Terminal tab of a shell in dotfiles: git log drawn as a graph, git status, and a listing of the hypr folder" width="100%"></picture></td>
  </tr>
  <tr>
    <td align="center"><b>Codex too</b><br>Same chat, same buttons</td>
    <td align="center"><b>Terminal</b><br>The real one, attached while you look</td>
  </tr>
</table>

Each session has a Chat, a Terminal and a Changes tab (Gemini CLI and shells: Terminal and Changes). The chat is
read from the agent's own transcript, so it is what the agent actually did: messages in full, and tool calls folded
into one line (*Read 2 files, searched once*) that opens to show them. Replies go to the agent's terminal. The paperclip attaches files and folders from the file
manager, and `/` suggests the agent's own commands (`/compact`, `/model` and the rest). A reply sent while the agent
is still working shows in the chat straight away, marked *Queued*, until the agent takes it in.

In the Terminal tab the wheel scrolls back through the session's history. Ctrl+Shift+C and Ctrl+Shift+V copy and
paste, and Ctrl+C copies when text is selected. Ctrl+V still goes to the agent, so Claude Code can paste a screenshot.

Right-click a session in the sidebar, or use its ⋯ button, to rename it (F2) or delete it (Del): deleting ends its
tmux session and takes it off the list, while the agent's conversation stays on disk for Resume.

Drag one session onto another in the sidebar to put them side by side: up to four sessions tile in one page, each
with its own chat, terminal and changes. Each pane is edged with SI's rainbow, brightest on the one you're in, and
every reply box in it has its own paint. The group is one entry in the sidebar. Drag a session out by its title, or
choose Ungroup from the group's ⋯ menu, to split it again.

### Answering from the chat

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/ask-dark.webp"><img src="docs/ask-light.webp" alt="The collision fix in pixel-garden: Claude explains why seeds fall through the ground on slow frames and how it fixed it, Edited 1 file, then a card: Do you want to proceed?, the Bash command cargo test --release physics, Run the physics tests, and three answers: Yes; Yes, and don't ask again for cargo test commands in ~/pixel-garden; No, and tell Claude what to do differently; and Open in Terminal" width="100%"></picture></td>
    <td width="50%"><img src="docs/answer-dark.webp" alt="The same question answered from the chat: Yes is clicked, the card goes, the folded line becomes Edited 1 file, ran 1 command, and Claude says all 12 physics tests pass, including the new one that drops a seed at 10 fps" width="100%"></td>
  </tr>
  <tr>
    <td align="center"><b>A question</b><br>Shown in the chat, with its options</td>
    <td align="center"><b>One click</b><br>And the agent carries on</td>
  </tr>
</table>

When an agent stops on a choice (a permission prompt, a trust prompt, a question with options), the session is
marked in the sidebar and its chat shows the question, what it is about, and each option as a button. To answer,
SI moves the agent's cursor to your choice, checks on screen that it landed there, and only then presses Enter. If
the question changed in the meantime, it tells you instead.

## Starting and resuming

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/new-dark.webp"><img src="docs/new-light.webp" alt="The New session dialog: New and Resume tabs, the agent as one row of Claude, Codex, Gemini and Shell with their logos, the project orbit, Work in a new worktree on the branch agent/add-a-weekly-summary, a first message asking for a weekly summary screen, a hint that Ctrl Enter starts it, and Cancel and Start session" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/resume-dark.webp"><img src="docs/resume-light.webp" alt="Resume a session: a filter that also takes a pasted session ID, then the Claude Code and Codex conversations on this machine, each with its folder, how long ago it was and the start of its id, and Cancel and Resume" width="100%"></picture></td>
  </tr>
  <tr>
    <td align="center"><b>New session</b><br>Agent, project, first message</td>
    <td align="center"><b>Resume</b><br>Any conversation on this machine</td>
  </tr>
</table>

A new session can work in a git worktree of its own, on a new branch, so two agents can change the same project
without getting in each other's way. Resume lists recent Claude Code and Codex conversations and tmux sessions SI
didn't start, and takes a pasted session ID. A conversation that is already running opens instead of starting a
second copy.

## Files

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/files-dark.webp"><img src="docs/files-light.webp" alt="Files at Home: folders as icons (Desktop, Documents, dotfiles, Downloads, fieldnotes, Music, notes, orbit, Pictures, pixel-garden, Templates, Videos), Places and Pinned projects on the left, and Home's details on the right with Start session here and Open terminal here" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/files-project-dark.webp"><img src="docs/files-project-light.webp" alt="Files inside the orbit project as a list, README.md selected: on the right its preview and the project's branch, uncommitted changes, last commit, instructions file and stack, and the sessions running in it" width="100%"></picture></td>
  </tr>
  <tr>
    <td align="center"><b>Your folders</b><br>Icons or a list, with a details panel</td>
    <td align="center"><b>A project</b><br>Its git state and its sessions</td>
  </tr>
</table>

A real file manager: open, rename, move and copy by dragging (hold Ctrl to copy), and the trash is the same one
your desktop uses. A folder with git is a project: its branch, uncommitted changes and sessions are shown beside
it, and a session can be started there in one click.

## Agents and skills

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/agents-dark.webp"><img src="docs/agents-light.webp" alt="Agents: the tools Claude Code, Codex and Gemini CLI, each with how many of your skills it can see and Link missing skills, then Skills with 6 skills, Memory with 2 notes about you and 2 projects, and the shared AGENTS.md" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/skills-dark.webp"><img src="docs/skills-light.webp" alt="Skills: how many tokens of skill descriptions Claude Code and Codex load into every session, a filter, and each skill with its description, its token cost and a switch for each tool" width="100%"></picture></td>
  </tr>
  <tr>
    <td align="center"><b>Agents</b><br>One set of instructions and skills for all</td>
    <td align="center"><b>Skills</b><br>What each costs, on or off per tool</td>
  </tr>
</table>

SI keeps one hub in `~/.agents`: an `AGENTS.md` every agent reads, and a `skills` folder linked into Claude Code's
and Codex's own. Skills shows what each skill costs in every session, lets you switch skills off per tool, and adds
new ones: write one, pull one from a GitHub link, or pick a folder.

## Connectors and sessions on a schedule

**Connectors**, under Agents, give your agents other services: GitHub, Sentry, Linear, Slack and Supabase, each by
its own official server, or a server of your own by its address or the command that starts it. Add one and SI adds it
to Claude Code, Codex and Gemini CLI at once, each through its own command (`claude mcp add`, `codex mcp add`,
`gemini mcp add`), so it is in each agent's own settings and works outside SI too. Each agent signs in once: Sign in
runs the agent's own login, which opens the service's page in your browser. Gemini CLI has none, so SI starts it in a
session and types `/mcp auth` for you. Gmail, Google Calendar and Drive come through your Claude account, for Claude
Code only.

**A session on a schedule** is made where every session is: New session, then **When: On a schedule**. It runs once a
day on the days you pick, or every few hours, and each run is a normal session you can open and answer. Scheduled ones
are listed above your sessions; each has a page to change it, pause it, run it now or delete it, with its runs. They
run from your system's timers, so SI needn't be open: if the laptop was asleep or off at the time, the run happens
when it wakes, until a time you set, and otherwise the day is skipped and the page says so.

**The morning briefing** comes with SI, off until you turn it on: each weekday at 08:30 SI reads your sessions, new
Sentry errors, failed CI and reviews waiting on you, today's calendar and the mail that needs a reply, and messages
you in its chat, what needs you first, one line per thing, with a button to open, review or fix each. A desktop
notification says it's ready, and clicking it opens the briefing. The briefing only reads: anything else is refused
without a question, and it says what it couldn't check. Reply, and SI knows which briefing you mean.

## Memory

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/memory-dark.webp"><img src="docs/memory-light.webp" alt="Memory: SI's notes, each with the day and the session it came from. Two about you (British spelling; keep answers short and lead with what needs you), one about orbit (the yellow habit colour is loud on the dark theme) and three about pixel-garden, among them that the tunnelling bug only shows in release builds. A switch beside the title shares them with every agent" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/recall-dark.webp"><img src="docs/recall-light.webp" alt="SI's chat: told to keep it short and say first what needs you, SI shows Remembered a note about you and says it saved that. Asked what it remembers about pixel-garden, it shows Recalled 5 notes and lists the three about the project" width="100%"></picture></td>
  </tr>
  <tr>
    <td align="center"><b>Memory</b><br>What SI has learned, yours to change</td>
    <td align="center"><b>Recall</b><br>SI checks its notes before it answers</td>
  </tr>
</table>

SI keeps short notes as it works: how you like things done in `~/.agents/si/memory/you.md`, and the facts, decisions
and gotchas of each project in `projects/<project>.md` beside it. A note is one line, ending in the day and the
session SI learned it in. SI recalls them before it answers about a project, keeps what you tell it to remember, and
never keeps secrets or what the code and git already record. It learns while it works for you; nothing runs in the
background for it.

The Memory page, under Agents, shows every note: change one in place, delete it, or add your own. **Share with every
agent** adds one marked line to `~/.agents/AGENTS.md`, so Claude Code, Codex and the others read the notes for the
project they're in. It's off until you turn it on.

## Settings and SI on your desktop

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/settings-dark.webp"><img src="docs/settings-light.webp" alt="Settings: under Appearance, Theme (System, Light or Dark), Window (Glass or Solid) and a Glass opacity slider; under SI, Where SI lives (In the app, Desktop or Hidden), with a note that on the desktop SI stays where you put it" width="100%"></picture></td>
    <td valign="top">
      <b>Glass.</b> On Hyprland with blur on, the window turns to frosted glass and follows your blur settings
      live. Settings can make it solid, or change how see-through it is.<br><br>
      <b>SI on the desktop.</b> SI can leave the window and sit on your desktop. Drag it anywhere; click it and a
      glass card opens in the middle of the screen, like a launcher, to ask it something. Escape or a click
      elsewhere puts it away.<br><br>
      This works on Hyprland and on X11. Other Wayland desktops don't let apps place their windows, so there SI
      stays in the app.
    </td>
  </tr>
</table>

## SI on your phone

An Android app shows SI as it is on the computer, with the sidebar as a drawer and a row of terminal keys: every
session, chat, question and terminal, and SI itself. It reaches the computer over SSH through Tailscale; nothing runs
on the phone. Pair it in Settings → Phone by scanning the code SI shows. The phone's key can open SI and nothing
else. Two options there are off until you turn them on: pings to the phone when a session needs you (through
ntfy.sh, saying only that something does), and keeping the computer awake while agents work and it's plugged in.
How it works, and how to build it: [phone/README.md](phone/README.md).

## Install

SI is made and tested on Arch Linux with Hyprland. It needs **tmux**, **git**, **Python 3** and **Electron 42**,
and at least one agent:

- [Claude Code](https://docs.anthropic.com/en/docs/claude-code) (`claude`), which SI itself also runs on
- [Codex](https://github.com/openai/codex) (`codex`)
- [Gemini CLI](https://github.com/google-gemini/gemini-cli) (`gemini`)

Sign in to each agent once in a terminal before you start it from SI. SI finds them on your `PATH` (and in
`~/.local/bin` and `~/bin`, even when started from the app launcher) and starts them the way you would in a
terminal, with their normal permission prompts. An agent SI can't find is left out of New session and shows as
*Not installed* under Agents.

### Arch Linux

Download the package from the [latest release](https://github.com/DevCrazyCube/super-intelligence/releases/latest) and install it:

```sh
curl -LO https://github.com/DevCrazyCube/super-intelligence/releases/download/v0.2.0/si-0.2.0-1-any.pkg.tar.zst
sudo pacman -U si-0.2.0-1-any.pkg.tar.zst
```

pacman installs what SI depends on (`electron42` and `tmux` come from Arch's own repositories) and then SI itself:
the app in `/usr/lib/si`, the `si` command, and SI in your app launcher.

To build the package yourself instead, the release has its `PKGBUILD`, which builds SI from the tagged source:

```sh
mkdir si && cd si
curl -LO https://github.com/DevCrazyCube/super-intelligence/releases/download/v0.2.0/PKGBUILD
makepkg -si
```

SI is not on the AUR yet. To update, install the newer release the same way. To remove SI, `sudo pacman -R si`;
your sessions keep running and `~/.agents` stays. To package unreleased changes from a clone, see
[docs/development.md](docs/development.md#build-the-arch-package).

### From source

```sh
git clone https://github.com/DevCrazyCube/super-intelligence
cd super-intelligence
python3 scripts/build.py app
electron42 app        # or the command your Electron 42 installs as
```

The app uses no npm packages, so nothing else needs installing. Other distributions and desktops are untested;
everything except the glass and SI on the desktop is plain Electron and tmux.

## Use

1. Open SI from your app launcher, or run `si` with nothing after it.
2. **New session** in the sidebar: pick an agent and a project, and say what to do. Ctrl+Enter starts it.
3. Follow it in its chat. When it asks something, answer with the buttons, or reply in the box.
4. Ask SI, in the SI tab, how everything is going, or to start and check on sessions for you.

**Projects** are the folders directly in your home that have git, an `AGENTS.md` or a `CLAUDE.md`. For any other folder,
open it in Files and press *Start session here*.

**Worktrees.** In a git project, *Work in a new worktree* is ticked by default: the session works in its own
checkout in `~/.agents/worktrees`, on a new branch named `agent/…`, and you merge that branch with git when you're
happy with it; SI leaves the worktree and the branch for you to remove. Untick it to work in the project folder
itself.

**Closing SI** quits the app, but the sessions keep running in tmux; open SI again and they are all back. A restart
of the computer does end them: open one and press Resume, or just write to it, and Claude Code or Codex picks the
same conversation back up. SI marks
a waiting session while it is open; it doesn't send desktop notifications. SI's own agent only uses your Claude
Code plan when you ask it something.

### The `si` command

SI listens on a socket only your user can open, and the `si` command talks to it. SI, the agent, uses it too.

```sh
si status                                        # every session, and what it is waiting on
si peek <id> [lines]                             # the end of a session's terminal
si transcript <id> [count]                       # its last chat messages
si send <id> <text>                              # type into it and press Enter
si start --agent claude --project myapp 'add a login page'
si open <id>                                     # show it in SI
si notify 'Deploy finished'                      # SI says it on screen
si choose <id> 1                                 # answer the question it's asking with option 1
si ask --wait 'what needs me?'                   # ask SI itself, and print its answer
si projects                                      # the projects in your home folder
si transcript <id> --after 12                    # only the messages after the 12th
si remember --project myapp 'The tests need --release'   # keep a note; without --project it's about you
si recall myapp [words]                          # your notes and the project's, filtered by the words
si forget --project myapp 2                      # drop a note, by its number or its words
si run morning-briefing --now                    # run a session on a schedule now; its timer runs it otherwise
```

`si status` lists the sessions that need you first. From the example on this page:

```text
$ si status
Session                           State           Agent        Project       Id
Fix the collision bug             Needs approval  Claude Code  pixel-garden  rpix1
    waiting: Asking in the terminal
…
Write tests for the date helpers  Done            Claude Code  orbit         rorb2
```

`si start` takes `claude`, `codex` or `shell`, and a project's name or a path; it works in the project folder
unless you add `--worktree`, and prints the new session's id. An id can also be a session's title. The session
commands need SI to be open; `remember`, `recall` and `forget` work on the files, so they don't, and `si run`
starts its session through SI when SI is open and straight in tmux when it isn't. Add `--json` for the raw answer.

## How it works

```mermaid
flowchart LR
    U["You"] --> W["SI window"]
    W -->|"starts, types, answers"| T["tmux: one session per agent"]
    T --> A["Claude Code, Codex, Gemini, shell"]
    A -->|"transcripts"| C["~/.claude and ~/.codex"]
    C -->|"read as chat"| W
    T -->|"a screen capture every couple of seconds"| W
    M["SI, the main agent"] -->|"si status, peek, send"| S["control socket"]
    S --> W
    W --> M
```

- **tmux holds the sessions.** Each agent runs in a tmux session named `si-…`. SI doesn't stream every terminal:
  one `tmux capture-pane` call every couple of seconds covers them all, and is how SI notices a question. A
  terminal is attached only while its tab is open.
- **The chat is the transcript.** Claude Code and Codex write every turn to `~/.claude/projects` and
  `~/.codex/sessions`. SI reads a transcript once, then only what is added, and adds new messages without
  redrawing the page, so you can select and copy while an agent writes.
- **SI is Claude Code with a control socket.** Each time SI's agent starts, SI writes its instructions to
  `~/.agents/si/main/CLAUDE.md` and allows read-only tools and the `si` command in that folder's
  `.claude/settings.json`, keeping any entries of your own.
- **Light on memory.** On a 53 MB conversation, SI uses about 300 MB in total, for the main process, the window and
  the helpers together.
- **Quiet while you're elsewhere.** What moves by itself (the paint, SI, the rainbow rings and the spinning dots) draws
  on one shared clock: 30 frames a second while you use SI, 12 while it's on screen but you aren't using it, and none
  while it's hidden, instead of every screen refresh.

## Your data

- SI makes no network requests of its own. The one exception: adding a skill from a GitHub link runs a shallow
  `git clone` of it, with the credentials git already has.
- The agents do what they always do: Claude Code, Codex and Gemini talk to their own services.
- Where SI keeps things: sessions in `~/.agents/si/sessions.json`, SI's workspace in `~/.agents/si/main`, its notes
  in `~/.agents/si/memory`, pasted screenshots in `~/.agents/si/pastes`, sessions on a schedule and their runs in
  `~/.agents/si/automations` with a timer each in `~/.config/systemd/user` (`si-auto-<name>`), the connector list in
  `~/.agents/connectors.json`, the shared instructions and skills in
  `~/.agents`, and settings in the app's local storage. The trash is the standard `~/.local/share/Trash`.

## Built with

| Part | What |
| --- | --- |
| App | Electron 42, with the interface in plain HTML, CSS and JavaScript: no framework, no bundler, no npm packages |
| Sessions | tmux, and a small Python helper for terminals |
| Graphics | three.js for SI, a WebGL2 fluid simulation for the paint, GSAP for motion |
| Logos | Connector logos from [Simple Icons](https://simpleicons.org) (CC0) |
| Terminal | xterm.js |
| Type | Figtree and JetBrains Mono, bundled |
| Desktop | Hyprland's socket and `hyprctl` for glass and placing windows; X11 directly |

[docs/development.md](docs/development.md) explains the layout of the code, how to build the Arch package, and how
to run SI offscreen for tests.

## How it is built

By one person directing AI coding agents, mostly [Claude Code](https://claude.com/claude-code), from inside SI.
The direction, the design and the checking are mine.

## What this repository is

The source code of SI, under the MIT license, and the pictures on this page. Every picture is SI's own code
running offscreen on a made-up example: a home folder with four small projects (orbit, fieldnotes, pixel-garden
and dotfiles), their git history, and Claude Code and Codex conversations written for the pictures. The agents in
them are stand-ins that never call a real model, and SI's answer in the SI tab is scripted. The window is laid over
a generated wallpaper. `scripts/shots/` makes all of it again: see [docs/development.md](docs/development.md).

## License

[MIT](LICENSE). The bundled fonts and libraries keep their own licenses, next to them in `ui/vendor/`.

<sub>Pictures made 2026-12-10 from SI 0.2.0. Claude Code is a product of Anthropic, Codex of OpenAI and Gemini CLI
of Google; SI is not made by or affiliated with any of them.</sub>
