/**
 * Fictional Grade rows for the synthetic check (GRADE-METHOD.md §6, T-409). Not real players and not real outcomes.
 *
 * "types": each player has latent skills; the MLB outcome depends on them and on age vs level. Part of the signal
 * (hitters' strikeout skill, pitchers' walk and home-run skills) is weakly visible in OPS / K−BB%, so a model that uses
 * the component rates should beat baseline (c). "null": outcomes are independent of every input, so nothing should
 * beat the baselines.
 */
import { rng } from "../src/analytics/similarity/profiles";
import { GRADE_LEVELS, GRADE_OUTCOME, type GradeRole } from "../src/analytics/grade/config";
import type { GradeRow, OutcomeSeason } from "../src/analytics/grade/data";

export interface SyntheticOptions {
  seed: number;
  mode: "types" | "null";
  /** New players per role per season. */
  playersPerSeason?: number;
}

const binom = (n: number, p: number, rand: () => number) => {
  // Normal approximation, clipped (fast; fine for fictional counts).
  const m = n * p;
  const sd = Math.sqrt(n * p * (1 - p));
  const u = Math.max(rand(), 1e-12);
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  return Math.max(0, Math.min(n, Math.round(m + sd * z)));
};
const gauss = (rand: () => number) => Math.sqrt(-2 * Math.log(Math.max(rand(), 1e-12))) * Math.cos(2 * Math.PI * rand());
const clampP = (p: number) => Math.min(0.95, Math.max(0.005, p));

export function syntheticGradeRows(o: SyntheticOptions): GradeRow[] {
  const rand = rng(o.seed);
  const perSeason = o.playersPerSeason ?? 600;
  const rows: GradeRow[] = [];
  let id = 0;
  for (const role of ["hitter", "pitcher"] as GradeRole[])
    for (let start = 2010; start <= 2021; start++)
      for (let n = 0; n < perSeason; n++) {
        const player = `syn-${role[0]}-${++id}`;
        const t1 = gauss(rand), t2 = gauss(rand), t3 = gauss(rand);
        const age0 = gauss(rand) * 1.3;
        const latent = o.mode === "null" ? gauss(rand) * 1.6 : 0.9 * t1 + 1.0 * t2 + 0.6 * t3 - 0.6 * age0 + gauss(rand) * 0.8;
        const years = 1 + Math.floor(rand() * 4);
        let level = Math.min(3, Math.max(0, Math.floor(rand() * 2 + (t1 + t2 > 1 ? 1 : 0))));
        const lastMilb = start + years - 1;
        const reached = latent > 1.2;
        const mlb = new Map<number, number>();
        if (reached) {
          const debut = lastMilb + 1;
          const careerYears = 1 + Math.floor(rand() * 6);
          for (let y = debut; y < debut + careerYears; y++) mlb.set(y, Math.exp(1.2 + 0.9 * (latent - 1.2) + gauss(rand) * 0.6));
        }
        const bats = rand() < 0.3 ? "L" : rand() < 0.1 ? "S" : "R";
        const throws = rand() < 0.28 ? "L" : "R";
        const group = role === "pitcher" ? "P" : ["C", "IF", "OF", "DH"][Math.floor(rand() * 4)];
        for (let y = start; y < start + years; y++) {
          if (y === 2020 || y < 2012) {
            if (y < 2012) level = Math.min(3, level + (rand() < 0.5 ? 1 : 0));
            continue;
          }
          const ageVsLevel = age0 + (y - start) * 0.3 - level * 0.3 + gauss(rand) * 0.2;
          const outcome: OutcomeSeason[] = [];
          for (let off = 1; off <= GRADE_OUTCOME.windowSeasons && y + off <= GRADE_OUTCOME.lastMlbSeason; off++)
            outcome.push({ offset: off, reached: mlb.has(y + off), value: mlb.get(y + off) ?? 0 });
          const base = {
            player, year: y, level: GRADE_LEVELS[level], role, age: 22 + level + ageVsLevel, ageVsLevel, group,
            position: group === "P" ? "P" : group === "IF" ? "SS" : group === "OF" ? "CF" : group, bats, throws, priorMlb: false, outcome,
          } as const;
          if (role === "hitter") {
            const pa = 60 + Math.floor(rand() * 500);
            const k = binom(pa, clampP(0.23 - 0.045 * t2 + 0.01 * level), rand);
            const bb = binom(pa - k, clampP(0.09 + 0.015 * t1), rand);
            const hbp = binom(pa - k - bb, 0.012, rand);
            const sf = binom(pa - k - bb - hbp, 0.008, rand);
            const ab = pa - bb - hbp - sf;
            const hr = binom(ab - k, clampP(0.03 + 0.012 * t1), rand);
            const bip = ab - k - hr;
            const h1 = binom(bip, clampP(0.3 + 0.004 * t1), rand);
            const d = binom(h1, 0.2, rand);
            const t = binom(h1 - d, 0.03, rand);
            const h = h1 + hr;
            const sb = binom(h1 - d - t + bb + hbp, clampP(0.08 + 0.03 * t3), rand);
            rows.push({ ...base, sample: pa, hitter: { pa, ab, h, d, t, hr, bb, k, hbp, sf, sb } });
          } else {
            const bf = 60 + Math.floor(rand() * 600);
            const k = binom(bf, clampP(0.22 + 0.03 * t1), rand);
            const bb = binom(bf - k, clampP(0.09 - 0.018 * t2), rand);
            const hbp = binom(bf - k - bb, 0.01, rand);
            const hr = binom(bf - k - bb - hbp, clampP(0.025 - 0.008 * t3), rand);
            const h = hr + binom(bf - k - bb - hbp - hr, 0.3, rand);
            const apps = Math.max(1, Math.round(bf / (rand() < 0.4 ? 22 : 5)));
            const outs = Math.max(0, bf - h - bb - hbp);
            rows.push({ ...base, sample: bf, pitcher: { bf, outs, h, hr, bb, k, hbp, apps } });
          }
          if (rand() < 0.5 + 0.15 * (t1 + t2)) level = Math.min(3, level + 1);
        }
      }
  return rows;
}
