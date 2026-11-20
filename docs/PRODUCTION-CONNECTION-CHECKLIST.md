# Production connection checklist — CEO Dashboard + MCP

## Provision the dedicated Turso token
The database schema is already installed in `ceo-dashboard` (Sydney: `aws-ap-southeast-2`) and delete protection is enabled.

The currently bound `TURSO_DATABASE_TOKEN` returns HTTP 404 when the deployed MCP Worker uses it against the new database. The runtime therefore cannot access the database yet. The value is write-only in Cloudflare Secrets Store, and the connected Turso integration does not expose a token-creation action.

Create a **database-scoped read/write token for `ceo-dashboard` only** in Turso:
1. Open Turso organization → Databases → `ceo-dashboard`.
2. Create an authentication token with read/write access, scoped only to this database.
3. In Cloudflare account `IM THE CEO MCP` → Secrets Store → `default_secrets_store`, update the existing `TURSO_DATABASE_TOKEN` secret with that token.
4. Do not send the token in chat, commit it, or put it in a Wrangler vars file.
5. Recheck `https://im-the-ceo-mcp.imtheceomcp.workers.dev/readyz`. It must return HTTP 200 with `database: reachable`.

Do not reuse the LeadMASTER database token or URL.

## Enable CEO-only Cloudflare Access
Cloudflare Access is currently not enabled in the dedicated account. The Dashboard Worker deliberately rejects all API requests until this is configured.

1. Enable Cloudflare Zero Trust / Access for the account.
2. Choose the team's Zero Trust subdomain (the team name is account-wide; do not assume it should match the Worker subdomain).
3. Create a self-hosted Access application for the eventual CEO Dashboard hostname.
4. Add an allow policy for the CEO identity only. Do not use an everyone/allow-all policy.
5. Copy the Access team domain and application AUD tag into the Dashboard Worker's `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` vars.
6. The Worker also checks the verified Access email against the server-side `ADMIN_EMAIL` Secrets Store binding.

The Dashboard Worker source and Secrets Store bindings are in the dashboard PR. It is not deployed yet; deploy only after the Access app, hostname and vars are configured.

## Reviewer credential distribution
- `GM_REVIEW_TOKEN` is for the General Manager runtime only.
- `WQC_REVIEW_TOKEN` is for the Work Quality Checker runtime only.
- `CEO_DASHBOARD_CLIENT_TOKEN` is for the dashboard backend client only.
Never distribute all three credentials to a shared agent, browser, or department runtime.

## Final acceptance checks
- `/healthz` returns HTTP 200 (Worker liveness).
- `/readyz` returns HTTP 200 (Turso authenticated connectivity).
- Unauthenticated `POST /mcp` returns HTTP 401.
- Authenticated CEO MCP discovery succeeds.
- GM and WQC can only review using their own identities.
- A report remains unpublished after only one approval.
- A report publishes only after both reviewer roles approve the same version and SHA-256 hash.
- CEO private memory is denied to GM, WQC and department credentials.
- Dashboard `/api/*` requires valid Access JWT and CEO email match.
- Every consequential write has a preview/confirmation/idempotency/audit path before it is enabled.
