/** Prospect Grade validation (T-409, GRADE-METHOD.md §6–§7, §10). Fictional data only, no network, no database. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { IngestionRecord } from "../src/ingestion/contracts";
import { GRADE_SPLITS } from "../src/analytics/grade/config";
import {
  gradeRowsFromRecords,
  hitterValue,
  outcomeTotal,
  pitcherValue,
  type GradeRow,
  type HitterCounts,
} from "../src/analytics/grade/data";
import { features, featureContext, fitGammaLog, fitLogistic, fitTiers, gradeOf, design, fitScaler, shrinkRates, solveSpd } from "../src/analytics/grade/model";
import { auc, binomialQuantile, brier, calibrationDeciles, judge, spearman, splitRows, validateRole, type SplitResult } from "../src/analytics/grade/validate";
import { rng } from "../src/analytics/similarity/profiles";
import { syntheticGradeRows } from "./grade-synthetic";
import { parseArgs } from "./grade-validate";

const hc = (o: Partial<HitterCounts> = {}): HitterCounts => ({ pa: 600, ab: 530, h: 150, d: 30, t: 3, hr: 20, bb: 55, k: 120, hbp: 7, sf: 8, sb: 10, ...o });

test("outcome values: hitter runs above replacement with the position adjustment; pitcher FIP-like runs; floor and window", () => {
  const league = { wobaPerPa: 0.3, fipPerIp: 3.2 };
  const c = hc();
  const points = 0.69 * 55 + 0.72 * 7 + 0.88 * (150 - 30 - 3 - 20) + 1.25 * 30 + 1.58 * 3 + 2.03 * 20;
  const expected = (points - 600 * 0.3) / 1.25 + 20;
  assert.ok(Math.abs(hitterValue(c, league, "LF") - expected) < 1e-9);
  assert.ok(Math.abs(hitterValue(c, league, "C") - (expected + (12.5 * 600) / 650)) < 1e-9);
  const p = { bf: 700, outs: 510, h: 150, hr: 18, bb: 50, k: 180, hbp: 6, apps: 30 };
  const raw = 13 * 18 + 3 * 56 - 2 * 180;
  assert.ok(Math.abs(pitcherValue(p, league) - ((170 * 3.2 - raw) / 9 + 170 / 9)) < 1e-9);
  const o = [{ offset: 1, reached: true, value: -4 }, { offset: 2, reached: true, value: 1 }, { offset: 7, reached: true, value: 50 }];
  assert.deepEqual(outcomeTotal(o), { reached: true, value: 0, seasons: 2 }, "below replacement counts as 0; offset 7 is outside");
  assert.deepEqual(outcomeTotal([{ offset: 1, reached: false, value: 0 }]), { reached: false, value: 0, seasons: 1 });
});

const bat = (player: string, season: string, levelCode: string, c: HitterCounts): IngestionRecord =>
  ({
    kind: "battingSeason", key: `${season}:${levelCode}:${player}`, player, season, levelCode, games: 100, teams: 1,
    stats: { plateAppearances: c.pa, atBats: c.ab, hits: c.h, doubles: c.d, triples: c.t, homeRuns: c.hr, walks: c.bb, strikeouts: c.k, hitByPitch: c.hbp, sacrificeFlies: c.sf, stolenBases: c.sb },
  }) as IngestionRecord;

test("rows from season-totals records: one per player, level, season and role; outcome offsets; prior MLB; age vs level", () => {
  const records: IngestionRecord[] = [];
  const players = [];
  for (let i = 0; i < 25; i++) {
    records.push(bat(`p${i}`, "milb-2014", "aa", hc({ pa: 300 + i })));
    players.push({ id: `p${i}`, birthDate: `${1990 + (i % 5)}-06-30`, position: i === 0 ? "SS" : "LF", bats: "R" as const, throws: "R" as const });
  }
  records.push(bat("p0", "milb-2014", "aaa", hc({ pa: 150 })));
  records.push(bat("p0", "mlb-2016", "mlb", hc({ pa: 400 })), bat("p1", "mlb-2013", "mlb", hc({ pa: 50 })), bat("x", "mlb-2016", "mlb", hc()));
  records.push(bat("p2", "milb-2014", "rookie", hc()) as never);
  const rows = gradeRowsFromRecords(records.filter((r) => (r as { levelCode: string }).levelCode !== "rookie"), players);
  assert.equal(rows.length, 26);
  const p0 = rows.find((r) => r.player === "p0" && r.level === "aa")!;
  assert.deepEqual(p0.outcome.map((o) => o.offset), [1, 2, 3, 4, 5, 6]);
  assert.equal(p0.outcome[1].reached, true, "2016 is offset 2");
  assert.ok(p0.outcome[1].value > 0);
  assert.equal(p0.group, "IF");
  assert.equal(p0.priorMlb, false);
  assert.equal(rows.find((r) => r.player === "p1")!.priorMlb, true, "MLB in 2013 is before the 2014 row");
  // 25 players with birth dates at 2014 AA: median age is 22 (birth years 1990–1994, five each).
  assert.ok(Math.abs(rows.find((r) => r.player === "p2")!.ageVsLevel! - 0) < 0.01);
  assert.equal(rows.find((r) => r.player === "p0" && r.level === "aaa")!.ageVsLevel, null, "one player is below the 20-player minimum");
  const recent = gradeRowsFromRecords([bat("q", "milb-2023", "aa", hc())], [{ id: "q" }]);
  assert.equal(recent[0].outcome.length, 3, "2024–2026 only");
});

const row = (o: Partial<GradeRow>): GradeRow => ({
  player: "a", year: 2014, level: "aa", role: "hitter", sample: 400, hitter: hc({ pa: 400 }), age: 22, ageVsLevel: 0, group: "OF",
  position: "LF", bats: "R", throws: "R", priorMlb: false, outcome: [1, 2, 3, 4, 5, 6].map((offset) => ({ offset, reached: false, value: 0 })), ...o,
});

test("shrinkage pulls rates toward the level-season mean; no true variance means the mean; features are listed by name", () => {
  const rand = rng(3);
  const rows = Array.from({ length: 200 }, (_, i) => {
    const pa = 100 + Math.floor(rand() * 400);
    const k = Math.round(pa * (0.15 + 0.15 * rand()));
    return row({ player: `s${i}`, sample: pa, hitter: hc({ pa, ab: pa - 50, k }) });
  });
  const shrunk = shrinkRates(rows, "hitter");
  const mean = rows.reduce((a, r) => a + r.hitter!.k, 0) / rows.reduce((a, r) => a + r.hitter!.pa, 0);
  for (const r of rows.slice(0, 20)) {
    const raw = r.hitter!.k / r.hitter!.pa;
    const s = shrunk.get(r)!.k;
    assert.ok(Math.abs(s - mean) <= Math.abs(raw - mean) + 1e-12 && Math.sign(s - mean) === Math.sign(raw - mean || s - mean));
  }
  const same = Array.from({ length: 30 }, (_, i) => row({ player: `z${i}`, hitter: hc({ pa: 400, ab: 350, k: 80 }) }));
  assert.ok(Math.abs(shrinkRates(same, "hitter").get(same[0])!.k - 0.2) < 1e-12);
  const f = features(rows[0], "grade", featureContext(rows, "hitter"));
  assert.ok(f.names.includes("k") && f.names.includes("ageVsLevel") && f.names.includes("prev:has") && !f.names.some((n) => /draft/i.test(n)));
  assert.deepEqual(features(rows[0], "baseline-c", featureContext(rows, "hitter")).names, ["level:high-a", "level:aa", "level:aaa", "ageVsLevel", "ageMissing", "ops"]);
});

test("linear algebra and fits: Cholesky solve; ridge logistic and gamma regressions recover the planted structure", () => {
  const x = solveSpd([[4, 2], [2, 3]], [2, 1]);
  assert.ok(Math.abs(4 * x[0] + 2 * x[1] - 2) < 1e-12 && Math.abs(2 * x[0] + 3 * x[1] - 1) < 1e-12);
  assert.throws(() => solveSpd([[1, 2], [2, 1]], [1, 1]));
  const rand = rng(9);
  const X = Array.from({ length: 4000 }, () => [rand() * 2 - 1, rand() * 2 - 1]);
  const s = fitScaler(X);
  const D = X.map((v) => design(v, s));
  const y = X.map(([a, b]) => (rand() < 1 / (1 + Math.exp(-(0.5 + 2 * a - 1 * b))) ? 1 : 0));
  const beta = fitLogistic(D, y, 0);
  // Coefficients are per standard deviation of a uniform(−1, 1) input (sd 1/√3).
  assert.ok(Math.abs(beta[1] - 2 / Math.sqrt(3)) < 0.15 && Math.abs(beta[2] + 1 / Math.sqrt(3)) < 0.15, beta.join());
  const yg = X.map(([a]) => Math.exp(2 + 0.8 * a) * (0.5 + rand()));
  const g = fitGammaLog(D, yg, 0);
  assert.ok(Math.abs(g.beta[1] - 0.8 / Math.sqrt(3)) < 0.05, g.beta.join());
  assert.ok(g.shape > 5);
});

test("measures: Brier, AUC with ties, Spearman, calibration deciles", () => {
  assert.equal(brier([0.5, 1], [1, 1]), 0.125);
  assert.equal(auc([0.1, 0.4, 0.35, 0.8], [0, 0, 1, 1]), 0.75);
  assert.equal(auc([0.5, 0.5], [0, 1]), 0.5);
  assert.equal(auc([0.5], [1]), null);
  assert.ok(Math.abs(spearman([1, 2, 3, 4], [10, 20, 30, 40])! - 1) < 1e-12);
  assert.ok(Math.abs(spearman([1, 2, 3, 4], [4, 3, 2, 1])! + 1) < 1e-12);
  const cal = calibrationDeciles(Array.from({ length: 100 }, (_, i) => i / 100), Array.from({ length: 100 }, (_, i) => (i >= 50 ? 1 : 0)));
  assert.equal(cal.length, 10);
  assert.equal(cal[9].observed, 100);
  assert.equal(cal[0].observed, 0);
});

test("D-032 calibration: a decile passes within ±5 points or inside its 95% binomial sampling interval", () => {
  // Exact binomial quantiles: Binomial(10, 0.5) has P(X ≤ 1) = 0.0107, P(X ≤ 2) = 0.0547; P(X ≤ 8) = 0.989.
  assert.equal(binomialQuantile(10, 0.5, 0.025), 2);
  assert.equal(binomialQuantile(10, 0.5, 0.975), 8);
  assert.equal(binomialQuantile(5, 0, 0.5), 0);
  assert.equal(binomialQuantile(5, 1, 0.5), 5);
  // 100 rows per decile at p = 0.5: the interval is about 40–60, so 58 passes although it is 8 points off; 70 fails.
  const p = new Array(1000).fill(0.5);
  const y = (share: number) => Array.from({ length: 1000 }, (_, i) => (i % 100 < share ? 1 : 0));
  const near = calibrationDeciles(p, y(58));
  assert.ok(near.every((c) => c.ok && c.observed === 58 && c.lo <= 41 && c.hi >= 59), JSON.stringify(near[0]));
  assert.ok(calibrationDeciles(p, y(70)).every((c) => !c.ok));
  // Within ±5 passes even when the sampling interval is narrower (large n, extreme p).
  const big = calibrationDeciles(new Array(100_000).fill(0.02), Array.from({ length: 100_000 }, (_, i) => (i % 100 < 6 ? 1 : 0)));
  assert.ok(big.every((c) => c.ok && c.hi < 6));
});

test("tiers: 0 is 20, knots from MLB outcomes, interpolation, 80 above the top; equal knots keep the lowest grade", () => {
  const t = fitTiers(Array.from({ length: 1000 }, (_, i) => i));
  assert.equal(gradeOf(0, t), 20);
  assert.equal(gradeOf(10_000, t), 80);
  assert.ok(Math.abs(gradeOf(649.35, t) - 50) < 0.01, "65th percentile → 50");
  let prev = 0;
  for (let v = 0; v < 1100; v += 7) {
    assert.ok(gradeOf(v, t) >= prev);
    prev = gradeOf(v, t);
  }
  const ties = fitTiers([0, 0, 0, 0, 5, 10]);
  assert.ok(ties.knots.every((k, i) => i === 0 || k.value > ties.knots[i - 1].value));
});

test("splits are forward in time and grouped by player without filtering training by test seasons", () => {
  const rows = [row({ player: "a", year: 2014 }), row({ player: "a", year: 2016 }), row({ player: "b", year: 2016 }), row({ player: "c", year: 2015 }), row({ player: "d", year: 2018 })];
  const { train, test, droppedTest } = splitRows(rows, GRADE_SPLITS[0]);
  assert.deepEqual(train.map((r) => `${r.player}${r.year}`), ["a2014", "c2015"], "a stays in training although a plays in 2016");
  assert.deepEqual(test.map((r) => `${r.player}${r.year}`), ["b2016"]);
  assert.equal(droppedTest, 1);
  const short = row({ player: "e", year: 2016, outcome: row({}).outcome.slice(0, 5) });
  assert.equal(splitRows([short], GRADE_SPLITS[0]).test.length, 0, "an incomplete window is never a test row");
});

const fake = (o: { lo: number; gap: number; g: number; c: number; cov: number; bias: number }): SplitResult => ({
  split: "A", trainRows: 1, testRows: 1, testPlayers: 1, droppedTest: 0, reachedRate: 0.3, coverage: o.cov, calibrationPassIfCalibrated: 0.5,
  brierImprovement: { point: o.lo + 0.01, lo: o.lo, hi: o.lo + 0.02 }, topInputs: [],
  subgroups: [{ dimension: "level", group: "aa", n: 100, biasTiers: o.bias, judged: true }, { dimension: "level", group: "aaa", n: 5, biasTiers: 9, judged: false }],
  sets: [
    { set: "grade", brier: 0.1, auc: 0.8, calibration: [], maxCalibrationGap: o.gap, calibrated: o.gap <= 5, spearman: o.g, maeTiers: 1 },
    { set: "baseline-c", brier: 0.11, auc: 0.7, calibration: [], maxCalibrationGap: 3, calibrated: true, spearman: o.c, maeTiers: 1 },
  ] as SplitResult["sets"],
});

test("§7 verdict: Grade, P(MLB) only or no Grade; unjudged subgroups never decide", () => {
  const good = { lo: 0.001, gap: 4, g: 0.6, c: 0.5, cov: 0.8, bias: 0.5 };
  assert.equal(judge([fake(good), fake(good)]).verdict, "Grade");
  assert.equal(judge([fake(good), fake({ ...good, lo: -0.001 })]).verdict, "no Grade");
  assert.equal(judge([fake(good), fake({ ...good, gap: 5.1 })]).verdict, "no Grade", "calibration (D-032) is part of criterion 1");
  assert.equal(judge([fake(good), fake({ ...good, g: 0.4 })]).verdict, "P(MLB) only");
  assert.equal(judge([fake(good), fake({ ...good, cov: 0.9 })]).verdict, "P(MLB) only");
  assert.equal(judge([fake(good), fake({ ...good, bias: -1.2 })]).verdict, "P(MLB) only");
  assert.equal(judge([fake(good)]).verdict, "no Grade", "a missing split fails");
});

test("synthetic check: planted signal beats baseline (c); outcomes independent of the inputs do not", () => {
  const planted = validateRole(syntheticGradeRows({ seed: 5, mode: "types", playersPerSeason: 250 }), "hitter");
  assert.equal(planted.splits.length, 2);
  for (const s of planted.splits) {
    assert.ok(s.brierImprovement.lo > 0, `split ${s.split}: Brier improvement interval ${s.brierImprovement.lo}`);
    assert.ok(s.sets[0].spearman! > s.sets.find((x) => x.set === "baseline-c")!.spearman!);
    assert.ok(s.coverage > 0.72 && s.coverage < 0.88, `coverage ${s.coverage}`);
  }
  const none = validateRole(syntheticGradeRows({ seed: 5, mode: "null", playersPerSeason: 250 }), "hitter");
  assert.equal(none.criteria[0].pass, false);
  assert.equal(none.verdict, "no Grade");
});

test("CLI arguments", () => {
  assert.deepEqual(parseArgs(["--synthetic", "--null"]), { synthetic: true, null: true, records: undefined });
  assert.deepEqual(parseArgs(["--records", "x.json"]), { synthetic: false, null: false, records: "x.json" });
  assert.throws(() => parseArgs([]), /exactly one/);
  assert.throws(() => parseArgs(["--synthetic", "--records", "x.json"]), /exactly one/);
  assert.throws(() => parseArgs(["--records"]), /needs a file/);
  assert.throws(() => parseArgs(["--records", "x.json", "--null"]), /synthetic only/);
  assert.throws(() => parseArgs(["--apply"]), /Unknown argument/);
});
