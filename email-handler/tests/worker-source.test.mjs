import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import PostalMime from "postal-mime";
import { inspectAttachment, buildResponsePdf, buildStandardInquiryResponse, buildStandardInquiryHtml, classifyInquiry, getDepartmentResponseDefaults } from "../src/index.js";

const source = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const config = await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8");
const handover = await readFile(new URL("../../docs/CEO-EMAIL-HANDLER-HANDOVER.md", import.meta.url), "utf8");

test("CEO Handler uses a pinned CEO-only Turso endpoint and fails readiness closed", () => {
  assert.ok(source.includes('endpoint.hostname !== "im-the-ceo-email-handler-devjel.aws-ap-southeast-2.turso.io"'));
  assert.ok(source.includes('["TURSO_AUTH_TOKEN", await secret(env.TURSO_AUTH_TOKEN)]'));
  assert.ok(source.includes('["QUEUE_CONSUMER_ENABLED", env.QUEUE_CONSUMER_ENABLED === "true" ? "enabled" : ""]'));
});

test("CEO Handler authenticates inbound requests and bounds payload size", () => {
  assert.ok(source.includes('request.headers.get("x-ceo-ingress-token")'));
  assert.ok(source.includes('constantTimeEqual(expected, supplied)'));
  assert.ok(source.includes("length > 5_500_000"));
  assert.ok(source.includes("rawBody.byteLength > 5_500_000"));
  assert.ok(source.includes('await env.EMAIL_QUEUE.send({'));
});

test("CEO Handler uses encrypted contacts, sender hashes and deterministic idempotency", () => {
  assert.ok(source.includes('name: "AES-GCM"'));
  assert.ok(source.includes('sha256(pepper + ":" + sender)'));
  assert.ok(source.includes('caseId + ":received"'));
  assert.ok(source.includes("INSERT OR IGNORE INTO email_cases"));
  assert.ok(source.includes("INSERT OR IGNORE INTO email_case_assignments"));
});

test("CEO Handler validates Cloudflare Access and restricts proxy calls to CEO identity", () => {
  assert.ok(source.includes("crypto.subtle.verify"));
  assert.ok(source.includes("claims.aud.includes(env.ACCESS_AUD)"));
  assert.ok(source.includes('claims.email.toLowerCase() !== adminEmail'));
  assert.ok(source.includes('request.headers.get("x-ceo-email-proxy-token")'));
});

test("CEO Handler retries queue failures and never auto-sends replies", () => {
  assert.ok(source.includes('message.retry({ delaySeconds: 60 })'));
  assert.ok(source.includes('message.ack()'));
  assert.ok(!source.includes("send_email"));
  assert.ok(!source.includes("SES_SMTP"));
});

test("CEO Handler source and Wrangler config do not depend on Operava", () => {
  assert.ok(!source.toLowerCase().includes("operavaglobal.com"));
  assert.ok(!source.includes("x-operava-email-proxy-token"));
  assert.ok(config.includes('"name": "im-the-ceo-email-handler"'));
  assert.ok(config.includes('"queue": "im-the-ceo-email-queue"'));
  assert.ok(config.includes('"bucket_name": "im-the-ceo-email-raw"'));
  assert.ok(!config.includes("d33b1b4666f334f763903c86728a3e74"));
});

test("CEO Handler uses restricted MCP department context and retries held cases", () => {
  assert.ok(source.includes("async function mcpDepartmentContext"));
  assert.ok(source.includes("mcpDepartmentContext(env, ["));
  assert.ok(source.includes("awaiting_mcp_connection"));
  assert.ok(source.includes("async scheduled(controller, env)"));
  assert.ok(source.includes("/v1/email/department-context"));
});

test("Inbound attachments are signature-checked, bounded, and filename-sanitized", () => {
  const pdfBase64 = Buffer.from("%PDF-1.4\nexample").toString("base64");
  const accepted = inspectAttachment("../../invoice.pdf", "application/pdf", pdfBase64);
  assert.equal(accepted.filename, "invoice.pdf");
  assert.equal(accepted.content_type, "application/pdf");
  assert.throws(() => inspectAttachment("fake.pdf", "application/pdf", Buffer.from("<html>bad</html>").toString("base64")), /attachment_type_or_signature_rejected/);
  assert.throws(() => inspectAttachment("large.pdf", "application/pdf", "!!!!"), /attachment_base64_invalid/);
});

