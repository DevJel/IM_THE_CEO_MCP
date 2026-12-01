# IM THE CEO — AI Agent Governance and Process Handover

## Executive architecture

The system has three separately governed surfaces:

1. **CEO MCP** — authoritative agent definitions, policy tools, department context and process orchestration.
2. **CEO Dashboard** — authenticated CEO interface and review proxy. It must not make authorization decisions solely in browser code.
3. **CEO Email Handler** — independent inbound email Worker, MIME parsing, private storage, deterministic classification, queueing and response drafts.

All three target the dedicated IM THE CEO Cloudflare account `c4fb0f1a45448747477cfc2749ab22ab`. Never use Operava Cloudflare, Operava SES, Operava Email Handler, Operava DNS, or Operava databases.

## Agent roles and authority

| Agent | Responsibility | Can approve high-risk | Can modify financial source data | Can block |
|---|---|---:|---:|---:|
| Department Worker | Produce evidence-backed domain output | No | No | No |
| Department Manager | Review worker output and prepare department report | No | Own department only under policy | No |
| General Manager (GM) | Consolidate departments, review scope, evidence, risks and delegated authority | No | No | Not by itself; review result gates publication |
| Work Quality Checker (WQC) | Independent review of exact immutable report version/hash, evidence, completeness and consistency | No | No | Yes, publication gate |
| Auditor | Independent factual, policy and evidence audit | No | No | Yes |
| Company Lawyer | Legal analysis and recommendation only | No | No | May return findings |
| Law Implementor | Execute only after the required CEO decision record | No | No | No |
| Compliance Officer | Regulatory calendar, deadlines, changes and CEO reminders | No | No | Escalates |
| CEO | Final decision for CEO-reserved matters | Yes | No direct source mutation | Yes |

GM and WQC are software agents, not employees, shared mailboxes, or email approvers. Neither receives an email identity. GM cannot approve high-risk legal/employment, material financial, security, permission, policy or irreversible actions. WQC certifies report quality only; it does not approve business decisions.

## Daily report process

The local process definition now includes:

1. Department Workers produce reports and evidence.
2. Department Managers review and consolidate department outputs.
3. GM creates one immutable consolidated report, version and SHA-256 hash, then records its own review decision.
4. WQC independently recomputes the hash and checks the same report ID/version/hash, required sections, traceable metrics evidence, confidence threshold and unresolved placeholder content.
5. Auditor performs a separate audit review.
6. The orchestrator allows the CEO report step only if GM and WQC both approved the exact same report ID, version and SHA-256 hash. Any missing approval, rejection or mismatch blocks publication.

The WQC's current executor is a deterministic quality gate. It is executable and tested, but it is not yet a model-backed LLM agent. The current agent executor explicitly describes its functions as deterministic cores that AI models may wrap. Do not claim that a live model is reasoning autonomously until a provider/model integration, evaluations, policy constraints and live run evidence exist.

### Daily-report sequence

```mermaid
flowchart TD
  A[Department Workers] --> B[Department Managers]
  B --> C[GM consolidation]
  C --> D[Immutable report ID + version + SHA-256]
  D --> E[GM independent review decision]
  D --> F[WQC recomputes hash and quality checks]
  E --> G{Same artifact and both approve?}
  F --> G
  G -->|No / missing / mismatch| H[Block publication; record findings]
  G -->|Yes| I[Auditor review]
  I --> J{Audit clear?}
  J -->|No| H
  J -->|Yes| K[CEO report finalization]
  K --> L[CEO Dashboard]
```

## High-risk legal and employment process

```mermaid
flowchart TD
  A[Department / HR raises documented request] --> B[Company Lawyer analysis]
  B --> C[Auditor evidence and policy review]
  C --> D[GM operational recommendation]
  D --> E[CEO decision record]
  E -->|Reject / request changes| F[Stop; record reason]
  E -->|Approve| G[Law Implementor]
  G --> H[Evidence, notifications and closure]
```

The CEO decision record is mandatory for high-risk actions. GM, Auditor and Lawyer provide analysis/recommendations only. No process prompt, dashboard control or agent output can bypass the server-side authority matrix.

## Immutable artifact review contract

