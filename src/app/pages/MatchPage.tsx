import { useEffect } from 'react'
import { inputManager } from '../../game/controls/InputManager'
import { getMapConfig } from '../../game/maps/MapRegistry'
import { GameCanvas } from '../components/GameCanvas'
import { HUD } from '../components/HUD'
import { GameLayout } from '../layouts/GameLayout'

const mapConfig = getMapConfig()

export function MatchPage() {
  useEffect(() => inputManager.attach(), [])

  return (
    <GameLayout>
      <GameCanvas mapConfig={mapConfig} />
      <HUD mapConfig={mapConfig} />
    </GameLayout>
  )
}
