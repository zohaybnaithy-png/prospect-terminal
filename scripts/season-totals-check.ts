/**
 * Season-totals completeness check CLI (D-030, T-504). Read-only and offline: no database, nothing stored.
 * For each level-season it captures the regular-season box scores month by month (MiLB adapter, games mode),
 * sums each player's lines and compares them with the season-totals capture of the same level.
 * Verdict per D-031: match, reconciled (every difference explained by held games or unfinished final plate
 * appearances) or stop. Diagnostics go to stderr; stdout carries only the final JSON report. Exit code 1 on any stop.
 *
 *   node --import tsx scripts/season-totals-check.ts --check=2014:high-a,2023:aa
 */
import { MILB_LEVEL_IDS, type MilbLevelId } from "../src/domain/levels";
import {
  addBoxBatch,
  compareSeasonTotals,
  emptyBoxSums,
  explainUnfinished,
  heldGameIds,
  lastUnfinishedPa,
  seasonChunks,
  verdict,
  withHeldGames,
  type CheckResult,
  type UnfinishedPa,
  type Verdict,
} from "../src/ingestion/season-totals-check";
import { MlbClient } from "../src/ingestion/sources/mlb-client";
import { MilbStatsApiSource } from "../src/ingestion/sources/milb-stats-api";
import { SeasonTotalsStatsApiSource } from "../src/ingestion/sources/season-totals-stats-api";
import { beginStage, redact, setProgressReporter, startHeartbeat, stderrReporter } from "../src/ingestion/progress";

export function parseChecks(argv: string[]): { season: number; level: MilbLevelId }[] {
  for (const a of argv) if (!a.startsWith("--check=")) throw new Error(`Unknown argument ${a}`);
  const value = argv.find((a) => a.startsWith("--check="))?.slice("--check=".length);
  if (!value) throw new Error("--check=YYYY:level[,YYYY:level] is required");
  return value.split(",").map((part) => {
    const m = /^(\d{4}):([a-z-]+)$/.exec(part.trim());
    if (!m || !MILB_LEVEL_IDS.includes(m[2] as MilbLevelId))
      throw new Error(`--check: "${part}" is not YYYY:level (levels: ${MILB_LEVEL_IDS.join(", ")})`);
    if (m[1] === "2020") throw new Error("there was no 2020 MiLB season");
    return { season: Number(m[1]), level: m[2] as MilbLevelId };
  });
}

export async function runCheck(
  season: number,
  level: MilbLevelId,
  deps: { fetcher?: typeof fetch; sleep?: (ms: number) => Promise<void>; clock?: () => Date } = {},
): Promise<CheckResult & { verdict: Verdict; reconciliation?: Reconciliation }> {
  // The comparison needs no player records: treat every player as known so no people requests are made.
  const everyone = { has: () => true } as unknown as Set<number>;
  const sums = emptyBoxSums();
  for (const chunk of seasonChunks(season)) {
    beginStage("check:boxscores", { season, level, from: chunk.from });
    const source = new MilbStatsApiSource({ season, levels: [level], mode: "games", includeInactiveTeams: true, ...chunk }, { ...deps, knownPlayers: everyone });
    addBoxBatch(sums, source.normalize(await source.load()));
  }
  beginStage("check:season-totals", { season, level });
  const totals = new SeasonTotalsStatsApiSource({ season, scope: "milb" }, { ...deps, knownPlayers: everyone });
  const totalsBatch = totals.normalize(await totals.load());
  const result = compareSeasonTotals(sums, totalsBatch, level, season);
  if (result.status === "match") return { ...result, verdict: "match" };
  // Diagnostic only (the status above stands): do the held box-score games explain every difference?
  const held = heldGameIds(sums);
  const client = new MlbClient({ fetcher: deps.fetcher, sleep: deps.sleep, retainBodies: false });
  const raw = [];
  const unfinished: UnfinishedPa[] = [];
  for (const id of held) {
    raw.push(await client.get(`game/${id}/boxscore`));
    const u = lastUnfinishedPa(id, await client.get(`game/${id}/playByPlay`));
    if (u) unfinished.push(u);
  }
  const again = compareSeasonTotals(withHeldGames(sums, raw), totalsBatch, level, season);
  const { explained, unexplained } = explainUnfinished(again.mismatches, unfinished);
  return {
    ...result,
    verdict: verdict(result, again, unexplained),
    reconciliation: {
      heldGames: held,
      explainedByHeldGames: again.status === "match",
      unfinishedPlateAppearances: unfinished,
      explainedByUnfinishedPa: explained,
      unexplained,
      residualMismatches: again.mismatches,
      residualMissingFromTotals: again.missingFromTotals,
      residualMissingFromBoxScores: again.missingFromBoxScores,
    },
  };
}

export interface Reconciliation {
  heldGames: string[];
  explainedByHeldGames: boolean;
  unfinishedPlateAppearances: UnfinishedPa[];
  explainedByUnfinishedPa: CheckResult["mismatches"];
  unexplained: CheckResult["mismatches"];
  residualMismatches: CheckResult["mismatches"];
  residualMissingFromTotals: CheckResult["missingFromTotals"];
  residualMissingFromBoxScores: CheckResult["missingFromBoxScores"];
}

const CAP = 1000;
const brief = (r: CheckResult & { verdict: Verdict; reconciliation?: Reconciliation }) => ({
  ...r,
  mismatchCount: r.mismatches.length,
  mismatchPlayers: new Set(r.mismatches.map((m) => `${m.group}:${m.player}`)).size,
  mismatches: r.mismatches.slice(0, CAP),
  missingFromTotals: r.missingFromTotals.slice(0, CAP),
  missingFromBoxScores: r.missingFromBoxScores.slice(0, CAP),
  boxIssueCount: r.boxIssues.length,
  boxIssues: r.boxIssues.slice(0, CAP),
  totalsIssues: r.totalsIssues.slice(0, CAP),
});

async function main() {
  const checks = parseChecks(process.argv.slice(2));
  const results: ReturnType<typeof brief>[] = [];
  for (const c of checks) results.push(brief(await runCheck(c.season, c.level)));
  // D-031: exact matches and fully reconciled level-seasons pass; anything else stops the load.
  const ok = results.every((r) => r.verdict !== "stop");
  process.stdout.write(`${JSON.stringify({ status: ok ? "pass" : "stop-the-load", checks: results }, null, 2)}\n`);
  if (!ok) process.exitCode = 1;
}

if (process.argv[1]?.endsWith("season-totals-check.ts")) {
  setProgressReporter(stderrReporter());
  const stop = startHeartbeat();
  main()
    .catch((error: unknown) => {
      process.stderr.write(`${redact(error instanceof Error ? error.message : String(error))}\n`);
      process.exitCode = 1;
    })
    .finally(() => stop());
}
