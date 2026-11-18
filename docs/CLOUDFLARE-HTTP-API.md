# CEO MCP HTTP API

## Deployment boundary
- Worker: `im-the-ceo-mcp` in Cloudflare account `IM THE CEO MCP`.
- Transport: stateless JSON-RPC over HTTPS at `POST /mcp` (Streamable HTTP compatible request/response subset).
- Health: `GET /healthz` (non-sensitive liveness only).
- Readiness: `GET /readyz` (checks authenticated Turso connectivity; returns only a sanitized diagnostic).
- Database: dedicated Turso `ceo-dashboard`, Sydney region.
- Secrets: Cloudflare Secrets Store bindings; never put secret values in Wrangler vars, source, browser code, or logs.

## Authentication
Send `Authorization: Bearer <service-token>`. Three separate credentials are bound:
- `CEO_DASHBOARD_CLIENT_TOKEN`: CEO dashboard read and CEO-authorized submissions/private memory.
- `GM_REVIEW_TOKEN`: GM review endpoint only.
- `WQC_REVIEW_TOKEN`: WQC review endpoint only.

The role is derived from the presented credential. A request body cannot choose its role. Never share reviewer tokens with the dashboard or general agents. Rotate by updating the corresponding Secrets Store secret.

## MCP methods
- `initialize`, `notifications/initialized`, `ping`
- `resources/list`, `resources/read`
- `tools/list`, `tools/call`

Resources:
- `mcp://ceo/dashboard`
- `mcp://ceo/private-memory` (CEO only)
- `mcp://reports/approved` (only exact-hash dual-approved reports)
- `mcp://reports/pending` (executive/reviewer credentials)
- `mcp://learning/approved` (approved DIOLE lessons only)
- `mcp://audit/recent` (CEO only)

Read-only tools:
- `get_ceo_dashboard`
- `get_company_policy_stack`
- `check_approval_required`

## REST endpoints
| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/v1/dashboard` | CEO | Executive summary |
| GET | `/v1/reports?status=pending` | CEO, GM, WQC | Pending review queue |
| GET | `/v1/reports` | Authenticated | Dual-approved reports only |
| POST | `/v1/reports` | CEO | Submit report for review |
| POST | `/v1/reports/{id}/reviews` | GM or WQC token | Record independent review |
| POST | `/v1/ceo/private-memory` | CEO | Store CEO-only private memory |
| POST | `/v1/learning` | CEO | Approve a DIOLE lesson |

### Report gate
1. CEO submits content; server computes SHA-256 and creates version 1 as `pending_review`.
2. GM and WQC submit separate decisions using their own service credentials.
3. Each review must reference the exact report ID, version and SHA-256.
4. A rejection or change request blocks the report.
5. Publication requires two distinct approved reviewer roles on the same version and hash.
6. Any future edit must create a new version/hash and invalidate prior reviews. Never mutate an approved report in place.
7. Dashboard/report resource queries return approved records only.

## Safety notes / known scope
- This Worker is an initial authenticated HTTP/API implementation; it does not yet expose the existing filesystem-backed MCP config tree or all write/action workflows.
- No dashboard actions for payments, directives, approvals, or consequential decisions are enabled.
- DIOLE approval is CEO-only in this initial API; automated lesson proposals are not published.
- The report API records reviewer rationale/evidence. Operational identity provisioning for the GM and WQC runtimes remains a deployment prerequisite.
- Add idempotency enforcement and explicit action-preview/confirmation before enabling consequential write endpoints.
