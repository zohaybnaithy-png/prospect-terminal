/** Promotion check rules (scripts/promotion-check-support.ts). Pure; no git, network or Vercel. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluatePromotion, promotionNotes, renderPromotion, taskStatus, type PromotionInput } from "./promotion-check-support";

const base: PromotionInput = {
  stagingSha: "a".repeat(40),
  mainSha: "b".repeat(40),
  mainIsAncestor: true,
  commitsAhead: 12,
  changed: ["src/app/page.tsx"],
  stagingVerification: { ok: true, passed: 33, total: 33, deployment: "dpl_x", snapshot: "c".repeat(64) },
  licensingStatus: "blocked",
  mergeHalt: false,
};

test("ready for the owner only when staging is verified, there is no halt and main fast-forwards", () => {
  const r = evaluatePromotion(base);
  assert.equal(r.verdict, "ready-for-owner");
  assert.ok(r.items.filter((x) => x.state === "ok").map((x) => x.id).join() === "halt,staging-verified,fast-forward");
  for (const [over, id] of [
    [{ mergeHalt: true }, "halt"],
    [{ stagingVerification: null }, "staging-verified"],
    [{ stagingVerification: { ...base.stagingVerification!, ok: false, passed: 30 } }, "staging-verified"],
    [{ mainIsAncestor: false }, "fast-forward"],
  ] as const) {
    const b = evaluatePromotion({ ...base, ...over });
    assert.equal(b.verdict, "blocked", id);
    assert.equal(b.items.find((x) => x.id === id)!.state, "blocked");
  }
});

test("owner items are never marked done by the check; licensing is ok only when T-601 is done", () => {
  const r = evaluatePromotion(base);
  for (const id of ["env", "protection", "plan", "approval", "after"]) assert.equal(r.items.find((x) => x.id === id)!.state, "owner", id);
  assert.match(r.items.find((x) => x.id === "licensing")!.text, /private Production/);
  assert.equal(evaluatePromotion({ ...base, licensingStatus: "done" }).items.find((x) => x.id === "licensing")!.state, "ok");
  const priv = evaluatePromotion({ ...base, privateProductionAccepted: true }).items.find((x) => x.id === "licensing")!;
  assert.equal(priv.state, "ok");
  assert.match(priv.text, /PRIVATE Production \(D-033\).*indexing off/);
  assert.equal(evaluatePromotion({ ...base, privateProductionAccepted: true }).items.find((x) => x.id === "protection")!.state, "owner", "protection is still the owner's to confirm");
});

test("range notes: migrations, the build guard, config and dependencies; nothing for ordinary files", () => {
  const notes = promotionNotes(["drizzle/0004_x.sql", "drizzle/meta/_journal.json", "src/lib/vercel-build-guard.ts", "package.json", "src/app/page.tsx"]);
  assert.deepEqual(notes.map((n) => n.paths), [["drizzle/0004_x.sql"], ["src/lib/vercel-build-guard.ts"], ["package.json"]]);
  assert.deepEqual(promotionNotes(["src/app/page.tsx"]), []);
  const md = renderPromotion({ ...base, changed: ["src/lib/vercel-build-guard.ts"] }, evaluatePromotion(base));
  assert.match(md, /ready-for-owner/);
  assert.match(md, /PT_DATA_SOURCE=snapshot/);
  assert.ok(!/postgres(ql)?:\/\//.test(md), "never a connection string");
});

test("task status is read from the heading", () => {
  const md = "### T-600 x — `done`\n### T-601 Data licensing — `blocked` (legal decision)\n";
  assert.equal(taskStatus(md, "T-601"), "blocked");
  assert.equal(taskStatus(md, "T-600"), "done");
  assert.equal(taskStatus(md, "T-999"), null);
});
