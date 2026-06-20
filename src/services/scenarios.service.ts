// API client for test scenarios (CRUD, bulk ops, and AI generation/import).
import { http } from './http'
import type { Scenario } from '@/types'

// Optional filters/search for listing scenarios (signal is split out below).
export interface ScenarioQuery {
  search?: string
  filter?: string
  app?: string
  signal?: AbortSignal
}

// Prompt inputs for AI scenario generation against an endpoint.
export interface GeneratePayload {
  service: string
  endpoint: string
  description: string
  type: string
  conditions?: string
}

/** A scenario the AI proposed but the user has not yet imported. */
export interface GeneratedScenario {
  name: string
  type: string
  endpoint: string
  selected?: boolean
}

export const scenariosService = {
  // List scenarios; pulls signal out so the rest becomes query params.
  list: ({ signal, ...query }: ScenarioQuery = {}) =>
    http.get<Scenario[]>('/scenarios', { query, signal }),

  // Fetch a single scenario by id.
  get: (id: number, opts?: { signal?: AbortSignal }) =>
    http.get<Scenario>(`/scenarios/${id}`, { signal: opts?.signal }),

  // Create a new scenario.
  create: (body: Partial<Scenario>) =>
    http.post<Scenario>('/scenarios', body),

  // Update an existing scenario by id.
  update: (id: number, body: Partial<Scenario>) =>
    http.put<Scenario>(`/scenarios/${id}`, body),

  // Delete one scenario by id.
  remove: (id: number) => http.del<void>(`/scenarios/${id}`),

  // Delete many scenarios in one call (POST since DELETE has no body).
  bulkRemove: (ids: number[]) =>
    http.post<void>('/scenarios/bulk-delete', { ids }),

  // Clone the given scenarios, returning the new copies.
  duplicate: (ids: number[]) =>
    http.post<Scenario[]>('/scenarios/duplicate', { ids }),

  /** Ask the backend AI service to propose scenarios from a prompt. */
  generate: (body: GeneratePayload) =>
    http.post<GeneratedScenario[]>('/scenarios/generate', body),

  /** Persist the user-selected subset of AI/Jira generated scenarios. */
  importGenerated: (items: GeneratedScenario[]) =>
    http.post<Scenario[]>('/scenarios/import', { items }),
}
