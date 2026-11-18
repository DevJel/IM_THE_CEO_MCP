# IM THE CEO MCP — Technical Documentation

## Purpose and ownership
This repository owns the executive MCP service, CEO-only memory boundary, executive database contract, report governance and approved organizational learning. It does not own the dashboard UI.

Runtime source of truth: cloudflare/worker.js, deployed as im-the-ceo-mcp in the dedicated IM THE CEO MCP Cloudflare account. The existing Node.js stdio server is a separate local/agent transport. The dashboard connects only to the authenticated HTTP JSON-RPC endpoint.

## Architecture and trust boundaries
- Dashboard Worker is a client and has no direct database access.
- MCP Worker is the only application service allowed to query the CEO database.
- Browser receives no Turso credentials, MCP tokens or reviewer credentials.
- GM and WQC are distinct service identities. Request JSON cannot select a role.
- CEO private memory is accessible only with the CEO dashboard credential.
- Department agents do not inherit CEO private memory.

## Database
- Database: ceo-dashboard
- Region: aws-ap-southeast-2 (Sydney)
- Engine: libSQL/Turso; delete protection enabled.
- Migration 0001 creates the executive entities and append-only audit triggers.
- Migration 0002 adds query indexes and a unique review constraint.
- Database URL is host-allowlisted to ceo-dashboard-devjel.aws-ap-southeast-2.turso.io.
- Runtime token must be read/write and scoped only to this database.

### Data minimization
Dashboard projections return bounded lists and metadata. They omit inbox body, report body, private-memory content and secrets. CEO private memory has a dedicated resource and is not included in overview. Binary attachments must live in a separately permissioned object store; store only opaque object IDs, hashes, media type, size and retention metadata in Turso. Never store credentials in business tables.

### Query efficiency
Executive overview is one SQL statement with bounded subqueries and JSON aggregation, not one query per widget. Migration 0002 indexes status/date and access paths. Add indexes only when justified by a query plan or measured workload.

## API contract
- GET /healthz: liveness only.
- GET /readyz: authenticated database connectivity check; 200 only when Turso is reachable.
- POST /mcp: JSON-RPC initialize, ping, resources/list, resources/read, tools/list and tools/call.
- GET /v1/dashboard: compact executive projection.
- GET /v1/reports: approved or pending report queue.
- GET /v1/reports/{id}: report detail and version-bound reviews.
- POST /v1/reports: CEO-only report submission.
- POST /v1/reports/{id}/reviews: GM/WQC-only review.
- POST /v1/ceo/private-memory: CEO-only private memory write.
- POST /v1/learning: CEO approval of a DIOLE lesson.

MCP business responses are no-store. No private memory, prompts or secrets are placed in tool descriptions.

## Review invariant
A report is publishable only when both distinct reviewer roles approve the same report ID, version and SHA-256 content hash. A unique database index prevents multiple decisions by one role for that report version. Rejection/change request blocks publication. Changed content requires a new version and new reviews.

## Security controls
HTTPS-only endpoint allowlists; Secrets Store runtime bindings; digest-based constant-time token comparison; strict role/resource allowlists; request-size and JSON content-type checks; append-only audit triggers; generic server errors; no public wildcard CORS. Dashboard private cache is short-lived; private memory is browser no-store.

## Readiness and release gates
A Worker upload is not production readiness. Require /healthz 200, /readyz 200, unauthenticated MCP 401, role-isolation tests, two-person same-version/hash report approval, CEO-memory denial to non-CEO identities, audit verification, security tests and load tests.

See MANUAL.md, HANDOVER.md, AI-INSTRUCTIONS.md and cloudflare/SMOKE-TESTS.md.


Addendum — database-enforced governance and idempotency

Migrations 0003–0006 add database-level guards: reviews must match a pending report's exact version/hash; a reviewer decision is immutable; approved reports cannot have content/hash/version changed; direct insertion as approved is blocked; and an approval status transition requires two distinct reviewer roles on the same version/hash. Write-side audit events are emitted by SQL triggers in the same statement transaction as report submission, review, status transition, CEO private-memory creation and DIOLE approval. Audit triggers are append-only.

All write endpoints require an Idempotency-Key header containing 16–128 safe characters. The API stores the original response and replays it for the same actor/action/key. Keys are retained for 30 days; expired keys are pruned on the next write. A request left in processing after an unexpected failure is blocked with HTTP 409 until an operator reconciles it against the database and audit trail. Never submit a new key to work around an uncertain outcome.

The aggregate CEO dashboard resource and /v1/dashboard are CEO-only. GM/WQC can read the report queue and their permitted review details, but cannot read the executive dashboard or CEO private memory.

Additional migrations 0007–0008 protect terminal report states/content and prevent report deletion, then replace overlapping indexes with smaller partial indexes tailored to actual overview queries. Query-plan checks confirmed the open inbox, open risk, unread notification, project ordering and report-review lookups use their intended indexes. The overview SQL was tested and returns nine bounded JSON projections in one database request.

## Observability privacy
Cloudflare Worker invocation logs, log persistence and traces are disabled in Wrangler configuration. Query-string redaction is enabled and metrics sampling is limited to 10%. Do not enable request/response body logging for this service. Use liveness/readiness endpoints and aggregate platform metrics for routine checks.
