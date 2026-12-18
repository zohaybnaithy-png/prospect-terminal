/**
 * After a scheduled `refresh:data --apply` (T-502): should the site be rebuilt, and is the deploy hook safe to call?
 * New data reaches the site only through a new deployment (the build exports the snapshot), so the scheduler calls a
 * Vercel deploy hook — but only when the job applied changed rows. Pure functions; the workflow does the I/O.
 */
import type { JobRecord } from "./job";

export type RedeployDecision = { redeploy: true; changed: number } | { redeploy: false; reason: string };

const APPLIED: ReadonlySet<JobRecord["status"]> = new Set(["ok", "ok-with-quarantine"]);

/** Rebuild only after an applied, successful job that changed at least one stored row. */
export function redeployDecision(job: Pick<JobRecord, "apply" | "status" | "steps">): RedeployDecision {
  if (!job.apply) return { redeploy: false, reason: "dry run" };
  if (!APPLIED.has(job.status)) return { redeploy: false, reason: `job status ${job.status}` };
  let changed = 0;
  for (const s of job.steps) {
    if (s.status !== "ok" && s.status !== "ok-with-quarantine") continue;
    const c = s.detail?.changed;
    if (typeof c === "number" && Number.isFinite(c) && c > 0) changed += c;
  }
  return changed > 0 ? { redeploy: true, changed } : { redeploy: false, reason: "no changed rows" };
}

/**
 * The deploy hook URL is a secret. Accept only Vercel's own hook endpoint over https, so a mistyped or
 * substituted secret can never send the request (or anything else) to another host.
 */
export function isVercelDeployHook(value: string | undefined): boolean {
  if (!value) return false;
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return false;
  }
  return (
    u.protocol === "https:" &&
    u.hostname === "api.vercel.com" &&
    u.port === "" &&
    u.username === "" &&
    u.password === "" &&
    /^\/v1\/integrations\/deploy\/[A-Za-z0-9_]+\/[A-Za-z0-9_]+$/.test(u.pathname)
  );
}
