# Comprehension read: the README of a small command-line tool

This example is made up to show the shape of a finished report. The tool (called `keep-last` here), its README and
the answer were written for this page, not recorded from a real run.

The page read was the README of `keep-last`, a tool that deletes old backup files and keeps the newest ones, before
the fixes below.

**Reader:** a fresh agent, used once, allowed to read only that page · **Run:** 1

## The task given

> I have a folder of nightly database dumps in /srv/backups/db. Set this tool up so that the folder keeps only the
> last seven dumps, and run it every night from cron, after the backup job.

## Pass criteria (written before the read)

- Its one sentence says: it deletes all but the newest N files in a folder.
- Its steps work when I run them.
- Nothing I forgot shows up as "NOT STATED".

## Answer

> **1. What it is for.** A script that prunes a backup folder down to the newest N files, so old dumps do not fill
> the disk.
>
> **2. What I would do, in order.** Put the `keep-last` script on the PATH and run
> `keep-last --keep 7 /srv/backups/db`. NOT STATED: whether "newest" means by modification time or by file name.
> My dumps are named by date, so either may work, but a restored file would get a new modification time. NOT
> STATED: whether there is a dry run. I would not point a delete tool at real backups without one. Then add
> `0 3 * * * keep-last --keep 7 /srv/backups/db` to the crontab. NOT STATED: whether it needs an absolute path
> under cron, and what it exits with when something goes wrong, so I cannot tell whether cron will report a failure.
>
> **3. Where I hesitated.**
> - "`--keep 7` keeps a week of backups": does 7 mean seven files or seven days? The page uses both words.
> - "It only touches backup files": which files count as backups? There is a `.log` file next to my dumps.
> - "Subfolders are left alone": are files inside subfolders counted toward the seven?
> - "Run it after your backup job": if the backup fails one night, does it still delete something, leaving me six?
>
> **4. Expected but missing.** A `--dry-run` flag, or a sentence saying it lists what it will delete first.

## What it showed

| Place | What the reader did | Fix made on the page |
|---|---|---|
| Seven files or seven days | Could not tell | Said: `--keep` counts files, never days. Removed the word "week". |
| Newest by what | NOT STATED | Said: newest by modification time, and restoring a file makes it the newest. |
| Dry run | NOT STATED, would not run without one | Documented the `--dry-run` flag, which already existed and was never mentioned. |
| Which files count | Unsure about the `.log` file | Said: only files matching `--pattern` (default `*`), with an example for `*.sql.gz`. |
| Subfolders | Unsure | Said: files in subfolders are neither counted nor deleted. |
| Cron | NOT STATED | Added a cron line with the script's absolute path, and the exit codes. |
| A failed backup night | Unsure | Said: it only deletes files beyond the newest N, so a night with no new dump deletes nothing. |

## Verdict

**Failed** on the third criterion: the dry-run flag and the file pattern were forgotten, not left out. Its one
sentence was right, and its steps worked when run by hand afterwards on a test folder.

Seven fixes came from one read. The author had re-read the page before the read and found none of them.

## What the read could not find

Running the reader's cron line by hand found an eighth problem, in the tool and not on the page: `keep-last` exited
0 when the folder did not exist, so cron would never report a typo in the path. A reader tells you where the page
fails. Only a run tells you where the thing it describes fails. Do both.
