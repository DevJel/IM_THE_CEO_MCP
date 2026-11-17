# Multi-Agent Execution Model (Production)

IM THE CEO MCP runs processes as **exact ordered multi-agent pipelines**.
Each step is one agent role. State is persisted. CEO steps can pause the pipeline.

## How it works

```
start_multi_agent_process(process_id, inputs)
        │
        ▼
┌───────────────────┐
│  Agent Step 1     │  e.g. department-worker / compliance-officer / company-lawyer
└─────────┬─────────┘
          │ output saved to state
          ▼
┌───────────────────┐
│  Agent Step 2     │  e.g. department-manager / auditor
└─────────┬─────────┘
          │
         ...
          ▼
┌───────────────────┐
│  wait_for_external│  e.g. CEO decision or acknowledgement
│  status = waiting │
└─────────┬─────────┘
          │ resume_process_with_ceo_action(...)
          ▼
┌───────────────────┐
│  Next agents      │  e.g. law-implementor (only if CEO approved)
└─────────┬─────────┘
          ▼
       completed
```

## Processes

| process_id | Agents in order |
|------------|-----------------|
| `daily-report` | worker → manager → GM → auditor → CEO report |
| `employee-termination` | raise → company-lawyer → auditor → GM → **CEO** → law-implementor |
| `high-risk-legal` | raise → company-lawyer → auditor → GM → **CEO** → law-implementor |
| `compliance-reminder` | compliance-officer → **CEO ack** |
| `regulatory-change` | compliance-officer → **CEO ack** |

## MCP tools (for Cloudflare Workers)

```ts
// Start
await mcp.call("start_multi_agent_process", {
  process_id: "employee-termination",
  inputs: {
    title: "Termination — Employee X",
    summary: "Facts...",
    raised_by: "hr-manager",
  },
});
// → returns { state: { run_id, status, step_outputs, ... } }

// If status === "waiting_external" (CEO):
await mcp.call("resume_process_with_ceo_action", {
  run_id: "...",
  decision_id: "...",
  decision: "approve", // or reject | modify | request_more_info
  notes: "Approved with conditions...",
});

// Or compliance ack:
await mcp.call("resume_process_with_ceo_action", {
  run_id: "...",
  item_id: "...",
  statement: "I understand, don't remind me again",
});

// Inspect
await mcp.call("get_process_status", { run_id: "..." });
await mcp.call("list_multi_agent_processes", {});
```

## Authority enforced in code

- Company Lawyer / Auditor / GM → **recommend only** on high-risk
- Law Implementor → **refuses** if CEO approval missing
- GM → never mutates financial source data
- Compliance → only trusted .gov.ph domains for regulatory changes
- Auditor → can **block** the pipeline

## State location

`data/memory/process-runs/{run_id}.json`

Each run is fully inspectable by Auditor and GM.

## Cloudflare Worker pattern

1. Worker calls `start_multi_agent_process`
2. If `status === "waiting_external"`, notify CEO Dashboard (or queue)
3. CEO acts via Dashboard → Worker calls `resume_process_with_ceo_action`
4. Worker polls `get_process_status` until `completed` | `failed` | `blocked`

Keep Workers thin. All role logic lives in IM THE CEO MCP agents.
