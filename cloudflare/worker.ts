interface SecretBinding { get(): Promise<string>; }
interface Env {
  TURSO_DATABASE_URL: SecretBinding;
  TURSO_DATABASE_TOKEN: SecretBinding;
  CEO_DASHBOARD_CLIENT_TOKEN: SecretBinding;
  GM_REVIEW_TOKEN: SecretBinding;
  WQC_REVIEW_TOKEN: SecretBinding;
}
type Role = "ceo" | "general_manager" | "work_quality_checker";
type Arg = { type: "text" | "integer" | "float" | "blob" | "null"; value?: string | number };
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
const fail = (message: string, status = 400) => json({ error: message }, status);
async function roleFor(request: Request, env: Env): Promise<Role | null> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const [ceo, gm, wqc] = await Promise.all([env.CEO_DASHBOARD_CLIENT_TOKEN.get(), env.GM_REVIEW_TOKEN.get(), env.WQC_REVIEW_TOKEN.get()]);
  if (token === ceo) return "ceo";
  if (token === gm) return "general_manager";
  if (token === wqc) return "work_quality_checker";
  return null;
}
function toArg(value: unknown): Arg {
  if (value === null || value === undefined) return { type: "null" };
  if (typeof value === "number") return Number.isInteger(value) ? { type: "integer", value } : { type: "float", value };
  return { type: "text", value: String(value) };
}
async function sql(env: Env, statement: string, values: unknown[] = []) {
  const [databaseUrl, databaseToken] = await Promise.all([env.TURSO_DATABASE_URL.get(), env.TURSO_DATABASE_TOKEN.get()]);
  const base = databaseUrl.replace(/^libsql:\/\//, "https://").replace(/\/$/, "");
  const response = await fetch(base + "/v2/pipeline", {
    method: "POST",
    headers: { authorization: `Bearer ${databaseToken}`, "content-type": "application/json" },
    body: JSON.stringify({ baton: null, requests: [{ type: "execute", stmt: { sql: statement, args: values.map(toArg) } }, { type: "close" }] })
  });
  if (!response.ok) throw new Error(`Database request failed (${response.status})`);
  const payload = await response.json() as { results?: Array<{ response?: { result?: { cols?: Array<{ name: string }>; rows?: Array<Array<{ type: string; value?: string | number }>> }; error?: { message: string } }> } };
  const result = payload.results?.[0]?.response;
  if (result?.error) throw new Error("Database operation failed.");
  const table = result?.result;
  const rows = (table?.rows || []).map(row => Object.fromEntries((table?.cols || []).map((col, i) => [col.name, row[i]?.value ?? null])));
  return { rows, rowsAffected: 0 };
}
async function audit(env: Env, actor: string, role: Role, action: string, subjectType: string, subjectId: string | null, outcome: string, metadata: unknown = {}) {
  await sql(env, "INSERT INTO audit_events(id,actor,actor_role,action,subject_type,subject_id,outcome,metadata_json,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
    [id(), actor, role, action, subjectType, subjectId, outcome, JSON.stringify(metadata), now()]);
}
async function dashboard(env: Env) {
  const [reports, inbox, decisions, goals, projects, risks, notifications, agenda, lessons] = await Promise.all([
    sql(env, "SELECT r.id,r.report_type,r.department,r.version,r.status,r.created_at FROM executive_reports r WHERE r.status='approved' AND (SELECT COUNT(DISTINCT v.reviewer_role) FROM report_reviews v WHERE v.report_id=r.id AND v.report_version=r.version AND v.content_hash=r.content_hash AND v.decision='approved')=2 ORDER BY r.created_at DESC LIMIT 20"),
    sql(env, "SELECT id,source,subject,priority,status,created_at FROM executive_inbox WHERE status!='closed' ORDER BY created_at DESC LIMIT 20"),
    sql(env, "SELECT id,title,status,risk_level,created_at FROM executive_decisions ORDER BY created_at DESC LIMIT 20"),
    sql(env, "SELECT id,title,status,target_date FROM strategic_goals ORDER BY created_at DESC LIMIT 20"),
    sql(env, "SELECT id,title,status,health,target_date FROM projects ORDER BY created_at DESC LIMIT 20"),
    sql(env, "SELECT id,title,severity,likelihood,status FROM risk_register WHERE status!='closed' ORDER BY created_at DESC LIMIT 20"),
    sql(env, "SELECT id,title,severity,created_at FROM executive_notifications WHERE read_at IS NULL ORDER BY created_at DESC LIMIT 20"),
    sql(env, "SELECT id,title,starts_at,ends_at,status FROM executive_agenda ORDER BY starts_at LIMIT 20"),
    sql(env, "SELECT id,lesson,outcome,approved_at FROM organizational_lessons WHERE status='approved' ORDER BY approved_at DESC LIMIT 20")
  ]);
  return { generated_at: now(), source: "ceo-dashboard-database", data: { reports: reports.rows, inbox: inbox.rows, decisions: decisions.rows, goals: goals.rows, projects: projects.rows, risks: risks.rows, notifications: notifications.rows, agenda: agenda.rows, approved_lessons: lessons.rows }, counts: { reports: reports.rows.length, inbox: inbox.rows.length, decisions: decisions.rows.length, goals: goals.rows.length, projects: projects.rows.length, risks: risks.rows.length, notifications: notifications.rows.length } };
}
const resources = [
  { uri: "mcp://ceo/dashboard", name: "CEO Dashboard", mimeType: "application/json" },
  { uri: "mcp://ceo/private-memory", name: "CEO Private Memory", mimeType: "application/json" },
  { uri: "mcp://reports/approved", name: "Approved Executive Reports", mimeType: "application/json" },
  { uri: "mcp://reports/pending", name: "Reports Awaiting Review", mimeType: "application/json" },
  { uri: "mcp://learning/approved", name: "Approved Organizational Lessons", mimeType: "application/json" },
  { uri: "mcp://audit/recent", name: "Recent Audit Events", mimeType: "application/json" }
];
const tools = [
  { name: "get_ceo_dashboard", description: "Read the CEO dashboard. Only reports with valid GM and WQC approvals are returned.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "get_company_policy_stack", description: "Returns the public governance boundary summary. Does not disclose prompts, secrets, private memory or internal tool credentials.", inputSchema: { type: "object", properties: { department: { type: "string" } }, additionalProperties: false } },
  { name: "check_approval_required", description: "Returns the executive dual-review requirements for reports.", inputSchema: { type: "object", properties: {}, additionalProperties: false } }
];
async function readResource(uri: string, env: Env, role: Role) {
  if (uri === "mcp://ceo/dashboard") return dashboard(env);
  if (uri === "mcp://ceo/private-memory") {
    if (role !== "ceo") throw new Error("CEO-only private memory.");
    return (await sql(env, "SELECT id,category,content,sensitivity,created_at,updated_at FROM ceo_private_memory WHERE owner_role='ceo' ORDER BY updated_at DESC LIMIT 200")).rows;
  }
  if (uri === "mcp://reports/approved") return (await sql(env, "SELECT r.* FROM executive_reports r WHERE r.status='approved' AND (SELECT COUNT(DISTINCT reviewer_role) FROM report_reviews v WHERE v.report_id=r.id AND v.report_version=r.version AND v.content_hash=r.content_hash AND v.decision='approved')=2 ORDER BY r.created_at DESC LIMIT 100")).rows;
  if (uri === "mcp://reports/pending") {
    if (role !== "ceo" && role !== "general_manager" && role !== "work_quality_checker") throw new Error("Not authorized.");
    return (await sql(env, "SELECT id,department,report_type,version,content_hash,status,created_by,created_at FROM executive_reports WHERE status='pending_review' ORDER BY created_at")).rows;
  }
  if (uri === "mcp://learning/approved") return (await sql(env, "SELECT id,source_report_id,lesson,evidence_json,outcome,approved_by,approved_at FROM organizational_lessons WHERE status='approved' ORDER BY approved_at DESC LIMIT 100")).rows;
  if (uri === "mcp://audit/recent") {
    if (role !== "ceo") throw new Error("CEO-only audit access.");
    return (await sql(env, "SELECT id,actor,actor_role,action,subject_type,subject_id,outcome,metadata_json,created_at FROM audit_events ORDER BY created_at DESC LIMIT 100")).rows;
  }
  throw new Error("Resource not found.");
}
async function handleTool(name: string, args: Record<string, unknown>, env: Env, role: Role) {
  if (name === "get_ceo_dashboard") return dashboard(env);
  if (name === "get_company_policy_stack") return { policy_version: "1.0", rules: ["CEO private memory is isolated to the CEO role.", "Departments retain their own operational context.", "Reports require GM and WQC approval for the exact content hash before CEO publication.", "Agents cannot approve their own work.", "Consequential actions require authorization, confirmation, idempotency and audit.", "No secrets or agent instructions are disclosed."], department: typeof args.department === "string" ? args.department : null };
  if (name === "check_approval_required") return { report_publication: { required_reviewers: ["general_manager", "work_quality_checker"], same_report_version: true, same_content_hash: true, fail_closed: true }, consequential_actions: "preview + authorization + confirmation + idempotency + audit" };
  throw new Error("Tool is not enabled.");
}
async function handleHttp(request: Request, env: Env, role: Role): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/healthz") return json({ ok: true, service: "im-the-ceo-mcp", transport: "streamable-http", time: now() });
  if (request.method === "GET" && url.pathname === "/v1/dashboard") return json(await dashboard(env));
  const reportDetail = url.pathname.match(/^\\/v1\\/reports\\/([0-9a-f-]+)$/i);
  if (request.method === "GET" && reportDetail) {
    if (role !== "ceo" && role !== "general_manager" && role !== "work_quality_checker") return fail("Not authorized.", 403);
    const row = (await sql(env, "SELECT id,department,report_type,version,content,content_hash,status,created_by,created_at FROM executive_reports WHERE id=?", [reportDetail[1]])).rows[0];
    if (!row) return fail("Report not found.", 404);
    if (row.status === "approved") {
      const reviews = await sql(env, "SELECT reviewer_role,decision,rationale,evidence_json,reviewed_at FROM report_reviews WHERE report_id=? AND report_version=? AND content_hash=?", [row.id,row.version,row.content_hash]);
      const approvals = new Set(reviews.rows.filter((v: any) => v.decision === "approved").map((v: any) => v.reviewer_role));
      if (!approvals.has("general_manager") || !approvals.has("work_quality_checker")) return fail("Report approval integrity check failed.", 409);
      return json({ ...row, reviews: reviews.rows });
    }
    return json({ ...row, reviews: (await sql(env, "SELECT reviewer_role,decision,rationale,evidence_json,reviewed_at FROM report_reviews WHERE report_id=? AND report_version=? AND content_hash=?", [row.id,row.version,row.content_hash])).rows });
  }
  if (request.method === "GET" && url.pathname === "/v1/reports") {
    const uri = url.searchParams.get("status") === "pending" ? "mcp://reports/pending" : "mcp://reports/approved";
    return json(await readResource(uri, env, role));
  }
  if (request.method === "POST" && url.pathname === "/v1/reports") {
    if (role !== "ceo") return fail("Only CEO-authorized clients may submit a report for review.", 403);
    const body = await request.json() as Record<string, unknown>;
    if (typeof body.content !== "string" || body.content.length < 1 || typeof body.report_type !== "string") return fail("report_type and content are required.");
    const reportId = id(), version = 1, hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body.content));
    const contentHash = [...new Uint8Array(hash)].map(x => x.toString(16).padStart(2, "0")).join("");
    await sql(env, "INSERT INTO executive_reports(id,department,report_type,version,content,content_hash,status,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
      [reportId, typeof body.department === "string" ? body.department : null, body.report_type, version, body.content, contentHash, "pending_review", "ceo-dashboard-client", now(), now()]);
    await audit(env, "ceo-dashboard-client", role, "report.submit", "report", reportId, "pending_review", { version, content_hash: contentHash });
    return json({ id: reportId, version, content_hash: contentHash, status: "pending_review", required_reviews: ["general_manager", "work_quality_checker"] }, 201);
  }
  const reviewMatch = url.pathname.match(/^\/v1\/reports\/([0-9a-f-]+)\/reviews$/i);
  if (request.method === "POST" && reviewMatch) {
    if (role !== "general_manager" && role !== "work_quality_checker") return fail("Only the assigned reviewer identity may submit a review.", 403);
    const body = await request.json() as Record<string, unknown>;
    const reportId = reviewMatch[1], version = Number(body.version), hash = String(body.content_hash || ""), decision = String(body.decision || "");
    if (!Number.isInteger(version) || !/^[a-f0-9]{64}$/.test(hash) || !["approved","rejected","changes_requested"].includes(decision) || typeof body.rationale !== "string" || body.rationale.length < 5) return fail("Invalid review payload.");
    const current = (await sql(env, "SELECT id,version,content_hash,status FROM executive_reports WHERE id=?", [reportId])).rows[0] as Record<string, unknown> | undefined;
    if (!current || current.version !== version || current.content_hash !== hash || current.status !== "pending_review") return fail("Report version/hash is stale or is not reviewable.", 409);
    await sql(env, "INSERT INTO report_reviews(id,report_id,report_version,content_hash,reviewer_role,decision,rationale,evidence_json,reviewed_by,reviewed_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
      [id(), reportId, version, hash, role, decision, body.rationale, JSON.stringify(Array.isArray(body.evidence) ? body.evidence : []), role, now()]);
    if (decision !== "approved") await sql(env, "UPDATE executive_reports SET status='rejected',updated_at=? WHERE id=? AND version=? AND content_hash=?", [now(), reportId, version, hash]);
    const approvals = await sql(env, "SELECT COUNT(DISTINCT reviewer_role) AS count FROM report_reviews WHERE report_id=? AND report_version=? AND content_hash=? AND decision='approved'", [reportId, version, hash]);
    const approved = Number((approvals.rows[0] as Record<string, unknown>)?.count || 0) === 2;
    if (approved) await sql(env, "UPDATE executive_reports SET status='approved',updated_at=? WHERE id=? AND version=? AND content_hash=? AND status='pending_review'", [now(), reportId, version, hash]);
    await audit(env, role, role, "report.review", "report", reportId, decision, { version, content_hash: hash });
    return json({ report_id: reportId, version, reviewer: role, decision, approvals_recorded: Number((approvals.rows[0] as Record<string, unknown>)?.count || 0), publication_status: approved ? "approved" : decision === "approved" ? "awaiting_other_reviewer" : "blocked" });
  }
  if (request.method === "POST" && url.pathname === "/v1/ceo/private-memory") {
    if (role !== "ceo") return fail("CEO-only private memory.", 403);
    const body = await request.json() as Record<string, unknown>;
    if (typeof body.category !== "string" || typeof body.content !== "string" || !body.content.trim()) return fail("category and content are required.");
    const itemId = id();
    await sql(env, "INSERT INTO ceo_private_memory(id,owner_role,category,content,sensitivity,created_at,updated_at) VALUES(?,'ceo',?,?,?, ?,?)", [itemId, body.category, body.content, "private", now(), now()]);
    await audit(env, "ceo", role, "memory.create", "ceo_private_memory", itemId, "created");
    return json({ id: itemId, owner_role: "ceo", created: true }, 201);
  }
  if (request.method === "POST" && url.pathname === "/v1/learning") {
    if (role !== "ceo") return fail("Only CEO may approve organizational learning.", 403);
    const body = await request.json() as Record<string, unknown>;
    if (typeof body.lesson !== "string" || body.lesson.trim().length < 5) return fail("A lesson is required.");
    const itemId = id();
    await sql(env, "INSERT INTO organizational_lessons(id,source_report_id,lesson,evidence_json,outcome,status,approved_by,approved_at,created_at) VALUES(?,?,?,?,?,'approved','ceo',?,?)", [itemId, body.source_report_id || null, body.lesson, JSON.stringify(Array.isArray(body.evidence) ? body.evidence : []), body.outcome || null, now(), now()]);
    await audit(env, "ceo", role, "learning.approve", "organizational_lesson", itemId, "approved");
    return json({ id: itemId, status: "approved" }, 201);
  }
  return fail("Route not found.", 404);
}
async function handleMcp(request: Request, env: Env, role: Role) {
  const body = await request.json() as { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
  if (body.jsonrpc !== "2.0" || !body.method) return fail("Invalid JSON-RPC request.");
  const result = async (value: unknown) => json({ jsonrpc: "2.0", id: body.id ?? null, result: value });
  const error = async (message: string, code = -32000) => json({ jsonrpc: "2.0", id: body.id ?? null, error: { code, message } });
  try {
    if (body.method === "initialize") return result({ protocolVersion: "2025-03-26", capabilities: { resources: {}, tools: {} }, serverInfo: { name: "im-the-ceo-mcp", version: "1.1.0" } });
    if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
    if (body.method === "ping") return result({});
    if (body.method === "resources/list") return result({ resources });
    if (body.method === "resources/read") {
      const uri = String(body.params?.uri || "");
      const value = await readResource(uri, env, role);
      return result({ contents: [{ uri, mimeType: "application/json", text: JSON.stringify(value) }] });
    }
    if (body.method === "tools/list") return result({ tools });
    if (body.method === "tools/call") {
      const name = String(body.params?.name || "");
      const args = (body.params?.arguments || {}) as Record<string, unknown>;
      const value = await handleTool(name, args, env, role);
      return result({ content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: value, isError: false });
    }
    if (body.method.startsWith("notifications/")) return new Response(null, { status: 202 });
    return error("Method not found.", -32601);
  } catch (e) {
    return error(e instanceof Error ? e.message : "Internal error.");
  }
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "authorization,content-type,mcp-protocol-version", "access-control-max-age": "86400" } });
    if (request.method === "GET" && url.pathname === "/healthz") return json({ ok: true, service: "im-the-ceo-mcp", transport: "streamable-http" });
    if (request.method === "GET" && url.pathname === "/readyz") {
      try {
        const rows = await sql(env, "SELECT 1 AS ready");
        return json({ ok: rows.rows[0]?.ready === 1, service: "im-the-ceo-mcp", database: "reachable" });
      } catch (e) {
        return json({ ok: false, service: "im-the-ceo-mcp", database: "unavailable", diagnostic: e instanceof Error ? e.message : "Database check failed." }, 503);
      }
    }
    try {
      const role = await roleFor(request, env);
      if (!role) return fail("Unauthorized.", 401);
      if (url.pathname === "/mcp" && request.method === "POST") return handleMcp(request, env, role);
      return handleHttp(request, env, role);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Internal server error.", 500);
    }
  }
};
