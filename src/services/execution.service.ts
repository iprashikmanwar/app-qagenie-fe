import { http } from './http'
import type { ExecutionConfig, ExecutionScenario } from '@/types'

// Payload to kick off a run: which scenarios plus how to execute them.
export interface RunRequest {
  scenarioIds: number[]
  config: ExecutionConfig
}

// Outcome of a run: a run id and a pass/fail + timing per scenario.
export interface RunResult {
  runId: string
  results: { id: number; status: 'passed' | 'failed'; durationMs: number }[]
}

// Handles selecting and running test scenarios against the backend.
export const executionService = {
  // Lists scenarios available to run (the picker on the execution screen).
  listScenarios: (opts?: { signal?: AbortSignal }) =>
    http.get<ExecutionScenario[]>('/execution/scenarios', { signal: opts?.signal }),

  /** Resolve scenarios from a natural-language run prompt. */
  resolvePrompt: (prompt: string) =>
    http.post<number[]>('/execution/resolve', { prompt }),

  // Executes the chosen scenarios and returns their per-scenario results.
  run: (body: RunRequest) => http.post<RunResult>('/execution/run', body),
}
