const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
const err = (message, status = 400) => json({ error: message }, status);
const arg = value => value == null ? { type: "null" } : typeof value === "number" ? { type: Number.isInteger(value) ? "integer" : "float", value } : { type: "text", value: String(value) };
async function credentials(env) {
  const [rawUrl, token] = await Promise.all([env.TURSO_DATABASE_URL.get(), env.TURSO_DATABASE_TOKEN.get()]);
  const url = new URL(rawUrl.replace(/^libsql:\/\//, "https://"));
  if (url.protocol !== "https:" || url.hostname !== "ceo-dashboard-devjel.aws-ap-southeast-2.turso.io" || url.username || url.password || url.search || url.hash) {
    throw new Error("CEO database endpoint is not on the approved database allowlist.");
  }
  return { url: url.origin, token };
}
async function query(env, statement, values = []) {
  const c = await credentials(env);
  const response = await fetch(c.url + "/v2/pipeline", { method: "POST", headers: { authorization: "Bearer " + c.token, "content-type": "application/json" }, body: JSON.stringify({ baton: null, requests: [{ type: "execute", stmt: { sql: statement, args: values.map(arg) } }, { type: "close" }] }), redirect: "error", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Database request failed: HTTP " + response.status);
  const payload = await response.json();
  const result = payload.results?.[0]?.response;
  if (result?.error) throw new Error("Database operation failed.");
  const table = result?.result;
  return (table?.rows || []).map(row => Object.fromEntries((table?.cols || []).map((col, i) => [col.name, row[i]?.value ?? null])));
}
async function actor(request, env) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token || token.length < 32 || token.length > 512) return null;
  const digest = async value => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  const candidate = await digest(token);
  const matches = async binding => {
    if (!binding || typeof binding.get !== "function") return false;
    const secret = await binding.get();
    if (!secret) return false;
    const expected = await digest(secret);
    let diff = 0;
    for (let i = 0; i < candidate.length; i++) diff |= candidate[i] ^ expected[i];
    return diff === 0;
  };
  const [ceo, gm, wqc, emailHandler] = await Promise.all([
    matches(env.CEO_DASHBOARD_CLIENT_TOKEN),
    matches(env.GM_REVIEW_TOKEN),
    matches(env.WQC_REVIEW_TOKEN),
    matches(env.EMAIL_HANDLER_TOKEN)
  ]);
  if (Number(ceo) + Number(gm) + Number(wqc) + Number(emailHandler) !== 1) return null;
  return emailHandler ? "email_handler" : ceo ? "ceo" : gm ? "general_manager" : "work_quality_checker";
}
async function dashboard(env) {
  // One parameter-free SELECT returns all compact dashboard projections in one Turso round trip.
  // Large report/inbox bodies and CEO private memory are deliberately excluded.
  const statement = `SELECT
    COALESCE((SELECT json_group_array(json_object('id',id,'report_type',report_type,'department',department,'version',version,'status',status,'created_at',created_at)) FROM (SELECT r.id,r.report_type,r.department,r.version,r.status,r.created_at FROM executive_reports r WHERE r.status='approved' AND (SELECT COUNT(DISTINCT v.reviewer_role) FROM report_reviews v WHERE v.report_id=r.id AND v.report_version=r.version AND v.content_hash=r.content_hash AND v.decision='approved')=2 ORDER BY r.created_at DESC LIMIT 20)), '[]') AS reports,
    COALESCE((SELECT json_group_array(json_object('id',id,'source',source,'subject',subject,'priority',priority,'status',status,'created_at',created_at)) FROM (SELECT id,source,subject,priority,status,created_at FROM executive_inbox WHERE status!='closed' ORDER BY created_at DESC LIMIT 20)), '[]') AS inbox,
    COALESCE((SELECT json_group_array(json_object('id',id,'title',title,'status',status,'risk_level',risk_level,'created_at',created_at)) FROM (SELECT id,title,status,risk_level,created_at FROM executive_decisions ORDER BY created_at DESC LIMIT 20)), '[]') AS decisions,
    COALESCE((SELECT json_group_array(json_object('id',id,'title',title,'status',status,'target_date',target_date)) FROM (SELECT id,title,status,target_date FROM strategic_goals ORDER BY created_at DESC LIMIT 20)), '[]') AS goals,
    COALESCE((SELECT json_group_array(json_object('id',id,'title',title,'status',status,'health',health,'target_date',target_date)) FROM (SELECT id,title,status,health,target_date FROM projects ORDER BY created_at DESC LIMIT 20)), '[]') AS projects,
    COALESCE((SELECT json_group_array(json_object('id',id,'title',title,'severity',severity,'likelihood',likelihood,'status',status)) FROM (SELECT id,title,severity,likelihood,status FROM risk_register WHERE status!='closed' ORDER BY created_at DESC LIMIT 20)), '[]') AS risks,
    COALESCE((SELECT json_group_array(json_object('id',id,'title',title,'severity',severity,'created_at',created_at)) FROM (SELECT id,title,severity,created_at FROM executive_notifications WHERE read_at IS NULL ORDER BY created_at DESC LIMIT 20)), '[]') AS notifications,
    COALESCE((SELECT json_group_array(json_object('id',id,'title',title,'starts_at',starts_at,'ends_at',ends_at,'status',status)) FROM (SELECT id,title,starts_at,ends_at,status FROM executive_agenda ORDER BY starts_at LIMIT 20)), '[]') AS agenda,
    COALESCE((SELECT json_group_array(json_object('id',id,'lesson',lesson,'outcome',outcome,'approved_at',approved_at)) FROM (SELECT id,lesson,outcome,approved_at FROM organizational_lessons WHERE status='approved' ORDER BY approved_at DESC LIMIT 20)), '[]') AS approved_lessons`;
  const row = (await query(env, statement))[0] || {};
  const data = {};
  for (const key of ["reports","inbox","decisions","goals","projects","risks","notifications","agenda","approved_lessons"]) {
    try { data[key] = JSON.parse(row[key] || "[]"); } catch { throw new Error("Dashboard projection data is invalid."); }
  }
  return { generated_at: now(), source: "ceo-dashboard-database", data, counts: Object.fromEntries(Object.entries(data).map(([key, rows]) => [key, rows.length])) };
}
const resources = [
  { uri: "mcp://ceo/dashboard", name: "CEO Dashboard", mimeType: "application/json" },
  { uri: "mcp://ceo/private-memory", name: "CEO Private Memory", mimeType: "application/json" },
  { uri: "mcp://reports/approved", name: "Approved Executive Reports", mimeType: "application/json" },
  { uri: "mcp://reports/pending", name: "Reports Awaiting Review", mimeType: "application/json" },
  { uri: "mcp://learning/approved", name: "Approved Organizational Lessons", mimeType: "application/json" },
  { uri: "mcp://audit/recent", name: "Recent Audit Events", mimeType: "application/json" },
  { uri: "mcp://organization/departments", name: "Department Directory", mimeType: "application/json" },
  { uri: "mcp://directives/recent", name: "Recent Executive Directives", mimeType: "application/json" }
];
const EMAIL_DEPARTMENT_CONTEXT = {
  finance: { role: "Finance", responsibilities: ["Validate quote arithmetic, invoicing and payment status from authorized records.", "Never change bank details or payment instructions from an email alone."], boundaries: ["Do not request passwords, OTPs, full card numbers or complete bank credentials.", "Escalate refunds, disputes, bank changes and suspected fraud for verified human approval."] },
  hr: { role: "Human Resources and Talent Acquisition", responsibilities: ["Handle recruitment, applicant status, onboarding, employment records and authorized employment verification.", "Verify requester identity and applicant/employee authority before sharing status."], boundaries: ["Employment verification requires valid consent or verified legal basis plus HR and Compliance approval.", "Disclose only employee name, start date and employment status when authorized; never disclose salary, benefits, medical, disciplinary or performance information."] },
  sales: { role: "Sales and Business Development", responsibilities: ["Qualify service enquiries, partnerships and commercial opportunities.", "Coordinate approved service scope with Operations and technical teams; obtain Finance review for pricing."], boundaries: ["No unapproved prices, discounts, contract terms, guarantees, client references or delivery commitments."] },
  marketing: { role: "Marketing", responsibilities: ["Assess relevance of business-related campaigns, media opportunities and marketing enquiries.", "Respect unsubscribe requests and suppression records."], boundaries: ["Never re-contact a suppressed marketing recipient for promotional purposes.", "Discard unrelated unsolicited promotion without forwarding it to other departments."] },
  engineering: { role: "Engineering", responsibilities: ["Review technical feasibility, integrations, incidents and product/system defects.", "Provide technical facts and safe remediation options to Support and Operations."], boundaries: ["Do not disclose credentials, internal topology, secrets, vulnerabilities or customer data."] },
  operations: { role: "Operations", responsibilities: ["Coordinate service delivery feasibility, capacity, SLA impact and cross-department handoffs.", "Identify the accountable owner and next update for each case."], boundaries: ["Do not promise timelines, staffing, capacity or service levels without an authorized operational check."] },
  support: { role: "Customer and Technical Support", responsibilities: ["Acknowledge customer requests, gather minimum necessary diagnostic details and coordinate resolution.", "Use clear, empathetic, human-centered communication and give realistic next steps."], boundaries: ["Do not ask for passwords or OTPs; do not expose other customers' data or internal notes."] },
  analytics: { role: "Analytics", responsibilities: ["Provide validated metrics and evidence for operational or commercial decisions.", "State source, period, definitions and confidence where data is supplied."], boundaries: ["Do not invent figures or infer sensitive personal details from incomplete data."] },
  legal: { role: "Legal", responsibilities: ["Review legal notices, contracts, disputes, regulatory requests and potential legal exposure.", "Preserve evidence and coordinate with Compliance and the accountable department."], boundaries: ["No automated legal admissions, legal advice, settlement positions or commitments; authorized human review is mandatory."] },
  compliance: { role: "Compliance", responsibilities: ["Review privacy, consent, identity, regulatory, policy, fraud and document-authenticity concerns.", "Confirm lawful basis, minimum disclosure, retention and escalation requirements."], boundaries: ["No disclosure or adverse decision based solely on automated document/AI signals; uncertain authenticity requires manual review."] }
};
const tools = [
  { name: "get_ceo_dashboard", description: "Read CEO dashboard data; reports are filtered through GM and WQC approval checks.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "get_company_policy_stack", description: "Read the safe governance boundary summary; never exposes secrets, prompts or CEO private memory.", inputSchema: { type: "object", properties: { department: { type: "string" } }, additionalProperties: false } },
  { name: "check_approval_required", description: "Read the mandatory dual-review and consequential-action requirements.", inputSchema: { type: "object", properties: {}, additionalProperties: false } }
];
async function readResource(uri, env, role) {
  if (uri === "mcp://ceo/dashboard") { if (role !== "ceo") throw new Error("CEO-only dashboard access."); return dashboard(env); }
  if (uri === "mcp://ceo/private-memory") {
    if (role !== "ceo") throw new Error("CEO-only private memory.");
    return query(env, "SELECT id,category,content,sensitivity,created_at,updated_at FROM ceo_private_memory WHERE owner_role='ceo' ORDER BY updated_at DESC LIMIT 200");
  }
  if (uri === "mcp://reports/approved") return query(env, "SELECT r.id,r.department,r.report_type,r.version,r.content_hash,r.status,r.created_by,r.created_at FROM executive_reports r WHERE r.status='approved' AND (SELECT COUNT(DISTINCT reviewer_role) FROM report_reviews v WHERE v.report_id=r.id AND v.report_version=r.version AND v.content_hash=r.content_hash AND v.decision='approved')=2 ORDER BY r.created_at DESC LIMIT 100");
  if (uri === "mcp://reports/pending") return query(env, "SELECT id,department,report_type,version,content_hash,status,created_by,created_at FROM executive_reports WHERE status='pending_review' ORDER BY created_at");
  if (uri === "mcp://learning/approved") return query(env, "SELECT id,source_report_id,lesson,evidence_json,outcome,approved_by,approved_at FROM organizational_lessons WHERE status='approved' ORDER BY approved_at DESC LIMIT 100");
  if (uri === "mcp://audit/recent") {
    if (role !== "ceo") throw new Error("CEO-only audit access.");
    return query(env, "SELECT id,actor,actor_role,action,subject_type,subject_id,outcome,metadata_json,created_at FROM audit_events ORDER BY created_at DESC LIMIT 100");
  }
  if (uri === "mcp://organization/departments") {
    if (role !== "ceo") throw new Error("CEO-only organization directory.");
    return [
      "finance", "hr", "sales", "marketing", "engineering",
      "operations", "support", "analytics", "legal", "compliance"
    ].map(id => ({ id, reports_to: "department-manager" }));
  }
  if (uri === "mcp://directives/recent") {
    if (role !== "ceo") throw new Error("CEO-only executive directives.");
    return query(env, "SELECT id,title,target_scope,status,issued_by,created_at,updated_at FROM directives ORDER BY created_at DESC LIMIT 100");
  }
  throw new Error("Resource not found.");
}
async function mcp(request, env, role) {
  const body = await request.json();
  if (body.jsonrpc !== "2.0" || !body.method) return err("Invalid JSON-RPC request.");
  const ok = value => json({ jsonrpc: "2.0", id: body.id ?? null, result: value });
  const bad = message => json({ jsonrpc: "2.0", id: body.id ?? null, error: { code: -32000, message } });
  try {
    if (body.method === "initialize") return ok({ protocolVersion: "2025-03-26", capabilities: { resources: {}, tools: {} }, serverInfo: { name: "im-the-ceo-mcp", version: "1.1.0" } });
    if (body.method === "notifications/initialized" || body.method.startsWith("notifications/")) return new Response(null, { status: 202 });
    if (body.method === "ping") return ok({});
    if (body.method === "resources/list") return ok({ resources });
    if (body.method === "resources/read") {
      const uri = String(body.params?.uri || "");
      return ok({ contents: [{ uri, mimeType: "application/json", text: JSON.stringify(await readResource(uri, env, role)) }] });
    }
    if (body.method === "tools/list") return ok({ tools });
    if (body.method === "tools/call") {
      const name = body.params?.name;
      let value;
      if (name === "get_ceo_dashboard") value = await dashboard(env);
      else if (name === "get_company_policy_stack") value = { rules: ["CEO private memory is CEO-only.", "Department context remains separate.", "GM and WQC must approve the same report version and content hash.", "Agents cannot approve their own work.", "No secret or internal prompt disclosure."] };
      else if (name === "check_approval_required") value = { report_publication: { reviewers: ["general_manager", "work_quality_checker"], same_version_and_hash: true, fail_closed: true }, consequential_actions: "preview, authorization, confirmation, idempotency and audit" };
      else throw new Error("Tool not enabled.");
      return ok({ content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: value, isError: false });
    }
    return json({ jsonrpc: "2.0", id: body.id ?? null, error: { code: -32601, message: "Method not found." } });
  } catch (e) { return bad(e instanceof Error ? e.message : "Internal error."); }
}
async function withIdempotency(request, env, role, action, work) {
  const key = (request.headers.get("idempotency-key") || "").trim();
  if (!/^[A-Za-z0-9._:-]{16,128}$/.test(key)) return err("A unique Idempotency-Key header (16–128 safe characters) is required.", 400);
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  await query(env, "DELETE FROM idempotency_keys WHERE created_at < ? AND response_json <> '{\"processing\":true}'", [cutoff]);
  const claim = await query(env, "INSERT INTO idempotency_keys(key,actor,action,response_json,created_at) VALUES(?,?,?,'{\"processing\":true}',?) ON CONFLICT(key) DO NOTHING RETURNING key", [key, role, action, now()]);
  if (!claim.length) {
    const existing = (await query(env, "SELECT actor,action,response_json FROM idempotency_keys WHERE key=?", [key]))[0];
    if (!existing || existing.actor !== role || existing.action !== action) return err("Idempotency key conflict.", 409);
    let saved;
    try { saved = JSON.parse(existing.response_json); } catch { return err("Idempotency record requires operator reconciliation.", 409); }
    if (saved.processing) return new Response(JSON.stringify({ error: "The original operation is still processing. Do not submit a new key until its outcome is reconciled." }), { status: 409, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "retry-after": "3" } });
    return new Response(JSON.stringify(saved.body), { status: saved.status || 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-idempotency-replayed": "true" } });
  }
  // Keep a processing claim if an unexpected exception occurs. This blocks a duplicate write
  // until an operator reconciles the outcome against the audit trail.
  let response;
  try { response = await work(); }
  catch (error) {
    if (error instanceof SyntaxError) {
      await query(env, "DELETE FROM idempotency_keys WHERE key=? AND actor=? AND action=? AND response_json=?", [key, role, action, '{"processing":true}']);
      return err("Invalid JSON request body.", 400);
    }
    throw error;
  }
  const body = await response.clone().json();
  await query(env, "UPDATE idempotency_keys SET response_json=? WHERE key=? AND actor=? AND action=?", [JSON.stringify({ status: response.status, body }), key, role, action]);
  return response;
}
async function rest(request, env, role) {
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/v1/email/department-context") {
    if (role !== "email_handler") return err("Email-handler integration credential required.", 403);
    const requested = (url.searchParams.get("departments") || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
    const unique = [...new Set(requested)];
    if (!unique.length || unique.length > 6 || unique.some(x => !Object.prototype.hasOwnProperty.call(EMAIL_DEPARTMENT_CONTEXT, x))) {
      return err("Provide one to six recognized department identifiers.", 400);
    }
    const category = (url.searchParams.get("category") || "general").slice(0, 80);
    const coordination = {
      recruitment: ["hr", "operations"], application_status: ["hr"],
      employment_verification: ["hr", "compliance", "legal"],
      service_enquiry: ["sales", "operations", "finance", "support"],
      service_offering: ["sales", "operations"], partnership: ["sales", "operations", "legal"],
      compliance: ["compliance", "legal", "operations"], finance: ["finance", "operations"],
      technical_support: ["support", "engineering", "operations"], general: ["support", "operations"]
    }[category] || unique;
    return json({
      source: "CEO_MCP", role: "email_handler", category,
      contexts: unique.map(department => ({ department, ...EMAIL_DEPARTMENT_CONTEXT[department] })),
      coordination: coordination.filter(department => unique.includes(department)),
      guardrails: ["Department data only; CEO private memory is inaccessible.", "Each department receives minimum necessary case context.", "Human approval is mandatory for employment disclosure, legal positions, pricing/contract commitments, payment changes and security matters."]
    });
  }
  if (request.method === "GET" && url.pathname === "/v1/dashboard") return role === "ceo" ? json(await dashboard(env)) : err("CEO-only dashboard access.", 403);
  if (request.method === "GET" && url.pathname === "/v1/reports") return json(await readResource(url.searchParams.get("status") === "pending" ? "mcp://reports/pending" : "mcp://reports/approved", env, role));
  const detail = url.pathname.match(/^\/v1\/reports\/([0-9a-f-]+)$/i);
  if (request.method === "GET" && detail) {
    const row = (await query(env, "SELECT id,department,report_type,version,content,content_hash,status,created_by,created_at FROM executive_reports WHERE id=?", [detail[1]]))[0];
    if (!row) return err("Report not found.", 404);
    const reviews = await query(env, "SELECT reviewer_role,decision,rationale,evidence_json,reviewed_at FROM report_reviews WHERE report_id=? AND report_version=? AND content_hash=?", [row.id,row.version,row.content_hash]);
    if (row.status === "approved") {
      const roles = new Set(reviews.filter(r => r.decision === "approved").map(r => r.reviewer_role));
      if (!roles.has("general_manager") || !roles.has("work_quality_checker")) return err("Approval integrity check failed.", 409);
    }
    return json({ ...row, reviews });
  }
  if (request.method === "POST" && url.pathname === "/v1/reports") {
    if (role !== "ceo") return err("CEO role required.", 403);
    return withIdempotency(request, env, role, "report.submit", async () => {
      const body = await request.json();
      if (typeof body.report_type !== "string" || typeof body.content !== "string" || !body.content.trim()) return err("report_type and content are required.");
      if (body.content.length > 100000) return err("Report content exceeds the 100 KB limit.", 413);
      const reportId = uid(), hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body.content)))].map(b => b.toString(16).padStart(2,"0")).join("");
      await query(env, "INSERT INTO executive_reports(id,department,report_type,version,content,content_hash,status,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)", [reportId, body.department || null, body.report_type, 1, body.content, hash, "pending_review", "ceo", now(), now()]);
      return json({ id: reportId, version: 1, content_hash: hash, status: "pending_review", required_reviews: ["general_manager","work_quality_checker"] }, 201);
    });
  }
  const review = url.pathname.match(/^\/v1\/reports\/([0-9a-f-]+)\/reviews$/i);
  if (request.method === "POST" && review) {
    if (role !== "general_manager" && role !== "work_quality_checker") return err("Dedicated reviewer credential required.", 403);
    return withIdempotency(request, env, role, "report.review:" + review[1], async () => {
      const body = await request.json(), reportId = review[1], version = Number(body.version), hash = String(body.content_hash || ""), decision = String(body.decision || "");
      if (!Number.isInteger(version) || !/^[a-f0-9]{64}$/.test(hash) || !["approved","rejected","changes_requested"].includes(decision) || typeof body.rationale !== "string" || body.rationale.trim().length < 5) return err("Invalid review payload.");
      const current = (await query(env, "SELECT id,version,content_hash,status FROM executive_reports WHERE id=?", [reportId]))[0];
      if (!current || current.version !== version || current.content_hash !== hash || current.status !== "pending_review") return err("Stale report version/hash or non-reviewable status.", 409);
      try {
        await query(env, "INSERT INTO report_reviews(id,report_id,report_version,content_hash,reviewer_role,decision,rationale,evidence_json,reviewed_by,reviewed_at) VALUES(?,?,?,?,?,?,?,?,?,?)", [uid(), reportId, version, hash, role, decision, body.rationale, JSON.stringify(Array.isArray(body.evidence) ? body.evidence : []), role, now()]);
      } catch {
        const existingReview = await query(env, "SELECT id FROM report_reviews WHERE report_id=? AND report_version=? AND content_hash=? AND reviewer_role=?", [reportId,version,hash,role]);
        if (existingReview.length) return err("This reviewer has already submitted a decision for this report version.", 409);
        throw new Error("Review could not be saved.");
      }
      if (decision !== "approved") await query(env, "UPDATE executive_reports SET status='rejected',updated_at=? WHERE id=? AND version=? AND content_hash=? AND status='pending_review'", [now(),reportId,version,hash]);
      await query(env, "UPDATE executive_reports SET status='approved',updated_at=? WHERE id=? AND version=? AND content_hash=? AND status='pending_review' AND (SELECT COUNT(DISTINCT reviewer_role) FROM report_reviews WHERE report_id=? AND report_version=? AND content_hash=? AND decision='approved')=2", [now(),reportId,version,hash,reportId,version,hash]);
      const count = Number(((await query(env, "SELECT COUNT(DISTINCT reviewer_role) AS n FROM report_reviews WHERE report_id=? AND report_version=? AND content_hash=? AND decision='approved'", [reportId,version,hash]))[0]?.n || 0));
      const finalStatus = (await query(env, "SELECT status FROM executive_reports WHERE id=?", [reportId]))[0]?.status || "missing";
      return json({ report_id: reportId, reviewer: role, decision, approvals_recorded: count, publication_status: finalStatus === "approved" ? "approved" : decision === "approved" ? "awaiting_other_reviewer" : "blocked" });
    });
  }
  if (request.method === "POST" && url.pathname === "/v1/ceo/private-memory") {
    if (role !== "ceo") return err("CEO-only private memory.", 403);
    return withIdempotency(request, env, role, "ceo.private-memory.create", async () => {
      const body = await request.json();
      if (typeof body.category !== "string" || typeof body.content !== "string" || !body.content.trim()) return err("category and content are required.");
      if (body.content.length > 20000) return err("Private memory item exceeds the 20 KB limit.", 413);
      const itemId = uid();
      await query(env, "INSERT INTO ceo_private_memory(id,owner_role,category,content,sensitivity,created_at,updated_at) VALUES(?,'ceo',?,?, 'private',?,?)", [itemId,body.category,body.content,now(),now()]);
      return json({ id: itemId, owner_role: "ceo", created: true }, 201);
    });
  }
  if (request.method === "POST" && url.pathname === "/v1/learning") {
    if (role !== "ceo") return err("CEO authorization required to approve DIOLE lessons.", 403);
    return withIdempotency(request, env, role, "diole.lesson.approve", async () => {
      const body = await request.json();
      if (typeof body.lesson !== "string" || body.lesson.trim().length < 5) return err("lesson is required.");
      if (body.lesson.length > 20000) return err("Lesson exceeds the 20 KB limit.", 413);
      const lessonId = uid();
      await query(env, "INSERT INTO organizational_lessons(id,source_report_id,lesson,evidence_json,outcome,status,approved_by,approved_at,created_at) VALUES(?,?,?,?,?,'approved','ceo',?,?)", [lessonId,body.source_report_id || null,body.lesson,JSON.stringify(Array.isArray(body.evidence) ? body.evidence : []),body.outcome || null,now(),now()]);
      return json({ id: lessonId, status: "approved" }, 201);
    });
  }
  return err("Route not found.", 404);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "POST") {
      const declared = Number(request.headers.get("content-length") || 0);
      if (declared > 131072) return err("Request body too large.", 413);
      if (!(request.headers.get("content-type") || "").toLowerCase().includes("application/json")) return err("Content-Type must be application/json.", 415);
      const actual = await request.clone().text();
      if (new TextEncoder().encode(actual).byteLength > 131072) return err("Request body too large.", 413);
    }
    if (request.method === "GET" && url.pathname === "/healthz") return json({ ok: true, service: "im-the-ceo-mcp", transport: "streamable-http" });
    if (request.method === "GET" && url.pathname === "/readyz") {
      try {
        const rows = await query(env, "SELECT 1 AS ready");
        return json({ ok: rows[0]?.ready === 1, service: "im-the-ceo-mcp", database: "reachable" });
      } catch {
        return json({ ok: false, service: "im-the-ceo-mcp", database: "unavailable" }, 503);
      }
    }
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "authorization,content-type,mcp-protocol-version", "access-control-max-age": "86400" } });
    try {
      const role = await actor(request, env);
      if (!role) return err("Unauthorized.", 401);
      if (url.pathname === "/mcp" && request.method === "POST") return mcp(request, env, role);
      return await rest(request, env, role);
    } catch {
      return err("Internal server error. Check the protected service diagnostics.", 500);
    }
  }
};
