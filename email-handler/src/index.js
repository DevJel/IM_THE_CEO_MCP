import PostalMime from "postal-mime";
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
const text = (value, max = 4000) => String(value ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").slice(0, max);
const uuid = () => crypto.randomUUID();
const bytesToHex = bytes => [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
const sha256 = async value => bytesToHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
const decodeKey = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const constantTimeEqual = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};
async function secret(binding) {
  if (!binding) return "";
  if (typeof binding.get === "function") return await binding.get() || "";
  return typeof binding === "string" ? binding : "";
}
async function turso(env, sql, args = []) {
  const [token, url] = await Promise.all([secret(env.TURSO_AUTH_TOKEN), Promise.resolve(env.TURSO_DATABASE_URL || "")]);
  if (!token || !url) throw new Error("database_not_configured");
  const endpoint = new URL(url.replace(/^libsql:\/\//, "https://"));
  if (endpoint.protocol !== "https:" || endpoint.hostname !== "im-the-ceo-email-handler-devjel.aws-ap-southeast-2.turso.io") throw new Error("database_endpoint_rejected");
  const response = await fetch(endpoint.origin + "/v2/pipeline", {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ baton: null, requests: [{ type: "execute", stmt: { sql, args: args.map(v => v === null ? { type: "null" } : typeof v === "number" ? { type: Number.isInteger(v) ? "integer" : "float", value: v } : { type: "text", value: String(v) }) } }, { type: "close" }] })
  });
  if (!response.ok) throw new Error("database_http_" + response.status);
  const payload = await response.json();
  const result = payload.results?.[0]?.response;
  if (result?.error) throw new Error("database_query_failed");
  return result?.result || null;
}
async function ready(env) {
  const missing = [];
  for (const [name, value] of [
    ["EMAIL_QUEUE", env.EMAIL_QUEUE], ["EMAIL_RAW", env.EMAIL_RAW], ["EMAIL_DOCUMENTS", env.EMAIL_DOCUMENTS],
    ["EMAIL_ALERTS", env.EMAIL_ALERTS], ["QUEUE_CONSUMER_ENABLED", env.QUEUE_CONSUMER_ENABLED === "true" ? "enabled" : ""], ["INGRESS_TOKEN", await secret(env.INGRESS_TOKEN)],
    ["HASH_PEPPER", await secret(env.HASH_PEPPER)], ["CONTACT_ENCRYPTION_KEY", await secret(env.CONTACT_ENCRYPTION_KEY)],
    ["TURSO_AUTH_TOKEN", await secret(env.TURSO_AUTH_TOKEN)], ["TURSO_DATABASE_URL", env.TURSO_DATABASE_URL], ["MCP_URL", await secret(env.MCP_URL)], ["MCP_TOKEN", await secret(env.MCP_TOKEN)]
  ]) if (!value) missing.push(name);
  if (missing.length) return { ready: false, missing };
  try { await turso(env, "SELECT 1"); return { ready: true, missing: [] }; }
  catch { return { ready: false, missing: ["TURSO_CONNECTIVITY"] }; }
}
function b64url(value) { const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(raw, c => c.charCodeAt(0)); }
async function verifyAccess(request, env) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || request.headers.get("cf-access-jwt-assertion") || "";
  if (token.length < 100 || token.length > 8192) throw new Error("access_assertion_required");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("invalid_access_assertion");
  const header = JSON.parse(new TextDecoder().decode(b64url(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(b64url(parts[1])));
  const teamDomain = String(env.ACCESS_TEAM_DOMAIN || "").replace("https://", "").replace("http://", "");
  const issuer = "https://" + (teamDomain.endsWith("/") ? teamDomain.slice(0, -1) : teamDomain);
  if (header.alg !== "RS256" || !header.kid || claims.iss !== issuer || !Array.isArray(claims.aud) || !claims.aud.includes(env.ACCESS_AUD)) throw new Error("access_claims_invalid");
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isInteger(claims.exp) || claims.exp <= now || !claims.sub || typeof claims.email !== "string" || claims.email_verified === false) throw new Error("access_token_expired_or_invalid");
  const jwksResponse = await fetch(issuer + "/cdn-cgi/access/certs", { headers: { accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(5000) });
  if (!jwksResponse.ok) throw new Error("access_jwks_unavailable");
  const jwks = await jwksResponse.json();
  const jwk = Array.isArray(jwks.keys) ? jwks.keys.find(k => k.kid === header.kid && (!k.use || k.use === "sig") && (!k.alg || k.alg === "RS256")) : null;
  if (!jwk) throw new Error("access_signing_key_unknown");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const signed = new TextEncoder().encode(parts[0] + "." + parts[1]);
  if (!await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(parts[2]), signed)) throw new Error("access_signature_invalid");
  const adminEmail = (await secret(env.ADMIN_EMAIL)).trim().toLowerCase();
  if (!adminEmail || claims.email.toLowerCase() !== adminEmail) throw new Error("ceo_identity_required");
  return { email: claims.email.toLowerCase(), role: "ceo" };
}
async function mcpDepartmentContext(env, departments, category) {
  const [baseUrl, token] = await Promise.all([secret(env.MCP_URL), secret(env.MCP_TOKEN)]);
  if (!baseUrl || !token) throw new Error("mcp_credentials_not_configured");
  const endpoint = new URL(baseUrl);
  if (endpoint.protocol !== "https:" || endpoint.hostname !== "im-the-ceo-mcp.imtheceomcp.workers.dev" || endpoint.pathname !== "/mcp") throw new Error("mcp_endpoint_rejected");
  const target = new URL("/v1/email/department-context", endpoint.origin);
  target.searchParams.set("departments", departments.join(","));
  target.searchParams.set("category", category);
  const response = await fetch(target, { method: "GET", headers: { authorization: "Bearer " + token, accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("mcp_department_context_http_" + response.status);
  const payload = await response.json();
  if (payload.role !== "email_handler" || !Array.isArray(payload.contexts) || payload.contexts.length !== departments.length) throw new Error("mcp_department_context_invalid");
  return payload;
}
async function encryptContact(email, keyValue) {
  const keyBytes = decodeKey(keyValue);
  if (keyBytes.length !== 32) throw new Error("contact_key_must_be_32_bytes_base64");
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt"]);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, new TextEncoder().encode(email));
  return { ciphertext: bytesToHex(ciphertext), nonce: bytesToHex(nonce) };
}

const safeFilename = value => {
  const leaf = text(value, 240).replace(/\\/g, "/").split("/").pop() || "attachment";
  const base = leaf.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "").slice(0, 100);
  return base || "attachment";
};
export function inspectAttachment(name, contentType, base64) {
  if (typeof base64 !== "string" || !base64 || base64.length > 2_800_000 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) throw new Error("attachment_base64_invalid");
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  if (!bytes.length || bytes.length > 2_000_000) throw new Error("attachment_size_invalid");
  const type = String(contentType || "").split(";")[0].trim().toLowerCase();
  let detected = "";
  if (bytes.length >= 5 && new TextDecoder().decode(bytes.slice(0,5)) === "%PDF-") detected = "application/pdf";
  else if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)) detected = "image/png";
  else if (bytes.length >= 3 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255) detected = "image/jpeg";
  else {
    try {
      const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(decoded)) detected = "text/plain";
    } catch {}
  }
  if (!detected || type !== detected) throw new Error("attachment_type_or_signature_rejected");
  return { filename: safeFilename(name), content_type: detected, bytes };
}

