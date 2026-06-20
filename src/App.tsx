// Root component: defines all client-side routes and wraps the app in the theme provider.
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { ThemeProvider } from '@/context/ThemeContext'

import { DashboardScreen } from '@/features/dashboard/DashboardScreen'
import { ProjectScreen } from '@/features/project/ProjectScreen'
import { ApplicationsScreen } from '@/features/applications/ApplicationsScreen'
import { ChangeTrackerScreen } from '@/features/change-tracker/ChangeTrackerScreen'
import { UsersScreen } from '@/features/users/UsersScreen'
import { ScenariosScreen } from '@/features/scenarios/ScenariosScreen'
import { CoverageScreen } from '@/features/coverage/CoverageScreen'
import { TestDataScreen } from '@/features/test-data/TestDataScreen'
import { TestFlowsScreen } from '@/features/test-flows/TestFlowsScreen'
import { ExecutionScreen } from '@/features/execution/ExecutionScreen'
import { ReportsScreen } from '@/features/reports/ReportsScreen'
import { AiUsageScreen } from '@/features/ai-usage/AiUsageScreen'

// Route table: every screen renders inside the shared <AppLayout> (sidebar + topbar).
// `handle.navId` ties each route to its sidebar entry; the trailing '*' route redirects unknown paths home.
const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <DashboardScreen />, handle: { navId: 'dashboard' } },
      { path: '/project', element: <ProjectScreen />, handle: { navId: 'project' } },
      { path: '/applications', element: <ApplicationsScreen />, handle: { navId: 'onboarding' } },
      { path: '/change-tracker', element: <ChangeTrackerScreen />, handle: { navId: 'maintenance' } },
      { path: '/users', element: <UsersScreen />, handle: { navId: 'users' } },
      { path: '/scenarios', element: <ScenariosScreen />, handle: { navId: 'scenarios' } },
      { path: '/coverage', element: <CoverageScreen />, handle: { navId: 'coverage' } },
      { path: '/test-data', element: <TestDataScreen />, handle: { navId: 'testdata' } },
      { path: '/test-flows', element: <TestFlowsScreen />, handle: { navId: 'testflows' } },
      { path: '/execution', element: <ExecutionScreen />, handle: { navId: 'execution' } },
      { path: '/reports', element: <ReportsScreen />, handle: { navId: 'reports' } },
      { path: '/ai-usage', element: <AiUsageScreen />, handle: { navId: 'aiusage' } },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

export default function App() {
  return (
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>
  )
}
