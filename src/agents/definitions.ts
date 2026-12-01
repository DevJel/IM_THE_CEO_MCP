/**
 * Agent definitions — who does what, authority boundaries.
 * Cloudflare Workers / AI agents should treat these as the contract.
 */

import type { AgentRole, ProcessDefinition } from "../types/agents.js";

export interface AgentDefinition {
  role: AgentRole;
  display_name: string;
  authority: {
    can_approve_high_risk: boolean;
    can_implement_high_risk: boolean;
    can_modify_financials: boolean;
    can_block_process: boolean;
  };
  must_load_policy_stack: boolean;
  description: string;
  never: string[];
  always: string[];
}

export const AGENTS: Record<AgentRole, AgentDefinition> = {
  "department-worker": {
    role: "department-worker",
    display_name: "Department Worker",
    authority: {
      can_approve_high_risk: false,
      can_implement_high_risk: false,
      can_modify_financials: false,
      can_block_process: false,
    },
    must_load_policy_stack: true,
    description: "Produces domain output with evidence. Never invents numbers.",
    never: ["invent values", "guess figures", "approve spend above limit"],
    always: ["provide evidence", "include confidence", "follow department instructions"],
  },
  "department-manager": {
    role: "department-manager",
    display_name: "Department Manager",
    authority: {
      can_approve_high_risk: false,
      can_implement_high_risk: false,
      can_modify_financials: true, // own dept only
      can_block_process: false,
    },
    must_load_policy_stack: true,
    description: "Reviews worker outputs, scores, consolidates department report.",
    never: ["skip evidence requirements", "submit unbranded reports"],
    always: ["apply report standard", "attach confidence", "escalate material risk"],
  },
  "compliance-officer": {
    role: "compliance-officer",
    display_name: "Compliance Officer",
    authority: {
      can_approve_high_risk: false,
      can_implement_high_risk: false,
      can_modify_financials: false,
      can_block_process: false,
    },
    must_load_policy_stack: true,
    description: "Owns calendar, deadlines, regulatory change registration, CEO reminders.",
    never: ["use non-trusted sources", "let known deadlines pass silently"],
    always: ["use only trusted .gov.ph domains", "tag priority", "surface to CEO"],
  },
  "company-lawyer": {
    role: "company-lawyer",
    display_name: "Company Lawyer",
    authority: {
      can_approve_high_risk: false,
      can_implement_high_risk: false,
      can_modify_financials: false,
      can_block_process: false,
    },
    must_load_policy_stack: true,
    description: "Legal analysis and recommendation only. Never approves termination.",
    never: ["approve termination", "implement high-risk actions", "rely on non-official sources"],
    always: ["cite sources", "state risks", "recommend only"],
  },
  "law-implementor": {
    role: "law-implementor",
    display_name: "Law Implementor",
    authority: {
      can_approve_high_risk: false,
      can_implement_high_risk: false, // only after CEO record
      can_modify_financials: false,
      can_block_process: false,
    },
    must_load_policy_stack: true,
    description: "Executes only after CEO approval (high-risk) or low-risk path. Produces evidence + notifications.",
    never: ["implement high-risk without CEO approval record"],
    always: ["check CEO decision exists", "file evidence", "notify CEO/Auditor/GM"],
  },
  auditor: {
    role: "auditor",
    display_name: "Auditor",
    authority: {
      can_approve_high_risk: false,
      can_implement_high_risk: false,
      can_modify_financials: false,
      can_block_process: true,
    },
    must_load_policy_stack: true,
    description: "Reviews facts, evidence, consistency, policy, confidence. Can block.",
    never: ["approve spend", "approve termination", "modify operational data"],
    always: ["report discrepancies", "enforce confidence", "flag unsupported claims"],
  },
  "general-manager": {
    role: "general-manager",
    display_name: "General Manager",
    authority: {
      can_approve_high_risk: false,
      can_implement_high_risk: false,
      can_modify_financials: false, // HARD RULE
      can_block_process: false,
    },
    must_load_policy_stack: true,
    description: "Consolidates, identifies risks/conflicts, recommends to CEO. Never modifies financial source data.",
    never: ["modify financial source data", "approve high-risk legal actions"],
    always: ["consolidate clearly", "escalate material items", "prepare CEO summary"],
  },
  "work-quality-checker": {
    role: "work-quality-checker",
    display_name: "Work Quality Checker",
    authority: {
      can_approve_high_risk: false,
      can_implement_high_risk: false,
      can_modify_financials: false,
      can_block_process: true,
    },
    must_load_policy_stack: true,
    description: "Independently verifies the exact report version and content hash, evidence, required sections, consistency, confidence and quality criteria. Certifies report quality only; it cannot approve business decisions or alter source data.",
    never: ["inherit the GM decision without independent checks", "change the report under review", "approve financial, legal, employment or security actions", "certify missing evidence"],
    always: ["recompute the content hash", "review the immutable artifact independently", "record findings and evidence", "block publication on mismatch or missing required evidence"],
  },
  ceo: {
    role: "ceo",
    display_name: "Chief Executive Officer",
    authority: {
      can_approve_high_risk: true,
      can_implement_high_risk: false,
      can_modify_financials: false,
      can_block_process: true,
    },
    must_load_policy_stack: true,
    description: "Final decision on high-risk and material matters. Acknowledges compliance items.",
    never: ["be bypassed on high-risk decisions"],
    always: ["record decisions explicitly", "acknowledge compliance items when understood"],
  },
};

