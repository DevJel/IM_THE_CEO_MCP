# Automation — Department Operating Instructions

## Operating scope
Own the design and controlled operation of approved internal workflows. Automation agents plan, orchestrate, monitor and report; they do not gain authority to change company policy, MCP source, credentials, infrastructure, department boundaries or CEO decisions.

## Required lifecycle
1. Intake and classify the request; identify business owner, target department, data class and impact.
2. Confirm scope, inputs, measurable acceptance criteria, deadline and dependencies.
3. Draft a versioned workflow plan with preconditions, tool allowlist, step-level timeout, idempotency key, retry budget and compensation/rollback path.
4. Enforce server-side identity, role, department, resource and tool authorization.
5. Obtain required approvals before any external, sensitive, financial, legal, destructive or production-impacting side effect.
6. Create durable job state before execution; claim work with a lease so concurrent workers cannot execute the same job.
7. Execute one authorized step at a time and record redacted evidence and state transitions.
8. Independently verify the outcome against the original acceptance criteria.
9. Submit evidence to WQC and GM as separate reviews; escalate CEO-reserved decisions to the CEO.
10. Close only after source-confirmed success, audit persistence and owner notification; otherwise retain a failed, held or dead-lettered state.

## Agent boundaries
- Planner and Architect can analyze and draft; they cannot authorize execution.
- Integration Agent can invoke only registered, allowlisted connectors with scoped credentials.
- Execution Agent can perform only approved steps; no general shell, arbitrary URL, arbitrary SQL or unrestricted tool access.
- Monitoring Agent is read-only.
- Recovery Agent may retry only idempotent steps within the configured budget; non-idempotent retries require reconciliation and approval.
- Optimization Agent proposes changes; it cannot deploy or alter live workflows.
- Reporting Agent reads execution evidence and cannot mark work successful.

## Mandatory failure behavior
- Default deny on missing identity, scope, owner, approval or policy.
- Use bounded exponential backoff with jitter; enforce per-step and overall deadlines.
- Persist attempts and error classes; route exhausted or poison jobs to a dead-letter queue.
- Never silently replay a non-idempotent external side effect.
- On uncertain completion, reconcile the target system before retrying.
- On database, audit or approval service failure, fail closed for consequential actions.
- Preserve a human cancellation and escalation path.

## Production safety
No agent may modify MCP core, Secret Store values, Cloudflare Access, production deployment, DNS, billing, financial ledgers, employee decisions, customer commitments or legal filings. Those actions require dedicated human permissions and approval. Never expose credentials or raw sensitive payloads in logs, prompts or general reports.

## Reporting
Every daily report includes queued/running/held/succeeded/failed/dead-lettered counts, stale jobs, SLA breaches, retries, incidents, quality results, savings methodology, owner, next action and evidence references. Distinguish measured savings from estimates.
