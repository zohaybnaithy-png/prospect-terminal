/**
 * Scheduled refresh, step 2 (T-502, .github/workflows/data-refresh.yml): read the job record that
 * `refresh:data --apply` printed and call the Vercel deploy hook if, and only if, the job changed stored rows.
 *
 *   node --import tsx scripts/refresh-redeploy.ts job.json             # decide + call VERCEL_DEPLOY_HOOK_URL
 *   node --import tsx scripts/refresh-redeploy.ts job.json --dry-run   # decide only
 *
 * Env: VERCEL_DEPLOY_HOOK_URL (secret; must be https://api.vercel.com/v1/integrations/deploy/…). Never printed.
 * stdout: one JSON line with the decision. Exit 1 only when a redeploy was due and the hook call failed.
 */
import { readFileSync } from "node:fs";
import { isVercelDeployHook, redeployDecision } from "../src/ingestion/refresh/redeploy";

async function main() {
  const [file, ...rest] = process.argv.slice(2);
  if (!file || rest.some((a) => a !== "--dry-run")) throw new Error("usage: refresh-redeploy.ts <job.json> [--dry-run]");
  const decision = redeployDecision(JSON.parse(readFileSync(file, "utf8")));
  if (!decision.redeploy || rest.includes("--dry-run")) {
    console.log(JSON.stringify({ ...decision, called: false }));
    return;
  }
  const hook = process.env.VERCEL_DEPLOY_HOOK_URL;
  if (!isVercelDeployHook(hook)) throw new Error("VERCEL_DEPLOY_HOOK_URL is missing or is not a Vercel deploy hook URL");
  const res = await fetch(hook!, { method: "POST", redirect: "error", signal: AbortSignal.timeout(30_000) });
  console.log(JSON.stringify({ ...decision, called: true, status: res.status }));
  if (!res.ok) process.exitCode = 1;
}

main().catch((e: unknown) => {
  // Messages here never contain the hook URL (it is not interpolated anywhere above).
  console.error(`refresh-redeploy: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});
