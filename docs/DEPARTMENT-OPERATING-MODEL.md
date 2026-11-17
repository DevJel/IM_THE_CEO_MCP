# Department operating model and cross-functional handoffs

This document describes the intended operating model for all ten departments. The authoritative detailed charter for each department is exposed as an MCP resource at `mcp://department/{department}/charter`.

## Department catalogue

| Department | Owns | Key specialist roles |
|---|---|---|
| HR | Recruitment through onboarding, employee lifecycle, performance, employee relations and offboarding | Workforce planner, talent acquisition, onboarding, people operations, learning/performance, employee relations, offboarding |
| Sales | Lead qualification, discovery, proposals, pipeline, account management and renewals | SDR, inbound sales, solutions consultant, proposal specialist, account manager, sales operations |
| Marketing | Brand, content, SEO, social channels, campaigns, demand generation and attribution | Brand strategist, content, SEO, social, campaign, marketing analyst |
| Engineering | Product delivery, cloud, applications, integrations, databases, security, QA and reliability | Architect, backend/frontend, platform, database, QA, security, SRE |
| Operations | BPO/service delivery, capacity, scheduling, SOPs, quality, SLAs, vendors and continuity | Service delivery, capacity planner, process improvement, QA, SLA analyst, vendor and continuity coordinators |
| Support | Customer/internal support, ticketing, troubleshooting, incident coordination, knowledge base and feedback | Intake, customer service, technical support, incident coordinator, knowledge manager, customer success analyst |
| Analytics | Metric governance, data quality, dashboards, forecasting, anomaly detection and decision support | Data quality, BI, business analysis, forecasting, anomaly detection, data governance |
| Finance | AR/AP, reconciliation, cash, expenses, budgets, payroll validation, close and financial controls | Revenue, AR, AP, expenses, cash forecast, payroll, budget control, reconciliation |
| Legal | Contract, employment, corporate, disputes, privacy/IP research and approved legal implementation support | Company lawyer, contracts, employment law, corporate governance, privacy/IP, law implementor |
| Compliance | SEC, BIR, labor/benefits, licenses, regulatory monitoring, privacy coordination and evidence | Compliance officer, tax, labor/benefits, licensing, regulatory monitor, privacy compliance |

## Mandatory department work contract

Every department must:
1. Read its charter, department instructions, company policy stack, reporting chain and applicable approval matrix before acting.
2. Work only on its own domain and authorized records.
3. Create traceable work items with an owner, due date, priority, status and evidence references.
4. Produce daily, weekly and monthly reports appropriate to its cadence.
5. Report actuals separately from estimates, forecasts and hypotheses.
6. Use a confidence score with a short justification; identify missing or stale data.
7. Route work to another department using an explicit handoff; do not assume the recipient has accepted it.
8. Escalate critical risks immediately rather than waiting for the daily report.
9. Never treat an AI-generated draft as a human approval, legal opinion, payment, filing, deployment or external communication.
10. Keep sensitive data in authorized systems and minimize what appears in reports.

## Standard cross-department workflows

### Lead to cash
Marketing defines audience and campaign; Sales qualifies and scopes; Legal reviews non-standard terms; Operations validates delivery capacity; Finance validates price, margin, credit and billing; Support receives customer context; Analytics measures conversion and realization.

### Recruit to offboard
HR owns the employee lifecycle; Operations defines capacity and schedule needs; Finance validates payroll inputs and final-pay calculations; Compliance tracks statutory obligations; Legal reviews material employment matters; Engineering provisions or removes access only from approved tickets. High-risk separation requires the prescribed CEO decision path.

### Quote to delivery
Sales owns opportunity and customer requirements; Operations validates feasibility and capacity; Engineering validates technical dependencies; Finance checks margin and terms; Legal reviews deviations; Support receives the accepted service brief and escalation contacts.

### Incident to recovery
Support or Operations records the incident; Engineering diagnoses and restores systems; Compliance and Legal assess reportable or contractual impact; GM coordinates; CEO receives material/high-risk decisions. Preserve timeline, impact, actions, approvals and post-incident review.

### Regulatory change to control
Compliance monitors official sources and registers the obligation; Legal assesses interpretation; Finance/HR/Operations/Engineering implement their respective controls; Auditor tests evidence; GM consolidates; CEO receives critical risks and required decisions.

### Month-end to executive report
Each department closes its own evidence-backed metrics; Finance owns financial source records; Analytics validates cross-domain metrics; GM consolidates; Auditor independently reviews; CEO receives the decision-ready report.

## What this repository does not imply

A charter defines responsibility and authorization intent. It does not mean that a department has a deployed AI model, live data connector, mailbox, CRM, HRIS, payment permission or production automation. Those must be configured, authenticated, tested and separately authorized in the consuming runtime. Until then, workers may prepare drafts and recommendations only.
