import { createHash } from "node:crypto";
import { generateReport } from "../skills/generate-report.js";
import { storeReport } from "../lib/memory.js";
import { AGENTS } from "./definitions.js";
import type { AgentInput, AgentOutput } from "../types/agents.js";
import type { BrandedReport } from "../types/index.js";

export interface QualityFinding {
  code: string;
  severity: "critical" | "high" | "medium";
  message: string;
}

export interface QualityEvaluation {
  decision: "approved" | "rejected";
  report_id: string;
  report_version: number;
  content_sha256: string;
  findings: QualityFinding[];
}

const REQUIRED_SECTIONS = [
  "executive_summary", "achievements", "metrics", "risks",
  "blockers", "opportunities", "next_actions", "confidence_score"
];

export function evaluateReportQuality(report: BrandedReport): QualityEvaluation {
  const content = String(report.raw_markdown || "");
  const contentSha256 = createHash("sha256").update(content, "utf8").digest("hex");
  const version = Number(report.metadata?.version || 1);
  const findings: QualityFinding[] = [];
  const titles = (report.sections || []).map(section => section.title.toLowerCase());
  const hasSection = (key: string) => {
    const needles: Record<string, string[]> = {
      executive_summary: ["executive summary"], achievements: ["achievement"], metrics: ["metric"],
      risks: ["risk"], blockers: ["blocker"], opportunities: ["opportunit"],
      next_actions: ["next action"], confidence_score: ["confidence"]
    };
    return (needles[key] || [key]).some(needle => titles.some(title => title.includes(needle)));
  };

  if (!report.id || !content) findings.push({ code: "artifact_missing", severity: "critical", message: "The report ID or canonical Markdown content is missing." });
  for (const key of REQUIRED_SECTIONS) if (!hasSection(key)) findings.push({ code: "required_section_missing:" + key, severity: "high", message: "Required report section is missing: " + key });
  if (report.metadata?.content_sha256 !== contentSha256) findings.push({ code: "content_hash_mismatch", severity: "critical", message: "Stored report hash does not match the canonical report content." });
  if (!Number.isInteger(version) || version < 1) findings.push({ code: "invalid_report_version", severity: "critical", message: "Report version must be a positive integer." });
  if (typeof report.confidence?.score !== "number" || report.confidence.score < 0.7) findings.push({ code: "confidence_below_threshold", severity: "high", message: "Report confidence must be at least 0.70 with a clear justification." });
  if (!report.confidence?.justification?.trim()) findings.push({ code: "confidence_justification_missing", severity: "high", message: "Confidence justification is required." });

  const metrics = (report.sections || []).find(section => section.title.toLowerCase().includes("metric"));
  if (!metrics?.evidence?.length) findings.push({ code: "metrics_evidence_missing", severity: "critical", message: "Metrics must include traceable source evidence; unverified figures cannot be published." });

  const evidenceCount = (report.sections || []).reduce((total, section) => total + (section.evidence?.length || 0), 0);
  if (evidenceCount === 0) findings.push({ code: "evidence_missing", severity: "critical", message: "The report contains no traceable evidence references." });

  const placeholderPatterns = [
    /live feeds required/i, /must be sourced from live systems/i,
    /not supplied/i, /placeholder/i, /source required in production/i,
    /metrics must be sourced/i
  ];
  for (const pattern of placeholderPatterns) if (pattern.test(content)) {
    findings.push({ code: "unresolved_placeholder", severity: "high", message: "The report contains unresolved placeholder or unverified-data language." });
    break;
  }

  return {
    decision: findings.length === 0 ? "approved" : "rejected",
    report_id: report.id || "",
    report_version: version,
    content_sha256: contentSha256,
    findings
  };
}

function assertPolicyLoaded(input: AgentInput): void {
  if (AGENTS["work-quality-checker"].must_load_policy_stack && !input.context.policy_stack_loaded) {
    throw new Error("[work-quality-checker] Policy stack must be loaded before acting");
  }
}

