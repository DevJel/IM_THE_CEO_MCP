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
