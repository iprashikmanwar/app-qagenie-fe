# app-qagenie-fe

Frontend for **QAGenie** — an AI-assisted QA test-automation tool. Built with **Vite + React + TypeScript**, faithfully reproducing the product design system. It is the UI half of a two-service system; the backend (`app-qagenie`, **Spring Boot 3.5.6 / Java 21**) is a separate application.

There is **no mock/dummy data** in the app. Every screen renders from a typed **service layer** that calls the real backend over HTTP. Until the backend is running, screens show proper loading / empty / "backend not connected" states.

## Getting started

```bash
npm install
cp .env.example .env      # then set VITE_API_BASE_URL to your backend
npm run dev               # http://localhost:5173
npm run build             # tsc --noEmit && vite build
```

### Environment

| Var | Purpose |
|-----|---------|
| `VITE_API_BASE_URL` | Base URL of the Spring Boot backend, e.g. `http://localhost:8080/api` |

## Architecture

```
src/
  styles/        theme.css (tokens :root + html.light) · global.css (component classes)
  types/         index.ts — all domain models (no data)
  services/      config.ts · http.ts (fetch wrapper) · <feature>.service.ts · index.ts barrel
  hooks/         useAsync.ts (loading / error / data + reload + abort)
  context/       ThemeContext.tsx (dark default, persisted to localStorage 'qg-theme')
  components/
    layout/      Sidebar · Topbar · AppLayout
    ui/          Tag · Card · StatCard · PageHeader · AsyncBoundary
  app/           nav.ts — sidebar + topbar route metadata
  features/      one folder per screen
    dashboard · project · applications · change-tracker · users ·
    scenarios · coverage · test-data · test-flows · execution · reports · ai-usage
```

- Components never call `fetch` directly — always go through a service.
- Mutations use optimistic local updates and persist via the service (best-effort while the backend is offline).
- Routing is React Router; default route (`/`) is the Dashboard.

## API contract (to be implemented by the Spring Boot backend)

All paths are relative to `VITE_API_BASE_URL`. Shapes are defined in [`src/types/index.ts`](src/types/index.ts).

| Method & path | Returns | Used by |
|---|---|---|
| `GET /dashboard` | `DashboardData` | Dashboard |
| `GET /catalog` | `ApiCatalog` | Scenarios, Test Data, Applications |
| `GET /scenarios` `?search&filter&app` | `Scenario[]` | Scenarios, Test Flows |
| `POST /scenarios` · `PUT /scenarios/{id}` · `DELETE /scenarios/{id}` | `Scenario` | Scenarios |
| `POST /scenarios/bulk-delete` · `/duplicate` · `/generate` · `/import` | — / `Scenario[]` | Scenarios |
| `GET /test-data` · `GET /test-data/{id}` | `TestDataRecord[]` / `TestDataRecord` | Test Data |
| `POST /test-data` · `PUT /test-data/{id}` · `DELETE /test-data/{id}` | `TestDataRecord` | Test Data |
| `POST /test-data/bulk-delete` · `/generate` · `/generate-from-json` | — / `TestDataRecord[]` | Test Data |
| `GET /applications` · `POST /applications` | `Application[]` / `Application` | Applications |
| `POST /applications/{id}/parse` · `/generate-scenarios` | `Endpoint[]` / `GenScenariosResult` | Applications |
| `GET /execution/scenarios` · `POST /execution/run` · `/resolve` | `ExecutionScenario[]` / `RunResult` | Execution |
| `GET /users` · `POST /users/invite` · `PUT /users/{id}/role` · `DELETE /users/{id}` | `User` | Users |
| `GET /roles/permissions` | `PermissionMatrixRow[]` | Users |
| `GET /coverage` · `POST /coverage/fix` · `/generate-all` | `CoverageApp[]` | Coverage |
| `GET /project` · `PUT /project` · `POST /project/test-connection` | `ProjectSettings` | Project |
| `GET /reports` | `ReportSummary` | Reports |
| `GET /ai-usage` `?month` | `AiUsageData` | AI Usage |
| `GET /test-flows` · `POST/PUT /test-flows/{id}` · `POST /test-flows/{id}/run` | `TestFlow` / `FlowRunResult` | Test Flows |
| `GET /change-tracker/apps` · `POST /change-tracker/analyze` · `/fix` · `/heal-all` | `Application[]` / `ChangeAnalysis` | Change Tracker |

Flip nothing in components to point at the real backend — just set `VITE_API_BASE_URL` and implement the endpoints above.
