import { useMemo } from 'react'
import * as THREE from 'three'
import { GEO, MAT } from './materials'

type V3 = [number, number, number]

/**
 * Vietnamese concrete power pole with twin crossarms, ceramic insulators,
 * a pole-mounted transformer drum and meter boxes.
 */
export function UtilityPole({
  position,
  height = 9.4,
  rotation = 0,
  transformer = true,
}: {
  position: V3
  height?: number
  rotation?: number
  transformer?: boolean
}) {
  const armHigh = height - 0.35
  const armLow = height - 1.05
  const insulatorXs = [-1.05, -0.38, 0.38, 1.05]

  return (
    <group position={position} rotation={[0, rotation, 0]} name="utility-pole">
      {/* concrete collar + tapered pole */}
      <mesh geometry={GEO.box} material={MAT.concrete} position={[0, 0.22, 0]} scale={[0.52, 0.44, 0.52]} castShadow receiveShadow />
      <mesh geometry={GEO.taper} material={MAT.poleBrown} position={[0, height / 2, 0]} scale={[0.2, height, 0.2]} castShadow />

      {/* crossarms */}
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[0, armHigh, 0]} scale={[2.5, 0.11, 0.13]} castShadow />
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[0, armLow, 0]} scale={[1.9, 0.09, 0.11]} />
      {/* diagonal braces */}
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[-0.45, armHigh - 0.3, 0]} rotation={[0, 0, 0.7]} scale={[0.06, 0.86, 0.06]} />
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[0.45, armHigh - 0.3, 0]} rotation={[0, 0, -0.7]} scale={[0.06, 0.86, 0.06]} />

      {/* ceramic insulators */}
      {insulatorXs.map((x) => (
        <mesh key={`hi-${x}`} geometry={GEO.cylLow} material={MAT.plate} position={[x, armHigh + 0.14, 0]} scale={[0.065, 0.18, 0.065]} />
      ))}
      {[-0.78, -0.26, 0.26, 0.78].map((x) => (
        <mesh key={`lo-${x}`} geometry={GEO.cylLow} material={MAT.plate} position={[x, armLow + 0.12, 0]} scale={[0.055, 0.15, 0.055]} />
      ))}

      {/* transformer drum */}
      {transformer && (
        <group position={[0.38, height - 2.75, 0.02]}>
          <mesh geometry={GEO.box} material={MAT.steelDark} position={[-0.18, 0.28, 0]} scale={[0.42, 0.08, 0.12]} />
          <mesh geometry={GEO.box} material={MAT.steelDark} position={[-0.18, -0.28, 0]} scale={[0.42, 0.08, 0.12]} />
          <mesh geometry={GEO.cyl} material={MAT.tankSteel} scale={[0.31, 0.86, 0.31]} castShadow />
          <mesh geometry={GEO.cyl} material={MAT.steelDark} position={[0, 0.45, 0]} scale={[0.34, 0.08, 0.34]} />
          <mesh geometry={GEO.cylLow} material={MAT.plate} position={[-0.14, 0.58, 0]} scale={[0.045, 0.2, 0.045]} />
          <mesh geometry={GEO.cylLow} material={MAT.plate} position={[0.14, 0.58, 0]} scale={[0.045, 0.2, 0.045]} />
          <mesh geometry={GEO.box} material={MAT.plate} position={[0, -0.05, 0.31]} scale={[0.2, 0.26, 0.02]} />
        </group>
      )}

      {/* meter box + conduit */}
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[0, 2.75, 0.23]} scale={[0.38, 0.5, 0.22]} castShadow />
      <mesh geometry={GEO.box} material={MAT.plate} position={[0, 2.82, 0.35]} scale={[0.24, 0.2, 0.02]} />
      <mesh geometry={GEO.cylLow} material={MAT.steelDark} position={[0.12, 1.65, 0.2]} scale={[0.035, 1.6, 0.035]} />
      <mesh geometry={GEO.box} material={MAT.tankSteel} position={[-0.18, 4.2, 0.19]} scale={[0.26, 0.34, 0.16]} />

      {/* small hazard band near the base */}
      <mesh geometry={GEO.cyl} material={MAT.warmYellowBand} position={[0, 0.95, 0]} scale={[0.162, 0.22, 0.162]} />
    </group>
  )
}

interface PowerLinesProps {
  from: V3
  to: V3
  /** Explicit lateral offsets (metres) for each parallel wire. */
  offsets?: number[]
  /** World axis along which the offsets are applied. */
  axis?: 'x' | 'z'
  /** Sag of the middle of each span in metres. */
  sag?: number
  segments?: number
}

/**
 * Bundle of sagging overhead wires rendered as one line-segments geometry.
 * Wires share a single material so the whole bundle costs one draw call.
 */
export function PowerLines({ from, to, offsets, axis = 'x', sag = 0.9, segments = 18 }: PowerLinesProps) {
  const key = `${from.join(',')}|${to.join(',')}|${offsets?.join(',') ?? ''}|${axis}|${sag}|${segments}`
  const geometry = useMemo(() => {
    const offs = offsets ?? [0]
    const pts: number[] = []
    offs.forEach((offset, wireIndex) => {
      const ox = axis === 'x' ? offset : 0
      const oz = axis === 'z' ? offset : 0
      const wireSag = sag * (1 + ((wireIndex * 5) % 4) * 0.05)
      for (let i = 0; i < segments; i++) {
        const t1 = i / segments
        const t2 = (i + 1) / segments
        const y1 = from[1] + (to[1] - from[1]) * t1 - 4 * wireSag * t1 * (1 - t1)
        const y2 = from[1] + (to[1] - from[1]) * t2 - 4 * wireSag * t2 * (1 - t2)
        pts.push(
          from[0] + (to[0] - from[0]) * t1 + ox, y1, from[2] + (to[2] - from[2]) * t1 + oz,
          from[0] + (to[0] - from[0]) * t2 + ox, y2, from[2] + (to[2] - from[2]) * t2 + oz,
        )
      }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return g
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return <lineSegments geometry={geometry} material={MAT.wire} frustumCulled={false} />
}
