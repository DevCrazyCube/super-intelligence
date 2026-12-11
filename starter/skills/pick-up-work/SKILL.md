---
name: pick-up-work
description: Continue work another agent or an earlier session started, when one agent ran out of usage and another takes over, a session crashed or was lost, or someone asks what the last agent was doing, to keep going with its work, or where were we. Rebuilds the state from git, notes and live sessions before touching anything.
---

# Picking up someone else's work

Work moves between agents: one runs out of usage and another takes over, a session crashes, a teammate's agent
leaves something half done. Before changing anything, find out exactly where things stand, from what you can check.
A summary you can't check is a claim, not a state.

## 1. Find out what was happening (read only)

- **Live sessions.** In SI: `si status`, then `si transcript <id> 20` or `si peek <id> 60` for the session that did
  the work. A session's title is usually its first prompt; read the end before you trust the title.
- **The repository.** `git status`, `git log --all --oneline -20`, `git worktree list`, `git stash list`, and the
  open pull requests (`gh pr list` on GitHub). A branch or worktree named after the task is usually where it happened.
- **Pushed from somewhere else?** `git fetch`, then compare with the remote before you call anything uncommitted or
  lost.
- **The project's own records.** Its AGENTS.md or CLAUDE.md, and any progress, changelog or checklist files
  (PROGRESS.md, CHANGELOG.md, TODO.md, or a `progress/` folder from the agent-progress-log skill).
- **Notes.** SI's notes on the project (`si recall <project>`), and the agent's own memory files if it keeps any.
- **Transcripts,** when the session is gone: Claude Code keeps them in `~/.claude/projects/<folder path with dashes>/`,
  Codex in `~/.codex/sessions/<year>/<month>/<day>/`. Read from the end.

## 2. Report before you continue

In a few lines: what was being built, the last state you could verify (a commit, a test run, a deploy), what was not
done or not tested, and what you'll do next. Keep "committed and verified" apart from "the earlier agent said so".
Read the earlier work critically, and list the problems you find instead of quietly building on them.

## 3. Continue

- Stay on the same branch or worktree unless it's broken. Don't redo work that is committed and verified.
- The project's own rules come before your habits.
- Leave a trail for whoever comes next: commit messages that say why, the project's progress file, and a note for
  anything you learned that will still be true next week.
