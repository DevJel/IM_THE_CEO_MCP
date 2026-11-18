import fs from "fs-extra";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import { formatInTimeZone } from "date-fns-tz";
import { ROOT } from "../lib/config.js";
import { logger } from "../lib/logger.js";
import type { ComplianceItem, CeoDashboardItem, PriorityTag } from "../types/compliance.js";

const COMPLIANCE_DIR = path.join(ROOT, "data/memory/compliance");
const ACK_DIR = path.join(ROOT, "data/memory/acknowledgements");

async function ensureDirs() {
  await fs.ensureDir(COMPLIANCE_DIR);
  await fs.ensureDir(ACK_DIR);
  await fs.ensureDir(path.join(COMPLIANCE_DIR, "items"));
}

function nowManila(): string {
  return formatInTimeZone(new Date(), "Asia/Manila", "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function todayManila(): string {
  return formatInTimeZone(new Date(), "Asia/Manila", "yyyy-MM-dd");
}

export async function createComplianceItem(
  partial: Omit<ComplianceItem, "id" | "created_at" | "updated_at" | "reminder_count" | "status"> & {
    status?: ComplianceItem["status"];
  }
): Promise<ComplianceItem> {
  await ensureDirs();
  const item: ComplianceItem = {
    ...partial,
    id: uuidv4(),
    created_at: nowManila(),
    updated_at: nowManila(),
    reminder_count: 0,
    status: partial.status || "open",
    tags: partial.tags || [],
  };

  const file = path.join(COMPLIANCE_DIR, "items", `${item.id}.json`);
  await fs.writeJson(file, item, { spaces: 2 });
  logger.info({ id: item.id, title: item.title, priority: item.priority }, "Compliance item created");
  return item;
}

export async function getComplianceItem(id: string): Promise<ComplianceItem | null> {
  await ensureDirs();
  const file = path.join(COMPLIANCE_DIR, "items", `${id}.json`);
  if (!(await fs.pathExists(file))) return null;
  return fs.readJson(file);
}

export async function listOpenComplianceItems(): Promise<ComplianceItem[]> {
  await ensureDirs();
  const dir = path.join(COMPLIANCE_DIR, "items");
  const files = await fs.readdir(dir);
  const items: ComplianceItem[] = [];
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    const item = await fs.readJson(path.join(dir, f));
    if (item.status === "open" || item.status === "overdue") {
      items.push(item);
    }
  }
  // Sort: CRITICAL > URGENT > HIGH > NORMAL, then due_date
  const order: Record<PriorityTag, number> = {
    CRITICAL: 0,
    URGENT: 1,
    HIGH: 2,
    NORMAL: 3,
    INFO: 4,
  };
  items.sort((a, b) => {
    const po = (order[a.priority] ?? 9) - (order[b.priority] ?? 9);
    if (po !== 0) return po;
    return (a.due_date || "9999").localeCompare(b.due_date || "9999");
  });
  return items;
}

export async function acknowledgeComplianceItem(
  itemId: string,
  statement: string,
  notes?: string
): Promise<ComplianceItem> {
  const item = await getComplianceItem(itemId);
  if (!item) throw new Error(`Compliance item not found: ${itemId}`);

  if (item.status === "acknowledged" || item.status === "completed") {
    return item; // already done
  }

  const normalized = statement.toLowerCase();
  const accepted =
    normalized.includes("i understand") ||
    normalized.includes("don't remind") ||
    normalized.includes("do not remind") ||
    normalized.includes("acknowledged") ||
    normalized.includes("understood");

  if (!accepted) {
    throw new Error(
      `Acknowledgement statement must clearly indicate understanding (e.g. "I understand, don't remind me again"). Received: "${statement}"`
    );
  }

  item.status = "acknowledged";
  item.acknowledgement = {
    by: "ceo",
    at: nowManila(),
    statement,
    notes,
  };
  item.updated_at = nowManila();

  const file = path.join(COMPLIANCE_DIR, "items", `${item.id}.json`);
  await fs.writeJson(file, item, { spaces: 2 });

  // Immutable ack log
  const ackFile = path.join(ACK_DIR, `${item.id}-${Date.now()}.json`);
  await fs.writeJson(
    ackFile,
    {
      item_id: item.id,
      title: item.title,
      acknowledgement: item.acknowledgement,
      priority_at_ack: item.priority,
    },
    { spaces: 2 }
  );

  logger.info({ itemId: item.id, statement }, "CEO acknowledged compliance item — reminders stop");
  return item;
}

