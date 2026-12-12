/** T-702: the Production check is read-only and keeps the bypass secret on the deployment's own host. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { healthReady, productionTargetProblem, robotsDisallowAll } from "./verify-production";

const P = "prj_this";
const src = readFileSync(new URL("./verify-production.ts", import.meta.url), "utf8");

test("only a READY Production deployment on its own *.vercel.app host is checked", () => {
  assert.equal(productionTargetProblem({ projectId: P, target: "production", readyState: "READY", url: "prospect-terminal-abc.vercel.app" }, P), null);
  assert.match(productionTargetProblem({ projectId: P, target: null, readyState: "READY", url: "x.vercel.app" }, P)!, /not production/);
  assert.match(productionTargetProblem({ projectId: P, target: "production", readyState: "BUILDING", url: "x.vercel.app" }, P)!, /BUILDING/);
  assert.match(productionTargetProblem({ projectId: P, target: "production", readyState: "READY", url: "prospect.example.com" }, P)!, /unexpected host/);
  // Another project's READY Production deployment on *.vercel.app must not receive this project's secret.
  assert.match(productionTargetProblem({ projectId: "prj_other", target: "production", readyState: "READY", url: "other-app.vercel.app" }, P)!, /another Vercel project/);
});

test("health and robots parsing", () => {
  assert.equal(healthReady('{"status":"ready"}'), true);
  assert.equal(healthReady('{"status":"unavailable"}'), false);
  assert.equal(healthReady("<html>"), false);
  assert.equal(robotsDisallowAll("User-Agent: *\nDisallow: /\n"), true);
  assert.equal(robotsDisallowAll("User-Agent: *\nAllow: /\nDisallow: /*?\n"), false);
});

test("read-only: GET only, no Vercel mutations, bypass header only through the host guard, never printed", () => {
  assert.doesNotMatch(src, /method:\s*"(POST|PUT|PATCH|DELETE)"/);
  assert.doesNotMatch(src, /"(promote|rollback|deploy|alias|env|redeploy|remove|rm)"/);
  for (const m of src.matchAll(/vercelApi<[^>]*>\(\s*`([^`]+)`/g)) assert.match(m[1], /^\/v(6|9|13)\/(deployments|projects)/, m[1]);
  const bypassUses = [...src.matchAll(/\[BYPASS_HEADER\]/g)].length;
  assert.equal(bypassUses, 1, "one place sends the header");
  assert.match(src, /if \(!mayReceiveBypass\(url, host\)\) throw/);
  assert.match(src, /redirect: "manual"/);
  for (const line of src.split("\n").filter((l) => /\blog\(|stdout\.write|stderr\.write/.test(l))) assert.doesNotMatch(line, /secret\b(?!")/, line);
  // The response holding the secret is parsed with a fixed error message (a parse error could quote it).
  assert.match(src, /throw new Error\("could not read the project settings from the Vercel API"\)/);
  for (const f of ["verify-production.ts", "verify-preview.ts"])
    assert.match(readFileSync(new URL(`./${f}`, import.meta.url), "utf8"), /projectId !== project\.projectId|productionTargetProblem\(dep, project\.projectId\)/, f);
});
