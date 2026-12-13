import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { isVercelDeployHook, redeployDecision } from "../src/ingestion/refresh/redeploy";
import type { JobRecord } from "../src/ingestion/refresh/job";

const step = (status: JobRecord["steps"][number]["status"], changed?: unknown) =>
  ({ step: "milb-games", status, attempts: 1, durationMs: 1, detail: changed === undefined ? undefined : { changed } }) as JobRecord["steps"][number];
const job = (over: Partial<JobRecord>): Pick<JobRecord, "apply" | "status" | "steps"> => ({ apply: true, status: "ok", steps: [], ...over });

describe("redeployDecision (T-502)", () => {
  test("an applied job that changed rows redeploys, summing changed rows over successful steps", () => {
    assert.deepEqual(redeployDecision(job({ steps: [step("ok", 12), step("ok-with-quarantine", 3), step("skipped", 99)] })), { redeploy: true, changed: 15 });
    assert.deepEqual(redeployDecision(job({ status: "ok-with-quarantine", steps: [step("ok", 1)] })), { redeploy: true, changed: 1 });
  });
  test("no rebuild without changed rows", () => {
    assert.equal(redeployDecision(job({ steps: [step("ok", 0), step("ok")] })).redeploy, false);
    assert.equal(redeployDecision(job({ status: "nothing-due" })).redeploy, false);
  });
  test("no rebuild for dry runs or unsuccessful jobs, even with changed rows", () => {
    assert.equal(redeployDecision(job({ apply: false, steps: [step("ok", 5)] })).redeploy, false);
    for (const status of ["failed", "timed-out", "aborted", "locked", "locked-stale", "error"] as const) {
      assert.equal(redeployDecision(job({ status: status as JobRecord["status"], steps: [step("ok", 5)] })).redeploy, false, status);
    }
  });
  test("ignores non-numeric or negative change counts", () => {
    assert.equal(redeployDecision(job({ steps: [step("ok", "7"), step("ok", -2), step("ok", Number.NaN)] })).redeploy, false);
  });
});

describe("isVercelDeployHook: the hook is only ever called on Vercel's endpoint", () => {
  test("accepts the Vercel deploy hook shape", () => {
    assert.ok(isVercelDeployHook("https://api.vercel.com/v1/integrations/deploy/prj_AbC123/xYz789"));
  });
  test("refuses anything else", () => {
    for (const v of [
      undefined,
      "",
      "not a url",
      "http://api.vercel.com/v1/integrations/deploy/prj_a/b",
      "https://api.vercel.com.evil.example/v1/integrations/deploy/prj_a/b",
      "https://evil.example/v1/integrations/deploy/prj_a/b",
      "https://user:pw@api.vercel.com/v1/integrations/deploy/prj_a/b",
      "https://api.vercel.com:8443/v1/integrations/deploy/prj_a/b",
      "https://api.vercel.com/v6/deployments",
      "https://api.vercel.com/v1/integrations/deploy/prj_a/b/../../x",
    ]) assert.equal(isVercelDeployHook(v), false, String(v));
  });
});
