import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

// Top-level shell: sidebar + topbar with routed page content rendered via <Outlet/>.
export function AppLayout() {
  return (
    <>
      <Sidebar />
      <div id="main">
        <Topbar />
        <div id="content">
          {/* Active route's page renders here */}
          <Outlet />
        </div>
      </div>
    </>
  )
}
