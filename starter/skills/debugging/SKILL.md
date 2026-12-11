---
name: debugging
description: Find the real cause of a bug before fixing it - reproduce, narrow down, prove the cause, fix, keep a test. Use when something is broken, crashes, hangs, fails only sometimes, gives wrong output, when a test fails, when a fix didn't work, or when someone says it worked yesterday.
---

# Debugging from evidence

The fix comes last. First a way to make the bug happen, then its cause, proved. A fix for a guessed cause usually just
moves the bug.

## 1. Reproduce

- Get the exact failure: the command, the input, the whole error message and stack trace, the versions, and what was
  expected instead. Copy errors whole; never paraphrase them.
- Make it happen on demand, as small and as fast as you can: one test, one script, one request. Keep it; it becomes
  the regression test.
- It fails only sometimes: run it many times (`for i in $(seq 50); do <command> || break; done`) and look for what
  varies: timing, order, parallel runs, time zone, locale, random seeds, the network, caches, state left over from a
  previous run.
- It won't happen here: compare the environments (versions, config, environment variables, data, operating system),
  and get more evidence from where it does happen (logs, a trace, a core dump) instead of guessing.

## 2. Narrow it down

- Read the error, and the code at the top of the stack trace, before anything else. Most bugs are where it points.
- Halve the search space: stub out half, or feed half the input; put one log line halfway along the path and see which
  side is wrong.
- It worked before: `git bisect` finds the commit.
  `git bisect start; git bisect bad; git bisect good <sha>; git bisect run <test command>`, then `git bisect reset`.
- Check your assumptions one at a time, with evidence. Does this code run at all (a print, a breakpoint)? With the
  values you think? Is it the version you think (`which`, `--version`, the lockfile)? The config file you think?
- Use the tools: a debugger (`node --inspect`, `python3 -m pdb`, `gdb` or `lldb`), `strace -f -e trace=file` for
  which files a program opens, the browser's developer tools and network panel, `EXPLAIN` for a slow query.

## 3. Prove the cause

- Say the cause in one sentence that explains every symptom, including why it didn't fail before.
- Predict something from it, and check: "if that's it, X fails too", or "changing Y makes it pass".
- Two possible causes: find the experiment that tells them apart before you write a fix.

## 4. Fix

- Fix the cause, not the symptom: no `try` that swallows the error, no retry that hides it, no special case for the
  one input you saw.
- Add the reproduction as a test that fails before the fix and passes after it. Then run the whole suite.
- Look for the same mistake elsewhere (`grep` for the pattern).
- Take out the debug prints and the temporary code.

## 5. Report

- The cause, the evidence for it, the fix and the test. If you couldn't prove the cause, say "likely", and what
  would confirm it.

## Gotchas

- Two fixes that didn't work mean your idea of the bug is wrong. Go back to step 2 rather than trying a third variation.
- An error that went away without you knowing why is not fixed.
- Before you decide a fix didn't work, rule out stale state: a build cache, the browser's cache, `__pycache__`, an old
  server still running the previous code.
- A flaky test is a bug too, usually in the test: shared state, timing, order.
- For a question whose answer someone will act on (a cause, a number), keep a log of what you saw and ran (the
  evidence-first-research skill).
