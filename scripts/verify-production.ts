/**
 * Read-only post-deploy check of the current Production deployment (T-702, docs/RELEASE_CHECKLIST.md
 * "After deploy"):
 *
 *   node --import tsx scripts/verify-production.ts [--deployment dpl_…]
 *
 * Steps: resolve the current READY Production deployment (or the given one, which must be
 * Production) → anonymous request must be refused by Deployment Protection → /health ready → one directory page per level, one profile → indexing off
 * (`x-robots-tag: noindex`, robots.txt disallows everything) → protection still on. One JSON report
 * on stdout, progress on stderr; exit 0 only when every check passes.
 *
 * It only sends GET requests. It never deploys, promotes, rolls back, or changes settings,
 * environment variables or secrets. The existing "Protection Bypass for Automation" secret is read
 * in-process, never printed, and sent only to the deployment's own `*.vercel.app` host
 * (`mayReceiveBypass`); redirects are never followed.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  BYPASS_HEADER,
  LEVEL_LABELS,
  isPreviewHost,
  isProtectionResponse,
  mayReceiveBypass,
} from "./preview-verify-support";

type Check = { name: string; ok: boolean; detail?: string };
const checks: Check[] = [];
const log = (line: string) => process.stderr.write(`[verify-production] ${line}\n`);
const check = (name: string, ok: boolean, detail?: string) => {
  checks.push({ name, ok, detail });
  log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

/** Runs a CLI and returns stdout; stderr is discarded so nothing sensitive can be echoed. */
const run = (cmd: string, args: string[]) =>
  execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 120_000, maxBuffer: 16 * 1024 * 1024 });
const vercelApi = <T>(endpoint: string): T => JSON.parse(run("vercel", ["api", endpoint])) as T;

export type ProdDeployment = { id: string; projectId: string; url: string; readyState: string; target: string | null; meta?: Record<string, string> };

/**
 * The deployment must be this project's READY Production deployment served from its own *.vercel.app
 * host (another project's deployment must never receive this project's bypass secret).
 */
