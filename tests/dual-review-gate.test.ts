import test from "node:test";
import assert from "node:assert/strict";
import { validateDualReview } from "../src/orchestrator/runner.js";

const gm = { decision: "approved", report_id: "report-1", report_version: 2, content_sha256: "a".repeat(64) };
const wqc = { ...gm, independent: true };

test("CEO publication gate accepts two approvals for the exact same artifact", () => {
  assert.deepEqual(validateDualReview(gm, wqc), { ok: true });
});

test("CEO publication gate rejects a missing or rejected peer approval", () => {
  assert.equal(validateDualReview(gm, undefined).ok, false);
  assert.equal(validateDualReview(gm, { ...wqc, decision: "rejected" }).ok, false);
});

test("CEO publication gate rejects report ID, version or content hash mismatch", () => {
  assert.equal(validateDualReview(gm, { ...wqc, report_id: "report-2" }).ok, false);
  assert.equal(validateDualReview(gm, { ...wqc, report_version: 3 }).ok, false);
  assert.equal(validateDualReview(gm, { ...wqc, content_sha256: "b".repeat(64) }).ok, false);
});
