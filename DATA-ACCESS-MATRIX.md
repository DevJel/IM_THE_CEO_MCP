# CEO MCP — Data Access Matrix

| Resource / operation | CEO | General Manager | Work Quality Checker | Department agents |
|---|---:|---:|---:|---:|
| Aggregate CEO dashboard | Read | Denied | Denied | Denied |
| CEO private memory | Read/write | Denied | Denied | Denied |
| Executive audit feed | Read | Denied | Denied | Denied |
| Approved report metadata | Read | Read | Read | Not provisioned |
| Pending report queue | Read | Read | Read | Denied |
| Report detail for assigned review | Read | Review role | Review role | Denied |
| Approved DIOLE lessons | Read | Read | Read | Future least-privilege scope only |
| Safe policy/approval rules | Read | Read | Read | Safe subset only |
| Submit executive report | Yes | Denied | Denied | Denied |
| Review report | Denied | GM identity only | WQC identity only | Denied |
| Approve DIOLE lesson | Yes | Denied | Denied | Denied |
| Turso database credentials | MCP Worker only | Denied | Denied | Denied |

## Enforcement
- Roles are derived from separate bearer credentials in Secrets Store, never from request JSON.
- CEO aggregate dashboard, private memory and audit routes perform server-side role checks.
- Dashboard Worker receives only the CEO dashboard client token; the browser receives none.
- GM and WQC credentials are not bound to dashboard Worker.
- Department agents are not provisioned with these service credentials.
- Database tables are not directly exposed to any client; all access is through parameterized MCP operations.
- Private memory is never joined into department or company-wide dashboard projections.

## Data classification
- CEO private memory: restricted / CEO-only.
- Audit events and reviewer evidence: restricted executive governance.
- Pending reports: confidential / reviewer-scoped.
- Approved reports and approved DIOLE lessons: executive-approved information; sharing remains subject to organizational policy.
- Dashboard projections: metadata-only and bounded.
- Credentials, access tokens and secret values: never business data; Secrets Store only.

Any new resource or endpoint must add a row here and a negative authorization test before release.
