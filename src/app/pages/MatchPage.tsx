import { useEffect } from 'react'
import { attachSound } from '../../game/audio/Sound'
import { inputManager } from '../../game/controls/InputManager'
import { getMapConfig } from '../../game/maps/MapRegistry'
import { GameCanvas } from '../components/GameCanvas'
import { HUD } from '../components/HUD'
import { GameLayout } from '../layouts/GameLayout'

const mapConfig = getMapConfig()

export function MatchPage() {
  useEffect(() => inputManager.attach(), [])
  useEffect(() => attachSound(), [])

  return (
    <GameLayout>
      <GameCanvas mapConfig={mapConfig} />
      <HUD mapConfig={mapConfig} />
    </GameLayout>
  )
}
