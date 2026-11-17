# CEO Executive Reporting Gates

## Purpose

Every department-originated report, operational update, KPI summary, decision brief, recommendation, incident report and task-completion claim intended for the CEO dashboard must pass two independent reviews before its substantive content is published to the CEO dashboard:

1. **General Manager (GM) review** — management accountability, operational completeness and organizational alignment.
2. **Work Quality Checker (WQC) review** — evidence, correctness, consistency, quality and acceptance criteria.

Both roles report directly to the CEO and operate as peer control roles. Neither reports to the other for review decisions. The GM coordinates operations; the WQC independently assesses the quality and integrity of the work and its evidence.

## Reporting structure

- CEO — executive authority and final decision-maker.
  - General Manager — operational coordination, departmental accountability and management review.
  - Work Quality Checker — independent quality assurance, verification and reporting-integrity review.

The CEO may delegate specific authority through tenant configuration, but neither GM nor WQC may approve their own review or bypass the other role's mandatory gate. Departments retain their existing owners, responsibilities and reporting lines. Department heads remain accountable for the source work and its correctness.

## Mandatory two-gate lifecycle

Every CEO-bound item receives a unique report ID and immutable source snapshot/hash, tenant ID, originating department, task/workflow ID, submitter, timestamps, evidence references, policy/workflow versions and sensitivity classification.

1. **Department submission:** the department owner certifies completeness and submits the report with source evidence, expected outcomes, actual outcomes, exceptions and unresolved risks.
2. **Intake validation:** MCP verifies identity, tenant, department ownership, schema, evidence references, workflow completion and report version. Invalid or incomplete submissions are blocked.
3. **GM review:** GM checks owner accountability, operational status, cross-department dependencies, resource/budget/commitment impacts, deadlines, exceptions, escalation, action ownership and alignment with approved priorities.
4. **WQC independent review:** WQC checks factual accuracy, calculations, source/evidence integrity, completeness, consistency, acceptance criteria, unsupported claims, material omissions and whether reported completion is independently verifiable.
5. **Reconciliation:** findings are returned to the originating owner for correction. Any correction creates a new version and invalidates approvals on the previous version. The source snapshot is never silently overwritten.
6. **Dual approval:** GM and WQC each approve the exact same report version/hash. Approval records include reviewer identity, timestamp, findings, evidence reviewed, checklist version and decision.
7. **CEO publication:** only when both approvals are valid, current and bound to the exact same version/hash may the MCP publish the approved executive brief to the CEO dashboard.
8. **Audit and learning:** retain review outcomes, corrections, rejected claims, final publication reference and eligible DIOLE learning candidates in append-only history.

## Gate logic

- GM approval AND WQC approval are both mandatory.
- Either rejection, return-for-correction, timeout, missing reviewer, conflict of interest, expired approval, version mismatch or unresolved critical finding blocks CEO publication.
- One reviewer cannot approve on behalf of the other.
- GM cannot override WQC quality rejection; WQC cannot assume GM operational authority.
- A CEO instruction cannot make an unverified claim appear verified. The CEO may explicitly request an exception review, but the item must remain visibly marked as unverified/exception-pending and must not be represented as dual-approved.
- Urgent critical-risk notifications may send a minimal alert to the CEO (report ID, severity, originating department, blocked status and reason category) without publishing unreviewed conclusions as verified facts. The full report remains gated unless a separately defined emergency disclosure policy authorizes it.
- Any edit, new evidence, material status change or changed scope after approval invalidates both approvals and restarts the gates.

## General Manager review checklist

GM must confirm:
- accountable department owner and responsible person/agent are identified;
- scope, deliverables, milestones and status are clear;
- cross-department dependencies and handoffs have receiving-owner acceptance;
- resources, deadlines, operational and financial impacts are disclosed;
- exceptions, blockers, overdue work and escalation are explicit;
- commitments are within delegated authority and approved limits;
- next actions have named owners and due dates;
- report is aligned with current approved priorities and operating plans.