export async function recordCeoCommand(
  itemId: string,
  command: string
): Promise<ComplianceItem> {
  const item = await getComplianceItem(itemId);
  if (!item) throw new Error(`Compliance item not found: ${itemId}`);

  if (!item.ceo_commands) item.ceo_commands = [];
  item.ceo_commands.push({
    at: nowManila(),
    command,
    status: "pending",
  });
  item.updated_at = nowManila();

  const file = path.join(COMPLIANCE_DIR, "items", `${item.id}.json`);
  await fs.writeJson(file, item, { spaces: 2 });
  return item;
}

export async function bumpReminder(itemId: string): Promise<ComplianceItem | null> {
  const item = await getComplianceItem(itemId);
  if (!item || item.status !== "open") return null;

  item.reminder_count += 1;
  item.last_reminded_at = nowManila();
  item.updated_at = nowManila();

  // Auto-upgrade priority if very close or overdue
  if (item.due_date) {
    const today = todayManila();
    if (item.due_date < today) {
      item.status = "overdue";
      item.priority = "CRITICAL";
    } else if (item.due_date === today || item.due_date === nextDays(1)) {
      item.priority = "CRITICAL";
    } else if (item.due_date <= nextDays(3)) {
      if (item.priority !== "CRITICAL") item.priority = "URGENT";
    }
  }

  const file = path.join(COMPLIANCE_DIR, "items", `${item.id}.json`);
  await fs.writeJson(file, item, { spaces: 2 });
  return item;
}

function nextDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return formatInTimeZone(d, "Asia/Manila", "yyyy-MM-dd");
}

/** Build the CEO Dashboard view (data only — UI is separate repo) */
export async function getCeoDashboard(): Promise<{
  generated_at: string;
  open_count: number;
  critical_count: number;
  urgent_count: number;
  pending_legal_decisions_count: number;
  items: CeoDashboardItem[];
}> {
  const open = await listOpenComplianceItems();
  const items: CeoDashboardItem[] = open.map((c) => ({
    id: c.id,
    type: "compliance_reminder",
    priority: c.priority,
    title: c.title,
    summary: c.description,
    requires_acknowledgement: true,
    acknowledged: false,
    due_date: c.due_date,
    created_at: c.created_at,
    link_to: `compliance/items/${c.id}`,
    raw: c,
  }));

  // Merge pending high-risk legal decisions so CEO has one dashboard view
  try {
    const { listPendingCeoDecisions } = await import("../legal/decision-engine.js");
    const legal = await listPendingCeoDecisions();
    for (const d of legal) {
      items.push({
        id: d.id,
        type: "decision",
        priority: d.priority || "CRITICAL",
        title: `[LEGAL DECISION] ${d.title}`,
        summary: d.summary,
        requires_acknowledgement: false,
        acknowledged: false,
        created_at: d.created_at,
        link_to: `legal-decisions/${d.id}`,
        raw: d as any,
      });
    }
  } catch (err) {
    logger.warn({ err }, "Could not load pending legal decisions into CEO dashboard");
  }

  // Re-sort by priority
  const order: Record<string, number> = { CRITICAL: 0, URGENT: 1, HIGH: 2, NORMAL: 3, INFO: 4 };
  items.sort((a, b) => (order[a.priority] ?? 9) - (order[b.priority] ?? 9));

  return {
    generated_at: nowManila(),
    open_count: items.length,
    critical_count: items.filter((i) => i.priority === "CRITICAL").length,
    urgent_count: items.filter((i) => i.priority === "URGENT").length,
    pending_legal_decisions_count: items.filter((i) => i.type === "decision").length,
    items,
  };
}

