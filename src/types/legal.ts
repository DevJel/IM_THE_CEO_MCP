export type DecisionStatus = "pending_analysis" | "pending_auditor" | "pending_gm" | "pending_ceo" | "approved" | "rejected" | "modified" | "implemented";

export interface HighRiskDecision {
  id: string;
  category: "employee_termination" | "major_settlement" | "litigation" | "material_contract" | "other_high_risk";
  title: string;
  summary: string;
  status: DecisionStatus;
  raised_by: string;
  company_lawyer_recommendation?: {
    at: string;
    analysis: string;
    risks: string[];
    recommended_action: string;
    confidence: number;
    sources: string[];
  };
  auditor_review?: {
    at: string;
    findings: string[];
    clearance: "cleared" | "flagged" | "blocked";
    notes: string;
  };
  gm_recommendation?: {
    at: string;
    operational_view: string;
    recommendation: string;
  };
  ceo_decision?: {
    at: string;
    decision: "approve" | "reject" | "modify" | "request_more_info";
    notes?: string;
    modifications?: string;
  };
  implementation?: {
    at: string;
    by: "law-implementor";
    evidence_refs: string[];
    notifications_sent_to: string[];
  };
  created_at: string;
  updated_at: string;
  priority: "CRITICAL" | "URGENT" | "HIGH";
}
