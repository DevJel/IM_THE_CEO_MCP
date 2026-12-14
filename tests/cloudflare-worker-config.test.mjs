import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("MCP email-handler identity binds to its dedicated target-account secret", async () => {
  const config = JSON.parse(await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  assert.equal(config.account_id, "c4fb0f1a45448747477cfc2749ab22ab");
  const binding = config.secrets_store_secrets.find(item => item.binding === "EMAIL_HANDLER_TOKEN");
  assert.ok(binding, "EMAIL_HANDLER_TOKEN binding must exist");
  assert.equal(binding.store_id, "5ee7e9a0c61143849ce9e226fdd30393");
  assert.equal(binding.secret_name, "CEO_EMAIL_HANDLER_TOKEN");
  assert.notEqual(binding.secret_name, "MCP_TOKEN", "email-handler identity must not alias the broader MCP_TOKEN secret");
});

test("MCP observability and database calls are production-hardened", async () => {
  const [config, source] = await Promise.all([
    readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8").then(JSON.parse),
    readFile(new URL("../cloudflare/worker.js", import.meta.url), "utf8")
  ]);
  assert.equal(config.observability?.redact_query_string, true);
  assert.equal(config.observability?.logs?.enabled, false);
  assert.equal(config.observability?.logs?.invocation_logs, false);
  assert.equal(config.observability?.logs?.persist, false);
  assert.equal(config.observability?.traces?.enabled, false);
  assert.equal(config.observability?.traces?.persist, false);
  assert.ok(source.includes('redirect: "error"'));
  assert.ok(source.includes("AbortSignal.timeout(8000)"));
});
