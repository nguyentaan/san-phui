import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { isTouch } from './app/components/touch'
import { startChallenge } from './game/systems/Match'

// Before the first render, so a phone never builds a 5v5.
if (isTouch) startChallenge()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
