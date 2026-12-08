/**
 * Read-only promotion check: staging → main (Production), docs/RELEASE_CHECKLIST.md section C.
 * It fetches the two branches, verifies the exact staging commit's Preview (verify:preview), lists what in the range
 * matters for Production, and prints what only the owner can do. It never merges, deploys, reads environment
 * variables or prints secrets. Markdown on stdout, progress on stderr; exit 0 when nothing is blocked.
 *
 *   node --import tsx scripts/promotion-check.ts                         # runs verify:preview on staging
 *   node --import tsx scripts/promotion-check.ts --verification v.json   # reuses a verify:preview report
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { evaluatePromotion, renderPromotion, taskStatus, type PromotionInput } from "./promotion-check-support";

const log = (line: string) => process.stderr.write(`[promotion-check] ${line}\n`);
const git = (...args: string[]) => {
  const r = spawnSync("git", args, { encoding: "utf8" });
  if (r.status !== 0 && args[0] !== "merge-base") throw new Error(`git ${args[0]} failed`);
  return { out: r.stdout.trim(), status: r.status };
};

type Report = { ok?: boolean; passed?: number; checks?: unknown[]; deployment?: { id?: string } | null; snapshotId?: string | null };

function verification(sha: string, file: string | undefined): PromotionInput["stagingVerification"] {
  let raw: string;
  if (file) raw = readFileSync(file, "utf8");
  else {
    log(`verifying the Preview of staging ${sha.slice(0, 7)} (verify:preview, may wait for the deployment)`);
    const r = spawnSync("npm", ["run", "-s", "verify:preview", "--", "--sha", sha], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 64 * 1024 * 1024 });
    raw = r.stdout;
  }
  let j: Report;
  try {
    j = JSON.parse(raw) as Report;
  } catch {
    return null;
  }
  if (!j.deployment?.id) return null;
  return { ok: j.ok === true, passed: j.passed ?? 0, total: j.checks?.length ?? 0, deployment: j.deployment.id, snapshot: j.snapshotId ?? null };
}

function main() {
  const argv = process.argv.slice(2);
  const vi = argv.indexOf("--verification");
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--verification") i++;
    else throw new Error(`Unknown argument ${argv[i]}`);
  }
  const file = vi >= 0 ? argv[vi + 1] : undefined;
  if (vi >= 0 && !file) throw new Error("--verification needs a file");
  log("fetching origin/main and origin/staging");
  git("fetch", "-q", "origin", "main", "staging");
  const stagingSha = git("rev-parse", "origin/staging").out;
  const mainSha = git("rev-parse", "origin/main").out;
  const input: PromotionInput = {
    stagingSha,
    mainSha,
    mainIsAncestor: git("merge-base", "--is-ancestor", "origin/main", "origin/staging").status === 0,
    commitsAhead: Number(git("rev-list", "--count", "origin/main..origin/staging").out),
    changed: git("diff", "--name-only", "origin/main", "origin/staging").out.split("\n").filter(Boolean),
    stagingVerification: verification(stagingSha, file),
    licensingStatus: taskStatus(git("show", "origin/staging:docs/TASKS.md").out, "T-601"),
    privateProductionAccepted: /^\| D-033 \| \*\*Private Production accepted/m.test(git("show", "origin/staging:docs/DECISIONS.md").out),
    mergeHalt: existsSync(path.join(homedir(), ".claude", "prospect-terminal-dev-loop", "merge-halt")),
  };
  const result = evaluatePromotion(input);
  process.stdout.write(`${renderPromotion(input, result)}\n`);
  if (result.verdict === "blocked") process.exitCode = 1;
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
