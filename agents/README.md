# Tenant-Scoped Agent Instruction Registry

Agent instruction packages are reusable templates instantiated and versioned per tenant. The MCP product must not assume one fixed company, CEO, department list or operating model.

Each registered agent package should contain:
- agent.yaml: stable agent ID, tenant binding, version, owner, department, reporting line, status and scopes.
- instructions.md: mission, responsibilities, exclusions, required context, workflow, escalation and output standards.
- input.schema.json and output.schema.json: validated contracts.
- test-cases.yaml: normal, edge, authorization-negative and prompt-injection tests.
- CHANGELOG.md: human-reviewed version history.

Required instruction sections:
1. Identity, tenant and mission.
2. Responsibilities and exclusions.
3. Required policy and memory context.
4. Allowed MCP resources, tools and scopes.
5. Explicit prohibitions, including no MCP source-code or policy modification.
6. Inputs, validation and outputs.
7. Decision limits and human approval gates.
8. Data classification, privacy and memory access.
9. Workflow, handoffs and escalation.
10. Evidence, confidence and reporting format.
11. Retry, idempotency, failure and rollback.
12. Owner, reviewer, version and effective date.

Agents can read their active approved version. They cannot write, approve, publish or activate instruction versions. Human maintainers review changes and release signed/versioned packages. Each tenant's agent registry and memory ACL must remain isolated from other tenants.

No agent receives source write, commit, merge, deployment, secret administration, policy administration or self-modification permissions.
