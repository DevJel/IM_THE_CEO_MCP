# IM THE CEO MCP — Department Governance & Executive Control

> **Architecture & release map:** see [REPOSITORY-ARCHITECTURE-AND-RELEASE-STATUS.md](docs/REPOSITORY-ARCHITECTURE-AND-RELEASE-STATUS.md) for folder ownership, canonical service boundaries, agent flow and verified release blockers.

> **Start here for humans & Cloudflare Workers**
> 1. `docs/QUICK-START.md` — install and daily jobs  
> 2. `docs/PROCESS-MAP.md` — every process in plain steps  
> 3. `cloudflare/README.md` — how Workers must call tools  

**IM THE CEO MCP** is the authoritative department-governance, executive-authority, approval, compliance and operating-policy service exposed through the Model Context Protocol (MCP).

## Core Guarantees

- Same branding on every report
- Same signatures by role
- Same mandatory report structure
- Same terminology and approval process
- Same CEO daily output format
- Golden Rule stack loaded before any worker acts
- Mandatory end-of-day branded reporting chain

## Architecture

```
im-the-ceo-mcp/
├── organization/          # Org chart + authority matrix
├── executive/             # CEO / GM / Auditor missions
├── departments/           # Per-department config + instructions
├── branding/              # Company identity + signatures
├── reports/               # Global standard + CEO schema
├── skills/                # generate-report etc.
├── workflows/             # daily-report (mandatory)
├── approvals/             # Spend approval matrix
├── tools/                 # Capability registry (no implementations)
├── src/                   # TypeScript MCP server + skills + workflows
├── scripts/               # Production runners (daily report)
├── data/memory/           # Persistent report + audit storage
└── Dockerfile             # Production container
```

## Quick Start (Production)

### 1. Install

```bash
cd im-the-ceo-mcp
cp .env.example .env
npm ci
npm run build
```

### 2. Run MCP Server (stdio)

```bash
npm start
# or
node dist/server/index.js
```

Connect any MCP-compatible client (Claude Desktop, Cursor, custom agents) to this server.

### 3. Run Mandatory Daily Report

```bash
npm run daily-report
```

This executes the full production chain:

1. Department reports (all departments marked `daily_report_required`)
2. General Manager consolidation
3. Auditor review (structure, branding, confidence, evidence)
4. CEO Daily Executive Report
5. Storage under `data/memory/reports/YYYY-MM-DD/` and `data/memory/daily/`

### 4. Schedule (Recommended)

**cron (Asia/Manila):**

```cron
30 17 * * 1-5  cd /opt/im-the-ceo-mcp && /usr/bin/npm run daily-report >> logs/daily-$(date +\%Y\%m\%d).log 2>&1
```

**systemd timer** or **GitHub Actions schedule** or **Cloudflare Cron Trigger** are also valid.

### Docker

```bash
docker compose build
docker compose run --rm daily-report   # one-shot daily
# or keep MCP server running via your orchestrator
```

## MCP Resources Exposed

| URI | Purpose |
|-----|---------|
| `mcp://branding/company` | Branding, colors, signatures context |
| `mcp://organization/org-chart` | Structure |
| `mcp://organization/reporting-chain` | Authority matrix |
| `mcp://report/global-standard` | Mandatory report sections |
| `mcp://report/ceo-daily` | CEO report schema |
| `mcp://workflow/daily-report` | Daily workflow definition |
| `mcp://department/{name}` | Department config |
| `mcp://department/{name}/instructions` | Operating instructions |
| `mcp://executive/{role}` | Mission files |
| `mcp://skill/generate-report` | Report skill contract |
| `mcp://approvals/matrix` | Spend approval rules |
| `mcp://tools/registry` | Allowed tools |
| `mcp://memory/company` | Memory root |

## MCP Tools

- `generate_branded_report` — Produce a standards-compliant, branded report (stores automatically)
- `run_daily_report_workflow` — Execute the full mandatory end-of-day chain
- `get_company_policy_stack` — Golden Rule loader for any agent
- `check_approval_required` — Amount → required approvers

## Golden Rule (Every Agent)

Before acting, every worker/agent must load:

1. Company branding
2. Global report standard
3. Correct signature for role
4. Authority / reporting chain
5. Department instructions (if applicable)
6. Approval matrix (if spending)

Use the tool `get_company_policy_stack`.

## Branding & Reports

All reports:

