# CEO MCP — Engineering Handover

## Ownership split
- This repository owns MCP Worker, database schema, report governance, CEO-private memory, DIOLE approval and audit.
- DevJel/CEO_DASHBOARD- owns UI, Cloudflare Access, browser caching and dashboard-to-MCP client.
- Dashboard never receives Turso credentials or GM/WQC tokens.

## Endpoints
- MCP: https://im-the-ceo-mcp.imtheceomcp.workers.dev/mcp
- Liveness: https://im-the-ceo-mcp.imtheceomcp.workers.dev/healthz
- Readiness: https://im-the-ceo-mcp.imtheceomcp.workers.dev/readyz
- Database: ceo-dashboard in Sydney.

## Secrets Store contract
- TURSO_DATABASE_URL: dedicated CEO DB URL.
- TURSO_DATABASE_TOKEN: database-scoped read/write token.
- CEO_DASHBOARD_CLIENT_TOKEN: dashboard Worker only.
- GM_REVIEW_TOKEN: GM runtime only.
- WQC_REVIEW_TOKEN: WQC runtime only.
Values are write-only and must never be exported. PayMongo secrets are not bound to this Worker.

## Implemented in this change set
- Migration 0002 indexes were applied non-destructively.
- Combined overview SQL was executed through Turso and returned all expected bounded JSON projections.
- Worker source now allowlists the CEO Turso host, compares token digests, minimizes overview data, limits request bodies and recalculates publication from both independent review rows.
- The runtime Turso token previously returned HTTP 404 against the new CEO database. Recheck /readyz after updating the token.
- Worker must be redeployed after review and CI passes.

## Outstanding release gates
1. Update TURSO_DATABASE_TOKEN with a database-scoped token for ceo-dashboard and verify /readyz 200.
2. Confirm TURSO_DATABASE_URL points to the dedicated CEO database.
3. Run authenticated smoke and concurrent-review tests.
4. Provision GM and WQC credentials only to their separate runtimes.
5. Configure CEO-only Cloudflare Access for the Dashboard.
6. Deploy Dashboard only after Access issuer/audience and hostname are configured.
7. Verify Dashboard /readyz and authenticated /api/readiness.

Do not mark production-ready until every gate is evidenced.


## Additional hardening completed
- Migrations 0003–0006 applied: database rejects direct approved-report inserts, stale/mismatched reviews, duplicate reviewer decisions, review edits/deletes and approved-content mutation.
- Database triggers require two distinct same-version/hash approvals before a report can transition to approved.
- Audit rows for report submission/review/status, CEO memory creation and DIOLE approval are inserted atomically by database triggers.
- All executive write endpoints require idempotency keys; completed responses replay for 30 days. Processing claims fail closed for manual reconciliation.
- GM/WQC are denied access to the aggregate CEO dashboard; CEO private memory and audit remain CEO-only.

- Migrations 0007–0008 additionally protect terminal report rows from status/content changes and deletion, and replace overlapping indexes with compact partial indexes.
- EXPLAIN QUERY PLAN checks confirmed the dashboard's open inbox/risk, unread notifications, project ordering and report-review queries use the intended indexes.
- The combined dashboard SQL was executed against the dedicated database and returned all nine expected JSON projection columns.
