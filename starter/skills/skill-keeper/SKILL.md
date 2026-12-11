---
name: skill-keeper
description: Create, improve and retire skills in ~/.agents/skills, the skills every agent on this computer shares. Use when a task taught a procedure worth repeating, when the user corrects how something should be done, when a skill gave wrong or outdated advice, or when asked to make, fix or review a skill.
---

# Keeping skills

Skills are the shared craft of every agent on this computer. Each is a folder, `~/.agents/skills/<name>/`, with a
SKILL.md in it. SI links them into Claude Code's and Codex's own skills folders (Agents, then Link missing skills), so
one copy serves every agent.

## When to act

- **Fix** a skill the moment it was wrong, out of date or missing a step you needed, in the same task.
- **Make** one when a procedure was needed twice, took real digging to get right, or the user corrected how it's done.
  One correction is reason enough.
- **Don't** make a skill for a single fact (that's a note: `si remember`), or for a rule every agent always needs
  (that belongs in `~/.agents/AGENTS.md`).
- **Retire** a skill that's been replaced: move it out of the folder, for example to `~/.agents/skills-archive/`,
  rather than deleting it, and remove its links.

## Where

- Useful in more than one project: `~/.agents/skills/<name>/`.
- Only for one repository: that repository's own skills folder (`.claude/skills/<name>/` for Claude Code), committed
  with the code.
- Don't edit a skill someone else publishes and updates: the next update overwrites your change. Put the correction
  in a skill of your own that says when it applies.

## The bar

- Frontmatter: `name` in lowercase with hyphens, the same as the folder. `description`: what it does and when to use
  it, in the words someone would really say ("the laptop froze", "write the release notes"). The description decides
  whether an agent loads the skill, and it's loaded into every session, so keep it to two or three lines.
- Body: short and imperative. Steps first, then the gotchas. Every rule carries its reason. Aim for under 150 lines,
  and put long reference material and scripts in files next to SKILL.md.
- Paths, commands and flags must be real: run them, or `ls` them, before you write them down.
- Never a secret, key or token. Say where one lives instead.
- Write for every agent: plain shell works everywhere. Mark a step that needs one tool's feature ("Claude Code: …").

## How

1. Read the skill first, and its recent history if the folder is in git (`git log -p -- <name>`).
2. Make the change.
3. Check it. Would the description trigger on the way a real request is worded? Do the commands run? For a big
   skill, try it on a real task, or have a fresh agent read it cold (the cold-read skill).
4. If `~/.agents/skills` is a git repository, commit:
   `git -C ~/.agents/skills add <name> && git -C ~/.agents/skills commit -m "<name>: <what changed and why>"`.
5. In your final answer, say which skill you made or changed, in one line.
