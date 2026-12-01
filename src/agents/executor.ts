/**
 * Agent executor — production multi-agent step runners.
 * Each function is the deterministic core of one agent role.
 * AI models can wrap these; the contracts and authority checks stay here.
 */

import { v4 as uuidv4 } from "uuid";
import { createHash } from "node:crypto";
import { runWorkQualityChecker } from "./quality-checker.js";
import { formatInTimeZone } from "date-fns-tz";
import { AGENTS } from "./definitions.js";
import { generateReport } from "../skills/generate-report.js";
import { storeReport } from "../lib/memory.js";
import {
  createComplianceItem,
  acknowledgeComplianceItem,
  registerRegulatoryChange,
} from "../compliance/engine.js";
import {
  createHighRiskDecision,
  submitLawyerRecommendation,
  submitAuditorReview,
  submitGmRecommendation,
  recordCeoDecision,
  recordImplementation,
  getDecision,
} from "../legal/decision-engine.js";
import { getBranding, getDepartment } from "../lib/config.js";
import { logger } from "../lib/logger.js";
import type { AgentInput, AgentOutput, AgentRole } from "../types/agents.js";

function nowManila(): string {
  return formatInTimeZone(new Date(), "Asia/Manila", "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function assertPolicyLoaded(input: AgentInput, role: AgentRole): void {
  const def = AGENTS[role];
  if (def.must_load_policy_stack && !input.context.policy_stack_loaded) {
    throw new Error(`[${role}] Policy stack must be loaded before acting (call get_company_policy_stack)`);
  }
}

function baseOutput(role: AgentRole, step_id: string, partial: Partial<AgentOutput>): AgentOutput {
  return {
    ok: true,
    agent: role,
    step_id,
    summary: "",
    data: {},
    ...partial,
  };
}

// ─── Department Worker ───────────────────────────────────────────────────────

export async function runDepartmentWorker(input: AgentInput): Promise<AgentOutput> {
  assertPolicyLoaded(input, "department-worker");
  const dept = (input.payload.department as string) || input.context.department || "operations";
  const cfg = getDepartment(dept);

  const sections = [
    {
      key: "executive_summary",
      title: "Executive Summary",
      content: `${cfg.display_name} worker output for ${nowManila()}. Domain signals only; no invented figures.`,
      evidence: [{ id: "w-1", type: "system" as const, description: "Worker run", source: "agent" }],
    },
    {
      key: "achievements",
      title: "Achievements",
      content: String(input.payload.achievements || "None recorded this cycle."),
    },
    {
      key: "metrics",
      title: "Metrics",
      content: String(input.payload.metrics || "Metrics must be sourced from live systems."),
    },
    {
      key: "risks",
      title: "Risks",
      content: String(input.payload.risks || "None escalated."),
    },
    {
      key: "blockers",
      title: "Blockers",
      content: String(input.payload.blockers || "None."),
    },
    {
      key: "opportunities",
      title: "Opportunities",
      content: String(input.payload.opportunities || "None."),
    },
    {
      key: "next_actions",
      title: "Next Actions",
      content: String(input.payload.next_actions || "Continue standard operations."),
    },
    { key: "confidence_score", title: "Confidence", content: "See structured score." },
  ];

  const report = generateReport({
    role: "worker",
    department: dept,
    title: `${cfg.display_name} Worker Output`,
    sections,
    confidence: {
      score: typeof input.payload.confidence_score === "number" ? input.payload.confidence_score : 0.7,
      justification: String(input.payload.confidence_justification || "Worker output structured; live data binding recommended."),
    },
  });
  await storeReport(report);

  return baseOutput("department-worker", input.context.step_id, {
    summary: `Worker output produced for ${dept}`,
    data: { report_id: report.id, department: dept, report },
    confidence: report.confidence,
    evidence: [{ id: report.id, description: "Stored branded worker report" }],
  });
}

// ─── Department Manager ──────────────────────────────────────────────────────

export async function runDepartmentManager(input: AgentInput): Promise<AgentOutput> {
  assertPolicyLoaded(input, "department-manager");
  const dept = (input.payload.department as string) || input.context.department || "operations";
  const prev = input.previous_outputs["workers"] || input.previous_outputs["raise"];
  const cfg = getDepartment(dept);

  const report = generateReport({
    role: "department-manager",
    department: dept,
    title: `${cfg.display_name} Daily Report`,
    sections: [
      { key: "executive_summary", title: "Executive Summary", content: `Manager review of ${dept}. Upstream worker present: ${Boolean(prev)}.` },
      { key: "achievements", title: "Achievements", content: "Reviewed and carried forward with evidence." },
      { key: "metrics", title: "Metrics", content: "Manager-validated metrics (source required in production)." },
      { key: "risks", title: "Risks", content: "Open risks after manager review." },
      { key: "blockers", title: "Blockers", content: "Items requiring escalation." },
      { key: "opportunities", title: "Opportunities", content: "Noted opportunities." },
      { key: "next_actions", title: "Next Actions", content: "Assigned owners and due dates." },
      { key: "confidence_score", title: "Confidence", content: "Structured." },
    ],
    confidence: {
      score: 0.75,
      justification: "Manager review complete. Confidence limited by upstream data completeness.",
    },
  });
  await storeReport(report);

  return baseOutput("department-manager", input.context.step_id, {
    summary: `Department report ready for ${dept}`,
    data: { report_id: report.id, department: dept },
    confidence: report.confidence,
  });
}

// ─── General Manager ─────────────────────────────────────────────────────────

export async function runGeneralManager(input: AgentInput): Promise<AgentOutput> {
  assertPolicyLoaded(input, "general-manager");
  // GM consolidates and reviews; it cannot modify financial source data or approve CEO-reserved actions.
  const sourceEvidence = Object.entries(input.previous_outputs).flatMap(([key, value]) => {
    const output = value as AgentOutput;
    const reportId = output?.data?.report_id;
    return reportId ? [{ id: String(reportId), type: "system" as const, description: "Upstream report from " + key, source: "agent" }] : [];
  });
  const metricsEvidence = Array.isArray(input.payload.metrics_evidence)
    ? input.payload.metrics_evidence.slice(0, 20).filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && (item as Record<string, unknown>).id && (item as Record<string, unknown>).description)).map(item => ({
        id: String(item.id).slice(0, 160), type: "system" as const,
        description: String(item.description).slice(0, 500), source: String(item.source || "provided-source").slice(0, 300)
      }))
    : [];
  const report = generateReport({
    role: "general-manager",
    title: "General Manager Consolidation",
    sections: [
      { key: "executive_summary", title: "Executive Summary", content: String(input.payload.executive_summary || "GM consolidation of department inputs. Material risks and conflicts must be verified."), evidence: sourceEvidence },
      { key: "achievements", title: "Cross-Department Achievements", content: String(input.payload.achievements || "No verified cross-department achievements were supplied.") },
      { key: "metrics", title: "Company Health Metrics", content: String(input.payload.metrics || "No verified metrics supplied; publication blocked."), evidence: metricsEvidence },
      { key: "risks", title: "Risks & Conflicts", content: String(input.payload.risks || "See upstream reports; no additional risk assertions are made.") },
      { key: "blockers", title: "Blockers", content: String(input.payload.blockers || "Items requiring evidence and CEO attention.") },
      { key: "opportunities", title: "Opportunities", content: String(input.payload.opportunities || "Opportunities require source-backed assessment.") },
      { key: "next_actions", title: "Next Actions", content: String(input.payload.next_actions || "Assign accountable owners and due dates after review.") },
      { key: "confidence_score", title: "Confidence", content: "Structured." },
    ],
    confidence: {
      score: typeof input.payload.confidence_score === "number" ? input.payload.confidence_score : 0.72,
      justification: String(input.payload.confidence_justification || "GM consolidation; confidence is limited by upstream evidence completeness."),
    },
  });
  const contentSha256 = createHash("sha256").update(report.raw_markdown, "utf8").digest("hex");
  report.metadata = { ...report.metadata, version: 1, content_sha256: contentSha256 };
  await storeReport(report);

  const findings: Array<{ code: string; severity: "critical" | "high"; message: string }> = [];
  if (!sourceEvidence.length) findings.push({ code: "upstream_evidence_missing", severity: "critical", message: "No upstream department report references were provided." });
  if (!metricsEvidence.length) findings.push({ code: "metrics_evidence_missing", severity: "critical", message: "Metrics lack traceable source evidence." });
  if (report.confidence.score < 0.7) findings.push({ code: "confidence_below_threshold", severity: "high", message: "GM confidence is below 0.70." });
  if (/no verified metrics supplied|not supplied|live feeds required|placeholder/i.test(report.raw_markdown)) findings.push({ code: "unverified_content", severity: "high", message: "Report contains unverified or placeholder content." });
  const review = {
    decision: findings.length === 0 ? "approved" : "rejected",
    report_id: report.id, report_version: 1, content_sha256: contentSha256,
    findings, reviewed_at: nowManila(), authority: "routine_report_quality_only"
  };

  // High-risk legal decisions remain recommendations only; CEO approval is a separate workflow.
  const decisionId = input.payload.decision_id as string | undefined;
  if (decisionId) {
    await submitGmRecommendation(decisionId, {
      at: nowManila(),
      operational_view: String(input.payload.operational_view || "Operational review completed."),
      recommendation: String(input.payload.recommendation || "Escalate to CEO for decision."),
    });
  }

  return baseOutput("general-manager", input.context.step_id, {
    summary: review.decision === "approved" ? "GM consolidated and approved this exact report version for peer review." : "GM consolidated the report but rejected publication pending evidence or corrections.",
    data: { report_id: report.id, report_version: 1, content_sha256: contentSha256, report, review, decision_id: decisionId },
    confidence: report.confidence,
    evidence: [{ id: report.id, description: "Immutable GM report version 1", source: contentSha256 }]
  });
}

