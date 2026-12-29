import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { readRival } from './app/components/challengeLink'
import { isTouch } from './app/components/touch'
import { startChallenge } from './game/systems/Match'

// Before the first render, so a phone or a friend's link never builds a 5v5.
if (isTouch || readRival(location.search) !== null) startChallenge()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
