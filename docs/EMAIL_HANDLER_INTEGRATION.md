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

## Live secret and account mapping

Cloudflare Secrets Store bindings are account-scoped; a Worker cannot bind directly to a Secret Store in another Cloudflare account.

Verified current MCP account configuration:
- Account: IM THE CEO MCP (c4fb0f1a45448747477cfc2749ab22ab).
- Store: default_secrets_store (5ee7e9a0c61143849ce9e226fdd30393).
- Secret names MCP_TOKEN and MCP_URL exist and are active; their values are write-only.
- MCP Worker binding EMAIL_HANDLER_TOKEN maps to the target-store secret MCP_TOKEN. This is the compatibility name expected by the MCP role resolver.

Verified current Email Handler configuration:
- Worker: ceo-dashboard-emailhandlers-worker in Jelvan - Business - Operava.
- Its MCP_TOKEN binding points to the Operava account Secret Store, not the target MCP account store.
- Its MCP_URL is currently a plain-text binding pointing to the bridge workers.dev URL.
- The bridge Worker has a service binding to the core MCP Worker, but its workers.dev subdomain is disabled.
- The Email Handler source currently treats MCP_URL as a string; if changed to a Secrets Store binding, source code must call await env.MCP_URL.get().

Do not assume that the two MCP_TOKEN values match; Cloudflare does not reveal secret values for comparison. Do not assume that the target MCP_URL secret is shared with the Operava account.

Before enabling the integration, provision the same dedicated high-entropy, least-privilege email-handler token in both account stores using a controlled secret-management process, bind the target MCP Worker alias EMAIL_HANDLER_TOKEN to target MCP_TOKEN, bind the Email Handler MCP_TOKEN to its local Operava-store copy, and verify the positive and negative authentication tests. The endpoint URL must be reachable; either enable and verify the bridge endpoint or use the approved core MCP endpoint. Store the Email Handler URL in its local account Secret Store and update source code to resolve it with .get(). Never put token values in GitHub, Wrangler vars, logs or chat.

## Governance

- No CEO private-memory resource is returned.
- No browser-supplied role is accepted.
- No employee data is returned by this endpoint.
- Department contexts are guidance, not approvals.
- Employment disclosure, legal positions, pricing/contract commitments, payment changes and security matters require authorized human review.
- The email Worker owns inbound email cases, assignments, response timing and delivery state in its isolated D1 database.
