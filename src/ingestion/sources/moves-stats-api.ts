/**
 * Player moves (T-801) from the MLB Stats API transactions endpoint: promotions, assignments, injured-list moves,
 * releases. One capture = one MiLB season and the four full-season levels (sportId 11–14, names verified at runtime).
 *
 * - The same transaction is listed under every level it touches, and one transaction can name several players
 *   ("RHP A and LHP B assigned to …"). A move is one player in one transaction: external id
 *   `{transactionId}:{personId}`. Repeats across level queries collapse; a repeat with different content is a
 *   conflict (quarantined by the normalizer).
 * - Only players the database already knows (`knownPlayers`) are kept; moves of other players are counted as
 *   skipped, never turned into new players. Entries with no player at all are counted too.
 * - A club side references a stored team, else a stored organization (MLB parent club), else keeps only the
 *   provider's display name (complex-league, independent and foreign clubs).
 * - A response that lists rows outside the requested dates fails the capture.
 */
import { z } from "zod";
import { recordSchema, type NormalizedBatch, type SourceAdapter, type SourceSnapshot } from "../contracts";
import { MILB_LEVELS, MILB_LEVEL_IDS, milbSeasonExternalId, type MilbLevelId } from "@/domain/levels";
import { fingerprint } from "../plan";
import { beginStage } from "../progress";
import { MlbClient } from "./mlb-client";
import { MLB_SOURCE_ID } from "./mlb-config";
import { MlbNormalizer } from "./mlb-normalize";

export interface MovesOptions {
  season: number;
  /** Inclusive ISO dates; default the whole calendar year, capped at today. */
  startDate?: string;
  endDate?: string;
  baseUrl?: string;
  recordDir?: string;
}

export interface MovesDependencies {
  fetcher?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  clock?: () => Date;
  /** Provider ids already stored. A move is kept only for a known player. */
  knownPlayers: Set<string>;
  knownTeams: Set<string>;
  knownOrganizations: Set<string>;
}

const FIRST_SEASON = 2005;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
export const movesSnapshotKey = (o: Pick<MovesOptions, "season" | "startDate" | "endDate">) =>
  `moves:milb:${o.season}:${o.startDate}:${o.endDate}`;

