# CEO MCP Worker smoke and negative tests

Base URL: `https://im-the-ceo-mcp.imtheceomcp.workers.dev`

Do not paste real credentials into shell history, CI logs, issue comments or documentation. Read tokens from the approved secret manager at runtime.

## Liveness
```bash
curl -i "$MCP_URL/../healthz"
```
Expected: HTTP 200 and `{"ok":true,...}`. This is liveness only; it does not prove database connectivity.

## Database readiness
```bash
curl -i "https://im-the-ceo-mcp.imtheceomcp.workers.dev/readyz"
```
Expected: HTTP 200 with `database: "reachable"`. HTTP 503 means the database URL/token binding is not usable. The response includes only a sanitized status/HTTP code, never credential values.

## Auth boundary
```bash
curl -i -X POST "$MCP_URL" -H 'content-type: application/json' --data '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```
Expected: HTTP 401. No credential must never return a tool list or data.

## MCP initialize and discovery
```bash
curl -sS -X POST "$MCP_URL" -H "authorization: Bearer $CEO_DASHBOARD_CLIENT_TOKEN" -H 'content-type: application/json' --data '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"smoke-test","version":"1"}}}'
curl -sS -X POST "$MCP_URL" -H "authorization: Bearer $CEO_DASHBOARD_CLIENT_TOKEN" -H 'content-type: application/json' --data '{"jsonrpc":"2.0","id":2,"method":"resources/list"}'
```

## CEO-only organization and directive projections
- CEO credential: `resources/read` for `mcp://organization/departments` returns the canonical department directory.
- CEO credential: `resources/read` for `mcp://directives/recent` returns directive metadata only.
- GM and WQC credentials: both resources must return a JSON-RPC error.
- The resources are read-only; no directive create, dispatch, edit or close action is exposed.

## CEO private memory isolation
- CEO credential: `POST /mcp` with `resources/read` for `mcp://ceo/private-memory` should succeed.
- GM and WQC credentials: the same request must return a JSON-RPC error.
- Unauthenticated request: HTTP 401.

## Report gate
1. Submit a test report with CEO credential to `POST /v1/reports`; capture returned ID, version and content hash.
2. Submit an approval with GM credential to `POST /v1/reports/{id}/reviews`. Expect `awaiting_other_reviewer`; report must remain unpublished.
3. Submit an approval with WQC credential for the exact same version and hash. Expect `approved`.
4. Verify `GET /v1/reports` includes the report only after both independent approvals.
5. Try stale hash, stale version, and either reviewer rejecting; each must block publication.
6. Verify audit rows exist for submission and review. Never edit an approved report in place; create a new version and require both reviews again.

## Database and production acceptance
- Verify database reads and writes use the dedicated `ceo-dashboard` URL and a database-scoped token.
- Confirm Cloudflare Secret Store bindings resolve asynchronously and no values appear in logs.
- Verify all protected dashboard APIs pass Cloudflare Access JWT validation.
- Run negative tests for role spoofing, cross-role review, direct report reads, and secret disclosure.
- Verify operational GM/WQC runtimes use only their own credentials. Do not distribute reviewer tokens to the dashboard or general agents.


## Idempotency and database governance
- Every write endpoint without Idempotency-Key must return HTTP 400 and create no business record.
- A valid key with a completed request must replay the same status/body and set x-idempotency-replayed.
- Reusing a key with a different actor or action must return HTTP 409.
- An unresolved processing claim must return HTTP 409; do not retry with a new key until reconciled.
- A reviewer cannot submit a second decision for the same report ID/version/hash.
- A stale report version/hash cannot be reviewed.
- Direct SQL attempt to insert an already-approved report must fail.
- Direct SQL attempt to set report status approved with only one reviewer approval must fail.
- Updating/deleting a review or audit event must fail.
- Updating content/hash/version of an approved report must fail.
- Verify audit events are created by triggers for report submission, review, status change, CEO memory creation and approved DIOLE lessons.