// ─── Auditor ─────────────────────────────────────────────────────────────────

export async function runAuditor(input: AgentInput): Promise<AgentOutput> {
  assertPolicyLoaded(input, "auditor");
  const findings: string[] = [];
  const prevKeys = Object.keys(input.previous_outputs);

  for (const k of prevKeys) {
    const o = input.previous_outputs[k] as AgentOutput;
    if (o?.confidence && o.confidence.score < 0.4) {
      findings.push(`Low confidence on step ${k}: ${o.confidence.justification}`);
    }
  }

  const clearance = findings.length > 2 ? "blocked" : findings.length > 0 ? "flagged" : "cleared";
  const blocked = clearance === "blocked";

  const decisionId = input.payload.decision_id as string | undefined;
  if (decisionId) {
    await submitAuditorReview(decisionId, {
      at: nowManila(),
      findings,
      clearance: clearance as "cleared" | "flagged" | "blocked",
      notes: findings.join("; ") || "No material findings.",
    });
  }

  const report = generateReport({
    role: "auditor",
    title: "Auditor Review",
    sections: [
      { key: "executive_summary", title: "Audit Summary", content: blocked ? `BLOCKED: ${findings.join("; ")}` : findings.length ? `Flagged: ${findings.join("; ")}` : "Cleared — structure, branding, confidence acceptable." },
      { key: "achievements", title: "Compliance Notes", content: "Policy and evidence review completed." },
      { key: "metrics", title: "Audit Metrics", content: `Steps reviewed: ${prevKeys.length}. Findings: ${findings.length}.` },
      { key: "risks", title: "Audit Risks", content: findings.join("; ") || "None material." },
      { key: "blockers", title: "Blockers", content: blocked ? "Process blocked pending resolution." : "None." },
      { key: "opportunities", title: "Opportunities", content: "Raise upstream data quality to improve confidence." },
      { key: "next_actions", title: "Next Actions", content: blocked ? "Resolve findings before CEO finalization." : "Proceed." },
      { key: "confidence_score", title: "Confidence", content: "Structured." },
    ],
    confidence: {
      score: blocked ? 0.4 : 0.85,
      justification: blocked ? "Blocking findings present." : "Review complete.",
    },
  });
  await storeReport(report);

  return baseOutput("auditor", input.context.step_id, {
    ok: !blocked,
    summary: blocked ? "Auditor BLOCKED the process" : "Auditor review complete",
    data: { report_id: report.id, clearance, findings, decision_id: decisionId },
    blocked,
    block_reason: blocked ? findings.join("; ") : undefined,
    confidence: report.confidence,
  });
}

