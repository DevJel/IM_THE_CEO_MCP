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
- TURSO_DATABASE_URL: dedicated CEO DB URL; updated and active.
- TURSO_DATABASE_TOKEN: must be database-scoped read/write for ceo-dashboard; current value is write-only and not verified.
- CEO_DASHBOARD_CLIENT_TOKEN: dashboard Worker only.
- GM_REVIEW_TOKEN: GM runtime only.
- WQC_REVIEW_TOKEN: WQC runtime only.
Values are write-only and must never be exported. PayMongo secrets are not bound to this Worker.

## Implemented and verified
- Worker deployed as im-the-ceo-mcp; liveness GET /healthz returns HTTP 200.
- Latest MCP branch CI passes Node build, Worker syntax and Wrangler dry-run.
- Migrations 0001–0008 are applied to the dedicated database.
- Overview SQL returns nine bounded JSON projections in one database request.
- EXPLAIN QUERY PLAN confirms the active inbox/risk, unread notification, project ordering and report-review queries use their intended indexes.
- Database triggers enforce pending-only review insertion, one immutable decision per reviewer, dual same-version/hash approval, terminal report immutability, no report deletion and atomic audit writes.
- All executive write endpoints require Idempotency-Key; completed response replays are retained 30 days.
- Aggregate CEO dashboard, private memory and audit resources are CEO-only. GM/WQC can access only their review-related resources.
- Worker source host-allowlists the CEO Turso endpoint, hashes service tokens for constant-time comparison, limits request bodies and minimizes projections.

## Outstanding release gates
1. Replace TURSO_DATABASE_TOKEN with a database-scoped read/write token for ceo-dashboard.
2. Verify deployed /readyz returns HTTP 200.
3. Run authenticated smoke tests, including role isolation, idempotency replay and concurrent-review tests.
4. Provision GM and WQC credentials only to their separate runtimes.
5. Configure CEO-only Cloudflare Access for the Dashboard.
6. Deploy Dashboard only after Access issuer/audience and MCP readiness are configured.
7. Verify Dashboard /readyz and authenticated /api/readiness.

Do not mark production-ready until every gate is evidenced.

- Wrangler configuration keeps invocation logs, log persistence and traces disabled, redacts query strings and retains only 10% sampled metrics.

## Database recovery posture
- Turso delete protection is enabled on ceo-dashboard.
- Turso organization-level deleted database/group recovery is enabled.
- This is deletion recovery, not proof of a verified point-in-time backup. Before production data is loaded, establish a scheduled backup/export and test restore into an isolated database.
