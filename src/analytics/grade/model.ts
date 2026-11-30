/**
 * Grade model (GRADE-METHOD.md §4, T-409): shrunk rates, features, and the two regularized stages —
 * (a) P(MLB) by ridge logistic regression, (b) value given MLB by a ridge log-linear (gamma, log link) regression.
 * Expected value = P(MLB) × E[value | MLB]; the Grade maps it onto the §3 tiers. Pure and deterministic.
 */
import { GRADE_LEVELS, GRADE_SETTINGS, GRADE_TIER_KNOTS, type GradeRole } from "./config";
import type { GradeRow } from "./data";

// ---------- rates and shrinkage ----------

interface Rate {
  num: number;
  den: number;
}

/** Per-unit outcome distribution for a rate that is not a proportion (ISO: 0–3 bases per AB beyond a single). */
type RateDef = { key: string; of: (r: GradeRow) => Rate; binomial: boolean; iso?: (r: GradeRow) => [number, number, number, number] };

const H = (r: GradeRow) => r.hitter!;
const P = (r: GradeRow) => r.pitcher!;

export const RATE_DEFS: Record<GradeRole, RateDef[]> = {
  hitter: [
    { key: "k", binomial: true, of: (r) => ({ num: H(r).k, den: H(r).pa }) },
    { key: "bb", binomial: true, of: (r) => ({ num: H(r).bb, den: H(r).pa }) },
    {
      key: "iso",
      binomial: false,
      of: (r) => ({ num: H(r).d + 2 * H(r).t + 3 * H(r).hr, den: H(r).ab }),
      iso: (r) => [H(r).ab, H(r).d, H(r).t, H(r).hr],
    },
    { key: "babip", binomial: true, of: (r) => ({ num: H(r).h - H(r).hr, den: Math.max(0, H(r).ab - H(r).k - H(r).hr + H(r).sf) }) },
    { key: "sb", binomial: true, of: (r) => ({ num: H(r).sb, den: Math.max(H(r).sb, H(r).h - H(r).d - H(r).t - H(r).hr + H(r).bb + H(r).hbp) }) },
  ],
  pitcher: [
    { key: "k", binomial: true, of: (r) => ({ num: P(r).k, den: P(r).bf }) },
    { key: "bb", binomial: true, of: (r) => ({ num: P(r).bb, den: P(r).bf }) },
    { key: "hr", binomial: true, of: (r) => ({ num: P(r).hr, den: P(r).bf }) },
    { key: "babip", binomial: true, of: (r) => ({ num: P(r).h - P(r).hr, den: Math.max(P(r).h - P(r).hr, P(r).bf - P(r).k - P(r).bb - P(r).hbp - P(r).hr) }) },
  ],
};

/**
 * Shrinkage per level-season and rate, by the method of moments on that level-season's rows (no outcomes are used):
 * true-talent variance = between-player variance − sampling variance, k = per-unit variance / true variance, and a
 * row's rate is (num + k · mean) / (den + k). With no detectable true variance the rate is the level mean.
 */
export function shrinkRates(rows: GradeRow[], role: GradeRole): Map<GradeRow, Record<string, number>> {
  const out = new Map<GradeRow, Record<string, number>>();
  const byPool = new Map<string, GradeRow[]>();
  for (const r of rows) if (r.role === role) (byPool.get(`${r.year}:${r.level}`) ?? (byPool.set(`${r.year}:${r.level}`, []), byPool.get(`${r.year}:${r.level}`)!)).push(r);
  for (const pool of byPool.values()) {
    for (const r of pool) out.set(r, {});
    for (const def of RATE_DEFS[role]) {
      const rates = pool.map((r) => def.of(r)).map((x, i) => ({ ...x, r: pool[i] }));
      const used = rates.filter((x) => x.den > 0);
      const N = used.reduce((a, x) => a + x.den, 0);
      const mean = N ? used.reduce((a, x) => a + x.num, 0) / N : 0;
      let unitVar: number;
      if (def.binomial) unitVar = mean * (1 - mean);
      else {
        const s = pool.map((r) => def.iso!(r)).reduce<number[]>((a, v) => a.map((x, i) => x + v[i]), [0, 0, 0, 0]);
        const [ab, d, t, hr] = s;
        const p2 = ab ? d / ab : 0, p3 = ab ? t / ab : 0, p4 = ab ? hr / ab : 0;
        unitVar = p2 + 4 * p3 + 9 * p4 - (p2 + 2 * p3 + 3 * p4) ** 2;
      }
      const ss = used.reduce((a, x) => a + x.den * (x.num / x.den - mean) ** 2, 0);
      const sumSq = used.reduce((a, x) => a + x.den * x.den, 0);
      const trueVar = used.length > 1 && N > 0 ? (ss - (used.length - 1) * unitVar) / (N - sumSq / N) : 0;
      const k = trueVar > 0 ? unitVar / trueVar : Number.POSITIVE_INFINITY;
      for (const x of rates)
        out.get(x.r)![def.key] = Number.isFinite(k) ? (x.num + k * mean) / (x.den + k) : mean;
    }
  }
  return out;
}

