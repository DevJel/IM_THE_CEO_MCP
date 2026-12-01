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
  if (endpoint.protocol !== "https:" || !endpoint.hostname.endsWith(".turso.io")) throw new Error("database_endpoint_rejected");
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
    ["EMAIL_ALERTS", env.EMAIL_ALERTS], ["INGRESS_TOKEN", await secret(env.INGRESS_TOKEN)],
    ["HASH_PEPPER", await secret(env.HASH_PEPPER)], ["CONTACT_ENCRYPTION_KEY", await secret(env.CONTACT_ENCRYPTION_KEY)],
    ["TURSO_AUTH_TOKEN", await secret(env.TURSO_AUTH_TOKEN)], ["TURSO_DATABASE_URL", env.TURSO_DATABASE_URL]
  ]) if (!value) missing.push(name);
  if (missing.length) return { ready: false, missing };
  try { await turso(env, "SELECT 1"); return { ready: true, missing: [] }; }
  catch { return { ready: false, missing: ["TURSO_CONNECTIVITY"] }; }
}
async function encryptContact(email, keyValue) {
  const keyBytes = decodeKey(keyValue);
  if (keyBytes.length !== 32) throw new Error("contact_key_must_be_32_bytes_base64");
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt"]);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, new TextEncoder().encode(email));
  return { ciphertext: bytesToHex(ciphertext), nonce: bytesToHex(nonce) };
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
  const rawKey = "ingress/" + receivedAt.slice(0, 10) + "/" + caseId + ".json";
  const subject = text(message.subject, 180).replace(/[\r\n]+/g, " ").trim();
  const safeSubject = subject || "Email inquiry";
  await env.EMAIL_RAW.put(rawKey, JSON.stringify(message), { httpMetadata: { contentType: "application/json" }, customMetadata: { case_id: caseId, classification: "unclassified", retention: "restricted" } });
  await turso(env, "INSERT OR IGNORE INTO email_ingress_receipts(provider_message_id,received_at,status,case_id) VALUES(?,?,?,?)", [message.provider_message_id, receivedAt, "persisted", caseId]);
  await turso(env, "INSERT OR IGNORE INTO email_cases(id,provider_message_id,sender,recipient,subject,received_at,category,departments_json,priority,disposition,status,raw_object_key,response_due_at,response_draft,response_subject,sender_hash,requires_human_review,human_approval_status,created_at,updated_at,ai_status,ai_risk,identity_check_status,sender_ciphertext,sender_nonce,sender_key_version) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [
    caseId, message.provider_message_id, "[encrypted-contact]", "[restricted-recipient]", safeSubject, receivedAt, "general", JSON.stringify(["support","operations"]), "medium", "human_review_required", "queued", rawKey, new Date(Date.parse(receivedAt) + 30 * 60 * 1000).toISOString(), null, null, senderHash, 1, "required", receivedAt, receivedAt, "pending", "unknown", "required", contact.ciphertext, contact.nonce, "v1"
  ]);
  await turso(env, "INSERT OR IGNORE INTO email_case_events(id,case_id,event_type,actor_type,actor_id,event_at,details_json) VALUES(?,?,?,?,?,?,?)", [uuid(), caseId, "email.received", "system", "im-the-ceo-email-handler", receivedAt, JSON.stringify({ classification: "pending", human_review_required: true })]);
  for (const department of ["support", "operations"]) await turso(env, "INSERT OR IGNORE INTO email_case_assignments(id,case_id,department,assignment_status,assigned_at) VALUES(?,?,?,?,?)", [caseId + ":" + department, caseId, department, "pending", receivedAt]);
  await env.EMAIL_ALERTS.put("case:" + caseId, JSON.stringify({ case_id: caseId, status: "queued", received_at: receivedAt, updated_at: receivedAt }), { expirationTtl: 60 * 60 * 24 * 30 });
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
    if (request.method === "POST" && url.pathname === "/ingest") {
      const status = await ready(env);
      if (!status.ready) return json({ error: "service_not_ready", readiness: status }, 503);
      const expected = await secret(env.INGRESS_TOKEN);
      const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || request.headers.get("x-ceo-ingress-token") || "";
      if (!constantTimeEqual(expected, supplied)) return json({ error: "unauthorized" }, 401);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 1_000_000) return json({ error: "payload_too_large" }, 413);
      let payload;
      try { payload = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
      const messageId = text(payload.provider_message_id || payload.message_id, 255).trim();
      if (!messageId) return json({ error: "provider_message_id_required" }, 400);
      const dedupeKey = "message:" + await sha256(messageId);
      const seen = await env.EMAIL_ALERTS.get(dedupeKey);
      if (seen) return json({ ok: true, duplicate: true, case_id: seen });
      const message = {
        provider_message_id: messageId,
        sender: text(payload.sender || payload.from, 320),
        recipient: text(payload.recipient || payload.to, 320),
        subject: text(payload.subject, 180),
        received_at: text(payload.received_at, 64) || new Date().toISOString(),
        body_text: text(payload.body_text || payload.text, 100000),
        body_html: text(payload.body_html || payload.html, 200000),
        headers: Array.isArray(payload.headers) ? payload.headers.slice(0, 100) : []
      };
      const result = await persistCase(env, message);
      await env.EMAIL_ALERTS.put(dedupeKey, result.case_id, { expirationTtl: 60 * 60 * 24 * 30 });
      return json({ ok: true, ...result }, 202);
    }
    if (request.method === "GET" && url.pathname === "/api/overview") {
      const expected = await secret(env.EMAIL_REVIEW_PROXY_TOKEN);
      const supplied = request.headers.get("x-operava-email-proxy-token") || "";
      if (!expected || !constantTimeEqual(expected, supplied)) return json({ error: "unauthorized" }, 401);
      const status = await ready(env);
      if (!status.ready) return json({ error: "service_not_ready", readiness: status }, 503);
      const result = await turso(env, "SELECT status, COUNT(*) AS count FROM email_cases GROUP BY status");
      return json({ ok: true, counts: result?.rows || [] });
    }
    return json({ error: "not_found" }, 404);
  },
  async queue(batch, env) {
    for (const message of batch.messages) {
      try { await persistCase(env, message.body); message.ack(); }
      catch (error) {
        await env.EMAIL_ALERTS.put("last-error", JSON.stringify({ code: text(error?.message || "processing_failed", 80), at: new Date().toISOString() }), { expirationTtl: 86400 });
        message.retry({ delaySeconds: 60 });
      }
    }
  }
};
