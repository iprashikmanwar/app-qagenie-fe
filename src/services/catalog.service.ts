import { http } from './http'
import type { ApiCatalog } from '@/types'

/** The API catalog is the source of truth for applications, endpoints and
 *  request fields used by the scenario/test-data builders and onboarding. */
export const catalogService = {
  // Loads the full API catalog (apps, endpoints, fields) used across builders.
  get: (opts?: { signal?: AbortSignal }) =>
    http.get<ApiCatalog>('/catalog', { signal: opts?.signal }),
}
