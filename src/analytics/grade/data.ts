/**
 * Grade input rows (GRADE-METHOD.md §2–§3, T-409): one row per player, MiLB level and season, per role, built from
 * the normalized season-totals records (D-030) and player records. Pure: no database, no network.
 */
import type { IngestionRecord } from "@/ingestion/contracts";
import { decimalAge, median } from "@/services/players/level-age";
import { positionGroup } from "@/analytics/similarity/profiles";
import { GRADE_LEVELS, GRADE_OUTCOME, GRADE_SETTINGS, type GradeLevel, type GradeRole } from "./config";

/** Counting stats a row needs (hitters: batting season totals; pitchers: pitching season totals). */
export interface HitterCounts {
  pa: number; ab: number; h: number; d: number; t: number; hr: number; bb: number; k: number; hbp: number; sf: number; sb: number;
}
export interface PitcherCounts {
  bf: number; outs: number; h: number; hr: number; bb: number; k: number; hbp: number; apps: number;
}

export interface OutcomeSeason {
  /** Seasons after the row's season (1 = the next season). */
  offset: number;
  reached: boolean;
  /** Runs above replacement that season (may be negative; the total is floored). */
  value: number;
}

export interface GradeRow {
  player: string;
  year: number;
  level: GradeLevel;
  role: GradeRole;
  sample: number;
  hitter?: HitterCounts;
  pitcher?: PitcherCounts;
  age: number | null;
  ageVsLevel: number | null;
  /** Hitters: C / IF / OF / other (D-026); pitchers: "P". */
  group: string;
  position: string | null;
  bats: "L" | "R" | "S" | null;
  throws: "L" | "R" | null;
  /** The player had MLB playing time (this role) in a season before the row's season. */
  priorMlb: boolean;
  /** MLB seasons observed after the row's season, offsets 1…n (n ≤ 6), every offset present. */
  outcome: OutcomeSeason[];
}

export interface PlayerInfo {
  id: string;
  birthDate?: string | null;
  position?: string | null;
  bats?: "L" | "R" | "S" | null;
  throws?: "L" | "R" | null;
}

type Batting = Extract<IngestionRecord, { kind: "battingSeason" }>;
type Pitching = Extract<IngestionRecord, { kind: "pitchingSeason" }>;

export const seasonYear = (season: string) => {
  const m = /(\d{4})$/.exec(season);
  if (!m) throw new Error(`season "${season}" has no year`);
  return Number(m[1]);
};

export const hitterCounts = (s: Batting["stats"]): HitterCounts => ({
  pa: s.plateAppearances, ab: s.atBats, h: s.hits, d: s.doubles, t: s.triples, hr: s.homeRuns, bb: s.walks,
  k: s.strikeouts, hbp: s.hitByPitch, sf: s.sacrificeFlies, sb: s.stolenBases,
});
export const pitcherCounts = (s: Pitching["stats"], apps: number): PitcherCounts => ({
  bf: s.battersFaced, outs: s.outsRecorded, h: s.hitsAllowed, hr: s.homeRunsAllowed, bb: s.walks, k: s.strikeouts,
  hbp: s.hitBatters ?? 0, apps,
});

// ---------- §3 outcome value ----------

const W = GRADE_OUTCOME.woba;
const wobaPoints = (c: HitterCounts) => W.bb * c.bb + W.hbp * c.hbp + W.single * (c.h - c.d - c.t - c.hr) + W.double * c.d + W.triple * c.t + W.hr * c.hr;
const F = GRADE_OUTCOME.fip;
const fipPoints = (c: PitcherCounts) => F.hr * c.hr + F.bb * c.bb + F.hbp * c.hbp + F.k * c.k;

/** MLB league rates of one season: wOBA-like points per PA, FIP-like points per inning. */
export interface MlbLeague {
  wobaPerPa: number;
  fipPerIp: number;
}

export function mlbLeagues(hitters: { year: number; c: HitterCounts }[], pitchers: { year: number; c: PitcherCounts }[]) {
  const acc = new Map<number, { w: number; pa: number; f: number; ip: number }>();
  const get = (y: number) => acc.get(y) ?? (acc.set(y, { w: 0, pa: 0, f: 0, ip: 0 }), acc.get(y)!);
  for (const { year, c } of hitters) {
    const a = get(year);
    a.w += wobaPoints(c);
    a.pa += c.pa;
  }
  for (const { year, c } of pitchers) {
    const a = get(year);
    a.f += fipPoints(c);
    a.ip += c.outs / 3;
  }
  const out = new Map<number, MlbLeague>();
  for (const [y, a] of acc) out.set(y, { wobaPerPa: a.pa ? a.w / a.pa : 0, fipPerIp: a.ip ? a.f / a.ip : 0 });
  return out;
}

/** Hitter runs above replacement in one MLB season (with the §3 position adjustment). */
export function hitterValue(c: HitterCounts, league: MlbLeague, position: string | null) {
  const above = (wobaPoints(c) - c.pa * league.wobaPerPa) / GRADE_OUTCOME.wobaScale;
  const replacement = (c.pa * GRADE_OUTCOME.hitterReplacementRunsPer600) / 600;
  const pos = (GRADE_OUTCOME.positionRunsPer650[(position ?? "").toUpperCase()] ?? 0) * (c.pa / 650);
  return above + replacement + pos;
}

