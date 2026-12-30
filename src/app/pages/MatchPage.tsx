import { useEffect } from 'react'
import { attachSound } from '../../game/audio/Sound'
import { inputManager } from '../../game/controls/InputManager'
import { getMapConfig } from '../../game/maps/MapRegistry'
import { GoalMoment } from '../components/GoalMoment'
import { SpecialCut } from '../components/SpecialCut'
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
      <GameCanvas mapConfig={mapConfig} />
      {/* Under the HUD, so the splash never runs over the score. */}
      <GoalMoment />
      <SpecialCut />
      {isTouch ? <TouchHUD /> : <HUD mapConfig={mapConfig} />}
      {showFps && <FrameMeter />}
    </GameLayout>
  )
}
