import './lib/googlereturn' // first: see the note there
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './index.css'
import { moveToSlate, seedIfNeeded } from './lib/seed'
import { initSync } from './lib/sync'

// Offline support: the service worker caches the app; updates apply on next open.
registerSW({ immediate: true })

void seedIfNeeded()
  .then(moveToSlate)
  .finally(() => {
    initSync()
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  })
