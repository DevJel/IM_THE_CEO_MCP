#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import dotenv from "dotenv";
import {
  getBranding,
  getOrgChart,
  getReportingChain,
  getReportStandard,
  getDepartment,
  getDepartmentCharter,
  getDepartmentWorkers,
  getDepartmentInstructions,
  getExecutiveMission,
  getWorkflow,
  getApprovalMatrix,
  getToolsRegistry,
  getSkill,
  listDepartments,
  ROOT,
} from "../lib/config.js";
import { generateReport } from "../skills/generate-report.js";
import { executeDailyReportWorkflow } from "../workflows/daily-report.js";
import {
  getCeoDashboard,
  listOpenComplianceItems,
  acknowledgeComplianceItem,
  createComplianceItem,
  recordCeoCommand,
  seedExampleTaxReminder,
  getComplianceItem,
} from "../compliance/engine.js";
import {
  startProcess,
  continueProcess,
  resumeWithExternalAction,
  getProcessStatus,
  listProcessDefinitions,
  listAgentDefinitions,
} from "../orchestrator/runner.js";
import { logger } from "../lib/logger.js";
import fs from "fs-extra";
import path from "path";

dotenv.config();

const server = new Server(
  {
    name: "im-the-ceo-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      resources: {},
      tools: {},
    },
  }
);

// ─── Resources ───────────────────────────────────────────────────────────────

