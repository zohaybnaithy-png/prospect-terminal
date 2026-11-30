# Prospect Grade — methodology proposal (T-403, P-004)

**Status: approved as proposed 2026-11-28 (D-029); not implemented.** Next: the T-501 sizing estimate (§2), then
historical ingestion only after the owner approves that estimate. Still open *(owner)*: draft round as an input, decided
before the validation run. Parameters marked
*(owner)* are decisions; *(calibrate)* are set by the validation in §6 before anything is shown. As with breakout
detection and similarity, the owner chooses among options **before** the real-data run, never after.

## 0. The short version

A Prospect Grade is a claim about the **future**: how likely a player is to become a major leaguer, and how good. A
claim like that can be checked only against players whose futures are already known. Today the site holds **one
season** (2026) and no outcomes. So no Grade can be validated now, and this proposal does not offer one that cannot be
validated.

The proposal is:
1. **Define the Grade now** (§1–§5), so that its inputs, target and scale are fixed before any data is seen.
2. **Get the historical data it needs** (§2): past MiLB seasons and the MLB careers that followed. That is T-501
   (ingestion and Neon capacity approval) and T-601 (licensing) territory, so it is the owner's decision.
3. **Validate the Grade on past cohorts, forward in time** (§6), against simple baselines, with criteria fixed in
   advance (§7).
4. Show it only if it passes, and with its uncertainty (§8).

Until step 3 passes, the site keeps showing "Prospect Grade: not available".

## 1. What the Grade means

For a player at one MiLB level in one season, the Grade estimates the player's **expected MLB value over the six
seasons after that season**, from statistical performance and context only. It is reported on the familiar 20–80
scouting scale *(owner)*, defined by outcome tiers (§3), so a 50 means "the outcome expected of an average regular"
in the historical data, not a scout's opinion.

It is **not** a scouting grade, it does not use tools or video, and it does not know about injuries, makeup or
organizational plans. It is labelled "statistical Prospect Grade" everywhere.

P(MLB) (probability of reaching the majors) is computed by the same model (§4) and can be shown on its own *(owner)*.

## 2. Data

- **Training and validation:** MiLB seasons 2012–2019 and 2021 (2020 had no MiLB season), with the same per-level
  statistics the site already ingests, and MLB playing time and results through 2026 from the same provider (MLB
  Stats API). Cohorts after 2020 have incomplete outcomes; §6 handles this.
- **Context available from the provider:** birth date (age vs level, D-020), primary position, bats/throws, level,
  organization. Draft round and pick (from the provider's draft data) *(owner: include or not; it improves accuracy
  but partly encodes scouting opinion)*.
- **Not used:** any proprietary source (FanGraphs, Baseball America, Savant, TrackMan); public prospect rankings;
  anything scraped. CLAUDE.md data-licensing rules apply; public display depends on T-601.
- **Per level, never blended** (D-002): a player at two levels in a season gets an input row per level; the Grade
  shown on a level's profile uses that level's row (and the player's earlier rows, §3).

Requires approval: ingesting about nine past seasons is a live ingestion (T-501) and roughly 9× today's MiLB volume
in Neon. Estimate before approval: rows and storage per season from the 2026 load.

## 3. Target and scale

Outcome for a player-season row: MLB value in the six following seasons, in a provider-independent unit computed
from MLB statistics the site can ingest *(owner, proposed)*:
- **Hitters:** MLB plate appearances weighted by run value above replacement, approximated as
  `PA × (wOBA-like rate − replacement rate)` from box-score counts with fixed linear weights (documented, no
  park or defensive adjustments). Position group adjustments (C, SS/CF premium) as fixed published-style constants
  *(owner)*.
- **Pitchers:** batters faced weighted by (replacement FIP-like rate − FIP-like rate) from K, BB, HBP, HR.

Tiers (by percentile of outcome among players who reached MLB, fixed from the training cohorts): no MLB → 20–35;
up-and-down → 40; bench / reliever → 45; average regular → 50; above average → 55–60; star → 70+. The model predicts the
expected outcome; the Grade maps it onto the tiers. *(owner: 20–80 vs a 0–100 probability-style score)*

## 4. Model

- **Inputs per row:** level; age vs level; the similarity profiles' shrunk rates (K%, BB%, ISO, BABIP, SB rate for
  hitters; K%, BB%, HR/BF, BABIP, BF/app for pitchers) with their samples; position group; bats/throws; the same
  inputs for the player's previous level-season rows (trajectory), when they exist; draft round *(if approved)*.
