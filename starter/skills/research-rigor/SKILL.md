---
name: research-rigor
description: Design and check a test of whether something really works (a trading strategy or backtest, an ML model, an A/B test, any change), catching leakage, lookahead, survivorship, assumed costs, multiple testing and paper-versus-live gaps. Use when backtesting, when asked if an edge, model or change really works, before reporting or reviewing a result.
---

# Research rigor

Most results that look good are leakage, lookahead, survivors, missing costs or the best of many tries. This skill
designs the test so a result is worth believing; use `evidence-first-research` to log the claims. More detail:
`references/traps.md`, `references/prereg-template.md`, `references/sources.md` (the works cited here).

## Steps

### 0. Before designing anything
- **Search for earlier attempts** in the project's notes and decision logs (`grep -ril '<idea words>' .`). Don't re-run
  a killed idea unless you bring a new mechanism or new data, and say which.
- **Test the rule the person you work for actually means** (their entries, exits, horizon, metric, real costs), not
  an easier version. If it fails, say so once with the numbers, then help.

### 1. Write the test before the data
1. **Question** in one sentence, and what someone would do differently with each answer.
2. **Mechanism.** Trading: who pays you, and why do they keep paying? A model or product change: the causal path from
   the change to the metric. With no mechanism you are testing a pattern, and a pattern found by searching is the
   result most likely to be noise (step 7).
3. **A written prediction**, including "expected to fail".
4. **A mechanical decision rule:** one primary metric, threshold, cluster unit, N_min (the smallest sample that can
   decide), read date, and the outcomes
   **PASS / KILL / UNDECIDED** and what each triggers. Below N_min the answer is UNDECIDED, never "early evidence".
5. **Power before data.** A/B test: the sample per arm for the smallest effect worth acting on. Sharpe ratio:
   t ≈ SR_annual·√years, so years ≈ (t_bar / SR_annual)²; SR 0.5 at t = 2 needs (2/0.5)² = 16 years, and for a given
   annual Sharpe, trading more often does not shorten that. If the data cannot decide, say so; don't run it as a test.

### 2. Pre-register and freeze (Nosek et al. 2018)
- Fill in `references/prereg-template.md`, then hash spec, data manifest and code:
  `sha256sum PREREG.md data/MANIFEST.json src/*.py > PREREG.sha256`. Commit them where you may commit (else record the
  hash in the decision log and ask), with the UTC time. Freeze before the deciding data exists or has been read.
- Every scoring step first runs `sha256sum -c --quiet PREREG.sha256` and stops on a mismatch. A change is a dated
  amendment appended with a new hash; the frozen text is never edited.
- **The holdout is read once**, and the read is logged (who, when, which commit). A window read by an earlier round or
  another agent is worn: say so in the report. Never re-run the holdout with changed rules.
- **Read on the declared date.** Stopping because it looks good, or killing it early because it looks bad, is peeking.
  A/B tests: fix N in advance or use an always-valid sequential test (Johari et al.), and check that the units per arm
  match the planned split; a mismatch means assignment or logging is broken.
- After changing code a running job uses, restart the job: a long-running process keeps running the old code.

