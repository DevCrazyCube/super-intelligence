---
name: laptop-safe
description: Run builds, test suites, dev servers, headless browsers, renders and big data jobs on a Linux machine without freezing it. Use before a heavy job, when memory is tight, when several agents share the computer, when a job died without a traceback, or after the machine froze, swapped hard or killed something for memory.
---

# Heavy jobs without freezing the machine

For Linux; the commands that cap memory need systemd. A laptop shares its memory between the desktop, the browser,
every agent and your job. When it runs out, it swaps and everything crawls, then the kernel's out-of-memory killer (or
earlyoom or systemd-oomd, if they run) kills something, and often not the job that caused it. Several agents each
starting "just one" test run is the usual way to get there.

## Before a heavy job

1. Look at what's free and who uses it:
   - `free -m`: the *available* column, not *free*. Keep at least 2–4 GB available for the desktop and the browser
     after your job takes its share; if that isn't there, wait, or run a smaller part of the job.
   - `ps -eo pid,user,rss,etimes,args --sort=-rss | head`: the biggest processes, with what they are and how long
     they've run. A build, test run or render near the top is someone else's heavy job.
2. One heavy job at a time on the whole machine. Agents can queue for it with one shared lock, so they never start
   together: `flock /tmp/heavy-job.lock <command>` waits until no other job holding that lock is running. Use the
   same lock file every time, and if the user or another agent has a heavy job running without it, wait for that too.
3. Cap the job, from the outside in: `flock /tmp/heavy-job.lock systemd-run --user --scope -p MemoryMax=3G -p
   MemorySwapMax=0 nice -n 10 <command>`.
   - **A ceiling** with `systemd-run` as above: about half of what's available. Past it, the kernel first slows the
     job down, then kills processes inside it; the rest of the machine isn't touched. It only works if your user's
     systemd may manage memory: `systemctl show user@$(id -u).service -p DelegateControllers` lists `memory`.
   - **Fewer workers:** `vitest run --maxWorkers=2`, `jest -w 2`, `cargo build -j 2`, `make -j2`. Each worker is
     its own process with its own memory, so fewer workers is the biggest saving.
   - **Node's heap:** `NODE_OPTIONS=--max-old-space-size=2048` limits each Node process, not the total: with four
     workers that's up to four times as much.
   - **Lower priority:** `nice -n 10`. (`ionice -c3` only takes effect with the BFQ disk scheduler, which many NVMe
     setups don't use.)
4. Make your job the first the kernel's killer and earlyoom pick if memory runs out anyway: `choom -n 1000 --
   <command>` (util-linux). systemd-oomd chooses by memory pressure instead, so the ceiling above matters more there.
5. Don't start a dev server or a browser just to look at something unless you were asked. Say how to start it.

## While it runs

- `/tmp` is often a tmpfs, which lives in memory (`df -h /tmp` says `tmpfs`). Put frames, videos, datasets and
  virtual environments on disk, for example in the project or `~/.cache`, and point `TMPDIR` there for tools that
  write big temporary files. Delete intermediate files when you're done with them.
- Never read a big file whole (logs, transcripts, datasets): `grep`, `head`, `tail`, or stream it.
- Wait for a process by its pid: `tail --pid=<pid> -f /dev/null`. A loop over `pgrep -f <pattern>` matches its own
  command line and never ends.
- Stop processes by pid. Never `pkill` by a name or a pattern: `pkill -x node` stops every Node program, other
  agents included, and `pkill -f` can match the shell it runs in.
- Stop what you started: servers, browsers, watchers, background jobs.

## When memory is tight or something died

- Show the user what uses memory, per program:
  `ps -eo rss=,comm= | awk '{m[$2]+=$1} END {for (p in m) printf "%6d MB  %s\n", m[p]/1024, p}' | sort -rn | head`.
  Stop only your own processes. Their browser and other sessions are theirs to close.
- Free memory you're holding: stop your servers and watchers, and delete your files from a tmpfs `/tmp`. Deleting a
  build cache on disk frees disk, not memory.
- A job that vanished without a traceback was probably killed for memory. Look in the kernel's log:
  `journalctl -k -b | grep -iE 'out of memory|killed process'`, or `-b -1` for the boot before, after a freeze and a
  restart. Check whether earlyoom or systemd-oomd run with `systemctl is-active earlyoom systemd-oomd`, and if so,
  read their own logs: `journalctl -u earlyoom -b`.
- A job too big for this machine belongs on a bigger one: a CI runner or a rented machine. Ask before anything that
  costs money.
