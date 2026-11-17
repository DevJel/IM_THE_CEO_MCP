export type PriorityTag = "CRITICAL" | "URGENT" | "HIGH" | "NORMAL" | "INFO";

export interface ComplianceItem {
  id: string;
  title: string;
  category: "tax" | "labor" | "employee-benefits" | "licenses" | "corporate" | "other";
  priority: PriorityTag;
  due_date?: string; // YYYY-MM-DD
  status: "open" | "acknowledged" | "completed" | "overdue";
  description: string;
  evidence?: Array<{ id: string; description: string; source?: string }>;
  assigned_to?: string[];
  created_at: string;
  updated_at: string;
  reminder_count: number;
  last_reminded_at?: string;
  acknowledgement?: {
    by: "ceo";
    at: string;
    statement: string; // e.g. "I understand, don't remind me again"
    notes?: string;
  };
  ceo_commands?: Array<{
    at: string;
    command: string;
    status: "pending" | "done" | "cancelled";
  }>;
  tags: string[];
  source_report_id?: string;
}

export interface CeoDashboardItem {
  id: string;
  type: "compliance_reminder" | "report" | "decision" | "command_tracking";
  priority: PriorityTag;
  title: string;
  summary: string;
  requires_acknowledgement: boolean;
  acknowledged: boolean;
  due_date?: string;
  created_at: string;
  link_to?: string; // internal reference
  raw?: ComplianceItem;
}

export interface CeoAcknowledgementRequest {
  item_id: string;
  statement: string; // must contain understanding language
  notes?: string;
}

export interface RegulatoryChangeInput {
  agency: string;
  title: string;
  summary: string;
  official_url: string;
  publication_reference?: string;
  effective_date?: string;
  priority?: PriorityTag;
  impact: string;
  required_actions: string[];
}
