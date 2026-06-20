import { http } from './http'
import type { ProjectSettings } from '@/types'

// Reads and writes the project's settings (integrations, connections, etc.).
export const projectService = {
  // Loads the current project settings for the settings screen.
  get: (opts?: { signal?: AbortSignal }) =>
    http.get<ProjectSettings>('/project', { signal: opts?.signal }),

  // Persists edited project settings (full replace via PUT).
  save: (body: ProjectSettings) => http.put<ProjectSettings>('/project', body),

  // Validates a configured integration (by type) without saving — the "Test" button.
  testConnection: (type: string) =>
    http.post<{ ok: boolean; detail?: string }>('/project/test-connection', {
      type,
    }),
}
