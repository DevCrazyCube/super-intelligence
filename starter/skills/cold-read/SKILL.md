---
name: cold-read
description: Test your own writing on a fresh agent that has seen none of your context, before a real person reads it. A surprise read checks whether a punchline, twist, reveal or hook is guessed too early; a comprehension read checks whether a stranger can do the task from a README, prompt, brief or hand-off note alone. Use before sending any of these.
---

# Cold read

You wrote it, so you cannot read it for the first time. You know the turn, so it cannot surprise you. You know the
missing step, so you do not see that it is missing. A fresh agent has neither problem.

A cold read is cheap and narrow. It catches two things: **the predictable** (the reader saw it coming) and **the
unexplainable** (the reader cannot say why it happened, or cannot do the task). It does not tell you whether
something is good.

## Steps

1. **Pick the form.** A surprise read is for a turn: a punchline, twist, reveal, hook or headline. A comprehension
   read is for a page someone must act on: a README, a prompt for another agent, a brief, an instruction, a
   hand-off note.
2. **Write the pass criteria first**, in a copy of [templates/surprise-read.md](templates/surprise-read.md) or
   [templates/comprehension-read.md](templates/comprehension-read.md). Criteria written after the answers make every
   answer look like a pass.
3. **Start a fresh reader**, as described under "Starting a fresh reader" below.
4. **Send only what the audience gets**, with the questions for that form (below).
5. **Paste the answers unedited** into the report, and give a verdict per criterion.
6. **On a fail, fix the text and read again with a new reader.** The old reader already knows the answer.

## The rules that make it a cold read

1. **A reader that has seen nothing.** Start a new agent. Never fork yourself, never continue an agent that has read
   an earlier version, and never paste your reasoning "for context".
2. **Give it only what the audience gets**: the text on screen, the page, the prompt. Leave out the file name that
   gives it away, your notes, and the goal you were aiming for.
3. **Ask for what it understood, never for an opinion.** "What happens next?" and "What would you type?" give
   evidence. "Is this clear?" and "Is this funny?" give politeness.
4. **Do not lead.** No "note that", no hint about what a good answer looks like, and no second try with a nudge.
5. **Use a reader once.** After a rewrite, use a new one.
6. **Write the pass criteria before you read the answers.**
7. **Keep the answers.** Paste them, unedited, under the thing they are about, so the person who decides sees them.

## Surprise read (a turn, twist, punchline, reveal or hook)

Send two messages, so the reader cannot see the turn early.

**Message 1 is only the setup**: everything the audience has before the turn, and then:

> What is the situation, in one sentence?
> What happens next? Give your three most likely guesses.

**Message 2 is the turn**, and then:

> Why did that happen, in one sentence?
> Would someone in the audience pass this on, and to whom?

It passes when all four checks hold:

| Check | Pass | What a fail means |
|---|---|---|
| The situation | It names the situation you meant. | The setup is unclear. Fix that first, because the rest of the read is void. |
| The three guesses | None of them is your turn. | Predictable: the ending only illustrates the setup. |
| The reason | It gives your reason, unprompted. | Random: the turn does not follow from anything shown. |
| Passing it on | Yes, and to a kind of person ("a teammate who always says five minutes"). | "Maybe", "a like, not a share" or "a friend" counts as a no. |

**When a guess was your turn, keep the setup and drop the turn.** The three guesses are now your list of what
everyone expects. Write a turn that comes after them, and read it cold again with a new reader. Do not loosen the
rule to save a turn you like.

Read the guesses for more than pass or fail. A reader sometimes guesses a better turn than the one you wrote.

## Comprehension read (a README, prompt, brief, instruction or hand-off)

Send one message: the page, a task a real reader would have, and these questions:

> 1. In one sentence, what is this for?
> 2. The exact steps you would take, in order. Where the page does not tell you something, do not guess
>    silently: write "NOT STATED:" and what is missing.
> 3. Every place you hesitated, re-read, or had to assume something.
> 4. One thing you expected to find and did not.

Let it read only the page. If it may open the code, it will fill the gaps from there, and your real reader will not.

It passes when:

- its one sentence is what you would have said;
- its steps would work, which you check by running them yourself;
- every "NOT STATED" is something you chose to leave out, not something you forgot.

Every hesitation is a fix, even when the reader got it right in the end. A person hesitates in the same place and
has less patience.

For a prompt you wrote for another agent, the task is the prompt's own task, and the question is: "Before you
start, what do you think is being asked, what would you do first, and what would you have to guess?"

## Starting a fresh reader

Any agent with no history of this work will do.

- **If your agent can start subagents**, start a new one (not a fork, and not one you used before) and give it only
  the message.
- **Otherwise, run a command-line agent once from an empty folder**, so it cannot read the project or the project's
  instruction files and fill gaps from there. Write the message to a file first, and use its absolute path:

```sh
cd "$(mktemp -d)" && pwd    # note this folder: a second message must run from it too
claude -p "$(cat /absolute/path/to/message-1.txt)"                         # Claude Code
codex exec --skip-git-repo-check "$(cat /absolute/path/to/message-1.txt)"  # Codex CLI (outside a git repo)
gemini -p "$(cat /absolute/path/to/message-1.txt)"                         # Gemini CLI
```

  If a CLI will not run in a folder it does not trust, add its flag for that (Gemini CLI has `--skip-trust`).
- **For a surprise read's second message**, continue the same reader. In Claude Code, run
  `claude -p --continue "$(cat /absolute/path/to/message-2.txt)"` from the same folder, since `--continue` picks up
  the most recent conversation in the current folder. With any agent, you can instead start a new reader and give it
  message 1, the first answer and message 2 together. The guesses are already on record, so seeing the turn cannot
  change them.

## Reporting

Use [templates/surprise-read.md](templates/surprise-read.md) or
[templates/comprehension-read.md](templates/comprehension-read.md). State the criteria, paste the answers, give the
verdict per criterion, and say what you changed. When a read fails, say so plainly. A stopped pitch with its three
guesses is more useful to hand over than a pitch that was let through.

The examples show the shape of a finished report:
[examples/surprise-read-comic.md](examples/surprise-read-comic.md) and
[examples/comprehension-read-readme.md](examples/comprehension-read-readme.md). Both are made up for illustration.

## Gotchas and limits

- An agent is a weak stand-in for the audience. It has read more jokes, READMEs and twists than any person, so it
  guesses turns a person would not, and it understands pages a person would not. A pass is not a promise.
- A cold read measures prediction and comprehension. It does not measure taste, timing, delivery or whether a
  picture works. Something can pass and still be dull.
- One reader is one sample. For something that matters, use three readers and look at what they agree on.
- A reader finds where the page fails, not where the thing it describes fails. After a comprehension read, run the
  steps yourself. That run can find bugs in the tool that no reader of the page could see.
- A reader that sees the file name, the folder or your notes is no longer cold. Paste the text itself, and name the
  file something neutral.
- A long, friendly answer is not a pass. Only the criteria you wrote before the read decide.
