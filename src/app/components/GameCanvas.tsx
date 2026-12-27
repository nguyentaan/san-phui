import { Canvas } from '@react-three/fiber'
import { PALETTE } from '../../shared/constants/palette'
import type { MapConfig } from '../../shared/types/game'
import { GameScene } from '../../game/scene/GameScene'

export function GameCanvas({ mapConfig }: { mapConfig: MapConfig }) {
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.setClearColor(PALETTE.nightSky)
        gl.toneMappingExposure = 1.1
      }}
    >
      <GameScene config={mapConfig} />
    </Canvas>
  )
}
