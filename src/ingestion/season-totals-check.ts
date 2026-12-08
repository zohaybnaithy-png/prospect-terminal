/**
 * Season-totals completeness check (D-030, T-504). Read-only: for one MiLB level-season, sums the per-game box-score
 * lines of every player (PA, K, BB, HR for hitters; BF, K, BB, HR allowed for pitchers) and compares them with the
 * provider's season totals for that level. Nothing is stored. Any disagreement, any quarantined game and any player
 * the box scores have but the totals lack stops the historical load (docs/HISTORICAL-INGESTION-SIZING.md).
 */
import type { IngestionRecord, NormalizedBatch } from "./contracts";

export const CHECKED_FIELDS = {
  batting: ["plateAppearances", "strikeouts", "walks", "homeRuns"],
  pitching: ["battersFaced", "strikeouts", "walks", "homeRunsAllowed"],
} as const;
export type CheckGroup = keyof typeof CHECKED_FIELDS;

type Sums = Map<string, Record<string, number>>;
export interface BoxSums {
  batting: Sums;
  pitching: Sums;
  games: number;
  /** Final games and line keys already counted (a game listed in two date chunks is counted once). */
  seenGames: Set<string>;
  seenLines: Set<string>;
  /** Box-capture issues (quarantined games or lines): the box side is incomplete. */
  issues: { recordKey: string; message: string }[];
}

export const emptyBoxSums = (): BoxSums => ({
  batting: new Map(),
  pitching: new Map(),
  games: 0,
  seenGames: new Set(),
  seenLines: new Set(),
  issues: [],
});

function add(target: Sums, player: string, stats: Record<string, unknown>, fields: readonly string[]) {
  const row = target.get(player) ?? Object.fromEntries(fields.map((f) => [f, 0]));
  for (const f of fields) row[f] += typeof stats[f] === "number" ? (stats[f] as number) : 0;
  target.set(player, row);
}

/** Adds one normalized box-score batch (one date chunk) to the running sums. */
export function addBoxBatch(sums: BoxSums, batch: NormalizedBatch): BoxSums {
  for (const r of batch.records) {
    if (r.kind === "game" && r.status === "final" && !sums.seenGames.has(r.externalId)) {
      sums.seenGames.add(r.externalId);
      sums.games += 1;
      if (r.boxscoreComplete === false)
        sums.issues.push({ recordKey: `game:${r.externalId}`, message: "Final game without a complete boxscore" });
    }
    if (r.kind !== "battingGame" && r.kind !== "pitchingGame") continue;
    const lineKey = `${r.kind}:${r.key}`;
    if (sums.seenLines.has(lineKey)) continue;
    sums.seenLines.add(lineKey);
    if (r.kind === "battingGame") add(sums.batting, r.player, r.stats, CHECKED_FIELDS.batting);
    else add(sums.pitching, r.player, r.stats, CHECKED_FIELDS.pitching);
  }
  sums.issues.push(...batch.issues.map((i) => ({ recordKey: i.recordKey, message: i.message })));
  return sums;
}

export interface Mismatch {
  group: CheckGroup;
  player: string;
  field: string;
  boxScores: number;
  seasonTotals: number;
}

export interface CheckResult {
  level: string;
  season: number;
  status: "match" | "mismatch" | "incomplete";
  games: number;
  players: Record<CheckGroup, { boxScores: number; seasonTotals: number; compared: number }>;
  mismatches: Mismatch[];
  /** Players with box-score lines but no season row at this level. */
  missingFromTotals: { group: CheckGroup; player: string }[];
  /** Players with a season row (non-zero in a checked field) but no box-score line. */
  missingFromBoxScores: { group: CheckGroup; player: string }[];
  boxIssues: BoxSums["issues"];
  totalsIssues: { recordKey: string; message: string }[];
}