- Carry Operava branding (configurable in `branding/company.yaml`)
- Include correct role signature
- Carry timestamp in `Asia/Manila`
- Include `confidence_score` (0.0–1.0) + justification
- Prefer evidence references on material claims
- Are stored as both `.md` and `.json` under `data/memory/reports/`

Change company identity by editing `branding/company.yaml` and `branding/signatures.yaml` only.

## Authority Hard Rules

- General Manager **cannot** modify source financial data
- Spend limits enforced via approval matrix
- Auditor can block / flag but cannot approve spend or change data
- CEO receives only the executive summary path

## Production Hardening Notes

1. **Never invent numbers.** The daily workflow currently uses structured placeholders. Bind real tools (Stripe, Turso, HRIS, etc.) in Phase 3.
2. Replace placeholder content inside `src/workflows/daily-report.ts` with live tool calls.
3. Add authentication / network exposure only behind your existing zero-trust or internal mesh.
4. Back up `data/memory/` regularly — this is the audit trail.
5. For multi-company later, parameterize the branding + org root.

## Phase Alignment

- **Phase 1 (this package)**: Complete IM THE CEO MCP, departments, skills, policies, workflows, branded mandatory daily reporting, memory.
- **Phase 2**: Bind Cloudflare AI Agents (or other runtimes) to this MCP.
- **Phase 3**: Turso, SES, Stripe, GitHub, queues, real data.
- **Phase 4**: Human approval UI, multi-company, higher autonomy.

## License

Proprietary — Operava / IM THE CEO MCP. Internal use.

---

## Compliance Module (Philippine OPC / Corporation)

### Trusted Sources Only
All regulatory claims must come from official domains listed in `compliance/sources/trusted-sources.yaml`:

- bir.gov.ph
- sss.gov.ph
- philhealth.gov.ph
- pagibigfund.gov.ph
- sec.gov.ph
- dole.gov.ph
- privacy.gov.ph

Any other domain is rejected by `register_regulatory_change`.

### Key MCP Tools
| Tool | Purpose |
|------|---------|
| `get_ceo_dashboard` | CEO-only view of open items (data for separate UI repo) |
| `acknowledge_compliance_item` | CEO marks “I understand, don’t remind me again” — stops reminders |
| `register_regulatory_change` | Log official-site update → auto CEO Dashboard + daily reminders |
| `create_compliance_reminder` | Pre-deadline obligation (tax, benefits, licenses) |
| `ceo_issue_command` | CEO issues tracked command on an item |
| `run_daily_compliance_reminders` | Daily bump so items stay visible until acknowledged |
| `list_open_compliance_items` | Priority-sorted open items |

### Flows
See `compliance/FLOWS.md` for full action flows (regulatory change, pre-deadline tax report, acknowledgement, priority tagging).

### Daily Automation
```bash
npm run daily-compliance   # morning reminder bump
npm run daily-report       # full EOD company report chain
```

CEO Dashboard UI is intentionally in a **separate repository**. This MCP only provides the data contract and actions.

---

## Legal / Law Implementor & High-Risk Decisions

### Principle
Important and high-risk matters (especially **employee termination**) always require **CEO decision**.

- **Company Lawyer** (AI worker): analyzes and recommends only
- **Auditor**: reviews facts/evidence/policy, can flag or block, cannot approve
- **General Manager**: consolidates and escalates recommendation to CEO, cannot approve high-risk
- **Law Implementor** (AI worker): executes **only after** CEO approval is recorded (or on true low-risk path)
- Low-risk routine matters: may proceed with **notification copy only** to CEO

### Key policies
- `compliance/policies/high-risk-decisions.yaml`
- `compliance/policies/employee-termination.yaml`
- `organization/decision-authority.yaml`
- `workflows/high-risk-legal-decision.yaml`

### MCP tools
- `create_high_risk_decision`
- `record_ceo_high_risk_decision`
- `list_pending_ceo_legal_decisions` (feeds CEO Dashboard)
- `record_law_implementation` (fails without CEO approval)

Termination notices cannot be served without a recorded CEO approval.

## Department operating model

The repository defines eleven department charters under `departments/<department>/charter.yaml`, including Automation. The Automation department includes a manager role, eight specialist agent role definitions, operating instructions, permission boundaries, cross-department handoffs, KPIs and a versioned execution-lifecycle specification. The execution lifecycle is a governance contract only: durable job storage, server-side job APIs, worker dispatch, tool allowlists and end-to-end runtime tests remain separate implementation and release gates.

