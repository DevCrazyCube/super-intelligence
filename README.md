<div align="center">

<img src="app/si.png" alt="SI: a glossy violet ball with two eyes and a ring of pink and blue particles" width="112">

# SI

**One window for all your coding agents, and one agent that keeps an eye on the rest.**

[![Linux](https://img.shields.io/badge/linux-Arch%20%C2%B7%20Hyprland-8b7cf6?style=for-the-badge)](#install)
[![Runs Claude Code, Codex and Gemini CLI](https://img.shields.io/badge/runs-Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20Gemini-60a5fa?style=for-the-badge)](#what-it-does)
[![MIT license](https://img.shields.io/badge/license-MIT-7dd3fc?style=for-the-badge)](LICENSE)

</div>

https://github.com/user-attachments/assets/2112224c-6718-4732-8f16-a6d9844a0f14

<p align="center"><sub>The 1:24 tour, on a demo workspace with stand-in agents. Narration by an AI voice. <a href="https://github.com/DevCrazyCube/super-intelligence/releases/download/v0.2.0/SI-film.mp4">Full quality</a></sub></p>

<img src="docs/edge.svg" alt="" width="100%">

## What it does

Running a few coding agents at once means a row of terminals, and sooner or later one of them has been sitting on
"Do you want to proceed?" for twenty minutes while you watched another. SI keeps them in one window and shows you
which one needs you.

- **[Every session in one place](#sessions).** Claude Code, Codex, Gemini CLI or a shell, in any project: read as a
  chat, used as the real terminal, with what each one changed.
- **[Pages and live artifacts](#browser-and-live-artifacts).** A Browser tab in each session opens what its agent
  publishes, writes or serves, and follows a doc or artifact as the agent changes it.
- **[Questions answered from the chat](#answering-from-the-chat).** When an agent stops to ask, its options become
  buttons.
- **[SI, the agent over the agents](#the-si-tab).** Claude Code running as SI sees every session, reads their
  terminals and transcripts, and starts and steers them. Ask it *What needs me?*
- **[A first look](#sis-first-look).** On a new computer SI looks around once, when you say so, and learns your
  projects and notes. A starter pack of working rules and skills comes with it.
- **[Any AI](#any-ai).** Your subscription, an API key, or models on this computer, each in the agent that can
  reach it.
- **[Connectors, schedules and a morning briefing](#connectors-schedules-and-the-morning-briefing).** One list of
  services for every agent, sessions that start by themselves, and a note each morning on what needs you.
- **[Memory](#memory).** SI keeps short notes on how you work and on each project, and shows you every one.
- **[On your phone](#si-on-your-phone).** The same SI on Android, over your own network.

SI runs on your machine and keeps everything there. It is a Linux app, made and used on Arch with Hyprland.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/si-dark.webp">
  <img src="docs/si-light.webp" alt="The SI tab. The sidebar lists New session, SI, Files and Agents, then Scheduled with the morning briefing, then five sessions, with the collision fix marked as waiting on you. On the page, SI, a glossy violet ball with a ring of particles, floats above its answer to What needs me?: it ran si status, si peek and si transcript, then says the collision fix in pixel-garden wants to run cargo test and can be answered from its chat, the dark mode in orbit is done with 4 files changed, the Codex export is running its tests, and the date-helper tests finished this morning" width="100%">
</picture>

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
its own, `si`, to see and steer the other sessions. Its conversation carries on across restarts until you start a
new one. Paste a screenshot into its box with Ctrl+V and it can see it; type `#` to point it at a session.

<img src="docs/paint-dark.webp" alt="A pointer drawn through SI's box in a figure of eight: the pink and violet paint swirls after it, a quick swipe pushes it back the other way, and it slowly settles into marble again while SI floats above" width="100%">

SI's box is filled with a marbled paint in SI's colours. It flows slowly by itself, your cursor pushes it around like
thick wet paint, and every session's reply box has it too.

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

Each session has a Chat, a Terminal, a Browser and a Changes tab (Gemini CLI and shells: Terminal, Browser and
Changes). The chat is read from the agent's own transcript, so it is what the agent actually did: messages in full,
and tool calls folded into one line (*Read 2 files, searched once*) that opens to show them. Replies go to the agent's terminal; one sent
while the agent is still working shows as *Queued* until the agent takes it in. The paperclip attaches files and
folders, and `/` suggests the agent's own commands (`/compact`, `/model` and the rest).

In the Terminal tab the wheel scrolls back through the session's history, Ctrl+Shift+C and Ctrl+Shift+V copy and
paste, and Ctrl+C copies a selection. Ctrl+V goes to the agent, so Claude Code can paste a screenshot.

Right-click a session in the sidebar, or use its ⋯ button, to rename it (F2) or delete it (Del). Deleting ends its
tmux session; the agent's conversation stays on disk for Resume. Drag one session onto another to put them side by
side: up to four tile in one page, each edged with SI's rainbow, brightest on the one you're in. Drag one out by its
title, or choose Ungroup, to split them again.

### Browser and live artifacts

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/browser-view-dark.webp"><img src="docs/browser-view-light.webp" alt="The chat of Add a dark mode to Settings: after Wrote in a doc 3 times, a row with a globe, Dark mode plan, Claude Doc and a View button; after Published an artifact, a row Settings preview, Artifact, View; then Claude says here is a preview of the new Settings page. A small dot sits on the Browser tab" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/browser-dark.webp"><img src="docs/browser-light.webp" alt="The Browser tab of the same session: back, forward and reload, the artifact's address, Open in browser, and the page itself, a Settings preview with Light, Dark and System, Dark chosen, at version 2" width="100%"></picture></td>
  </tr>
  <tr>
    <td align="center"><b>View</b><br>A row in the chat where the agent made the page</td>
    <td align="center"><b>Browser</b><br>The page in the session's own tab, new versions included</td>
  </tr>
</table>

When an agent publishes an artifact, writes a Claude Doc, starts a dev server or writes an HTML file in its folder,
the chat shows a row where it happened: the page's name, what it is, and View. View opens the page in the session's
Browser tab: a real browser, with back, forward, reload, an address bar and Open in browser. A new version of an
artifact that's open there loads again by itself, even while you're on another tab, and a Claude Doc fills in as the
agent writes it. A dot on the Browser tab means a new page is waiting; click the tab to see it. To have SI switch to a
new page by itself, choose *Switch to it* under Settings, Browser: it does so only while you're watching
that session and not typing.

SI finds these pages in Claude Code's and Codex's transcripts, and local addresses (`localhost`, `127.0.0.1`) on any
session's screen, Gemini CLI and shells included. The browser keeps its own cookies and sign-ins, apart from SI's: to
see a private artifact, sign in to claude.ai there once. It opens web pages, and HTML files only from the session's
own folder. It refuses downloads and everything a page asks for (camera, microphone, notifications, location), and a
page can't reach SI, or files outside its session's folder. On the phone, View opens the page in the phone's browser.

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
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/new-dark.webp"><img src="docs/new-light.webp" alt="The New session dialog: New and Resume tabs, the agent as one row of Claude, Codex, Gemini and Shell with their logos, the project orbit, Work in a new worktree on the branch agent/add-a-weekly-summary, a first message asking for a weekly summary screen, When with Now chosen over On a schedule, a hint that Ctrl Enter starts it, and Cancel and Start session" width="100%"></picture></td>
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
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/agents-dark.webp"><img src="docs/agents-light.webp" alt="Agents, with AI first: Claude and ChatGPT, your subscriptions in Claude Code and Codex, both signed in; Google, your Google account in Gemini CLI, with Sign in; OpenRouter, a key ending 4f2a for kimi-k3 in Claude Code; and Ollama, 3 models on this computer, in Codex. Below them the tools Claude Code, Codex and Gemini CLI, each with how many of your skills it can see and Link missing skills, then Connectors with Add connector" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/skills-dark.webp"><img src="docs/skills-light.webp" alt="Skills: how many tokens of skill descriptions Claude Code and Codex load into every session, a filter, and each skill with its description, its token cost and a switch for each tool" width="100%"></picture></td>
  </tr>
  <tr>
    <td align="center"><b>Agents</b><br>Your AIs, and one set of skills and connectors for all</td>
    <td align="center"><b>Skills</b><br>What each costs, on or off per tool</td>
  </tr>
</table>

SI keeps one hub in `~/.agents`: an `AGENTS.md` every agent reads, and a `skills` folder linked into Claude Code's
and Codex's own. Skills shows what each skill costs in every session, lets you switch skills off per tool, and adds
new ones: write one, pull one from a GitHub link, or pick a folder.

## Any AI

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/ai-dark.webp"><img src="docs/ai-light.webp" alt="Add AI over the Agents page, on the API key tab of Subscription, API key and On this computer: a box to find a provider, then providers with their logos, Anthropic in Claude Code, OpenAI in Codex, Google Gemini API in Gemini CLI, and OpenRouter in Claude Code and Codex, picked. Below, Runs in Claude Code or Codex, the API key hidden as dots next to Get a key, Kept in ~/.config/SI, readable only by you, and the model moonshotai/kimi-k3 with two suggestions. The button says Add" width="100%"></picture>

Each agent starts on its own sign-in: Claude Code on your Claude subscription, Codex on ChatGPT, Gemini CLI on your
Google account, and Agents shows whether each is signed in. **Add AI** gives them other ways in: an API key from
Anthropic, OpenAI, the Gemini API, OpenRouter, DeepSeek, Kimi, Z.ai, Qwen, MiniMax, Mistral or xAI, an address of
your own that speaks the Anthropic or OpenAI API, or the models in Ollama, LM Studio or another server on this
computer. New session then has an AI field under Agent, and the session's header names the AI it runs on.

A key stays in SI's own folder, readable only by you and encrypted when your desktop has a keyring; the window only
ever sees its last four characters. A session gets the key from a file that is deleted as the agent starts, never
from a command line or tmux. SI checks a key when you add or change it, by asking the provider for its list of models.

## Connectors, schedules and the morning briefing

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/connectors-dark.webp"><img src="docs/connectors-light.webp" alt="Connectors under Agents. Added: GitHub, switched on for Claude and Codex with a Sign in button for Gemini, and Sentry, on for Claude, with Sign in for Codex and off for Gemini, each with its logo. Through your Claude account, for Claude Code only: Gmail, Google Calendar and Google Drive, with Manage on claude.ai. Below, Add more starts with Linear" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/schedule-dark.webp"><img src="docs/schedule-light.webp" alt="The New session dialog for Claude in orbit, with the first message Update the packages and run the tests. Start a session for anything that broke. When is set to On a schedule: once a day at 07:00, Monday to Friday, with the note that if the laptop is asleep then, it runs when it wakes. The button says Schedule it" width="100%"></picture></td>
  </tr>
  <tr>
    <td align="center"><b>Connectors</b><br>One list of services for every agent</td>
    <td align="center"><b>On a schedule</b><br>Any session, at the time you pick</td>
  </tr>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/scheduled-dark.webp"><img src="docs/scheduled-light.webp" alt="Update packages, a scheduled session, open from the sidebar, where it is listed under Scheduled after the morning briefing at 08:30, above the sessions. The page: weekdays at 07:00 Claude Code starts a session with what's below, Run now and a switch with the next run tomorrow at 07:00; When, with Change; who runs it, Claude Code in ~/orbit; the prompt, editable; Runs, none yet; and Delete" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/briefing-dark.webp"><img src="docs/briefing-light.webp" alt="SI's chat with the morning briefing as SI's message at 08:31: one thing needs you first, the collision fix in pixel-garden waiting in the terminal, with Open; a new TypeError in pixel-garden, 41 events from 12 users, and CI failing on main in orbit, each with Fix it; today's design review at 10:00 and the dentist at 14:30; and that Gmail isn't connected, so it couldn't read the mail. Below it, Open the run" width="100%"></picture></td>
  </tr>
  <tr>
    <td align="center"><b>Scheduled</b><br>Listed above your sessions</td>
    <td align="center"><b>The morning briefing</b><br>What needs you first, in SI's chat</td>
  </tr>
</table>

**Connectors**, under Agents, give your agents other services: GitHub, Sentry, Linear, Slack and Supabase by their
official servers, or any server by its address or the command that starts it. SI adds each one to Claude Code, Codex
and Gemini CLI through the agent's own command (`claude mcp add`, `codex mcp add`, `gemini mcp add`), so it is in the
agent's own settings and works outside SI too. Each agent signs in once with its own login; Gemini CLI has none, so
SI types `/mcp auth` for it in a short session. Gmail, Google Calendar and Drive come through your Claude account,
for Claude Code only.

**On a schedule.** In New session, choose *When: On a schedule*: once a day on the days you pick, or every few
hours. Each run is a normal session you can open and answer. A scheduled session has a page to change it, pause it,
run it now or delete it, with its runs. It runs from your system's timers, so SI needn't be open; if the laptop was
asleep at the time, the run happens when it wakes, until a time you set, and otherwise the day is skipped and the
page says so.

**The morning briefing** comes with SI, off until you turn it on. Each weekday at 08:30 SI reads your sessions, new
Sentry errors, failed CI and reviews waiting on you, today's calendar and the mail that needs a reply, and writes to
you in its chat: what needs you first, one line each, with a button to open, review or fix it. A desktop
notification opens it. The briefing only reads, and says what it couldn't check. Reply, and SI knows which briefing
you mean.

## SI's first look

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/first-look-dark.webp"><img src="docs/first-look-light.webp" alt="SI's chat the first time SI opens: SI says it runs your coding agents and keeps notes on how you work and what's in each project, that it can look around this computer (your projects and their READMEs, your notes and Markdown files, and the tools you have installed), that it never opens keys, passwords, .env files, SSH, browsers or mail, and that what it reads goes to Claude, the AI it runs on. Below, Add the starter pack, switched on: working rules for Claude Code, Codex and Gemini CLI, and 11 skills, like debugging and git worktrees, with nothing of yours replaced. Then Look around and Not now" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/first-look-notes-dark.webp"><img src="docs/first-look-notes-light.webp" alt="The Memory page after the first look, every note marked First look. About you: works on Arch Linux with Hyprland, in bash; writes mostly TypeScript, Shell and Rust; edits code in nvim and code; keeps notes in an Obsidian vault in ~/vault. Then a note on what each project is and what it's written in, starting with dotfiles and fieldnotes. Beside the title, Look around again and the switch that shares the notes with every agent" width="100%"></picture></td>
  </tr>
  <tr>
    <td align="center"><b>First look</b><br>SI asks once, and says what it reads</td>
    <td align="center"><b>What it learned</b><br>Notes about you and each project, yours to change</td>
  </tr>
</table>

The first time SI opens, its chat starts with a question: may it look around? **Look around**, and SI first lists
what's on the computer, without AI: the system, the tools and agents installed, your projects (git repositories and
folders with a README, up to three folders down) and your notes and Markdown files, newest first, in
`~/.agents/si/setup/inventory.json`. Then SI's agent reads the READMEs and notes on that list and keeps what it learned
as notes, which you can change or delete on the Memory page. What it reads goes to Claude, the AI SI runs on. **Not
now** changes nothing, and the Memory page asks again whenever you like.

SI never lists or reads keys and passwords (`~/.ssh`, `~/.gnupg`, password stores, keyrings), cloud sign-ins, browser
profiles, mail and messengers, `.env` files, key and certificate files, or the agents' own sign-ins. That list is part
of SI, not left to the AI, and the same places are closed to SI's agent in its settings.

**The starter pack**, ticked unless you untick it, adds an `AGENTS.md` of working rules and a set of general skills to
`~/.agents`: working a task through, debugging, git worktrees, security, design, research and more. It points Claude
Code, Codex and Gemini CLI at the rules, with a marked line in their own instructions or a link where they have none.
It never replaces a file or skill you already have. A skill that joins the pack later, like `ask-another-agent`,
reaches you once with the update, the same way; delete it and it stays deleted. The pack is in
[`starter/`](starter/), and general skills are welcome there.

## Memory

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/memory-dark.webp"><img src="docs/memory-light.webp" alt="Memory: SI's notes, each with the day and the session it came from. Two about you (British spelling; keep answers short and lead with what needs you), one about orbit (the yellow habit colour is loud on the dark theme) and three about pixel-garden, among them that the tunnelling bug only shows in release builds. Beside the title, Look around and a switch that shares them with every agent" width="100%"></picture></td>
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
never keeps secrets or what the code and git already record. Nothing runs in the background for it.

The Memory page, under Agents, shows every note: change one in place, delete it, or add your own. **Share with every
agent**, off until you turn it on, adds one marked line to `~/.agents/AGENTS.md`, so Claude Code, Codex and the others
read the notes for the project they're in.

## Settings and SI on your desktop

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/settings-dark.webp"><img src="docs/settings-light.webp" alt="Settings, a page of its own at the foot of the sidebar: each row a name and one line on what it does, its control on the right. Under Appearance, Theme (System, Light or Dark), Window (Glass or Solid), a Glass opacity slider at 72%, and Where SI lives (In the app, Desktop or Hidden); under Browser, When an agent opens a page (Show a View button or Switch to it); under Phone, Pair a phone, then Pings and Stay awake, both switched off" width="100%"></picture></td>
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

<img src="docs/phone-dark.webp" alt="SI on the phone, four screens side by side. Home: SI above its box, with What needs me? and How is everyone doing? inside it. The drawer: the sidebar with New session, SI, Files and Agents, Scheduled with the morning briefing and Check the open pull requests at 09:00, then the five sessions. The collision fix in pixel-garden: the end of Claude's explanation, then Do you want to proceed? with the cargo test command and three answers as buttons. A shell in dotfiles: git log and git status in the terminal, and under it a row of keys, Esc, Tab, Ctrl, Alt and the four arrows" width="100%">

An Android app shows SI as it is on the computer: every session, chat, question and terminal, and SI itself, with
the sidebar as a drawer and a row of terminal keys. Nothing runs on the phone; it reaches the computer over SSH
through Tailscale. Pair it in Settings → Phone by scanning the code SI shows; the phone's key can open SI and nothing
else. Two options there are off until you turn them on: a ping to the phone when a session needs you, which the app
shows itself, even when it's closed (it goes through ntfy.sh and says only that something does), and keeping the
computer awake while agents work and it's plugged in. The paperclip in a session's box attaches photos and files from
the phone: they go to the computer, next to pasted screenshots, and the agent is pointed at them there.
To install it, see [On your phone](#on-your-phone); how it works, and how to build it: [phone/README.md](phone/README.md).

<img src="docs/edge.svg" alt="" width="100%">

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
curl -LO https://github.com/DevCrazyCube/super-intelligence/releases/download/v0.5.1/si-0.5.1-1-any.pkg.tar.zst
sudo pacman -U si-0.5.1-1-any.pkg.tar.zst
```

pacman installs what SI depends on (`electron42` and `tmux` come from Arch's own repositories) and then SI itself:
the app in `/usr/lib/si`, the `si` command, and SI in your app launcher.

To build the package yourself instead, the release has its `PKGBUILD`, which builds SI from the tagged source:

```sh
mkdir si && cd si
curl -LO https://github.com/DevCrazyCube/super-intelligence/releases/download/v0.5.1/PKGBUILD
makepkg -si
```

SI is not on the AUR yet. To update, see [Updating](#updating). To remove SI, `sudo pacman -R si`; your sessions keep
running and `~/.agents` stays. To package unreleased changes from a clone, see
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

### On your phone

The Android app is in the same release:
[si-phone-0.1.6-arm64.apk](https://github.com/DevCrazyCube/super-intelligence/releases/download/v0.5.1/si-phone-0.1.6-arm64.apk).
Open that link on the phone, allow your browser to install apps when Android asks, and install it. It needs
Android 7.0 or later on a 64-bit ARM phone; on the computer, SI 0.4.1 or later, an SSH server (`sudo systemctl enable --now
sshd`) and [Tailscale](https://tailscale.com) on both. Then pair them: on the computer, Settings → Phone → Pair, and
scan the code SI shows with the phone. A newer APK installs over the old one and keeps the pairing, and the app can
update itself (see below). Pings need no other app: turn them on in Settings → Phone on the computer, and allow
notifications when SI on the phone asks.

### Updating

SI looks for a newer release when it starts and every few hours: a request to GitHub's API, without an account.
When one is out, Settings → Updates says so, and so does the version line at the foot of the sidebar. **Update**
downloads the release's package, checks that it is the size and has the SHA-256 checksum GitHub's API gives for it
and that it is SI's package at that version, and installs it with `pkexec pacman -U`: your desktop's own password
dialog asks, and SI never sees the password. Then SI restarts; your sessions keep running in tmux. The dialog comes
from a polkit agent, which GNOME and KDE run already; on Hyprland, run one such as `hyprpolkitagent`. Installing
the newer release yourself with `sudo pacman -U`, as above, works as well. SI run from source says to update with
`git pull` instead.

SI on your phone does the same for itself: when you open it, at most every few hours, it looks for a newer app, and
its Settings, under This phone, offer it. **Update** downloads the APK, checks it against GitHub's checksum the same
way, and hands it to Android, which asks you to confirm (the first time, to allow installs from SI) and checks that
it is signed with the same key, so it updates in place and stays paired.

Releases aren't signed: both trust GitHub, reached over TLS and nowhere else, for the checksum. Only a newer release
is ever offered, never an older one or a pre-release.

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
same conversation back up. While SI is open it marks a session that waits on you; its one desktop notification is
the morning briefing's. SI's own agent only uses your Claude Code plan when you ask it something, or when a briefing
runs.

### The `si` command

SI listens on a socket only your user can open, and the `si` command talks to it. SI, the agent, uses it too.

```sh
si status                                        # every session, and what it is waiting on
si peek <id> [lines]                             # the end of a session's terminal
si transcript <id> [count]                       # its last chat messages
si transcript <id> --after 12                    # only the messages after the 12th
si send <id> <text>                              # type into it and press Enter
si start --agent claude --project myapp 'add a login page'
si open <id>                                     # show it in SI
si choose <id> 1                                 # answer the question it's asking with option 1
si notify 'Deploy finished'                      # SI says it on screen
si ask --wait 'what needs me?'                   # ask SI itself, and print its answer
si ask --to rorb1 --wait 'which port does the dev server use?'   # ask a running session
si ask --agent codex --wait 'review the diff in src/'           # ask a fresh, read-only agent
si answer a1b2c --wait                           # the answer to an earlier ask
si projects                                      # the projects in your home folder
si watch                                         # what changes in SI, as JSON lines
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
commands need SI to be open; `remember`, `recall` and `forget` work on the files, so they don't, and `si run` starts
its session straight in tmux when SI is closed. `si rpc` and `si launch` are the phone's way in. Add `--json` for the
raw answer.

**Agents can ask each other.** Any agent in SI may ask another one a question when it wants to: a second opinion from
a different model, help when it's stuck, or something another session knows. It's never a routine step, and the
starter pack's `ask-another-agent` skill tells agents when it's worth it. `si ask --to` asks a running Claude Code or
Codex session: the question waits behind its work and never answers a question it's showing you, and its chat shows
the question as from the session that asked, with a link to it. `si ask --agent` starts a fresh Claude Code (in plan
mode) or Codex (with a read-only sandbox) in the asker's folder, listed under Sessions as *Asked by* that session; at
most three run at once, and they can't start helpers of their own. SI refuses an ask to the asking session itself, to
a shell, and to a session that is waiting on the asker's own answer. `--wait` prints the answer, waiting up to nine
minutes; after that, `si answer` gets it. A fresh agent uses your plan like any session.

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
    Z["systemd timers"] -->|"si run"| S
    P["Phone, over SSH"] -->|"si rpc"| S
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
- **Schedules are systemd user timers.** Each calls `si run <name>`, which starts the run through SI's socket, or
  straight in tmux under a lock when SI is closed, and runs a slot at most once.
- **The phone is a window on the same socket.** `si rpc` relays the phone's calls to the handlers the desktop
  window uses, so the phone shows exactly what the window does.
- **Light on memory.** On a 53 MB conversation, SI uses about 300 MB in total, for the main process, the window and
  the helpers together.
- **Quiet while you're elsewhere.** What moves by itself (the paint, SI, the rainbow rings and the spinning dots) draws
  on one shared clock: 30 frames a second while you use SI, 12 while it's on screen but you aren't using it, and none
  while it's hidden, instead of every screen refresh.

## Your data

- SI makes no network requests of its own, with four exceptions: adding a skill from a GitHub link runs a shallow
  `git clone` of it, with the credentials git already has; adding or changing an API key asks that provider for its
  list of models, with the key; phone pings, if you turn them on, go through ntfy.sh (the computer posts them, the
  phone app reads them there); and SI and the phone app ask GitHub's API for the latest release every few hours, with
  no account, and download it from GitHub when you choose Update. Looking for model servers on this computer only asks
  `localhost`.
- The agents do what they always do: Claude Code, Codex and Gemini talk to their own services, or to the AI you
  started them on, and to the connectors you add.
- Where SI keeps things:
  - sessions in `~/.agents/si/sessions.json`, SI's workspace in `~/.agents/si/main`, its notes in
    `~/.agents/si/memory`, pasted screenshots and what the phone attaches in `~/.agents/si/pastes`, and the first look's choice and list in
    `~/.agents/si/setup`;
  - sessions on a schedule and their runs in `~/.agents/si/automations`, with a timer each in
    `~/.config/systemd/user` (`si-auto-<name>`), and the connector list in `~/.agents/connectors.json`;
  - paired phones in `~/.ssh/authorized_keys` (marked `si-phone`) and `~/.agents/si/phone.json`;
  - the AIs you add in `~/.config/SI/ais.json`, and their keys in `~/.config/SI/ai-keys.json`, readable only by you;
  - what SI last heard about releases in `~/.config/SI/update.json`, and an update, only while it installs, in a
    folder of its own under `~/.cache/si`;
  - the shared instructions and skills in `~/.agents`, and settings in the app's local storage. The trash is the
    standard `~/.local/share/Trash`.

## Built with

| Part | What |
| --- | --- |
| App | Electron 42, with the interface in plain HTML, CSS and JavaScript: no framework, no bundler, no npm packages |
| Sessions | tmux, and a small Python helper for terminals |
| Graphics | three.js for SI, a WebGL2 fluid simulation for the paint, GSAP for motion |
| Logos | Connector and AI provider logos from [Simple Icons](https://simpleicons.org) (CC0) |
| Terminal | xterm.js |
| Type | Figtree and JetBrains Mono, bundled |
| Desktop | Hyprland's socket and `hyprctl` for glass and placing windows; X11 directly |
| Phone | Flutter, with dartssh2 for SSH |

[docs/development.md](docs/development.md) explains the layout of the code, how to build the Arch package, and how
to run SI offscreen for tests.

## Contributing

SI is young and has only run on Arch with Hyprland, so the most useful help is running it somewhere else and saying
what breaks. [CONTRIBUTING.md](CONTRIBUTING.md) has how to build it, test it offscreen and send a change; issues
labelled [good first issue](https://github.com/DevCrazyCube/super-intelligence/labels/good%20first%20issue) and
[help wanted](https://github.com/DevCrazyCube/super-intelligence/labels/help%20wanted) are ready to pick up.
Report bugs and ideas through the issue forms, and ask questions in
[Discussions](https://github.com/DevCrazyCube/super-intelligence/discussions). A security problem goes privately,
as [SECURITY.md](SECURITY.md) says. Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

### What's next

- SI beyond Arch and Hyprland: finding Electron under other names ([#1](https://github.com/DevCrazyCube/super-intelligence/issues/1)),
  other distributions ([#2](https://github.com/DevCrazyCube/super-intelligence/issues/2)), and the glass and SI on the
  desktop on KDE Plasma and GNOME ([#4](https://github.com/DevCrazyCube/super-intelligence/issues/4)).
- A chat view for Gemini CLI sessions ([#3](https://github.com/DevCrazyCube/super-intelligence/issues/3)), and more
  coding agents ([#5](https://github.com/DevCrazyCube/super-intelligence/issues/5)).
- Scheduled sessions that say when each run is done, not only the briefing ([#6](https://github.com/DevCrazyCube/super-intelligence/issues/6)), a sturdier Gemini CLI
  sign-in ([#7](https://github.com/DevCrazyCube/super-intelligence/issues/7)), and the briefing seeing your sessions while SI is closed ([#13](https://github.com/DevCrazyCube/super-intelligence/issues/13)).
- Connectors checked against the real services: each sign-in with each agent ([#9](https://github.com/DevCrazyCube/super-intelligence/issues/9)) and the briefing's tool
  names ([#8](https://github.com/DevCrazyCube/super-intelligence/issues/8)).
- On the phone: a layout for landscape ([#12](https://github.com/DevCrazyCube/super-intelligence/issues/12)).

## How it is built

By one person directing AI coding agents, mostly [Claude Code](https://claude.com/claude-code), from inside SI.
The direction, the design and the checking are mine.

## What this repository is

The source code of SI, under the MIT license, and the pictures on this page. Every picture is SI's own code
running offscreen on a made-up example: a home folder with four small projects (orbit, fieldnotes, pixel-garden
and dotfiles), their git history, and Claude Code and Codex conversations written for the pictures. The agents in
them are stand-ins that never call a real model, SI's answer in the SI tab is scripted, and the briefing is set at
08:30. The window is laid over a generated wallpaper. `scripts/shots/` makes all of it again: see
[docs/development.md](docs/development.md).

## License

[MIT](LICENSE). The bundled fonts and libraries keep their own licenses, next to them in `ui/vendor/`.

<sub>Pictures made 2026-12-13 from SI 0.5.0; the phone and the two recordings 2026-12-10 from SI 0.2.0. Claude Code is a product of Anthropic, Codex of OpenAI and Gemini CLI
of Google; SI is not made by or affiliated with any of them.</sub>
