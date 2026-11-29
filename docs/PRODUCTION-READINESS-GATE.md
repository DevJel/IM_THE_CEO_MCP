# Production Readiness Gate — IM_THE_CEO_MCP

**Status: RELEASE BLOCKED until every P0 gate below is evidenced.** This document records verified infrastructure observations and the required acceptance procedure. It does not claim that a check has passed merely because a secret name or resource exists.

## Verified baseline (2026-11-29)

- Canonical repository: `DevJel/IM_THE_CEO_MCP`, default branch `main`.
- Core Worker configuration names the Worker `im-the-ceo-mcp` and pins the designated Cloudflare account ID `c4fb0f1a45448747477cfc2749ab22ab`.
- Core Worker config binds `TURSO_DATABASE_URL`, `TURSO_DATABASE_TOKEN`, `CEO_DASHBOARD_CLIENT_TOKEN`, `GM_REVIEW_TOKEN`, `WQC_REVIEW_TOKEN`, and `EMAIL_HANDLER_TOKEN` from the designated account's Secrets Store.
- A Turso database named `ceo-dashboard` exists in `aws-ap-southeast-2`. Existence does not prove the runtime token works.
- The database contains executive, approval, idempotency and audit tables, including append-only audit triggers. Automation-specific durable job tables and end-to-end runtime behavior have not been proven.
- The designated Cloudflare account has a Secrets Store. Its inventory did not include `EMAIL_REVIEW_PROXY_TOKEN`.
- The Access application observed for `ceo-dashboard.imtheceomcp.workers.dev` currently allows the `operavaglobal.com` email domain. That is broader than an exclusive CEO policy.
- The CEO Dashboard Worker was not present in the designated account's Worker inventory at the time of review.
- The Email Handler's checked-in Wrangler configuration targets a different Cloudflare account and references a different Secrets Store and test R2/Queue resources. Do not change only its account ID: migrate/create resources and bindings deliberately first.

## P0 — release blockers

- [ ] **CEO identity gate:** Replace domain-wide Access inclusion with the exact CEO identity (or an explicitly approved CEO identity group); require MFA; verify denial for a second Operava-domain user, an unauthenticated user, and a user without the required MFA posture. Do not place the CEO email address in source control.
- [ ] **Dashboard deployment:** Deploy the reviewed Dashboard Worker into account `c4fb0f1a45448747477cfc2749ab22ab`; verify its route, assets, health endpoint and Access protection. Do not announce availability before live tests pass.
- [ ] **Turso authentication:** Verify the exact database URL and token from the Core Worker runtime using a least-privilege database-scoped token. Perform a read-only health query and a transaction rollback test. Never print token values in logs or tool output.
- [ ] **Secret parity:** Confirm required secret bindings exist in the designated account and each Worker maps the intended binding to the intended secret. Provision `EMAIL_REVIEW_PROXY_TOKEN` only after its consumer and rotation procedure are confirmed. Never copy secret values into GitHub.
- [ ] **MCP authentication:** Test missing, malformed, expired, wrong-audience, wrong-role and replayed credentials. Use constant-time secret comparison where applicable; prefer short-lived signed assertions with audience, issuer, expiry and unique token ID for service-to-service delegation.
- [ ] **Reviewer isolation:** CEO, GM and WQC identities/credentials must be distinct. GM/WQC cannot invoke CEO decision tools; department agents cannot invoke reviewer or CEO tools.
- [ ] **High-impact authorization:** Enforce CEO approval server-side for CEO-reserved actions. A UI button, agent instruction, email or worker-side boolean is never authorization.
- [ ] **Audit integrity:** Confirm audit events are append-only, actor-attributed, timestamped, correlated to request/job IDs, and do not store raw secrets, OTPs or unnecessary personal data.
- [ ] **Data safety:** Verify backups/restore procedure, retention, deletion policy, encryption, and access scopes before moving email payloads or private memory.

## P1 — operational readiness

- [ ] Durable automation job state: queued, claimed, running, awaiting_review, retry_scheduled, succeeded, failed, cancelled, dead_lettered.
- [ ] Idempotency keys scoped by tenant/department/action; enforce unique constraints at the database boundary.
- [ ] Lease/claim protocol prevents two consumers executing the same job concurrently.
- [ ] Bounded retries with exponential backoff and jitter; poison jobs move to a dead-letter queue.
- [ ] Per-step timeout, overall deadline, cancellation, compensation/rollback and manual replay controls.
- [ ] Workflow version and immutable execution input/output references recorded for reproducibility.
- [ ] Independent WQC review and GM review are separate decisions, not agent self-approval.
- [ ] Approval requests expire; approval is bound to a specific action hash, actor, scope and expiry; changed payload requires fresh approval.
- [ ] Rate limits, request size limits, schema validation, SSRF protections, outbound host allowlists and tool-level authorization.
- [ ] Redacted structured logs, metrics, alerting, error budgets and incident runbook.
- [ ] Dependency lockfile, vulnerability scan, static analysis, unit/integration tests and deployment rollback verified.

## Department execution contract

Every department must register: department ID; owner; permitted MCP tools; agent IDs and roles; input/output schemas; data classification; memory namespace; approval policy; rate limits; timeout; retry policy; escalation target; retention; and audit event types.

Automation agents (Planner, Workflow Architect, Integration, Execution, Monitoring, Recovery, Optimization, Reporting) are role labels, not implicit permissions. Every action must be checked against a server-side allowlist and the authenticated caller's department scope.

## Required negative tests

1. HR agent attempts to call Automation-only tool → denied.
2. Automation agent attempts CEO decision tool → denied.
3. GM credential attempts CEO approval endpoint → denied.
4. WQC attempts to approve its own review → denied.
5. Same idempotency key submitted concurrently → one execution only.
6. Expired or changed approval payload → rejected.
7. Worker retries a non-idempotent external action → no duplicate side effect.
8. Malformed JSON, oversized body, unknown tool and untrusted URL → rejected safely.
9. Turso unavailable → fail closed for approval-sensitive operations; no false success.
10. Audit store unavailable → sensitive state transition blocked or placed in a durable fail-closed queue; never silently proceed without required evidence.

## Email Handler migration gate

The Email Handler is a separate deployment concern. Before moving it into the CEO account:
1. Inventory current account resources, bindings, custom domains, routes, queue consumers, R2 objects, KV namespaces, AI bindings, schedules and secret names.
2. Create target-account resources with production names; configure lifecycle, encryption, retention and least privilege.
3. Copy data with checksums and counts; preserve message IDs, ticket IDs, timestamps and idempotency keys.
4. Deploy in shadow mode; compare classification, routing and queue outcomes without sending external replies.
5. Verify SES sending identity and inbound routing independently; do not break Operava DNS/MX or email routing.
6. Cut over with a rollback window and documented DNS/Worker rollback steps.
7. Delete old resources only after explicit reconciliation and signed acceptance.

## Release evidence required

Attach to the release record: commit SHA; deployed Worker versions; Access policy export; secret-name/binding matrix (never values); Turso health result; migration reconciliation counts; test run links; negative-test evidence; dashboard screenshots; rollback test; and approver identity.

**Release rule:** any unchecked P0 item means the system remains NOT production-ready. Do not label it production-ready based on deployment success alone.
