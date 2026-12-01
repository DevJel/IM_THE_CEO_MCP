import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { evaluateReportQuality } from "../src/agents/quality-checker.js";
import type { BrandedReport } from "../src/types/index.js";

function makeReport(overrides: Partial<BrandedReport> = {}): BrandedReport {
  const sections = [
    { title: "Executive Summary", content: "Verified executive summary.", evidence: [{ id: "src-1", type: "file" as const, description: "Source report" }] },
    { title: "Cross-Department Achievements", content: "Verified achievement." },
    { title: "Company Health Metrics", content: "Revenue metric from source.", evidence: [{ id: "finance-1", type: "tool" as const, description: "Finance system record" }] },
    { title: "Risks & Conflicts", content: "No unresolved risk identified." },
    { title: "Blockers", content: "None." },
    { title: "Opportunities", content: "Verified opportunity." },
    { title: "Next Actions", content: "Assign an owner and due date." },
    { title: "Confidence", content: "Structured confidence." }
  ];
  const raw_markdown = "A verified report with evidence and no placeholders.";
  const metadata = { version: 1, content_sha256: createHash("sha256").update(raw_markdown, "utf8").digest("hex") };
  return {
    id: "report-123", title: "Daily Executive Report", role: "general-manager",
    generated_at: "2026-12-02T10:00:00+08:00", timezone: "Asia/Manila",
    sections, confidence: { score: 0.9, justification: "Verified source evidence." },
    signature: "GM", branding_applied: true, raw_markdown, metadata,
    ...overrides
  };
}

test("WQC approves a complete evidence-backed report with a matching content hash", () => {
  const result = evaluateReportQuality(makeReport());
  assert.equal(result.decision, "approved");
  assert.equal(result.report_id, "report-123");
  assert.equal(result.report_version, 1);
  assert.match(result.content_sha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(result.findings, []);
});

test("WQC rejects a report when metrics evidence is missing", () => {
  const report = makeReport();
  report.sections = report.sections.map(section => section.title.includes("Metrics") ? { ...section, evidence: [] } : section);
  const result = evaluateReportQuality(report);
  assert.equal(result.decision, "rejected");
  assert.ok(result.findings.some(item => item.code === "metrics_evidence_missing"));
});

test("WQC rejects content hash mismatch, low confidence and placeholders", () => {
  const report = makeReport({
    raw_markdown: "No verified metrics supplied; live feeds required.",
    confidence: { score: 0.4, justification: "Incomplete." }
  });
  const result = evaluateReportQuality(report);
  assert.equal(result.decision, "rejected");
  assert.ok(result.findings.some(item => item.code === "content_hash_mismatch"));
  assert.ok(result.findings.some(item => item.code === "confidence_below_threshold"));
  assert.ok(result.findings.some(item => item.code === "unresolved_placeholder"));
});