- Report ID identifies the artifact.
- Version is a positive integer.
- SHA-256 is computed from the canonical `raw_markdown` bytes using UTF-8.
- GM records `decision`, `report_id`, `report_version`, `content_sha256` and findings.
- WQC independently records the same fields and findings.
- The orchestrator validates both decisions and exact equality of all three artifact identifiers before CEO report publication.
- A changed report is a new version and requires both reviews again.
- Neither reviewer may silently mutate the reviewed report.

The deterministic WQC currently enforces required sections, metrics evidence, evidence references, confidence >= 0.70, stored hash integrity and placeholder detection. This is a baseline quality contract; it does not replace legal, financial or subject-matter verification.

## MCP, Dashboard and Email Handler service targets

| Service | Target |
|---|---|
| Cloudflare account | `c4fb0f1a45448747477cfc2749ab22ab` |
| Core MCP Worker | `im-the-ceo-mcp` |
| MCP bridge Worker | `im-the-ceo-mcp-bridge` |
| Dashboard Worker | `ceo-dashboard` |
| Email Handler Worker | `im-the-ceo-email-handler` |
| Cloudflare Access team | `imtheceomcp.cloudflareaccess.com` |
| CEO identity | `admin@ceo.jelvan.space` |
| Secret Store | `default_secrets_store` / `5ee7e9a0c61143849ce9e226fdd30393` |
| Core Turso DB | `ceo-dashboard` / Sydney |
| Handler Turso DB | `im-the-ceo-email-handler` / Sydney |
| Handler queue | `im-the-ceo-email-queue` |
| Handler DLQ | `im-the-ceo-email-dlq` |
| Handler raw R2 | `im-the-ceo-email-raw` |
| Handler documents R2 | `im-the-ceo-email-documents` |
| Handler KV | `im-the-ceo-email-alerts` |

The illustrative test inbox `ceo-test@your-domain.example` is not live; a separate root domain must be delegated to the dedicated CEO Cloudflare account first. The existing `jelvan.space` root zone belongs to the Lead Master Web App account, its catch-all remains routed to `rjelvan@zohomail.com`, and it must not be changed to test the CEO Worker.

## Secrets and credential handling

Never expose secret values in source, docs, logs, screenshots or chat. The Handler's dedicated Turso database-scoped token is missing as of the latest inventory. Create it for the Handler DB and store it in Cloudflare Secrets Store as `CEO_EMAIL_TURSO_AUTH_TOKEN`, then bind it as `TURSO_AUTH_TOKEN`. Do not reuse the Core database token for the Handler DB.

GitHub Actions did not have `CLOUDFLARE_API_TOKEN` configured, so its automatic Wrangler deployment step skipped. The current Email Handler bundle was subsequently uploaded through the connected Cloudflare control plane and verified in Worker service metadata (`fetch`, `email`, `queue`, `scheduled` handlers). The Email Routing rule remains blocked because the `jelvan.space` zone belongs to the separate Lead Master Web App account and is not delegated at the registrar to Cloudflare. The dedicated CEO account has no Email Routing zone.

## Current verified implementation vs remaining release gates

Implemented in source:
- WQC role registered and executor added.
- Daily-report process includes WQC peer review.
- GM report includes version and SHA-256 review metadata.
- Runner blocks CEO report publication unless GM and WQC approve the exact same artifact.
- Tests cover quality checks and the dual-review gate.
- Email Handler source has MIME parser, private R2 attachment handling, deterministic category routing, unified text/HTML/PDF drafts and protected case/attachment APIs.
- Dashboard source includes attachment review, HTML preview and PDF draft actions.

Not yet proven as production:
- Model-backed GM/WQC agent reasoning and evaluation.
- Durable Cloudflare/Turso process state for the local orchestrator.
- Turso database token and live Handler queue consumer.
- Actual Email Routing rule and live inbound email end-to-end test.
- Deployed current Email Handler source bundle: verified.
- Email Routing domain and exact test recipient in CEO account: not configured; existing root zone is outside the CEO account.
- Deployed CEO Dashboard Worker and Access/MFA end-to-end verification.
- Independent outbound CEO email provider and sender authentication.
- Full production integration, retry, DLQ, duplicate, MIME-malware and restore tests.

## Release decision

**Not production-ready until all live deployment and end-to-end gates are evidenced.** The deterministic WQC gate is implemented in source and has unit tests; that does not prove a live LLM-based agent, durable orchestrator, deployed dashboard or functioning inbound/outbound mail system.
