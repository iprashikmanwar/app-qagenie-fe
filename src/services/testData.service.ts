// API client for test-data records (CRUD + AI-assisted generation).
import { http } from './http'
import type { TestDataRecord } from '@/types'

// Inputs the AI uses to synthesize test data for an endpoint.
export interface TestDataGeneratePayload {
  service: string
  endpoint: string
  dataset?: string
  condition?: string
  description: string
  rules?: string
}

export const testDataService = {
  // Fetch all test-data records.
  list: (opts?: { signal?: AbortSignal }) =>
    http.get<TestDataRecord[]>('/test-data', { signal: opts?.signal }),

  // Fetch a single record by id.
  get: (id: number, opts?: { signal?: AbortSignal }) =>
    http.get<TestDataRecord>(`/test-data/${id}`, { signal: opts?.signal }),

  // Create a new record.
  create: (body: Partial<TestDataRecord>) =>
    http.post<TestDataRecord>('/test-data', body),

  // Update an existing record by id.
  update: (id: number, body: Partial<TestDataRecord>) =>
    http.put<TestDataRecord>(`/test-data/${id}`, body),

  // Delete one record by id.
  remove: (id: number) => http.del<void>(`/test-data/${id}`),

  // Delete many records in one call (POST since DELETE has no body).
  bulkRemove: (ids: number[]) =>
    http.post<void>('/test-data/bulk-delete', { ids }),

  // Ask the backend AI to generate records from a structured description.
  generate: (body: TestDataGeneratePayload) =>
    http.post<TestDataRecord[]>('/test-data/generate', body),

  // Generate records from a raw request-JSON sample instead.
  generateFromJson: (requestJson: string) =>
    http.post<TestDataRecord[]>('/test-data/generate-from-json', { requestJson }),
}