// ---------- features ----------

export type FeatureSet = "grade" | "baseline-a" | "baseline-b" | "baseline-c";
export const FEATURE_SETS: FeatureSet[] = ["grade", "baseline-a", "baseline-b", "baseline-c"];

const levelRank = (level: string) => GRADE_LEVELS.indexOf(level as (typeof GRADE_LEVELS)[number]);

/** Raw OPS (hitters) or K−BB% (pitchers): the baseline (c) performance measure (§6.2). */
export function baselinePerformance(r: GradeRow) {
  if (r.role === "hitter") {
    const c = H(r);
    const obpDen = c.ab + c.bb + c.hbp + c.sf;
    const obp = obpDen ? (c.h + c.bb + c.hbp) / obpDen : 0;
    const slg = c.ab ? (c.h + c.d + 2 * c.t + 3 * c.hr) / c.ab : 0;
    return obp + slg;
  }
  const c = P(r);
  return c.bf ? (c.k - c.bb) / c.bf : 0;
}

export interface FeatureContext {
  rates: Map<GradeRow, Record<string, number>>;
  /** The same player's largest-sample row of the same role in the previous season. */
  previous: Map<GradeRow, GradeRow>;
}

export function featureContext(all: GradeRow[], role: GradeRole): FeatureContext {
  const rates = shrinkRates(all, role);
  const best = new Map<string, GradeRow>();
  for (const r of all) {
    if (r.role !== role) continue;
    const k = `${r.player}:${r.year}`;
    const b = best.get(k);
    if (!b || r.sample > b.sample || (r.sample === b.sample && levelRank(r.level) > levelRank(b.level))) best.set(k, r);
  }
  const previous = new Map<GradeRow, GradeRow>();
  for (const r of all) {
    if (r.role !== role) continue;
    const p = best.get(`${r.player}:${r.year - 1}`);
    if (p) previous.set(r, p);
  }
  return { rates, previous };
}

/** Feature names and values of a row for one feature set (§4 inputs; draft round is not an input, D-029 open). */
export function features(r: GradeRow, set: FeatureSet, ctx: FeatureContext): { names: string[]; values: number[] } {
  const names: string[] = [];
  const values: number[] = [];
  const add = (n: string, v: number) => (names.push(n), values.push(v));
  for (const l of GRADE_LEVELS.slice(1)) add(`level:${l}`, r.level === l ? 1 : 0);
  if (set === "baseline-a") return { names, values };
  add("ageVsLevel", r.ageVsLevel ?? 0);
  add("ageMissing", r.ageVsLevel === null ? 1 : 0);
  if (set === "baseline-b") return { names, values };
  if (set === "baseline-c") {
    add(r.role === "hitter" ? "ops" : "kMinusBb", baselinePerformance(r));
    return { names, values };
  }
  const rates = ctx.rates.get(r)!;
  for (const def of RATE_DEFS[r.role]) add(def.key, rates[def.key]);
  if (r.role === "pitcher") add("bfPerApp", P(r).apps ? P(r).bf / P(r).apps : 0);
  add("logSample", Math.log(r.sample));
  if (r.role === "hitter") {
    for (const g of ["C", "IF", "OF"]) add(`group:${g}`, r.group === g ? 1 : 0);
    add("bats:L", r.bats === "L" ? 1 : 0);
    add("bats:S", r.bats === "S" ? 1 : 0);
  }
  add("throws:L", r.throws === "L" ? 1 : 0);
  const prev = ctx.previous.get(r);
  const prevRates = prev ? ctx.rates.get(prev) : undefined;
  add("prev:has", prev ? 1 : 0);
  add("prev:levelStep", prev ? levelRank(r.level) - levelRank(prev.level) : 0);
  add("prev:k", prevRates ? prevRates.k - rates.k : 0);
  add("prev:bb", prevRates ? prevRates.bb - rates.bb : 0);
  return { names, values };
}

