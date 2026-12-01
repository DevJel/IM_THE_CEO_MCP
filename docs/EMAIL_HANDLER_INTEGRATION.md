# IM THE CEO Email Handler Integration

## Authoritative architecture

The CEO Email Handler is a separate service in the same Cloudflare account as MCP Core, MCP Bridge and the CEO Dashboard target.

- Cloudflare account: IM THE CEO MCP (c4fb0f1a45448747477cfc2749ab22ab)
- Source repository: DevJel/IM_THE_CEO_MCP
- Source directory: email-handler/
- Worker: im-the-ceo-email-handler
- Turso: im-the-ceo-email-handler (Sydney / ap-southeast-2)
- Queue: im-the-ceo-email-queue
- DLQ: im-the-ceo-email-dlq
- R2: im-the-ceo-email-raw and im-the-ceo-email-documents
- KV: im-the-ceo-email-alerts
- Secrets Store: default_secrets_store in the IM THE CEO MCP account

The CEO Handler is not the Operava Email Handler. It must not depend on the Operava Cloudflare account, Operava GitHub repository, Operava Worker, Operava email-routing zone, Operava D1 database, Operava queue/DLQ, Operava R2, Operava Secrets Store or Operava SMTP credentials.

## Existing CEO MCP identity boundary

The Core MCP supports separate actor roles for CEO, General Manager, Work Quality Checker and Email Handler. The old EMAIL_HANDLER_TOKEN secret in the CEO account was labelled for the former Operava Email Handler integration. It must not be reused by the new CEO Handler.

Before enabling the new Handler's department-context access:
1. Create a fresh, high-entropy CEO_EMAIL_HANDLER_TOKEN secret in the IM THE CEO MCP Secrets Store.
2. Bind it to the Core MCP Worker as EMAIL_HANDLER_TOKEN.
3. Bind the same CEO-only secret to the CEO Email Handler as MCP_TOKEN.
4. Keep this token distinct from CEO_DASHBOARD_CLIENT_TOKEN, GM_REVIEW_TOKEN and WQC_REVIEW_TOKEN.
5. Verify a positive authenticated department-context request and negative tests proving the Handler cannot read CEO private memory or perform CEO-only actions.

Secret values are write-only and must never be posted in chat, source code, GitHub, Wrangler vars or logs.

## Dashboard review proxy

The CEO Dashboard and CEO Email Handler both bind to the CEO account's EMAIL_REVIEW_PROXY_TOKEN secret. The Dashboard forwards the Cloudflare Access assertion and x-ceo-email-proxy-token header. The Handler independently verifies the Access JWT and exact CEO identity. Reviewer actions for GM, Auditor, WQC and departments remain fail-closed until their role identities and reviewer map are configured.

## Database and security gates

The dedicated Turso database schema is present. The previous ceo-dashboard-emailhandlers database belongs to the legacy Operava Handler source and is not used by this CEO service. The CEO Handler still needs a database-scoped read/write token for im-the-ceo-email-handler only, plus dedicated secrets:
- CEO_EMAIL_TURSO_AUTH_TOKEN
- CEO_EMAIL_INGRESS_TOKEN
- CEO_EMAIL_HASH_PEPPER
- CEO_EMAIL_CONTACT_ENCRYPTION_KEY (base64-encoded 32-byte AES key)

Do not reuse the CEO Dashboard database token, LeadMASTER token or any Operava credentials.

The queue consumer must remain detached until all required secrets are installed and /readyz passes. After readiness, attach im-the-ceo-email-handler as the queue consumer with im-the-ceo-email-dlq, max retries 3, retry delay 60 seconds and bounded concurrency.

## Inbound and outbound mail

The IM THE CEO MCP Cloudflare account currently has no DNS zone. Configure an independent provider webhook or a CEO-owned domain/mail-routing setup. Do not route operavaglobal.com or any Operava inbox through the CEO Handler unless domain ownership and routing are deliberately migrated by the user.

Outbound email requires a verified CEO-owned SES identity and independent SMTP credentials. Existing CEO-account SMTP secret names are not proof of credential validity or sender-domain verification. Do not copy Operava SMTP secrets.

## Current status (2026-12-01)

- Worker deployed in the correct account.
- Dedicated queue, DLQ, R2 buckets and KV namespace created.
- Turso database and schema verified; no runtime token configured/validated.
- /readyz and external ingress not production-verified.
- Queue consumer intentionally not attached.
- Dashboard source now targets the new Worker; Dashboard Worker itself is not deployed.
- Access policy, exact CEO/GM/WQC identities, reviewer map and MFA requirement still need validation.
- Independent inbound provider/domain and outbound SMTP verification remain incomplete.

**Status: NOT PRODUCTION READY.**