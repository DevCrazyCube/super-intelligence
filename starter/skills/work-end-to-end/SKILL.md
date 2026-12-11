---
name: work-end-to-end
description: Take a task from request to a verified, reported result, in five steps - understand, plan, change, check, report. Use at the start of any task bigger than a one-line fix, when asked to build, add, implement, change or finish something, and before saying a task is done.
---

# A task, start to finish

## 1. Understand

- Say the goal back in one sentence, with what "done" looks like. If you can't, ask.
- Read before you write: the project's README and AGENTS.md or CLAUDE.md, the code the change touches and its tests,
  and the recent history of those files (`git log -p -n 5 -- <file>`).
- Find out how the project builds, runs and tests: the README, `package.json` scripts, a Makefile, the CI config. Run
  the tests once before you change anything, so you know which failures were there already.
- Ask about anything that changes the shape of the work: which behaviour is wanted, what must not change, where it
  runs. One short question, with the answer you'd suggest.

## 2. Plan

- For more than a few files: a short plan. Which files, in what order, and how you'll check each step. Share it when
  the work is big or the way isn't clear.
- Work on a branch, or in a worktree of your own when others share the repository (the git-worktrees skill).
- Choose a path you can check in small steps over one big switch at the end.

## 3. Change

- Small steps, each one checked: build or run the tests after each.
- Match the code around you: names, structure, error handling, comments, formatting. Run the project's formatter and
  linter.
- Add or update the test that proves the change. For a bug, write the failing test first (the debugging skill).
- No refactors on the side and no new dependency without a reason. Note other problems for your report instead.
- Keep people's data and secrets out of code, tests, fixtures and logs.

## 4. Check

- Run every check the project has. Then use the change for real: the command, the page, the API call, with the input
  the user cares about and one edge case.
- Read your whole diff (`git diff`) the way a reviewer would: leftovers, debug prints, commented-out code, files that
  don't belong.
- For an interface, look at it, in the states that matter: empty, loading, error, long text, a narrow window.
- If a check can't run here (no device, no network, no credentials), say so. Don't describe what it would show.

## 5. Report

- Lead with the result. Then what you verified and how, what you didn't, and anything the user has to decide.
- Name the files and commits; keep it short.
- Leave a trail: commit messages that say why, and the project's progress file if it keeps one (the
  agent-progress-log skill).

## Gotchas

- "The tests pass" counts only if a test covers the change.
- A test changed to match the bug is not a fix.
- On long work, report at milestones rather than going quiet for an hour.
- Done means done as asked. If you stopped short, the first line of your report says where and why.
