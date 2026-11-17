# IM THE CEO MCP — Master Process Map (Cloudflare Worker Friendly)

> **Multi-agent execution:** Use `start_multi_agent_process` / `resume_process_with_ceo_action`. See `docs/MULTI-AGENT.md`.


This document is the single easy-to-follow map of every important process.
Cloudflare Workers and AI agents should follow these steps exactly.

---

## A. Golden Rule (every agent, every time)

Before any work:

1. Call tool: `get_company_policy_stack`
2. Load branding, report standard, authority, and department instructions
3. Never invent numbers
4. Never approve high-risk actions unless you are the CEO

---

## B. Daily End-of-Day Report (Mandatory)

**Who triggers:** Cron / Cloudflare Cron Trigger / scheduled Worker  
**Tool:** `run_daily_report_workflow`

```
Step 1  Department workers produce domain outputs
Step 2  Department manager reviews + scores
Step 3  Department branded report (generate_branded_report)
Step 4  General Manager consolidates + risks/conflicts
Step 5  Auditor reviews (facts, evidence, confidence, policy)
Step 6  CEO Daily Executive Report generated
Step 7  Stored in memory + ready for distribution
```

**Schedule recommendation (Asia/Manila):** 17:30 Mon–Fri

Also run every morning:
```
Tool: run_daily_compliance_reminders
```
so open compliance items stay visible on CEO Dashboard until acknowledged.

---

## C. Compliance Reminder (Taxes, Benefits, Licenses)

**When:** Deadline approaching (7 / 14 / 30 days before) or regulatory change found

```
1. Compliance worker creates item
   Tool: create_compliance_reminder
   → appears on CEO Dashboard with priority tag

2. Every day until acknowledged
   Tool: run_daily_compliance_reminders
   → reminder_count increases, priority may upgrade

3. CEO opens Dashboard
   Tool: get_ceo_dashboard

4. CEO acknowledges
   Tool: acknowledge_compliance_item
   Statement example: "I understand, don't remind me again"
   → reminders STOP for that item
   → acknowledgement is logged for Auditor + GM
```

**Priority tags:** CRITICAL | URGENT | HIGH | NORMAL

---

## D. Regulatory Change (Official Government Site Updated)

**Only trusted domains allowed:**  
bir.gov.ph, sss.gov.ph, philhealth.gov.ph, pagibigfund.gov.ph,  
sec.gov.ph, dole.gov.ph, privacy.gov.ph

```
1. Compliance discovers change on official site
2. Tool: register_regulatory_change
   - Must pass trusted-domain check (otherwise REJECTED)
   - Creates HIGH/CRITICAL item automatically
3. Item appears on CEO Dashboard same day
4. Daily reminders until CEO acknowledges
5. Auditor + GM have full visibility
```

---

## E. High-Risk Legal Decision (especially Employee Termination)

**Hard rule:** CEO must decide. No one else may approve or implement.

```
1. HR / Manager raises the matter
   Tool: create_high_risk_decision
   category: employee_termination (or other high-risk)

2. Company Lawyer analyzes
   - Risks, legal ground, required notices, confidence, sources
   - Status → pending_auditor

3. Auditor reviews
   - Facts, evidence, consistency, policy
   - Can clear / flag / block
   - Status → pending_gm

4. General Manager consolidates
   - Operational view + recommendation to CEO
   - Status → pending_ceo

5. CEO decides
   Tool: record_ceo_high_risk_decision
   decision: approve | reject | modify | request_more_info

6. ONLY if approved → Law Implementor executes
   Tool: record_law_implementation
   - Fails if CEO approval is missing
   - Serves notification copies to CEO, Auditor, GM, Compliance, HR

7. If rejected or modified → returns to Lawyer/GM, no implementation
```

**Low-risk matters (not termination, not material):**  
May proceed with **notification copy only** to CEO. Still visible to Auditor/GM.

---

## F. CEO Dashboard (Data Contract for Separate UI Repo)

CEO UI (separate repo) should only need these tools:

| Need | Tool |
|------|------|
| See everything pending | `get_ceo_dashboard` |
| See legal decisions waiting | `list_pending_ceo_legal_decisions` |
| Acknowledge compliance item | `acknowledge_compliance_item` |
| Decide high-risk legal item | `record_ceo_high_risk_decision` |
| Issue a command on an item | `ceo_issue_command` |

UI never talks to departments directly. Everything goes through MCP tools.

---

## G. Authority Quick Reference

| Action | Who can decide |
|--------|----------------|
| Spend under ₱1,000 | Auto |
| Spend under ₱10,000 | Department Manager |
| Spend under ₱50,000 | General Manager |
| Spend ₱50,000+ | CEO |
| Change financial source data | Never GM |
| Terminate employee | **CEO only** |
| Major settlement / litigation | **CEO only** |
| Routine low-risk legal | Legal + notification to CEO |
| Acknowledge compliance reminder | CEO |

---

## H. What Cloudflare Workers Should Do

1. **Scheduled Worker (daily report)**  
   Call `run_daily_report_workflow` at 17:30 Asia/Manila.

2. **Scheduled Worker (compliance reminders)**  
   Call `run_daily_compliance_reminders` every morning.

3. **On-demand Worker / Agent**  
   - Load policy stack first  
   - Call the exact tool for the process above  
   - Never skip CEO step on high-risk items  

4. **CEO Dashboard Worker / Pages**  
   - Read: `get_ceo_dashboard` + `list_pending_ceo_legal_decisions`  
   - Write: acknowledge + CEO decision tools only  

Keep Workers thin. All business rules live in IM THE CEO MCP MCP.
