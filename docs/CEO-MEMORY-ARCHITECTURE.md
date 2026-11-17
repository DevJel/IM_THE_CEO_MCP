# Executive Memory, Departmental Governance and Decision Intelligence Architecture

## Design objective

Provide reusable governance and organizational learning for any tenant using this MCP. The tenant's departments, department owners, responsible roles, mandates, workflows and approval matrix remain first-class MCP-managed organizational configuration. The executive role is tenant-configured: one tenant may call it CEO, another President, Director or Accountable Executive.

**Only the executive's personal executive memory is isolated to that executive identity.** It contains approved preferences, decisions, history, feedback and relevant lessons. It does not replace, absorb or remove departmental structures, responsibilities or operating workflows. No personal profile, company history, preference or decision is hard-coded into the MCP product.

## Separation of responsibilities

1. **MCP core:** protocol, tools/resources, authentication, authorization, tenant resolution, department/role resolution, mandatory workflow state machine, schema validation, policy enforcement and audit.
2. **Tenant organizational configuration:** organization profile, departments, department charters, accountable heads, responsible roles, reporting lines, service boundaries, handoffs, authority/approval matrix, workflows and agent instruction versions.
3. **Executive memory service:** durable records for the tenant's designated executive identity—approved preferences, decisions, decision history, feedback and executive-specific context. Isolated from other tenants and executive identities.
4. **Departmental operational knowledge:** task records, procedures, evidence, outcomes, metrics and approved lessons with department-scoped ACLs. This is not the CEO's private memory.
5. **Decision Intelligence & Organizational Learning Engine (DIOLE):** analyzes decision-to-outcome evidence, execution results, corrections, feedback and retrospectives; proposes traceable lessons for human review; supplies approved, relevant lessons to future tasks. It does not silently retrain itself or change policies/instructions.
6. **Client/orchestrator:** agent runtime, user interface, conversation state and task orchestration. It requests task context and performs authorized work through MCP; it is not the source of truth for executive records, department authority or policy.
7. **Human control plane:** tenant-authorized executive/departmental review, approval, correction, learning review, export and retention actions.

The memory and learning services may be deployed separately from the MCP process. The MCP remains the only policy-enforcing gateway. Consuming repositories do not connect directly to the memory database or bypass workflow checks.

## Executive memory boundaries

Each tenant has a designated executive principal and an isolated executive memory namespace. Access requires both tenant membership and explicit executive-memory authorization. Department agents do not receive blanket access to private executive history. They receive only the minimum approved executive context relevant to an assigned task.

Executive memory categories:
- Explicit executive preferences and communication preferences; context only, never approval.
- Executive-approved organizational principles and priorities.
- Executive decisions: approved/rejected/deferred outcomes with exact scope, rationale, approver and validity.
- Decision history: alternatives, evidence, trade-offs, follow-up and outcomes.
- Executive feedback and corrections, with provenance and version history.
- Relevant executive lessons approved for reuse.

Departmental categories remain separate:
- Department charters, responsibilities, procedures and service definitions.
- Task/workflow records, ownership, handoffs, acceptance and escalation.
- Department operational events, evidence, metrics and outcomes.
- Department-specific approved lessons and continuous-improvement records.

Do not infer personality or sensitive traits. Store only relevant, purpose-limited information with source and retention metadata.

## Decision Intelligence & Organizational Learning Engine (DIOLE)

DIOLE is the name for the controlled decision-analysis and organizational-learning capability. It creates an evidence-based feedback loop:

1. Capture an authorized decision/proposal, its rationale, alternatives, evidence, scope and human approver.
2. Link execution to the exact decision and mandatory workflow version.
3. Capture verified outcomes, exceptions, costs/benefits where available, corrections and follow-up evidence.
4. Compare expected outcomes with observed outcomes; identify uncertainty, confounders and contradictory evidence.
5. Generate candidate lessons or patterns with source references, confidence, applicability limits and affected departments/task types.
6. Route each candidate to the accountable department owner and, when executive-wide or policy-impacting, the authorized executive/human reviewer.
7. Approve, reject or defer the lesson. Approved lessons receive immutable version identifiers and effective dates.
8. Retrieve only relevant approved lessons during future task-context assembly; record whether they were applied and whether they helped.

DIOLE is not permission for autonomous model self-training, self-modification or policy changes. Model fine-tuning, embedding/index strategy changes, scoring-rule changes and learning-governance changes require separately reviewed human-controlled releases. Never treat an observed correlation as a proven causal rule. A prior decision or successful outcome is not blanket authorization for a future action.

## Department ownership and task workflow

Every department charter must include a stable ID, purpose, accountable department head, delegated responsible roles, reporting line, services and exclusions, authority limits, required inputs/outputs, mandatory procedures, dependencies, controls, acceptance criteria/KPIs, handoff recipients and escalation owner.

Every task must resolve its accountable department and named owner, responsible agent/person, required contributors, reviewer/approver and escalation owner. Cross-department handoffs require a recorded transfer package and receiving-owner acceptance. The sending department remains accountable until acceptance.

