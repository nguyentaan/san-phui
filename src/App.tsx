import { lazy, Suspense } from 'react'
import { MatchPage } from './app/pages/MatchPage'
import { AnimationDebugPage } from './app/pages/AnimationDebugPage'

// Preview-only route, split into its own chunk so the match bundle does not carry mocap data.
const MocapDebugPage = lazy(() => import('./app/pages/MocapDebugPage').then(module => ({ default: module.MocapDebugPage })))
const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null
const mocapDebug = params?.has('mocapDebug') ?? false
const animDebug = params?.has('animDebug') ?? false

export default function App() {
  if (mocapDebug) return <Suspense fallback={null}><MocapDebugPage /></Suspense>
  return animDebug ? <AnimationDebugPage /> : <MatchPage />
}
