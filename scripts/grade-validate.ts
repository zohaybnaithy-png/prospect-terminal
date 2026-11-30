/**
 * Offline Prospect Grade validation (docs/GRADE-METHOD.md §6–§7, approved D-029, T-409). No database, no network;
 * the Markdown report goes to stdout, progress to stderr.
 *
 *   node --import tsx scripts/grade-validate.ts --synthetic [--null]   # fictional data: exercises the pipeline
 *   node --import tsx scripts/grade-validate.ts --records rows.json      # real data, after T-505 (see below)
 *
 * `--records` reads a JSON file { records: IngestionRecord[], players: PlayerInfo[] } holding the season-totals
 * records (MiLB 2012–2019, 2021 and MLB 2013–2026) and the player records. Producing that file needs a read of the
 * Neon test branch after the T-505 load (owner-run). Implementation choices are fixed in GRADE-METHOD.md §10 and may
 * not be changed after seeing real-data results.
 */
import { readFileSync } from "node:fs";
import { GRADE_ROLES } from "../src/analytics/grade/config";
import { gradeRowsFromRecords, type GradeRow, type PlayerInfo } from "../src/analytics/grade/data";
import { renderGradeReport, validateRole } from "../src/analytics/grade/validate";
import { recordSchema, type IngestionRecord } from "../src/ingestion/contracts";
import { syntheticGradeRows } from "./grade-synthetic";

const log = (line: string) => process.stderr.write(`[grade] ${line}\n`);

export function parseArgs(argv: string[]) {
  const known = new Set(["--synthetic", "--null", "--records"]);
  for (let i = 0; i < argv.length; i++) {
    if (!known.has(argv[i])) throw new Error(`Unknown argument ${argv[i]}`);
    if (argv[i] === "--records") i++;
  }
  const synthetic = argv.includes("--synthetic");
  const ri = argv.indexOf("--records");
  const records = ri >= 0 ? argv[ri + 1] : undefined;
  if (ri >= 0 && !records) throw new Error("--records needs a file");
  if (synthetic === Boolean(records)) throw new Error("use exactly one of --synthetic or --records <file>");
  if (argv.includes("--null") && !synthetic) throw new Error("--null is for --synthetic only");
  return { synthetic, null: argv.includes("--null"), records };
}

function loadRecords(file: string): GradeRow[] {
  const raw = JSON.parse(readFileSync(file, "utf8")) as { records?: unknown[]; players?: PlayerInfo[] };
  if (!Array.isArray(raw.records) || !Array.isArray(raw.players)) throw new Error("records file needs { records: [], players: [] }");
  const records: IngestionRecord[] = raw.records.map((r, i) => {
    const parsed = recordSchema.safeParse(r);
    if (!parsed.success) throw new Error(`record ${i} is not a valid normalized record`);
    return parsed.data;
  });
  return gradeRowsFromRecords(records, raw.players);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let rows: GradeRow[];
  let source: string;
  if (args.synthetic) {
    const mode = args.null ? "null" : "types";
    rows = syntheticGradeRows({ seed: 41, mode });
    source = `SYNTHETIC fictional data, ${mode === "null" ? "outcomes independent of inputs (null)" : "planted signal"} (not real players)`;
  } else {
    rows = loadRecords(args.records!);
    source = `season-totals records (${args.records})`;
  }
  log(`${rows.length} rows`);
  const results = GRADE_ROLES.map((role) => {
    const t = Date.now();
    const r = validateRole(rows, role);
    log(`${role}: ${r.verdict} (${Date.now() - t} ms)`);
    return r;
  });
  process.stdout.write(`${renderGradeReport(results, { source, generatedAt: new Date().toISOString().slice(0, 10) })}\n`);
}

if (process.argv[1]?.endsWith("grade-validate.ts"))
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
