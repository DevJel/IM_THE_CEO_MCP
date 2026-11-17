#!/usr/bin/env tsx
/**
 * Daily compliance reminder bump — production.
 * Run every morning (e.g. 08:00 Asia/Manila) so open items stay visible on CEO Dashboard
 * until the CEO acknowledges them.
 */

import dotenv from "dotenv";
dotenv.config();

import { runDailyComplianceReminders } from "../src/compliance/engine.js";
import { logger } from "../src/lib/logger.js";

async function main() {
  logger.info("=== Daily Compliance Reminders ===");
  const result = await runDailyComplianceReminders();
  console.log(JSON.stringify({ ok: true, ...result }, null, 2));
  process.exit(0);
}

main().catch((err) => {
  logger.error(err);
  process.exit(1);
});
