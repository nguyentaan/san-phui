import { useEffect } from 'react'
import { attachSound } from '../../game/audio/Sound'
import { inputManager } from '../../game/controls/InputManager'
import { getMapConfig } from '../../game/maps/MapRegistry'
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
    window.addEventListener('blur', pauseMatch)
    return () => window.removeEventListener('blur', pauseMatch)
  }, [])

  return (
    <GameLayout>
      <GameCanvas mapConfig={mapConfig} />
      {isTouch ? <TouchHUD /> : <HUD mapConfig={mapConfig} />}
      {showFps && <FrameMeter />}
    </GameLayout>
  )
}