/** Pitcher runs above replacement in one MLB season (FIP-like, per 9 innings). */
export function pitcherValue(c: PitcherCounts, league: MlbLeague) {
  const ip = c.outs / 3;
  return (ip * league.fipPerIp - fipPoints(c)) / 9 + (ip * GRADE_OUTCOME.pitcherReplacementRunsPer9) / 9;
}

/** Six-season (or shorter, when the data ends) total, floored at zero (§3, GRADE_OUTCOME.floorAtZero). */
export function outcomeTotal(outcome: OutcomeSeason[], window: number = GRADE_OUTCOME.windowSeasons) {
  const seasons = outcome.filter((o) => o.offset <= window);
  const value = seasons.reduce((a, o) => a + o.value, 0);
  return { reached: seasons.some((o) => o.reached), value: Math.max(0, value), seasons: seasons.length };
}

// ---------- rows from normalized records ----------

/**
 * Builds the Grade rows from season-totals records (MiLB levels and MLB) and player records. A row is per player,
 * level, season and role; hitters from batting rows, pitchers from pitching rows. MLB rows only supply outcomes,
 * prior-MLB flags and league rates.
 */
export function gradeRowsFromRecords(records: IngestionRecord[], players: PlayerInfo[]): GradeRow[] {
  const info = new Map(players.map((p) => [p.id, p]));
  const mlbH: { player: string; year: number; c: HitterCounts }[] = [];
  const mlbP: { player: string; year: number; c: PitcherCounts }[] = [];
  const milb: Omit<GradeRow, "age" | "ageVsLevel" | "priorMlb" | "outcome" | "group" | "position" | "bats" | "throws">[] = [];
  for (const r of records) {
    if (r.kind !== "battingSeason" && r.kind !== "pitchingSeason") continue;
    const year = seasonYear(r.season);
    if (r.levelCode === "mlb") {
      if (r.kind === "battingSeason") mlbH.push({ player: r.player, year, c: hitterCounts(r.stats) });
      else mlbP.push({ player: r.player, year, c: pitcherCounts(r.stats, r.games) });
      continue;
    }
    const level = r.levelCode as GradeLevel;
    if (!GRADE_LEVELS.includes(level)) continue;
    if (r.kind === "battingSeason") {
      const c = hitterCounts(r.stats);
      milb.push({ player: r.player, year, level, role: "hitter", sample: c.pa, hitter: c });
    } else {
      const c = pitcherCounts(r.stats, r.games);
      milb.push({ player: r.player, year, level, role: "pitcher", sample: c.bf, pitcher: c });
    }
  }
  const leagues = mlbLeagues(mlbH, mlbP);
  // MLB seasons per player and role: value and whether they played.
  const mlbSeasons = new Map<string, Map<number, { reached: boolean; value: number }>>();
  const addMlb = (key: string, year: number, reached: boolean, value: number) => {
    const m = mlbSeasons.get(key) ?? (mlbSeasons.set(key, new Map()), mlbSeasons.get(key)!);
    const prev = m.get(year) ?? { reached: false, value: 0 };
    m.set(year, { reached: prev.reached || reached, value: prev.value + value });
  };
  for (const { player, year, c } of mlbH)
    addMlb(`hitter:${player}`, year, c.pa > 0, hitterValue(c, leagues.get(year)!, info.get(player)?.position ?? null));
  for (const { player, year, c } of mlbP) addMlb(`pitcher:${player}`, year, c.bf > 0, pitcherValue(c, leagues.get(year)!));

  // Level median age per level-season (D-020 population: players with a birth date at that level).
  const ageOf = (player: string, year: number) => {
    const b = info.get(player)?.birthDate;
    return b ? decimalAge(b, `${year}-${GRADE_SETTINGS.ageAsOf}`) : null;
  };
  const pools = new Map<string, Map<string, number>>();
  for (const r of milb) {
    const a = ageOf(r.player, r.year);
    if (a === null) continue;
    const k = `${r.year}:${r.level}`;
    (pools.get(k) ?? (pools.set(k, new Map()), pools.get(k)!)).set(r.player, a);
  }
  const medians = new Map([...pools].map(([k, m]) => [k, m.size >= GRADE_SETTINGS.minAgeSample ? median([...m.values()]) : null]));

  const last = GRADE_OUTCOME.lastMlbSeason;
  return milb.map((r) => {
    const p = info.get(r.player);
    const seasons = mlbSeasons.get(`${r.role}:${r.player}`);
    const outcome: OutcomeSeason[] = [];
    for (let offset = 1; offset <= GRADE_OUTCOME.windowSeasons && r.year + offset <= last; offset++) {
      const s = seasons?.get(r.year + offset);
      outcome.push({ offset, reached: s?.reached ?? false, value: s?.value ?? 0 });
    }
    const priorMlb = [...(seasons?.entries() ?? [])].some(([y, s]) => y < r.year && s.reached);
    const age = ageOf(r.player, r.year);
    const med = medians.get(`${r.year}:${r.level}`) ?? null;
    return {
      ...r,
      age,
      ageVsLevel: age !== null && med !== null ? age - med : null,
      group: r.role === "pitcher" ? "P" : positionGroup(p?.position),
      position: p?.position ?? null,
      bats: p?.bats ?? null,
      throws: p?.throws ?? null,
      priorMlb,
      outcome,
    };
  });
}
