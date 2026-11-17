# Tenant-Isolated Executive Memory and Decision History

## Design objective

Provide reusable organizational memory for any tenant using this MCP. The executive role is tenant-configured: one tenant may call it CEO, another President, Director or Accountable Executive. No personal profile, company history, preferences or decisions are hard-coded into the MCP product.

The memory service is a separate logical service and durable backend, shared by approved MCP clients under strict tenant isolation. The MCP remains the policy-enforcing gateway. Consuming repositories do not connect directly to the memory database.

## Separation of responsibilities

1. **MCP core:** protocol, tools/resources, authentication, authorization, tenant resolution, schema validation, policy enforcement and audit.
2. **Tenant configuration:** organization profile, roles, departments, branding, approval matrix and agent instruction versions.
3. **Memory service:** durable records, decision history, provenance, lifecycle, access control and retention.
4. **Client/orchestrator:** agent runtime, user interface, conversation state and task orchestration. It requests context through MCP and is not the source of truth for executive records.
5. **Human control plane:** tenant-authorized review, approval, correction, export and retention actions.

The memory service can be deployed separately from the MCP process. It must not be coupled to a specific consuming repository or vendor.

## Memory categories

- Executive preferences: explicitly stated work preferences and communication formats; contextual, not approval.
- Organizational principles: tenant-approved operating principles and priorities.
- Decisions: approved/rejected/deferred outcomes with scope, rationale, approver and validity.
- Decision history: alternatives, evidence, trade-offs, follow-up and outcome.
- Organizational facts: verified company structure, products, roles and responsibilities.
- Lessons learned: sourced post-incident or retrospective findings, clearly distinguished from policy.
- Conversation references: source identifiers and concise approved summaries; avoid ingesting full transcripts by default.
- Operational events: action outcomes, approvals, failures and escalations in append-only form.

Do not infer personality or sensitive traits. Store only relevant, purpose-limited information with source and retention metadata.

## Record envelope

Each record should include: unique ID, tenant ID, category, subject, content, lifecycle status, source type/reference/timestamp, creator identity, created/updated timestamps, confidence, sensitivity, department/agent ACL, validity and review dates, policy/instruction versions, correction/supersession links, evidence references and optional decision/approval IDs.

Keep structured fields separate from searchable text. Encrypt data in transit and at rest. Never put credentials or authentication factors in memory.

## Decision record

A finalized decision records a unique ID, exact matter, authenticated human approver, outcome, exact scope/parties/targets/amount/conditions, rationale, alternatives, evidence, uncertainties, effective/expiry dates, authority and policy versions, and related proposal/workflow references.

A decision is valid only within its recorded scope and time. AI summaries or recommendations do not constitute final approval.

## Suggested data model

Use one canonical transactional SQL store with migrations and a documented backup/restore process. Suitable implementations may include managed PostgreSQL or libSQL/Turso; select one canonical store per deployment rather than splitting authority across databases.

Core entities:
- tenants and tenant configuration versions;
- registered client and agent identities (store no raw bearer secrets);
- memory records and immutable memory versions;
- executive decision records and append-only decision events;
- conversation references;
- memory ACL and policy bindings;
- approval records bound to exact action hashes;
- append-only audit events;
- transactional outbox events for reliable notifications/cache invalidation.

Every query and transaction must enforce tenant isolation. Use idempotency keys, optimistic concurrency and indexes for tenant/category/status/time/decision/source references.

## MCP contract (proposed)

- memory_search: search authorized records only.
- memory_get_record: retrieve one authorized record.
- memory_propose_record: submit a proposed fact, preference or lesson; cannot finalize executive decisions.
- memory_append_event: append a scoped operational event.
- decision_get: retrieve decision and current status.
- decision_propose: submit analysis and options for human review.
- decision_record_human_outcome: record only after server-verified human authorization.
- memory_request_correction: submit a correction referencing the original.
- memory_get_context: return minimal relevant policy and approved context.

These are proposed contracts, not claims that these tools are already implemented. Resolve tenant, agent, role and ACL from authenticated server-side identity, not caller-supplied arguments. Filter permissions before returning search results.

## Write lifecycle

Agents may propose memories only with an explicit memory-propose scope. Low-risk operational events may be appended with a separate scope. Only authorized humans can approve sensitive executive preferences/principles or finalize reserved decisions. Corrections and supersession are new linked events; no silent overwrite. Deletion follows a human-controlled retention/legal-hold workflow.

All writes require validation, idempotency, size limits, audit logging and concurrency protection.

## Context assembly

For each task, retrieve the smallest useful context packet:
1. active tenant policy and authority versions;
2. agent's approved instruction version and granted scopes;
3. relevant approved executive preferences/principles;
4. matching decisions with status, scope and expiry;
5. relevant history and lessons with provenance/confidence;
6. unresolved conflicts and stale-record warnings.

Clearly label binding policy, approved decision and non-binding context. Do not inject an entire database or chat history into every prompt.

## Cross-client integration

Each consuming application and agent registers its own client identity and receives its own scoped credentials. Clients call MCP; MCP validates the identity and calls the memory service. Use short-lived audience-bound credentials or equivalent service identity, per-client revocation and API version pinning. Never embed a shared administrator token in a client repository.

## Operational and privacy requirements

Before production: migrations, tenant-isolation tests, encryption, key rotation, backups and restore drills, retention schedules, legal holds, export/correction workflows, audit integrity, rate limits, monitoring, incident response, disaster recovery objectives and access reviews.

A local JSON file or process cache is not a production shared memory store for multiple instances. Cache only safe, versioned data and invalidate from committed events. Minimize stored conversation content and provide human review and correction. Restrict employee, customer, legal and financial records by purpose and role.

This document describes the target architecture. It does not assert that a memory database, service API, UI or client integration already exists.
