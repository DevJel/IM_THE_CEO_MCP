# Repository Architecture, Folder Ownership & Release Status

**Reviewed:** 2026-12-02  
**Repository:** `DevJel/IM_THE_CEO_MCP`  
**Runtime account:** IM THE CEO MCP Cloudflare account `c4fb0f1a45448747477cfc2749ab22ab`  
**Release state:** **BLOCKED — not production-ready**

This is the canonical map for the MCP repository. It supersedes older phase-planning language that describes live integrations as future work or calls placeholder workflows production. A checked-in definition, secret name, Worker binding or diagram is not proof of a passing runtime integration.

## 1. System boundary and source of truth

- This repository owns MCP Core, agent definitions and execution, workflow orchestration, authority policies, approvals, compliance logic, database migrations and the independent CEO Email Handler.
- `DevJel/CEO_DASHBOARD-` owns the executive web interface only. It must call MCP for authoritative data and authorization.
- The CEO Email Handler is `email-handler/` in this repository. It is a separate Worker and a separate Turso database from the executive Core DB.
- The old `CEO_DASHBOARD_EMAILHANDLERS_WORKER` under the Dashboard repository is legacy Operava/test implementation. It is not the CEO handler, must not be deployed as part of this system, and must not supply runtime credentials, mail, queues, databases or DNS.
- Do not move any of these services into the Operava business Cloudflare account.

## 2. Folder ownership

| Path | Owns | Change control |
|---|---|---|
| `organization/` | Org chart, reporting chain, department and agent capability policies | CEO-approved policy change; agents cannot edit |
| `approvals/` | Approval thresholds and role matrix | Versioned policy change; server enforcement required |
| `executive/` | CEO, GM and Auditor mission instructions | Controlled review; no agent self-edit |
| `departments/<name>/` | Department charter, configuration, instructions and worker definitions | Department-scoped; owner approval required |
| `policies/`, `compliance/` | Company policy, legal/compliance controls, trusted sources and reminder rules | Controlled compliance/legal review |
| `workflows/` | Declarative workflow definitions | Versioned; workflow admin approval required |
| `src/agents/` | Typed agent roles, permissions and deterministic execution | Code review + tests |
| `src/orchestrator/` | Workflow sequencing, persisted run state and blocking | Code review + state-machine tests |
| `src/legal/`, `src/compliance/` | High-risk decision and compliance engines | Code review + authorization tests |
| `src/lib/` | Configuration, memory and logging adapters | Security review |
| `src/server/` | Local stdio MCP server entrypoint | Local trusted use only unless separately secured |
| `cloudflare/` | Remote Cloudflare Worker API and authentication | Dedicated account only; API security tests |
| `email-handler/` | Independent CEO Email Handler Worker, tests and deployment config | Dedicated account only; separate DB and credentials |
| `database/migrations/` | Ordered Core Turso schema changes | Forward-only migration review and backup |
| `scripts/` | Scheduled/report and compliance runners | Idempotency and timezone tests |
| `tests/` | Core Worker auth/config regression tests | Required release evidence |
| `docs/` | Architecture, security, operations and release evidence | Keep status current; dated audit records |

Do not move files solely for visual tidiness. These boundaries are logical ownership contracts; any physical move requires updating imports, Wrangler paths, CI and documentation in the same reviewed change.

## 3. Canonical agent model

### General Manager (GM)

GM is an **AI agent**, not a human email reviewer. It is already a typed `general-manager` role in `src/types/agents.ts`, registered in `src/agents/definitions.ts`, and has deterministic execution logic in `src/agents/executor.ts`.

GM responsibilities:
1. Receive assigned operational tasks and department handoffs.
2. Check owner, scope, prerequisites, evidence, deadlines and delegated authority.
3. Review deliverables against acceptance criteria and department policy.
4. Approve only routine operational steps explicitly delegated by the versioned approval policy.
5. Reject, request changes, or escalate outside its authority.
6. Record rationale, evidence references, policy/workflow version and an audit correlation ID.