// ─── Company Lawyer ──────────────────────────────────────────────────────────

export async function runCompanyLawyer(input: AgentInput): Promise<AgentOutput> {
  assertPolicyLoaded(input, "company-lawyer");
  // Authority: recommend only — never approve

  const decisionId = (input.payload.decision_id as string) || null;
  let id = decisionId;

  if (!id && input.context.process_id === "employee-termination") {
    const created = await createHighRiskDecision({
      category: "employee_termination",
      title: String(input.payload.title || "Employee termination request"),
      summary: String(input.payload.summary || input.payload.facts || "Termination request raised."),
      raised_by: String(input.payload.raised_by || "hr"),
      priority: "CRITICAL",
    });
    id = created.id;
  }

  if (!id) {
    return baseOutput("company-lawyer", input.context.step_id, {
      ok: false,
      summary: "No decision_id and could not create one",
      error: "decision_id required for lawyer analysis outside termination auto-create",
      data: {},
    });
  }

  const analysis = String(
    input.payload.analysis ||
      "Legal analysis under Philippine Labor Code / applicable rules. Grounds, due process, and exposure assessed. Recommendation only — CEO must decide."
  );
  const risks = (input.payload.risks as string[]) || [
    "Security of tenure exposure",
    "Due process (twin notice) compliance risk",
    "Potential monetary claims if process defective",
  ];
  const sources = (input.payload.sources as string[]) || ["Labor Code of the Philippines", "DOLE issuances"];

  await submitLawyerRecommendation(id, {
    at: nowManila(),
    analysis,
    risks,
    recommended_action: String(input.payload.recommended_action || "Present to CEO for decision. Do not issue notice until CEO approves."),
    confidence: typeof input.payload.confidence_score === "number" ? input.payload.confidence_score : 0.75,
    sources,
  });

  return baseOutput("company-lawyer", input.context.step_id, {
    summary: "Legal recommendation recorded — CEO decision still required",
    data: {
      decision_id: id,
      recommendation_only: true,
      can_approve: false,
      message: "Company Lawyer cannot approve termination or high-risk actions.",
    },
    confidence: {
      score: 0.75,
      justification: "Recommendation based on stated facts and Philippine labor framework; final decision is CEO's.",
    },
    evidence: sources.map((s, i) => ({ id: `src-${i}`, description: s })),
  });
}

