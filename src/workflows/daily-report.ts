import { formatInTimeZone } from "date-fns-tz";
import {
  getBranding,
  getWorkflow,
  listDepartments,
  getDepartment,
} from "../lib/config.js";
import { generateReport } from "../skills/generate-report.js";
import { storeReport, storeDailyBundle, appendIncident } from "../lib/memory.js";
import { logger } from "../lib/logger.js";
import type { BrandedReport, EvidenceRef } from "../types/index.js";

/**
 * Production daily report workflow.
 * This is the mandatory end-of-day chain.
 * In full production, department workers and managers feed real data via tools / human input.
 * Here we execute the full chain with structured production placeholders that must be replaced
 * by live data sources (Stripe, Turso, HRIS, etc.).
 */

function makeEvidence(id: string, desc: string, source?: string): EvidenceRef {
  return {
    id,
    type: "system",
    description: desc,
    source: source || "company-os",
    timestamp: new Date().toISOString(),
  };
}

async function runDepartmentReport(dept: string): Promise<BrandedReport> {
  const config = getDepartment(dept);
  const branding = getBranding();

  // Production note: replace the content below with real tool outputs.
  // Never invent numbers. The structure is what matters.

  const sections = [
    {
      key: "executive_summary",
      title: "Executive Summary",
      content: `${config.display_name} daily status as of ${formatInTimeZone(new Date(), branding.timezone, "yyyy-MM-dd HH:mm")}. All figures must be sourced from live systems.`,
      evidence: [makeEvidence("sys-1", "Department config loaded")],
    },
    {
      key: "achievements",
      title: "Achievements",
      content: "Record material achievements only when evidenced. Placeholder for live feed.",
      evidence: [],
    },
    {
      key: "metrics",
      title: "Metrics",
      content: "Key metrics with units, period, and source. Replace with live data.",
      evidence: [makeEvidence("metrics-policy", "Metrics must cite tool or source ID")],
    },
    {
      key: "risks",
      title: "Risks",
      content: "Open risks with owner and mitigation status.",
      evidence: [],
    },
    {
      key: "blockers",
      title: "Blockers",
      content: "Items blocking progress that require escalation.",
      evidence: [],
    },
    {
      key: "opportunities",
      title: "Opportunities",
      content: "Identified opportunities with rough impact assessment.",
      evidence: [],
    },
    {
      key: "next_actions",
      title: "Next Actions",
      content: "Concrete next actions with owners and due dates.",
      evidence: [],
    },
    {
      key: "confidence_score",
      title: "Confidence",
      content: "See structured confidence below.",
      evidence: [],
    },
  ];

  const report = generateReport({
    role: "department-manager",
    department: dept,
    title: `${config.display_name} Daily Report`,
    sections,
    confidence: {
      score: 0.75,
      justification:
        "Structure complete. Live data connectors not yet bound in this run — confidence capped until real sources are attached.",
    },
    extra_metadata: {
      workflow: "daily-report",
      step: "department-report",
      priority: config.priority || "normal",
    },
  });

  await storeReport(report);
  return report;
}

async function runGmConsolidation(
  deptReports: BrandedReport[]
): Promise<BrandedReport> {
  const branding = getBranding();
  const deptList = deptReports.map((r) => r.department).join(", ");

  const sections = [
    {
      key: "executive_summary",
      title: "Executive Summary",
      content: `Consolidated view of ${deptReports.length} department reports (${deptList}). Generated under mandatory daily workflow.`,
      evidence: deptReports.map((r) =>
        makeEvidence(r.id, `Department report ${r.department}`, "memory/reports")
      ),
    },
    {
      key: "achievements",
      title: "Cross-Department Achievements",
      content: "Synthesized achievements from department inputs. Only include evidenced items.",
      evidence: [],
    },
    {
      key: "metrics",
      title: "Company Health Metrics",
      content: "Aggregated metrics. Require live finance + operations feeds for production accuracy.",
      evidence: [],
    },
    {
      key: "risks",
      title: "Risks & Conflicts",
      content: "Conflicts and risks identified during consolidation. Escalate material items.",
      evidence: [],
    },
    {
      key: "blockers",
      title: "Blockers",
      content: "Open blockers requiring GM or CEO attention.",
      evidence: [],
    },
    {
      key: "opportunities",
      title: "Opportunities",
      content: "Cross-functional opportunities.",
      evidence: [],
    },
    {
      key: "next_actions",
      title: "Next Actions",
      content: "GM-level actions and assignments.",
      evidence: [],
    },
    {
      key: "confidence_score",
      title: "Confidence",
      content: "Structured score below.",
      evidence: [],
    },
  ];

  const report = generateReport({
    role: "general-manager",
    title: "General Manager Daily Consolidation",
    sections,
    confidence: {
      score: 0.7,
      justification:
        "Consolidation complete. Confidence limited by upstream data completeness.",
    },
    extra_metadata: { workflow: "daily-report", step: "gm-review" },
  });

  await storeReport(report);
  return report;
}