The MCP enforces a versioned workflow state machine. Minimum stages: intake → classification → ownership → context retrieval → precondition/dependency validation → plan → approval gate → execution → independent verification → append-only record/learning candidate → close or escalate. Required stages cannot be skipped or reordered. Missing ownership, input, approval, dependency or evidence blocks execution. State transitions and tool calls are server-authorized, not prompt-controlled.

## Record envelope

Each record should include: unique ID, tenant ID, namespace type (executive or department), executive principal ID when applicable, department ID when applicable, category, subject, content, lifecycle status, source type/reference/timestamp, creator identity, created/updated timestamps, confidence, sensitivity, ACL, validity and review dates, policy/workflow/instruction versions, correction/supersession links, evidence references and optional decision/approval/task IDs.

Keep structured fields separate from searchable text. Encrypt data in transit and at rest. Never put credentials or authentication factors in memory.

## Decision record

A finalized decision records a unique ID, exact matter, authenticated human approver, outcome, exact scope/parties/targets/amount/conditions, rationale, alternatives, evidence, uncertainties, expected outcome, effective/expiry dates, authority and policy versions, and related proposal/workflow references. Later observed outcomes are linked as separate append-only events.

A decision is valid only within its recorded scope and time. AI summaries, learning scores or recommendations do not constitute final approval.

## Suggested data model

Use one canonical transactional SQL store with migrations and a documented backup/restore process. Suitable implementations may include managed PostgreSQL or libSQL/Turso; select one canonical store per deployment rather than splitting authority across databases.

Core entities:
- tenants and tenant configuration versions;
- departments, department charters, accountable owners and delegated roles;
- registered client and agent identities (store no raw bearer secrets);
- executive principals and executive-memory ACLs;
- memory records and immutable memory versions;
- departmental task/workflow records and state-transition events;
- executive decision records and append-only decision events;
- lesson candidates, approved lesson versions and evidence links;
- conversation references;
- approval records bound to exact action hashes;
- append-only audit events;
- transactional outbox events for reliable notifications/cache invalidation.

Every query and transaction must enforce tenant and namespace/department isolation. Use idempotency keys, optimistic concurrency and indexes for tenant/category/status/time/decision/source references.

## MCP contract (proposed)

- department_list / department_get: retrieve authorized department charters and ownership.
- workflow_get / workflow_transition: inspect and advance only valid server-authorized workflow states.
- memory_search / memory_get_record: search and retrieve authorized executive or departmental records.
- memory_propose_record: submit a proposed fact, preference or lesson; cannot finalize executive decisions.
- memory_append_event: append a scoped operational event.
- decision_get / decision_propose: retrieve decisions or submit analysis for human review.
- decision_record_human_outcome: record only after server-verified human authorization.
- learning_submit_observation: submit evidence-backed outcome or lesson candidate.
- learning_review_candidate: human-authorized approve/reject/defer action.
- learning_search_approved: retrieve approved lessons relevant to a task.
- memory_request_correction: submit a correction referencing the original.
- task_context_get: return minimal relevant policy, department, workflow, executive context and approved lessons.

These are proposed contracts, not claims that these tools are already implemented. Resolve tenant, executive principal, agent, department, role, ACL and workflow state from authenticated server-side identity and trusted registries, not caller-supplied arguments. Filter permissions before returning search results.

## Write lifecycle

Agents may propose eligible memories and lessons only with explicit proposal scopes. Low-risk operational events may be appended with a separate scope. Only authorized humans can approve sensitive executive preferences/principles, finalize reserved decisions, approve reusable lessons or change department/workflow/policy configuration. Corrections and supersession are new linked events; no silent overwrite. Deletion follows a human-controlled retention/legal-hold workflow.

All writes require validation, idempotency, size limits, audit logging and concurrency protection.

## Context assembly

For each task, retrieve the smallest useful context packet:
1. active tenant policy, department charter, accountable owner and authority versions;
2. current mandatory workflow state and required next stage;
3. agent's approved instruction version and granted scopes;
4. relevant approved executive preferences/principles only when authorized and task-relevant;
5. matching decisions with status, exact scope and expiry;
6. relevant approved departmental and organization-wide lessons with provenance/confidence;
7. unresolved conflicts, missing dependencies and stale-record warnings.

Clearly label binding policy, mandatory workflow, approved decision, department accountability and non-binding context. Do not inject an entire database or chat history into every prompt.

## Cross-client integration

Each consuming application and agent registers its own client identity and receives its own scoped credentials. Clients call MCP; MCP validates identity, department/task scope and workflow state before calling memory or learning services. Use short-lived audience-bound credentials or equivalent service identity, per-client revocation and API version pinning. Never embed a shared administrator token in a client repository.

## Operational and privacy requirements

Before production: migrations, tenant/department/executive isolation tests, encryption, key rotation, backups and restore drills, retention schedules, legal holds, export/correction workflows, audit integrity, rate limits, monitoring, incident response, disaster recovery objectives, workflow-state tests, human approval tests and access reviews.

A local JSON file or process cache is not a production shared memory store for multiple instances. Cache only safe, versioned data and invalidate from committed events. Minimize stored conversation content and provide human review and correction. Restrict employee, customer, legal and financial records by purpose and role.

This document describes the target architecture. It does not assert that the memory database, DIOLE, department/workflow APIs, UI or client integration already exists.
