import { MatchPage } from './app/pages/MatchPage'
import { AnimationDebugPage } from './app/pages/AnimationDebugPage'

const animDebug = typeof location !== 'undefined' && new URLSearchParams(location.search).has('animDebug')

export default function App() {
  return animDebug ? <AnimationDebugPage /> : <MatchPage />
}
