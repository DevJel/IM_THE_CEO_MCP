# Production Readiness Gates

**Status: NOT VERIFIED PRODUCTION-READY.** Documentation and repository metadata do not establish that runtime security or reliability requirements pass.

## Findings from source inspection

- The inspected server entrypoint starts a StdioServerTransport. An authenticated remote HTTP MCP transport was not observed in that entrypoint.
- The company memory resource currently describes a local data/memory directory; it is not evidence of a shared durable tenant-isolated memory service.
- The inspected request handlers did not show a centralized transport identity and per-tool authorization gate. Verify the full repository and enforce this before remote exposure.
- The package scripts and CI must be checked from a clean checkout; the available inspection did not execute build or tests.
- Quick Start references .env.example; verify its presence and ensure it contains placeholders only.
- Existing documentation acknowledges placeholder workflow content and integrations that are not yet bound to live systems.

## Release gates

1. Clean install from committed lockfile and supported runtime; build, lint and all tests pass.
2. Authenticated remote transport where remote clients are required; local stdio use is explicitly trusted and documented.
3. Server-side identity, issuer, audience, expiry, revocation, scope, role and tenant checks for every resource and tool.
4. Separate credentials per client/agent; no agent source-write, deployment, secret-store or policy-admin credentials.
5. Shared transactional memory persistence, migrations, tenant isolation, idempotency, concurrency, backup and restore.
6. Human approval records bound to exact action scope and verified approver identity.
7. Rate limits, payload limits, safe redaction, monitoring, audit integrity and incident response.
8. Real integration tests; no mock or placeholder values in executive reports.
9. Schedule timezone/idempotency and duplicate/retry tests.
10. Threat model, dependency and secret scans, authorization-negative tests, staging smoke tests and human production release approval.

Use precise status labels: documented, implemented, tested, deployed, production-ready. Never claim a higher status without evidence.
