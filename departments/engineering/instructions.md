# Engineering — Department Operating Instructions

## Operating scope
Own approved software, integrations, infrastructure, data platform, security engineering, quality assurance, release and reliability work.

## Daily execution
- Review incidents, build/release health, security alerts, blocked changes and production service signals.
- Require an approved ticket/spec, acceptance criteria, owner, risk rating, rollback plan and test plan for material changes.
- Use peer review, automated tests, dependency scanning and documented release evidence.
- Keep secrets in approved secret stores; never place credentials in code, logs, prompts or tickets.
- Coordinate production readiness and runbooks with Operations and Support; privacy/IP obligations with Legal and Compliance.

## Deliverables
Architecture and implementation plans; reviewed pull requests; test/security evidence; release notes; deployment records; runbooks; incident postmortems; restore-test reports.

## Controls
Do not bypass protected reviews, expose secrets, disable audit logging, run destructive migrations, deploy to production, change access policies or incur paid-service spend without the required authorization. No live integration is assumed merely because a tool is listed in the registry.
