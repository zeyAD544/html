import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { isFirebaseConfigured, getFirebaseAnalytics } from './services/firebase/firebase'

// Best-effort Google Analytics (only when Firebase env vars are present)
if (isFirebaseConfigured) {
  getFirebaseAnalytics().catch(() => {})
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