/** Compares box-score sums with the season-totals batch of the same season (rows of `levelCode` only). */
export function compareSeasonTotals(
  sums: BoxSums,
  totals: NormalizedBatch,
  levelCode: string,
  season: number,
): CheckResult {
  const rows: Record<CheckGroup, Sums> = { batting: new Map(), pitching: new Map() };
  for (const r of totals.records as IngestionRecord[]) {
    if (r.kind === "battingSeason" && r.levelCode === levelCode) add(rows.batting, r.player, r.stats, CHECKED_FIELDS.batting);
    if (r.kind === "pitchingSeason" && r.levelCode === levelCode) add(rows.pitching, r.player, r.stats, CHECKED_FIELDS.pitching);
  }
  const mismatches: Mismatch[] = [];
  const missingFromTotals: CheckResult["missingFromTotals"] = [];
  const missingFromBoxScores: CheckResult["missingFromBoxScores"] = [];
  const players = {} as CheckResult["players"];
  for (const group of ["batting", "pitching"] as const) {
    const box = sums[group];
    const tot = rows[group];
    let compared = 0;
    for (const player of [...new Set([...box.keys(), ...tot.keys()])].sort()) {
      const b = box.get(player);
      const t = tot.get(player);
      if (b && !t) {
        missingFromTotals.push({ group, player });
        continue;
      }
      if (!b && t) {
        // A season row with nothing in the checked fields (e.g. a pinch runner with 0 PA) has no box line to match.
        if (CHECKED_FIELDS[group].some((f) => t[f] !== 0)) missingFromBoxScores.push({ group, player });
        continue;
      }
      compared += 1;
      for (const field of CHECKED_FIELDS[group])
        if (b![field] !== t![field]) mismatches.push({ group, player, field, boxScores: b![field], seasonTotals: t![field] });
    }
    players[group] = { boxScores: box.size, seasonTotals: tot.size, compared };
  }
  const totalsIssues = totals.issues.map((i) => ({ recordKey: i.recordKey, message: i.message }));
  const incomplete = sums.issues.length > 0 || totalsIssues.length > 0 || sums.games === 0;
  const disagree = mismatches.length > 0 || missingFromTotals.length > 0 || missingFromBoxScores.length > 0;
  return {
    level: levelCode,
    season,
    status: incomplete ? "incomplete" : disagree ? "mismatch" : "match",
    games: sums.games,
    players,
    mismatches,
    missingFromTotals,
    missingFromBoxScores,
    boxIssues: sums.issues,
    totalsIssues,
  };
}

/** Month-long date chunks covering a season (keeps each box capture small; sums are accumulated across chunks). */
export function seasonChunks(season: number): { from: string; to: string }[] {
  return Array.from({ length: 12 }, (_, m) => {
    const last = new Date(Date.UTC(season, m + 1, 0)).getUTCDate();
    const mm = String(m + 1).padStart(2, "0");
    return { from: `${season}-${mm}-01`, to: `${season}-${mm}-${String(last).padStart(2, "0")}` };
  });
}

/**
 * Source game ids of box-score games the capture held back (from issue keys such as `game:386032`,
 * `battingGame:728985:683145`). Games refused as outside the season (e.g. the 2018 Mexican League, listed under
 * Triple-A with seasons "2018.1"/"2018.2") are not part of the level-season and are never added back.
 */
export const OUTSIDE_SEASON = /outside selected MiLB season/;
export function heldGameIds(sums: BoxSums): string[] {
  const ids = new Set<string>();
  for (const i of sums.issues) {
    if (OUTSIDE_SEASON.test(i.message)) continue;
    const m = /^(?:game|boxscore|battingGame|pitchingGame):(\d+)/.exec(i.recordKey);
    if (m) ids.add(m[1]);
  }
  return [...ids].sort();
}

const RAW_FIELDS = {
  batting: { plateAppearances: "plateAppearances", strikeouts: "strikeOuts", walks: "baseOnBalls", homeRuns: "homeRuns" },
  pitching: { battersFaced: "battersFaced", strikeouts: "strikeOuts", walks: "baseOnBalls", homeRunsAllowed: "homeRuns" },
} as const;

/**
 * Diagnostic only: a copy of the sums with the raw lines of held games added (provider field names mapped to ours),
 * and no capture issues. Comparing it again tells whether the held games explain every difference. It never changes
 * the primary result or its status.
 */
