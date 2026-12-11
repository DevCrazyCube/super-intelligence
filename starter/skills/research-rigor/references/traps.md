# Traps, by kind

Each entry says what the trap looks like, how to catch it, and the fix. Use this file to recognise a trap early; the
rules themselves are in `../SKILL.md`. Most entries are written for trading backtests, where they are easiest to see,
but each has a counterpart in model evaluation and experiments (sections 13 and 14).

## 1. Lookahead and fills you could not have had

- **Signal and fill on the same print.** The signal is computed from a price and the trade is booked at that same
  price. *Catch:* move the fill one bar later. *Fix:* fill strictly after the signal's own print, at the first
  executable price after the latency you measured.
- **"Forward" records that are not forward.** A scanner replays historical data and its hits land in the forward
  ledger, or a trigger time falls before the freeze. *Catch:* compare every forward entry's trigger time with the freeze
  time. *Fix:* keep observation time apart from event time, require latency as an input with no default, and refuse any
  entry whose fill price cannot be bracketed by data after the observation.
- **Entering at the close of the signal bar.** The close is only known once the bar is over. *Fix:* enter at the next
  bar's open after the time you would have seen the signal.
- **An effect that lives at an instant.** Some effects exist only at the moment of an announcement or a filing.
  *Catch:* re-enter one session later; if it is gone, the edge belonged to whoever was fastest.
- **Stops are hopes, not fills.** In thin or gapping markets a stop fills at the bar that breached it, often far
  beyond the stop price, or not at all. *Fix:* fill stops at the breaching bar's worst executable price.
- **The lookahead audit can itself be wrong.** An approximate audit can raise false alarms or miss real ones. *Fix:*
  the exact truncation test (recompute at each decision time with the data cut there) is the arbiter, and it must
  give a drift of exactly zero.

## 2. Survivorship, roster and selection

- **Survivors alone mislead.** A sample of survivors can make performance look predictable when it is not (Brown,
  Goetzmann, Ibbotson & Ross 1992).