// ---------- linear algebra ----------

/** Solves A x = b for a symmetric positive-definite A (Cholesky). */
export function solveSpd(A: number[][], b: number[]): number[] {
  const n = b.length;
  const L = A.map(() => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) {
        if (s <= 0) throw new Error("matrix is not positive definite");
        L[i][i] = Math.sqrt(s);
      } else L[i][j] = s / L[j][j];
    }
  const y = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i][k] * y[k];
    y[i] = s / L[i][i];
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k];
    x[i] = s / L[i][i];
  }
  return x;
}

export interface Scaler {
  mean: number[];
  sd: number[];
}

export function fitScaler(X: number[][]): Scaler {
  const p = X[0]?.length ?? 0;
  const mean = new Array<number>(p).fill(0);
  const sd = new Array<number>(p).fill(0);
  for (const x of X) for (let j = 0; j < p; j++) mean[j] += x[j] / X.length;
  for (const x of X) for (let j = 0; j < p; j++) sd[j] += (x[j] - mean[j]) ** 2 / X.length;
  return { mean, sd: sd.map((v) => (v > 1e-12 ? Math.sqrt(v) : 1)) };
}

/** Standardized design row with a leading intercept column. */
export const design = (x: number[], s: Scaler) => [1, ...x.map((v, j) => (v - s.mean[j]) / s.sd[j])];

/** Weighted ridge normal equations (intercept unpenalized): (XᵀWX + λI′) β = XᵀWz. */
function ridgeSolve(D: number[][], w: number[], z: number[], lambda: number) {
  const p = D[0].length;
  const A = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const b = new Array<number>(p).fill(0);
  for (let i = 0; i < D.length; i++) {
    const d = D[i];
    for (let j = 0; j < p; j++) {
      const wd = w[i] * d[j];
      b[j] += wd * z[i];
      for (let k = 0; k <= j; k++) A[j][k] += wd * d[k];
    }
  }
  for (let j = 0; j < p; j++) for (let k = 0; k < j; k++) A[k][j] = A[j][k];
  for (let j = 1; j < p; j++) A[j][j] += lambda;
  A[0][0] += 1e-9;
  return solveSpd(A, b);
}

const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** Ridge logistic regression by Newton–Raphson (IRLS). */
export function fitLogistic(D: number[][], y: number[], lambda: number): number[] {
  const mean = y.reduce((a, v) => a + v, 0) / y.length;
  const p0 = Math.min(1 - 1e-6, Math.max(1e-6, mean));
  let beta = [Math.log(p0 / (1 - p0)), ...new Array<number>(D[0].length - 1).fill(0)];
  for (let it = 0; it < 50; it++) {
    const w: number[] = [];
    const z: number[] = [];
    for (let i = 0; i < D.length; i++) {
      const eta = dot(D[i], beta);
      const mu = sigmoid(eta);
      const wi = Math.max(mu * (1 - mu), 1e-9);
      w.push(wi);
      z.push(eta + (y[i] - mu) / wi);
    }
    const next = ridgeSolve(D, w, z, lambda);
    const change = Math.max(...next.map((v, j) => Math.abs(v - beta[j])));
    beta = next;
    if (change < 1e-8) break;
  }
  return beta;
}

/** Ridge gamma regression with a log link (IRLS; working weights are 1 for the gamma log link). */
export function fitGammaLog(D: number[][], y: number[], lambda: number): { beta: number[]; shape: number } {
  const m = y.reduce((a, v) => a + v, 0) / y.length;
  let beta = [Math.log(m), ...new Array<number>(D[0].length - 1).fill(0)];
  const w = new Array<number>(D.length).fill(1);
  for (let it = 0; it < 100; it++) {
    const z = D.map((d, i) => {
      const eta = Math.max(-30, Math.min(30, dot(d, beta)));
      return eta + (y[i] - Math.exp(eta)) / Math.exp(eta);
    });
    const next = ridgeSolve(D, w, z, lambda);
    // Damped step: IRLS for the gamma log link can overshoot from a flat start.
    const step = next.map((v, j) => beta[j] + 0.5 * (v - beta[j]));
    const change = Math.max(...step.map((v, j) => Math.abs(v - beta[j])));
    beta = step;
    if (change < 1e-8) break;
  }
  const p = beta.length;
  let phi = 0;
  for (let i = 0; i < D.length; i++) {
    const mu = Math.exp(Math.max(-30, Math.min(30, dot(D[i], beta))));
    phi += ((y[i] - mu) / mu) ** 2;
  }
  phi /= Math.max(1, D.length - p);
  return { beta, shape: phi > 0 ? 1 / phi : 1e6 };
}

