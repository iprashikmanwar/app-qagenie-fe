import { http } from './http'
import type { ReportSummary } from '@/types'

// Provides the summarized test-run reporting data for the reports screen.
export const reportsService = {
  // Fetches the rolled-up report summary (pass rates, trends, totals).
  get: (opts?: { signal?: AbortSignal }) =>
    http.get<ReportSummary>('/reports', { signal: opts?.signal }),
}
