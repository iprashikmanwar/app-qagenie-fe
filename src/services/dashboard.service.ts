import { http } from './http'
import type { DashboardData } from '@/types'

// Supplies the aggregated metrics/widgets shown on the home dashboard.
export const dashboardService = {
  // Fetches all dashboard data in one call (counts, charts, recent activity).
  get: (opts?: { signal?: AbortSignal }) =>
    http.get<DashboardData>('/dashboard', { signal: opts?.signal }),
}
