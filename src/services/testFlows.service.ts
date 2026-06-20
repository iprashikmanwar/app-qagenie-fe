// API client for test flows (multi-step test sequences) and their runs.
import { http } from './http'
import type { TestFlow } from '@/types'

// Outcome of a flow run: run id plus per-step status and duration.
export interface FlowRunResult {
  runId: string
  steps: { id: number; status: 'passed' | 'failed' | 'skipped'; durationMs: number }[]
}

export const testFlowsService = {
  // List all test flows.
  list: (opts?: { signal?: AbortSignal }) =>
    http.get<TestFlow[]>('/test-flows', { signal: opts?.signal }),

  // Fetch a single flow by id.
  get: (id: number, opts?: { signal?: AbortSignal }) =>
    http.get<TestFlow>(`/test-flows/${id}`, { signal: opts?.signal }),

  // Upsert: PUT when the flow already has an id, otherwise POST to create.
  save: (body: TestFlow) =>
    body.id
      ? http.put<TestFlow>(`/test-flows/${body.id}`, body)
      : http.post<TestFlow>('/test-flows', body),

  // Execute a flow and return per-step results.
  run: (id: number) => http.post<FlowRunResult>(`/test-flows/${id}/run`, {}),
}