server.setRequestHandler(ListResourcesRequestSchema, async () => {
  const departments = listDepartments();
  const resources = [
    { uri: "mcp://branding/company", name: "Company Branding", mimeType: "application/yaml" },
    { uri: "mcp://organization/org-chart", name: "Organization Chart", mimeType: "application/yaml" },
    { uri: "mcp://organization/reporting-chain", name: "Reporting & Authority Chain", mimeType: "application/yaml" },
    { uri: "mcp://organization/department-authority", name: "Department Authority and Controls", mimeType: "application/yaml" },
    { uri: "mcp://report/global-standard", name: "Global Report Standard", mimeType: "application/yaml" },
    { uri: "mcp://report/ceo-daily", name: "CEO Daily Report Schema", mimeType: "application/yaml" },
    { uri: "mcp://workflow/daily-report", name: "Daily Report Workflow", mimeType: "application/yaml" },
    { uri: "mcp://approvals/matrix", name: "Approval Matrix", mimeType: "application/yaml" },
    { uri: "mcp://tools/registry", name: "Tool Registry", mimeType: "application/yaml" },
    { uri: "mcp://skill/generate-report", name: "Generate Report Skill", mimeType: "application/yaml" },
    { uri: "mcp://executive/ceo", name: "CEO Mission", mimeType: "application/yaml" },
    { uri: "mcp://executive/general-manager", name: "General Manager Mission", mimeType: "application/yaml" },
    { uri: "mcp://executive/auditor", name: "Auditor Mission", mimeType: "application/yaml" },
    { uri: "mcp://memory/company", name: "Company Memory Root", mimeType: "text/plain" },
    { uri: "mcp://compliance/policies", name: "Compliance Policies Root", mimeType: "text/plain" },
    { uri: "mcp://compliance/calendar", name: "Compliance Recurring Calendar", mimeType: "application/yaml" },
    { uri: "mcp://ceo/dashboard", name: "CEO Dashboard (data)", mimeType: "application/json" },
  ];

  for (const d of departments) {
    resources.push({
      uri: `mcp://department/${d}`,
      name: `Department: ${d}`,
      mimeType: "application/yaml",
    });
    resources.push({
      uri: `mcp://department/${d}/charter`,
      name: `Charter: ${d}`,
      mimeType: "application/yaml",
    });
    resources.push({
      uri: `mcp://department/${d}/instructions`,
      name: `Instructions: ${d}`,
      mimeType: "text/markdown",
    });
  }

  return { resources };
});

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const uri = request.params.uri;

  try {
    if (uri === "mcp://branding/company") {
      return {
        contents: [{ uri, mimeType: "application/json", text: JSON.stringify(getBranding(), null, 2) }],
      };
    }
    if (uri === "mcp://organization/org-chart") {
      return {
        contents: [{ uri, mimeType: "application/json", text: JSON.stringify(getOrgChart(), null, 2) }],
      };
    }
    if (uri === "mcp://organization/department-authority") {
      const data = fs.readFileSync(path.join(ROOT, "organization/department-authority.yaml"), "utf8");
      return { contents: [{ uri, mimeType: "application/yaml", text: data }] };
    }
    if (uri === "mcp://organization/reporting-chain") {
      return {
        contents: [{ uri, mimeType: "application/json", text: JSON.stringify(getReportingChain(), null, 2) }],
      };
    }
    if (uri === "mcp://report/global-standard") {
      return {
        contents: [{ uri, mimeType: "application/json", text: JSON.stringify(getReportStandard(), null, 2) }],
      };
    }
    if (uri === "mcp://report/ceo-daily") {
      const data = fs.readFileSync(path.join(ROOT, "reports/ceo-daily-report.yaml"), "utf8");
      return { contents: [{ uri, mimeType: "application/yaml", text: data }] };
    }
    if (uri === "mcp://workflow/daily-report") {
      return {
        contents: [{ uri, mimeType: "application/json", text: JSON.stringify(getWorkflow("daily-report"), null, 2) }],
      };
    }
    if (uri === "mcp://approvals/matrix") {
      return {
        contents: [{ uri, mimeType: "application/json", text: JSON.stringify(getApprovalMatrix(), null, 2) }],
      };
    }
    if (uri === "mcp://tools/registry") {
      return {
        contents: [{ uri, mimeType: "application/json", text: JSON.stringify(getToolsRegistry(), null, 2) }],
      };
    }
    if (uri === "mcp://skill/generate-report") {
      return {
        contents: [{ uri, mimeType: "application/json", text: JSON.stringify(getSkill("generate-report"), null, 2) }],
      };
    }
    if (uri.startsWith("mcp://executive/")) {
      const role = uri.replace("mcp://executive/", "");
      return {
        contents: [{ uri, mimeType: "application/json", text: JSON.stringify(getExecutiveMission(role), null, 2) }],
      };
    }
    if (uri.startsWith("mcp://department/") && uri.endsWith("/charter")) {
      const dept = uri.replace("mcp://department/", "").replace("/charter", "");
      return { contents: [{ uri, mimeType: "application/json", text: JSON.stringify(getDepartmentCharter(dept), null, 2) }] };
    }
    if (uri.startsWith("mcp://department/") && uri.endsWith("/instructions")) {
      const dept = uri.replace("mcp://department/", "").replace("/instructions", "");
      const text = getDepartmentInstructions(dept);
      return { contents: [{ uri, mimeType: "text/markdown", text }] };
    }
    if (uri.startsWith("mcp://department/")) {
      const dept = uri.replace("mcp://department/", "");
      return {
        contents: [{ uri, mimeType: "application/json", text: JSON.stringify(getDepartment(dept), null, 2) }],
      };
    }
    if (uri === "mcp://memory/company") {
      return {
        contents: [{ uri, mimeType: "text/plain", text: "Memory root: data/memory/ (reports, daily, approvals, incidents, compliance, acknowledgements)" }],
      };
    }
    if (uri === "mcp://compliance/policies") {
      return {
        contents: [{
          uri,
          mimeType: "text/plain",
          text: "Available: opc-corporate, labor-law, tax-compliance, employee-benefits, licenses-permits under compliance/policies/",
        }],
      };
    }
    if (uri === "mcp://compliance/calendar") {
      const data = fs.readFileSync(path.join(ROOT, "compliance/calendar/recurring-deadlines.yaml"), "utf8");
      return { contents: [{ uri, mimeType: "application/yaml", text: data }] };
    }
    if (uri === "mcp://ceo/dashboard") {
      const dash = await getCeoDashboard();
      return {
        contents: [{ uri, mimeType: "application/json", text: JSON.stringify(dash, null, 2) }],
      };
    }

    throw new Error(`Unknown resource: ${uri}`);
  } catch (err) {
    logger.error({ uri, err }, "Resource read failed");
    throw err;
  }
});

