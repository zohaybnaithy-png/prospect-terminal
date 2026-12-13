/**
 * Season leaders for one level (T-705): top N per statistic from the same per-level season lines
 * as the directory (`buildPlayerRows`), never blended across levels.
 *
 * Rate statistics list qualified players only, by the minor leagues' published rule: 2.7 plate
 * appearances (hitters) or 0.8 innings (pitchers) per game played by the player's team at this
 * level. The team is the player's latest roster team at the level, as in the directory. Counting
 * statistics (HR, SB, IP) need no qualification. This is a descriptive sort, not a rating.
 */
import type { AflSnapshot } from "@/services/afl/types";
import {
  buildPlayerRows,
  completedGames,
  formatFixed,
  formatRate,
  inningsFromOuts,
  type AflPlayerRow,
  type BattingAggregate,
  type PitchingAggregate,
} from "@/services/afl/read-model";

export const PA_PER_TEAM_GAME = 2.7;
export const IP_PER_TEAM_GAME = 0.8;
export const LEADERS_LIMIT = 10;

export type LeaderRole = "hitter" | "pitcher";

interface StatDef<A> {
  id: string;
  label: string;
  title: string;
  /** Rate statistics need a qualified sample; counting statistics do not. */
  rate: boolean;
  /** true: highest first; false: lowest first (ERA, WHIP, hitter K%, pitcher BB%). */
  highFirst: boolean;
  value: (a: A) => number | null;
  format: (v: number) => string;
}

const pct = (v: number) => `${v.toFixed(1)}%`;

export const HITTER_STATS: StatDef<BattingAggregate>[] = [
  { id: "avg", label: "AVG", title: "Batting average", rate: true, highFirst: true, value: (a) => a.avg, format: formatRate },
  { id: "obp", label: "OBP", title: "On-base percentage", rate: true, highFirst: true, value: (a) => a.obp, format: formatRate },
  { id: "slg", label: "SLG", title: "Slugging percentage", rate: true, highFirst: true, value: (a) => a.slg, format: formatRate },
  { id: "ops", label: "OPS", title: "On-base plus slugging", rate: true, highFirst: true, value: (a) => a.ops, format: formatRate },
  { id: "hr", label: "HR", title: "Home runs", rate: false, highFirst: true, value: (a) => a.homeRuns, format: String },
  { id: "sb", label: "SB", title: "Stolen bases", rate: false, highFirst: true, value: (a) => a.stolenBases, format: String },
  { id: "bb-pct", label: "BB%", title: "Walks per plate appearance (highest)", rate: true, highFirst: true, value: (a) => a.bbPct, format: pct },
  { id: "k-pct", label: "K%", title: "Strikeouts per plate appearance (lowest)", rate: true, highFirst: false, value: (a) => a.kPct, format: pct },
];

export const PITCHER_STATS: StatDef<PitchingAggregate>[] = [
  { id: "era", label: "ERA", title: "Earned run average (lowest)", rate: true, highFirst: false, value: (a) => a.era, format: (v) => formatFixed(v, 2) },
  { id: "whip", label: "WHIP", title: "Walks plus hits per inning (lowest)", rate: true, highFirst: false, value: (a) => a.whip, format: (v) => formatFixed(v, 2) },
  { id: "k-pct", label: "K%", title: "Strikeouts per batter faced (highest)", rate: true, highFirst: true, value: (a) => a.kPct, format: pct },
  { id: "bb-pct", label: "BB%", title: "Walks per batter faced (lowest)", rate: true, highFirst: false, value: (a) => a.bbPct, format: pct },
  {
    id: "k-bb-pct",
    label: "K-BB%",
    title: "Strikeout rate minus walk rate (highest)",
    rate: true,
    highFirst: true,
    value: (a) => (a.kPct !== null && a.bbPct !== null ? a.kPct - a.bbPct : null),
    format: pct,
  },
  { id: "ip", label: "IP", title: "Innings pitched", rate: false, highFirst: true, value: (a) => a.outsRecorded, format: (v) => inningsFromOuts(v) },
];

