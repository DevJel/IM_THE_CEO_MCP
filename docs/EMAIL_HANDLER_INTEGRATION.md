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
- Secret names EMAIL_HANDLER_TOKEN, MCP_TOKEN and MCP_URL exist and are active; values are write-only.
- The MCP Worker code resolves the EMAIL_HANDLER_TOKEN binding as the email_handler actor. The source wrangler.jsonc intentionally binds this environment name to the dedicated target-store secret named EMAIL_HANDLER_TOKEN, not the broader MCP_TOKEN.
- A read-only live binding inspection on 2026-11-21 found configuration drift: the deployed EMAIL_HANDLER_TOKEN binding currently points to target-store MCP_TOKEN. The source config expects the dedicated EMAIL_HANDLER_TOKEN secret and must be redeployed after verifying that its value matches the restricted Operava-side MCP_TOKEN copy. Secret values are write-only, so parity cannot be inferred from metadata.

Verified current Email Handler configuration:
- Worker: ceo-dashboard-emailhandlers-worker in Jelvan - Business - Operava.
- Its MCP_TOKEN and MCP_URL bindings point to the Operava account Secret Store, not the target MCP account store; this is required because Secrets Store bindings are account-scoped.
- The deployed MCP_URL is a Secrets Store binding. The repository's current Wrangler config still declares it as a plaintext vars.MCP_URL; this PR aligns source configuration with the deployed secret-binding model.
- The bridge Worker has a service binding to the core MCP Worker and its workers.dev subdomain is enabled (verified 2026-11-21). Its deployed script transparently forwards the full incoming Request through the MCP service binding, including the department-context REST path.
- The MCP department-context REST route is static and does not query Turso. The MCP /readyz database failure is therefore a separate dashboard/full-readiness blocker, not proof that this one route fails. The previously observed case event still records restricted_CEO_MCP_connection_unavailable; the deployed EMAIL_HANDLER_TOKEN-to-MCP_TOKEN alias mismatch is the leading authentication hypothesis, but token values are write-only and a positive authenticated smoke test remains required.

Do not assume that the two MCP_TOKEN values match; Cloudflare does not reveal secret values for comparison. Do not assume that the target MCP_URL secret is shared with the Operava account.

Before enabling the integration, provision the same dedicated high-entropy, least-privilege email-handler token in both account stores using a controlled secret-management process: target MCP binding EMAIL_HANDLER_TOKEN must resolve to target-store secret EMAIL_HANDLER_TOKEN, while the Operava Email Handler binding MCP_TOKEN resolves to the local Operava-store copy named MCP_TOKEN. The two values must match, but cannot be compared through Cloudflare metadata because values are write-only. Verify positive and negative authentication tests. Keep the endpoint URL in the Operava account Secret Store and resolve it with await env.MCP_URL.get(); do not place it in plaintext Wrangler vars. Never put token values in GitHub, Wrangler vars, logs or chat.

The Email Handler must remain in the Operava account while its inbound Email Routing zone and route are owned there. The MCP core, MCP bridge and CEO Dashboard belong in the dedicated IM THE CEO MCP account. Do not move or duplicate the email-routing Worker until the mail-routing zone ownership and forwarding path are deliberately migrated.

## Database cutover safety

The live Email Handler currently uses the Operava D1 binding EMAIL_DB; the repository source/config is Turso-backed. Do not deploy the Turso config over the live D1 Worker until the existing D1 case/event/assignment/approval data and pending queue/DLQ state have been reconciled and migrated. The 2026-11-21 live inventory found the source queue empty and three messages in its DLQ. Do not replay or delete those messages as part of a deployment.

## Governance

- No CEO private-memory resource is returned.
- No browser-supplied role is accepted.
- No employee data is returned by this endpoint.
- Department contexts are guidance, not approvals.
- Employment disclosure, legal positions, pricing/contract commitments, payment changes and security matters require authorized human review.
- The email Worker owns inbound email cases, assignments, response timing and delivery state in its isolated D1 database.