The MCP exposes each charter as `mcp://department/<department>/charter`. Calling `get_company_policy_stack` with a department now includes its department config, charter, specialist worker definitions and operating instructions. The company-wide authority and handoff rules are in `organization/department-authority.yaml`; the human-readable catalogue is `docs/DEPARTMENT-OPERATING-MODEL.md`.

**Important:** these files define the operating contract; they do not by themselves provision AI models, external integrations, data connectors or credentials. Runtime authentication, tool-level authorization, live integration verification and human approval enforcement must be implemented and tested separately before production use.


---

## Cloudflare HTTP/MCP Worker (CEO Dashboard backend)

The dedicated Cloudflare Worker entrypoint is `cloudflare/worker.js`, configured by the root `wrangler.jsonc`. It is separate from the existing Node.js stdio MCP server in `src/server/index.ts`.

- API contract and roles: `docs/CLOUDFLARE-HTTP-API.md`
- Database migration: `database/migrations/0001_ceo_dashboard.sql`
- Production prerequisites: `docs/PRODUCTION-CONNECTION-CHECKLIST.md`
- Smoke and negative tests: `cloudflare/SMOKE-TESTS.md`

The HTTP Worker is deployed as `im-the-ceo-mcp` in the dedicated `IM THE CEO MCP` Cloudflare account. It uses account-level Secrets Store bindings and the separate `ceo-dashboard` Turso database. The public `/healthz` endpoint proves only Worker liveness; `/readyz` is the database readiness check.

**Do not call the platform production-ready while `/readyz` fails, Cloudflare Access is not enabled for the CEO dashboard, or GM/WQC reviewer credentials have not been delivered to their separate runtimes.** The stdio server remains available for local MCP clients; it is not the dashboard's HTTP transport.


## Documentation map
- DOCUMENTATION.md — architecture, data model, API and security boundaries.
- MANUAL.md — deploy, migrations, operations, recovery and incident response.
- HANDOVER.md — live integration state and release gates.
- AI-INSTRUCTIONS.md — mandatory agent and coding constraints.
- DATA-ACCESS-MATRIX.md — CEO/GM/WQC/department access matrix.
- DATABASE-MAP.md — table classification, access paths, retention and integrity relationships.
- SYNC-AND-CACHE.md — authoritative write path, idempotency, audit and storage policy.
- database/migrations/ — ordered, non-destructive schema/governance/index changes.
- cloudflare/SMOKE-TESTS.md — live security and negative acceptance tests.


## Independent CEO Email Handler

The dedicated CEO Email Handler is maintained in this repository under email-handler/ and deployed as im-the-ceo-email-handler in the same IM THE CEO MCP Cloudflare account as MCP Core, MCP Bridge and the CEO Dashboard target.

It is independent of the Operava Email Handler and must not use the Operava Cloudflare account, Operava GitHub repository, Operava email-routing Worker, Operava D1 database, Operava queues, Operava R2 buckets or Operava Secrets Store.

- Source and operations guide: email-handler/README.md
- Turso database: im-the-ceo-email-handler (Sydney)
- Queue and DLQ: im-the-ceo-email-queue / im-the-ceo-email-dlq
- R2: im-the-ceo-email-raw / im-the-ceo-email-documents
- KV: im-the-ceo-email-alerts
- Worker: im-the-ceo-email-handler

The Worker and isolated Cloudflare resources are deployed/provisioned. Production readiness is still blocked by the dedicated Turso auth token, ingress token, hash pepper, contact-encryption key, queue consumer activation, reviewer role mapping and independent inbound provider/domain setup. Do not call the system production-ready until /readyz returns HTTP 200 and end-to-end security tests pass.

The legacy EMAIL_HANDLER_TOKEN secret in the CEO store was created for the former Operava Handler integration. It must not be used by the new CEO Handler. A new CEO_EMAIL_HANDLER_TOKEN must be provisioned before the new Handler is granted MCP department-context access.


## Production handover and agent governance

- [Agent Governance and Process Handover](docs/AI-AGENT-GOVERNANCE-AND-PROCESS-HANDOVER.md) — GM/WQC authority, immutable report reviews, Mermaid workflows and release gates.
- [CEO Email Handler Production Handover](docs/CEO-EMAIL-HANDLER-HANDOVER.md) — account targets, inbound email routing, attachments, classification, response templates, PDF generation and operational blockers.
- [Repository Architecture and Release Status](docs/REPOSITORY-ARCHITECTURE-AND-RELEASE-STATUS.md) — canonical ownership and release status.
