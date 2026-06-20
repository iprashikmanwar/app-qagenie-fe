// App entry point: bootstraps React and mounts <App> into the #root element.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles/theme.css'
import './styles/global.css'

// StrictMode runs extra dev-only checks (and double-invokes effects) to surface bugs early.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
