import fs from "fs-extra";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import { formatInTimeZone } from "date-fns-tz";
import { ROOT } from "../lib/config.js";
import { logger } from "../lib/logger.js";
import type { HighRiskDecision, DecisionStatus } from "../types/legal.js";

const DIR = path.join(ROOT, "data/memory/legal-decisions");

async function ensure() {
  await fs.ensureDir(DIR);
}

function now() {
  return formatInTimeZone(new Date(), "Asia/Manila", "yyyy-MM-dd'T'HH:mm:ssXXX");
}

export async function createHighRiskDecision(input: {
  category: HighRiskDecision["category"];
  title: string;
  summary: string;
  raised_by: string;
  priority?: HighRiskDecision["priority"];
}): Promise<HighRiskDecision> {
  await ensure();
  const d: HighRiskDecision = {
    id: uuidv4(),
    category: input.category,
    title: input.title,
    summary: input.summary,
    status: "pending_analysis",
    raised_by: input.raised_by,
    created_at: now(),
    updated_at: now(),
    priority: input.priority || "CRITICAL",
  };
  await fs.writeJson(path.join(DIR, `${d.id}.json`), d, { spaces: 2 });
  logger.info({ id: d.id, category: d.category }, "High-risk decision created — CEO path required");
  return d;
}

export async function getDecision(id: string): Promise<HighRiskDecision | null> {
  await ensure();
  const f = path.join(DIR, `${id}.json`);
  if (!(await fs.pathExists(f))) return null;
  return fs.readJson(f);
}

export async function saveDecision(d: HighRiskDecision) {
  d.updated_at = now();
  await fs.writeJson(path.join(DIR, `${d.id}.json`), d, { spaces: 2 });
}

export async function submitLawyerRecommendation(
  id: string,
  payload: NonNullable<HighRiskDecision["company_lawyer_recommendation"]>
): Promise<HighRiskDecision> {
  const d = await getDecision(id);
  if (!d) throw new Error("Decision not found");
  d.company_lawyer_recommendation = { ...payload, at: now() };
  d.status = "pending_auditor";
  await saveDecision(d);
  return d;
}

export async function submitAuditorReview(
  id: string,
  payload: NonNullable<HighRiskDecision["auditor_review"]>
): Promise<HighRiskDecision> {
  const d = await getDecision(id);
  if (!d) throw new Error("Decision not found");
  d.auditor_review = { ...payload, at: now() };
  d.status = payload.clearance === "blocked" ? "pending_auditor" : "pending_gm";
  await saveDecision(d);
  return d;
}

export async function submitGmRecommendation(
  id: string,
  payload: NonNullable<HighRiskDecision["gm_recommendation"]>
): Promise<HighRiskDecision> {
  const d = await getDecision(id);
  if (!d) throw new Error("Decision not found");
  d.gm_recommendation = { ...payload, at: now() };
  d.status = "pending_ceo";
  await saveDecision(d);
  return d;
}

export async function recordCeoDecision(
  id: string,
  decision: "approve" | "reject" | "modify" | "request_more_info",
  notes?: string,
  modifications?: string
): Promise<HighRiskDecision> {
  const d = await getDecision(id);
  if (!d) throw new Error("Decision not found");
  if (d.status !== "pending_ceo") {
    throw new Error(`Decision is not awaiting CEO (current: ${d.status})`);
  }
  d.ceo_decision = { at: now(), decision, notes, modifications };
  d.status = decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "pending_analysis";
  await saveDecision(d);
  logger.info({ id, decision }, "CEO decision recorded on high-risk matter");
  return d;
}

export async function recordImplementation(
  id: string,
  evidence_refs: string[],
  notifications_sent_to: string[]
): Promise<HighRiskDecision> {
  const d = await getDecision(id);
  if (!d) throw new Error("Decision not found");
  if (d.status !== "approved" || d.ceo_decision?.decision !== "approve") {
    throw new Error("Cannot implement: CEO approval not recorded");
  }
  d.implementation = {
    at: now(),
    by: "law-implementor",
    evidence_refs,
    notifications_sent_to,
  };
  d.status = "implemented";
  await saveDecision(d);
  return d;
}

export async function listPendingCeoDecisions(): Promise<HighRiskDecision[]> {
  await ensure();
  const files = await fs.readdir(DIR);
  const out: HighRiskDecision[] = [];
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    const d = await fs.readJson(path.join(DIR, f));
    if (d.status === "pending_ceo") out.push(d);
  }
  return out;
}
