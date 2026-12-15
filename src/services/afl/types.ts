import type { BattingCounts, PitchingCounts } from "@/statistics/aggregate";

/**
 * Normalized read model of the ingested AFL season, loaded from the core tables.
 * Contains internal UUIDs only; provider IDs stay in source_identities and are never exposed.
 */
export interface AflTeam {
  id: string;
  name: string;
  abbreviation: string;
}
export interface AflOrganization {
  id: string;
  name: string;
  abbreviation: string;
}
export interface AflPlayer {
  id: string;
  name: string;
  primaryPosition: string;
  secondaryPosition: string | null;
  bats: string | null;
  throws: string | null;
  birthDate: string | null;
  height: string | null;
  weight: number | null;
  /**
   * AFL snapshots only: the MLB organization named by every one of the player's same-season MiLB
   * affiliate roster observations (affiliate-org.ts). Absent when unknown or ambiguous.
   */
  affiliateOrganizationId?: string;
}
export type AflGameStatus =
  | "scheduled"
  | "in-progress"
  | "final"
  | "postponed"
  | "cancelled";
export interface AflGame {
  id: string;
  /** Official baseball date; falls back to the UTC start date like GameStatisticsRepository. */
  date: string;
  startsAt: string;
  status: AflGameStatus | string;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number | null;
  awayScore: number | null;
  venue: string | null;
  boxscoreComplete: boolean;
}
/**
 * A dated player transaction (T-801, MLB Stats API): promotion, assignment, injured-list move, release. Club ids are
 * set only for clubs stored in the database; the provider's club names are always kept for display.
 */
export interface AflMove {
  id: string;
  playerId: string;
  date: string;
  effectiveDate: string | null;
  typeCode: string;
  typeLabel: string;
  description: string;
  fromTeamId: string | null;
  toTeamId: string | null;
  fromOrganizationId: string | null;
  toOrganizationId: string | null;
  fromName: string | null;
  toName: string | null;
}
/** Grouped source roster observations: participation evidence, not dated transactions. */
export interface AflRosterStint {
  playerId: string;
  teamId: string;
  organizationId: string | null;
  rosterStatus: string | null;
  firstObservedAt: string;
  lastObservedAt: string;
}
export interface AflBattingLine extends BattingCounts {
  playerId: string;
  gameId: string;
  teamId: string;
}
export interface AflPitchingLine extends PitchingCounts {
  playerId: string;
  gameId: string;
  teamId: string;
}
export interface AflSnapshot {
  /** AFL: the league. MiLB level snapshot: the level context (first level row UUID, label). */
  league: { id: string; name: string };
  /** Which competition the snapshot covers. Optional so hand-built test snapshots stay valid. */
  scope?: {
    kind: "afl" | "milb-level";
    level?: "aaa" | "aa" | "high-a" | "single-a";
    /** Internal league UUIDs whose games are included. */
    leagueIds: string[];
  };
  season: { id: string; year: number; name: string };
  teams: AflTeam[];
  organizations: AflOrganization[];
  players: AflPlayer[];
  games: AflGame[];
  rosterStints: AflRosterStint[];
  batting: AflBattingLine[];
  pitching: AflPitchingLine[];
  /**
   * Moves of this snapshot's players in its season (T-801). Absent when moves are not available: the AFL, or a
   * database without the player_moves table (migration 0005).
   */
  moves?: AflMove[];
  /** completed_at of the latest applied ingestion run for the provider, if any. */
  lastIngestedAt: string | null;
}

export type AflDataResult =
  | { status: "ok"; snapshot: AflSnapshot }
  /** No DATABASE_URL in the server environment. */
  | { status: "not-configured" }
  /** Database reachable but no AFL league/season has been ingested. */
  | { status: "empty" }
  /** Connection or query failure. Details are logged server-side only. */
  | { status: "unavailable" };