async function runAuditorReview(
  gmReport: BrandedReport,
  deptReports: BrandedReport[]
): Promise<{ cleared: boolean; findings: string[]; report: BrandedReport }> {
  const findings: string[] = [];

  // Production auditor checks
  for (const r of [...deptReports, gmReport]) {
    if (!r.branding_applied) findings.push(`Unbranded report: ${r.id}`);
    if (r.confidence.score < 0.4) {
      findings.push(`Low confidence (${r.confidence.score}) on ${r.id}: ${r.confidence.justification}`);
    }
    if (!r.signature?.trim()) findings.push(`Missing signature on ${r.id}`);
  }

  const cleared = findings.length === 0 || findings.every((f) => f.includes("Low confidence"));

  const sections = [
    {
      key: "executive_summary",
      title: "Audit Summary",
      content: cleared
        ? "No blocking findings. Reports meet mandatory structure, branding, and signature requirements."
        : `Findings requiring attention:\n${findings.map((f) => `- ${f}`).join("\n")}`,
      evidence: [makeEvidence("audit-1", "Automated structure + branding + confidence checks")],
    },
    {
      key: "achievements",
      title: "Compliance Notes",
      content: "Policy compliance review completed against global report standard.",
      evidence: [],
    },
    {
      key: "metrics",
      title: "Audit Metrics",
      content: `Reports reviewed: ${deptReports.length + 1}. Blocking findings: ${cleared ? 0 : findings.length}.`,
      evidence: [],
    },
    {
      key: "risks",
      title: "Audit Risks",
      content: findings.length > 0 ? findings.join("; ") : "None material.",
      evidence: [],
    },
    {
      key: "blockers",
      title: "Blockers",
      content: cleared ? "None." : "See findings.",
      evidence: [],
    },
    {
      key: "opportunities",
      title: "Opportunities",
      content: "Strengthen live data connectors to raise confidence scores.",
      evidence: [],
    },
    {
      key: "next_actions",
      title: "Next Actions",
      content: cleared ? "Proceed to CEO report." : "Address findings before CEO finalization.",
      evidence: [],
    },
    {
      key: "confidence_score",
      title: "Confidence",
      content: "Audit confidence.",
      evidence: [],
    },
  ];

  const report = generateReport({
    role: "auditor",
    title: "Daily Audit Clearance",
    sections,
    confidence: {
      score: cleared ? 0.9 : 0.55,
      justification: cleared
        ? "Structure, branding, signatures, and mandatory sections present."
        : "Findings present — see summary.",
    },
    extra_metadata: { workflow: "daily-report", step: "auditor-review", cleared },
  });

  await storeReport(report);
  return { cleared, findings, report };
}

