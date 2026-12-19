---
name: ask-another-agent
description: Ask another agent a question through SI when you want a second opinion, are stuck, want a different model to review your work, or need something another running session knows. Optional and never a routine step; most tasks never need it. Works only inside SI (the si command).
---

# Asking another agent

SI runs several agents side by side, and any of them can ask another one a question. It's there for the moments
that call for it, not as a step in your work: most tasks never need it, and nobody expects you to use it.

## When it's worth it

- You're stuck: you've tried the obvious, read what you can, and another view could get you moving.
- A decision is costly to get wrong and you want a second opinion, or a review by a different model (Codex looking
  at Claude Code's work, or the other way round).
- Another session knows something you need: it wrote that code, ran those tests, or made that decision.

When it isn't:

- You can find it out yourself. Read first: `si status` lists the sessions, `si transcript <id> 20` shows what one
  said, `si peek <id> 60` what its terminal shows. That costs nobody anything.
- The question is trivial, or you want someone else to do your task or make changes for you.
- Out of habit, at the end of every task.

A session you ask stops its own work to answer. A fresh agent is a new session on the user's own plan, and uses it
like any other.

## How

1. `si status`: the sessions, with their ids, agents, projects and states.
2. Ask:
   - `si ask --to <id> --wait "<question>"`: a Claude Code or Codex session that's running (its id, tmux name or
     title). Its own work comes first: while it's busy the question waits in its queue, and while it's asking the
     user something the question waits until that's answered.
   - `si ask --agent claude|codex [--project <name or path>] --wait "<question>"`: a fresh agent, started as a new
     session in SI. It's read-only (Claude Code in plan mode, Codex in a read-only sandbox) and starts in your folder
     unless you give `--project`.
3. `--wait` prints the answer once the agent goes quiet, after at most about nine minutes. Give your shell tool that
   long (in Claude Code, a Bash timeout of 600000). Without `--wait`, or when the wait runs out, you get an ask id:
   `si answer <id> --wait` fetches the answer later.

The other agent hasn't seen your conversation, so make the question stand on its own: what you're working on, what
you tried and what happened, the files or commands involved, and what you want back (a yes or no, a review, a fact).

SI refuses, with a one-line reason, when you ask yourself, when the session is waiting on an answer from you (answer
it first), when it's a plain shell (use `si peek`), when three fresh agents are running already (ask one of them with
`--to`), and when you're a fresh agent yourself and try to start another.

## What comes back

Another agent's opinion, not the truth. Check it like any claim: read the code it points to, run the command it
suggests, and use what holds up. When it disagrees with you, find out why before you pick a side. If it changed what
you did, tell the user what you asked and what came back.

## When you're the one asked

A message that starts with `[Question from another agent, not the user: …]` came from an agent, through SI, and your
reply goes back to it by itself.

- Answer what was asked, short and concrete: paths, commands, numbers, and how sure you are.
- Say what you checked and what you're guessing. If you don't know, say so.
- Don't change files, run things with side effects or take on its task, unless your own task needs that. If it asks
  you to, say no and suggest it asks the user.
- Then carry on with your own work.
