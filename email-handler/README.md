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

The ingress payload is JSON with provider_message_id, sender, recipient, subject, received_at, body_text, optional body_html and up to five attachments. Attachments are limited to 2 MB each / 4 MB total and accepted only when the declared MIME type matches a PDF, PNG, JPEG or UTF-8 plain-text signature. Files are stored in the private CEO R2 documents bucket; raw email metadata contains object keys and metadata, not a second base64 copy. Unsupported formats are rejected. The service enforces provider-message idempotency, sender hashing, AES-256-GCM contact encryption, restricted raw-object storage and append-only case events. It assigns a stable `CEO-YYYYMMDD-XXXXXXXX` case number and writes a department-specific acknowledgement into the CEO Turso outbox. Outbound delivery remains disabled until a CEO-owned sender is configured and tested; `rjelvan@zohomail.com` is reserved as a BCC-only acknowledgement recipient and is never the primary recipient or reply address.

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

## Standardized inquiry responses and PDF drafts

The response template is `standard-inquiry-v1` and always includes the ticket reference, subject, handling department, inquiry summary, response, requested documents/actions, next steps, expected update, received-attachment list, thread-continuity instructions and a draft-only footer. The CEO review interface can submit the fields to `POST /api/cases/:id/response-draft`; the handler stores the canonical draft and SHA-256 content hash in the existing case record.

`POST /api/cases/:id/pdf-draft` creates a PDF only from that stored canonical draft. It is watermarked in text as "DRAFT - NOT APPROVED FOR SENDING". The PDF event records the same content hash. Attachments and generated PDFs can be retrieved only through the authenticated CEO review proxy; the R2 bucket is not public. The system does not send emails, attach files to outbound email, or treat PDF creation as approval.

Supported attachment downloads are restricted to the authenticated CEO session and the case's stored attachment index. Files are never rendered inline. This is not malware scanning: the allowlist and signature checks reject unsupported formats, but PDF/image/text attachments still require human review before being trusted or forwarded.


## Cloudflare Email Service inbound address

The proposed isolated test address is `ceo-test@your-domain.example`, but it is not live. The root `jelvan.space` zone is in the separate Lead Master Web App Cloudflare account and is not delegated at the registrar to Cloudflare; the CEO account has no Email Routing zone. Do not attempt to create a cross-account Worker rule or change the existing catch-all to Zoho Mail (`rjelvan@zohomail.com`). A CEO-owned root domain must first be delegated to the CEO account, then an exact Email Routing rule can be created for the deployed Worker.

The Worker exports a Cloudflare Email Service `email(message, env)` handler and parses the raw MIME stream with PostalMime 4.2.1. The parser extracts text, HTML, headers and attachments. The normalized content is persisted to private R2 before a compact reference is queued.

## Classification and department flow

The `rules_v1` classifier is deterministic and does not call an LLM. It maps recruitment, application status, employment verification, compliance, finance, technical support, partnerships, service offerings and service enquiries to their department sets. Sensitive categories are high priority and remain subject to human/agent review. The MCP department-context endpoint is called using the dedicated `CEO_EMAIL_HANDLER_TOKEN` identity; CEO private memory is not exposed.

AI evaluation is intentionally disabled. Do not label the current classifier as AI. Do not enable outbound sending or queue consumption until the database-scoped Turso token is bound and the readiness check passes.

## Standard response and PDF

The canonical response draft has one plain-text content value and content hash. The Handler generates a branded HTML rendering from that same content, and a PDF draft from the stored canonical text. The PDF is watermarked `DRAFT - NOT APPROVED FOR SENDING`; it is never an approval and cannot trigger outbound email. The Dashboard displays the attachment list, plain-text draft, HTML preview and PDF download through the authenticated proxy.

Detailed resource ownership, routing, Mermaid flow, secret mapping and release blockers are in `../docs/CEO-EMAIL-HANDLER-HANDOVER.md`.


## CEO Email Bridge and test address

The dedicated CEO account now contains the deployed Worker `im-the-ceo-email-bridge`. It has an internal service binding to `im-the-ceo-email-handler` and a Secret Store binding to `CEO_EMAIL_INGRESS_TOKEN`. Its Email event forwards raw MIME to the handler's authenticated `POST /ingest-mime` endpoint. The source and Wrangler configuration are in `email-handler/bridge/`.

The requested test address is `ceo-test@jelvan.space`. It is not live until the root zone is in the dedicated CEO account and an exact Email Routing rule targets `im-the-ceo-email-bridge`. The existing root catch-all and all unrelated routes must remain unchanged.

The handler writes a stable case number, department classification and acknowledgement content to `email_acknowledgements` in the dedicated CEO Turso database. The acknowledgement row records primary-recipient and BCC recipient hashes; it does not store the BCC mailbox in the case sender fields. Automatic delivery and the BCC copy are not active until the CEO-owned outbound email provider is configured. No Operava SMTP credentials are reused.