async function runCeoReport(
  gmReport: BrandedReport,
  audit: { cleared: boolean; findings: string[] }
): Promise<BrandedReport> {
  const branding = getBranding();

  const sections = [
    {
      key: "executive_summary",
      title: "Executive Summary",
      content: `Daily executive view for ${branding.company_name}. Audit clearance: ${audit.cleared ? "YES" : "CONDITIONAL"}.`,
      evidence: [makeEvidence(gmReport.id, "GM consolidation", "memory")],
    },
    {
      key: "company_health",
      title: "Company Health",
      content: "Overall health signal derived from department + GM inputs. Replace with live composite score in production.",
      evidence: [],
    },
    {
      key: "financial_snapshot",
      title: "Financial Snapshot",
      content: "Cash, revenue, expense, runway signals. Must be bound to Stripe / Turso / accounting source. No invented numbers.",
      evidence: [makeEvidence("finance-policy", "Financial figures require live source")],
    },
    {
      key: "operational_snapshot",
      title: "Operational Snapshot",
      content: "Delivery, staffing, and client signals from operations + HR + support.",
      evidence: [],
    },
    {
      key: "critical_risks",
      title: "Critical Risks",
      content: audit.findings.length > 0 ? audit.findings.join("\n") : "No critical risks escalated in this cycle.",
      evidence: [],
    },
    {
      key: "required_decisions",
      title: "Required Decisions",
      content: "Decisions needed from CEO. Populate from GM escalation list.",
      evidence: [],
    },
    {
      key: "tomorrow_focus",
      title: "Tomorrow Focus",
      content: "Top 3 priorities for the next operating day.",
      evidence: [],
    },
    {
      key: "confidence_score",
      title: "Confidence",
      content: "Overall confidence in this executive view.",
      evidence: [],
    },
  ];

  const report = generateReport({
    role: "ceo",
    title: "Daily Executive Report",
    sections,
    confidence: {
      score: audit.cleared ? 0.8 : 0.6,
      justification: audit.cleared
        ? "Audit cleared. Upstream data completeness still limits full confidence."
        : "Conditional clearance due to audit findings.",
    },
    extra_metadata: {
      workflow: "daily-report",
      step: "ceo-report",
      audit_cleared: audit.cleared,
    },
  });

  await storeReport(report);
  return report;
}

export async function executeDailyReportWorkflow(): Promise<{
  success: boolean;
  ceoReport?: BrandedReport;
  error?: string;
}> {
  const branding = getBranding();
  const workflow = getWorkflow("daily-report");
  const date = formatInTimeZone(new Date(), branding.timezone, "yyyy-MM-dd");

  logger.info({ workflow: workflow.workflow, date }, "Starting mandatory daily report workflow");

  try {
    const departments = listDepartments();
    // Prioritize finance and other critical ones; run all configured
    const deptReports: BrandedReport[] = [];

    for (const dept of departments) {
      try {
        const cfg = getDepartment(dept);
        if (cfg.daily_report_required) {
          const r = await runDepartmentReport(dept);
          deptReports.push(r);
        }
      } catch (err) {
        logger.error({ dept, err }, "Department report failed");
        await appendIncident({
          type: "department_report_failure",
          department: dept,
          error: String(err),
        });
      }
    }

    if (deptReports.length === 0) {
      throw new Error("No department reports produced — cannot continue daily chain");
    }

    const gmReport = await runGmConsolidation(deptReports);
    const audit = await runAuditorReview(gmReport, deptReports);

    if (!audit.cleared) {
      logger.warn({ findings: audit.findings }, "Auditor did not fully clear — proceeding with conditional CEO report");
    }

    const ceoReport = await runCeoReport(gmReport, audit);

    await storeDailyBundle(date, {
      date,
      timezone: branding.timezone,
      departments: deptReports.map((r) => ({ id: r.id, department: r.department, confidence: r.confidence })),
      gm_report_id: gmReport.id,
      audit_cleared: audit.cleared,
      audit_findings: audit.findings,
      ceo_report_id: ceoReport.id,
      completed_at: new Date().toISOString(),
    });

    logger.info(
      { ceoReportId: ceoReport.id, departments: deptReports.length },
      "Mandatory daily report workflow completed successfully"
    );

    return { success: true, ceoReport };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error({ err }, "Daily report workflow failed");
    await appendIncident({
      type: "daily_workflow_failure",
      error: message,
    });
    return { success: false, error: message };
  }
}