### 3. Split honestly
**Train** (all exploration) → **validation or CV inside train** (every choice counts towards K, step 7) → **sealed
holdout** (one read of the frozen winner, once it passes on train) → **forward, paper or shadow** (data that did not
exist at the freeze: the only true out-of-sample) → **small live or online test** (the person's explicit yes, step 10).
- **Time series: never shuffle.** Walk forward, e.g. scikit-learn `TimeSeriesSplit(n_splits=k, gap=h)` with gap ≥ the
  label horizon h. **Overlapping labels:** purge training rows whose label window overlaps the test window, and embargo
  rows just after a test block (López de Prado's purged and combinatorial purged CV).
- **Group leakage:** the same user, customer, ticker, patient or device on both sides; split by entity (`GroupKFold`).
- **Point-in-time universe:** members as known on each date, delisted, churned and dead ones included.

### 4. Hunt every kind of leakage (each is a test you can run)
- **Lookahead.** Every input has a timestamp ≤ the decision time. *Truncation test:* recompute at t with data cut at t;
  the drift must be exactly 0. *Future-scramble test:* scramble everything after t; the decision must not change.
- **Fills you could not have had.** Fill after signal + measured latency at the next executable price (next bar's open,
  the book or pool state when your order lands), never at the signal's own print. *Delay test:* fill one bar or one
  session later; if the edge vanishes, it was never tradable.
- **Survivorship.** Enumerate the universe from the source, dead members included; compare outcomes of kept and dropped
  rows. Never report resolved-only results; charge dropouts a range of losses up to total loss, and report each.
- **Roster lookahead.** A list chosen knowing the outcome (today's leaderboard or index members). Random controls do not
  cure it; freeze the list and test it forward.
- **Target leakage through features.** Whole-lifetime columns, counts that include later events, scaling or feature
  selection fitted on all data. Fit every step inside a `Pipeline` on train only, and ask of each column "could I
  have known this at decision time?"
- **Conditioning on the outcome.** Filters such as "has N bars of history", "still listed" or "finished the funnel"
  keep the survivors and can turn a fail into a pass.
- **Timestamps.** Wrong zones, timestamps sorted as strings, stale vendor stamps, snapshots taken before the close,
  clock drift. Store UTC with the zone and compute epochs with timezone-aware tools.
- **Asynchronous prices.** Two legs priced at different instants manufacture mean reversion. Measurement noise pulls
  the lag-1 autocorrelation of changes towards −0.5 (pure noise gives exactly −0.5): that is bounce, not edge.
- **Data defects.** Duplicate rows and joins that multiply rows (count rows before and after each join); a negated book
  that adds costs back (negate the *signal* and re-book with costs, never negate net P&L); ledgers missing opening
  inventory (reconcile bought = sold + held first); API sorting or paging that does not do what its name says.

### 5. Costs from the source, not assumed
- Trading: fee per side, half-spread at fill time, slippage and impact at your size, platform or routing fees, financing
  or borrow, minimum size, latency. Source each from the venue's docs or a decoded receipt, with URL and date; read fees
  from the trade event at runtime where you can. Friction moves with the signal: price it at that moment.
- Models and product changes: compute and serving cost, latency, the people needed to run it, and what each false
  positive and false negative costs.
- One pinned cost for every evaluator, plus a 2× stress. **Gross first:** if gross does not clear the bar (step 7), no
  cost fix saves it. Score excess return over cash, or a total-return score gets the risk-free rate for free. Check the
  venue is open to the person's jurisdiction, and call a sandbox host once before relying on it.

### 6. Baselines and controls
Put every result next to **cash** and **buy-and-hold** of the same universe, **random entry** in the same names and
hours, a **placebo** (the same pipeline on permuted signals, size- and exposure-matched; a calendar placebo for
event-timed ideas) and **matched controls** chosen when each case is first seen. ML: the **simplest model** (majority
class, last value, logistic regression). A/B: an **A/A test** of the pipeline. If random re-pairing of controls gives
the same difference, it is selection, not cause. Test the placebo itself on data with no signal: it must give zero.

### 7. Count the trials
- **K = every variant scored on the data:** parameters, universes, filters, exits, horizons, sign choices, quick looks,
  earlier and other agents' rounds. A choice made after seeing the data is a trial even if run once (Gelman & Loken).
- The bar rises with K. The expected best Sharpe of K skill-less trials is σ_SR·[(1−γ)Φ⁻¹(1−1/K) + γΦ⁻¹(1−1/(Ke))]
  (σ_SR: the spread of the trials' Sharpes; γ ≈ 0.5772): 2.53 σ at K = 100, 3.26 σ at K = 1000 (Bailey & López de
  Prado). Conservative quick bar: √(2 ln K). Use Bonferroni for a few tests, Benjamini-Hochberg FDR for screens,
  Romano-Wolf StepM or Hansen's SPA for correlated strategy families, a deflated Sharpe ratio ≥ 0.95 for the chosen
  one, t > 3 for a new factor (Harvey, Liu & Zhu).
- **Expect zeros.** Most honest rounds find nothing. Something revived after a kill is an upper bound inflated by
  selection; only new data settles it.

### 8. Effect size with uncertainty
- Report the effect in units that matter (net per trade, %/yr, money at the real size, accuracy or conversion points)
  with a 95 % CI, mean **and** median, N and clusters. A p-value is not the chance it is real, nor its size (ASA 2016).
- Bootstrap over the dependent unit: block or stationary bootstrap (Politis & Romano) for time series, cluster
  bootstrap by session, day, user or instrument. sd/√N over correlated rows overstates certainty.
- **Fragility, before saying which way it leans:** without the top 2 winners; the share of the result from the best
  days; a parameter neighbourhood; both sub-periods; each defensible label. ML: several seeds and splits, paired.

### 9. Data-path health (a green self-test proves nothing about the inputs)
- **Recency:** read file ages, not status fields: `stat -c '%y  %n' <file>; date -u +%FT%TZ`. **Coverage:** rows per
  feed against expected, gaps counted, every feed present in the slice the consumer reads. An empty but well-formed
  reply can be a throttle. Make one live call before trusting a scheduled job.
- When you fix an input fault, mark a **regime break** at the fix time and never pool rows across it.

### 10. Paper versus live, risk and gates
- Paper with optimistic fills, or an offline metric, is a filter: a KILL is decisive; a PASS earns a stricter test.
  Live adds latency, your own impact, stops that fill at the gap instead of the stop price, limits and outages.
- Report risk with return: worst trade, max drawdown, worst 5 %, losers per big winner, risk of ruin per leverage.
- Size with at most half Kelly, and only after a PASS: at full Kelly an edge overestimated 2× gives zero growth (Thorp
  2006). Never martingale. Compare any fitted weighting with plain equal weights out of sample.
- **Real money, paid data, keys and accounts, persistent jobs and switching anything live are the person's call.** Give
  the numbers and open items, ask that one question on its own, and act only on an explicit yes.

### 11. Report
Lead with the verdict and its number: **ALIVE / DEAD / UNDECIDED / NOT A CANDIDATE**, e.g. "DEAD: <effect> per <unit>
before costs on the design window (t <t>, n <n>); holdout left sealed". Then what it rests on (prereg hash, commit,
windows, read date), K, the checks *not* run, and what would change the verdict. No "promising" without the numbers
behind it. When wrong, retract plainly and append the fix.

## Pre-claim checklist
- [ ] Prereg hashed before the data; `sha256sum -c` passed at the read; K written down
- [ ] Holdout read once and logged; no other round or agent wore it
- [ ] Every feature and fill causal: truncation drift 0, a one-bar-later fill still works
- [ ] Universe point-in-time and survivorship-complete; dropouts charged
- [ ] Costs sourced; net and 2× stress; excess over cash; beats every baseline and the placebo
- [ ] Cluster CI; N ≥ N_min; without top 2; both halves; parameter neighbourhood; inputs recent and complete
- [ ] Hostile review by a fresh agent given the code, not your conclusion (see `cold-read`)

## Gotchas
- **Structural beats predictive.** Prefer an edge with a structural cause (a value a third party publishes, such as a
  fund's net asset value, with both sides priced at the same instant; a rule that forces someone to trade).
- **Avoiding some losses is not an edge.** A filter that removes bad trades can leave the rest negative: measure EV.
- **A high win rate is not positive EV** when each loss is large. Measure the realised win size; trailing stops cap
  winners. On a martingale price, no stopping rule over a bounded horizon adds expected value (optional stopping).
- **A proxy pass is not a pass.** A cheap gate on a proxy measure must be confirmed on the pre-registered measure.
- **A claim of absence needs each search checked on its own:** `grep -c a f && grep -c b f` stops at the first zero.
- **Reviewing another agent's research:** reproduce one headline number from the pinned commit; ask for K and the
  holdout read log; compare fill and signal times; trace the universe; inspect the placebo; check input file ages.