export function withHeldGames(sums: BoxSums, rawBoxscores: unknown[]): BoxSums {
  const copy = (m: Sums) => new Map([...m].map(([k, v]) => [k, { ...v }]));
  const out: BoxSums = { ...sums, batting: copy(sums.batting), pitching: copy(sums.pitching), issues: [] };
  for (const raw of rawBoxscores) {
    const teams = (raw as { teams?: Record<string, { players?: Record<string, unknown> }> }).teams ?? {};
    for (const side of Object.values(teams))
      for (const p of Object.values(side.players ?? {}) as { person?: { id?: number }; stats?: Record<string, Record<string, unknown>> }[]) {
        if (!p.person?.id) continue;
        for (const group of ["batting", "pitching"] as const) {
          const s = p.stats?.[group];
          if (!s || !Object.keys(s).length) continue;
          const mapped = Object.fromEntries(Object.entries(RAW_FIELDS[group]).map(([ours, api]) => [ours, s[api]]));
          if (Object.values(mapped).every((v) => !v)) continue;
          add(out[group], String(p.person.id), mapped, CHECKED_FIELDS[group]);
        }
      }
  }
  return out;
}

/** A held game's final play when it is an unfinished plate appearance (e.g. ended by an ejection). */
export interface UnfinishedPa {
  game: string;
  batter: string;
  pitcher: string;
  event?: string;
}

export function lastUnfinishedPa(game: string, playByPlay: unknown): UnfinishedPa | undefined {
  const plays = (playByPlay as { allPlays?: unknown[] }).allPlays ?? [];
  const last = plays[plays.length - 1] as
    | { about?: { isComplete?: boolean }; matchup?: { batter?: { id?: number }; pitcher?: { id?: number } }; result?: { event?: string } }
    | undefined;
  const batter = last?.matchup?.batter?.id;
  const pitcher = last?.matchup?.pitcher?.id;
  if (!last || last.about?.isComplete !== false || !batter || !pitcher) return undefined;
  return { game, batter: String(batter), pitcher: String(pitcher), ...(last.result?.event ? { event: last.result.event } : {}) };
}

const PA_FIELD = { batting: "plateAppearances", pitching: "battersFaced" } as const;

/**
 * D-031 (b): a residual difference is explained by unfinished final plate appearances of held games when, for exactly
 * that batter (or pitcher), the season totals exceed the box sums by n PA (BF), where n is the number of such plate
 * appearances, and by at most n in total across the result fields (K, BB, HR). Nothing negative, nothing else.
 */
export function explainUnfinished(residual: Mismatch[], unfinished: UnfinishedPa[]) {
  const byPlayer = new Map<string, Mismatch[]>();
  for (const m of residual) byPlayer.set(`${m.group}:${m.player}`, [...(byPlayer.get(`${m.group}:${m.player}`) ?? []), m]);
  const explained: Mismatch[] = [];
  const unexplained: Mismatch[] = [];
  for (const ms of byPlayer.values()) {
    const { group, player } = ms[0];
    const n = unfinished.filter((u) => (group === "batting" ? u.batter : u.pitcher) === player).length;
    const diff = (f: string) => {
      const m = ms.find((x) => x.field === f);
      return m ? m.seasonTotals - m.boxScores : 0;
    };
    const results = CHECKED_FIELDS[group].filter((f) => f !== PA_FIELD[group]).map(diff);
    const ok = n > 0 && diff(PA_FIELD[group]) === n && results.every((d) => d >= 0) && results.reduce((a, b) => a + b, 0) <= n;
    (ok ? explained : unexplained).push(...ms);
  }
  return { explained, unexplained };
}

export type Verdict = "match" | "reconciled" | "stop";

/**
 * The D-031 verdict. `match`: exact. `reconciled`: every difference explained by held games or unfinished final plate
 * appearances. `stop` otherwise, and always when the season totals had issues or no final game was captured.
 */
export function verdict(
  primary: CheckResult,
  afterHeld: CheckResult,
  unexplained: Mismatch[],
): Verdict {
  if (primary.status === "match") return "match";
  if (primary.totalsIssues.length || primary.games === 0) return "stop";
  if (afterHeld.missingFromTotals.length || afterHeld.missingFromBoxScores.length || unexplained.length) return "stop";
  return "reconciled";
}
