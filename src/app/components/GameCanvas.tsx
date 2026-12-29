import { useEffect, useState } from 'react'
import { addAfterEffect, Canvas } from '@react-three/fiber'
import type { MapConfig } from '../../shared/types/game'
import { GameScene } from '../../game/scene/GameScene'

/** Mounts with the scene, once physics has loaded, and drops the loading text from index.html after a drawn frame. */
function FirstFrame() {
  useEffect(() => {
    const stop = addAfterEffect(() => {
      document.getElementById('loading')?.remove()
      stop()
    })
    return stop
  }, [])
  return null
}

export function GameCanvas({ mapConfig }: { mapConfig: MapConfig }) {
  const [lost, setLost] = useState(false)
  return (
    <>
      <Canvas
        shadows
        // Toon colours are picked by hand, so no tone mapping bends them.
        flat
        dpr={[1, 1.75]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.setClearColor(mapConfig.lighting.background)
          // Unmounting also loses the context, but by then the canvas has left the page.
          gl.domElement.addEventListener('webglcontextlost', () => setLost(gl.domElement.isConnected))
          gl.domElement.addEventListener('webglcontextrestored', () => setLost(false))
        }}
      >
        <GameScene config={mapConfig} />
        <FirstFrame />
      </Canvas>
      {lost && <div role="alert" className="notice">
        <p>Trận đấu bị gián đoạn.</p>
        <button type="button" onClick={() => location.reload()}>Tải lại</button>
      </div>}
    </>
  )
}