test("Response PDF generator creates a valid draft-only PDF with ticket metadata", () => {
  const bytes = buildResponsePdf({
    title: "Customer Inquiry Response",
    ticket: "CASE-12345",
    subject: "Request for information",
    content: "Dear Customer,\nThank you for your inquiry. We are reviewing your request.",
    createdAt: "2026-12-02T10:00:00.000Z"
  });
  const pdf = new TextDecoder().decode(bytes);
  assert.ok(pdf.startsWith("%PDF-1.4\n"));
  assert.ok(pdf.includes("DRAFT - NOT APPROVED FOR SENDING"));
  assert.ok(pdf.includes("CASE-12345"));
  assert.ok(pdf.includes("xref"));
  assert.ok(pdf.endsWith("%%EOF"));
});

test("CEO Handler stores attachments separately and strips base64 from raw email metadata", () => {
  assert.ok(source.includes("persistAttachments(env, caseId, receivedAt, attachmentsInput)"));
  assert.ok(source.includes("EMAIL_DOCUMENTS.put(key, checked.bytes"));
  assert.ok(source.includes("attachments: storedAttachments"));
  assert.ok(!source.includes("attachments: payload.attachments"));
  assert.ok(source.includes("email.attachments_stored"));
});

test("CEO Handler PDF draft endpoint is CEO-protected and cannot send outbound email", () => {
  assert.ok(source.includes("/pdf-draft$/i"));
  assert.ok(source.includes("/attachments\\/(\\d+)$/i"));
  assert.ok(source.includes("/response-pdf$/i"));
  assert.ok(source.includes("email.response_pdf_created"));
  assert.ok(source.includes('status: "draft_only", content_sha256: item.response_content_sha256'));
  assert.ok(source.includes('send_enabled: false'));
  assert.ok(!source.includes("send_email"));
});

test("Standard inquiry response uses the canonical sections and lists received attachments", () => {
  const draft = buildStandardInquiryResponse({
    ticket: "CASE-9", subject: "Document request", department: "compliance",
    greeting: "Alex", summary: "A request for verification",
    response: "The documents are being reviewed.",
    requiredActions: "Provide a signed copy.", nextSteps: "Compliance will review the file.",
    expectedUpdate: "Within two business days.",
    attachments: [{ filename: "id.pdf", content_type: "application/pdf" }]
  });
  for (const section of ["INQUIRY SUMMARY", "RESPONSE", "REQUIRED ACTIONS / DOCUMENTS", "NEXT STEPS", "ATTACHMENTS RECEIVED", "id.pdf", "CASE-9"]) assert.ok(draft.includes(section));
  assert.ok(draft.includes("not an approval or confirmation"));
});

test("Canonical response and PDF routes are available only behind the CEO review proxy", () => {
  assert.ok(source.includes("/response-draft$/i"));
  assert.ok(source.includes("/pdf-draft$/i"));
  assert.ok(source.includes("buildStandardInquiryResponse"));
  assert.ok(source.includes("response_content_sha256"));
  assert.ok(source.includes("claims.email.toLowerCase() !== adminEmail"));
});

test("Queue payload contains compact references, not raw message bodies or base64 attachments", () => {
  assert.ok(source.includes("await env.EMAIL_QUEUE.send({"));
  assert.ok(source.includes("raw_object_key: rawKey"));
  assert.ok(source.includes("await rawObject.json()"));
  assert.ok(source.includes("await env.EMAIL_QUEUE.send({"));
  assert.ok(source.includes("await env.EMAIL_RAW.put(rawKey, JSON.stringify(rawRecord)"));
  assert.ok(source.includes("const storedAttachments = await persistAttachments"));
  assert.ok(!source.includes("body_html: message.body_html"));
  assert.ok(!source.includes("content_base64: item.content_base64"));
});

test("Inbound email Worker parses MIME and sends to the dedicated normalized queue path", () => {
  assert.ok(source.includes('import PostalMime from "postal-mime"'));
  assert.ok(source.includes("async email(message, env)"));
  assert.ok(source.includes("PostalMime.parse(message.raw"));
  assert.ok(source.includes("await enqueueNormalizedMessage(env, {"));
  assert.ok(handover.includes("ceo-test@<CEO-owned-root-domain>"));
  assert.ok(handover.includes("root `jelvan.space` zone is outside the dedicated CEO Cloudflare account"));
});

test("Department categorization maps common inquiry classes to their authorized departments", () => {
  const recruitment = classifyInquiry("Job Application", "Please find my resume attached.");
  assert.equal(recruitment.category, "recruitment");
  assert.deepEqual(recruitment.departments, ["hr", "operations"]);
  const finance = classifyInquiry("Invoice payment", "Please confirm the remittance.");
  assert.equal(finance.category, "finance");
  assert.deepEqual(finance.departments, ["finance", "operations"]);
  const compliance = classifyInquiry("Data privacy incident", "We suspect a privacy breach.");
  assert.equal(compliance.category, "compliance");
  assert.equal(compliance.priority, "high");
  assert.equal(classifyInquiry("Hello", "Just saying hello.").category, "general");
});

