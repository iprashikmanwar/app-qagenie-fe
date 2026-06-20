import { http } from './http'
import type { CoverageApp } from '@/types'

// Drives the coverage heatmap: which app endpoints have test scenarios and where the gaps are.
export const coverageService = {
  // Fetches the per-app/endpoint coverage matrix shown on the coverage screen.
  list: (opts?: { signal?: AbortSignal }) =>
    http.get<CoverageApp[]>('/coverage', { signal: opts?.signal }),

  /** Generate scenarios to fill a single coverage gap. */
  fixGap: (app: string, ep: string) =>
    http.post<CoverageApp>('/coverage/fix', { app, ep }),

  /** Generate scenarios for every detected gap. */
  generateAll: () => http.post<CoverageApp[]>('/coverage/generate-all', {}),
}
