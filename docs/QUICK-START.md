# IM THE CEO MCP Quick Start (Production)

## 1. Install & run MCP

```bash
cd im-the-ceo-mcp
cp .env.example .env
npm ci
npm run build
npm start          # MCP server (stdio)
```

## 2. Mandatory daily jobs

```bash
npm run daily-compliance   # morning — keep CEO reminders alive
npm run daily-report       # end of day — full company report chain
```

Cron example (Asia/Manila):

```cron
0 8 * * 1-5   cd /opt/im-the-ceo-mcp && npm run daily-compliance
30 17 * * 1-5 cd /opt/im-the-ceo-mcp && npm run daily-report
```

## 3. CEO actions (via Dashboard UI or tools)

- See pending items → `get_ceo_dashboard` + `list_pending_ceo_legal_decisions`
- Stop a compliance reminder → `acknowledge_compliance_item` with “I understand, don’t remind me again”
- Approve/reject termination or other high-risk → `record_ceo_high_risk_decision`

## 4. Never do these

- Invent financial or tax figures
- Approve employee termination without CEO decision record
- Register regulatory changes from non-official websites
- Let GM modify source financial data
- Skip Auditor on high-risk path

## 5. Read next

- `docs/PROCESS-MAP.md` — every process in order
- `cloudflare/README.md` — how Workers should call tools
- `compliance/FLOWS.md` — detailed compliance + legal flows
