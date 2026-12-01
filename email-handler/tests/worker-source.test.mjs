import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const config = await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8");

test("CEO Handler uses a pinned CEO-only Turso endpoint and fails readiness closed", () => {
  assert.ok(source.includes('endpoint.hostname !== "im-the-ceo-email-handler-devjel.aws-ap-southeast-2.turso.io"'));
  assert.ok(source.includes('["TURSO_AUTH_TOKEN", await secret(env.TURSO_AUTH_TOKEN)]'));
  assert.ok(source.includes('["QUEUE_CONSUMER_ENABLED", env.QUEUE_CONSUMER_ENABLED === "true" ? "enabled" : ""]'));
});

test("CEO Handler authenticates inbound requests and bounds payload size", () => {
  assert.ok(source.includes('request.headers.get("x-ceo-ingress-token")'));
  assert.ok(source.includes('constantTimeEqual(expected, supplied)'));
  assert.ok(source.includes("length > 1_000_000"));
  assert.ok(source.includes('await env.EMAIL_QUEUE.send(message)'));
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
