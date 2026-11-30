/**
 * Statistical Prospect Grade: offline validation configuration (docs/GRADE-METHOD.md, approved D-029; T-409).
 * Nothing here is rendered on the site. Every value below is an implementation choice fixed before any real-data run
 * (GRADE-METHOD.md §10); changing one after seeing real-data results is not allowed.
 */

export type GradeRole = "hitter" | "pitcher";
export const GRADE_ROLES: GradeRole[] = ["hitter", "pitcher"];

/** The four full-season MiLB levels (D-030), lowest first. Their rank is the trajectory's level step. */
export const GRADE_LEVELS = ["single-a", "high-a", "aa", "aaa"] as const;
export type GradeLevel = (typeof GRADE_LEVELS)[number];

export const GRADE_OUTCOME = {
  /** §1: MLB value in the six seasons after the row's season. */
  windowSeasons: 6,
  /** Last MLB season with data (MLB season totals 2013–2026, D-030). */
  lastMlbSeason: 2026,
  /** wOBA-like linear weights per event (fixed, no park or league adjustment; §3). */
  woba: { bb: 0.69, hbp: 0.72, single: 0.88, double: 1.25, triple: 1.58, hr: 2.03 },
  /** Runs per wOBA point per PA (wOBA scale). */
  wobaScale: 1.25,
  /** Replacement level: this many runs per 600 PA below the MLB average of that season (§3). */
  hitterReplacementRunsPer600: 20,
  /**
   * §3 position adjustments (C, SS/CF premium), runs per 650 PA by primary position; every other position 0.
   * Applied to hitter outcomes only, from the player's primary position.
   */
  positionRunsPer650: { C: 12.5, SS: 7.5, CF: 2.5 } as Record<string, number>,
  /** FIP-like weights per inning: (13·HR + 3·(BB+HBP) − 2·K) / IP. */
  fip: { hr: 13, bb: 3, hbp: 3, k: -2 },
  /** Replacement pitcher: this many runs per 9 IP worse than the MLB average FIP-like rate of that season. */
  pitcherReplacementRunsPer9: 1.0,
  /** Outcomes below replacement count as 0 (no value), never negative. */
  floorAtZero: true,
} as const;

export const GRADE_SETTINGS = {
  /** §5: a row needs this many PA (hitters) / BF (pitchers) at the level, for training and for a Grade. */
  minSample: 100,
  /** Reference date for age (month-day of the row's season), as D-020 uses a date inside the season. */
  ageAsOf: "06-30",
  /** Level median age needs this many players with a birth date (D-020). */
  minAgeSample: 20,
  /** Ridge penalty on standardized coefficients (both stages; the intercept is not penalized). */
  ridge: 1,
  /** Stage (b) fits value + offset (runs) so that a zero outcome is positive for the log-linear (gamma) model. */
  valueOffset: 1,
  /** Bootstrap models over training players for the 80% interval, and draws per row. */
  bootstrapModels: 100,
  drawsPerRow: 400,
  intervalLevel: 0.8,
  /** Bootstrap resamples of test players for the Brier-improvement interval (criterion 1). */
  improvementBootstrap: 1000,
  improvementInterval: 0.9,
  seed: 20261129,
} as const;

/** §6.1 forward-in-time splits. */
export const GRADE_SPLITS = [
  { id: "A", train: [2012, 2015], test: [2016, 2017] },
  { id: "B", train: [2012, 2017], test: [2018, 2019] },
] as const;

/** §6.4: cohorts whose window is incomplete (2021), used for P(MLB) only with the window that exists. */
export const GRADE_INCOMPLETE_COHORTS = [2021] as const;

/**
 * §3 tiers: knots of the 20–80 scale by percentile of the six-season outcome among training rows that reached MLB.
 * A value of 0 (no MLB, or no value) is 20; values between knots are interpolated; above the last knot, 80.
 */
export const GRADE_TIER_KNOTS: { percentile: number; grade: number }[] = [
  { percentile: 10, grade: 35 },
  { percentile: 25, grade: 40 },
  { percentile: 45, grade: 45 },
  { percentile: 65, grade: 50 },
  { percentile: 80, grade: 55 },
  { percentile: 90, grade: 60 },
  { percentile: 97, grade: 70 },
  { percentile: 99.5, grade: 80 },
];
/** One tier unit = this many grade points (MAE and subgroup criteria). */
export const TIER_UNIT = 5;

/** §7 criteria. */
export const GRADE_CRITERIA = {
  /**
   * Calibration (D-032, owner 2026-11-30): every decile of predicted P(MLB) within this many points (probability × 100)
   * of observed, or inside the decile's 95% sampling interval (Binomial(n, mean predicted)).
   */
  calibrationPoints: 5,
  coverage: [0.75, 0.85] as const,
  /** Subgroup mean signed error, in tier units. */
  maxSubgroupBias: 1,
  /** Subgroups smaller than this are reported but not judged. */
  minSubgroupRows: 30,
} as const;