- **Model:** two stages, both regularized and simple enough to explain: (a) P(MLB) by logistic regression; (b)
  expected value given MLB by a gamma/log-linear regression. Grade = expected value = P(MLB) × E[value | MLB].
  Gradient-boosted trees are the alternative *(owner)*; regression is proposed because each input's effect can be
  shown and checked ("one year younger at Double-A is worth …").
- **Per role**, not per level: level is an input, so the model learns how Double-A production translates relative to
  High-A from history instead of assuming it. This is the only place levels are related, and only through outcomes.
- **Uncertainty:** an 80% interval per player from the model (bootstrap over players), shown next to the Grade.

## 5. Output

Profile: "Statistical Prospect Grade" with the 80% interval, P(MLB), the top three inputs pushing it up and down, and
the sample it rests on. Below 100 PA / 100 BF at the level *(calibrate)*: "not enough data". AFL: not offered (the
model is trained on full MiLB seasons). No overall ranking page until the owner approves one separately.

## 6. Validation plan (before anything is shown)

Offline, seeded, one script, one Markdown report, the synthetic check first (as for breakout and similarity).

1. **Forward in time.** Train on cohorts 2012–2015, predict 2016–2017; train on 2012–2017, predict 2018–2019. The
   test cohorts are always later than the training cohorts, so the model is judged on players it was not fitted on, in
   seasons after the ones it learned from (league-wide changes count against it). Grouped by player: a player's rows
   are all in training or all in test within a split. Outcomes of every cohort are known today (six-season windows end
   by 2025), except 2021 (§6.4).
2. **Baselines:** (a) level only; (b) level + age vs level; (c) level + age + OPS (hitters) / K−BB% (pitchers). The
   Grade must beat (c), not only (a).
3. **Measures:** P(MLB): Brier score, AUC, calibration by decile. Value: rank correlation (Spearman) and mean absolute
   error in tier units; calibration of the 80% intervals (≈ 80% of outcomes inside).
4. **Incomplete outcomes:** 2021+ cohorts are used only for P(MLB) with a shorter window, reported separately.
5. **Fairness checks:** errors by level, position group, age group and handedness; no group systematically
   over- or under-graded beyond the interval.

## 7. Proposed success criteria (owner decides)

Per role:
1. P(MLB) beats baseline (c) on Brier score in both forward splits (90% bootstrap interval of the improvement > 0) and
   is calibrated: every decile within ±5 points of observed, or inside that decile's 95% sampling interval (D-032).
2. Expected value beats baseline (c) on Spearman correlation in both splits.
3. 80% intervals contain 75–85% of outcomes.
4. No subgroup in §6.5 is off by more than one tier on average.

Fails 1: no Grade and no P(MLB). Passes 1, fails 2: P(MLB) only, no Grade. A role that passes shows the Grade on
MiLB profiles with the §5 output.

## 8. What changes on the site (after approval, data and validation)

Profile: a compact Grade block (Grade, interval, P(MLB), drivers, sample) in place of "Prospect Grade: not available".
`/data`: method and validation summary. Directory: an optional Grade column. Nothing else, and no public launch before
T-601 (licensing).

## 9. Decisions requested from the owner

1. Approve the definition (§1), the scale (20–80) and the target (§3), including the position adjustments.
2. Approve the data plan (§2): historical seasons 2012–2019 and 2021 plus MLB outcomes — this is a request to start
   T-501 (live ingestion, Neon capacity; a sizing estimate comes first) — and whether draft round is an input.
3. Approve the model (§4: two-stage regularized regression) and the validation and criteria (§6–§7), including the
   outcomes "P(MLB) only" and "no Grade".
4. Confirm the order: nothing is ingested before the sizing estimate is approved, nothing is shown before the
   validation passes, and nothing is public before T-601.

## 10. Implementation choices (fixed before any real-data run, T-409)

The approved method (D-029) leaves these details to the implementation. They are fixed in
`src/analytics/grade/config.ts` before any real data exists, and may not be changed after seeing real-data results
(any change goes through the owner, like the T-406 choices for similarity).

- **Rows** (`src/analytics/grade/data.ts`): one per player, MiLB level (the four full-season levels), season and
  role, from the season-totals records (D-030). A row needs ≥ 100 PA / BF (§5). Rows of players with MLB time in this
  role in an *earlier* season are excluded (rehab assignments); MLB time in the same season is allowed (the outcome
  window starts the next season). MLB data starts in 2013, so this exclusion cannot see pre-2013 MLB time.