export function validateMovesOptions(o: MovesOptions, now = new Date()): Required<Pick<MovesOptions, "season" | "startDate" | "endDate">> & MovesOptions {
  const current = now.getUTCFullYear();
  if (!Number.isInteger(o.season) || o.season < FIRST_SEASON || o.season > current)
    throw new Error(`season must be a year from ${FIRST_SEASON} to ${current}`);
  const today = now.toISOString().slice(0, 10);
  const yearEnd = `${o.season}-12-31`;
  const startDate = o.startDate ?? `${o.season}-01-01`;
  const endDate = o.endDate ?? (yearEnd < today ? yearEnd : today);
  for (const d of [startDate, endDate])
    if (!isoDate.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`))) throw new Error(`bad date ${d}`);
  if (!startDate.startsWith(`${o.season}-`) || !endDate.startsWith(`${o.season}-`))
    throw new Error(`dates must fall in ${o.season}`);
  if (endDate < startDate) throw new Error("endDate precedes startDate");
  return { ...o, startDate, endDate };
}

const apiId = z.number().int().positive();
const club = z.object({ id: apiId, name: z.string().min(1).max(120) }).optional();
const transactionSchema = z.object({
  id: apiId,
  person: z.object({ id: apiId }).optional(),
  fromTeam: club,
  toTeam: club,
  date: z.string().regex(isoDate),
  effectiveDate: z.string().regex(isoDate).optional(),
  resolutionDate: z.string().regex(isoDate).optional(),
  typeCode: z.string().optional(),
  typeDesc: z.string().optional(),
  description: z.string().optional(),
});
type Transaction = z.infer<typeof transactionSchema>;

interface LevelCapture {
  level: MilbLevelId;
  sportId: number;
  sportName: string;
  /** Projected rows (unparsed rows are kept raw so normalization can report them). */
  rows: unknown[];
}

interface Payload {
  options: ReturnType<typeof validateMovesOptions>;
  levels: LevelCapture[];
}

const PROJECTED_KEYS = [
  "id", "person", "fromTeam", "toTeam", "date", "effectiveDate", "resolutionDate", "typeCode", "typeDesc", "description",
] as const;
function project(row: unknown): unknown {
  if (!row || typeof row !== "object") return row;
  const r = row as Record<string, unknown>;
  const pick = (v: unknown) =>
    v && typeof v === "object" ? { id: (v as { id?: unknown }).id, name: (v as { name?: unknown }).name } : v;
  return Object.fromEntries(
    PROJECTED_KEYS.filter((k) => r[k] !== undefined).map((k) =>
      [k, k === "person" ? { id: (r.person as { id?: unknown })?.id } : k.endsWith("Team") ? pick(r[k]) : r[k]],
    ),
  );
}

export interface MovesSummary {
  transactions: number;
  moves: number;
  skippedUnknownPlayer: number;
  skippedNoPlayer: number;
}

export class MovesStatsApiSource implements SourceAdapter {
  readonly id = MLB_SOURCE_ID;
  readonly version = "moves-1";
  readonly options: ReturnType<typeof validateMovesOptions>;
  /** Filled by normalize(): what was kept and skipped. */
  summary: MovesSummary = { transactions: 0, moves: 0, skippedUnknownPlayer: 0, skippedNoPlayer: 0 };
  constructor(
    options: MovesOptions,
    private readonly dependencies: MovesDependencies,
  ) {
    this.options = validateMovesOptions(options, dependencies.clock?.() ?? new Date());
  }

  async load(): Promise<SourceSnapshot> {
    const o = this.options;
    const client = new MlbClient({
      fetcher: this.dependencies.fetcher,
      sleep: this.dependencies.sleep,
      baseUrl: o.baseUrl,
      recordDir: o.recordDir,
      concurrency: 2,
      retainBodies: false,
    });
    const levels: LevelCapture[] = [];
    for (const level of MILB_LEVEL_IDS) {
      const { sportId, sportNamePattern } = MILB_LEVELS[level];
      beginStage("moves:level", { season: o.season, level });
      const sport = z
        .object({ sports: z.array(z.object({ id: apiId, name: z.string() })).min(1) })
        .parse(await client.get(`sports/${sportId}`, { season: o.season })).sports[0];
      if (sport.id !== sportId || !sportNamePattern.test(sport.name))
        throw new Error(`sportId ${sportId} is "${sport.name}" in ${o.season}, not the expected ${level} level`);
      const body = z
        .object({ transactions: z.array(z.unknown()).max(50000) })
        .parse(await client.get("transactions", { sportId, startDate: o.startDate, endDate: o.endDate }));
      for (const row of body.transactions) {
        const date = (row as { date?: unknown } | null)?.date;
        // Malformed dates are reported per record by normalize(); a well-formed date outside the window fails here.
        if (typeof date === "string" && isoDate.test(date) && (date < o.startDate || date > o.endDate))
          throw new Error(`${level}: a transaction dated ${date} outside ${o.startDate}..${o.endDate}`);
      }
      levels.push({ level, sportId, sportName: sport.name, rows: body.transactions.map(project) });
    }
    const manifest = client.documents
      .map((d) => ({ url: d.url, fetchedAt: d.fetchedAt, contentHash: d.contentHash }))
      .sort((a, b) => a.url.localeCompare(b.url));
    const now = (this.dependencies.clock?.() ?? new Date()).toISOString();
    const payload: Payload = { options: o, levels };
    return {
      provider: this.id,
      adapterVersion: this.version,
      key: movesSnapshotKey(o),
      observedAt: now,
      fetchedAt: now,
      sourceUrl: manifest[0]?.url ?? "https://statsapi.mlb.com/api/v1/",
      storedPayload: {
        format: "mlb-response-manifest-v1",
        scope: "moves:milb",
        season: o.season,
        sportIds: levels.map((l) => l.sportId),
        documents: manifest,
      },
      rawContentHash: fingerprint(manifest.map((d) => [d.url, d.contentHash])),
      payload,
    };
  }

  normalize(snapshot: SourceSnapshot): NormalizedBatch {
    const p = snapshot.payload as Payload;
    const { knownPlayers, knownTeams, knownOrganizations } = this.dependencies;
    const n = new MlbNormalizer();
    const season = milbSeasonExternalId(p.options.season);
    const summary: MovesSummary = { transactions: 0, moves: 0, skippedUnknownPlayer: 0, skippedNoPlayer: 0 };
    const seenTransactions = new Set<number>();
    const seenMoves = new Set<string>();
    const side = (c: Transaction["fromTeam"]) => {
      if (!c) return { team: null, organization: null, name: null };
      const id = String(c.id);
      if (knownTeams.has(id)) return { team: id, organization: null, name: c.name };
      if (knownOrganizations.has(id)) return { team: null, organization: id, name: c.name };
      return { team: null, organization: null, name: c.name };
    };
    for (const l of p.levels)
      for (const raw of l.rows) {
        const parsed = transactionSchema.safeParse(raw);
        const rawId = (raw as { id?: unknown } | null)?.id;
        if (!parsed.success) {
          n.issue(`move:${String(rawId ?? "unknown")}`, "Malformed transaction");
          continue;
        }
        const t = parsed.data;
        if (!seenTransactions.has(t.id)) {
          seenTransactions.add(t.id);
          summary.transactions++;
        }
        if (!t.person) {
          if (!seenMoves.has(`${t.id}:`)) summary.skippedNoPlayer++;
          seenMoves.add(`${t.id}:`);
          continue;
        }
        const player = String(t.person.id);
        const externalId = `${t.id}:${player}`;
        const first = !seenMoves.has(externalId);
        seenMoves.add(externalId);
        if (!knownPlayers.has(player)) {
          if (first) summary.skippedUnknownPlayer++;
          continue;
        }
        if (!t.typeCode || !t.typeDesc || !t.description) {
          n.issue(`move:${externalId}`, "Transaction without a type or description");
          continue;
        }
        const from = side(t.fromTeam);
        const to = side(t.toTeam);
        const record = {
          kind: "move",
          externalId,
          player,
          season,
          date: t.date,
          effectiveDate: t.effectiveDate ?? null,
          resolutionDate: t.resolutionDate ?? null,
          typeCode: t.typeCode,
          typeLabel: t.typeDesc,
          description: t.description,
          fromTeam: from.team,
          toTeam: to.team,
          fromOrganization: from.organization,
          toOrganization: to.organization,
          fromName: from.name,
          toName: to.name,
        };
        const valid = recordSchema.safeParse(record);
        if (!valid.success) {
          n.issue(`move:${externalId}`, `Move failed validation: ${valid.error.issues.map((i) => i.path.join(".") || i.message).join(", ")}`);
          continue;
        }
        // Identical repeats (one transaction listed under two levels) collapse; different content conflicts.
        if (first) summary.moves++;
        n.add(valid.data);
      }
    this.summary = summary;
    return n.result();
  }
}
