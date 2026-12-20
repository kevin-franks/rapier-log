import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { openTrackerDB } from './data/db'
import { createRepository } from './data/repository'
import { registerServiceWorker } from './lib/registerServiceWorker'

registerServiceWorker()

const root = createRoot(document.getElementById('root')!)

openTrackerDB().then(
  (db) =>
    root.render(
      <StrictMode>
        <App repo={createRepository(db)} />
      </StrictMode>,
    ),
  (error: unknown) => {
    console.error(error)
    root.render(
      <p role="alert">Could not open storage. Is private browsing on?</p>,
    )
  },
)