- **Outcome** (§3): per MLB season, hitters `(wOBA-like points − PA × league rate) / 1.25 + 20 runs per 600 PA`
  (weights BB 0.69, HBP 0.72, 1B 0.88, 2B 1.25, 3B 1.58, HR 2.03; the league rate is that MLB season's, from the same
  data), plus C +12.5, SS +7.5, CF +2.5 runs per 650 PA by primary position. Pitchers
  `(IP × league FIP-like rate − (13·HR + 3·(BB+HBP) − 2·K)) / 9 + 1.0 run per 9 IP`. The six-season total is floored
  at 0. "Reached MLB" = any MLB PA (hitters) / BF (pitchers) in the window. The 2020 MLB season counts as recorded.
- **Age**: on June 30 of the season, minus the level-season median of players with a birth date (≥ 20, D-020).
- **Shrinkage** of the §4 rates (K%, BB%, ISO, BABIP, SB per time on first for hitters; K%, BB%, HR/BF, BABIP for
  pitchers): toward the level-season mean, strength from that level-season's own rows by the method of moments
  (true variance = between-player variance − sampling variance). Season totals have no per-game data, so the
  split-half constants of the similarity profiles cannot be used. BF per appearance is not shrunk.
- **Trajectory**: the same player's largest-sample row of the same role in the previous season — has-previous, level
  step, and the change in K% and BB%.
- **Model**: standardized inputs; ridge penalty 1 on every coefficient but the intercept, in both stages. Stage (b)
  fits `value + 1 run` (so a zero outcome is positive) with a gamma log-link regression; E[value | MLB] subtracts it.
  Baselines (a)–(c) use the same two-stage model with their inputs only. Draft round is not an input (open).
- **Tiers** (§3): knots at these percentiles of the six-season outcome among training rows that reached MLB:
  10th → 35, 25th → 40, 45th → 45, 65th → 50, 80th → 55, 90th → 60, 97th → 70, 99.5th → 80; 0 → 20; linear between.
  One tier unit = 5 points.
- **Splits** (§6.1): grouped by player with the training set left as it is: a player who has any training row is not
  a test player (their test-season rows are dropped and counted in the report). The alternative — removing test
  players from training — selects training players on what they did in the test seasons, which leaks future
  information; on synthetic data it biased P(MLB) downward.
- **Interval** (§4, criterion 3): 100 bootstrap models over training players, 400 outcome draws per test row
  (reached ~ Bernoulli(P(MLB)), value ~ Gamma). About 70% of outcomes are exactly "no MLB" (Grade 20), so coverage uses
  the randomized PIT for discrete outcomes; a plain "inside the 10th–90th percentile" count would cover nearly every
  no-MLB outcome and read 90%+ for any model.
- **Subgroups** (criterion 4): mean of (expected Grade over the predictive draws − actual Grade). The Grade of the
  mean value is not used: one star dominates a group's mean.
- **Criterion 1 interval**: 1,000 bootstrap resamples of test players for Brier(c) − Brier(Grade), 90% interval.
- **Incomplete cohorts** (§6.4): 2021 rows, P(MLB) within the seasons that exist (2022–2026), trained on 2012–2019
  with the same window; reported, not judged.

## 11. Synthetic check (T-409) and a decision for the owner

`node --import tsx scripts/grade-validate.ts --synthetic [--null]`; report: docs/reports/grade-validation-synthetic.md
(fictional data only). With planted signal, the Grade model beats baseline (c) on Brier in both splits (90% interval
above 0) and on Spearman, and the intervals cover ≈ 80%. With outcomes independent of the inputs it beats nothing
(criterion 1 fails, "no Grade"). So the pipeline finds a real signal and does not invent one.

**Calibration criterion — decided (D-032, 2026-11-30).** Criterion 1 required every decile of P(MLB) within ±5
points of observed. At the expected test sizes (≈ 150 rows per decile) the sampling error of a decile's observed rate
is about ±4 points near 50%, and a *perfectly calibrated* model passed that check in only 43–51% of simulations per
split (≈ 20–25% for both). The owner chose: a decile passes when it is within ±5 points **or** inside its 95%
sampling interval (exact binomial at the decile's mean predicted P(MLB)). A perfectly calibrated model now passes in
77–82% of simulations per split (≈ 60–65% for both); the report prints this rate for every split.

**Synthetic result under D-032.** The planted-signal model still misses calibration in 1–3 deciles in three of the
four role × split cases (largest gap 14 points, hitters split A), so the synthetic verdict is "no Grade" for both
roles: the model ranks well (criteria 2–4 mostly pass) but its P(MLB) is not calibrated for test players who are new in
the test seasons (the §10 grouping rule makes every test player new). This is reported as found, not tuned; the
real-data run decides. The real-data run waits for T-505.