export function getDepartmentResponseDefaults(category, attachments = []) {
  const defaults = {
    recruitment: {
      greeting: "Applicant", summary: "We received your job application and supporting CV for review.",
      response: "Thank you for your interest in joining our organization. HR will review your qualifications against the role requirements. Receipt of an application does not constitute an offer or guarantee of employment.",
      requiredActions: "No additional document is requested at this stage. If shortlisted, HR may request identification, employment history or other role-related documents.",
      nextSteps: "HR will complete the initial screening and contact shortlisted applicants using the details provided in the application.",
      expectedUpdate: "We aim to provide a screening update within three business days, subject to application volume."
    },
    application_status: {
      greeting: "Applicant", summary: "You requested an update on a previously submitted employment application.",
      response: "Thank you for following up. HR will locate the application record and confirm its current screening stage before providing a status update.",
      requiredActions: "Please provide the position applied for and approximate submission date if these details were not included in the original email.",
      nextSteps: "HR will verify the application record and reply in this email thread. This acknowledgement does not imply a hiring decision.",
      expectedUpdate: "We aim to provide an update within two business days after the application record is located."
    },
    employment_verification: {
      greeting: "Contact", summary: "Your employment verification or employment-record request has been received.",
      response: "Thank you for your request. HR and Compliance will validate the request scope, identity and authorization before any employment information is disclosed. No verification outcome is being confirmed at this stage.",
      requiredActions: "Please provide the subject's written authorization, the exact information requested, the intended recipient and a secure contact channel. Do not send passwords or one-time codes.",
      nextSteps: "HR and Compliance will validate authorization and determine which records may lawfully be confirmed.",
      expectedUpdate: "We aim to provide an initial review update within two business days after complete authorization is received."
    },
    compliance: {
      greeting: "Contact", summary: "Your compliance, regulatory or document-verification inquiry has been referred for review.",
      response: "Thank you for contacting us. Compliance will review the request purpose, supporting evidence and applicable requirements. This acknowledgement is not a compliance clearance, legal opinion or verification result.",
      requiredActions: "Please provide the document reference, issuing organization, intended recipient and verification purpose. Share only information necessary for the review.",
      nextSteps: "Compliance will validate the scope and identify any additional evidence or specialist review required.",
      expectedUpdate: "We aim to provide an initial review update within two business days after the required details are complete."
    },
    finance: {
      greeting: "Client", summary: "Your invoice, billing or payment inquiry has been referred to Finance.",
      response: "Thank you for contacting us. Finance will verify the invoice reference against the approved billing record and reconcile any payment information. This acknowledgement does not confirm that funds have cleared or that an invoice is settled.",
      requiredActions: "Please provide the invoice number, invoice date and remittance reference. Do not send full bank credentials or card details.",
      nextSteps: "Finance will reconcile the records and provide a verified status or request any missing information.",
      expectedUpdate: "We aim to provide a reconciliation update within two business days after receiving the required references."
    },
    technical_support: {
      greeting: "User", summary: "Your technical-support request has been assigned for initial troubleshooting.",
      response: "Thank you for reporting the issue. Technical Support will review the service status and relevant logs before confirming the cause. Please do not send your password or one-time verification code.",
      requiredActions: "Please share the approximate time of the issue, device or browser type, exact error message and a screenshot with sensitive values redacted.",
      nextSteps: "Support will attempt to reproduce the issue, check relevant service logs and provide a safe remediation or escalation path.",
      expectedUpdate: "We aim to provide an initial technical update within one business day, depending on incident severity."
    },
    partnership: {
      greeting: "Partner", summary: "Your partnership or collaboration proposal has been referred for an initial fit and risk review.",
      response: "Thank you for sharing your proposal. Partnerships will assess strategic fit and coordinate with Operations and Compliance where required. This acknowledgement does not constitute acceptance of commercial terms or exclusivity.",
      requiredActions: "Please provide your organization profile, proposed collaboration model, target market, expected responsibilities and any draft terms for review.",
      nextSteps: "Partnerships will complete the initial assessment and propose a meeting if the opportunity aligns with current priorities.",
      expectedUpdate: "We aim to provide an initial response within three business days after receiving the requested overview."
    },
    service_offering: {
      greeting: "Service Provider", summary: "Your offer to provide services has been referred for vendor and capability review.",
      response: "Thank you for presenting your services. The relevant team will review the offering, capability fit, delivery assumptions and any applicable vendor requirements. No supplier appointment or commercial commitment is made by this acknowledgement.",
      requiredActions: "Please provide a company profile, service catalogue, delivery locations, references, security/compliance certifications and proposed commercial model.",
      nextSteps: "Operations and the relevant business owner will review the information and contact you if further due diligence is required.",
      expectedUpdate: "We aim to provide an initial review update within three business days."
    },
    service_enquiry: {
      greeting: "Prospective Client", summary: "Your IT, automation, cloud or business-process service inquiry has been routed to Sales and Operations.",
      response: "Thank you for considering our services. Sales and Operations will review the requested outcomes and map the scope to the appropriate capabilities before preparing a proposal or quotation.",
      requiredActions: "Please share your objectives, expected volumes, service hours, required integrations, target start date and any existing scope or RFP document.",
      nextSteps: "The team will assess scope, assumptions and dependencies and coordinate a discovery discussion if appropriate.",
      expectedUpdate: "We aim to confirm the discovery requirements within two business days after receiving the scope details."
    },
    general: {
      greeting: "Contact", summary: "Your inquiry has been received for initial assessment and department routing.",
      response: "Thank you for contacting the Office of the CEO. Your inquiry has been recorded for initial assessment and will be directed to the appropriate department. We will request clarification if the subject or intended outcome is not sufficiently clear.",
      requiredActions: "Please provide any missing context, the outcome you are seeking and the best business contact details for a response.",
      nextSteps: "The intake team will confirm the appropriate department and continue the discussion in this email thread.",
      expectedUpdate: "An initial routing update is targeted within two business days."
    }
  };
  const selected = defaults[category] || defaults.general;
  return { ...selected, greeting: selected.greeting, attachments };
}

