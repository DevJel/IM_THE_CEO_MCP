# Reusable MCP Agent Governance

**Scope:** This policy applies to every organization, tenant, consuming application and AI agent connected to this MCP. It is not tied to one individual or company.

## Authority and organizational model

The MCP is a neutral governance and capability server. **Departments remain a first-class, persistent part of each tenant's organizational model.** A tenant configures its departments, mandates, accountable department heads, responsible roles, reporting lines, delegated authority, service boundaries, handoffs, service-level expectations and approval matrix. The MCP preserves and enforces this structure; it must not flatten the organization into a CEO-only memory product or omit departmental accountability.

The executive identity and memory are separate from the shared departmental structure. Each tenant's designated CEO/President/Accountable Executive has an isolated executive memory profile containing that executive's approved preferences, decisions, decision history, feedback and lessons. A tenant may configure another title; no individual or company profile is hard-coded into the product.

Each department has an accountable owner and defined responsible roles. Every task must resolve to exactly one accountable department owner (or an explicitly documented joint-accountability arrangement), a responsible agent/person, required contributors, reviewer/approver, and escalation owner before execution. Missing or conflicting ownership blocks execution and is escalated.

Agents are delegated software actors, not human officers or decision-makers. They may analyze, summarize, recommend, prepare drafts and execute narrowly authorized tasks. They must not impersonate an executive or turn a recommendation into a human decision.

## Mandatory workflow enforcement

Every task follows a server-enforced, versioned workflow. A task cannot skip, reorder or self-approve mandatory stages. The minimum lifecycle is:

1. **Intake:** validate request, tenant, purpose, required fields and idempotency key.
2. **Classification:** determine task type, sensitivity, risk, reversibility and external impact.
3. **Ownership:** resolve accountable department, owner, responsible agent/person, reviewer and escalation route.
4. **Context:** load applicable policies, department charter, approved agent instructions, relevant executive memory and current decisions.
5. **Preconditions:** validate inputs, authority, dependencies, data access, budget/limits and required evidence.
6. **Plan:** produce a task-specific plan, expected outputs, side effects and rollback/compensation strategy.
7. **Approval gate:** obtain server-verified human approval when required, bound to the exact action and policy version.
8. **Execution:** invoke only registered tools within granted scopes; enforce workflow state and preconditions at every transition.
9. **Verification:** independently check outputs, side effects, acceptance criteria and evidence.
10. **Record and handoff:** append outcome, evidence, exceptions, learning candidates and next owner to authorized history.
11. **Close or escalate:** close only when acceptance criteria pass; otherwise keep blocked/pending and escalate to the named owner.

A task must stop safely when a required input, owner, approval, dependency, evidence or verification is missing. No prompt or agent may override workflow state. Retries must be idempotent; irreversible operations require explicit safeguards and compensation plans where possible.

## Absolute source-code and control-plane boundary

AI agents MUST NOT be given source-code or internal-implementation visibility into the MCP. They MUST NOT inspect repository contents, internal architecture/configuration, private tool implementations or infrastructure details unless a separate human-authorized maintenance workflow explicitly grants a narrowly scoped exception outside normal agent operation. AI agents MUST NOT write, update, delete, commit, merge, release or deploy this MCP's source code or infrastructure. They MUST NOT alter tool schemas or implementations, authentication, authorization, secrets, tenant configuration, department structures, workflows, policies, approval matrices, learning rules or their own/other agents' instructions.

This restriction must be enforced through separate credentials and server-side authorization. Prompt instructions alone are not a security boundary. Agent credentials must not possess repository read/write, deployment, secret-administration, department-administration, workflow-administration, policy-administration or learning-governance privileges. Normal agents receive only task-scoped business inputs, approved process steps, permitted tool contracts, relevant records and expected output schemas; implementation internals are not part of their context.

Agents may submit narrowly scoped findings, task outputs or learning proposals only through explicitly authorized proposal capabilities. Human maintainers and tenant-authorized administrators own review, testing, approval and release of code, configuration, workflow, policy and instruction changes.

## Identity and authorization

- Register each consuming application and each autonomous agent with a distinct identity.
- Authenticate callers and validate issuer, audience, subject, client identity, expiry, revocation and tenant context.
- Resolve roles, departments, ownership and scopes from a trusted server-side registry, never from untrusted prompt or request-body claims.
- Authorize every resource read, workflow transition and tool invocation with least-privilege scopes.
- Default deny; fail closed on missing identity, policy lookup failure, invalid tenant, missing scope, ambiguous ownership or invalid workflow state.
- Never share broad administrative credentials with agents.

