/**
 * Grade validation (GRADE-METHOD.md §6–§7, T-409): forward-in-time splits, baselines (a)–(c), measures, the §7
 * criteria and a Markdown report. Offline and seeded; nothing is shown on the site.
 */
import { rng } from "@/analytics/similarity/profiles";
import {
  GRADE_CRITERIA,
  GRADE_INCOMPLETE_COHORTS,
  GRADE_OUTCOME,
  GRADE_SETTINGS,
  GRADE_SPLITS,
  TIER_UNIT,
  type GradeRole,
} from "./config";
import { outcomeTotal, type GradeRow } from "./data";
import {
  FEATURE_SETS,
  drawOutcome,
  featureContext,
  features,
  fitTiers,
  fitTwoStage,
  gradeOf,
  predict,
  quantile,
  type Example,
  type FeatureContext,
  type FeatureSet,
  type Prediction,
  type Tiers,
  type TwoStage,
} from "./model";

// ---------- measures ----------

export function brier(p: number[], y: number[]) {
  return p.reduce((a, v, i) => a + (v - y[i]) ** 2, 0) / Math.max(1, p.length);
}

/** Area under the ROC curve (rank statistic, ties counted half). */
export function auc(p: number[], y: number[]) {
  const pos = y.filter((v) => v === 1).length;
  const neg = y.length - pos;
  if (!pos || !neg) return null;
  const order = p.map((v, i) => [v, y[i]] as const).sort((a, b) => a[0] - b[0]);
  let rankSum = 0;
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j < order.length && order[j][0] === order[i][0]) j++;
    const avg = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) if (order[k][1] === 1) rankSum += avg;
    i = j;
  }
  return (rankSum - (pos * (pos + 1)) / 2) / (pos * neg);
}

const ranks = (v: number[]) => {
  const order = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(v.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j < order.length && order[j][0] === order[i][0]) j++;
    for (let k = i; k < j; k++) r[order[k][1]] = (i + j + 1) / 2;
    i = j;
  }
  return r;
};

