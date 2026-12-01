/**
 * Multi-agent process orchestrator — production
 * Runs exact step sequences with state, blocking, and external waits (CEO).
 */

import fs from "fs-extra";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import { formatInTimeZone } from "date-fns-tz";
import { ROOT, getBranding } from "../lib/config.js";
import { logger } from "../lib/logger.js";
import { PROCESSES, AGENTS } from "../agents/definitions.js";
import { executeAgent } from "../agents/executor.js";
import type {
  ProcessId,
  ProcessState,
  ProcessStatus,
  AgentInput,
  AgentOutput,
  AgentRole,
} from "../types/agents.js";

const STATE_DIR = path.join(ROOT, "data/memory/process-runs");
export function validateDualReview(gmReview: any, wqcReview: any): { ok: boolean; reason?: string } {
  if (gmReview?.decision !== "approved" || wqcReview?.decision !== "approved") {
    return { ok: false, reason: "Both GM and WQC must independently approve the report." };
  }
  const sameArtifact = Boolean(
    gmReview.report_id && gmReview.report_id === wqcReview.report_id &&
    gmReview.report_version === wqcReview.report_version &&
    gmReview.content_sha256 && gmReview.content_sha256 === wqcReview.content_sha256
  );
  return sameArtifact
    ? { ok: true }
    : { ok: false, reason: "GM and WQC must review the same report ID, version and SHA-256 hash." };
}


async function ensureDir() {
  await fs.ensureDir(STATE_DIR);
}

function now(): string {
  return formatInTimeZone(new Date(), "Asia/Manila", "yyyy-MM-dd'T'HH:mm:ssXXX");
}

async function saveState(state: ProcessState): Promise<void> {
  await ensureDir();
  state.updated_at = now();
  await fs.writeJson(path.join(STATE_DIR, `${state.run_id}.json`), state, { spaces: 2 });
}

export async function loadState(run_id: string): Promise<ProcessState | null> {
  await ensureDir();
  const f = path.join(STATE_DIR, `${run_id}.json`);
  if (!(await fs.pathExists(f))) return null;
  return fs.readJson(f);
}

function ceoApproved(state: ProcessState): boolean {
  const ceoOut = state.step_outputs["ceo"] || state.step_outputs["ceo_report"];
  if (!ceoOut) return false;
  const decision = (ceoOut.data as any)?.decision;
  return decision === "approve" || state.status === "completed";
}

/**
 * Start a multi-agent process.
 */
export async function startProcess(
  process_id: ProcessId,
  inputs: Record<string, unknown> = {},
  department?: string
): Promise<ProcessState> {
  const def = PROCESSES[process_id];
  if (!def) throw new Error(`Unknown process: ${process_id}`);

  const branding = getBranding();
  const run_id = uuidv4();

  const state: ProcessState = {
    run_id,
    process_id,
    status: "running",
    current_step_index: 0,
    current_step_id: def.steps[0]?.id ?? null,
    started_at: now(),
    updated_at: now(),
    department,
    inputs,
    step_outputs: {},
    errors: [],
  };

  await saveState(state);
  logger.info({ run_id, process_id }, "Process started");

  // Run until wait / block / complete
  return continueProcess(run_id);
}

/**
 * Continue a process from current step (or after external CEO action).
 */
