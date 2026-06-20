/**
 * Runtime configuration for the service layer.
 *
 * Everything is driven by a single base URL pointing at the Spring Boot
 * backend (`app-qagenie`). There is no in-memory mock layer — the UI always
 * talks to the real API. Point `VITE_API_BASE_URL` at the backend and every
 * screen flows through `http.ts`.
 */
export const API_BASE_URL: string =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ?? '/api'