// ─── Tools ───────────────────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "generate_branded_report",
        description:
          "Generate a fully branded, standards-compliant report following the global report standard. Mandatory sections and confidence score required.",
        inputSchema: {
          type: "object",
          properties: {
            role: {
              type: "string",
              enum: ["worker", "department-manager", "general-manager", "auditor", "ceo"],
              description: "Role producing the report",
            },
            department: { type: "string", description: "Department key if applicable" },
            title: { type: "string" },
            sections: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  key: { type: "string" },
                  title: { type: "string" },
                  content: { type: "string" },
                  evidence: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "string" },
                        type: { type: "string" },
                        description: { type: "string" },
                        source: { type: "string" },
                      },
                      required: ["id", "type", "description"],
                    },
                  },
                },
                required: ["key", "title", "content"],
              },
            },
            confidence_score: { type: "number", minimum: 0, maximum: 1 },
            confidence_justification: { type: "string" },
          },
          required: ["role", "sections", "confidence_score", "confidence_justification"],
        },
      },
      {
        name: "run_daily_report_workflow",
        description:
          "Execute the mandatory end-of-day IM THE CEO MCP daily report workflow (workers → managers → GM → Auditor → CEO). Produces branded reports and stores them in memory.",
        inputSchema: {
          type: "object",
          properties: {
            force: { type: "boolean", description: "Force run even outside schedule window" },
          },
        },
      },
      {
        name: "get_company_policy_stack",
        description:
          "Return the Golden Rule stack that every worker must load before acting: company branding, report standard, signatures, authority, and department instructions.",
        inputSchema: {
          type: "object",
          properties: {
            department: { type: "string", description: "Optional department to include specific instructions" },
            role: { type: "string" },
          },
        },
      },
      {
        name: "check_approval_required",
        description: "Given an amount (in company currency), return the required approval action and roles.",
        inputSchema: {
          type: "object",
          properties: {
            amount: { type: "number" },
            currency: { type: "string", default: "PHP" },
          },
          required: ["amount"],
        },
      },
      {
        name: "get_ceo_dashboard",
        description:
          "Return the CEO-only Dashboard data: all open compliance reminders, regulatory changes, priority-tagged items that require review or acknowledgement. UI is hosted separately; this is the data contract.",
        inputSchema: { type: "object", properties: {} },
      },
      {
        name: "acknowledge_compliance_item",
        description:
          "CEO acknowledges a compliance or regulatory item. Statement must indicate understanding (e.g. \"I understand, don't remind me again\"). Stops further automated daily reminders for that item. Logged immutably for Auditor/GM.",
        inputSchema: {
          type: "object",
          properties: {
            item_id: { type: "string" },
            statement: { type: "string", description: "Must contain clear understanding language" },
            notes: { type: "string" },
          },
          required: ["item_id", "statement"],
        },
      },
      {
        name: "register_regulatory_change",
        description:
          "Register a material update from an official government source (BIR, SSS, PhilHealth, Pag-IBIG, SEC, DOLE, NPC). ONLY trusted .gov.ph domains accepted. Automatically creates a HIGH/CRITICAL CEO Dashboard item with daily reminders until acknowledged.",
        inputSchema: {
          type: "object",
          properties: {
            agency: { type: "string", description: "BIR | SSS | PhilHealth | Pag-IBIG | SEC | DOLE | NPC" },
            title: { type: "string" },
            summary: { type: "string" },
            official_url: { type: "string", description: "Must be a trusted .gov.ph URL" },
            publication_reference: { type: "string" },
            effective_date: { type: "string", description: "YYYY-MM-DD" },
            priority: { type: "string", enum: ["CRITICAL", "URGENT", "HIGH", "NORMAL"] },
            impact: { type: "string" },
            required_actions: { type: "array", items: { type: "string" } },
          },
          required: ["agency", "title", "summary", "official_url", "impact", "required_actions"],
        },
      },
      {
        name: "create_compliance_reminder",
        description:
          "Compliance Team creates a deadline/obligation reminder for the CEO (licenses, taxes, benefits). Appears on CEO Dashboard with priority tag and daily reminders until acknowledged.",
        inputSchema: {
          type: "object",
          properties: {
            title: { type: "string" },
            category: { type: "string", enum: ["tax", "labor", "employee-benefits", "licenses", "corporate", "other"] },
            priority: { type: "string", enum: ["CRITICAL", "URGENT", "HIGH", "NORMAL"] },
            due_date: { type: "string" },
            description: { type: "string" },
            tags: { type: "array", items: { type: "string" } },
          },
          required: ["title", "category", "priority", "description"],
        },
      },
      {
        name: "ceo_issue_command",
        description: "CEO issues a command against a compliance item (e.g. \"Finance process payment today\"). Tracked on the item.",
        inputSchema: {
          type: "object",
          properties: {
            item_id: { type: "string" },
            command: { type: "string" },
          },
          required: ["item_id", "command"],
        },
      },
      {
        name: "run_daily_compliance_reminders",
        description: "Bump reminder counts on all still-open compliance/regulatory items so they stay visible on CEO Dashboard until acknowledged. Intended for daily cron.",
        inputSchema: { type: "object", properties: {} },
      },
      {
        name: "list_open_compliance_items",
        description: "List all open (unacknowledged) compliance and regulatory items sorted by priority.",
        inputSchema: { type: "object", properties: {} },
      },
      
      {
        name: "start_multi_agent_process",
        description: "Start a multi-agent process pipeline (daily-report, employee-termination, high-risk-legal, compliance-reminder, regulatory-change). Runs agents in exact order with state.",
        inputSchema: {
          type: "object",
          properties: {
            process_id: {
              type: "string",
              enum: ["daily-report", "employee-termination", "high-risk-legal", "compliance-reminder", "regulatory-change"],
            },
            department: { type: "string" },
            inputs: { type: "object", description: "Process-specific payload" },
          },
          required: ["process_id"],
        },
      },
      {
        name: "continue_multi_agent_process",
        description: "Continue a process run from its saved state (after a step or external wait).",
        inputSchema: {
          type: "object",
          properties: { run_id: { type: "string" } },
          required: ["run_id"],
        },
      },
      {
        name: "resume_process_with_ceo_action",
        description: "Resume a waiting process after CEO decision or acknowledgement. Merge CEO action into state and continue agents.",
        inputSchema: {
          type: "object",
          properties: {
            run_id: { type: "string" },
            decision: { type: "string", enum: ["approve", "reject", "modify", "request_more_info"] },
            decision_id: { type: "string" },
            statement: { type: "string", description: "For compliance ack" },
            item_id: { type: "string" },
            notes: { type: "string" },
            modifications: { type: "string" },
          },
          required: ["run_id"],
        },
      },
      {
        name: "get_process_status",
        description: "Get full state of a multi-agent process run.",
        inputSchema: {
          type: "object",
          properties: { run_id: { type: "string" } },
          required: ["run_id"],
        },
      },
      {
        name: "list_multi_agent_processes",
        description: "List all process definitions and agent roles (for Cloudflare Workers / UI).",
        inputSchema: { type: "object", properties: {} },
      },
{
        name: "create_high_risk_decision",
        description: "Raise a high-risk legal/employment matter (e.g. employee termination). Always requires eventual CEO decision. Company Lawyer, Auditor, GM only recommend.",
        inputSchema: {
          type: "object",
          properties: {
            category: { type: "string", enum: ["employee_termination", "major_settlement", "litigation", "material_contract", "other_high_risk"] },
            title: { type: "string" },
            summary: { type: "string" },
            raised_by: { type: "string" },
            priority: { type: "string", enum: ["CRITICAL", "URGENT", "HIGH"] },
          },
          required: ["category", "title", "summary", "raised_by"],
        },
      },
      {
        name: "record_ceo_high_risk_decision",
        description: "CEO records approve / reject / modify / request_more_info on a high-risk matter. Required before Law Implementor may act on terminations and other high-risk items.",
        inputSchema: {
          type: "object",
          properties: {
            decision_id: { type: "string" },
            decision: { type: "string", enum: ["approve", "reject", "modify", "request_more_info"] },
            notes: { type: "string" },
            modifications: { type: "string" },
          },
          required: ["decision_id", "decision"],
        },
      },
      {
        name: "list_pending_ceo_legal_decisions",
        description: "List high-risk legal/employment decisions awaiting CEO decision (for CEO Dashboard).",
        inputSchema: { type: "object", properties: {} },
      },
      {
        name: "record_law_implementation",
        description: "Law Implementor records execution of an approved high-risk decision. Fails if CEO approval is missing. Sends notification copies.",
        inputSchema: {
          type: "object",
          properties: {
            decision_id: { type: "string" },
            evidence_refs: { type: "array", items: { type: "string" } },
            notifications_sent_to: { type: "array", items: { type: "string" } },
          },
          required: ["decision_id", "evidence_refs", "notifications_sent_to"],
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    if (name === "generate_branded_report") {
      const a = args as {
        role: string;
        department?: string;
        title?: string;
        sections: Array<{ key: string; title: string; content: string; evidence?: any[] }>;
        confidence_score: number;
        confidence_justification: string;
      };

      const report = generateReport({
        role: a.role,
        department: a.department,
        title: a.title,
        sections: a.sections,
        confidence: {
          score: a.confidence_score,
          justification: a.confidence_justification,
        },
      });

      // Store automatically
      const { storeReport } = await import("../lib/memory.js");
      await storeReport(report);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                report_id: report.id,
                title: report.title,
                generated_at: report.generated_at,
                confidence: report.confidence,
                markdown: report.raw_markdown,
              },
              null,
              2
            ),
          },
        ],
      };
    }

    if (name === "run_daily_report_workflow") {
      const result = await executeDailyReportWorkflow();
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    }

    if (name === "get_company_policy_stack") {
      const a = args as { department?: string; role?: string };
      const stack: Record<string, unknown> = {
        branding: getBranding(),
        report_standard: getReportStandard(),
        reporting_chain: getReportingChain(),
        approval_matrix: getApprovalMatrix(),
      };
      if (a.department) {
        stack.department = getDepartment(a.department);
        stack.charter = getDepartmentCharter(a.department);
        stack.workers = getDepartmentWorkers(a.department);
        stack.instructions = getDepartmentInstructions(a.department);
      }
      if (a.role && ["ceo", "general-manager", "auditor"].includes(a.role)) {
        stack.mission = getExecutiveMission(a.role);
      }
      return {
        content: [{ type: "text", text: JSON.stringify(stack, null, 2) }],
      };
    }

    if (name === "check_approval_required") {
      const a = args as { amount: number; currency?: string };
      const matrix = getApprovalMatrix() as any;
      const thresholds = matrix.amount_thresholds;
      let action = "ceo";
      let roles: string[] = ["ceo"];

      if (a.amount < 1000) {
        action = thresholds.under_1000.action;
        roles = thresholds.under_1000.required_roles || [];
      } else if (a.amount < 10000) {
        action = thresholds.under_10000.action;
        roles = thresholds.under_10000.required_roles;
      } else if (a.amount < 50000) {
        action = thresholds.under_50000.action;
        roles = thresholds.under_50000.required_roles;
      } else {
        action = thresholds.over_50000.action;
        roles = thresholds.over_50000.required_roles;
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                amount: a.amount,
                currency: a.currency || "PHP",
                action,
                required_roles: roles,
                rules: matrix.rules,
              },
              null,
              2
            ),
          },
        ],
      };
    }

    if (name === "get_ceo_dashboard") {
      const dash = await getCeoDashboard();
      return { content: [{ type: "text", text: JSON.stringify(dash, null, 2) }] };
    }

    if (name === "acknowledge_compliance_item") {
      const a = args as { item_id: string; statement: string; notes?: string };
      const item = await acknowledgeComplianceItem(a.item_id, a.statement, a.notes);
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            ok: true,
            item_id: item.id,
            status: item.status,
            acknowledgement: item.acknowledgement,
            message: "Reminders stopped for this item. Logged for Auditor/GM.",
          }, null, 2),
        }],
      };
    }

    if (name === "register_regulatory_change") {
      const a = args as any;
      const { registerRegulatoryChange } = await import("../compliance/engine.js");
      const item = await registerRegulatoryChange(a);
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            ok: true,
            item_id: item.id,
            priority: item.priority,
            message: "Regulatory change registered. Visible on CEO Dashboard with daily reminders until acknowledged.",
            item,
          }, null, 2),
        }],
      };
    }

    if (name === "create_compliance_reminder") {
      const a = args as any;
      const item = await createComplianceItem({
        title: a.title,
        category: a.category,
        priority: a.priority || "HIGH",
        due_date: a.due_date,
        description: a.description,
        tags: a.tags || ["ceo-reminder"],
        assigned_to: ["compliance-officer"],
      });
      return {
        content: [{
          type: "text",
          text: JSON.stringify({ ok: true, item_id: item.id, priority: item.priority, item }, null, 2),
        }],
      };
    }

    if (name === "ceo_issue_command") {
      const a = args as { item_id: string; command: string };
      const item = await recordCeoCommand(a.item_id, a.command);
      return {
        content: [{
          type: "text",
          text: JSON.stringify({ ok: true, item_id: item.id, commands: item.ceo_commands }, null, 2),
        }],
      };
    }

    if (name === "run_daily_compliance_reminders") {
      const { runDailyComplianceReminders } = await import("../compliance/engine.js");
      const result = await runDailyComplianceReminders();
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }

    if (name === "list_open_compliance_items") {
      const items = await listOpenComplianceItems();
      return { content: [{ type: "text", text: JSON.stringify({ count: items.length, items }, null, 2) }] };
    }

    if (name === "start_multi_agent_process") {
      const a = args as { process_id: string; department?: string; inputs?: Record<string, unknown> };
      const state = await startProcess(a.process_id as any, a.inputs || {}, a.department);
      return { content: [{ type: "text", text: JSON.stringify({ ok: true, state }, null, 2) }] };
    }

    if (name === "continue_multi_agent_process") {
      const a = args as { run_id: string };
      const state = await continueProcess(a.run_id);
      return { content: [{ type: "text", text: JSON.stringify({ ok: true, state }, null, 2) }] };
    }

    if (name === "resume_process_with_ceo_action") {
      const a = args as Record<string, unknown>;
      const { run_id, ...rest } = a;
      const state = await resumeWithExternalAction(String(run_id), rest);
      return { content: [{ type: "text", text: JSON.stringify({ ok: true, state }, null, 2) }] };
    }

    if (name === "get_process_status") {
      const a = args as { run_id: string };
      const state = await getProcessStatus(a.run_id);
      return { content: [{ type: "text", text: JSON.stringify({ ok: true, state }, null, 2) }] };
    }

    if (name === "list_multi_agent_processes") {
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            processes: listProcessDefinitions(),
            agents: listAgentDefinitions(),
          }, null, 2),
        }],
      };
    }

    if (name === "create_high_risk_decision") {
      const a = args as any;
      const { createHighRiskDecision } = await import("../legal/decision-engine.js");
      const d = await createHighRiskDecision(a);
      return { content: [{ type: "text", text: JSON.stringify({ ok: true, decision: d }, null, 2) }] };
    }

    if (name === "record_ceo_high_risk_decision") {
      const a = args as any;
      const { recordCeoDecision } = await import("../legal/decision-engine.js");
      const d = await recordCeoDecision(a.decision_id, a.decision, a.notes, a.modifications);
      return { content: [{ type: "text", text: JSON.stringify({ ok: true, decision: d }, null, 2) }] };
    }

    if (name === "list_pending_ceo_legal_decisions") {
      const { listPendingCeoDecisions } = await import("../legal/decision-engine.js");
      const list = await listPendingCeoDecisions();
      return { content: [{ type: "text", text: JSON.stringify({ count: list.length, decisions: list }, null, 2) }] };
    }

    if (name === "record_law_implementation") {
      const a = args as any;
      const { recordImplementation } = await import("../legal/decision-engine.js");
      const d = await recordImplementation(a.decision_id, a.evidence_refs, a.notifications_sent_to);
      return { content: [{ type: "text", text: JSON.stringify({ ok: true, decision: d }, null, 2) }] };
    }

    throw new Error(`Unknown tool: ${name}`);
  } catch (err) {
    logger.error({ name, err }, "Tool call failed");
    return {
      content: [{ type: "text", text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
      isError: true,
    };
  }
});

// ─── Start ───────────────────────────────────────────────────────────────────

async function main() {
  logger.info("IM THE CEO MCP Server starting (production mode)");
  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info("IM THE CEO MCP Server connected via stdio");
}

main().catch((err) => {
  logger.error(err, "Fatal server error");
  process.exit(1);
});