- **A panel that silently drops rows.** Failed fetches and missing history are rarely random: the dropped rows often
  differ in outcome. *Catch:* compare the outcome rate of kept and dropped rows before using the panel. *Fix:*
  enumerate the universe from the source itself (the exchange's listings, the full user table, the chain).
- **Roster lookahead.** Today's leaderboard, today's index members or "the names that ran" replayed on their own past.
  They are on the list *because* of that past. Random controls do not cure it. *Fix:* freeze the list and the rule,
  then read prospectively.
- **Conditioning on a variable the outcome produced.** A minimum-history filter keeps assets that did not die early; a
  "completed the funnel" filter keeps users who were going to convert. *Fix:* never filter on a variable the outcome
  can cause.
- **Dropouts are the losers.** Rows that vanish (delisted, churned, unresolved) usually did worse than the rest.
  *Fix:* never report resolved-only results; charge dropouts a range of losses up to total loss and report each.
- **The label choice moves the result.** How a delisted asset or a censored user is scored can change the size of the
  effect, and sometimes its sign. *Fix:* report the result under each defensible label.
- **Matched controls that only measure "alive".** If treated rows beat matched controls, but also beat randomly
  re-paired controls by the same margin, the difference is selection, not effect. *Fix:* build the random re-pairing in
  from the start, and check the sign holds across disjoint windows. Very large headline numbers deserve a look at the
  raw feed: glitches make them.
- **Winners of a losing class.** Pick the best performers on one window and score them on the next: the profitable
  tail of a group that loses on average regresses. Copying a winner also means filling after them, usually at a worse price.
  *Fix:* select on an early window, score on a later one, at your own fill.

## 3. Target leakage through features

- **Columns that count the future.** Counts over a window that extends past the decision time, sets built from the
  whole history, and whole-lifetime columns (last price, minimum price, total count) are labels, never features.
  *Fix:* for each column, write down the time it becomes known, and forbid the rest.
- **A universe or panel built with hindsight.** *Fix:* the universe as it was known on each date.
- **A survivor picked after a null.** When the pre-registered test finds nothing and a narrow cell is then chosen from
  the validation ranking, that cell is a forking path, not a candidate. Count it in K and test it on new data.

## 4. Timestamps and clocks

- **Timestamps sorted as strings.** Mixed formats (RFC 822 and ISO 8601) sorted as text order by weekday name or
  month name. A "latest N rows" window then shows the wrong rows while everything looks green. *Fix:* parse to
  timezone-aware times before sorting.
- **Stale vendor stamps.** Free quotes whose timestamps lag the market manufacture edges. *Catch:* add one more period
  of lag; a real edge survives, a stale-stamp edge dies.
- **A snapshot taken before the close.** An "end of day" panel stamped before the close makes any comparison with the
  same day's close lookahead by construction. *Fix:* check the stamp against the session calendar.
- **An anchor priced at a different time.** Comparing a value published at one time with a price printed at another
  makes fake mean reversion. *Rule:* one tape, one instant, or nothing.
- **Wrong zone, drifting clocks.** A local time logged as UTC, block or device clocks that drift, a cache that shifts
  every row by a day. *Fix:* store UTC with the zone, compute epochs with timezone-aware code, and spot-check a few rows
  against an independent clock.

## 5. Data defects and ledgers

- **Duplicated records.** Duplicate corporate actions, events or rows inflate effects. *Fix:* deduplicate on the
  natural key and count rows before and after every join.
- **Visible fills are not complete fills.** A ledger window that misses the buys before its start books the later
  sales of that inventory as profit. *Fix:* reconcile quantities (bought = sold + still held) before any P&L.
- **Attribution inside batched transactions.** Pricing fills from transfer logs inside a routed or batched transaction
  mixes legs. Errors that only inflate do not average out. *Fix:* price each fill from the venue's own trade or swap
  event in the same transaction.
- **Negating a book adds costs back.** −(gross − cost) = −gross + cost, so a negated net book looks profitable.
  *Fix:* negate the signal and re-book it with the cost still subtracted.
- **API semantics.** A sort parameter that does not sort by what its name says, paging that silently stops at an
  offset, a filter that is ignored. *Fix:* verify ordering and limits on a small known case before labelling outcomes.
- **Claims of absence.** `grep -c a f && grep -c b f` stops at the first zero count, because `grep` exits 1 when
  nothing matches. *Fix:* run and check each search on its own before saying something does not exist.

## 6. Costs

- **An inherited cost.** A fee copied from an earlier study, a fee field that omits an extra fee, tiers by size or
  pool. *Fix:* decode the fee from the venue's own events at runtime, pin one cost for all evaluators plus a stress, and
  re-net any pending result before it counts.
- **Platform defaults are costs.** A trading front end's default tips, slippage tolerance or routing can cost more than
  fees and impact together. *Fix:* cost the exact route and settings you would use.
- **The cost wall hides a corpse.** A signal that is below the multiple-testing bar at zero cost is dead whatever its
  net looks like. A random-entry control that loses exactly the cost is the sign that the signal adds nothing. *Rule:*
  clear the bar on gross first.
- **Friction correlated with the signal.** Entering during a cascade or a launch means entering at the widest spread.
  *Fix:* price friction at the moment the signal fires, not at the average.
- **Borrow and financing.** A broker's "shortable" flag is a lending policy, not a borrow rate; hard-to-borrow fees can
  exceed the whole edge. *Fix:* measure borrow cost per name. Score excess return over cash.
- **Sandboxes that are gone.** Documentation can outlive a demo or sandbox API. *Fix:* make one request to the host
  before relying on it.

## 7. Controls and placebos

- **Random entry in the same names and hours.** Benchmark against random entry, not against zero: in many markets a
  random entry loses roughly the cost, so beating zero is not the bar.
- **A broken null.** A placebo that rotates or permutes returns can carry a directional exposure of its own and kill a
  real survivor, or pass a fake one. *Fix:* run the placebo on data with no signal and check it gives zero; match it in
  size and exposure; add a calendar placebo for event-timed ideas.
- **Bounce is not reversion.** A Hurst exponent below 0.5 or an ADF rejection is necessary for mean reversion, not
  sufficient: measurement bounce can produce both. Measurement noise pulls the lag-1 autocorrelation of changes towards
  −0.5. *Fix:* run a bounce check before the gross bar, in every window. The same artefact can fake momentum.
- **Shuffled-input placebo.** If the signal does not beat a version of itself with one input shuffled, that input
  carries nothing.

## 8. Multiple testing and forking paths

- **The bar for K formulas.** The best of K skill-less formulas is expected to reach about 2.5 Sharpe standard errors
  at K = 100 and 3.3 at K = 1000 by chance alone; √(2 ln K) is a slightly higher, conservative bar. Most rounds of a
  sweep should promote nothing, and candidates that beat the bar by chance collapse out of sample.
- **Conditioners and fitted sizing.** Every regime filter, conditioner or fitted weighting tried is a trial. *Fix:*
  count them in K, and compare against plain equal weights out of sample.
- **Revivals are upper bounds.** Re-examining killed ideas finds some that look alive again; they are inflated by the
  selection. A holdout window read by several rounds is worn. *Fix:* a forward test is the arbiter.
- **Underpowered designs.** A sweep with a high bar and a short sample may have little power to find even a real
  effect. *Fix:* compute the power of the whole design before running it; tier it (a few parameter-free primaries, then
  an FDR screen, then StepM or SPA, then a probability-of-backtest-overfitting check).

## 9. Power, uncertainty, fragility

- **Frequency does not buy power.** For a given annual Sharpe, the years of data needed scale as (t_bar / SR)²
  whatever the bar size. High frequency only turns calendar time into compute time when the archive already holds the
  data. If the design cannot detect its own effect in reasonable time, design it as a kill test plus replication.
- **The session (or day, or user) is the cluster.** Results swing between adjacent sessions by more than many real
  edges. More rows inside one cluster buy little. *Fix:* cluster bootstrap by session, instrument and day.
- **A lean given too early.** Saying a result "held up" before the parameter neighbourhood, the sub-period split and
  the best-days concentration have been checked. *Fix:* run those checks before giving any lean; retract loudly if one
  fails.
- **A proxy pass is not a pass.** A cheap gate on a proxy denominator or proxy metric can pass while the pre-registered
  measure fails. *Fix:* confirm on the pre-registered measure; a design-window death means the holdout stays sealed.
- **Premature kills are peeking too.** Retiring an arm long before its pre-registered sample is reached is the same
  error as stopping a winner early. If the person decides to stop early, record it as a decision, not as evidence.

## 10. Data path and liveness

- **Green self-tests, garbage inputs.** Truncations, swallowed exceptions and silences that look like data pass unit
  tests. Throttled feeds can return a well-formed success with zero items. Tests with stubbed fetchers cannot show an
  auth or rate-limit failure. *Fix:* assert recency and per-feed representation, make one live call before pinning a
  runner, and mark a regime break at every input fix.
- **Status fields lie.** A health file that says "connected", a dashboard that looks live, or logs that keep growing
  can all coexist with no new data. *Fix:* read the age of the newest data row and of each ledger file.
- **Notes say live; it is dead.** A tracker described as running in notes or memory may have died on its first night.
  *Fix:* check file ages before quoting any "running" status.
- **Stale process, new code.** Re-activating a configuration without restarting the process keeps the old code
  running, and continuity checks can still pass. *Fix:* restart after any code change; have the process log a hash of
  its code at start-up and refuse to run if it does not match.

## 11. Structural versus predictive

- **What is easier to trust.** Edges with a structural cause, such as a third party publishing the anchor (a fund's
  net asset value, an index) with both legs marked at the same instant. Where an anchor is published, the market tends to
  price it closely, so check the published gap before calling a drift an edge.
- **Defence is not offence.** A filter that avoids some unexitable or losing trades can be real and still "create no
  edge": measure the EV of what is left.
- **Committed outcomes.** In a game whose outcome is fixed before the round starts (a "provably fair" crash game, a
  pre-committed random draw), the chart carries no information about the outcome. A high win rate with a low
  take-profit still loses when each loss is the whole stake.
- **Martingales.** On a martingale price, no stopping rule over a bounded horizon adds expected value before costs
  (optional stopping); a trailing stop only reshapes the distribution.
- **Payoff arithmetic.** A plan that assumes large average winners can be undone by an exit that caps them. Compute the
  realised win size before believing hit rate × assumed payoff.
- **Liquidity-provider fees are not free income.** An automated market maker's LP earns fees but holds short-gamma
  inventory; impermanent loss can exceed the fees, and it grows with volatility.

## 12. Paper, live and risk

- **Paper fills are an optimistic bound.** A paper test with observed prices and a flat cost can kill an idea
  decisively; its PASS earns a causal-fill test, never money.
- **Latency and impact.** Prices move during an entry lag; your own order moves a thin market; a person acting on an
  alert is slower than the alert. *Fix:* measure each and subtract it.
- **Report the denominator.** Mean with its CI, the mean without the top 2, the number of losers per big winner, and
  regret (exits that later went much higher) next to the EV.
- **Leverage.** Report growth and risk of ruin at each leverage level; ruin probability rises steeply with leverage.
- **The person decides.** Real money, accounts and keys, paid data and persistent jobs are the person's call. A bare
  "yes" to a message with several questions is not a yes to each. Ask the gating question on its own. When agents agree
  and the person decides otherwise, record that the person decided.
- **Engage the real strategy.** Test the person's exact rule (entry, exits, horizon, real fees), state a negative
  result once with numbers, and say plainly if they turn out right.

## 13. Machine-learning models

- **Preprocessing before the split.** Scaling, imputing or selecting features on all the data leaks the test set. In
  scikit-learn's own example, feature selection on all data gave 0.76 accuracy on pure noise against the 0.5 expected
  (scikit-learn, Common pitfalls). *Fix:* split first and fit every step inside a `Pipeline`.
- **The same entity on both sides.** Near-duplicate rows, the same patient, user, document or image in train and test.
  *Fix:* split by group (`GroupKFold`) and deduplicate before splitting.
- **Tuning on the test set.** Each look at test scores while choosing models, features or thresholds is a trial.
  *Fix:* tune on validation or inner CV; read the test set once.
- **The best seed.** Reporting one lucky seed or split. Data sampling, initialisation and hyperparameter choice all
  move benchmark scores (Bouthillier et al. 2021). *Fix:* several seeds and splits, paired comparisons, the spread.
- **A complex model that only beats a weak baseline.** In civil-war prediction, complex models no longer beat
  logistic regression once leakage was fixed (Kapoor & Narayanan 2023). *Fix:* always report the simplest model.
- **Leakage in the data collection.** Leakage is usually unintentional and enters through collection and preparation
  (Kaufman, Rosset & Perlich 2011). *Fix:* for each feature, name when and how it is produced in deployment.

## 14. A/B tests and other interventions

- **Peeking.** Watching a fixed-horizon test and stopping when it looks significant inflates false positives. *Fix:*
  fix N in advance, or use an always-valid sequential method (Johari, Pekelis & Walsh).
- **Sample ratio mismatch.** The units per arm do not match the planned split. Assignment, eligibility or logging is
  broken, and the result cannot be trusted until it is explained.
- **Unit of randomisation versus unit of analysis.** Randomising by user and analysing per page view treats correlated
  rows as independent and overstates certainty. *Fix:* analyse at the unit you randomised, or cluster the errors.
- **Many metrics.** Scanning many metrics or segments and reporting the one that moved is multiple testing. *Fix:* one
  pre-registered primary metric; the rest are descriptive.
- **Novelty and learning effects.** A change can win while it is new and fade, or lose at first and recover. *Fix:*
  run long enough to see the trend, and compare early and late periods.
- **Interference between arms.** Arms that share inventory, a marketplace or a social graph affect each other. *Fix:*
  randomise by cluster (market, region, time) when units interact.
- **A broken pipeline.** *Fix:* run an A/A test first; across repeats it should flag a difference only at about the
  false-positive rate you chose.

## Textbook names for these traps

| Course term | What it looks like in practice |
|---|---|
| Data leakage (target leakage, train-test contamination) | lookahead, leaky columns, preprocessing on all data |
| Overfitting, generalisation gap | a design-window score that falls on the sealed holdout |
| Cross-validation | walk-forward, `TimeSeriesSplit(gap=)`, purged k-fold |
| Hypothesis test, p-value, power | the kill rule, the null distribution, N_min |
| Multiple comparisons | K trials, √(2 ln K), FDR, deflated Sharpe |
| Confidence interval, bootstrap | block and cluster bootstrap CIs |
| Selection, survivorship and collider bias | dropped delisted names, history-length filters, leaderboards |
| Confounding, control group | matched controls, placebos, random entry, A/A tests |
| Distribution shift | regime breaks, edges that decay after publication |
