# Compliance Action Flows — Production

## 1. Trusted Source Only Rule
- Authoritative information may come **only** from domains listed in `compliance/sources/trusted-sources.yaml`.
- Current trusted set: bir.gov.ph, sss.gov.ph, philhealth.gov.ph, pagibigfund.gov.ph, sec.gov.ph, dole.gov.ph, privacy.gov.ph.
- Any attempt to register a regulatory change with a non-trusted URL is **rejected** by the MCP tool.

## 2. Regulatory Change Flow (when official sites update)
1. Compliance worker discovers a new RR / RMC / rate table / deadline / circular on an official site.
2. Calls MCP tool `register_regulatory_change` with:
   - agency, title, summary, **official_url** (must pass trusted-domain check), impact, required_actions, optional reference & effective_date.
3. System creates a Compliance Item tagged `REGULATORY-CHANGE`, priority HIGH or CRITICAL.
4. Item appears immediately on **CEO Dashboard** (`get_ceo_dashboard`).
5. GM and Auditor have visibility (same data store).
6. Every day the item remains open, `run_daily_compliance_reminders` increments the reminder count.
7. CEO reviews on Dashboard → either:
   - Issues a command (`ceo_issue_command`), or
   - Acknowledges with understanding language (`acknowledge_compliance_item` — e.g. “I understand, don’t remind me again”).
8. Acknowledgement is immutable and stops further automated reminders for that item.
9. Underlying obligation (if any) continues to be tracked until completed.

## 3. Pre-Deadline Obligation Flow (example: Tax Report 7 days before)
1. Compliance Team (tax-compliance-specialist) prepares the report using only trusted sources + internal books.
2. Creates item via `create_compliance_reminder` with due_date, priority HIGH/URGENT, category tax.
3. Item lands on CEO Dashboard.
4. Daily reminders continue until CEO acknowledges.
5. Auditor / GM can see status and can flag if needed.
6. Once acknowledged, reminders stop; the actual filing/payment is still executed and evidenced.

## 4. Priority / Tagging
- **CRITICAL** — ≤3 days or overdue or operational risk
- **URGENT** — ≤7 days or material exposure
- **HIGH** — ≤14 days
- **NORMAL** — routine
- All regulatory changes and compliance reminders carry tags and appear sorted by priority on the CEO Dashboard.

## 5. CEO Dashboard (data contract)
- Tool: `get_ceo_dashboard`
- Returns only items that still require CEO attention (open / overdue).
- UI is hosted in a **separate repository**; this MCP only supplies the data and the acknowledgement / command actions.
- CEO can:
  - Review
  - Acknowledge (stops reminders)
  - Issue commands (tracked on the item)

## 6. Daily Automation
- Cron (Asia/Manila): run `run_daily_compliance_reminders` every morning.
- Also part of or after the main daily report workflow.
- Ensures nothing falls off the CEO’s radar until formally acknowledged.

## 7. Audit Trail
- Every acknowledgement written to `data/memory/acknowledgements/`.
- Every regulatory change written to `data/memory/compliance/changes/`.
- All items in `data/memory/compliance/items/`.
- Auditor and GM can inspect at any time.

## 8. High-Risk Legal / Termination Flow (CEO always decides)

**Hard rule:** Termination of employees and other high-risk legal matters cannot be approved or implemented by Auditor, General Manager, Company Lawyer, or Law Implementor. They only coordinate and recommend. CEO decides.

1. HR / manager raises the matter → `create_high_risk_decision`
2. **Company Lawyer** produces analysis + recommendation + risks + sources
3. **Auditor** reviews facts, evidence, consistency, policy → can flag or block
4. **General Manager** consolidates operational view and sends recommendation to CEO
5. **CEO** decides via `record_ceo_high_risk_decision` (approve / reject / modify / request more info)
6. Only if approved → **Law Implementor** executes (`record_law_implementation`) and serves notification copies to CEO, Auditor, GM, Compliance, HR
7. If low-risk (not termination, not material) → may proceed with notification copy only to CEO

See also:
- `compliance/policies/high-risk-decisions.yaml`
- `compliance/policies/employee-termination.yaml`
- `workflows/high-risk-legal-decision.yaml`
- `organization/decision-authority.yaml`
