# IM THE CEO MCP — Operations Manual

## Daily operations
1. Check Worker liveness at /healthz.
2. Check database readiness at /readyz. Liveness does not imply readiness.
3. Check current GitHub Actions before deploying.
4. Review Worker errors and latency without logging request bodies, tokens or private-memory values.
5. Review audit events using the CEO-only resource.

## Deploy
1. Review the PR and migration state.
2. Confirm dedicated Turso URL/token secrets exist in the account Secrets Store.
3. Confirm the URL is the ceo-dashboard Sydney endpoint and the token is scoped only to this DB.
4. Run npm install, npm run build, node --check cloudflare/worker.js and Wrangler dry-run.
5. Deploy only after CI passes and review is complete.
6. Run cloudflare/SMOKE-TESTS.md against the deployed endpoint.
7. Record deployment version and acceptance evidence in HANDOVER.md.

## Database migrations
- Apply migrations in numeric order.
- Never edit an applied migration; add a new numbered migration.
- Back up before schema changes.
- Avoid destructive DDL and data rewrites.
- Verify indexes and run the documented overview query after migration.
- Keep delete protection and append-only audit triggers enabled.

## Secret rotation
- Rotate one credential at a time.
- Update Secrets Store directly; never paste credentials into chat, GitHub, logs or Wrangler vars.
- Recheck /readyz after Turso token rotation.
- Recheck authenticated MCP calls after service-token rotation.
- GM and WQC tokens are independent and must never be swapped/shared.
- PayMongo secrets are intentionally not bound to this Worker.

## Report review incident
If an approved report is missing either reviewer approval for the same version/hash, treat it as unpublished. Preserve audit/review rows. Do not manually change status. Investigate report ID/version/hash, correct code with a reviewed migration, and rerun one-reviewer, duplicate-review, stale-hash and concurrent-review tests.

## Data incident
1. Revoke/rotate affected credentials.
2. Restrict or disable the affected route if exposure is suspected.
3. Preserve deployment metadata and append-only audit evidence.
4. Identify accessed records from metadata without exporting unnecessary private content.
5. Restore from a verified backup if integrity is affected.
6. Record scope, containment, recovery and follow-up controls.

## Backup and recovery
Use Turso-supported backup/export and verify restore in a separate non-production database. Keep backup access separate from runtime credentials. Never use LeadMASTER database or credentials for CEO systems.

## Troubleshooting
- /healthz 200 and /readyz 503: Worker is alive but database URL/token or access is not ready.
- MCP 401: check the dedicated caller token binding.
- MCP 403: expected for role/resource boundary violations; do not broaden permissions.
- Report remains pending after two approvals: compare exact version/hash and both reviewer roles; inspect audit rows; never force status.
- Dashboard has no data: check MCP readiness and the dashboard token binding; do not insert sample data to hide an outage.


## Idempotent write operations
All POST write endpoints require an Idempotency-Key header. Generate a random UUID per logical action and reuse that same key for retries of that action. Never generate a new key merely because a request timed out. If the API returns HTTP 409 with a processing/reconciliation message, inspect the idempotency row and audit trail before proceeding. The server retains completed keys for 30 days and prunes expired keys during subsequent writes.

## Database governance triggers
Migrations 0003–0006 enforce report review matching, immutable reviewer decisions, dual-approval publication, approved-report immutability and atomic audit writes. Do not disable or bypass these triggers. A failed trigger is a security guard, not an operational inconvenience.

## Space and query efficiency
- Keep dashboard projections bounded and metadata-only.
- Use partial indexes for active/open/unread subsets where that matches the actual query.
- Avoid duplicate indexes with the same leading columns; index storage is a real cost.
- Run EXPLAIN QUERY PLAN for high-frequency dashboard queries before adding indexes.
- Do not store files/blobs in this database; use object storage and opaque references.
- Idempotency responses are pruned after 30 days on write; audit and reviewed report history are intentionally retained.

## Observability privacy
Do not enable invocation logs, request/response body capture or persistent traces for the CEO MCP Worker. Query-string redaction must remain enabled. If troubleshooting requires temporary diagnostics, use sanitized aggregate metrics and remove any temporary instrumentation before release.
