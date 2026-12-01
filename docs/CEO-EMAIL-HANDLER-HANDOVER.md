# IM THE CEO — Email Handler Production Handover

**Release state: BLOCKED — the current Email Handler Worker bundle is deployed in the dedicated CEO account, but no usable CEO-owned Email Routing domain/recipient is configured and the database-backed queue consumer is disabled. Do not treat inbound mail as live.**

## Ownership and isolation

| Item | Authoritative target |
|---|---|
| Cloudflare account | IM THE CEO MCP — `c4fb0f1a45448747477cfc2749ab22ab` |
| Source repository | `DevJel/IM_THE_CEO_MCP` |
| Worker | `im-the-ceo-email-handler` — deployed, script tag `d1e9c95b6bb84923b4df06a8c967700a` |
| Public Worker endpoint | `https://im-the-ceo-email-handler.imtheceomcp.workers.dev` |
| Test recipient (proposed; not live) | `ceo-test@<CEO-owned-root-domain>` — only after the child zone is delegated and Email Routing is verified |
| CEO Email Routing zone | Not yet provisioned in the dedicated CEO account. The existing `jelvan.space` zone belongs to another Cloudflare account and is not delegated to Cloudflare at the registrar. Do not configure CEO routing there. |
| Turso database | `im-the-ceo-email-handler`, Sydney / `aws-ap-southeast-2` |
| Queue | `im-the-ceo-email-queue` |
| Dead-letter queue | `im-the-ceo-email-dlq` |
| Private raw-message R2 | `im-the-ceo-email-raw` |
| Private document R2 | `im-the-ceo-email-documents` |
| Dedupe/status KV | `im-the-ceo-email-alerts` |
| Secrets Store | `default_secrets_store`, ID `5ee7e9a0c61143849ce9e226fdd30393` |
| CEO dashboard | Separate Worker `ceo-dashboard`, protected by Cloudflare Access |
| CEO identity | `admin@ceo.jelvan.space` |

This system must not use the Operava Cloudflare account, Operava SES, Operava Email Handler, Operava DNS, Operava D1, or Operava secret values.

The root `jelvan.space` zone is outside the dedicated CEO Cloudflare account (it belongs to `Lead Master Web App`) and the registrar currently delegates to Spaceship nameservers. The dedicated CEO account has no Email Routing destinations or rules. A direct Cloudflare API attempt to create `ceo.jelvan.space` as a separate zone was rejected because Cloudflare full zones must be root domains, not subdomains. Therefore do not claim `ceo-test@jelvan.space` or `ceo-test@<CEO-owned-root-domain>` as live. A working Cloudflare Email Routing setup requires either (a) an explicitly approved transfer of the root `jelvan.space` zone into the CEO account followed by DNS migration/delegation and careful preservation of existing records/catch-all, or (b) a separate root domain owned by the user and delegated to the CEO account. Do not change the Operava zone/account or the existing root catch-all.

## Inbound message lifecycle

1. After DNS delegation, Cloudflare Email Routing matches the exact recipient `ceo-test@<CEO-owned-root-domain>` and invokes the Email Handler Worker.
2. The Worker's `email(message, env)` entry point parses RFC 822/MIME using PostalMime 4.2.1.
3. The parser extracts envelope sender/recipient, Message-ID, subject, text/HTML bodies, headers and attachments.
4. Supported attachments are currently PDF, PNG, JPEG and UTF-8 plain text. Maximum five files, 2 MB each and 4 MB total. The handler checks the MIME declaration against file signatures and normalizes filenames. Unsupported or mismatched attachments are rejected; this is not antivirus scanning.
5. Full normalized email content and safe attachment metadata are stored in private R2. Binary attachments are stored separately in the private documents bucket.
6. Only compact case references and attachment object metadata are placed on the queue. Raw bodies and base64 attachments are not placed on the queue.
7. The queue consumer loads the raw R2 object, deterministically categorizes the inquiry, assigns departments, records an audit event and requests the least-privilege department context from CEO MCP.
8. Database, MCP, or queue errors must be retried and visible in the queue/DLQ and observability logs. Do not acknowledge a message until the case write succeeds.

