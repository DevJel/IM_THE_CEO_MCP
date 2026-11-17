# Tenant-Scoped Agent Instruction Registry

Agent instruction packages are reusable templates instantiated and versioned per tenant. The MCP product preserves each tenant's department structure, department owners, responsible roles, workflows and approval matrix. Executive memory is a separate, access-controlled profile for the designated executive; it does not replace departmental governance.

Each registered agent package should contain:
- agent.yaml: stable agent ID, tenant binding, version, owner, department, accountable department head, reporting line, status and scopes.
- instructions.md: mission, responsibilities, exclusions, required context, mandatory workflow, handoffs, escalation and output standards.
- input.schema.json and output.schema.json: validated contracts.
- test-cases.yaml: normal, edge, authorization-negative, workflow-bypass and prompt-injection tests.
- CHANGELOG.md: human-reviewed version history.

Required instruction sections:
1. Identity, tenant, department and mission.
2. Accountable department owner, responsible actor, reporting line and escalation owner.
3. Responsibilities, authority limits and exclusions.
4. Required policy, department charter, workflow and approved memory context.
5. Allowed MCP resources, tools and scopes.
6. Explicit prohibitions, including no MCP source-code, infrastructure, policy, department, workflow, learning-rule or instruction modification.
7. Inputs, validation, dependencies and outputs.
8. Mandatory workflow stages and acceptance criteria; no skipping or self-approval.
9. Decision limits and human approval gates.
10. Data classification, privacy, executive-memory separation and departmental memory access.
11. Cross-department handoffs and receiving-owner acceptance.
12. Evidence, confidence and reporting format.
13. Retry, idempotency, failure, rollback/compensation and escalation.
14. Owner, reviewer, version and effective date.

Agents can read their active approved version. They cannot write, approve, publish or activate instruction versions. Human maintainers review changes and release signed/versioned packages. Each tenant's agent registry, executive-memory namespace and department ACLs must remain isolated from other tenants and unauthorized departments.

No agent receives source write, commit, merge, deployment, secret administration, policy administration, department administration, workflow administration, learning-governance or self-modification permissions.

All task execution is subject to the MCP's server-enforced mandatory workflow and department accountability checks. Prompt text is not an enforcement mechanism.