test("HTML response uses the same canonical draft, brand styling and safe HTML escaping", () => {
  const content = buildStandardInquiryResponse({ ticket: "CASE-HTML", subject: "Inquiry", department: "support", summary: "Need help", response: "We are reviewing." });
  const html = buildStandardInquiryHtml({ ticket: "CASE-HTML", subject: "Re: Inquiry", department: "support", content });
  assert.ok(html.includes("IM THE CEO"));
  assert.ok(html.includes("CASE-HTML"));
  assert.ok(html.includes("INQUIRY SUMMARY"));
  assert.ok(!html.includes("<script>"));
  const unsafe = buildStandardInquiryHtml({ ticket: "x", subject: "<script>alert(1)</script>", content: "<script>alert(1)</script>" });
  assert.ok(!unsafe.includes("<script>"));
  assert.ok(unsafe.includes("&lt;script&gt;"));
});

test("Response PDF generator paginates long inquiries instead of truncating content", () => {
  const content = Array.from({ length: 120 }, (_, index) => "line-" + index).join("\n");
  const pdf = new TextDecoder().decode(buildResponsePdf({ title: "Long inquiry", ticket: "CASE-LONG", subject: "Long subject", content }));
  assert.equal(pdf.split("/Type /Page ").length - 1, 3);
  assert.ok(pdf.includes("line-119"));
  assert.ok(pdf.includes("DRAFT - NOT APPROVED FOR SENDING"));
});

test("Email ingress records the initial classification and department routing before queue processing", () => {
  assert.ok(source.includes("const classification = classifyInquiry(rawRecord.subject, rawRecord.body_text, rawRecord.body_html)"));
  assert.ok(source.includes("category: classification.category"));
  assert.ok(source.includes('await env.EMAIL_ALERTS.put("case:" + caseId'));
  assert.ok(source.includes("classifier: classification.source"));
});

test("PostalMime parses a real multipart email body and PDF attachment", async () => {
  const raw = [
    "From: sender@example.net",
    "To: ceo-test@jelvan.space",
    "Subject: Invoice verification",
    "Message-ID: <sample-123@example.net>",
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="ceo-boundary"',
    "",
    "--ceo-boundary",
    'Content-Type: text/plain; charset="utf-8"',
    "Content-Transfer-Encoding: 7bit",
    "",
    "Please verify invoice INV-1001.",
    "--ceo-boundary",
    'Content-Type: application/pdf; name="invoice.pdf"',
    'Content-Disposition: attachment; filename="invoice.pdf"',
    "Content-Transfer-Encoding: base64",
    "",
    "JVBERi0xLjQKZXhhbXBsZQ==",
    "--ceo-boundary--",
    ""
  ].join("\n");
  const parsed = await PostalMime.parse(new TextEncoder().encode(raw), { attachmentEncoding: "arraybuffer" });
  assert.equal(parsed.subject, "Invoice verification");
  assert.ok(parsed.text.includes("INV-1001"));
  assert.equal(parsed.attachments.length, 1);
  assert.equal(parsed.attachments[0].filename, "invoice.pdf");
  assert.equal(parsed.attachments[0].mimeType, "application/pdf");
  const bytes = new Uint8Array(parsed.attachments[0].content);
  assert.equal(new TextDecoder().decode(bytes).slice(0, 8), "%PDF-1.4");
});

test("Every department category has a distinct safe response default", () => {
  const categories = ["recruitment", "application_status", "employment_verification", "compliance", "finance", "technical_support", "partnership", "service_offering", "service_enquiry", "general"];
  for (const category of categories) {
    const defaults = getDepartmentResponseDefaults(category, [{ filename: "sample.pdf", content_type: "application/pdf" }]);
    assert.ok(defaults.summary.length > 20, category);
    assert.ok(defaults.response.length > 50, category);
    assert.ok(defaults.requiredActions.length > 20, category);
    assert.ok(defaults.nextSteps.length > 20, category);
    assert.ok(defaults.expectedUpdate.length > 10, category);
  }
  assert.match(getDepartmentResponseDefaults("finance").response, /does not confirm/i);
  assert.match(getDepartmentResponseDefaults("technical_support").response, /password|one-time/i);
  assert.match(getDepartmentResponseDefaults("compliance").response, /not a compliance clearance/i);
});