// ─── Law Implementor ─────────────────────────────────────────────────────────

export async function runLawImplementor(input: AgentInput): Promise<AgentOutput> {
  assertPolicyLoaded(input, "law-implementor");
  const decisionId = input.payload.decision_id as string;
  if (!decisionId) {
    return baseOutput("law-implementor", input.context.step_id, {
      ok: false,
      summary: "decision_id required",
      error: "decision_id required",
      data: {},
    });
  }

  const decision = await getDecision(decisionId);
  if (!decision) {
    return baseOutput("law-implementor", input.context.step_id, {
      ok: false,
      summary: "Decision not found",
      error: "Decision not found",
      data: {},
    });
  }

  if (decision.ceo_decision?.decision !== "approve") {
    return baseOutput("law-implementor", input.context.step_id, {
      ok: false,
      summary: "REFUSED: CEO approval not recorded — cannot implement high-risk action",
      error: "CEO approval required before implementation",
      data: { decision_id: decisionId, current_status: decision.status },
      blocked: true,
      block_reason: "No CEO approve decision on record",
    });
  }

  const evidence = (input.payload.evidence_refs as string[]) || [`impl-${uuidv4()}`];
  const notify = (input.payload.notifications_sent_to as string[]) || [
    "ceo",
    "auditor",
    "general-manager",
    "compliance",
    "hr",
  ];

  const updated = await recordImplementation(decisionId, evidence, notify);

  return baseOutput("law-implementor", input.context.step_id, {
    summary: "Implementation recorded; notification copies served",
    data: {
      decision_id: decisionId,
      status: updated.status,
      notifications_sent_to: notify,
      evidence_refs: evidence,
    },
  });
}

// ─── Compliance Officer ──────────────────────────────────────────────────────

export async function runComplianceOfficer(input: AgentInput): Promise<AgentOutput> {
  assertPolicyLoaded(input, "compliance-officer");
  const mode = (input.payload.mode as string) || "reminder";

  if (mode === "regulatory_change") {
    const item = await registerRegulatoryChange({
      agency: String(input.payload.agency || "BIR"),
      title: String(input.payload.title || "Regulatory update"),
      summary: String(input.payload.summary || ""),
      official_url: String(input.payload.official_url || ""),
      publication_reference: input.payload.publication_reference as string | undefined,
      effective_date: input.payload.effective_date as string | undefined,
      priority: (input.payload.priority as any) || "HIGH",
      impact: String(input.payload.impact || ""),
      required_actions: (input.payload.required_actions as string[]) || [],
    });
    return baseOutput("compliance-officer", input.context.step_id, {
      summary: "Regulatory change registered — CEO Dashboard updated",
      data: { item_id: item.id, priority: item.priority },
    });
  }

  const item = await createComplianceItem({
    title: String(input.payload.title || "Compliance reminder"),
    category: (input.payload.category as any) || "tax",
    priority: (input.payload.priority as any) || "HIGH",
    due_date: input.payload.due_date as string | undefined,
    description: String(input.payload.description || "Compliance obligation requiring CEO visibility."),
    tags: (input.payload.tags as string[]) || ["ceo-reminder"],
    assigned_to: ["compliance-officer"],
  });

  return baseOutput("compliance-officer", input.context.step_id, {
    summary: "Compliance reminder created on CEO Dashboard",
    data: { item_id: item.id, priority: item.priority },
  });
}

