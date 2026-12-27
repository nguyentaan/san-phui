import { useEffect } from 'react'
import { attachSound } from '../../game/audio/Sound'
import { inputManager } from '../../game/controls/InputManager'
import { getMapConfig } from '../../game/maps/MapRegistry'
import { pauseMatch } from '../../game/systems/Match'
import { GameCanvas } from '../components/GameCanvas'
import { HUD } from '../components/HUD'
import { GameLayout } from '../layouts/GameLayout'

const mapConfig = getMapConfig()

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
      <HUD mapConfig={mapConfig} />
    </GameLayout>
  )
}
