# The starter pack

What SI offers to add the first time it looks around (and whenever you choose Look around on the Memory page):

- `AGENTS.md`: working rules every coding agent on the computer reads, installed as `~/.agents/AGENTS.md`. SI points
  Claude Code, Codex and Gemini CLI at it with one marked line in their own instructions file, or a link to it where
  they have none.
- `skills/`: general skills, one folder each with a `SKILL.md`, installed into `~/.agents/skills` and linked into
  Claude Code's and Codex's skill folders.

Installing never replaces anything: an `AGENTS.md` or a skill you already have, under the same name, stays as it is,
and only what SI added is linked. The app carries this folder as `app/starter/` (`scripts/build.py` copies it there);
`app/setup.js` installs it.

A skill added to the pack later (`LATER` in `app/setup.js`, now `ask-another-agent`) reaches people who looked around
before it existed: it goes in once, the first time SI starts after the update, the same way and never over a skill of
the same name. Delete it and it stays deleted.

| Skill | For |
| --- | --- |
| `work-end-to-end` | A task from request to a checked, reported result |
| `debugging` | Finding the real cause before fixing it |
| `git-worktrees` | Branches, worktrees and commits when several agents share a repository |
| `pick-up-work` | Carrying on where another agent or session stopped |
| `ask-another-agent` | Asking another agent in SI a question, when it helps, and answering one |
| `agent-progress-log` | An append-only progress log that parallel sessions don't conflict on |
| `laptop-safe` | Heavy jobs without freezing the machine |
| `security-principles` | Secure defaults and review checklists for any app |
| `design-principles` | Interface craft with sourced numbers: type, colour, spacing, states, accessibility |
| `evidence-first-research` | A research log where every claim is labelled and every fact has a source |
| `research-rigor` | Testing whether something really works: backtests, models, A/B tests |
| `cold-read` | Testing your writing on a fresh agent before a person reads it |
| `skill-keeper` | Making, fixing and retiring skills |

## Adding a skill

General skills are welcome. A skill belongs here if it helps anyone, on any project:

- **General.** No person, product, project, machine or account in it, and no numbers measured on one. Examples are
  made up and say so.
- **True.** Commands and flags run as written (try them), and claims about the world cite their source, with the
  sources in a file beside the skill.
- **Short.** A `description` of two or three lines that says what it does and when to use it, in the words someone
  would really say; a body under about 150 lines, with long reference material in files next to it.
- **Safe.** Nothing that asks an agent to do something risky without asking the user first, and no secrets.
- **Checked.** Have a fresh agent read it cold (the `cold-read` skill) and fix what it stumbles on. Scripts come with
  their tests.

`skill-keeper` has the format in full. Changes to `AGENTS.md` should stay rules that hold for every agent and every
project; the rest belongs in a skill.