export async function runWorkQualityChecker(input: AgentInput): Promise<AgentOutput> {
  assertPolicyLoaded(input);
  const gm = input.previous_outputs["gm"] as AgentOutput | undefined;
  const report = gm?.data?.report as BrandedReport | undefined;
  if (!gm || !report) {
    return {
      ok: true, agent: "work-quality-checker", step_id: input.context.step_id,
      summary: "WQC rejected publication because the immutable GM report artifact was not provided.",
      data: { review: { decision: "rejected", report_id: "", report_version: 0, content_sha256: "", findings: [{ code: "gm_artifact_missing", severity: "critical", message: "No immutable GM report was provided for independent review." }] } },
      blocked: false
    };
  }

  const evaluation = evaluateReportQuality(report);
  const gmReview = gm.data.review as { decision?: string; report_id?: string; report_version?: number; content_sha256?: string } | undefined;
  const findings = [...evaluation.findings];
  if (!gmReview || gmReview.report_id !== evaluation.report_id || gmReview.report_version !== evaluation.report_version || gmReview.content_sha256 !== evaluation.content_sha256) {
    findings.push({ code: "peer_review_artifact_mismatch", severity: "critical", message: "GM and WQC are not reviewing the same report ID, version and content hash." });
  }
  if (gmReview?.decision !== "approved") {
    findings.push({ code: "gm_review_not_approved", severity: "high", message: "The GM peer review did not approve this exact report artifact." });
  }
  const decision = findings.length === 0 ? "approved" : "rejected";
  const review = {
    decision, report_id: evaluation.report_id, report_version: evaluation.report_version,
    content_sha256: evaluation.content_sha256, findings, independent: true,
    reviewed_at: new Date().toISOString()
  };

  const reviewReport = generateReport({
    role: "work-quality-checker",
    title: "Independent Work Quality Review",
    sections: [
      { key: "executive_summary", title: "Executive Summary", content: decision === "approved" ? "WQC approved the exact immutable GM report artifact." : "WQC rejected publication pending correction of quality findings." },
      { key: "achievements", title: "Artifact Identity", content: "Report " + evaluation.report_id + ", version " + evaluation.report_version + ", SHA-256 " + evaluation.content_sha256 },
      { key: "metrics", title: "Quality Findings", content: findings.length ? findings.map(item => item.code + ": " + item.message).join("\n") : "No blocking quality findings.", evidence: [{ id: evaluation.report_id, type: "system", description: "Immutable report reviewed by content hash", source: evaluation.content_sha256 }] },
      { key: "risks", title: "Risks", content: decision === "approved" ? "No blocking quality risks found." : "Publication is blocked until all findings are resolved." },
      { key: "blockers", title: "Blockers", content: findings.map(item => item.code).join(", ") || "None." },
      { key: "opportunities", title: "Quality Improvements", content: "Maintain traceable evidence and source freshness." },
      { key: "next_actions", title: "Next Actions", content: decision === "approved" ? "Continue to Auditor review and CEO finalization." : "Return the artifact for correction; create a new version and rerun both peer reviews." },
      { key: "confidence_score", title: "Confidence", content: "Independent deterministic quality checks." }
    ],
    confidence: { score: decision === "approved" ? 0.95 : 0.9, justification: "Decision is based on required sections, source evidence, confidence, placeholder scan and exact content hash." },
    extra_metadata: { reviewed_report_id: evaluation.report_id, reviewed_report_version: evaluation.report_version, reviewed_content_sha256: evaluation.content_sha256, decision }
  });
  await storeReport(reviewReport);

  return {
    ok: true, agent: "work-quality-checker", step_id: input.context.step_id,
    summary: decision === "approved" ? "WQC independently approved the exact GM report version and hash." : "WQC rejected publication; findings recorded.",
    data: { review, review_report_id: reviewReport.id },
    confidence: reviewReport.confidence,
    evidence: [{ id: evaluation.report_id, description: "Reviewed exact GM report version", source: evaluation.content_sha256 }]
  };
}
