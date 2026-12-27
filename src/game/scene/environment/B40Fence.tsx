import { useMemo } from 'react'
import * as THREE from 'three'
import { GEO, MAT } from './materials'
import type { EnvAssets } from './assets'

interface B40FenceProps {
  /** Half-length (X) of the fenced rectangle. */
  halfLength: number
  /** Half-width (Z) of the fenced rectangle. */
  halfWidth: number
  /** Fence height on the far (-Z) side and both short ends. */
  farHeight?: number
  /** Fence height on the camera-side (+Z) long sideline. */
  nearHeight?: number
  assets: EnvAssets
}

const KERB_HEIGHT = 0.18
const POST_SPACING = 2.8

/**
 * B40 chain-link fence: galvanised steel posts, top rail, low concrete kerb and
 * translucent diamond mesh. The camera-side (+Z) run is deliberately lower so it
 * never hides the ball or players in the sideline TV view.
 */
export function B40Fence({ halfLength, halfWidth, farHeight = 1.8, nearHeight = 1.1, assets }: B40FenceProps) {
  const postCountX = Math.max(2, Math.round((halfLength * 2) / POST_SPACING))
  const postCountZ = Math.max(2, Math.round((halfWidth * 2) / POST_SPACING))

  // Four mesh panels (sized once per mount).
  const panels = useMemo(() => {
    const far = new THREE.PlaneGeometry(halfLength * 2, farHeight)
    const near = new THREE.PlaneGeometry(halfLength * 2, nearHeight)
    const ends = new THREE.PlaneGeometry(halfWidth * 2, farHeight)
    return { far, near, ends }
  }, [halfLength, halfWidth, farHeight, nearHeight])

  const farTop = KERB_HEIGHT + farHeight
  const nearTop = KERB_HEIGHT + nearHeight

  const meshPost = (x: number, z: number, top: number, key: string) => (
    <mesh
      key={key}
      geometry={GEO.cylLow}
      material={MAT.steel}
      position={[x, KERB_HEIGHT + (top - KERB_HEIGHT) / 2, z]}
      scale={[0.05, top - KERB_HEIGHT, 0.05]}
    />
  )

  return (
    <group name="b40-fence">
      {/* Low concrete kerb */}
      <mesh geometry={GEO.box} material={MAT.concrete} position={[0, KERB_HEIGHT / 2, -halfWidth]} scale={[halfLength * 2 + 0.24, KERB_HEIGHT, 0.24]} receiveShadow />
      <mesh geometry={GEO.box} material={MAT.concrete} position={[0, KERB_HEIGHT / 2, halfWidth]} scale={[halfLength * 2 + 0.24, KERB_HEIGHT, 0.24]} receiveShadow />
      <mesh geometry={GEO.box} material={MAT.concrete} position={[-halfLength, KERB_HEIGHT / 2, 0]} scale={[0.24, KERB_HEIGHT, halfWidth * 2 + 0.24]} receiveShadow />
      <mesh geometry={GEO.box} material={MAT.concrete} position={[halfLength, KERB_HEIGHT / 2, 0]} scale={[0.24, KERB_HEIGHT, halfWidth * 2 + 0.24]} receiveShadow />

      {/* Chain-link panels */}
      <mesh geometry={panels.far} material={assets.fenceFarLong} position={[0, KERB_HEIGHT + farHeight / 2, -halfWidth]} />
      <mesh geometry={panels.near} material={assets.fenceNearLong} position={[0, KERB_HEIGHT + nearHeight / 2, halfWidth]} />
      <mesh geometry={panels.ends} material={assets.fenceFarEnd} position={[-halfLength, KERB_HEIGHT + farHeight / 2, 0]} rotation={[0, Math.PI / 2, 0]} />
      <mesh geometry={panels.ends} material={assets.fenceFarEnd} position={[halfLength, KERB_HEIGHT + farHeight / 2, 0]} rotation={[0, Math.PI / 2, 0]} />

      {/* Top rails */}
      <mesh geometry={GEO.box} material={MAT.steel} position={[0, farTop, -halfWidth]} scale={[halfLength * 2, 0.055, 0.055]} />
      <mesh geometry={GEO.box} material={MAT.steel} position={[0, nearTop, halfWidth]} scale={[halfLength * 2, 0.055, 0.055]} />
      <mesh geometry={GEO.box} material={MAT.steel} position={[-halfLength, farTop, 0]} scale={[0.055, 0.055, halfWidth * 2]} />
      <mesh geometry={GEO.box} material={MAT.steel} position={[halfLength, farTop, 0]} scale={[0.055, 0.055, halfWidth * 2]} />

      {/* Mid rails on far side and ends */}
      <mesh geometry={GEO.box} material={MAT.steel} position={[0, KERB_HEIGHT + farHeight * 0.5, -halfWidth]} scale={[halfLength * 2, 0.035, 0.035]} />
      <mesh geometry={GEO.box} material={MAT.steel} position={[-halfLength, KERB_HEIGHT + farHeight * 0.5, 0]} scale={[0.035, 0.035, halfWidth * 2]} />
      <mesh geometry={GEO.box} material={MAT.steel} position={[halfLength, KERB_HEIGHT + farHeight * 0.5, 0]} scale={[0.035, 0.035, halfWidth * 2]} />

      {/* Posts along the long sides */}
      {Array.from({ length: postCountX + 1 }, (_, i) => {
        const x = -halfLength + (i * halfLength * 2) / postCountX
        return (
          <group key={`x-${i}`}>
            {meshPost(x, -halfWidth, farTop, `pf-${i}`)}
            {meshPost(x, halfWidth, nearTop, `pn-${i}`)}
          </group>
        )
      })}
      {/* Posts along the short ends (skip corners already placed above) */}
      {Array.from({ length: postCountZ - 1 }, (_, i) => {
        const z = -halfWidth + ((i + 1) * halfWidth * 2) / postCountZ
        return (
          <group key={`z-${i}`}>
            {meshPost(-halfLength, z, farTop, `pl-${i}`)}
            {meshPost(halfLength, z, farTop, `pr-${i}`)}
          </group>
        )
      })}
    </group>
  )
}
