// API client for detecting API-spec changes and auto-healing affected tests.
import { http } from './http'
import type { Application, ChangeAnalysis } from '@/types'

export const changeTrackerService = {
  /** Onboarded apps available for spec-change analysis. */
  apps: (opts?: { signal?: AbortSignal }) =>
    http.get<Application[]>('/change-tracker/apps', { signal: opts?.signal }),

  /** Diff the live spec against the stored one and detect changes. */
  analyze: (appId: string) =>
    http.post<ChangeAnalysis>('/change-tracker/analyze', { appId }),

  /** Auto-heal a single detected change. */
  fix: (appId: string, changeId: string) =>
    http.post<ChangeAnalysis>('/change-tracker/fix', { appId, changeId }),

  /** Auto-heal every detected change for an app. */
  healAll: (appId: string) =>
    http.post<ChangeAnalysis>('/change-tracker/heal-all', { appId }),
}
