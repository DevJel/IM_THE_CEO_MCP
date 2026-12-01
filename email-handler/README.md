# IM THE CEO Email Handler

A separate email intake and processing service for IM THE CEO. This service is maintained in the IM_THE_CEO_MCP repository and deployed only to the Cloudflare account IM THE CEO MCP.

It is not the Operava Email Handler. It does not use the Operava Cloudflare account, Operava Worker, Operava queues, Operava R2 buckets, Operava D1 database, Operava Secrets Store or Operava GitHub repository.

## Cloudflare resources

- Worker: im-the-ceo-email-handler
- Turso database: im-the-ceo-email-handler (Sydney / ap-southeast-2)
- Queue: im-the-ceo-email-queue
- Dead-letter queue: im-the-ceo-email-dlq
- R2: im-the-ceo-email-raw, im-the-ceo-email-documents
- KV: im-the-ceo-email-alerts
- Secrets Store: IM THE CEO MCP account's default_secrets_store

## Endpoints

- GET /healthz: process liveness only.
- GET /readyz: requires the database, queue, R2, KV and cryptographic credentials to be configured and the database to be reachable.
- POST /ingest: authenticated normalized provider webhook. Fails closed until all readiness requirements pass.
- GET /api/overview: restricted internal review proxy.
- GET /api/review-queue and GET /api/cases/:id: CEO-only read endpoints.
- GET /api/ai-playground: reports AI as not enabled until the evaluation pipeline is implemented.
- MCP department context: restricted to the dedicated CEO_EMAIL_HANDLER_TOKEN identity.

The ingress payload is JSON with provider_message_id, sender, recipient, subject, received_at, body_text and optional body_html. The service enforces a 1 MB request limit, provider-message idempotency, sender hashing, AES-256-GCM contact encryption, restricted raw-object storage and append-only case events. New cases start in human review; no automatic reply or external action is enabled.

## Required secret bindings before readiness

Create these as separate, dedicated values in the IM THE CEO MCP Secrets Store; do not copy values from Operava:

- INGRESS_TOKEN -> CEO_EMAIL_INGRESS_TOKEN
- HASH_PEPPER -> CEO_EMAIL_HASH_PEPPER
- CONTACT_ENCRYPTION_KEY -> CEO_EMAIL_CONTACT_ENCRYPTION_KEY (base64-encoded 32-byte key)
- TURSO_AUTH_TOKEN -> CEO_EMAIL_TURSO_AUTH_TOKEN (database-scoped read/write token for im-the-ceo-email-handler only)
- MCP_TOKEN -> CEO_EMAIL_HANDLER_TOKEN (new dedicated token shared only between this Handler and MCP Core; Core binds it as EMAIL_HANDLER_TOKEN)

The existing EMAIL_REVIEW_PROXY_TOKEN binding is scoped to the CEO account and is used only for the Dashboard-to-Handler review proxy. It is not an inbound provider token. MCP_URL is bound to the CEO_MCP_URL secret in this same account. The MCP token binding is intentionally absent until CEO_EMAIL_HANDLER_TOKEN is created and mapped to both runtimes.

## Queue activation gate

The producer queue is provisioned. The Worker uses the restricted CEO MCP department-context endpoint and retries cases held in awaiting_mcp_connection every five minutes. The Workers AI binding is provisioned but the AI evaluation pipeline remains disabled. Do not attach a consumer or set QUEUE_CONSUMER_ENABLED=true until the Turso token, MCP token and cryptographic secrets are installed and /readyz passes. Then attach the Worker consumer with a DLQ, batch size 10, max retries 3 and 60-second retry delay. This avoids consuming and dead-lettering valid messages while persistence is unavailable.

## Inbound mail domain

The IM THE CEO MCP Cloudflare account currently has no DNS zone. Do not point Operava's domain or email routing at this Worker. Configure an independent provider webhook or an independently owned domain in this account after domain ownership and routing are established.

## Release gates

Production activation remains blocked until:
1. CEO-specific Turso auth token is installed and a real SELECT 1 succeeds.
2. Dedicated ingress, hash and encryption secrets are installed.
3. /readyz returns 200.
4. The queue consumer and DLQ are attached and tested.
5. A separate inbound provider/domain is configured and verified.
6. The CEO Dashboard proxy and reviewer roles are verified.
7. End-to-end tests prove idempotency, encryption, retry/DLQ, access control, retention and no automatic replies before approvals.

No credentials or customer email contents belong in source control.