export function spearman(a: number[], b: number[]) {
  if (a.length < 3) return null;
  const ra = ranks(a);
  const rb = ranks(b);
  const ma = ra.reduce((s, v) => s + v, 0) / ra.length;
  const mb = rb.reduce((s, v) => s + v, 0) / rb.length;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < ra.length; i++) {
    num += (ra[i] - ma) * (rb[i] - mb);
    da += (ra[i] - ma) ** 2;
    db += (rb[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : null;
}

/** Smallest k with P(X ≤ k) ≥ q for X ~ Binomial(n, p) (exact, summed in log space). */
export function binomialQuantile(n: number, p: number, q: number) {
  if (p <= 0) return 0;
  if (p >= 1) return n;
  const lp = Math.log(p);
  const lq = Math.log(1 - p);
  let logC = 0; // log C(n, 0)
  let cdf = 0;
  for (let k = 0; k <= n; k++) {
    if (k > 0) logC += Math.log(n - k + 1) - Math.log(k);
    cdf += Math.exp(logC + k * lp + (n - k) * lq);
    if (cdf >= q - 1e-12) return k;
  }
  return n;
}

export interface CalibrationDecile {
  n: number;
  /** Mean predicted P(MLB), points. */
  predicted: number;
  /** Observed share that reached MLB, points. */
  observed: number;
  /** 95% sampling interval of the observed share for a calibrated model (Binomial(n, mean predicted)), points. */
  lo: number;
  hi: number;
  /** D-032: within ±5 points of predicted, or inside the 95% sampling interval. */
  ok: boolean;
}

/**
 * Calibration by decile of predicted probability, in points (× 100). A decile passes (D-032) when the observed share
 * is within ±calibrationPoints of the mean predicted, or inside the 2.5–97.5% quantiles of Binomial(n, mean predicted).
 */
export function calibrationDeciles(p: number[], y: number[]): CalibrationDecile[] {
  const order = p.map((v, i) => i).sort((a, b) => p[a] - p[b]);
  const out: CalibrationDecile[] = [];
  for (let d = 0; d < 10; d++) {
    const idx = order.slice(Math.floor((d * order.length) / 10), Math.floor(((d + 1) * order.length) / 10));
    if (!idx.length) continue;
    const n = idx.length;
    const mean = idx.reduce((a, i) => a + p[i], 0) / n;
    const hits = idx.reduce((a, i) => a + y[i], 0);
    const lo = (100 * binomialQuantile(n, mean, 0.025)) / n;
    const hi = (100 * binomialQuantile(n, mean, 0.975)) / n;
    const predicted = 100 * mean;
    const observed = (100 * hits) / n;
    const ok = Math.abs(observed - predicted) <= GRADE_CRITERIA.calibrationPoints + 1e-9 || (observed >= lo - 1e-9 && observed <= hi + 1e-9);
    out.push({ n, predicted, observed, lo, hi, ok });
  }
  return out;
}

// ---------- rows and splits ----------

/** Rows that can be validated: enough sample, no prior MLB time (this role). */
export const eligible = (rows: GradeRow[], role: GradeRole) =>
  rows.filter((r) => r.role === role && r.sample >= GRADE_SETTINGS.minSample && !r.priorMlb);

const fullWindow = (r: GradeRow) => r.outcome.length >= GRADE_OUTCOME.windowSeasons;
const inRange = (y: number, [a, b]: readonly [number, number]) => y >= a && y <= b;

/**
 * §6.1 split: training = cohorts in the train range, test = cohorts in the test range, both with complete windows.
 * Grouped by player: a player with any training row is not a test player (their test-range rows are dropped), so
 * all of a player's rows are on one side. The training set is never filtered by what a player did in the test
 * seasons: that would select training players on information from after the training cohorts (§10).
 */
export function splitRows(rows: GradeRow[], split: (typeof GRADE_SPLITS)[number]) {
  const train = rows.filter((r) => inRange(r.year, split.train) && fullWindow(r));
  const trainPlayers = new Set(train.map((r) => r.player));
  const inTest = rows.filter((r) => inRange(r.year, split.test) && fullWindow(r));
  const test = inTest.filter((r) => !trainPlayers.has(r.player));
  return { train, test, droppedTest: inTest.length - test.length };
}

const example = (r: GradeRow, set: FeatureSet, ctx: FeatureContext, window: number = GRADE_OUTCOME.windowSeasons): Example => {
  const o = outcomeTotal(r.outcome, window);
  return { x: features(r, set, ctx).values, reached: o.reached, value: o.value };
};

function fit(set: FeatureSet, train: GradeRow[], ctx: FeatureContext, window?: number) {
  const ex = train.map((r) => example(r, set, ctx, window));
  return fitTwoStage(set, features(train[0], set, ctx).names, ex);
}

/** Resamples players with replacement (all of a player's rows together). */
function resamplePlayers(rows: GradeRow[], rand: () => number) {
  const by = new Map<string, GradeRow[]>();
  for (const r of rows) (by.get(r.player) ?? (by.set(r.player, []), by.get(r.player)!)).push(r);
  const players = [...by.keys()].sort();
  const out: GradeRow[] = [];
  for (let i = 0; i < players.length; i++) out.push(...by.get(players[Math.floor(rand() * players.length)])!);
  return out;
}

// ---------- results ----------

export interface SetResult {
  set: FeatureSet;
  brier: number;
  auc: number | null;
  calibration: CalibrationDecile[];
  maxCalibrationGap: number;
  /** D-032: every decile passes. */
  calibrated: boolean;
  spearman: number | null;
  maeTiers: number;
}

export interface Subgroup {
  dimension: string;
  group: string;
  n: number;
  /** Mean expected Grade (over predictive draws) minus actual Grade, in tier units. */
  biasTiers: number;
  judged: boolean;
}

export interface SplitResult {
  split: string;
  trainRows: number;
  testRows: number;
  testPlayers: number;
  /** Test-range rows of players who also have training rows (dropped by the grouping rule). */
  droppedTest: number;
  reachedRate: number;
  sets: SetResult[];
  /** Brier(baseline c) − Brier(Grade): point and bootstrap interval over test players. */
  brierImprovement: { point: number; lo: number; hi: number };
  coverage: number;
  /**
   * Diagnostic (not a criterion): the share of simulations in which a perfectly calibrated model passes the D-032
   * decile check at this test size (outcomes drawn as Bernoulli(predicted P(MLB)) for the same test rows).
   */
  calibrationPassIfCalibrated: number;
  subgroups: Subgroup[];
  /** Largest-magnitude standardized coefficients of the Grade's two stages (for the report). */
  topInputs: { stage: "P(MLB)" | "value"; name: string; coef: number }[];
}

export interface IncompleteResult {
  cohorts: number[];
  window: number;
  rows: number;
  sets: { set: FeatureSet; brier: number; auc: number | null }[];
}

export interface RoleValidation {
  role: GradeRole;
  rows: number;
  splits: SplitResult[];
  incomplete: IncompleteResult | null;
  criteria: { id: number; label: string; pass: boolean; detail: string }[];
  verdict: "Grade" | "P(MLB) only" | "no Grade";
}

function setResult(set: FeatureSet, preds: Prediction[], test: Example[], tiers: Tiers): SetResult {
  const p = preds.map((x) => x.pMlb);
  const y = test.map((e) => (e.reached ? 1 : 0));
  const cal = calibrationDeciles(p, y);
  return {
    set,
    brier: brier(p, y),
    auc: auc(p, y),
    calibration: cal,
    maxCalibrationGap: Math.max(0, ...cal.map((c) => Math.abs(c.predicted - c.observed))),
    calibrated: cal.every((c) => c.ok),
    spearman: spearman(preds.map((x) => x.expected), test.map((e) => e.value)),
    maeTiers: preds.reduce((a, x, i) => a + Math.abs(gradeOf(x.expected, tiers) - gradeOf(test[i].value, tiers)), 0) / Math.max(1, preds.length) / TIER_UNIT,
  };
}

function topInputs(m: TwoStage): SplitResult["topInputs"] {
  const list: SplitResult["topInputs"] = [];
  m.names.forEach((name, j) => {
    list.push({ stage: "P(MLB)", name, coef: m.logistic[j + 1] });
    if (m.gamma) list.push({ stage: "value", name, coef: m.gamma.beta[j + 1] });
  });
  return list.sort((a, b) => Math.abs(b.coef) - Math.abs(a.coef)).slice(0, 8);
}

const ageGroup = (r: GradeRow) => (r.ageVsLevel === null ? "unknown" : r.ageVsLevel < -1 ? "younger than −1 y" : r.ageVsLevel > 1 ? "older than +1 y" : "within ±1 y");

/**
 * Subgroup bias: mean of (expected Grade under the model's predictive draws − actual Grade), in tier units. The
 * expected Grade is the mean over draws, not the Grade of the expected value, so a correct model has zero bias in
 * every subgroup despite the scale's non-linearity.
 */
function subgroups(test: GradeRow[], expected: number[], actual: number[]): Subgroup[] {
  const dims: [string, (r: GradeRow) => string][] = [
    ["level", (r) => r.level],
    ["age vs level", ageGroup],
    [test[0]?.role === "hitter" ? "position group" : "throws", (r) => (r.role === "hitter" ? r.group : r.throws ?? "unknown")],
    [test[0]?.role === "hitter" ? "bats" : "usage", (r) => (r.role === "hitter" ? r.bats ?? "unknown" : r.pitcher!.apps && r.pitcher!.bf / r.pitcher!.apps >= 15 ? "starter-like" : "reliever-like")],
  ];
  const out: Subgroup[] = [];
  for (const [dimension, of] of dims) {
    const groups = new Map<string, number[]>();
    test.forEach((r, i) => (groups.get(of(r)) ?? (groups.set(of(r), []), groups.get(of(r))!)).push(i));
    for (const [group, idx] of [...groups].sort()) {
      const bias = idx.reduce((a, i) => a + expected[i] - actual[i], 0) / idx.length / TIER_UNIT;
      out.push({ dimension, group, n: idx.length, biasTiers: bias, judged: idx.length >= GRADE_CRITERIA.minSubgroupRows });
    }
  }
  return out;
}

export function validateSplit(all: GradeRow[], role: GradeRole, split: (typeof GRADE_SPLITS)[number], seed: number): SplitResult | null {
  const ctx = featureContext(all, role);
  const rows = eligible(all, role);
  const { train, test, droppedTest } = splitRows(rows, split);
  if (!train.length || !test.length) return null;
  const trainEx = train.map((r) => example(r, "grade", ctx));
  if (!trainEx.some((e) => e.reached) || trainEx.every((e) => e.reached)) return null;
  const tiers = fitTiers(trainEx.filter((e) => e.reached).map((e) => e.value));
  const models = new Map(FEATURE_SETS.map((s) => [s, fit(s, train, ctx)] as const));
  const testEx = new Map(FEATURE_SETS.map((s) => [s, test.map((r) => example(r, s, ctx))] as const));
  const preds = new Map(FEATURE_SETS.map((s) => [s, testEx.get(s)!.map((e) => predict(models.get(s)!, e.x))] as const));
  const sets = FEATURE_SETS.map((s) => setResult(s, preds.get(s)!, testEx.get(s)!, tiers));

  // Criterion 1 interval: Brier(c) − Brier(Grade) over bootstrap resamples of test players.
  const rand = rng(seed);
  const y: number[] = testEx.get("grade")!.map((e) => (e.reached ? 1 : 0));
  const pG = preds.get("grade")!.map((x) => x.pMlb);
  const pC = preds.get("baseline-c")!.map((x) => x.pMlb);
  const byPlayer = new Map<string, number[]>();
  test.forEach((r, i) => (byPlayer.get(r.player) ?? (byPlayer.set(r.player, []), byPlayer.get(r.player)!)).push(i));
  const players = [...byPlayer.keys()].sort();
  const diffs: number[] = [];
  for (let b = 0; b < GRADE_SETTINGS.improvementBootstrap; b++) {
    let sg = 0, sc = 0, n = 0;
    for (let k = 0; k < players.length; k++)
      for (const i of byPlayer.get(players[Math.floor(rand() * players.length)])!) {
        sg += (pG[i] - y[i]) ** 2;
        sc += (pC[i] - y[i]) ** 2;
        n++;
      }
    diffs.push((sc - sg) / n);
  }
  diffs.sort((a, b) => a - b);
  const tail = (1 - GRADE_SETTINGS.improvementInterval) / 2;

  // How often would a perfectly calibrated model pass the D-032 decile check with this many test rows?
  let calPass = 0;
  const CAL_SIMS = 500;
  for (let k = 0; k < CAL_SIMS; k++) {
    const ySim = pG.map((p) => (rand() < p ? 1 : 0));
    if (calibrationDeciles(pG, ySim).every((c) => c.ok)) calPass++;
  }

  // 80% interval: bootstrap models over training players, outcome draws per test row, Grade quantiles.
  const boot: TwoStage[] = [];
  for (let b = 0; b < GRADE_SETTINGS.bootstrapModels; b++) {
    const sample = resamplePlayers(train, rand);
    const ex = sample.map((r) => example(r, "grade", ctx));
    if (!ex.some((e) => e.reached)) continue;
    boot.push(fitTwoStage("grade", models.get("grade")!.names, ex));
  }
  // Outcomes have an atom at Grade 20 (no MLB), so coverage uses the randomized PIT for discrete outcomes:
  // u = F(actual−) + V · (F(actual) − F(actual−)), V ~ U(0, 1), covered when u is inside the central 80%.
  // Under a correct predictive distribution u is uniform, so the expected coverage is exactly 80%.
  const lo = (1 - GRADE_SETTINGS.intervalLevel) / 2;
  let covered = 0;
  const expectedGrade: number[] = [];
  const gEx = testEx.get("grade")!;
  for (let i = 0; i < test.length; i++) {
    const bootPreds = boot.map((m) => predict(m, gEx[i].x));
    const grades: number[] = [];
    for (let d = 0; d < GRADE_SETTINGS.drawsPerRow; d++) grades.push(gradeOf(drawOutcome(bootPreds[Math.floor(rand() * bootPreds.length)], rand), tiers));
    const actual = gradeOf(gEx[i].value, tiers);
    const below = grades.filter((g) => g < actual - 1e-9).length / grades.length;
    const atMost = grades.filter((g) => g <= actual + 1e-9).length / grades.length;
    const u = below + rand() * (atMost - below);
    if (u >= lo && u <= 1 - lo) covered++;
    expectedGrade.push(grades.reduce((a, g) => a + g, 0) / grades.length);
  }

  return {
    split: split.id,
    trainRows: train.length,
    testRows: test.length,
    testPlayers: players.length,
    droppedTest,
    reachedRate: y.reduce((a, v) => a + v, 0) / y.length,
    sets,
    brierImprovement: { point: brier(pC, y) - brier(pG, y), lo: quantile(diffs, tail), hi: quantile(diffs, 1 - tail) },
    coverage: covered / test.length,
    calibrationPassIfCalibrated: calPass / CAL_SIMS,
    subgroups: subgroups(test, expectedGrade, gEx.map((e) => gradeOf(e.value, tiers))),
    topInputs: topInputs(models.get("grade")!),
  };
}

/** §6.4: 2021 cohorts, P(MLB) only, with the window that exists (trained on 2012–2019 with the same window). */
export function validateIncomplete(all: GradeRow[], role: GradeRole): IncompleteResult | null {
  const ctx = featureContext(all, role);
  const rows = eligible(all, role);
  let test = rows.filter((r) => (GRADE_INCOMPLETE_COHORTS as readonly number[]).includes(r.year));
  if (!test.length) return null;
  const window = Math.min(...test.map((r) => r.outcome.length));
  if (window < 1) return null;
  const train = rows.filter((r) => r.year <= 2019 && r.outcome.length >= window);
  const trainPlayers = new Set(train.map((r) => r.player));
  const inTest = test;
  test = inTest.filter((r) => !trainPlayers.has(r.player));
  if (!test.length) return null;
  const trainEx = train.map((r) => example(r, "grade", ctx, window));
  if (!train.length || !trainEx.some((e) => e.reached)) return null;
  const sets = FEATURE_SETS.map((s) => {
    const m = fit(s, train, ctx, window);
    const ex = test.map((r) => example(r, s, ctx, window));
    const p = ex.map((e) => predict(m, e.x).pMlb);
    const y = ex.map((e) => (e.reached ? 1 : 0));
    return { set: s, brier: brier(p, y), auc: auc(p, y) };
  });
  return { cohorts: [...GRADE_INCOMPLETE_COHORTS], window, rows: test.length, sets };
}

/** §7 criteria and verdict for one role. */
export function judge(splits: SplitResult[]): Pick<RoleValidation, "criteria" | "verdict"> {
  const complete = splits.length === GRADE_SPLITS.length;
  const get = (s: SplitResult, set: FeatureSet) => s.sets.find((x) => x.set === set)!;
  const c1 = complete && splits.every((s) => s.brierImprovement.lo > 0 && get(s, "grade").calibrated);
  const c2 = complete && splits.every((s) => (get(s, "grade").spearman ?? -Infinity) > (get(s, "baseline-c").spearman ?? Infinity));
  const c3 = complete && splits.every((s) => s.coverage >= GRADE_CRITERIA.coverage[0] && s.coverage <= GRADE_CRITERIA.coverage[1]);
  const c4 = complete && splits.every((s) => s.subgroups.filter((g) => g.judged).every((g) => Math.abs(g.biasTiers) <= GRADE_CRITERIA.maxSubgroupBias));
  const fmt = (v: number, d = 4) => v.toFixed(d);
  const criteria = [
    {
      id: 1,
      label: "P(MLB) beats baseline (c) on Brier (90% interval > 0) and is calibrated (every decile within ±5 points or its 95% sampling interval, D-032)",
      pass: c1,
      detail: splits.map((s) => `${s.split}: Δ ${fmt(s.brierImprovement.point)} [${fmt(s.brierImprovement.lo)}, ${fmt(s.brierImprovement.hi)}], max gap ${get(s, "grade").maxCalibrationGap.toFixed(1)}, deciles failing ${get(s, "grade").calibration.filter((c) => !c.ok).length}`).join("; ") || "no split",
    },
    {
      id: 2,
      label: "Expected value beats baseline (c) on Spearman correlation",
      pass: c2,
      detail: splits.map((s) => `${s.split}: ${get(s, "grade").spearman?.toFixed(3)} vs ${get(s, "baseline-c").spearman?.toFixed(3)}`).join("; ") || "no split",
    },
    {
      id: 3,
      label: "80% intervals contain 75–85% of outcomes",
      pass: c3,
      detail: splits.map((s) => `${s.split}: ${(100 * s.coverage).toFixed(1)}%`).join("; ") || "no split",
    },
    {
      id: 4,
      label: "No judged subgroup (≥ 30 rows) off by more than one tier on average",
      pass: c4,
      detail: splits.map((s) => {
        const worst = s.subgroups.filter((g) => g.judged).sort((a, b) => Math.abs(b.biasTiers) - Math.abs(a.biasTiers))[0];
        return `${s.split}: worst ${worst ? `${worst.dimension} ${worst.group} ${worst.biasTiers.toFixed(2)}` : "none judged"}`;
      }).join("; ") || "no split",
    },
  ];
  const verdict = !c1 ? "no Grade" : c2 && c3 && c4 ? "Grade" : "P(MLB) only";
  return { criteria, verdict };
}

export function validateRole(all: GradeRow[], role: GradeRole, seed = GRADE_SETTINGS.seed): RoleValidation {
  const splits = GRADE_SPLITS.map((s, i) => validateSplit(all, role, s, seed + i)).filter((s): s is SplitResult => s !== null);
  return { role, rows: eligible(all, role).length, splits, incomplete: validateIncomplete(all, role), ...judge(splits) };
}

// ---------- report ----------

const SET_LABEL: Record<FeatureSet, string> = {
  grade: "Grade model",
  "baseline-a": "(a) level",
  "baseline-b": "(b) level + age",
  "baseline-c": "(c) level + age + OPS / K−BB%",
};

export function renderGradeReport(results: RoleValidation[], meta: { source: string; generatedAt: string }) {
  const L: string[] = [];
  L.push("# Prospect Grade validation (offline)", "");
  L.push(`Source: ${meta.source}. Generated ${meta.generatedAt}. Method: docs/GRADE-METHOD.md (D-029); implementation choices §10.`);
  L.push("Draft round is not an input (owner decision open). Nothing here is shown on the site.", "");
  L.push("| Role | Rows | Verdict |", "|---|---:|---|");
  for (const r of results) L.push(`| ${r.role} | ${r.rows} | **${r.verdict}** |`);
  L.push("");
  for (const r of results) {
    L.push(`## ${r.role === "hitter" ? "Hitters" : "Pitchers"}`, "");
    L.push("| # | Criterion | Pass | Detail |", "|---|---|---|---|");
    for (const c of r.criteria) L.push(`| ${c.id} | ${c.label} | ${c.pass ? "yes" : "no"} | ${c.detail} |`);
    L.push("");
    for (const s of r.splits) {
      L.push(`### Split ${s.split}`, "");
      L.push(`Training rows ${s.trainRows}; test rows ${s.testRows} (${s.testPlayers} players; ${s.droppedTest} rows of players with training rows dropped); reached MLB ${(100 * s.reachedRate).toFixed(1)}%; 80% interval coverage (randomized PIT) ${(100 * s.coverage).toFixed(1)}%.`, "");
      L.push("| Model | Brier | AUC | Max decile gap (pts) | Spearman | MAE (tiers) |", "|---|---:|---:|---:|---:|---:|");
      for (const x of s.sets)
        L.push(`| ${SET_LABEL[x.set]} | ${x.brier.toFixed(4)} | ${x.auc?.toFixed(3) ?? "—"} | ${x.maxCalibrationGap.toFixed(1)} | ${x.spearman?.toFixed(3) ?? "—"} | ${x.maeTiers.toFixed(2)} |`);
      L.push("", `Calibration (Grade model, P(MLB) by decile, points; D-032: within ±${GRADE_CRITERIA.calibrationPoints} or inside the 95% sampling interval). At this test size a perfectly calibrated model passes this check in ${(100 * s.calibrationPassIfCalibrated).toFixed(0)}% of simulations (diagnostic, not a criterion):`, "");
      L.push("| Decile | n | Predicted | Observed | 95% interval | Pass |", "|---:|---:|---:|---:|---|---|");
      s.sets[0].calibration.forEach((c, i) => L.push(`| ${i + 1} | ${c.n} | ${c.predicted.toFixed(1)} | ${c.observed.toFixed(1)} | ${c.lo.toFixed(1)}–${c.hi.toFixed(1)} | ${c.ok ? "yes" : "no"} |`));
      L.push("", "Subgroups (mean expected Grade − actual Grade, tier units; judged at ≥ 30 rows):", "");
      L.push("| Dimension | Group | n | Bias (tiers) |", "|---|---|---:|---:|");
      for (const g of s.subgroups) L.push(`| ${g.dimension} | ${g.group} | ${g.n} | ${g.biasTiers.toFixed(2)}${g.judged ? "" : " (not judged)"} |`);
      L.push("", "Largest standardized inputs:", "");
      L.push("| Stage | Input | Coefficient |", "|---|---|---:|");
      for (const t of s.topInputs) L.push(`| ${t.stage} | ${t.name} | ${t.coef.toFixed(3)} |`);
      L.push("");
    }
    if (r.incomplete) {
      L.push(`### Incomplete cohorts (${r.incomplete.cohorts.join(", ")}; P(MLB) within ${r.incomplete.window} seasons; not judged)`, "");
      L.push("| Model | Brier | AUC |", "|---|---:|---:|");
      for (const x of r.incomplete.sets) L.push(`| ${SET_LABEL[x.set]} | ${x.brier.toFixed(4)} | ${x.auc?.toFixed(3) ?? "—"} |`);
      L.push("");
    }
  }
  return L.join("\n");
}