export function buildStandardInquiryResponse({ ticket, subject, department, greeting, summary, response, requiredActions, nextSteps, expectedUpdate, attachments = [] }) {
  const clean = (value, max = 2000) => text(value, max).replace(/<[^>]*>/g, " ").replace(/[\r\n]+/g, " ").trim();
  const lines = [
    "Dear " + (clean(greeting, 100) || "Customer") + ",",
    "",
    "Thank you for contacting the Office of the CEO. We acknowledge receipt of your inquiry.",
    "Reference: " + clean(ticket, 100),
    "Subject: " + clean(subject, 180),
    "Handling department: " + (clean(department, 120) || "To be confirmed"),
    "",
    "INQUIRY SUMMARY",
    clean(summary) || "Your inquiry is under review.",
    "",
    "RESPONSE",
    clean(response) || "Our team is reviewing the details and supporting information provided.",
    "",
    "REQUIRED ACTIONS / DOCUMENTS",
    clean(requiredActions) || "No additional documents are requested at this stage.",
    "",
    "NEXT STEPS",
    clean(nextSteps) || "The responsible department will review the case and provide an update through this email thread.",
    "Expected update: " + (clean(expectedUpdate, 160) || "We will provide an update when the review is complete."),
    "",
    "ATTACHMENTS RECEIVED"
  ];
  if (attachments.length) for (const item of attachments.slice(0,5)) lines.push("- " + clean(item.filename, 120) + " (" + clean(item.content_type, 80) + ")");
  else lines.push("No attachments were recorded with this inquiry.");
  lines.push("", "Please reply to this email thread for matters related to this case. For an unrelated matter, please submit a new email so it can be registered under a separate reference.", "", "Regards,", "Office of the CEO", "IM THE CEO Email Support Desk", "", "This is a draft for internal review and is not an approval or confirmation of any requested action.");
  return lines.join("\n");
}

export function buildStandardInquiryHtml({ ticket, subject, department, content }) {
  const escapeHtml = value => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const headings = new Set(["INQUIRY SUMMARY", "RESPONSE", "REQUIRED ACTIONS / DOCUMENTS", "NEXT STEPS", "ATTACHMENTS RECEIVED"]);
  const body = text(content, 20000).split(/\r?\n/).map(line => {
    const value = line.trim();
    if (!value) return "";
    if (headings.has(value)) return "<h3 style=\"margin:24px 0 8px;color:#c66a2b;font-size:13px;letter-spacing:.08em\">" + escapeHtml(value) + "</h3>";
    if (value.startsWith("- ")) return "<p style=\"margin:4px 0 4px 18px\">• " + escapeHtml(value.slice(2)) + "</p>";
    return "<p style=\"margin:8px 0;line-height:1.65\">" + escapeHtml(value) + "</p>";
  }).join("");
  return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + escapeHtml(subject) + "</title></head><body style=\"margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#252525\"><div style=\"max-width:680px;margin:28px auto;background:#fff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden\"><div style=\"background:#292929;padding:24px 30px;color:#fff\"><div style=\"font-size:11px;letter-spacing:.18em;color:#f4a261;font-weight:700\">IM THE CEO</div><div style=\"font-size:22px;font-weight:700;margin-top:8px\">Office of the CEO</div><div style=\"font-size:12px;color:#d1d5db;margin-top:6px\">Email Inquiry Response · " + escapeHtml(department || "General") + "</div></div><div style=\"padding:28px 30px\"><div style=\"font-size:12px;color:#6b7280;margin-bottom:6px\">CASE REFERENCE</div><div style=\"font-size:16px;font-weight:700;margin-bottom:8px\">" + escapeHtml(ticket) + "</div><div style=\"font-size:14px;color:#555;margin-bottom:22px\">" + escapeHtml(subject) + "</div>" + body + "<div style=\"margin-top:28px;padding-top:18px;border-top:1px solid #e5e7eb;color:#6b7280;font-size:11px;line-height:1.6\">This message is a draft for internal review. It is not an approval, commitment, or confirmation of any requested action. Please reply to the original email thread for matters related to this case.</div></div></div></body></html>";
}
export function buildResponsePdf({ title, ticket, subject, content, createdAt = new Date().toISOString() }) {
  const clean = value => text(value, 20000).replace(/<[^>]*>/g, " ").replace(/\r\n?/g, "\n").split("\n").map(line => line.replace(/[ \t]+/g, " ").trim()).join("\n").trim();
  const lines = [];
  for (const paragraph of clean(content).split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      if ((line + " " + word).trim().length > 88) { if (line) lines.push(line); line = word; }
      else line = (line + " " + word).trim();
    }
    if (line) lines.push(line);
  }
  const ascii = value => String(value).normalize("NFKD").replace(/[^\x20-\x7E]/g, "?").replace(/([\\()])/g, "\\$1");
  const pageLines = [];
  for (let i = 0; i < lines.length; i += 48) pageLines.push(lines.slice(i, i + 48));
  if (!pageLines.length) pageLines.push([]);
  const objects = [];
  const pageIds = pageLines.map((_, index) => 4 + index * 2);
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push("<< /Type /Pages /Kids [" + pageIds.map(id => id + " 0 R").join(" ") + "] /Count " + pageIds.length + " >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  for (let index = 0; index < pageLines.length; index++) {
    const pageId = pageIds[index];
    const contentId = pageId + 1;
    const streamLines = [
      "BT", "/F1 16 Tf", "50 790 Td", "(" + ascii(clean(title) || "Email Inquiry Response") + ") Tj",
      "/F1 9 Tf", "0 -22 Td", "(DRAFT - NOT APPROVED FOR SENDING) Tj",
      "0 -18 Td", "(Ticket: " + ascii(ticket) + ") Tj",
      "0 -14 Td", "(Subject: " + ascii(clean(subject)) + ") Tj",
      "0 -14 Td", "(Created: " + ascii(createdAt) + ") Tj",
      "/F1 10 Tf"
    ];
    if (index > 0) streamLines.push("0 -18 Td", "(Continued - Page " + (index + 1) + ") Tj");
    for (const line of pageLines[index]) streamLines.push("0 -14 Td", "(" + ascii(line) + ") Tj");
    streamLines.push("ET");
    const stream = streamLines.join("\n");
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 3 0 R >> >> /Contents " + contentId + " 0 R >>");
    objects.push("<< /Length " + new TextEncoder().encode(stream).length + " >>\nstream\n" + stream + "\nendstream");
  }
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(new TextEncoder().encode(pdf).length);
    pdf += (i + 1) + " 0 obj\n" + objects[i] + "\nendobj\n";
  }
  const xref = new TextEncoder().encode(pdf).length;
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (const offset of offsets.slice(1)) pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
  return new TextEncoder().encode(pdf);
}
async function persistAttachments(env, caseId, receivedAt, attachments = []) {
  if (!Array.isArray(attachments) || attachments.length > 5) throw new Error("attachment_count_invalid");
  const stored = [];
  let total = 0;
  for (let i=0;i<attachments.length;i++) {
    const item = attachments[i] || {};
    const checked = inspectAttachment(item.filename, item.content_type, item.content_base64);
    total += checked.bytes.byteLength;
    if (total > 4_000_000) throw new Error("attachment_total_size_invalid");
    const ext = checked.content_type === "application/pdf" ? "pdf" : checked.content_type === "image/png" ? "png" : checked.content_type === "image/jpeg" ? "jpg" : "txt";
    const key = "cases/" + receivedAt.slice(0,10) + "/" + caseId + "/attachment-" + (i+1) + "." + ext;
    await env.EMAIL_DOCUMENTS.put(key, checked.bytes, { httpMetadata: { contentType: checked.content_type, cacheControl: "private, no-store" }, customMetadata: { case_id: caseId, classification: "restricted", original_filename: checked.filename } });
    stored.push({ filename: checked.filename, content_type: checked.content_type, size: checked.bytes.byteLength, object_key: key });
  }
  return stored;
}