GM reviews management completeness and accountability, not technical evidence quality as a substitute for WQC.

## Work Quality Checker review checklist

WQC must independently confirm:
- every material factual claim has traceable evidence;
- source references are valid, current and attributable;
- calculations, totals, dates, statuses and metrics are reproducible;
- outputs satisfy task acceptance criteria and required schemas;
- completion claims are supported by verification, not agent self-report alone;
- no contradictory, stale, fabricated or unsupported information is presented as fact;
- material risks, limitations, missing data and uncertainty are disclosed;
- quality defects and corrections are tracked to closure;
- final executive summary faithfully represents source material without exaggeration or omission.

WQC must not rewrite source evidence or silently alter the originating department's report. It may annotate, reject or return a version for correction.

## Independence and conflicts

- GM and WQC must have separate identities and approval scopes.
- A reviewer cannot review their own submitted work or work for which they were the responsible executor.
- If either reviewer is the report author, executor, conflicted party or unavailable, the MCP routes to a tenant-authorized alternate with equivalent scope; otherwise publication remains blocked.
- WQC's reporting line is directly to the CEO for quality findings. The GM cannot suppress or edit WQC findings.
- AI agents may prepare review evidence or perform checklist assistance, but only the registered GM and WQC principals (human or explicitly designated accountable role per tenant policy) may issue the respective approvals. An agent cannot impersonate either reviewer.

## Dashboard presentation

The CEO dashboard displays only:
- dual-approved executive briefs and their report/version IDs;
- approval identities and timestamps;
- source/evidence links and confidence/limitations;
- outstanding decisions and requested CEO actions;
- DIOLE-approved lessons relevant to the brief.

Blocked items are not shown as approved reports. The CEO may receive a separate gated-items alert with severity and reason metadata so that critical issues cannot be hidden by review delays. Clearly label report state: Draft, Awaiting GM, Awaiting WQC, Returned, Rejected, Blocked, Dual-Approved, Published, Superseded.

## Proposed MCP capabilities

These are contracts to implement, not claims that tools already exist:
- ceo_report_submit
- ceo_report_get_status
- gm_review_submit
- wqc_review_submit
- ceo_report_return_for_correction
- ceo_report_publish_if_dual_approved
- ceo_report_list_gated_alerts

The publish operation must perform an atomic server-side check that both approvals refer to the exact current report hash/version, correct tenant and required reviewer identities, active policy/checklist versions and unexpired approvals. Do not rely on a client or dashboard to enforce the gate.

## Security and audit requirements

Use default-deny authorization, tenant isolation, immutable versioning, idempotency keys, optimistic concurrency and append-only audit events. Log review decisions and denials without logging secrets. Prevent direct dashboard queries from retrieving pending report bodies through alternate APIs, search indexes, caches, exports or notifications. Enforce the same publication gate at every read surface.

## Acceptance tests

1. GM approves, WQC pending: report body is not available on CEO dashboard.
2. WQC approves, GM pending: report body is not available on CEO dashboard.
3. Both approve same version/hash: report becomes eligible for publication.
4. Approval refers to an older version/hash: publication is denied.
5. Report changes after either approval: both approvals become invalid.
6. Either reviewer rejects or requests correction: publication is blocked.
7. Agent attempts to impersonate GM/WQC: authorization denied and audited.
8. Same person submits and reviews: conflict check blocks or routes to alternate.
9. Cross-department handoff lacks receiving acceptance: GM gate fails.
10. Unsupported claim or missing evidence: WQC gate fails.
11. Direct dashboard/API/search/export path attempts to fetch pending report body: denied.
12. Critical blocked incident: CEO receives only configured minimal alert metadata, not an unverified executive brief.
13. Duplicate/retried review and publish calls: idempotent; no duplicate publication.
14. Tenant A cannot read Tenant B reports, reviews or alerts.

This specification is a required control design. Runtime implementation, integration and passing tests are required before claiming production enforcement.
