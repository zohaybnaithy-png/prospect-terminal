import { z } from "zod";
const ref = z.string().min(1).max(160);
const date = z.iso.date();
const datetime = z.iso.datetime({ offset: true });
const count = z.number().int().nonnegative();
const entity = <K extends string, S extends z.ZodRawShape>(kind: K, shape: S) =>
  z.object({ kind: z.literal(kind), externalId: ref, ...shape }).strict();
export const entityKinds = [
  "league",
  "level",
  "season",
  "organization",
  "team",
  "player",
  "game",
  "move",
] as const;
export type EntityKind = (typeof entityKinds)[number];
const batting = z
  .object({
    runs: count.optional(),
    rbi: count.optional(),
    caughtStealing: count.optional(),
    sacrificeBunts: count.optional(),
    catcherInterference: count.optional(),
    plateAppearances: count,
    atBats: count,
    hits: count,
    doubles: count,
    triples: count,
    homeRuns: count,
    walks: count,
    strikeouts: count,
    hitByPitch: count,
    sacrificeFlies: count,
    stolenBases: count,
  })
  .strict()
  .refine(
    (s) =>
      s.hits <= s.atBats &&
      s.doubles + s.triples + s.homeRuns <= s.hits &&
      s.atBats + s.walks + s.hitByPitch + s.sacrificeFlies <=
        s.plateAppearances,
    "Inconsistent batting counts",
  );
const pitching = z
  .object({
    runs: count.optional(),
    hitBatters: count.optional(),
    pitches: count.optional(),
    outsRecorded: count,
    battersFaced: count,
    hitsAllowed: count,
    earnedRuns: count,
    walks: count,
    strikeouts: count,
    homeRunsAllowed: count,
  })
  .strict()
  .refine(
    (s) => s.strikeouts <= s.battersFaced && s.homeRunsAllowed <= s.hitsAllowed,
    "Inconsistent pitching counts",
  );
/**
 * Season-totals level codes (D-030): one row per player, season and level, as the provider's season-stats endpoint
 * reports it (already combined across teams and leagues at that level). Domain level ids, not provider ids.
 */
export const seasonLevelCodes = ["mlb", "aaa", "aa", "high-a", "single-a"] as const;
const seasonTotals = <K extends string, S extends z.ZodTypeAny>(kind: K, stats: S) =>
  z
    .object({
      kind: z.literal(kind),
      key: ref,
      player: ref,
      season: ref,
      levelCode: z.enum(seasonLevelCodes),
      games: count,
      /** Teams the player appeared for at the level (informational). */
      teams: z.number().int().min(1).max(30),
      stats,
    })
    .strict();
