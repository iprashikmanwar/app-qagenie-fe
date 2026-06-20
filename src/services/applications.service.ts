// API client for application onboarding and AI scenario generation.
import { http } from './http'
import type { Application, Endpoint } from '@/types'

// Inputs for onboarding an app (backend/frontend) with optional spec auto-sync.
export interface OnboardPayload {
  name: string
  type: 'backend' | 'frontend'
  /** spec URL for auto-fetch, or omitted when uploading a file */
  specUrl?: string
  autoSync?: boolean
  syncIntervalHours?: number
}

// Per-category counts of scenarios produced by AI generation.
export interface GenScenariosResult {
  positive: number
  negative: number
  edge: number
  security: number
}

export const applicationsService = {
  // List all onboarded applications.
  list: (opts?: { signal?: AbortSignal }) =>
    http.get<Application[]>('/applications', { signal: opts?.signal }),

  // Fetch a single application by id.
  get: (id: string, opts?: { signal?: AbortSignal }) =>
    http.get<Application>(`/applications/${id}`, { signal: opts?.signal }),

  /** Onboard a new application (auto-fetch or manual upload). */
  onboard: (body: OnboardPayload) =>
    http.post<Application>('/applications', body),

  /** Parse an uploaded/fetched spec into its endpoints. */
  parseSpec: (id: string) =>
    http.post<Endpoint[]>(`/applications/${id}/parse`, {}),

  /** Kick off AI scenario generation for an onboarded application. */
  generateScenarios: (id: string) =>
    http.post<GenScenariosResult>(`/applications/${id}/generate-scenarios`, {}),

  // Remove an application by id.
  remove: (id: string) => http.del<void>(`/applications/${id}`),
}