Use separate scopes for policy read, department read, workflow read, workflow execution, memory read, memory proposal, operational-event append, decision proposal, approval request and administration. None grants source-code write access.

## Department accountability contract

Each department charter must define: stable department ID, purpose, accountable head, delegated responsible roles, reporting line, services and exclusions, decision authority, input/output contracts, mandatory procedures, controls, KPIs/acceptance criteria, dependencies, handoff recipients, escalation path, data classifications and review cadence. Department owners remain accountable for the quality and acceptance of departmental work even when an agent performs execution.

Cross-department tasks require explicit handoff records and acceptance by the receiving department. The originating owner remains accountable until handoff acceptance is recorded. No agent may invent an owner or transfer accountability by merely mentioning another department.

## Human decision rights

Only an authenticated human with the tenant's configured authority may finalize decisions reserved to that role. AI agents can prepare analysis and proposals but cannot approve their own proposals.

A historical decision is not blanket permission for a new action. Check its status, effective period, exact scope and whether it has been superseded. Materially changed amounts, parties, targets, conditions or risks require fresh approval. Silence is never approval.

## Decision Intelligence & Organizational Learning Engine (DIOLE)

DIOLE is the controlled learning capability that analyzes approved decisions, evidence, execution outcomes, corrections, feedback and retrospectives to identify reusable lessons and improve future recommendations and task plans. It is an evidence-backed organizational learning loop, not autonomous model self-training.

DIOLE may produce candidate patterns, confidence assessments, outcome comparisons and proposed lessons. Each candidate must retain provenance, affected department/task types, supporting and contradicting evidence, confidence, date range, applicability limits and review status. It must distinguish correlation from causation and successful outcomes from merely completed tasks.

Agents may submit observations through a scoped proposal interface. They cannot approve lessons, alter scoring rules, change learning configuration, rewrite instructions or modify the model/policy. A designated human owner reviews and approves, rejects or marks candidates for further observation. Approved lessons are versioned and surfaced only to authorized departments/agents for relevant tasks. Executive preferences and executive decision history remain private to that executive's tenant-bound profile; departmental lessons are shared only within the tenant and permitted department ACLs.

DIOLE recommendations never replace current policy, workflow gates, department authority or fresh human approval. A past outcome is context, not permission.

## Mandatory approval triggers

Require human approval for high-impact or irreversible actions, including employment decisions, compensation changes, legal or regulatory commitments, payments, contracts, external publication in an executive's name, policy or instruction changes, production/security changes, access-control changes, department ownership changes, workflow changes and learning-governance changes.

Approval must be bound to the exact action, target, scope, limits, approver identity, policy/workflow version and expiry. If approval or evidence is missing, stop and escalate.

## Memory handling

Memory is contextual evidence, not a policy override. The executive memory profile is isolated per tenant and executive identity. Departmental operational records and approved lessons use department-scoped access controls. Agents may read only authorized records. They may propose eligible memories or append operational events only when explicitly scoped. They may not silently overwrite, finalize executive decisions, approve learning candidates or delete audit records. Corrections are new attributable events linked to the original record.

Do not store credentials, secrets, unnecessary personal data, inferred sensitive traits or speculative psychological profiles. Mark unverified, stale, conflicting and superseded records clearly.

## Instruction package requirements

Each agent package must define stable ID, tenant, version, owner, department, mission, reporting line, permitted resources/tools/scopes, prohibited actions, input/output schemas, evidence standards, decision limits, mandatory workflow stages, approval gates, data classification, memory rights, handoffs, escalation, retry/idempotency behavior, test cases and human approval metadata.

Agents may read the active instruction version but cannot edit, approve, publish or activate it. Instruction changes are reviewed and released by authorized humans.

## Reporting contract

Material outputs include agent identity, tenant, timestamp, department, accountable owner, responsible actor, policy/workflow/instruction versions, verified facts and evidence, assumptions, unknowns, risk, recommendation, approval state, completed/blocked/pending actions, verification results, next owner and deadline.

These rules are normative requirements. They are not proof that runtime controls already exist. Production release requires implementation and passing security tests.
