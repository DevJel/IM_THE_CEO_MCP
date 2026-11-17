import { v4 as uuidv4 } from "uuid";
import { formatInTimeZone } from "date-fns-tz";
import {
  getBranding,
  getSignatures,
  getReportStandard,
} from "../lib/config.js";
import type {
  BrandedReport,
  ConfidenceScore,
  EvidenceRef,
  ReportSection,
  Role,
} from "../types/index.js";
import { logger } from "../lib/logger.js";

export interface GenerateReportInput {
  role: Role | string;
  department?: string;
  title?: string;
  sections: Array<{
    key: string;
    title: string;
    content: string;
    evidence?: EvidenceRef[];
  }>;
  confidence: ConfidenceScore;
  extra_metadata?: Record<string, unknown>;
}

function resolveSignature(role: string, department?: string): string {
  const sigs = getSignatures();
  if (role === "ceo") return sigs.ceo_signature || sigs.default_signature;
  if (role === "general-manager") return sigs.gm_signature || sigs.default_signature;
  if (department === "finance") return sigs.finance_signature || sigs.default_signature;
  if (department === "hr") return sigs.hr_signature || sigs.default_signature;
  return sigs.default_signature;
}

function buildMarkdown(
  branding: ReturnType<typeof getBranding>,
  title: string,
  generatedAt: string,
  sections: ReportSection[],
  confidence: ConfidenceScore,
  signature: string
): string {
  const lines: string[] = [];

  lines.push(`# ${branding.report_header.trim()}`);
  lines.push("");
  lines.push(`**${title}**`);
  lines.push("");
  lines.push(`Generated: ${generatedAt} (${branding.timezone})`);
  lines.push(`Company: ${branding.company_name}`);
  lines.push("");
  lines.push("---");
  lines.push("");

  for (const section of sections) {
    lines.push(`## ${section.title}`);
    lines.push("");
    lines.push(section.content.trim());
    lines.push("");

    if (section.evidence && section.evidence.length > 0) {
      lines.push("**Evidence:**");
      for (const e of section.evidence) {
        lines.push(`- [${e.type}] ${e.id}: ${e.description}${e.source ? ` (source: ${e.source})` : ""}`);
      }
      lines.push("");
    }
  }

  lines.push("---");
  lines.push("");
  lines.push(`## Confidence Score`);
  lines.push("");
  lines.push(`**${confidence.score.toFixed(2)}** — ${confidence.justification}`);
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push(signature.trim());
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push(branding.report_footer.trim());
  lines.push("");

  return lines.join("\n");
}

export function generateReport(input: GenerateReportInput): BrandedReport {
  const branding = getBranding();
  const standard = getReportStandard();

  // Validate confidence
  if (
    typeof input.confidence?.score !== "number" ||
    input.confidence.score < 0 ||
    input.confidence.score > 1
  ) {
    throw new Error("confidence.score must be a number between 0.0 and 1.0");
  }
  if (!input.confidence.justification?.trim()) {
    throw new Error("confidence.justification is required");
  }

  // Enforce mandatory sections presence (soft check on keys)
  const providedKeys = new Set(input.sections.map((s) => s.key.toLowerCase()));
  const missing = standard.mandatory_sections.filter(
    (m) => !providedKeys.has(m.toLowerCase()) && !providedKeys.has(m.replace(/_/g, " ").toLowerCase())
  );
  if (missing.length > 0) {
    logger.warn({ missing }, "Report missing some mandatory section keys — proceeding with warning");
  }

  const now = new Date();
  const generatedAt = formatInTimeZone(
    now,
    branding.timezone || "Asia/Manila",
    "yyyy-MM-dd HH:mm:ss zzz"
  );

  const sections: ReportSection[] = input.sections.map((s) => ({
    title: s.title,
    content: s.content,
    evidence: s.evidence,
  }));

  const signature = resolveSignature(input.role, input.department);
  const title =
    input.title ||
    (input.role === "ceo"
      ? "Daily Executive Report"
      : `${input.department ? input.department.toUpperCase() + " " : ""}Daily Report`);

  const raw_markdown = buildMarkdown(
    branding,
    title,
    generatedAt,
    sections,
    input.confidence,
    signature
  );

  const report: BrandedReport = {
    id: uuidv4(),
    title,
    role: input.role,
    department: input.department,
    generated_at: generatedAt,
    timezone: branding.timezone || "Asia/Manila",
    sections,
    confidence: input.confidence,
    signature,
    branding_applied: true,
    raw_markdown,
    metadata: {
      company: branding.company_name,
      standard_version: standard.version,
      ...input.extra_metadata,
    },
  };

  logger.info(
    { reportId: report.id, role: report.role, department: report.department },
    "Branded report generated"
  );

  return report;
}