export function classifyInquiry(subject, bodyText, bodyHtml = "") {
  const haystack = (String(subject || "") + " " + String(bodyText || "") + " " + String(bodyHtml || "").replace(/<[^>]*>/g, " ")).toLowerCase();
  const rules = [
    { category: "recruitment", departments: ["hr", "operations"], priority: "medium", patterns: [/\b(job application|apply for (a )?job|resume|curriculum vitae|cv attached|vacancy|job opening|career opportunity)\b/] },
    { category: "application_status", departments: ["hr"], priority: "medium", patterns: [/\b(application status|follow.?up.*application|interview result|recruitment update|my application|application update)\b/] },
    { category: "employment_verification", departments: ["hr", "compliance", "legal"], priority: "high", patterns: [/\b(employment verification|certificate of employment|coe|background check|employment record|proof of employment)\b/] },
    { category: "compliance", departments: ["compliance", "legal", "operations"], priority: "high", patterns: [/\b(compliance|regulatory|data privacy|privacy incident|breach|audit|legal notice|complaint|fraud|suspicious activity)\b/] },
    { category: "finance", departments: ["finance", "operations"], priority: "high", patterns: [/\b(invoice|billing|payment|refund|remittance|bank account|purchase order|quotation|pricing|cost estimate)\b/] },
    { category: "technical_support", departments: ["support", "engineering", "operations"], priority: "medium", patterns: [/\b(technical support|not working|error|bug|system down|login issue|access issue|integration|api issue|server)\b/] },
    { category: "partnership", departments: ["sales", "operations", "legal"], priority: "medium", patterns: [/\b(partnership|collaboration|strategic alliance|reseller|channel partner|joint venture)\b/] },
    { category: "service_offering", departments: ["sales", "operations"], priority: "medium", patterns: [/\b(offer (our|your) services|service offering|vendor proposal|outsourcing proposal|become a supplier|provide services)\b/] },
    { category: "service_enquiry", departments: ["sales", "operations", "finance", "support"], priority: "medium", patterns: [/\b(request for proposal|rfp|request a quote|service inquiry|services inquiry|business process outsourcing|bpo services|automation services|cloud services|it services)\b/] }
  ];
  for (const rule of rules) if (rule.patterns.some(pattern => pattern.test(haystack))) return { category: rule.category, departments: rule.departments, priority: rule.priority, confidence: "rules_match", source: "rules_v1" };
  return { category: "general", departments: ["support", "operations"], priority: "medium", confidence: "fallback", source: "rules_v1" };
}
function base64FromBytes(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
async function enqueueNormalizedMessage(env, payload) {
  const messageId = text(payload.provider_message_id || payload.message_id, 255).trim();
  if (!messageId) throw new Error("provider_message_id_required");
  const sender = text(payload.sender || payload.from, 320).trim();
  const recipient = text(payload.recipient || payload.to, 320).trim();
  if (!sender.includes("@") || !recipient.includes("@")) throw new Error("invalid_email_addresses");
  const receivedAt = new Date(payload.received_at || Date.now()).toISOString();
  const dedupeKey = "message:" + await sha256(messageId);
  const seen = await env.EMAIL_ALERTS.get(dedupeKey);
  if (seen) return { ok: true, duplicate: true, case_id: seen, status: "already_queued" };
  const caseId = await sha256("im-the-ceo-email:" + messageId);
  const ticketNumber = "CEO-" + receivedAt.slice(0,10).replace(/-/g,"") + "-" + caseId.slice(0,8).toUpperCase();
  const attachmentsInput = Array.isArray(payload.attachments) ? payload.attachments : [];
  if (attachmentsInput.length > 5) throw new Error("attachment_count_invalid");
  const storedAttachments = await persistAttachments(env, caseId, receivedAt, attachmentsInput);
  const rawKey = "ingress/" + receivedAt.slice(0, 10) + "/" + caseId + ".json";
  const rawRecord = {
    provider_message_id: messageId, sender, recipient, subject: text(payload.subject, 180),
    received_at: receivedAt, body_text: text(payload.body_text || payload.text, 100000),
    body_html: text(payload.body_html || payload.html, 200000),
    headers: Array.isArray(payload.headers) ? payload.headers.slice(0, 100) : [],
    attachments: storedAttachments
  };
  const classification = classifyInquiry(rawRecord.subject, rawRecord.body_text, rawRecord.body_html);
  try {
    await env.EMAIL_RAW.put(rawKey, JSON.stringify(rawRecord), { httpMetadata: { contentType: "application/json" }, customMetadata: { case_id: caseId, category: classification.category, departments: classification.departments.join(","), priority: classification.priority, classifier: classification.source, retention: "restricted" } });
    await env.EMAIL_QUEUE.send({
      provider_message_id: messageId, sender, recipient, subject: rawRecord.subject,
      received_at: receivedAt, attachments: storedAttachments, raw_object_key: rawKey
    });
    await env.EMAIL_ALERTS.put(dedupeKey, caseId, { expirationTtl: 60 * 60 * 24 * 30 });
    await env.EMAIL_ALERTS.put("case:" + caseId, JSON.stringify({ case_id: caseId, status: "queued_for_processing", received_at: receivedAt, category: classification.category, departments: classification.departments, priority: classification.priority, classifier: classification.source, attachments: storedAttachments.length, raw_object_key: rawKey, subject: rawRecord.subject, ticket_number: ticketNumber }), { expirationTtl: 60 * 60 * 24 * 30 });
  } catch (error) {
    await env.EMAIL_RAW.delete(rawKey).catch(() => {});
    await env.EMAIL_ALERTS.delete("case:" + caseId).catch(() => {});
    for (const item of storedAttachments) await env.EMAIL_DOCUMENTS.delete(item.object_key).catch(() => {});
    throw new Error("queue_persistence_unavailable");
  }
  return { ok: true, case_id: caseId, status: "queued", classification };
}

async function persistCase(env, message) {
  const [pepper, encryptionKey] = await Promise.all([secret(env.HASH_PEPPER), secret(env.CONTACT_ENCRYPTION_KEY)]);
  if (!pepper || !encryptionKey) throw new Error("contact_security_not_configured");
  const sender = text(message.sender, 320).trim().toLowerCase();
  const recipient = text(message.recipient, 320).trim().toLowerCase();
  if (!sender || !sender.includes("@") || !recipient || !recipient.includes("@")) throw new Error("invalid_email_addresses");
  const senderHash = await sha256(pepper + ":" + sender);
  const contact = await encryptContact(sender, encryptionKey);
  const receivedAt = new Date(message.received_at || Date.now()).toISOString();
  const caseId = await sha256("im-the-ceo-email:" + message.provider_message_id);
  const ticketNumber = "CEO-" + receivedAt.slice(0,10).replace(/-/g,"") + "-" + caseId.slice(0,8).toUpperCase();
  const rawKey = message.raw_object_key || ("ingress/" + receivedAt.slice(0, 10) + "/" + caseId + ".json");
  const rawObject = await env.EMAIL_RAW.get(rawKey);
  if (!rawObject) throw new Error("raw_email_object_missing");
  const rawRecord = await rawObject.json();
  const subject = text(rawRecord.subject || message.subject, 180).replace(/[\r\n]+/g, " ").trim();
  const safeSubject = subject || "Email inquiry";
  const bodyText = text(rawRecord.body_text, 100000) || text(rawRecord.body_html, 200000).replace(/<[^>]*>/g, " ");
  const classification = classifyInquiry(safeSubject, bodyText, rawRecord.body_html || "");
  const attachments = Array.isArray(message.attachments) ? message.attachments : [];
  await turso(env, "INSERT OR IGNORE INTO email_ingress_receipts(provider_message_id,received_at,status,case_id) VALUES(?,?,?,?)", [message.provider_message_id, receivedAt, "persisted", caseId]);
  await turso(env, "INSERT OR IGNORE INTO email_cases(id,ticket_number,provider_message_id,sender,recipient,subject,received_at,category,departments_json,priority,disposition,status,acknowledgement_status,raw_object_key,response_due_at,response_draft,response_subject,sender_hash,requires_human_review,human_approval_status,created_at,updated_at,ai_status,ai_risk,identity_check_status,sender_ciphertext,sender_nonce,sender_key_version) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [
    caseId, ticketNumber, message.provider_message_id, "[encrypted-contact]", "[restricted-recipient]", safeSubject, receivedAt, classification.category, JSON.stringify(classification.departments), classification.priority, "human_review_required", "queued", "pending", rawKey, new Date(Date.parse(receivedAt) + 30 * 60 * 1000).toISOString(), null, null, senderHash, 1, "required", receivedAt, receivedAt, "not_enabled", "unknown", "required", contact.ciphertext, contact.nonce, "v1"
  ]);
  await turso(env, "INSERT OR IGNORE INTO email_case_events(id,case_id,event_type,actor_type,actor_id,event_at,details_json) VALUES(?,?,?,?,?,?,?)", [caseId + ":received", caseId, "email.received", "system", "im-the-ceo-email-handler", receivedAt, JSON.stringify({ classification: "pending", human_review_required: true })]);
  if (attachments.length) await turso(env, "INSERT OR IGNORE INTO email_case_events(id,case_id,event_type,actor_type,actor_id,event_at,details_json) VALUES(?,?,?,?,?,?,?)", [caseId + ":attachments", caseId, "email.attachments_stored", "system", "im-the-ceo-email-handler", receivedAt, JSON.stringify({ attachments })]);
  for (const department of classification.departments) await turso(env, "INSERT OR IGNORE INTO email_case_assignments(id,case_id,department,assignment_status,assigned_at) VALUES(?,?,?,?,?)", [caseId + ":" + department, caseId, department, "pending", receivedAt]);
  const primaryDepartment = classification.departments[0] || "operations";
  const acknowledgementSubject = "We received your message — " + ticketNumber;
  const acknowledgementText = [
    "Hello,",
    "",
    "Thank you for contacting the Office of the CEO. Your message has been received and registered.",
    "",
    "Case number: " + ticketNumber,
    "Department: " + primaryDepartment,
    "Category: " + classification.category.replace(/_/g, " "),
    "Subject: " + safeSubject,
    "",
    "The responsible department will review your inquiry. This is an automated acknowledgement only; it is not an approval, decision, verification result or commercial commitment.",
    "",
    "Please reply to this email thread for updates about this case. Send an unrelated inquiry as a new email so it can receive a separate case number.",
    "",
    "Regards,",
    "Office of the CEO",
    "IM THE CEO"
  ].join("\\n");
  const escapeAck = value => String(value ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  const acknowledgementHtml = "<!doctype html><html><body style='font-family:Arial,sans-serif;color:#252525'><div style='max-width:640px;margin:auto;border:1px solid #ddd;border-radius:12px;overflow:hidden'><header style='background:#292929;color:#fff;padding:22px'><b style='color:#f4a261'>IM THE CEO</b><h2>Office of the CEO</h2></header><main style='padding:24px'><p>Hello,</p><p>Thank you for contacting the Office of the CEO. Your message has been received and registered.</p><p><b>Case number:</b> " + escapeAck(ticketNumber) + "<br><b>Department:</b> " + escapeAck(primaryDepartment) + "<br><b>Category:</b> " + escapeAck(classification.category.replace(/_/g," ")) + "<br><b>Subject:</b> " + escapeAck(safeSubject) + "</p><p>The responsible department will review your inquiry. This is an automated acknowledgement only; it is not an approval, decision, verification result or commercial commitment.</p><p>Please reply to this email thread for updates about this case. Send an unrelated inquiry as a new email so it can receive a separate case number.</p><p>Regards,<br>Office of the CEO<br>IM THE CEO</p></main></div></body></html>";
  const bccHash = await sha256(pepper + ":rjelvan@zohomail.com");
  await turso(env, "INSERT OR IGNORE INTO email_acknowledgements(id,case_id,ticket_number,recipient_hash,department,category,subject,plain_text,html_body,bcc_recipient_hash,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", [caseId + ":ack", caseId, ticketNumber, senderHash, primaryDepartment, classification.category, acknowledgementSubject, acknowledgementText, acknowledgementHtml, bccHash, "pending", receivedAt]);
  await turso(env, "UPDATE email_cases SET acknowledgement_status=? WHERE id=?", ["pending", caseId]);

  await turso(env, "INSERT OR IGNORE INTO email_case_events(id,case_id,event_type,actor_type,actor_id,event_at,details_json) VALUES(?,?,?,?,?,?,?)", [caseId + ":classified", caseId, "email.classified", "system", "rules_v1", receivedAt, JSON.stringify({ category: classification.category, departments: classification.departments, priority: classification.priority, confidence: classification.confidence, source: classification.source })]);
  let mcpState = "awaiting_mcp_connection";
  try {
    const context = await mcpDepartmentContext(env, classification.departments, classification.category);
    await turso(env, "UPDATE email_cases SET status=?,disposition=?,escalation_reason=NULL,updated_at=? WHERE id=?", ["queued", "department_context_ready", new Date().toISOString(), caseId]);
    await turso(env, "INSERT OR IGNORE INTO email_case_events(id,case_id,event_type,actor_type,actor_id,event_at,details_json) VALUES(?,?,?,?,?,?,?)", [caseId + ":department-context", caseId, "email.department_context_loaded", "system", "im-the-ceo-email-handler", new Date().toISOString(), JSON.stringify({ source: "CEO_MCP", departments: context.contexts.map(item => item.department), category: classification.category })]);
    mcpState = "queued";
  } catch {
    await turso(env, "UPDATE email_cases SET status=?,disposition=?,escalation_reason=?,updated_at=? WHERE id=?", ["awaiting_mcp_connection", "awaiting_department_context", "restricted_CEO_MCP_connection_unavailable", new Date().toISOString(), caseId]);
    await turso(env, "INSERT OR IGNORE INTO email_case_events(id,case_id,event_type,actor_type,actor_id,event_at,details_json) VALUES(?,?,?,?,?,?,?)", [caseId + ":department-context-pending", caseId, "email.department_context_held", "system", "im-the-ceo-email-handler", new Date().toISOString(), JSON.stringify({ reason: "restricted_CEO_MCP_connection_unavailable" })]);
  }
  await env.EMAIL_ALERTS.put("case:" + caseId, JSON.stringify({ case_id: caseId, status: mcpState, received_at: receivedAt, updated_at: new Date().toISOString() }), { expirationTtl: 60 * 60 * 24 * 30 });
  return { case_id: caseId, status: "queued", raw_object_key: rawKey };
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/healthz") return json({ ok: true, service: "im-the-ceo-email-handler", version: "1.0.0" });
    if (request.method === "GET" && url.pathname === "/readyz") {
      const status = await ready(env);
      return json({ ok: status.ready, service: "im-the-ceo-email-handler", readiness: status }, status.ready ? 200 : 503);
    }
    if (request.method === "POST" && url.pathname === "/ingest-mime") {
      const status = await ready(env);
      if (!status.ready) return json({ error: "service_not_ready", readiness: status }, 503);
      const expected = await secret(env.INGRESS_TOKEN);
      const supplied = request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "") || "";
      if (!constantTimeEqual(expected, supplied)) return json({ error: "unauthorized" }, 401);
      const raw = await request.arrayBuffer();
      if (raw.byteLength > 5_500_000) return json({ error: "payload_too_large" }, 413);
      try {
        const parsed = await PostalMime.parse(raw, { attachmentEncoding: "arraybuffer", maxNestingDepth: 20 });
        const headers = (parsed.headers || []).slice(0, 100).map(item => ({ name: text(item.key, 100), value: text(item.value, 2000) }));
        const messageId = headers.find(item => item.name.toLowerCase() === "message-id")?.value || uuid();
        const sender = parsed.from?.address || parsed.from || request.headers.get("x-ceo-envelope-sender") || "";
        const firstTo = Array.isArray(parsed.to) ? parsed.to[0] : parsed.to;
        const recipient = request.headers.get("x-ceo-original-recipient") || firstTo?.address || firstTo || "";
        const attachments = (parsed.attachments || []).map(item => ({
          filename: text(item.filename || "attachment", 120),
          content_type: text(item.mimeType || "application/octet-stream", 100),
          content_base64: base64FromBytes(new Uint8Array(item.content))
        }));
        if (attachments.length > 5) return json({ error: "attachment_count_invalid" }, 400);
        const result = await enqueueNormalizedMessage(env, {
          provider_message_id: messageId, sender, recipient,
          subject: parsed.subject || "Email inquiry", received_at: new Date().toISOString(),
          body_text: parsed.text || "", body_html: parsed.html || "", headers, attachments
        });
        return json(result, 202);
      } catch (error) {
        return json({ error: text(error?.message || "mime_ingress_failed", 100) }, 400);
      }
    }
    if (request.method === "POST" && url.pathname === "/ingest") {
      const status = await ready(env);
      if (!status.ready) return json({ error: "service_not_ready", readiness: status }, 503);
      const expected = await secret(env.INGRESS_TOKEN);
      const supplied = request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "") || request.headers.get("x-ceo-ingress-token") || "";
      if (!constantTimeEqual(expected, supplied)) return json({ error: "unauthorized" }, 401);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 5_500_000) return json({ error: "payload_too_large" }, 413);
      let payload;
      try { const rawBody = await request.arrayBuffer(); if (rawBody.byteLength > 5_500_000) return json({ error: "payload_too_large" }, 413); payload = JSON.parse(new TextDecoder().decode(rawBody)); }
      catch { return json({ error: "invalid_json" }, 400); }
      try { return json(await enqueueNormalizedMessage(env, payload), 202); }
      catch (error) { return json({ error: text(error?.message || "ingress_failed", 100) }, 400); }
    }
    if (url.pathname.startsWith("/api/")) {
      if (!["GET", "POST"].includes(request.method)) return json({ error: "method_not_allowed" }, 405);
      const expected = await secret(env.EMAIL_REVIEW_PROXY_TOKEN);
      const supplied = request.headers.get("x-ceo-email-proxy-token") || "";
      if (!expected || !constantTimeEqual(expected, supplied)) return json({ error: "unauthorized" }, 401);
      let actor;
      try { actor = await verifyAccess(request, env); } catch { return json({ error: "access_denied" }, 403); }
      const status = await ready(env);
      if (!status.ready) {
        if (request.method === "GET" && url.pathname === "/api/review-queue") {
          const listed = await env.EMAIL_ALERTS.list({ prefix: "case:", limit: 50 });
          const cases = [];
          for (const key of listed.keys || []) {
            try { const item = JSON.parse(await env.EMAIL_ALERTS.get(key.name) || "{}"); if (item.case_id) cases.push({ id: item.case_id, ticketNumber: item.ticket_number || item.case_id, subject: item.subject || "Email inquiry", category: item.category || "unclassified", departments: item.departments || [], priority: item.priority || "medium", status: item.status || "queued_for_processing", receivedAt: item.received_at, aiStatus: "disabled", aiRisk: "not_evaluated", attachmentsCount: item.attachments || 0 }); } catch {}
          }
          return json({ ready: false, processing: "queued_for_processing", count: cases.length, cases, readiness: status });
        }
        const queuedCaseMatch = url.pathname.match(/^\/api\/cases\/([a-f0-9-]{16,80})$/i);
        if (request.method === "GET" && queuedCaseMatch) {
          const item = JSON.parse(await env.EMAIL_ALERTS.get("case:" + queuedCaseMatch[1]) || "{}");
          if (!item.case_id || !item.raw_object_key) return json({ error: "case_not_found" }, 404);
          const raw = await env.EMAIL_RAW.get(item.raw_object_key);
          const rawEmail = raw ? await raw.json() : {};
          return json({ case: { id: item.case_id, ticketNumber: item.ticket_number, subject: item.subject, category: item.category, departments: item.departments || [], priority: item.priority, status: item.status, receivedAt: item.received_at, aiStatus: "disabled", aiRisk: "not_evaluated", requiresHumanReview: true, humanApprovalStatus: "not_started", draft: null, draftHash: null, draftHtml: "", identityCheckStatus: "required", escalationReason: "Database authentication is not configured; case is safely queued in private R2 and Cloudflare Queue.", sender: "Restricted contact", bodyPreview: text(rawEmail.body_text || String(rawEmail.body_html || "").replace(/<[^>]*>/g, " "), 4000), attachments: rawEmail.attachments || [], databaseReady: false }, approvals: [], requiredApprovals: [] });
        }
        if (request.method === "GET" && url.pathname === "/api/ai-playground") return json({ available: false, configured: false, mode: "disabled", canSend: false, note: "AI evaluation is disabled; the current categorizer is deterministic rules_v1." });
        return json({ error: "service_not_ready", readiness: status }, 503);
      }
      if (request.method === "GET" && url.pathname === "/api/overview") {
        const result = await turso(env, "SELECT status, COUNT(*) AS count FROM email_cases GROUP BY status");
        return json({ ok: true, counts: result?.rows || [] });
      }
      if (request.method === "GET" && url.pathname === "/api/review-queue") {
        const result = await turso(env, "SELECT id,ticket_number,acknowledgement_status,provider_message_id,subject,category,departments_json,priority,status,received_at,ai_status,ai_risk,ai_summary,requires_human_review,human_approval_status FROM email_cases ORDER BY received_at DESC LIMIT 100");
        const rows = result?.rows || [];
        return json({ count: rows.length, cases: rows.map(row => { let departments = []; try { departments = JSON.parse(row.departments_json || "[]"); } catch {} return { id: row.id, ticketNumber: row.ticket_number || row.provider_message_id, acknowledgementStatus: row.acknowledgement_status, subject: row.subject, category: row.category, departments, priority: row.priority, status: row.status, receivedAt: row.received_at, aiStatus: row.ai_status, aiRisk: row.ai_risk, aiSummary: row.ai_summary, requiresHumanReview: Boolean(row.requires_human_review), humanApprovalStatus: row.human_approval_status }; }) });
      }
      if (request.method === "GET" && url.pathname === "/api/ai-playground") return json({ available: false, configured: false, mode: "disabled", canSend: false, note: "AI evaluation is not implemented or enabled. The current classifier is deterministic rules_v1. Outbound email and approval actions remain disabled." });
      const casePrefix = "/api/cases/";
      const caseIdCandidate = url.pathname.startsWith(casePrefix) ? url.pathname.slice(casePrefix.length) : "";
      const caseMatch = /^[a-f0-9-]{16,80}$/i.test(caseIdCandidate) ? [null, caseIdCandidate] : null;
      if (request.method === "GET" && caseMatch) {
        const result = await turso(env, "SELECT id,ticket_number,acknowledgement_status,provider_message_id,subject,category,departments_json,priority,status,received_at,ai_status,ai_risk,ai_summary,requires_human_review,human_approval_status,response_draft,response_subject,response_content_sha256,identity_check_status,escalation_reason,sender_display_name,raw_object_key FROM email_cases WHERE id=?", [caseMatch[1]]);
        const row = result?.rows?.[0];
        if (!row) return json({ error: "case_not_found" }, 404);
        const approvals = await turso(env, "SELECT approval_type,approver_email,decision,content_sha256,decision_at,notes FROM email_approvals WHERE case_id=? ORDER BY decision_at", [caseMatch[1]]);
        const attachmentEvent = await turso(env, "SELECT details_json FROM email_case_events WHERE case_id=? AND event_type=?", [caseMatch[1], "email.attachments_stored"]);
        let attachments = []; try { attachments = JSON.parse(attachmentEvent?.rows?.[0]?.details_json || "{}").attachments || []; } catch {}
        let departments = []; try { departments = JSON.parse(row.departments_json || "[]"); } catch {}
        let bodyPreview = "";
        try { const raw = await env.EMAIL_RAW.get(row.raw_object_key); const rawEmail = raw ? await raw.json() : {}; bodyPreview = text(rawEmail.body_text || String(rawEmail.body_html || "").replace(/<[^>]*>/g, " "), 4000); } catch {}
        const draftHtml = row.response_draft ? buildStandardInquiryHtml({ ticket: row.ticket_number || row.provider_message_id, subject: row.response_subject || row.subject, department: departments.join(", ") || row.category, content: row.response_draft }) : "";
        return json({ case: { id: row.id, ticketNumber: row.ticket_number || row.provider_message_id, acknowledgementStatus: row.acknowledgement_status, subject: row.subject, category: row.category, departments, priority: row.priority, status: row.status, receivedAt: row.received_at, aiStatus: row.ai_status, aiRisk: row.ai_risk, aiSummary: row.ai_summary, requiresHumanReview: Boolean(row.requires_human_review), humanApprovalStatus: row.human_approval_status, draft: row.response_draft, draftHash: row.response_content_sha256, draftHtml, identityCheckStatus: row.identity_check_status, escalationReason: row.escalation_reason, sender: row.sender_display_name || "Restricted contact", bodyPreview, attachments }, approvals: approvals?.rows || [], requiredApprovals: [] });
      }



      const attachmentDownload = url.pathname.match(/^\/api\/cases\/([a-f0-9-]{16,80})\/attachments\/(\d+)$/i);
      if (request.method === "GET" && attachmentDownload) {
        const index = Number(attachmentDownload[2]);
        if (!Number.isInteger(index) || index < 0 || index > 4) return json({ error: "attachment_not_found" }, 404);
        const event = await turso(env, "SELECT details_json FROM email_case_events WHERE case_id=? AND event_type=?", [attachmentDownload[1], "email.attachments_stored"]);
        let attachments = []; try { attachments = JSON.parse(event?.rows?.[0]?.details_json || "{}").attachments || []; } catch {}
        const item = attachments[index];
        if (!item?.object_key) return json({ error: "attachment_not_found" }, 404);
        const object = await env.EMAIL_DOCUMENTS.get(item.object_key);
        if (!object) return json({ error: "attachment_not_found" }, 404);
        return new Response(object.body, { headers: { "content-type": item.content_type, "content-disposition": "attachment; filename=\"" + safeFilename(item.filename) + "\"", "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox" } });
      }
      const responsePdfDownload = url.pathname.match(/^\/api\/cases\/([a-f0-9-]{16,80})\/response-pdf$/i);
      if (request.method === "GET" && responsePdfDownload) {
        const event = await turso(env, "SELECT details_json FROM email_case_events WHERE case_id=? AND event_type=? ORDER BY event_at DESC LIMIT 1", [responsePdfDownload[1], "email.response_pdf_created"]);
        let details = {}; try { details = JSON.parse(event?.rows?.[0]?.details_json || "{}"); } catch {}
        if (!details.object_key) return json({ error: "response_pdf_not_found" }, 404);
        const object = await env.EMAIL_DOCUMENTS.get(details.object_key);
        if (!object) return json({ error: "response_pdf_not_found" }, 404);
        return new Response(object.body, { headers: { "content-type": "application/pdf", "content-disposition": "attachment; filename=\"response-draft.pdf\"", "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox" } });
      }
      const responseDraftMatch = url.pathname.match(/^\/api\/cases\/([a-f0-9-]{16,80})\/response-draft$/i);
      if (request.method === "POST" && responseDraftMatch) {
        let input;
        try { input = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
        const found = await turso(env, "SELECT id,provider_message_id,subject,category,departments_json FROM email_cases WHERE id=?", [responseDraftMatch[1]]);
        const item = found?.rows?.[0];
        if (!item) return json({ error: "case_not_found" }, 404);
        const attachmentEvent = await turso(env, "SELECT details_json FROM email_case_events WHERE case_id=? AND event_type=?", [item.id, "email.attachments_stored"]);
        let attachments = []; try { attachments = JSON.parse(attachmentEvent?.rows?.[0]?.details_json || "{}").attachments || []; } catch {}
        let departments = []; try { departments = JSON.parse(item.departments_json || "[]"); } catch {}
        const responseDefaults = getDepartmentResponseDefaults(item.category, attachments);
        const draft = buildStandardInquiryResponse({
          ticket: item.ticket_number || item.provider_message_id, subject: item.subject, department: departments.join(", ") || item.category,
          greeting: input.greeting || responseDefaults.greeting, summary: input.summary || responseDefaults.summary,
          response: input.response || responseDefaults.response,
          requiredActions: input.required_actions || responseDefaults.requiredActions,
          nextSteps: input.next_steps || responseDefaults.nextSteps,
          expectedUpdate: input.expected_update || responseDefaults.expectedUpdate, attachments
        });
        const draftSubject = "Re: " + text(item.subject, 160);
        const digest = await sha256(draftSubject + "\n" + draft);
        const now = new Date().toISOString();
        await turso(env, "UPDATE email_cases SET response_draft=?,response_subject=?,response_content_sha256=?,status=?,disposition=?,human_approval_status=?,updated_at=? WHERE id=?", [draft, draftSubject, digest, "pending_review", "response_draft_created", "required", now, item.id]);
        await turso(env, "INSERT OR IGNORE INTO email_case_events(id,case_id,event_type,actor_type,actor_id,event_at,details_json) VALUES(?,?,?,?,?,?,?)", [uuid(), item.id, "email.response_draft_created", "ceo", actor.email, now, JSON.stringify({ content_sha256: digest, template: "standard-inquiry-v1", attachments: attachments.length, approval_required: true })]);
        const html = buildStandardInquiryHtml({ ticket: item.provider_message_id, subject: draftSubject, department: departments.join(", ") || item.category, content: draft });
        return json({ ok: true, draft: { subject: draftSubject, content: draft, html, content_sha256: digest, template: "standard-inquiry-v1", approval_required: true, send_enabled: false } }, 201);
      }
      const pdfMatch = url.pathname.match(/^\/api\/cases\/([a-f0-9-]{16,80})\/pdf-draft$/i);
      if (request.method === "POST" && pdfMatch) {
        const found = await turso(env, "SELECT id,provider_message_id,subject,response_draft,response_subject,response_content_sha256 FROM email_cases WHERE id=?", [pdfMatch[1]]);
        const item = found?.rows?.[0];
        if (!item) return json({ error: "case_not_found" }, 404);
        if (!item.response_draft || !item.response_content_sha256) return json({ error: "response_draft_required" }, 409);
        const createdAt = new Date().toISOString();
        const pdf = buildResponsePdf({ title: item.response_subject || "Email Inquiry Response", ticket: item.ticket_number || item.provider_message_id, subject: item.subject, content: item.response_draft, createdAt });
        const key = "cases/" + createdAt.slice(0,10) + "/" + item.id + "/response-draft-" + createdAt.replace(/[^0-9]/g,"") + ".pdf";
        await env.EMAIL_DOCUMENTS.put(key, pdf, { httpMetadata: { contentType: "application/pdf", cacheControl: "private, no-store" }, customMetadata: { case_id: item.id, classification: "restricted", status: "draft_only", content_sha256: item.response_content_sha256 } });
        await turso(env, "INSERT OR IGNORE INTO email_case_events(id,case_id,event_type,actor_type,actor_id,event_at,details_json) VALUES(?,?,?,?,?,?,?)", [uuid(), item.id, "email.response_pdf_created", "ceo", actor.email, createdAt, JSON.stringify({ object_key: key, content_type: "application/pdf", status: "draft_only", content_sha256: item.response_content_sha256 })]);
        return json({ ok: true, document: { object_key: key, filename: "response-" + item.provider_message_id + ".pdf", content_type: "application/pdf", status: "draft_only", content_sha256: item.response_content_sha256, send_enabled: false } }, 201);
      }
      const actionParts = url.pathname.split("/");
      if (request.method === "POST" && actionParts.length === 5 && actionParts[1] === "api" && actionParts[2] === "cases" && ["approve", "draft", "gm-unavailable", "ai-evaluate"].includes(actionParts[4])) {
        return json({ error: "reviewer_roles_not_configured", message: "GM, Auditor, WQC and department reviewer identities must be provisioned before review actions can be enabled.", actor: actor.role }, 403);
      }
      return json({ error: "not_found" }, 404);
    }
    return json({ error: "not_found" }, 404);
  },

  async email(message, env) {
    if (message.rawSize > 5_500_000) { message.setReject("Message exceeds the CEO intake size limit."); return; }
    const parsed = await PostalMime.parse(message.raw, { attachmentEncoding: "arraybuffer", maxNestingDepth: 20 });
    const headers = (parsed.headers || []).slice(0, 100).map(item => ({ name: text(item.key, 100), value: text(item.value, 2000) }));
    const messageId = headers.find(item => item.name.toLowerCase() === "message-id")?.value || uuid();
    const attachments = (parsed.attachments || []).map(item => ({
      filename: text(item.filename || "attachment", 120),
      content_type: text(item.mimeType || "application/octet-stream", 100),
      content_base64: base64FromBytes(new Uint8Array(item.content))
    }));
    if (attachments.length > 5) { message.setReject("The CEO intake accepts up to five supported attachments."); return; }
    try {
      await enqueueNormalizedMessage(env, {
        provider_message_id: messageId, sender: message.from, recipient: message.to,
        subject: parsed.subject || "Email inquiry", received_at: new Date().toISOString(),
        body_text: parsed.text || "", body_html: parsed.html || "", headers, attachments
      });
    } catch (error) {
      if (/attachment_|invalid_email|provider_message_id_required/.test(String(error?.message || ""))) {
        message.setReject("The CEO intake could not accept this message or its attachments.");
        return;
      }
      throw error;
    }
  },
  async queue(batch, env) {
    for (const message of batch.messages) {
      try { await persistCase(env, message.body); message.ack(); }
      catch (error) {
        await env.EMAIL_ALERTS.put("last-error", JSON.stringify({ code: text(error?.message || "processing_failed", 80), at: new Date().toISOString() }), { expirationTtl: 86400 });
        message.retry({ delaySeconds: 60 });
      }
    }
  },
  async scheduled(controller, env) {
    const status = await ready(env);
    if (!status.ready) return;
    const pending = await turso(env, "SELECT id FROM email_cases WHERE status='awaiting_mcp_connection' ORDER BY received_at ASC LIMIT 20");
    for (const row of pending?.rows || []) {
      try {
        const context = await mcpDepartmentContext(env, ["support", "operations"], "general");
        await turso(env, "UPDATE email_cases SET status=?,disposition=?,escalation_reason=NULL,updated_at=? WHERE id=?", ["queued", "department_context_ready", new Date().toISOString(), row.id]);
        await turso(env, "INSERT OR IGNORE INTO email_case_events(id,case_id,event_type,actor_type,actor_id,event_at,details_json) VALUES(?,?,?,?,?,?,?)", [row.id + ":department-context", row.id, "email.department_context_loaded", "system", "im-the-ceo-email-handler", new Date().toISOString(), JSON.stringify({ source: "CEO_MCP", departments: context.contexts.map(item => item.department), retry: true })]);
      } catch { /* keep the case held; the next scheduled run retries */ }
    }
  }
};
