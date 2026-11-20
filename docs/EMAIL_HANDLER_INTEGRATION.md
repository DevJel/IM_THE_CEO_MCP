# CEO_DASHBOARD_EMAILHANDLERS_WORKER integration

The email intake Worker is a separate service in the Operava business Cloudflare account. It coordinates with this MCP through a narrowly scoped department-context endpoint. It is not granted access to CEO private memory or executive-only resources.

## Endpoint

`GET /v1/email/department-context?departments=hr,compliance,legal&category=employment_verification`

Authorization: `Bearer EMAIL_HANDLER_TOKEN`

The token resolves to the `email_handler` actor. The endpoint accepts one to six allowlisted department identifiers and returns only:
- Department role and operating responsibilities
- Department-specific boundaries and escalation rules
- A category-specific coordination sequence
- Shared guardrails for minimum necessary data and mandatory human approvals

Supported departments: finance, hr, sales, marketing, engineering, operations, support, analytics, legal and compliance.

## Secret setup

Create one high-entropy token using a password manager and store the same value in both Cloudflare accounts:

- **IM THE CEO MCP** Secrets Store: `EMAIL_HANDLER_TOKEN`
- **Jelvan - Business - Operava** Secrets Store: `CEO_MCP_EMAIL_HANDLER_TOKEN`

Both secrets require Workers scope. Bind the first to this Worker as `EMAIL_HANDLER_TOKEN`; bind the second to the email intake Worker as `MCP_TOKEN`. Do not place the token in GitHub, source files, Wrangler vars, logs or chat.

The endpoint is fail-closed until the MCP secret binding exists. The email Worker holds queued replies if it cannot authenticate to this endpoint.

## Governance

- No CEO private-memory resource is returned.
- No browser-supplied role is accepted.
- No employee data is returned by this endpoint.
- Department contexts are guidance, not approvals.
- Employment disclosure, legal positions, pricing/contract commitments, payment changes and security matters require authorized human review.
- The email Worker owns inbound email cases, assignments, response timing and delivery state in its isolated D1 database.
