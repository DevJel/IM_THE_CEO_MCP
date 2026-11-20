import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Cloudflare MCP accepts standard Bearer authorization headers", async () => {
  const source = await readFile(new URL("../cloudflare/worker.js", import.meta.url), "utf8");
  assert.ok(
    source.includes('replace(/^Bearer\\s+/i, "")'),
    "the Worker must strip the standard Bearer prefix using a whitespace matcher"
  );
  assert.ok(
    !source.includes('replace(/^Bearer\\\\s+/i, "")'),
    "the Worker must not use a double-escaped literal backslash-s matcher"
  );
  assert.equal("Bearer example-token".replace(/^Bearer\s+/i, ""), "example-token");
});
