---
name: evidence-first-research
description: Keep a research log where every claim is labelled FACT, HYPOTHESIS, DECISION or OPEN, every fact has a dated source or command, and a linter checks it. Use when asked to research, find out, verify, check whether or compare something someone will act on (a bug's cause, a library's behaviour, a benchmark), and before reporting a number or a cause.
---

# Evidence-first research

A research answer is worth what its weakest claim is worth. Keep the claims apart by what holds them up, in a
Markdown log that a script can check. To design a test of whether something works (a backtest, a model, an A/B test),
also use `research-rigor`. Paths below are relative to this skill's folder.

## Steps

1. Copy `references/research-log-template.md` into the project, one file per question (for example
   `docs/research/<question>.md`). Write the question as a question, and the Setup paragraph: versions, operating system,
   data, and the folder the commands run from, enough for someone else to run it again.
2. Write what you believe as `[HYPOTHESIS]` lines, each with its test, and what you do not know as `[OPEN]` lines.
3. Read and run. Each thing found becomes a `[FACT]` with its evidence, added the moment it is found.
4. Give each tested hypothesis its result. Add the decisions, each pointing at the facts it rests on.
5. Run the linter. Fix the log, not the linter's complaint: a fact without evidence becomes a hypothesis or gets real
   evidence; it never gets a made-up source.
6. Run it with `--open`, read the list, and write the report (below).

## The labels

Every top-level list item is one claim and starts with one of four labels. Wrap a long claim with indented lines.

| Label | What it is | What it must carry |
|---|---|---|
| `[FACT]` | Something read in a primary source, or seen in a run | `(source: URL or doi:…, accessed YYYY-MM-DD)` or `(measured: COMMAND or FILE, YYYY-MM-DD)`, with a command in backticks |
| `[HYPOTHESIS]` | Something that may be true | `(test: how it would be checked)`, and later `(result: confirmed \| refuted \| inconclusive, where that is shown)` |
| `[DECISION]` | Something chosen | `(because: the reason, pointing at facts in the log)` |
| `[OPEN]` | Something not known | A question mark |

Prose, headings, fenced code and checkbox items (`- [ ] …`) are not claims, so the log can hold notes and a to-do
list. A plain list can be kept out of the check between `<!-- claims: off -->` and `<!-- claims: on -->`.

## The linter

Python 3.8 or newer, standard library only, no network.

```sh
LINT=~/.agents/skills/evidence-first-research/scripts/claims_lint.py   # or wherever this skill's folder is
python3 "$LINT" LOG.md                 # exit 0 clean, 1 problems, 2 cannot run
python3 "$LINT" LOG.md --open          # the open questions and the hypotheses without a result
python3 "$LINT" docs/research/*.md     # several logs; exit 1 if any has a problem
```

| Option | What it adds |
|---|---|
| `--max-age DAYS` | fail a fact whose evidence is older than this |
| `--check-files` | a `(measured: some/file, DATE)` must name a file that exists, relative to the log |
| `--offline-sources` | accept a source that is not a URL or DOI (a book, a talk), still with its date |
| `--today YYYY-MM-DD` | use this date instead of today (for tests) |

The linter checks the form: a label, the evidence, a real date that is not in the future, no hedge word in a fact.
It cannot check that a source says what the claim says, that a command was really run, or that nothing was left out.
That part is yours, and it is the rules below. To use it in CI, copy the one script into the repository.

## The report

Four parts, in this order, each taken from the log:

1. **Answer**: one or two sentences, only as strong as the facts.
2. **What it rests on**: the facts, each with its source or command.
3. **What is not known**: the output of `--open`, and the "Not measured" section.
4. **What I would do**: the decisions, and what needs the explicit yes of the person you work for.

If the answer is "not known yet", say that first and say which test would settle it.

## Rules (what the linter cannot catch)

1. **A fact is something you read or ran in this piece of work.** What you remember is a hypothesis until you have
   looked. Training knowledge, a forum answer and another agent's report are all "remembered".
2. **Primary sources.** The documentation, the source code, the paper, the standard, the dataset. A blog post about
   the documentation is a pointer to it: follow the pointer and cite where it lands. Give the URL and the day you read
   it, and say which version the page is for when it has one.
3. **A third party's claim is a fact about the claim.** "The vendor's page says 99.9 %" is a fact. "It is 99.9 %" is
   not, until something independent shows it.
4. **Never invent a result.** Every number in the log comes from a command run for this log or from a cited source.
   If neither exists, write "not measured" under the log's last heading. No estimate dressed as a measurement, no
   made-up output presented as a real one.
5. **Record the command, not the impression.** `(measured: …)` holds the exact command or the file it wrote, so
   someone else can run it. Note versions in the Setup paragraph.
6. **A hedge moves the claim.** If the sentence needs "probably", "should" or "seems", it is a hypothesis. Write it as
   one, with the test that would settle it.
7. **A hypothesis names its test before the test is run.** Then run it if it is cheap. The result is a new fact, and
   the hypothesis gets `(result: …)` pointing at it.
8. **Append, never rewrite.** A refuted hypothesis stays in the log with its result. A fact that turned out wrong stays
   too, followed by the fact that corrects it. The log is the record of how the answer was reached.
9. **Unknowns fail loudly.** An input the method does not understand, a row that does not parse, a case that was
   skipped: count it and report it. Never drop it silently, never fill it with a default.
10. **No information from later.** When judging an earlier decision or testing a rule on past data, use only what was
    known at that moment. Data used to choose a method is not used to score it. A held-out set is looked at once.
11. **Results net of costs, against doing nothing.** Report a gain after every cost that applies (time, money, fees,
    failures), next to the result of the simplest alternative, including "change nothing".
12. **A confident sentence is not evidence.** This applies to your own earlier text as much as to anyone else's.
    Re-read a claim's source before building on it.
13. **Old evidence expires.** For anything that changes (APIs, prices, versions), run the linter with `--max-age DAYS`
    and check the stale facts again.
14. **Gates before anything costly or irreversible.** The log can end in a recommendation. Spending money, publishing,
    deleting or switching something on needs the explicit yes of the person you work for, given after they have seen
    the log's open items.

## Files

- `references/research-log-template.md`: the empty log
- `references/example-log.md`: an invented log that passes the linter; `references/example-notes.md`: the same
  question as loose notes, which fails on every line
- `scripts/claims_lint.py`: the linter; `tests/test_claims_lint.py`: its tests
  (`python3 tests/test_claims_lint.py` from this folder)
