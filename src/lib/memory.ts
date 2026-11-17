import fs from "fs-extra";
import path from "path";
import { ROOT } from "./config.js";
import { logger } from "./logger.js";
import type { BrandedReport } from "../types/index.js";

const MEMORY_ROOT = path.join(ROOT, "data/memory");

export async function ensureMemoryDirs() {
  await fs.ensureDir(path.join(MEMORY_ROOT, "reports"));
  await fs.ensureDir(path.join(MEMORY_ROOT, "daily"));
  await fs.ensureDir(path.join(MEMORY_ROOT, "approvals"));
  await fs.ensureDir(path.join(MEMORY_ROOT, "incidents"));
  await fs.ensureDir(path.join(MEMORY_ROOT, "company"));
}

export async function storeReport(report: BrandedReport): Promise<string> {
  await ensureMemoryDirs();
  const date = new Date().toISOString().slice(0, 10);
  const dir = path.join(MEMORY_ROOT, "reports", date);
  await fs.ensureDir(dir);

  const filename = `${report.role}${report.department ? "-" + report.department : ""}-${report.id}.md`;
  const fullPath = path.join(dir, filename);

  await fs.writeFile(fullPath, report.raw_markdown, "utf8");

  // Also store JSON metadata
  const metaPath = fullPath.replace(/\.md$/, ".json");
  await fs.writeJson(metaPath, report, { spaces: 2 });

  logger.info({ path: fullPath, reportId: report.id }, "Report stored in memory");
  return fullPath;
}

export async function storeDailyBundle(
  date: string,
  payload: Record<string, unknown>
): Promise<string> {
  await ensureMemoryDirs();
  const dir = path.join(MEMORY_ROOT, "daily");
  await fs.ensureDir(dir);
  const fullPath = path.join(dir, `${date}.json`);
  await fs.writeJson(fullPath, payload, { spaces: 2 });
  return fullPath;
}

export async function appendIncident(incident: Record<string, unknown>): Promise<void> {
  await ensureMemoryDirs();
  const file = path.join(MEMORY_ROOT, "incidents", "incidents.jsonl");
  await fs.appendFile(file, JSON.stringify({ ...incident, at: new Date().toISOString() }) + "\n");
}
