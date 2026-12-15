/**
 * Player moves ingestion CLI (T-801): MLB Stats API transactions for the four full-season MiLB levels.
 * Diagnostics go to stderr; stdout carries only the final JSON summary.
 *
 *   INGESTION_DATABASE_URL=… node --import tsx scripts/ingest-moves.ts --season=2026            # read-only preview
 *   INGESTION_DATABASE_URL=… node --import tsx scripts/ingest-moves.ts --season=2026 --apply    # writes (owner approval only)
 *   … --start=2026-08-01 --end=2026-08-31                                                       # a narrower window
 *
 * A database is required even for a preview: moves are kept only for players, clubs and organizations already
 * stored. --apply first previews read-only and refuses to write when the preview has issues, unless
 * --accept-quarantine. One capture and one transaction. Shared-database applies need explicit owner approval in the
 * conversation (CLAUDE.md); the player_moves table needs migration 0005 first.
 */
import { ingest, type IngestionReport } from "../src/ingestion/runner";
import { PostgresIngestionSink } from "../src/ingestion/postgres-sink";
import { requireJobLock } from "../src/ingestion/refresh/lock";
import { MLB_SOURCE_ID } from "../src/ingestion/sources/mlb-config";
import { MovesStatsApiSource } from "../src/ingestion/sources/moves-stats-api";
import { beginStage, progress, redact, setProgressReporter, startHeartbeat, stderrReporter } from "../src/ingestion/progress";

let stopHeartbeat: (() => void) | undefined;
let sink: PostgresIngestionSink | undefined;
let releaseJobLock: (() => Promise<void>) | undefined;

export function parseMovesArgs(argv: string[]) {
  const get = (name: string) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const known = new Set(["season", "start", "end", "apply", "accept-quarantine"]);
  for (const a of argv) {
    const name = a.replace(/^--/, "").split("=")[0];
    if (!a.startsWith("--") || !known.has(name)) throw new Error(`Unknown argument ${a}`);
  }
  const season = Number(get("season"));
  if (!/^\d{4}$/.test(get("season") ?? "")) throw new Error("--season=YYYY is required");
  return {
    season,
    startDate: get("start"),
    endDate: get("end"),
    apply: argv.includes("--apply"),
    acceptQuarantine: argv.includes("--accept-quarantine"),
  };
}

const brief = (r: IngestionReport) => ({
  status: r.status,
  records: r.records,
  issues: r.issues,
  ...(r.operations ? { operations: r.operations } : {}),
  ...(r.changed !== undefined ? { changed: r.changed, unchanged: r.unchanged } : {}),
  ...(r.runId ? { runId: r.runId } : {}),
  ...(r.diagnostics?.length ? { diagnostics: r.diagnostics.slice(0, 20) } : {}),
  contentHash: r.contentHash,
  rawContentHash: r.rawContentHash,
});

async function main() {
  const args = parseMovesArgs(process.argv.slice(2));
  beginStage("cli:start", { pid: process.pid, node: process.version });
  const url = process.env.INGESTION_DATABASE_URL;
  progress("cli:args", { season: args.season, apply: args.apply, database: url ? "configured" : "not-configured" });
  if (!url) throw new Error("INGESTION_DATABASE_URL is required: moves are matched to stored players and clubs");
  sink = new PostgresIngestionSink(url);
  releaseJobLock = args.apply ? await requireJobLock(url) : undefined;
  const [knownPlayers, knownTeams, knownOrganizations] = await Promise.all(
    (["player", "team", "organization"] as const).map((k) => sink!.knownExternalIds(MLB_SOURCE_ID, k)),
  );
  const source = () =>
    new MovesStatsApiSource(
      { season: args.season, startDate: args.startDate, endDate: args.endDate },
      { knownPlayers, knownTeams, knownOrganizations },
    );
  const first = source();
  const preview = await ingest(first, sink, { dryRun: true });
  const window = { season: args.season, startDate: first.options.startDate, endDate: first.options.endDate };
  let result: Record<string, unknown>;
  let failed = false;
  if (!args.apply) result = { mode: "preview", ...window, ...first.summary, ...brief(preview) };
  else if (preview.issues && !args.acceptQuarantine) {
    result = { mode: "apply-refused", reason: "preview has issues; review them or pass --accept-quarantine", ...window, ...first.summary, ...brief(preview) };
    failed = true;
  } else {
    const second = source();
    const applied = await ingest(second, sink);
    result = { mode: "apply", ...window, ...second.summary, ...brief(applied) };
    failed = applied.status === "quarantined";
  }
  process.stdout.write(`${JSON.stringify({ status: failed ? "failed" : "complete", ...result }, null, 2)}\n`);
  if (failed) process.exitCode = 1;
}

if (process.argv[1]?.endsWith("ingest-moves.ts")) {
  setProgressReporter(stderrReporter());
  stopHeartbeat = startHeartbeat();
  main()
    .catch((error: unknown) => {
      process.stderr.write(`${redact(error instanceof Error ? error.message : String(error))}\n`);
      process.exitCode = 1;
    })
    .finally(async () => {
      stopHeartbeat?.();
      await releaseJobLock?.().catch(() => {});
      await sink?.close();
    });
}
