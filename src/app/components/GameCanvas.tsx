import { useEffect, useRef, useState } from 'react'
import { addAfterEffect, Canvas } from '@react-three/fiber'
import type { MapConfig } from '../../shared/types/game'
import { setDevScene } from '../../game/core/DevInspector'
import { GameScene } from '../../game/scene/GameScene'

/** Mounts with the scene, once physics has loaded, and drops the loading text from index.html after a drawn frame. */
function FirstFrame({ onFirstFrame }: { onFirstFrame?: () => void }) {
  const notify = useRef(onFirstFrame)
  useEffect(() => { notify.current = onFirstFrame }, [onFirstFrame])
  useEffect(() => {
    const stop = addAfterEffect(() => {
      document.getElementById('loading')?.remove()
      notify.current?.()
      stop()
    })
    return stop
  }, [])
  return null
}

export function GameCanvas({ mapConfig, onFirstFrame }: { mapConfig: MapConfig; onFirstFrame?: () => void }) {
  const [lost, setLost] = useState(false)
  return (
    <>
      <Canvas
        shadows
        // Toon colours are picked by hand, so no tone mapping bends them.
        flat
        dpr={[1, 1.75]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ gl, scene, camera }) => {
          gl.setClearColor(mapConfig.lighting.background)
          setDevScene({ gl, scene, camera })
          // Unmounting also loses the context, but by then the canvas has left the page.
          gl.domElement.addEventListener('webglcontextlost', () => setLost(gl.domElement.isConnected))
          gl.domElement.addEventListener('webglcontextrestored', () => setLost(false))
        }}
      >
        <GameScene config={mapConfig} />
        <FirstFrame onFirstFrame={onFirstFrame} />
      </Canvas>
      {lost && <div role="alert" className="notice">
        <p>Trận đấu bị gián đoạn.</p>
        <button type="button" onClick={() => location.reload()}>Tải lại</button>
      </div>}
    </>
  )
}