GM must never approve CEO-reserved, high-risk legal/employment, material financial, security, policy, permission or irreversible actions. The existing authority policy explicitly denies GM high-risk approval and financial-source mutation.

### Work Quality Checker (WQC)

WQC is now a separate `work-quality-checker` role in the `AgentRole` union and `AGENTS` registry, with an executor in `src/agents/quality-checker.ts`. The mandatory daily-report pipeline includes a WQC step after GM. WQC independently recomputes SHA-256 and checks the same immutable GM report ID/version/hash, required sections, traceable metrics evidence, confidence threshold and unresolved placeholder language. It records a separate review report and findings.

The orchestrator now has a server-side publication gate: before the CEO report step, both GM and WQC must return `approved` for the exact same report ID, version and content hash. Missing, rejected or mismatched peer review blocks the process. Dedicated tests cover evidence rejection, content-hash mismatch and the dual-review gate.

**Important limitation:** this is a deterministic executable quality-control agent, not yet a model-backed LLM agent. The existing executor itself describes these functions as deterministic cores that AI models may wrap. No production LLM invocation, autonomous model planning or full Cloudflare-durable orchestrator has been verified. The remote MCP report API's separate reviewer credentials do not by themselves prove that this local process is running in production.

### Distinguish task approval from report publication

These are separate control paths:
- **Task approval:** GM may approve only delegated low-risk operational tasks according to `approvals/approval-matrix.yaml`. All approval must be bound to the exact action payload/hash, scope, limit, actor, policy version and expiry; no approval-by-silence.
- **Executive report publication:** the Cloudflare API currently requires separate GM and WQC reviewer decisions on the same report ID, version and content hash before a report becomes approved. This publication gate does not itself implement the broader task approval workflow.
- **CEO-reserved decisions:** only the authenticated CEO can finalize these actions. GM, WQC, Auditor and Lawyer can recommend or block within their policy roles, but cannot substitute for CEO approval.

## 4. Canonical process flow

```mermaid
flowchart TD
  IN[Intake / task created] --> CLASS[Classify risk, department and owner]
  CLASS --> CTX[Load policy, charter and minimum required context]
  CTX --> PLAN[Plan with acceptance criteria and evidence requirements]
  PLAN --> GATE{Approval policy check}
  GATE -->|Routine delegated task| GM[GM agent review]
  GATE -->|CEO-reserved / high risk| CEO[CEO decision required]
  GATE -->|No authority / missing owner| HOLD[Hold and escalate]
  GM --> EXEC[Authorized execution]
  EXEC --> VERIFY[Independent verification]
  VERIFY --> WQC[WQC quality review]
  WQC -->|Pass| RECORD[Append audit + outcome record]
  WQC -->|Fail| REWORK[Return for correction]
  REWORK --> EXEC
  CEO -->|Approved, scoped and unexpired| EXEC
  CEO -->|Rejected / more information| HOLD
  RECORD --> CLOSE[Close or report to CEO]
```

All transitions must be enforced by server-side state and authorization, not just prompts, diagrams or UI controls. The current source contains workflow definitions and a local JSON-file orchestrator; the remote Cloudflare API's full durable task-state machine and model-backed GM/WQC execution are not yet proven; the local daily-report runner now enforces deterministic dual-review gating. Do not represent the above as fully live.

## 5. Core data and service placement

