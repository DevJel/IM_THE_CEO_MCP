# CEO MCP HTTP API

## Deployment boundary
- Worker: im-the-ceo-mcp in Cloudflare account IM THE CEO MCP.
- Transport: stateless JSON-RPC request/response over HTTPS at POST /mcp.
- Liveness: GET /healthz; this confirms only that the Worker can respond.
- Readiness: GET /readyz; this tests database connectivity using the Worker-held Turso token and returns only a minimal status.
- Database: dedicated ceo-dashboard, Sydney region.
- Runtime secrets: Cloudflare Secrets Store bindings. Never put values in source, Wrangler vars, browser code or logs.

## Authentication and roles
Send Authorization: Bearer <service-token>. The Worker derives role from one of three independent Secrets Store credentials:
- CEO_DASHBOARD_CLIENT_TOKEN: CEO dashboard and CEO-only actions.
- GM_REVIEW_TOKEN: General Manager review identity.
- WQC_REVIEW_TOKEN: Work Quality Checker review identity.

The role is never accepted from JSON. Token comparison uses SHA-256 digests and constant-time byte comparison. GM/WQC cannot read the aggregate CEO dashboard, CEO private memory or CEO audit feed. Department agents are not provisioned with these service tokens.

## MCP methods
- initialize, ping
- resources/list, resources/read
- tools/list, tools/call

Resources:
- mcp://ceo/dashboard — CEO only.
- mcp://ceo/private-memory — CEO only; excluded from overview.
- mcp://reports/approved — approved metadata only; exact dual-review hash gate.
- mcp://reports/pending — report queue for CEO/GM/WQC.
- mcp://learning/approved — approved DIOLE lessons.
- mcp://audit/recent — CEO only.
- mcp://organization/departments — CEO-only canonical department-key directory.
- mcp://directives/recent — CEO-only read-only executive directive register.

Read-only tools:
- get_ceo_dashboard — CEO only.
- get_company_policy_stack.
- check_approval_required.

## REST endpoints
| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | /v1/dashboard | CEO | Bounded executive summary |
| GET | /v1/reports?status=pending | CEO, GM, WQC | Pending review queue |
| GET | /v1/reports | Authenticated | Dual-approved report metadata |
| GET | /v1/reports/{id} | CEO, GM, WQC | Report detail and reviews |
| POST | /v1/reports | CEO | Submit report for review |
| POST | /v1/reports/{id}/reviews | GM or WQC token | Independent review |
| POST | /v1/ceo/private-memory | CEO | Store CEO-only private memory |
| POST | /v1/learning | CEO | Approve DIOLE lesson |

## Idempotency contract
Every POST write endpoint requires Idempotency-Key with 16–128 safe characters; clients should use a random UUID per logical action. Retry the same logical action with the same key. The server replays the original status/body for the same actor and action. Reusing a key across actors/actions returns 409. A processing claim returns 409 until reconciled; never retry with a new key while outcome is uncertain. Completed keys are retained for 30 days and pruned on later writes; unresolved processing claims are not automatically pruned.

## Report gate
1. CEO submits content; server computes SHA-256 and creates version 1 in pending_review.
2. GM and WQC submit separate decisions using their own service credentials.
3. Each review must reference the exact report ID, version and SHA-256.
4. A rejection/change request blocks the report.
5. Publication requires two distinct approved reviewer roles on the same version and hash.
6. Database triggers independently enforce pending-only review insertion, unique reviewer decisions, dual approval, immutable reviews, terminal report immutability and no report deletion.
7. Database triggers create audit events atomically with report submission, review and status changes.
8. Dashboard/report resource queries return approved records only.

## Data and storage behavior
- Overview is one SQL statement with nine bounded projections.
- Dashboard lists return metadata only; full report content is only available from report detail.
- CEO private memory is never included in overview.
- Binary attachments must use a separately permissioned object store; Turso stores only opaque references/hashes.
- MCP business responses are no-store.
- Database migrations 0001–0008 are ordered; never edit an applied migration.
- Audit/review history is retained; idempotency response records have a 30-day retention window.

## Safety notes / scope
- The Worker does not yet expose the complete filesystem-backed config tree from the original stdio MCP server.
- Department and directive mutation workflows are not enabled.
- The dashboard remains read-only; no payment, directive or consequential decision action is exposed.
- GM/WQC credentials must be provisioned only to their respective reviewer runtimes.
- Production readiness requires /readyz 200, role-isolation tests, idempotency replay tests, concurrent-review tests and Cloudflare Access on the dashboard.
