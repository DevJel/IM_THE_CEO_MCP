# CEO MCP — Synchronization, Idempotency and Storage Policy

## Authoritative write path
MCP Worker is the only application path to Turso. The dashboard is read-only. No client or browser writes directly to the database.

## Read flow
1. Dashboard sends one stateless JSON-RPC request.
2. MCP validates the dedicated service credential and derives the role.
3. MCP runs one bounded overview SQL statement for nine projections.
4. MCP returns only the role-authorized projection with no-store headers.
5. Dashboard Worker and browser apply short-lived, private read caches.

## Write flow
- POST write endpoints require an Idempotency-Key.
- Same actor/action/key returns the saved original response.
- Key collision across actors/actions returns 409.
- An unresolved processing claim returns 409 and must be reconciled against the database and audit trail.
- Completed keys are retained for 30 days; expired keys are pruned during the next write.
- Do not automatically retry writes with a new key.

## Atomic governance
Database triggers create audit events in the same statement transaction as report submissions, reviewer decisions, status changes, CEO memory creation and approved DIOLE lessons. The audit table is append-only. Report publication requires two distinct approvals for the same report ID/version/hash; the database enforces this independently of application logic.

## Storage efficiency
- Overview is one SQL statement and bounded to at most 20 records per collection.
- Large report and inbox bodies are not in the overview.
- Approved report list returns metadata only; full content is available only through the report-detail route.
- Evidence is compact JSON text; binary files must use a separately permissioned object store.
- Partial indexes cover open inbox, open risks and unread notifications.
- Redundant indexes were removed; query plans were checked.
- Audit/review history is retained; only idempotency replay records expire.

## Cache policy
MCP responses are no-store. Caching is performed only at the dashboard edge/browser for safe reads, keyed by authenticated subject. CEO private memory is excluded from overview and browser cache.