export function productionTargetProblem(d: Pick<ProdDeployment, "projectId" | "target" | "readyState" | "url">, projectId: string): string | null {
  if (d.projectId !== projectId) return "belongs to another Vercel project";
  if (d.target !== "production") return `target is ${d.target ?? "preview"}, not production`;
  if (d.readyState !== "READY") return `state is ${d.readyState}`;
  if (!isPreviewHost(d.url.replace(/^https?:\/\//, ""))) return `unexpected host ${d.url}`;
  return null;
}

export function healthReady(body: string) {
  try {
    return (JSON.parse(body) as { status?: unknown }).status === "ready";
  } catch {
    return false;
  }
}

/** robots.txt with indexing off disallows everything for every agent. */
export const robotsDisallowAll = (txt: string) => /User-agent:\s*\*/i.test(txt) && /^Disallow:\s*\/\s*$/im.test(txt);

function linkedProject(): { projectId: string; orgId: string } {
  try {
    const j = JSON.parse(readFileSync(path.join(process.cwd(), ".vercel", "project.json"), "utf8"));
    if (typeof j.projectId === "string" && typeof j.orgId === "string") return j;
  } catch {}
  throw new Error("repo is not linked to Vercel (see docs/AUTONOMOUS-WORKFLOW.md)");
}

function resolveProduction(project: { projectId: string; orgId: string }): ProdDeployment {
  const q = `teamId=${project.orgId}`;
  const explicit = arg("deployment");
  if (explicit) return vercelApi<ProdDeployment>(`/v13/deployments/${encodeURIComponent(explicit)}?${q}`);
  const list = vercelApi<{ deployments: { uid: string; created: number }[] }>(
    `/v6/deployments?projectId=${project.projectId}&${q}&target=production&state=READY&limit=5`,
  ).deployments.sort((a, b) => b.created - a.created);
  if (!list[0]) throw new Error("no READY Production deployment");
  return vercelApi<ProdDeployment>(`/v13/deployments/${list[0].uid}?${q}`);
}

function bypassSecret(project: { projectId: string; orgId: string }): string {
  // This response contains the secret: a parse error could quote it, so failures get a fixed message.
  let p: { protectionBypass?: Record<string, { scope?: string }> };
  try {
    p = JSON.parse(run("vercel", ["api", `/v9/projects/${project.projectId}?teamId=${project.orgId}`]));
  } catch {
    throw new Error("could not read the project settings from the Vercel API");
  }
  const secret = Object.entries(p.protectionBypass ?? {}).find(([, v]) => v.scope === "automation-bypass")?.[0];
  if (!secret) throw new Error("the project has no Protection Bypass for Automation secret (creating one needs the owner)");
  return secret;
}

async function main() {
  const started = new Date();
  const project = linkedProject();
  const dep = resolveProduction(project);
  const problem = productionTargetProblem(dep, project.projectId);
  if (problem) throw new Error(`refusing: ${dep.id} ${problem}`);
  const host = dep.url.replace(/^https?:\/\//, "");
  const base = `https://${host}`;
  log(`production deployment ${dep.id} ${base} (${dep.meta?.githubCommitRef ?? "?"} @ ${dep.meta?.githubCommitSha?.slice(0, 7) ?? "?"})`);

  const anon = await fetch(`${base}/health`, { redirect: "manual" });
  check("Deployment Protection enabled", isProtectionResponse(anon.status, anon.headers.get("location"), await anon.text()), `anonymous /health → ${anon.status}`);

  const secret = bypassSecret(project);
  const pget = (url: string) => {
    if (!mayReceiveBypass(url, host)) throw new Error(`refusing to send the bypass header to ${new URL(url).host}`);
    return fetch(url, { method: "GET", redirect: "manual", headers: { [BYPASS_HEADER]: secret } });
  };

  // Production /health answers only `ready` / `unavailable` (no views diagnostic, src/lib/health-response.ts).
  // A cold instance may answer 503 while loading the snapshot: bounded retries, then 3 ready answers.
  const answers: number[] = [];
  let ready = 0;
  for (let i = 0; i < 15 && ready < 3; i++) {
    const r = await pget(`${base}/health`);
    const ok = r.status === 200 && healthReady(await r.text());
    answers.push(r.status);
    ready = ok ? ready + 1 : 0;
    if (ready < 3) await sleep(ok ? 500 : 3000);
  }
  check("health ready", ready >= 3, `answers ${answers.join(",")}`);

  let profile: string | null = null;
  for (const level of Object.keys(LEVEL_LABELS)) {
    const p = `/players?level=${level}`;
    const r = await pget(base + p);
    const html = await r.text();
    const ids = [...html.matchAll(/href="\/players\/([0-9a-f-]{36})/g)].map((m) => m[1]);
    const label = LEVEL_LABELS[level];
    const labelOk = !label || html.includes(label);
    profile ??= ids[0] ? `/players/${ids[0]}?level=${level}` : null;
    check(`GET ${p}`, r.status === 200 && ids.length > 0 && labelOk && !/Application error/i.test(html), `${r.status}, ${ids.length} player links`);
    if (level === "aaa") check("indexing off (x-robots-tag noindex)", /noindex/i.test(r.headers.get("x-robots-tag") ?? ""), r.headers.get("x-robots-tag") ?? "no header");
  }
  for (const p of ["/", ...(profile ? [profile] : [])]) {
    const r = await pget(base + p);
    const html = await r.text();
    check(`GET ${p.replace(/[0-9a-f-]{36}/, "{id}")}`, r.status === 200 && !/Application error/i.test(html), String(r.status));
  }
  if (!profile) check("a profile link was found", false);
  const robots = await pget(`${base}/robots.txt`);
  check("robots.txt disallows everything", robots.status === 200 && robotsDisallowAll(await robots.text()), String(robots.status));

  const anon2 = await fetch(`${base}/`, { redirect: "manual" });
  check("Deployment Protection still enabled", isProtectionResponse(anon2.status, anon2.headers.get("location"), await anon2.text()), `anonymous / → ${anon2.status}`);

  const failed = checks.filter((c) => !c.ok);
  process.stdout.write(
    JSON.stringify(
      {
        ok: failed.length === 0,
        deployment: { id: dep.id, url: base, branch: dep.meta?.githubCommitRef, sha: dep.meta?.githubCommitSha },
        startedAt: started.toISOString(),
        finishedAt: new Date().toISOString(),
        passed: checks.length - failed.length,
        failed: failed.map((c) => `${c.name}: ${c.detail ?? ""}`),
        checks,
      },
      null,
      2,
    ) + "\n",
  );
  process.exitCode = failed.length ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`)
  main().catch((e) => {
    const msg = e instanceof Error ? e.message.split("\n")[0].slice(0, 300) : "unknown";
    log(`ERROR ${msg}`);
    process.stdout.write(JSON.stringify({ ok: false, error: msg, checks }, null, 2) + "\n");
    process.exitCode = 1;
  });
