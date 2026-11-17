import fs from "fs-extra";
import path from "path";
import YAML from "yaml";
import { fileURLToPath } from "url";
import type {
  CompanyBranding,
  ReportStandard,
  DepartmentConfig,
  DailyReportWorkflow,
} from "../types/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, "../..");

function loadYaml<T>(relativePath: string): T {
  const full = path.join(ROOT, relativePath);
  if (!fs.existsSync(full)) {
    throw new Error(`Config not found: ${full}`);
  }
  const raw = fs.readFileSync(full, "utf8");
  return YAML.parse(raw) as T;
}

export function getBranding(): CompanyBranding {
  return loadYaml<CompanyBranding>("branding/company.yaml");
}

export function getSignatures(): Record<string, string> {
  return loadYaml<Record<string, string>>("branding/signatures.yaml");
}

export function getReportStandard(): ReportStandard {
  return loadYaml<ReportStandard>("reports/global-report-standard.yaml");
}

export function getCeoReportSchema(): Record<string, unknown> {
  return loadYaml("reports/ceo-daily-report.yaml");
}

export function getOrgChart(): Record<string, unknown> {
  return loadYaml("organization/org-chart.yaml");
}

export function getReportingChain(): Record<string, unknown> {
  return loadYaml("organization/reporting-chain.yaml");
}

function assertDepartmentKey(dept: string): void {
  if (!/^[a-z][a-z0-9-]*$/.test(dept) || !listDepartments().includes(dept)) {
    throw new Error(`Unknown department: ${dept}`);
  }
}

export function getDepartment(dept: string): DepartmentConfig {
  assertDepartmentKey(dept);
  return loadYaml<DepartmentConfig>(`departments/${dept}/department.yaml`);
}

export function getDepartmentCharter(dept: string): Record<string, unknown> {
  assertDepartmentKey(dept);
  return loadYaml<Record<string, unknown>>(`departments/${dept}/charter.yaml`);
}

export function getDepartmentWorkers(dept: string): Record<string, unknown> {
  assertDepartmentKey(dept);
  return loadYaml(`departments/${dept}/workers.yaml`);
}

export function getDepartmentInstructions(dept: string): string {
  assertDepartmentKey(dept);
  const full = path.join(ROOT, `departments/${dept}/instructions.md`);
  if (!fs.existsSync(full)) return "";
  return fs.readFileSync(full, "utf8");
}

export function getSkill(name: string): Record<string, unknown> {
  return loadYaml(`skills/${name}.yaml`);
}

export function getWorkflow(name: string): DailyReportWorkflow {
  return loadYaml<DailyReportWorkflow>(`workflows/${name}.yaml`);
}

export function getApprovalMatrix(): Record<string, unknown> {
  return loadYaml("approvals/approval-matrix.yaml");
}

export function getToolsRegistry(): Record<string, unknown> {
  return loadYaml("tools/tools.yaml");
}

export function getExecutiveMission(role: string): Record<string, unknown> {
  return loadYaml(`executive/${role}/mission.yaml`);
}

export function listDepartments(): string[] {
  const org = getOrgChart() as { departments: string[] };
  return org.departments || [];
}
