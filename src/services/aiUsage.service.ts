// API client for AI usage/cost reporting shown on the dashboard.
import { http } from './http'
import type { AiUsageData } from '@/types'

export const aiUsageService = {
  // Fetch AI usage stats, optionally scoped to a given month (YYYY-MM).
  get: (month?: string, opts?: { signal?: AbortSignal }) =>
    http.get<AiUsageData>('/ai-usage', {
      query: month ? { month } : undefined,
      signal: opts?.signal,
    }),
}