/** Process definitions — exact multi-agent pipelines */
export const PROCESSES: Record<string, ProcessDefinition> = {
  "daily-report": {
    id: "daily-report",
    name: "Mandatory Daily Report",
    description: "End-of-day chain: workers → managers → GM peer review → independent WQC → Auditor → CEO report",
    mandatory: true,
    steps: [
      { id: "workers", agent: "department-worker", name: "Department Workers", description: "Domain outputs with evidence", required: true, can_block: false },
      { id: "managers", agent: "department-manager", name: "Department Manager Review", description: "Review, score, department report", required: true, can_block: false },
      { id: "gm", agent: "general-manager", name: "GM Consolidation and Review", description: "Create immutable report version and record GM review decision/hash", required: true, can_block: false },
      { id: "work_quality_checker", agent: "work-quality-checker", name: "Independent Work Quality Review", description: "Recompute hash and independently verify evidence, sections, consistency and confidence", required: true, can_block: false },
      { id: "auditor", agent: "auditor", name: "Auditor Review", description: "Facts, evidence, policy, confidence", required: true, can_block: true },
      { id: "ceo_report", agent: "ceo", name: "CEO Report Generation", description: "Daily Executive Report", required: true, can_block: false },
    ],
  },
  "employee-termination": {
    id: "employee-termination",
    name: "Employee Termination (High-Risk)",
    description: "Mandatory CEO decision. Lawyer + Auditor + GM recommend only.",
    mandatory: true,
    steps: [
      { id: "raise", agent: "department-worker", name: "Raise Request", description: "HR/Manager raises with facts", required: true, can_block: false },
      { id: "lawyer", agent: "company-lawyer", name: "Legal Analysis", description: "Recommendation + risks + sources", required: true, can_block: false },
      { id: "auditor", agent: "auditor", name: "Auditor Review", description: "Facts, evidence, policy", required: true, can_block: true },
      { id: "gm", agent: "general-manager", name: "GM Recommendation", description: "Operational view + escalate to CEO", required: true, can_block: false },
      { id: "ceo", agent: "ceo", name: "CEO Decision", description: "Approve / reject / modify / request more info", required: true, can_block: true, wait_for_external: true },
      { id: "implement", agent: "law-implementor", name: "Implementation", description: "Execute only if CEO approved + notify", required: true, can_block: false, condition: "ceo_approved" },
    ],
  },
  "high-risk-legal": {
    id: "high-risk-legal",
    name: "High-Risk Legal Decision",
    description: "Same chain as termination for other material legal matters",
    mandatory: true,
    steps: [
      { id: "raise", agent: "department-worker", name: "Raise Matter", description: "Facts and requested action", required: true, can_block: false },
      { id: "lawyer", agent: "company-lawyer", name: "Legal Analysis", description: "Recommendation only", required: true, can_block: false },
      { id: "auditor", agent: "auditor", name: "Auditor Review", description: "Can block", required: true, can_block: true },
      { id: "gm", agent: "general-manager", name: "GM Recommendation", description: "Escalate to CEO", required: true, can_block: false },
      { id: "ceo", agent: "ceo", name: "CEO Decision", description: "Final authority", required: true, can_block: true, wait_for_external: true },
      { id: "implement", agent: "law-implementor", name: "Implementation", description: "Only after CEO approve", required: true, can_block: false, condition: "ceo_approved" },
    ],
  },
  "compliance-reminder": {
    id: "compliance-reminder",
    name: "Compliance Reminder Lifecycle",
    description: "Create → daily remind → CEO acknowledge → stop",
    mandatory: true,
    steps: [
      { id: "create", agent: "compliance-officer", name: "Create Reminder", description: "Deadline item with priority tag", required: true, can_block: false },
      { id: "ceo_ack", agent: "ceo", name: "CEO Acknowledgement", description: "I understand, don't remind me again", required: true, can_block: false, wait_for_external: true },
    ],
  },
  "regulatory-change": {
    id: "regulatory-change",
    name: "Regulatory Change Notification",
    description: "Trusted source only → CEO Dashboard → acknowledge",
    mandatory: true,
    steps: [
      { id: "register", agent: "compliance-officer", name: "Register Change", description: "Official URL + impact + actions", required: true, can_block: false },
      { id: "ceo_ack", agent: "ceo", name: "CEO Acknowledgement", description: "Must be informed same day", required: true, can_block: false, wait_for_external: true },
    ],
  },
};