## Deterministic category and department routing

The current rules-based classifier is versioned `rules_v1`. It is transparent and testable, not an AI model. Current routes:

| Category | Department assignment | Default priority |
|---|---|---|
| Recruitment | HR, Operations | Medium |
| Application status | HR | Medium |
| Employment verification | HR, Compliance, Legal | High |
| Compliance / privacy / legal incident | Compliance, Legal, Operations | High |
| Finance / billing / payment | Finance, Operations | High |
| Technical support | Support, Engineering, Operations | Medium |
| Partnership | Sales, Operations, Legal | Medium |
| Service offering | Sales, Operations | Medium |
| Service enquiry / RFP | Sales, Operations, Finance, Support | Medium |
| General fallback | Support, Operations | Medium |

Rules are a first-pass classifier only. A category match is not a decision, verification, approval, commitment, or legal conclusion. Ambiguous, sensitive, employment, financial, privacy, legal and security cases require appropriate independent review. The AI evaluation pipeline remains disabled; the dashboard must not describe rules-based classification as AI evaluation.

## Response content contract

All representations must be generated from one canonical stored response draft and its SHA-256 content hash:

- Plain-text email response
- Branded HTML email response
- PDF response draft

The standard template includes the ticket number, original subject, responsible department, inquiry summary, response, required documents/actions, next steps, expected update, received attachment list, thread-continuity instructions and draft-only disclaimer.

The PDF is generated only from the saved canonical draft and stores the same content hash in R2 metadata and the case event. PDF state is always `draft_only`; no send action is enabled. The HTML output escapes all user-controlled content and is intended for preview, not automatic delivery.

## CEO-only review API

All `/api/*` endpoints require both the Dashboard review-proxy secret and a valid Cloudflare Access JWT for the exact CEO identity.

- `GET /api/overview`
- `GET /api/review-queue`
- `GET /api/cases/:id` — includes sanitized body preview, department list and attachment metadata
- `GET /api/cases/:id/attachments/:index` — attachment download, never inline
- `POST /api/cases/:id/response-draft` — create canonical plain-text and HTML draft
- `POST /api/cases/:id/pdf-draft` — create PDF from saved canonical draft
- `GET /api/cases/:id/response-pdf` — retrieve PDF draft
- `GET /api/ai-playground` — explicitly reports AI as disabled until the evaluation pipeline is implemented

The Dashboard proxy maps `/api/email-review/*` to the Handler API and forwards the Access assertion and proxy credential. It must not expose raw R2 URLs or secrets.

## Canonical flow diagram

```mermaid
flowchart TD
  A[External sender] --> B[Cloudflare Email Routing: ceo-test@<CEO-owned-root-domain>]
  B --> C[CEO Email Handler email() entry point]
  C --> D[PostalMime RFC822 and MIME parser]
  D --> E{Size, file type and signature checks}
  E -->|Rejected| X[Reject message; record safe error]
  E -->|Accepted| F[Private R2 raw email + attachments]
  F --> G[Compact reference to CEO Queue]
  G --> H[Queue consumer]
  H --> I[Deterministic rules_v1 categorization]
  I --> J[Department assignment + case audit events]
  J --> K[CEO MCP least-privilege department context]
  K --> L[CEO Dashboard review proxy]
  L --> M[Canonical response draft]
  M --> N[Branded HTML preview]
  M --> O[PDF draft with matching SHA-256]
  N --> P[CEO review; no automatic send]
  O --> P
```

## Required secrets and bindings

Secret values are write-only. Never paste them into chat, source, workflow logs, or plain Wrangler vars.

