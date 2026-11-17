# Cloudflare Integration Guide — IM THE CEO MCP

This MCP is the **source of truth**. Cloudflare Workers (and Cloudflare AI Agents) are thin clients that call tools.

## Recommended architecture

```
┌─────────────────────────────┐
│  Cloudflare Cron Triggers   │
│  - 08:00 daily-compliance   │
│  - 17:30 daily-report       │
└─────────────┬───────────────┘
              │ calls tools
              ▼
┌─────────────────────────────┐
│  IM THE CEO MCP MCP Server       │  ← this package
│  (resources + tools)        │
└─────────────┬───────────────┘
              │
              ▼
┌─────────────────────────────┐
│  data/memory/               │
│  reports, compliance, legal │
└─────────────────────────────┘

Separate repo:
┌─────────────────────────────┐
│  CEO Dashboard UI           │
│  (Pages / Worker)           │
│  only uses:                 │
│  get_ceo_dashboard          │
│  list_pending_ceo_legal...  │
│  acknowledge_...            │
│  record_ceo_high_risk...    │
└─────────────────────────────┘
```

## How a Worker should call a tool

Pseudo-pattern (adapt to your MCP transport — stdio, HTTP, or Agents binding):

```ts
// 1. Always load policy first for any agent-style worker
await mcp.call("get_company_policy_stack", { department: "compliance" });

// 2. Then run the specific process tool
await mcp.call("run_daily_report_workflow", {});

// or
await mcp.call("create_high_risk_decision", {
  category: "employee_termination",
  title: "Termination request — Employee X",
  summary: "...",
  raised_by: "hr-manager",
  priority: "CRITICAL",
});
```

## Cron recommendations (Asia/Manila)

| Time | Worker job | MCP tool |
|------|------------|----------|
| 08:00 | Compliance reminders | `run_daily_compliance_reminders` |
| 17:30 | Full daily report chain | `run_daily_report_workflow` |

## High-risk / termination — Worker must never skip CEO

```ts
// WRONG — never do this
await implementTermination(...)

// CORRECT
const d = await mcp.call("create_high_risk_decision", { ... });
// ... lawyer, auditor, gm steps via agents or human-in-loop ...
// CEO uses Dashboard or:
await mcp.call("record_ceo_high_risk_decision", {
  decision_id: d.id,
  decision: "approve", // only CEO
});
// Only then:
await mcp.call("record_law_implementation", {
  decision_id: d.id,
  evidence_refs: ["..."],
  notifications_sent_to: ["ceo", "auditor", "general-manager", "compliance", "hr"],
});
```

If `record_law_implementation` is called without CEO approval, the MCP **rejects** it.

## Trusted sources only

When registering a regulatory change, the Worker must pass a real official URL:

```ts
await mcp.call("register_regulatory_change", {
  agency: "BIR",
  title: "New Revenue Regulation ...",
  summary: "...",
  official_url: "https://www.bir.gov.ph/...",  // must be trusted domain
  impact: "...",
  required_actions: ["..."],
});
```

Non-.gov.ph (or non-listed) domains are rejected.

## CEO Dashboard UI (separate repo)

Only these tools:

- `get_ceo_dashboard`
- `list_pending_ceo_legal_decisions`
- `acknowledge_compliance_item`
- `record_ceo_high_risk_decision`
- `ceo_issue_command`

Do not put business rules in the UI. Put them here in IM THE CEO MCP.

## Error handling

- Always check `isError` / tool error text
- High-risk implementation without CEO approval → hard error (correct behavior)
- Unknown trusted domain → hard error (correct behavior)
- Missing confidence / branding on reports → skill rejects or warns

## Summary for Cloudflare team

1. Deploy IM THE CEO MCP MCP (this package) as the brain.
2. Workers only call tools in the order shown in `docs/PROCESS-MAP.md`.
3. CEO UI is a separate repo that only talks to the four/five CEO tools.
4. Never let a Worker approve termination or other high-risk actions.
5. All numbers and regulatory claims must come from tools + trusted sources, never invented.