export interface LeaderEntry {
  rank: number;
  playerId: string;
  name: string;
  team: AflPlayerRow["team"];
  organization: AflPlayerRow["organization"];
  organizationSource: AflPlayerRow["organizationSource"];
  value: string;
  /** Sample shown next to the value: "412 PA" or "98.1 IP". */
  sample: string;
}

export interface LeaderBoard {
  id: string;
  label: string;
  title: string;
  rate: boolean;
  entries: LeaderEntry[];
}

export interface SeasonLeaders {
  hitters: LeaderBoard[];
  pitchers: LeaderBoard[];
  /** Completed games per team at this level (qualification denominator), by team id. */
  teamGames: Map<string, number>;
  /** The most games any team has played at the level (for the page's example threshold). */
  maxTeamGames: number;
}

export function teamGamesPlayed(s: AflSnapshot): Map<string, number> {
  const counts = new Map<string, number>();
  for (const g of completedGames(s))
    for (const t of [g.homeTeamId, g.awayTeamId]) counts.set(t, (counts.get(t) ?? 0) + 1);
  return counts;
}

/** Minimum plate appearances / outs for a rate statistic, or null when the team is unknown. */
export function qualifies(role: LeaderRole, row: AflPlayerRow, teamGames: Map<string, number>) {
  const games = row.team ? teamGames.get(row.team.id) : undefined;
  if (!games) return false;
  return role === "hitter"
    ? (row.batting?.plateAppearances ?? 0) >= PA_PER_TEAM_GAME * games
    : (row.pitching?.outsRecorded ?? 0) >= 3 * IP_PER_TEAM_GAME * games;
}

function board<A>(
  def: StatDef<A>,
  rows: AflPlayerRow[],
  role: LeaderRole,
  teamGames: Map<string, number>,
  limit: number,
): LeaderBoard {
  const line = (r: AflPlayerRow) => (role === "hitter" ? r.batting : r.pitching) as A | null;
  const size = (r: AflPlayerRow) => (role === "hitter" ? r.batting!.plateAppearances : r.pitching!.outsRecorded);
  const scored = rows
    .filter((r) => line(r) !== null && (!def.rate || qualifies(role, r, teamGames)))
    .map((r) => ({ r, v: def.value(line(r)!) }))
    .filter((x): x is { r: AflPlayerRow; v: number } => x.v !== null && Number.isFinite(x.v) && (def.rate || x.v > 0))
    .sort(
      (a, b) =>
        (def.highFirst ? b.v - a.v : a.v - b.v) ||
        size(b.r) - size(a.r) ||
        a.r.name.localeCompare(b.r.name) ||
        a.r.id.localeCompare(b.r.id),
    )
    .slice(0, limit);
  // Standard competition ranking: equal values share a rank (1, 2, 2, 4).
  let rank = 0;
  const entries = scored.map((x, i) => {
    if (i === 0 || x.v !== scored[i - 1].v) rank = i + 1;
    return {
      rank,
      playerId: x.r.id,
      name: x.r.name,
      team: x.r.team,
      organization: x.r.organization,
      organizationSource: x.r.organizationSource,
      value: def.format(x.v),
      sample:
        role === "hitter"
          ? `${x.r.batting!.plateAppearances} PA`
          : `${inningsFromOuts(x.r.pitching!.outsRecorded)} IP`,
    };
  });
  return { id: def.id, label: def.label, title: def.title, rate: def.rate, entries };
}

export function seasonLeaders(s: AflSnapshot, limit = LEADERS_LIMIT): SeasonLeaders {
  const rows = buildPlayerRows(s, "season");
  const teamGames = teamGamesPlayed(s);
  return {
    hitters: HITTER_STATS.map((d) => board(d, rows, "hitter", teamGames, limit)),
    pitchers: PITCHER_STATS.map((d) => board(d, rows, "pitcher", teamGames, limit)),
    teamGames,
    maxTeamGames: Math.max(0, ...teamGames.values()),
  };
}
