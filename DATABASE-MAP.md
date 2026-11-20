# CEO Database Map and Data Classification

Database: ceo-dashboard (Turso/libSQL, Sydney). Application access is through the CEO MCP Worker only. The Dashboard Worker has no database credentials.

| Table | Purpose | Classification | Authorized application path | Retention |
|---|---|---|---|---|
| ceo_private_memory | CEO personal executive context | Restricted / CEO only | CEO private-memory resource/API | Retain until explicit governed deletion policy exists |
| executive_reports | Submitted executive reports and content hashes | Confidential | CEO submit; CEO/GM/WQC report review/detail; approved metadata projection | Retain for governance history |
| report_reviews | Immutable GM/WQC decisions and evidence | Restricted governance | GM/WQC review endpoint; CEO audit/detail | Retain permanently with report history |
| executive_decisions | Executive decisions and status | Restricted / CEO | CEO dashboard projection | Retain per records policy |
| approval_requests | Approval workflow records | Restricted / CEO | CEO dashboard projection; mutation workflow not enabled | Retain per records policy |
| directives | CEO directives | Restricted / CEO | Not exposed in dashboard yet | Retain per records policy |
| strategic_goals | Strategy and OKR data | Confidential executive | CEO dashboard projection | Retain per records policy |
| projects | Initiative status and health | Confidential executive | CEO dashboard projection | Retain per records policy |
| risk_register | Risk and issue records | Restricted executive | CEO dashboard projection | Retain per records policy |
| executive_inbox | Executive message metadata/body | Restricted executive | Overview exposes subject/priority/status only | Retain per records policy |
| executive_notifications | Executive alert metadata/body | Restricted executive | Overview exposes unread metadata only | Retain per records policy |
| executive_agenda | Executive calendar/agenda | Restricted executive | CEO dashboard projection | Retain per records policy |
| organizational_lessons | Approved DIOLE learning | Internal/approved | CEO approval; approved learning resource | Retain approved lessons |
| audit_events | Immutable security/governance events | Restricted audit | CEO-only audit resource | Append-only; do not delete |
| idempotency_keys | Safe replay of write responses | Internal service metadata | MCP Worker only | Completed keys 30 days; unresolved processing claims retained for reconciliation |

## Relationship and integrity map
- report_reviews references a report ID, version and SHA-256 hash. The unique reviewer index permits only one decision per reviewer for a given version/hash.
- A review insert must match a report that is still pending review.
- A report cannot be inserted directly as approved.
- A report cannot transition to approved without two distinct approved reviewer roles for the same ID/version/hash.
- Reviews are immutable. Terminal report status/content/version are immutable. Reports cannot be deleted.
- Database triggers append audit events in the same statement transaction for report submission, review, status transition, CEO private-memory creation and DIOLE approval.
- Audit rows cannot be updated or deleted.
- Idempotency keys are unique. The same actor/action/key replays the stored response; a different actor/action cannot reuse the key.

## Projection map
The CEO overview is a single SQL statement returning bounded arrays:
- reports: approved report metadata only.
- inbox: open subject/priority/status metadata; no message body.
- decisions: latest 20 decisions.
- goals: latest 20 strategic goals.
- projects: latest 20 projects.
- risks: latest 20 open risks.
- notifications: latest 20 unread notifications.
- agenda: next 20 agenda records.
- approved_lessons: latest 20 approved DIOLE lessons.

CEO private memory, full report bodies, inbox bodies and credentials are excluded from the overview.

## Storage rules
- Store structured business data in relational columns where possible.
- Store evidence as compact JSON text with validated schema and bounded size.
- Do not store file blobs, screenshots or video in Turso. Use a separately permissioned object store and store only opaque object key, hash, media type, byte size and retention metadata.
- Never store secrets, tokens, passwords, Access assertions or API keys in business tables.
- Keep dashboard result sets bounded and avoid repeated widget-specific database reads.
- Use partial indexes for active/open/unread hot paths. Review query plans before adding indexes.
- Preserve audit/review history. Only completed idempotency responses are pruned after 30 days.