// ---------- the two-stage model ----------

export interface TwoStage {
  set: FeatureSet;
  names: string[];
  scaler: Scaler;
  logistic: number[];
  /** null when fewer than two training rows reached MLB (then E[value | MLB] is the training mean). */
  gamma: { beta: number[]; shape: number } | null;
  /** Mean value (with offset) of training rows that reached MLB, used when gamma is null. */
  fallbackMean: number;
}

export interface Example {
  x: number[];
  reached: boolean;
  value: number;
}

export function fitTwoStage(set: FeatureSet, names: string[], train: Example[], lambda = GRADE_SETTINGS.ridge): TwoStage {
  const scaler = fitScaler(train.map((e) => e.x));
  const D = train.map((e) => design(e.x, scaler));
  const logistic = fitLogistic(D, train.map((e) => (e.reached ? 1 : 0)), lambda);
  const idx = train.map((e, i) => (e.reached ? i : -1)).filter((i) => i >= 0);
  const yv = idx.map((i) => train[i].value + GRADE_SETTINGS.valueOffset);
  const fallbackMean = yv.length ? yv.reduce((a, v) => a + v, 0) / yv.length : GRADE_SETTINGS.valueOffset;
  const gamma = idx.length >= 2 ? fitGammaLog(idx.map((i) => D[i]), yv, lambda) : null;
  return { set, names, scaler, logistic, gamma, fallbackMean };
}

export interface Prediction {
  pMlb: number;
  /** E[value + offset | MLB]. */
  muGiven: number;
  shape: number;
  /** P(MLB) × E[value | MLB], runs. */
  expected: number;
}

export function predict(m: TwoStage, x: number[]): Prediction {
  const d = design(x, m.scaler);
  const pMlb = sigmoid(dot(d, m.logistic));
  const muGiven = m.gamma ? Math.exp(Math.max(-30, Math.min(30, dot(d, m.gamma.beta)))) : m.fallbackMean;
  const shape = m.gamma?.shape ?? 1;
  return { pMlb, muGiven, shape, expected: pMlb * Math.max(0, muGiven - GRADE_SETTINGS.valueOffset) };
}

// ---------- §3 tiers ----------

export interface Tiers {
  knots: { value: number; grade: number }[];
}

const quantile = (sorted: number[], q: number) => {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
};
export { quantile };

/** Tier knots from the training rows that reached MLB; ties (equal values) keep the lowest grade. */
export function fitTiers(reachedValues: number[]): Tiers {
  const v = [...reachedValues].sort((a, b) => a - b);
  const knots: Tiers["knots"] = [{ value: 0, grade: 20 }];
  for (const k of GRADE_TIER_KNOTS) {
    const value = quantile(v, k.percentile / 100);
    if (value > knots[knots.length - 1].value) knots.push({ value, grade: k.grade });
  }
  return { knots };
}

export function gradeOf(value: number, t: Tiers): number {
  const k = t.knots;
  if (value <= k[0].value) return k[0].grade;
  for (let i = 1; i < k.length; i++)
    if (value <= k[i].value) return k[i - 1].grade + ((k[i].grade - k[i - 1].grade) * (value - k[i - 1].value)) / (k[i].value - k[i - 1].value);
  return 80;
}

// ---------- sampling (80% interval) ----------

function normal(rand: () => number) {
  const u = Math.max(rand(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

/** Gamma(shape, scale) draw (Marsaglia–Tsang). */
export function gammaDraw(shape: number, scale: number, rand: () => number): number {
  if (shape < 1) return gammaDraw(shape + 1, scale, rand) * Math.pow(Math.max(rand(), 1e-12), 1 / shape);
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number, v: number;
    do {
      x = normal(rand);
      v = 1 + c * x;
    } while (v <= 0);
    v = v ** 3;
    const u = rand();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v * scale;
  }
}

/** One outcome draw from a prediction: reached ~ Bernoulli(P(MLB)), value ~ Gamma(shape, μ/shape) − offset, ≥ 0. */
export function drawOutcome(p: Prediction, rand: () => number) {
  if (rand() >= p.pMlb) return 0;
  return Math.max(0, gammaDraw(p.shape, p.muGiven / p.shape, rand) - GRADE_SETTINGS.valueOffset);
}