/** Seed a realistic example (Tax Compliance Report 7 days before) for production testing */
export async function seedExampleTaxReminder(): Promise<ComplianceItem> {
  const due = nextDays(7);
  return createComplianceItem({
    title: "Tax Compliance Report — Quarterly / Withholding (Due in 7 days)",
    category: "tax",
    priority: "HIGH",
    due_date: due,
    description:
      "Compliance Team (tax-compliance-specialist) has prepared the Tax Compliance Report. " +
      "Remittance and filing window opens soon. Review figures, approve payment instruction if required, " +
      "and acknowledge so daily reminders can stop. Evidence attached in source systems.",
    evidence: [
      {
        id: "tax-prep-001",
        description: "Preliminary computation and source extracts prepared by Compliance",
        source: "compliance/tax",
      },
    ],
    assigned_to: ["tax-compliance-specialist", "finance-manager"],
    tags: ["tax", "bir", "ceo-reminder", "pre-deadline"],
  });
}


// ─── Trusted Source Validation & Regulatory Change ───────────────────────────

export interface RegulatoryChangeInput {
  agency: string;
  title: string;
  summary: string;
  official_url: string;
  publication_reference?: string; // e.g. RR 12-2026, RMC 45-2026
  effective_date?: string;
  priority?: PriorityTag;
  impact: string;
  required_actions: string[];
}

function isTrustedDomain(url: string): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    const trusted = [
      "bir.gov.ph",
      "sss.gov.ph",
      "philhealth.gov.ph",
      "pagibigfund.gov.ph",
      "sec.gov.ph",
      "dole.gov.ph",
      "privacy.gov.ph",
    ];
    return trusted.some((d) => host === d || host.endsWith("." + d));
  } catch {
    return false;
  }
}

/**
 * Register a material regulatory / official-source update.
 * ALWAYS creates a CEO-visible item. Only trusted .gov.ph domains accepted.
 */
export async function registerRegulatoryChange(
  input: RegulatoryChangeInput
): Promise<ComplianceItem> {
  if (!isTrustedDomain(input.official_url)) {
    throw new Error(
      `REFUSED: official_url must be from a trusted government domain (bir.gov.ph, sss.gov.ph, philhealth.gov.ph, pagibigfund.gov.ph, sec.gov.ph, dole.gov.ph, privacy.gov.ph). Received: ${input.official_url}`
    );
  }

  const priority: PriorityTag = input.priority || "HIGH";

  const item = await createComplianceItem({
    title: `[REGULATORY CHANGE] ${input.agency}: ${input.title}`,
    category: "other",
    priority,
    description:
      `${input.summary}\n\n` +
      `Impact: ${input.impact}\n` +
      `Required actions:\n${input.required_actions.map((a) => `- ${a}`).join("\n")}\n\n` +
      `Official source (trusted): ${input.official_url}` +
      (input.publication_reference ? `\nReference: ${input.publication_reference}` : "") +
      (input.effective_date ? `\nEffective: ${input.effective_date}` : ""),
    evidence: [
      {
        id: `src-${Date.now()}`,
        description: `Official publication from ${input.agency}`,
        source: input.official_url,
      },
    ],
    assigned_to: ["compliance-officer", "compliance-manager"],
    tags: [
      "REGULATORY-CHANGE",
      "ceo-must-know",
      input.agency.toLowerCase(),
      priority.toLowerCase(),
    ],
    due_date: input.effective_date,
  });

  // Also write a permanent change log entry
  const changeDir = path.join(ROOT, "data/memory/compliance/changes");
  await fs.ensureDir(changeDir);
  await fs.writeJson(
    path.join(changeDir, `${item.id}.json`),
    {
      ...input,
      compliance_item_id: item.id,
      registered_at: nowManila(),
      trusted_domain_validated: true,
    },
    { spaces: 2 }
  );

  logger.info(
    { itemId: item.id, agency: input.agency, url: input.official_url },
    "Regulatory change registered — CEO Dashboard updated"
  );
  return item;
}

/**
 * Daily job: for every still-open compliance / regulatory item,
 * bump reminder count so CEO Dashboard keeps showing it until acknowledged.
 */
export async function runDailyComplianceReminders(): Promise<{
  reminded: number;
  items: string[];
}> {
  const open = await listOpenComplianceItems();
  const reminded: string[] = [];
  for (const item of open) {
    const updated = await bumpReminder(item.id);
    if (updated) reminded.push(updated.id);
  }
  logger.info({ count: reminded.length }, "Daily compliance reminders processed");
  return { reminded: reminded.length, items: reminded };
}

export { isTrustedDomain };