export const recordSchema = z.discriminatedUnion("kind", [
  seasonTotals("battingSeason", batting),
  seasonTotals("pitchingSeason", pitching),
  z
    .object({
      kind: z.literal("gameLineSet"),
      key: ref,
      game: ref,
      battingPlayers: z.array(ref),
      pitchingPlayers: z.array(ref),
      lineKeys: z.array(ref),
    })
    .strict(),
  entity("league", { name: ref }),
  entity("level", { league: ref, name: ref }),
  entity("season", { year: z.number().int().min(1800).max(2200), name: ref }),
  entity("organization", { name: ref, abbreviation: ref }),
  entity("team", {
    name: ref,
    abbreviation: ref,
    level: ref,
    organization: ref.nullable(),
  }),
  entity("player", {
    name: ref,
    position: ref,
    secondaryPosition: ref.nullable().optional(),
    bats: z.enum(["L", "R", "S"]).optional(),
    throws: z.enum(["L", "R"]).optional(),
    birthDate: date.optional(),
    height: ref.optional(),
    weight: count.optional(),
  }),
  /**
   * A player transaction (T-801): promotion, assignment, injured-list move, release. The provider transaction id is
   * the external id, so a corrected description updates the same row. Team / organization references are set only
   * for clubs the database already knows; any other club (complex leagues, independent or foreign teams) keeps
   * just the provider's display name.
   */
  entity("move", {
    player: ref,
    season: ref,
    date,
    effectiveDate: date.nullable(),
    resolutionDate: date.nullable(),
    typeCode: z.string().regex(/^[A-Z]{1,6}$/),
    typeLabel: z.string().min(1).max(80),
    description: z.string().min(1).max(600),
    fromTeam: ref.nullable(),
    toTeam: ref.nullable(),
    fromOrganization: ref.nullable(),
    toOrganization: ref.nullable(),
    fromName: z.string().min(1).max(120).nullable(),
    toName: z.string().min(1).max(120).nullable(),
  })
    // Retroactive moves (injured list "retroactive to …") are announced after their effective date and resolve on
    // it, so the resolution is checked against the effective date when there is one.
    .refine((r) => !r.resolutionDate || r.resolutionDate >= (r.effectiveDate ?? r.date), "Move resolved before it took effect")
    .refine((r) => !(r.fromTeam && r.fromOrganization) && !(r.toTeam && r.toOrganization), "A move side names both a team and an organization"),
  entity("game", {
    season: ref,
    league: ref.optional(),
    officialDate: date.optional(),
    homeScore: count.optional(),
    awayScore: count.optional(),
    venue: ref.optional(),
    boxscoreComplete: z.boolean().optional(),
    homeTeam: ref,
    awayTeam: ref,
    startsAt: datetime,
    status: z.enum([
      "scheduled",
      "in-progress",
      "final",
      "postponed",
      "cancelled",
    ]),
  }),
  z
    .object({
      kind: z.literal("teamMembership"),
      key: ref,
      player: ref,
      team: ref,
      season: ref,
      startsOn: date,
      endsOn: date.nullable(),
      assignmentType: z.enum(["assignment", "promotion", "afl-assignment"]),
    })
    .strict()
    .refine(
      (r) => !r.endsOn || r.endsOn >= r.startsOn,
      "Membership end precedes start",
    ),
  z
    .object({
      kind: z.literal("organizationMembership"),
      key: ref,
      player: ref,
      organization: ref,
      startsOn: date,
      endsOn: date.nullable(),
    })
    .strict()
    .refine(
      (r) => !r.endsOn || r.endsOn >= r.startsOn,
      "Membership end precedes start",
    ),
  z
    .object({
      kind: z.literal("rosterObservation"),
      season: ref.optional(),
      rosterStatus: ref.optional(),
      key: ref,
      player: ref,
      team: ref,
      organization: ref.nullable(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("battingGame"),
      key: ref,
      player: ref,
      team: ref,
      game: ref,
      stats: batting,
    })
    .strict(),
  z
    .object({
      kind: z.literal("pitchingGame"),
      key: ref,
      player: ref,
      team: ref,
      game: ref,
      stats: pitching,
    })
    .strict(),
]);
export type IngestionRecord = z.infer<typeof recordSchema>;
export interface SourceSnapshot {
  provider: string;
  adapterVersion: string;
  key: string;
  observedAt: string;
  fetchedAt: string;
  sourceUrl: string;
  payload: unknown;
  storedPayload?: unknown;
  /**
   * Optional capture identity supplied by the adapter (e.g. a hash of the response manifest).
   * Large captures use it so the runner never serializes the whole raw payload just to hash it.
   * When absent, rawContentHash = fingerprint(payload).
   */
  rawContentHash?: string;
}
export interface IngestionIssue {
  recordKey: string;
  code:
    | "invalid-record"
    | "duplicate-key"
    | "missing-reference"
    | "inconsistent-game"
    | "invalid-snapshot";
  message: string;
}
export interface IngestionNotice {
  recordKey: string;
  reason:
    | "reconciled-reschedule"
    | "excluded-exhibition"
    | "deferred-participants"
    | "outside-scope"
    | "reused-boxscores"
    | "unresolved-affiliation"
    | "discovery-fallback"
    | "unlisted-empty-line";
  message: string;
}
export interface NormalizedBatch {
  notices?: IngestionNotice[];
  quarantinePolicy?: "records";
  records: IngestionRecord[];
  issues: IngestionIssue[];
}
export interface SourceAdapter {
  readonly id: string;
  readonly version: string;
  load(): Promise<SourceSnapshot>;
  normalize(snapshot: SourceSnapshot): NormalizedBatch;
}
export const snapshotSchema = z
  .object({
    provider: z.string().regex(/^[a-z][a-z0-9-]{0,59}$/),
    adapterVersion: ref,
    key: ref,
    observedAt: datetime,
    fetchedAt: datetime,
    sourceUrl: z.string().max(500),
    payload: z.unknown(),
    storedPayload: z.unknown().optional(),
    rawContentHash: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  })
  .strict();
export const recordKey = (r: IngestionRecord) =>
  "externalId" in r ? `${r.kind}:${r.externalId}` : `${r.kind}:${r.key}`;