| Worker binding | Secret Store key | Current status |
|---|---|---|
| `INGRESS_TOKEN` | `CEO_EMAIL_INGRESS_TOKEN` | Provisioned |
| `HASH_PEPPER` | `CEO_EMAIL_HASH_PEPPER` | Provisioned |
| `CONTACT_ENCRYPTION_KEY` | `CEO_EMAIL_CONTACT_ENCRYPTION_KEY` | Provisioned |
| `MCP_TOKEN` | `CEO_EMAIL_HANDLER_TOKEN` | Provisioned |
| `MCP_URL` | `CEO_MCP_URL` | Provisioned |
| `EMAIL_REVIEW_PROXY_TOKEN` | `EMAIL_REVIEW_PROXY_TOKEN` | Provisioned |
| `ADMIN_EMAIL` | `ADMIN_EMAIL` | Provisioned |
| `TURSO_AUTH_TOKEN` | `CEO_EMAIL_TURSO_AUTH_TOKEN` | **Missing — create a database-scoped token for this Handler database and add it securely** |

Other required runtime bindings: Queue producer and consumer, private R2 buckets, KV namespace, Access team domain and AUD, Turso database URL, and Workers AI binding (AI remains disabled).

## Release blockers

1. Create a database-scoped Turso auth token for `im-the-ceo-email-handler`; add it to the Secret Store as `CEO_EMAIL_TURSO_AUTH_TOKEN`, then bind it as `TURSO_AUTH_TOKEN`.
2. Configure the queue consumer with a bounded retry policy and `im-the-ceo-email-dlq`; enable it only after the Turso token and `/readyz` pass.
3. Obtain explicit domain authorization and provision an eligible root domain in the dedicated CEO account; enable Email Routing and create/verify the exact recipient rule with a `worker` action targeting `im-the-ceo-email-handler`.
4. Run a live inbound test with text, HTML and supported attachments; verify raw R2 object, document objects, queue receipt, DB case, classification event, department assignments, MCP context, dashboard rendering, response draft, HTML preview and PDF download.
5. Implement and independently test the autonomous GM and WQC review execution path in CEO MCP. GM and WQC must review the same immutable report/draft version and content hash. Neither may authorize CEO-reserved actions.
6. Configure an independent CEO-owned outbound email provider/domain and sender authentication. No Operava SES or Operava mail credentials may be used. Outbound delivery remains disabled until this is complete.
7. Verify Dashboard Worker deployment, Cloudflare Access policy, MFA enforcement and exact CEO identity.
8. Complete security, regression, retry, duplicate-message, malicious MIME, attachment size, HTML injection, PDF integrity and end-to-end tests.

## Current release decision

**Not production-ready.** The current Email Handler bundle was deployed directly through the connected Cloudflare control plane in the dedicated CEO account and verified through Worker service metadata. It exports `fetch`, `email`, `queue` and `scheduled`, and includes PostalMime, rules-based categorization, department-specific response defaults, branded HTML, and paginated draft PDF generation. GitHub Actions still lacks `CLOUDFLARE_API_TOKEN`, so its automatic deployment step skips; this did not prevent the direct Cloudflare deployment.

The deployed Worker has a Queue producer but no Queue consumer. The Handler Turso database-scoped token `CEO_EMAIL_TURSO_AUTH_TOKEN` is missing, so database-backed case persistence and response drafting remain unavailable. The dedicated CEO Cloudflare account has no Email Routing zone, destination or rule. The existing `jelvan.space` zone belongs to the separate Lead Master Web App account and the registrar still delegates to Spaceship; do not change its Zoho catch-all or route CEO mail through that account. A separately owned root domain must be authorized and delegated to the CEO account before a live test address can be issued. The Dashboard Worker is not deployed. GM/WQC deterministic source gates and tests exist, but model-backed agent execution, durable Cloudflare process state, outbound provider setup and live end-to-end mail tests remain release blockers.