export async function continueProcess(run_id: string): Promise<ProcessState> {
  let state = await loadState(run_id);
  if (!state) throw new Error(`Process run not found: ${run_id}`);
  if (state.status === "completed" || state.status === "failed") return state;

  const def = PROCESSES[state.process_id];
  if (!def) throw new Error(`Unknown process definition: ${state.process_id}`);

  const branding = getBranding();

  while (state.current_step_index < def.steps.length) {
    const step = def.steps[state.current_step_index];
    state.current_step_id = step.id;

    // Mandatory dual peer-review gate: CEO report publication requires GM and WQC approval
    // for the exact same immutable report ID, version and SHA-256 content hash.
    if (state.process_id === "daily-report" && step.id === "ceo_report") {
      const gmReview = (state.step_outputs["gm"]?.data as any)?.review;
      const wqcReview = (state.step_outputs["work_quality_checker"]?.data as any)?.review;
      const gate = validateDualReview(gmReview, wqcReview);
      if (!gate.ok) {
        state.status = "blocked";
        state.errors.push("CEO report publication blocked: " + gate.reason);
        await saveState(state);
        logger.warn({ run_id, gmDecision: gmReview?.decision, wqcDecision: wqcReview?.decision, reason: gate.reason }, "Dual GM/WQC publication gate blocked");
        return state;
      }
    }

    // Condition check (e.g. implement only if ceo_approved)
    if (step.condition === "ceo_approved" && !ceoApproved(state)) {
      // Find decision from earlier lawyer/raise outputs
      const decisionId =
        (state.step_outputs["lawyer"]?.data as any)?.decision_id ||
        (state.inputs.decision_id as string);

      // If CEO step already ran and rejected, fail cleanly
      const ceoStep = state.step_outputs["ceo"];
      if (ceoStep && (ceoStep.data as any)?.decision === "reject") {
        state.status = "failed";
        state.errors.push("CEO rejected — implementation skipped");
        state.completed_at = now();
        await saveState(state);
        return state;
      }

      // Still waiting for CEO
      state.status = "waiting_external";
      state.external_wait = {
        reason: "CEO approval required before Law Implementor may proceed",
        required_role: "ceo",
        since: now(),
      };
      await saveState(state);
      logger.info({ run_id, step: step.id }, "Waiting for external CEO decision");
      return state;
    }

    // External wait steps: pause if not yet satisfied
    if (step.wait_for_external) {
      // For CEO decision / ack steps — if payload already contains the action, run it;
      // otherwise wait.
      const hasCeoAction =
        state.inputs.ceo_action ||
        state.inputs.decision ||
        state.inputs.statement ||
        state.inputs.action === "high_risk_decision" ||
        state.inputs.action === "acknowledge_compliance";

      if (!hasCeoAction && !state.step_outputs[step.id]) {
        state.status = "waiting_external";
        state.external_wait = {
          reason: `Waiting for ${step.agent} to act (${step.name})`,
          required_role: step.agent,
          since: now(),
        };
        await saveState(state);
        return state;
      }
    }

    const agentInput: AgentInput = {
      context: {
        process_id: state.process_id,
        run_id: state.run_id,
        step_id: step.id,
        department: state.department,
        timezone: branding.timezone || "Asia/Manila",
        branding: branding as unknown as Record<string, unknown>,
        policy_stack_loaded: true, // orchestrator guarantees load before run
        memory_refs: [],
      },
      payload: {
        ...state.inputs,
        department: state.department,
        // Pass decision_id forward when present
        decision_id:
          state.inputs.decision_id ||
          (state.step_outputs["lawyer"]?.data as any)?.decision_id ||
          (state.step_outputs["raise"]?.data as any)?.decision_id,
      },
      previous_outputs: state.step_outputs as unknown as Record<string, unknown>,
    };

    // Map CEO external actions into agent payload
    if (step.agent === "ceo" && state.inputs.decision) {
      agentInput.payload.action = "high_risk_decision";
      agentInput.payload.decision = state.inputs.decision;
      agentInput.payload.decision_id =
        agentInput.payload.decision_id || state.inputs.decision_id;
      agentInput.payload.notes = state.inputs.notes;
      agentInput.payload.modifications = state.inputs.modifications;
    }
    if (step.agent === "ceo" && state.inputs.statement) {
      agentInput.payload.action = "acknowledge_compliance";
      agentInput.payload.item_id = state.inputs.item_id;
      agentInput.payload.statement = state.inputs.statement;
    }

    const output: AgentOutput = await executeAgent(step.agent, agentInput);
    state.step_outputs[step.id] = output;

    if (!output.ok || output.blocked) {
      if (step.can_block && output.blocked) {
        state.status = "blocked";
        state.errors.push(output.block_reason || output.error || "Blocked by agent");
        await saveState(state);
        logger.warn({ run_id, step: step.id, reason: output.block_reason }, "Process blocked");
        return state;
      }
      if (!output.ok && step.required) {
        state.status = "failed";
        state.errors.push(output.error || output.summary);
        state.completed_at = now();
        await saveState(state);
        return state;
      }
    }

    // Advance
    state.current_step_index += 1;
    state.status = "running";
    state.external_wait = undefined;
    await saveState(state);
  }

  state.status = "completed";
  state.current_step_id = null;
  state.completed_at = now();
  await saveState(state);
  logger.info({ run_id: state.run_id, process_id: state.process_id }, "Process completed");
  return state;
}

/**
 * Resume after CEO (or other external) action by merging inputs and continuing.
 */
export async function resumeWithExternalAction(
  run_id: string,
  external: Record<string, unknown>
): Promise<ProcessState> {
  const state = await loadState(run_id);
  if (!state) throw new Error(`Process run not found: ${run_id}`);

  state.inputs = { ...state.inputs, ...external };
  state.status = "running";
  state.external_wait = undefined;
  await saveState(state);

  return continueProcess(run_id);
}

export async function getProcessStatus(run_id: string): Promise<ProcessState | null> {
  return loadState(run_id);
}

export function listProcessDefinitions() {
  return Object.values(PROCESSES).map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    mandatory: p.mandatory,
    steps: p.steps.map((s) => ({
      id: s.id,
      agent: s.agent,
      name: s.name,
      wait_for_external: s.wait_for_external || false,
      can_block: s.can_block,
      condition: s.condition,
    })),
  }));
}

export function listAgentDefinitions() {
  return Object.values(AGENTS);
}
