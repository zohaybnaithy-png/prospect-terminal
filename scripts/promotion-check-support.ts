/**
 * Pure rules for `scripts/promotion-check.ts`: is `staging` ready to be promoted to `main` (Production), and what
 * must the owner do first? docs/RELEASE_CHECKLIST.md section C. Side-effect free, unit tested
 * (scripts/promotion-check.test.ts). The check never deploys, merges, reads environment variables or secrets.
 */

export interface PromotionInput {
  stagingSha: string;
  mainSha: string;
  /** `main` is an ancestor of `staging` (the promotion is a clean merge with no commits only on `main`). */
  mainIsAncestor: boolean;
  commitsAhead: number;
  /** Files changed between `main` and `staging`. */
  changed: string[];
  /** verify:preview on the exact staging commit: null when it was not run or found no deployment. */
  stagingVerification: { ok: boolean; passed: number; total: number; deployment: string | null; snapshot: string | null } | null;
  /** Status word of T-601 (data licensing) in docs/TASKS.md, e.g. "blocked" or "done". */
  licensingStatus: string | null;
  /** The merge halt file exists (an unexplained staging failure is open). */
  mergeHalt: boolean;
  /** The owner accepted a private Production before licensing (D-033 in docs/DECISIONS.md). */
  privateProductionAccepted?: boolean;
}

export type ItemState = "ok" | "blocked" | "owner";
export interface PromotionItem {
  id: string;
  state: ItemState;
  text: string;
}

/** Changes in the promotion range that the owner should know about before Production builds them. */
export const PROMOTION_NOTES: { pattern: RegExp; note: string }[] = [
  {
    pattern: /^drizzle\/\d{4}_.*\.sql$/,
    note: "new migration: the site does not read it; apply it to the production database only when its data is loaded there",
  },
  {
    pattern: /^src\/lib\/vercel-build-guard\.ts$/,
    note: "build guard: a Production build fails unless PT_DATA_SOURCE=snapshot is set for Production",
  },
  { pattern: /^next\.config\.ts$|^vercel\.json$/, note: "build / headers / caching configuration changed" },
  { pattern: /^package(-lock)?\.json$/, note: "dependencies or npm scripts changed" },
  { pattern: /^\.github\//, note: "CI configuration changed (no effect on the deployment)" },
  { pattern: /^deploy\/vercel-env\.example$/, note: "the documented Vercel environment changed: compare Production with it" },
];

export function promotionNotes(changed: string[]) {
  const out: { note: string; paths: string[] }[] = [];
  for (const { pattern, note } of PROMOTION_NOTES) {
    const paths = changed.filter((p) => pattern.test(p));
    if (paths.length) out.push({ note, paths });
  }
  return out;
}

/**
 * Section C as checks. "ok": verified here. "blocked": must be fixed before promoting. "owner": only the owner can
 * confirm or do it (Vercel settings, approval, licensing); the check cannot see it and never assumes it.
 */
export function evaluatePromotion(i: PromotionInput): { verdict: "ready-for-owner" | "blocked"; items: PromotionItem[] } {
  const items: PromotionItem[] = [];
  const v = i.stagingVerification;
  items.push(
    i.mergeHalt
      ? { id: "halt", state: "blocked", text: "The staging merge halt is set: a staging verification failed and has not been cleared." }
      : { id: "halt", state: "ok", text: "No staging merge halt." },
  );
  items.push(
    v?.ok
      ? { id: "staging-verified", state: "ok", text: `Staging ${i.stagingSha.slice(0, 7)} verified: ${v.passed}/${v.total} (deployment ${v.deployment}, snapshot ${v.snapshot?.slice(0, 12)}).` }
      : {
          id: "staging-verified",
          state: "blocked",
          text: v
            ? `Staging ${i.stagingSha.slice(0, 7)} failed verification (${v.passed}/${v.total}).`
            : `Staging ${i.stagingSha.slice(0, 7)} has no verified deployment (run verify:preview with the full sha).`,
        },
  );
  items.push(
    i.mainIsAncestor
      ? { id: "fast-forward", state: "ok", text: `main ${i.mainSha.slice(0, 7)} is an ancestor of staging (${i.commitsAhead} commits to promote, no commits only on main).` }
      : { id: "fast-forward", state: "blocked", text: `main ${i.mainSha.slice(0, 7)} has commits that staging lacks: reconcile before promoting.` },
  );
  const licensed = i.licensingStatus === "done";
  items.push(
    licensed
      ? { id: "licensing", state: "ok", text: "Data licensing (T-601) resolved." }
      : i.privateProductionAccepted
        ? {
            id: "licensing",
            state: "ok",
            text: `Data licensing (T-601) is ${i.licensingStatus ?? "unknown"}; the owner accepted a PRIVATE Production (D-033): Deployment Protection on, indexing off, no public domain.`,
          }
        : {
          id: "licensing",
          state: "owner",
          text: `Data licensing (T-601) is ${i.licensingStatus ?? "unknown"}: only a private Production (Deployment Protection on, indexing off) is possible, and only if the owner explicitly accepts it.`,
        },
  );
  items.push({
    id: "env",
    state: "owner",
    text: "Production environment (Vercel → Settings → Environment Variables, compare deploy/vercel-env.example): PT_DATA_SOURCE=snapshot; DATABASE_URL = the read-only pt_web role (SELECT only) for the database Production should show; PT_INDEXING unset or off while private; NODE_OPTIONS as for Preview.",
  });
  items.push({ id: "protection", state: "owner", text: "Deployment Protection covers Production (or public access is intended and licensed)." });
  items.push({ id: "plan", state: "owner", text: "Vercel plan matches the use (Hobby is non-commercial)." });
  items.push({ id: "approval", state: "owner", text: "Owner approval recorded on the staging → main PR; the owner merges it." });
  items.push({
    id: "after",
    state: "owner",
    text: "After the Production build: note the previous Production deployment as the rollback target; /health ready; one page per level; protection as intended.",
  });
  const verdict = items.some((x) => x.state === "blocked") ? "blocked" : "ready-for-owner";
  return { verdict, items };
}

/** Markdown for the owner (and the staging → main PR body). */
export function renderPromotion(i: PromotionInput, result: ReturnType<typeof evaluatePromotion>) {
  const mark: Record<ItemState, string> = { ok: "✅", blocked: "⛔", owner: "👤" };
  const L = [
    `# Promotion check: staging ${i.stagingSha.slice(0, 7)} → main ${i.mainSha.slice(0, 7)}`,
    "",
    `Verdict: **${result.verdict}** (✅ verified here, ⛔ must be fixed first, 👤 owner only).`,
    "",
    ...result.items.map((x) => `- ${mark[x.state]} ${x.text}`),
  ];
  const notes = promotionNotes(i.changed);
  if (notes.length) {
    L.push("", "Changes in the range to know about:", "");
    for (const n of notes) L.push(`- ${n.note}: ${n.paths.map((p) => `\`${p}\``).join(", ")}`);
  }
  return L.join("\n");
}

/** Reads the status word of a task heading such as "### T-601 Data licensing — `blocked` (…)". */
export function taskStatus(tasksMd: string, id: string): string | null {
  const line = tasksMd.split("\n").find((l) => l.startsWith(`### ${id} `));
  const m = line ? /`([a-z-]+)`/.exec(line) : null;
  return m ? m[1] : null;
}
