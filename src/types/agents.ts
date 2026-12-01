/**
 * Multi-agent contracts — production
 * Every agent has a clear role, input, output, and authority boundary.
 */

export type AgentRole =
  | "department-worker"
  | "department-manager"
  | "compliance-officer"
  | "company-lawyer"
  | "law-implementor"
  | "auditor"
  | "general-manager"
  | "work-quality-checker"
  | "ceo";

export type ProcessId =
  | "daily-report"
  | "compliance-reminder"
  | "regulatory-change"
  | "high-risk-legal"
  | "employee-termination";

export interface AgentContext {
  process_id: ProcessId;
  run_id: string;
  step_id: string;
  department?: string;
  timezone: string;
  branding: Record<string, unknown>;
  policy_stack_loaded: boolean;
  memory_refs: string[];
}

export interface AgentInput {
  context: AgentContext;
  payload: Record<string, unknown>;
  previous_outputs: Record<string, unknown>;
}

export interface AgentOutput {
  ok: boolean;
  agent: AgentRole;
  step_id: string;
  summary: string;
  data: Record<string, unknown>;
  evidence?: Array<{ id: string; description: string; source?: string }>;
  confidence?: { score: number; justification: string };
  next_hint?: string;
  error?: string;
  blocked?: boolean;
  block_reason?: string;
}

export interface ProcessStep {
  id: string;
  agent: AgentRole;
  name: string;
  description: string;
  required: boolean;
  can_block: boolean;
  /** If true, process stops until external (CEO) action */
  wait_for_external?: boolean;
  condition?: string; // simple expression against state
}

export interface ProcessDefinition {
  id: ProcessId;
  name: string;
  description: string;
  mandatory: boolean;
  steps: ProcessStep[];
}

export type ProcessStatus =
  | "running"
  | "waiting_external"
  | "blocked"
  | "completed"
  | "failed";

export interface ProcessState {
  run_id: string;
  process_id: ProcessId;
  status: ProcessStatus;
  current_step_index: number;
  current_step_id: string | null;
  started_at: string;
  updated_at: string;
  completed_at?: string;
  department?: string;
  inputs: Record<string, unknown>;
  step_outputs: Record<string, AgentOutput>;
  errors: string[];
  external_wait?: {
    reason: string;
    required_role: AgentRole;
    since: string;
  };
}