| Service | Resource | Verified configuration / caveat |
|---|---|---|
| Core Worker | `im-the-ceo-mcp` | Dedicated account; worker deployed; readiness/Turso auth not yet verified successful |
| Bridge Worker | `im-the-ceo-mcp-bridge` | Separate bridge; verify live route and auth before relying on it |
| Dashboard Worker | `ceo-dashboard` | Not yet deployed in the dedicated account at last verified inventory |
| Email Handler Worker | `im-the-ceo-email-handler` | Dedicated worker deployed; Turso auth binding missing at last verified check |
| Core Turso DB | `ceo-dashboard` | `ceo-dashboard-devjel.aws-ap-southeast-2.turso.io`; valid token/runtime query unverified |
| Handler Turso DB | `im-the-ceo-email-handler` | `im-the-ceo-email-handler-devjel.aws-ap-southeast-2.turso.io`; schema copied, no records; auth token missing |
| Queue / DLQ | `im-the-ceo-email-queue`, `im-the-ceo-email-dlq` | Consumer intentionally disabled until end-to-end checks pass |
| R2 | `im-the-ceo-email-raw`, `im-the-ceo-email-documents` | Dedicated CEO account buckets |
| KV | `im-the-ceo-email-alerts` | Dedicated namespace |
| Secrets Store | `default_secrets_store` | Secret values are write-only; inventory/binding status is not proof credentials work |

## 6. Release blockers (do not waive)

- [ ] Create and validate least-privilege Turso auth tokens for both Core and Handler; perform runtime read-only health checks.
- [ ] Add WQC to typed agent roles, registry, executable implementation, orchestration and tests; keep its credential distinct from GM.
- [ ] Implement server-enforced task approval state machine; bind approval to exact action hash, scope, actor, expiry, policy and workflow versions.
- [ ] Implement independent WQC artifact review and connect GM/WQC decisions to immutable report versions.
- [ ] Deploy Dashboard to the dedicated account only; verify Access exact-identity allowlist and MFA posture with positive and negative tests.
- [ ] Verify the Dashboard-to-MCP, Handler-to-MCP and MCP-to-Turso paths using real deployed credentials without exposing secret values.
- [ ] Configure independent CEO-owned inbound/outbound email provider and sender identity; do not reuse Operava SES or Operava mail routing.
- [ ] Run clean-install build, typecheck, complete unit/integration suite, authorization-negative tests, migration checks and Worker dry runs.
- [ ] Exercise email ingress, classification, ticket acknowledgement, retry/DLQ, approval, outbound delivery and suppression end to end before enabling queue consumption or AI sending.
- [ ] Record deployed Worker version IDs, test run links, database health, Access policy evidence, migration counts, rollback test and release approver.

## 7. Documentation index

- `README.md`: entrypoint and quick start (some older local-stdio and phase-planning sections are historical; do not infer remote production readiness).
- `docs/PROCESS-MAP.md`: business process flows.
- `docs/MULTI-AGENT.md`: agent interaction model.
- `docs/AGENT-GOVERNANCE.md`: authority and role boundaries.
- `docs/CEO-REPORTING-GATES.md`: report gates.
- `docs/CEO-MEMORY-ARCHITECTURE.md`: memory separation.
- `docs/EMAIL_HANDLER_INTEGRATION.md`: independent handler integration.
- `docs/PRODUCTION-READINESS-GATE.md` and `docs/PRODUCTION-READINESS-GAPS.md`: mandatory release criteria and gaps.
- This file: authoritative folder ownership, agent semantics and verified release state.

## 8. Status vocabulary

Use only these evidence-backed labels:
- **Documented:** described in a checked-in contract.
- **Implemented:** code exists; not proof it works in deployed runtime.
- **Tested:** named automated/manual test passed with recorded evidence.
- **Deployed:** exact Worker version exists in target account.
- **Production-ready:** every P0/P1 acceptance gate passed, end-to-end and negative tests evidenced, rollback proven, and release explicitly approved.

**Current release label: BLOCKED — not production-ready.**


## 8. Email Handler and response operations

See [CEO Email Handler Production Handover](CEO-EMAIL-HANDLER-HANDOVER.md) for the dedicated Cloudflare account, exact Worker/queue/R2/KV/Turso targets, MIME intake, category-to-department routing, private attachment storage, standard text/HTML/PDF response contract, test address and release gates.

The Email Handler source now includes MIME parsing, deterministic `rules_v1` classification, queue-first private persistence, CEO-only case/attachment APIs, branded HTML response rendering and multi-page draft PDF generation. AI evaluation and outbound delivery remain disabled. The deployed Worker must be checked against the source bundle; source commits are not deployment proof.
