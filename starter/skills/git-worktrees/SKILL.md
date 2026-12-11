---
name: git-worktrees
description: Branches, worktrees and commits that keep work safe when several agents or people share a repository. Use when starting work in a repo, when another agent works in the same repo, before committing, rebasing, merging or pushing, and when git says detached HEAD, conflict, or that a branch is already checked out.
---

# Git and worktrees

## Start

- First `git status` and `git branch --show-current`. Uncommitted changes you didn't make are someone's work in
  progress: leave them alone, and ask.
- One task, one branch, from an up-to-date main: `git fetch`, then `git switch -c <kind>/<short-name> origin/main`.
- Someone else in the same repository, another agent or a person: use a worktree, a second checkout of the same
  repository in a folder of its own, so you never share a working tree.
  `git worktree add -b agent/<task> ~/.agents/worktrees/<project>-<task> origin/main`
  Work only in that folder. `git worktree list` shows them all.
- A branch can be checked out in only one worktree at a time, and git refuses a second ("is already checked out at" or
  "is already used by worktree at"). Make a new branch rather than forcing it.

## Commit

- Look before you commit: `git status`, `git diff`, `git diff --staged`. Stage files by name (`git add <paths>`)
  rather than `git add -A` when anything else is in the tree.
- One logical change per commit. The subject says what changed, the body why. Follow the repository's own style
  (`git log --oneline -20`).
- Never commit secrets, `.env` files, keys, build output or large binaries. If one slipped in, say so at once:
  a later commit that removes it leaves it in the history, and a key that was pushed must be revoked.
- Don't skip the hooks (`--no-verify`) to get a commit through; fix what they found.

## Bring in main, merge, push

- Bring your branch up to date: `git fetch`, then `git rebase origin/main` for a branch only you use, or
  `git merge origin/main` for one others use too. Rebasing rewrites the branch's commits, which breaks the copies other
  people have.
- Conflicts: read both sides, keep what both meant, run the tests, then go on (`git rebase --continue`, or commit the
  merge). Unsure what one side meant? Stop and ask. `git rebase --abort` or `git merge --abort` puts things back.
- Push and open pull requests only when you're asked to. Never force-push main or a shared branch. On a branch of your
  own, use `git push --force-with-lease`, never a plain `--force`.
- Don't merge your own work into main unless you were told to.

## Clean up

- After a merge: `git worktree remove <path>` (it refuses while there are uncommitted changes, which is the point),
  then `git branch -d <branch>` (`-d` refuses unmerged work; `-D` only when you're sure).
- `git worktree prune` drops the entries of worktree folders that were deleted by hand.

## When things look wrong

- Detached HEAD: `git switch -c <name>` keeps what you made; then decide where it goes.
- A commit seems lost: `git reflog` lists where HEAD has been, and `git branch rescue <sha>` brings one back.
- Before anything you can't undo (`reset --hard`, `clean -fd`, `branch -D`, a force push), make a way back first:
  `git branch backup/<name>`, or `git stash push -u`. And if the work isn't yours, ask.
