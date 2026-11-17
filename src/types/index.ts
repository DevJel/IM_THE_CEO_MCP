export interface CompanyBranding {
  company_name: string;
  legal_name?: string;
  tagline: string;
  primary_color: string;
  secondary_color: string;
  accent_color?: string;
  logo_url: string;
  website?: string;
  support_email: string;
  noreply_email?: string;
  email_signature: string;
  report_header: string;
  report_footer: string;
  timezone: string;
  locale: string;
  currency: string;
}

export interface ReportStandard {
  version: string;
  mandatory_sections: string[];
  required_footer: string;
  required_branding: boolean;
  required_timestamp: boolean;
  required_evidence: boolean;
  required_confidence_justification: boolean;
  page_limits: Record<string, number>;
  format: string;
}

export interface ConfidenceScore {
  score: number; // 0.0 - 1.0
  justification: string;
}

export interface EvidenceRef {
  id: string;
  type: "tool" | "file" | "manual" | "system";
  description: string;
  source?: string;
  timestamp?: string;
}

export interface ReportSection {
  title: string;
  content: string;
  evidence?: EvidenceRef[];
}

export interface BrandedReport {
  id: string;
  title: string;
  role: string;
  department?: string;
  generated_at: string; // ISO with timezone
  timezone: string;
  sections: ReportSection[];
  confidence: ConfidenceScore;
  signature: string;
  branding_applied: boolean;
  raw_markdown: string;
  metadata: Record<string, unknown>;
}

export interface DepartmentConfig {
  department: string;
  display_name: string;
  manager: string;
  reports_to: string;
  daily_report_required: boolean;
  review_score_required: boolean;
  audit_required: boolean;
  priority?: string;
  objectives?: string[];
  workers?: string[];
  tools_allowed?: string[];
  spend_approval_limit?: number;
}

export interface WorkflowStep {
  id: string;
  name: string;
  description: string;
  timeout_minutes?: number;
  skill?: string;
  can_block?: boolean;
  schema?: string;
}

export interface DailyReportWorkflow {
  workflow: string;
  version: string;
  description: string;
  timezone: string;
  schedule: string;
  mandatory: boolean;
  steps: WorkflowStep[];
}

export type Role =
  | "worker"
  | "department-manager"
  | "general-manager"
  | "auditor"
  | "ceo";
