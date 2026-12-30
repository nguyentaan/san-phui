import { useCallback, useEffect, useState } from 'react'
import { attachSound } from '../../game/audio/Sound'
import { inputManager } from '../../game/controls/InputManager'
import { getMapConfig } from '../../game/maps/MapRegistry'
import { GoalMoment } from '../components/GoalMoment'
import { SpecialCut } from '../components/SpecialCut'
import { MatchIntro } from '../components/MatchIntro'
import { pauseMatch } from '../../game/systems/Match'
import { GameCanvas } from '../components/GameCanvas'
import { FrameMeter } from '../components/FrameMeter'
import { HUD } from '../components/HUD'
import { TouchHUD } from '../components/TouchHUD'
import { isTouch } from '../components/touch'
import { GameLayout } from '../layouts/GameLayout'

const mapConfig = getMapConfig()
const showFps = new URLSearchParams(location.search).has('fps')

export function MatchPage() {
  const [ready, setReady] = useState(false)
  const onFirstFrame = useCallback(() => setReady(true), [])
  useEffect(() => inputManager.attach(), [])
  useEffect(() => attachSound(), [])
  useEffect(() => {
    // Phones may hide the page without a blur.
    const onHide = () => { if (document.hidden) pauseMatch() }
    window.addEventListener('blur', pauseMatch)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('blur', pauseMatch)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [])

  return (
    <GameLayout>
      <GameCanvas mapConfig={mapConfig} onFirstFrame={onFirstFrame} />
      {/* Under the HUD, so the splash never runs over the score. */}
      <GoalMoment />
      <SpecialCut />
      {isTouch ? <TouchHUD /> : <HUD mapConfig={mapConfig} />}
      {/* Above the goal cinematic (z-5) and below PauseMenu (z-10); shows on desktop and touch. */}
      <MatchIntro ready={ready} />
      {showFps && <FrameMeter />}
    </GameLayout>
  )
}
