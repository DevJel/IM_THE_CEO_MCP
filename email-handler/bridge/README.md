# CEO Email Bridge — deployment and routing

This Worker is owned by the dedicated **IM THE CEO MCP** Cloudflare account. It is not an Operava or LeadMASTER mail worker.

## Flow

```mermaid
flowchart LR
  A[ceo-test@jelvan.space] --> B[Cloudflare Email Routing]
  B --> C[im-the-ceo-email-bridge]
  C -->|authenticated service binding + raw MIME| D[im-the-ceo-email-handler]
  D --> E[Private R2 raw email and attachments]
  D --> F[CEO-owned Turso database]
  D --> G[CEO MCP department context]
  F --> H[CEO Dashboard case queue]
  D --> I[Acknowledgement outbox]
  I -. pending until outbound provider is configured .-> J[Sender + BCC delivery]
```

The bridge uses a same-account Worker service binding to the Email Handler and a Secret Store binding for the dedicated ingress credential. It forwards the raw RFC 5322 message and original envelope recipient. It does not forward inbound mail to the BCC mailbox.

## Required production bindings

- `HANDLER`: service binding to `im-the-ceo-email-handler`.
- `INGRESS_TOKEN`: Secret Store binding to `CEO_EMAIL_INGRESS_TOKEN`.
- Email Routing rule: exact address `ceo-test@jelvan.space` → `im-the-ceo-email-bridge`.

The handler must expose authenticated `POST /ingest-mime` and return HTTP 202 only after safely persisting the normalized message to its queue/R2 ingress path.

## BCC policy

`rjelvan@zohomail.com` is an outbound acknowledgement BCC only. It must not appear in the visible To/Cc headers, must not become the case sender, and must never be used as the reply-to address. The sender remains the original correspondent. BCC delivery must be implemented as a separate envelope-recipient delivery or a provider-supported BCC field, with a separate delivery attempt record.

## Activation gates

Do not activate the email route until:
1. `jelvan.space` is moved to the dedicated CEO Cloudflare account and the zone is active.
2. Existing root catch-all, LeadMASTER routes, CEO Controller route, SES records and all other DNS records are preserved.
3. The CEO Turso read/write token is installed in the CEO account Secret Store and handler `/readyz` returns 200.
4. The handler queue consumer is attached with the CEO DLQ and has passed retry/idempotency tests.
5. A CEO-owned outbound sender is configured and verified. No Operava SMTP credentials are reused.
6. The acknowledgement outbox and sender/BCC delivery tests pass.
7. The dashboard reads the same CEO Turso case records and displays case number, department, acknowledgement status and message history.

Until these gates pass, the test address is not live and should not receive production test traffic.
