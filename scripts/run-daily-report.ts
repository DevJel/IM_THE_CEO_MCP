#!/usr/bin/env tsx
/**
 * Production entrypoint for the mandatory end-of-day report.
 * Intended to be run by cron / systemd timer / Cloudflare Cron / GitHub Actions schedule.
 *
 * Example crontab (Asia/Manila):
 * 30 17 * * 1-5  cd /opt/company-os && /usr/bin/npm run daily-report >> logs/daily.log 2>&1
 */

import dotenv from "dotenv";
dotenv.config();

import { executeDailyReportWorkflow } from "../src/workflows/daily-report.js";
import { logger } from "../src/lib/logger.js";

async function main() {
  logger.info("=== CompanyOS Mandatory Daily Report — Production Run ===");
  const result = await executeDailyReportWorkflow();

  if (result.success) {
    logger.info(
      { ceoReportId: result.ceoReport?.id },
      "Daily report completed successfully"
    );
    console.log(JSON.stringify({ ok: true, ceo_report_id: result.ceoReport?.id }, null, 2));
    process.exit(0);
  } else {
    logger.error({ error: result.error }, "Daily report failed");
    console.error(JSON.stringify({ ok: false, error: result.error }, null, 2));
    process.exit(1);
  }
}

main();