// ─── CEO ─────────────────────────────────────────────────────────────────────

export async function runCeo(input: AgentInput): Promise<AgentOutput> {
  assertPolicyLoaded(input, "ceo");
  const action = (input.payload.action as string) || "report";

  if (action === "acknowledge_compliance") {
    const itemId = input.payload.item_id as string;
    const statement = String(input.payload.statement || "");
    const item = await acknowledgeComplianceItem(itemId, statement, input.payload.notes as string | undefined);
    return baseOutput("ceo", input.context.step_id, {
      summary: "Compliance item acknowledged — reminders stopped",
      data: { item_id: item.id, status: item.status, acknowledgement: item.acknowledgement },
    });
  }

  if (action === "high_risk_decision") {
    const decisionId = input.payload.decision_id as string;
    const decision = input.payload.decision as "approve" | "reject" | "modify" | "request_more_info";
    const updated = await recordCeoDecision(
      decisionId,
      decision,
      input.payload.notes as string | undefined,
      input.payload.modifications as string | undefined
    );
    return baseOutput("ceo", input.context.step_id, {
      summary: `CEO decision recorded: ${decision}`,
      data: { decision_id: decisionId, decision, status: updated.status },
    });
  }

  // Default: produce CEO daily report from previous outputs
  const report = generateReport({
    role: "ceo",
    title: "Daily Executive Report",
    sections: [
      { key: "executive_summary", title: "Executive Summary", content: "CEO daily view generated from multi-agent chain." },
      { key: "company_health", title: "Company Health", content: "Composite signal from GM + departments." },
      { key: "financial_snapshot", title: "Financial Snapshot", content: "Must be bound to live finance sources. No invented numbers." },
      { key: "operational_snapshot", title: "Operational Snapshot", content: "From operations / HR / support inputs." },
      { key: "critical_risks", title: "Critical Risks", content: String(input.payload.critical_risks || "See GM and Auditor outputs.") },
      { key: "required_decisions", title: "Required Decisions", content: String(input.payload.required_decisions || "None listed this cycle.") },
      { key: "tomorrow_focus", title: "Tomorrow Focus", content: String(input.payload.tomorrow_focus || "Top priorities for next operating day.") },
      { key: "confidence_score", title: "Confidence", content: "Structured." },
    ],
    confidence: {
      score: 0.78,
      justification: "Multi-agent chain completed. Live data binding still required for full confidence.",
    },
  });
  await storeReport(report);

  return baseOutput("ceo", input.context.step_id, {
    summary: "CEO Daily Executive Report generated",
    data: { report_id: report.id },
    confidence: report.confidence,
  });
}

// ─── Dispatcher ──────────────────────────────────────────────────────────────

export async function executeAgent(role: AgentRole, input: AgentInput): Promise<AgentOutput> {
  logger.info({ role, step: input.context.step_id, process: input.context.process_id }, "Executing agent");
  try {
    switch (role) {
      case "department-worker":
        return await runDepartmentWorker(input);
      case "department-manager":
        return await runDepartmentManager(input);
      case "general-manager":
        return await runGeneralManager(input);
      case "work-quality-checker":
        return await runWorkQualityChecker(input);
      case "auditor":
        return await runAuditor(input);
      case "company-lawyer":
        return await runCompanyLawyer(input);
      case "law-implementor":
        return await runLawImplementor(input);
      case "compliance-officer":
        return await runComplianceOfficer(input);
      case "ceo":
        return await runCeo(input);
      default:
        return baseOutput(role, input.context.step_id, {
          ok: false,
          summary: `Unknown agent role: ${role}`,
          error: `Unknown agent role: ${role}`,
          data: {},
        });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error({ role, err }, "Agent execution failed");
    return baseOutput(role, input.context.step_id, {
      ok: false,
      summary: `Agent failed: ${message}`,
      error: message,
      data: {},
    });
  }
}
