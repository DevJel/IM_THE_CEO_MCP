# jelvan.space transfer runbook — CEO account

Snapshot date: 2026-12-02

## Current verified state

- Source Cloudflare account: **Lead Master Web App**.
- Target Cloudflare account: **IM THE CEO MCP**.
- Zone: `jelvan.space`, zone ID `49af2b87b13320a1785030448a833f89`.
- Current source-zone status: Active.
- Current nameservers: `elliott.ns.cloudflare.com`, `itzel.ns.cloudflare.com`.
- DNSSEC API status: `pending`; a DS record is published at the registrar. Disable DNSSEC at the registrar and remove the DS record before changing the zone's nameservers.
- A complete 19-record DNS snapshot and all five current routing rules are stored in `DOMAIN-MOVE-DNS-SNAPSHOT-2026-12-02.json`.
- Existing root catch-all forwards to `rjelvan@zohomail.com`. Keep it unchanged.
- Existing explicit routes include `hello@ceo-controller.jelvan.space`, `hello@leadmaster.jelvan.space`, `admin@leadmaster.jelvan.space`, and `app@leadmaster.jelvan.space` (Worker `leadmaster-inbound-mail`). Keep all intact.
- The snapshot includes SES DKIM and bounce records. Preserve them; do not repurpose Operava/LeadMASTER sender credentials for CEO outbound mail.

## Safe move sequence

1. Export and retain the snapshot JSON in this repository.
2. At the registrar, disable DNSSEC and remove the DS record. Wait for DS removal to propagate before switching nameservers.
3. In the target **IM THE CEO MCP** Cloudflare account, add `jelvan.space` as a zone. Import the snapshot's DNS records, checking proxied status and MX priorities.
4. Recreate Cloudflare Email Routing and the existing subdomain routing configuration in the target account. Confirm the root catch-all and all LeadMASTER/CEO-controller routes still point to their original destinations.
5. Update registrar nameservers to the exact pair Cloudflare assigns to the target zone. Do not reuse the old pair unless Cloudflare assigns them.
6. Wait for the target zone to show **Active** and validate DNS, website, and all existing email routes before proceeding.
7. Re-enable DNSSEC in the target zone and publish the new DS record at the registrar only after Cloudflare provides the target zone's DS values.
8. Create one explicit rule for `ceo-test@jelvan.space` → Worker `im-the-ceo-email-bridge`. Do not change the root catch-all.
9. Send a controlled test and verify raw MIME ingress, queue delivery, Turso case row, department classification, ticket number, acknowledgement outbox, and dashboard display.

## CEO email runtime prerequisites still outstanding

- The handler has its own Turso database and the `email_cases` case-number/acknowledgement columns plus `email_acknowledgements` outbox table.
- The queue producer is attached, but there is **no queue consumer**. Consumer activation is intentionally blocked until the database-scoped `TURSO_AUTH_TOKEN` is securely installed and `/readyz` succeeds.
- The handler's current Worker settings do not include a `TURSO_AUTH_TOKEN` secret binding. Create a database-scoped token in Turso and add it to the CEO Cloudflare Secret Store as `TURSO_AUTH_TOKEN`. Never paste it into chat or commit it.
- No CEO-owned outbound sender/provider is configured. Acknowledgements can be prepared and audited in the outbox, but sending and BCC delivery are not enabled until a sender is configured and tested.
- `rjelvan@zohomail.com` is BCC-only: never use it as the visible To/Cc or Reply-To address. The BCC address must be added only as a blind-copy recipient by the outbound sender.
- The dashboard's latest source includes case-number and acknowledgement-status display. Its validation passed, but the production dashboard Worker is not present in the dedicated CEO account's deployed Worker inventory; the manual production deployment workflow requires a configured GitHub Actions `CLOUDFLARE_API_TOKEN`.

## Do not

- Do not remove or rewrite existing root DNS/email routes.
- Do not activate the queue consumer before Turso auth and readiness are verified.
- Do not claim `ceo-test@jelvan.space` is live before the Worker route exists in the target zone.
- Do not send acknowledgements from Operava SES or use Operava email identities/secrets.
