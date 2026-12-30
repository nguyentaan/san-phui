import { BALL_CONFIG } from '../core/AssetConfig'
import { gameRuntime } from '../core/GameRuntime'
import { useStore } from 'zustand'
import { match, targetFor } from '../systems/Match'
import { useFrame } from '@react-three/fiber'
import { CoefficientCombineRule, CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createDapples, createTurf } from './environment/Turf'
import { Baked } from './environment/Baked'
import { toon } from './toon'
import { PALETTE } from '../../shared/constants/palette'
import type { PitchConfig } from '../../shared/types/game'
import { DEFAULT_PITCH } from '../core/GameConfig'
import { CENTER_RADIUS, PENALTY_RADIUS, getFieldBounds } from '../core/FieldBounds'

const APRON = toon({ color: '#5FA83C' })
const CONCRETE_RUNOFF = toon({ color: '#C4A982' })
const LINE_MATERIAL = new THREE.MeshBasicMaterial({ color: PALETTE.lineWhite })
const POST_MATERIAL = toon({ color: '#FFFFFF' })
// Procedural ribbons read as a real net from the goal close-up; lines were too thin to see it move.
const NET_MATERIAL = new THREE.MeshBasicMaterial({
  color: '#E8F3F6',
  transparent: true,
  opacity: 0.82,
  side: THREE.DoubleSide,
  depthWrite: false,
})

/** Net geometry with rest positions and back-panel data for the ripple deformation. */
interface NetMesh {
  geometry: THREE.BufferGeometry
  /** Rest positions for every vertex (back panel first). */
  base: Float32Array
  /** Number of leading vertices that belong to the deformable back panel. */
  backVertexCount: number
  /** Back-panel rest coordinates used to evaluate the ripple field. */
  zPlane: Float32Array
  yPlane: Float32Array
  /** 0 = pinned to the frame, 1 = free panel interior. */
  weight: Float32Array
}

const smooth01 = (value: number) => {
  const t = Math.min(1, Math.max(0, value))
  return t * t * (3 - 2 * t)
}

const postRadius = 0.06
const GOAL_POST_GEOMETRY = new THREE.CylinderGeometry(postRadius, postRadius, 1, 10)

interface PitchProps {
  config: PitchConfig
}

/** 5-a-side artificial turf pitch with coherent futsal-style markings. */
export function Pitch({ config }: PitchProps) {
  const { halfLength, halfWidth } = getFieldBounds(config)
  const ground = useMemo(() => createGround(), [])
  useEffect(() => () => ground.dispose(), [ground])
  // The leaf shade moves a few centimetres, as if a breeze were in the crowns.
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  useFrame(({ clock }) => {
    if (!still) ground.sway.set(Math.sin(clock.elapsedTime * 0.8) * 0.004, Math.sin(clock.elapsedTime * 0.53) * 0.003)
  })

  return (
    <group name="pitch">
      {/* Concrete runoff around the turf (typical VN mini-pitch) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} material={CONCRETE_RUNOFF} receiveShadow>
        <planeGeometry args={[config.length + 3.2, config.width + 3.2]} />
      </mesh>
      {/* Green apron just outside lines */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.015, 0]} material={APRON} receiveShadow>
        <planeGeometry args={[config.length + 1.8, config.width + 1.8]} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} material={ground.material} receiveShadow>
        <planeGeometry args={[halfLength * 2, halfWidth * 2]} />
      </mesh>
      {/* The rules measure the penalty area from normal posts, also in 1v1. */}
      <Baked key={`${halfLength} ${halfWidth}`}>
        <FieldLines goalWidth={DEFAULT_PITCH.goalWidth} halfLength={halfLength} halfWidth={halfWidth} lineWidth={config.lineWidth} />
      </Baked>
      <Goal side={-1} halfLength={halfLength} config={config} />
      <Goal side={1} halfLength={halfLength} config={config} />
    </group>
  )
}

/** Painted turf under a layer of leaf shade. Lines and bodies are drawn over it and stay clean. */
function createGround() {
  const turf = createTurf()
  const dapples = createDapples()
  const sway = new THREE.Vector2()
  const material = toon({ map: turf })
  material.onBeforeCompile = shader => {
    shader.uniforms.dapples = { value: dapples }
    shader.uniforms.sway = { value: sway }
    shader.fragmentShader = 'uniform sampler2D dapples;\nuniform vec2 sway;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= texture2D(dapples, vMapUv + sway).rgb;')
  }
  const dispose = () => {
    turf.dispose()
    dapples.dispose()
    material.dispose()
  }
  return { material, sway, dispose }
}

interface FieldLinesProps {
  goalWidth: number
  halfLength: number
  halfWidth: number
  lineWidth: number
}

function FieldLines({ halfLength, halfWidth, lineWidth, goalWidth }: FieldLinesProps) {
  const y = 0.014
  const w = lineWidth

  /**
   * Axis-aligned line segment centered at (cx, cz) with total size (sx, sz).
   * Use thin boxes (Y-up) so lines sit flat on turf and read clearly.
   */
  const seg = (cx: number, cz: number, sx: number, sz: number, key: string) => (
    <mesh key={key} position={[cx, y, cz]} material={LINE_MATERIAL} renderOrder={2}>
      <boxGeometry args={[sx, 0.01, sz]} />
    </mesh>
  )

  const centerCircleR = CENTER_RADIUS
  const post = goalWidth / 2
  const radius = PENALTY_RADIUS

  return (
    <group name="field-lines">
      {/*
        Outer boundary: 4 continuous edges.
        Long lines span full length including corners; short goal lines sit inside them.
      */}
      {seg(0, -halfWidth, halfLength * 2, w, 'touch-top')}
      {seg(0, halfWidth, halfLength * 2, w, 'touch-bottom')}
      {seg(-halfLength, 0, w, halfWidth * 2 - w * 2, 'goal-left')}
      {seg(halfLength, 0, w, halfWidth * 2 - w * 2, 'goal-right')}

      {/* Halfway line */}
      {seg(0, 0, w, halfWidth * 2 - w * 2, 'halfway')}

      {/* Center circle + center spot */}
      <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={LINE_MATERIAL} renderOrder={2}>
        <ringGeometry args={[centerCircleR - w / 2, centerCircleR + w / 2, 64]} />
      </mesh>
      <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={LINE_MATERIAL} renderOrder={2}>
        <circleGeometry args={[0.14, 20]} />
      </mesh>

      {/* Penalty arcs and spots */}
      {([-1, 1] as const).map((side) => {
        const goalX = side * halfLength
        const inward = -side // direction from goal line toward pitch center

        const spotX = goalX + inward * radius
        return (
          <group key={side} name={`markings-${side}`}>
            {seg(spotX, 0, w, goalWidth, `area-${side}`)}
            {[-1, 1].map(edge => (
              <group key={edge}>
                <mesh position={[goalX, y, edge * post]} rotation={[-Math.PI / 2, 0, 0]} material={LINE_MATERIAL}>
                  <ringGeometry args={[radius - w / 2, radius + w / 2, 40, 1,
                    side === 1 ? (edge === 1 ? Math.PI : Math.PI / 2) : (edge === 1 ? -Math.PI / 2 : 0), Math.PI / 2]} />
                </mesh>
                <mesh position={[goalX, y, edge * halfWidth]} rotation={[-Math.PI / 2, 0, 0]} material={LINE_MATERIAL}>
                  <ringGeometry args={[0.25, 0.25 + w, 12, 1,
                    side === 1 ? (edge === 1 ? Math.PI / 2 : Math.PI) : (edge === 1 ? 0 : -Math.PI / 2), Math.PI / 2]} />
                </mesh>
              </group>
            ))}
            {/* Penalty spot */}
            <mesh position={[spotX, y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={LINE_MATERIAL} renderOrder={2}>
              <circleGeometry args={[0.12, 16]} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

interface GoalProps {
  /** -1 = left goal, +1 = right goal */
  side: -1 | 1
  halfLength: number
  config: PitchConfig
}

function Goal({ side, halfLength, config }: GoalProps) {
  const { goalWidth, goalHeight, goalDepth } = config
  const frontX = side * halfLength
  const backX = frontX + side * goalDepth
  const halfGoal = goalWidth / 2

  const target = useStore(match, state => state.challenge && side === 1 && state.phase.kind === 'playing'
    ? targetFor(state.challenge.attempt) : null)
  const net = useMemo(
    () => buildNetGeometry(goalWidth, goalHeight, goalDepth),
    [goalWidth, goalHeight, goalDepth],
  )
  useEffect(() => () => net.geometry.dispose(), [net])
  const pulse = useRef(0)
  useFrame((_, delta) => {
    const { paused, phase } = match.getState()
    if (paused) return
    const scored = phase.kind === 'result' && phase.result === (side === 1 ? 'goal' : 'away')
    const points = net.geometry.getAttribute('position') as THREE.BufferAttribute
    if (!scored) {
      // Reset every vertex to its rest position once the goal result ends.
      if (pulse.current !== 0) {
        pulse.current = 0
        resetNet(net, points)
      }
      return
    }
    pulse.current += Math.min(delta, 0.05)
    animateNet(net, points, pulse.current, side, halfLength, goalDepth, halfGoal, goalHeight * 0.9)
  })

  return (
    <group name={`goal-${side}`}>
      <RigidBody type="fixed" colliders={false} name="goal-net">
        <CuboidCollider args={[0.035, goalHeight / 2, halfGoal]} position={[backX + side * 0.64, goalHeight / 2, 0]} restitution={0} restitutionCombineRule={CoefficientCombineRule.Min} />
        <CuboidCollider args={[goalDepth / 2, 0.025, halfGoal]} position={[frontX + side * goalDepth / 2, goalHeight + 0.04, 0]} />
        {[-1,1].map(edge => (
          <CuboidCollider key={edge} args={[goalDepth / 2, goalHeight / 2, 0.025]}
            position={[frontX + side * goalDepth / 2, goalHeight / 2, edge * (halfGoal + 0.04)]} />
        ))}
      </RigidBody>
      <RigidBody type="fixed" colliders={false} name="goal-frame">
        {[-halfGoal, halfGoal].map(z => (
          <CylinderCollider key={z} args={[goalHeight / 2, postRadius]} position={[frontX, goalHeight / 2, z]} />
        ))}
        <CylinderCollider args={[halfGoal, postRadius]} position={[frontX, goalHeight, 0]} rotation={[Math.PI / 2, 0, 0]} />
      </RigidBody>
      {target && <mesh position={[frontX + 0.08, 1.1, target * 1.54]} rotation={[0, -Math.PI / 2, 0]}>
        <ringGeometry args={[0.47, 0.57, 40]} />
        <meshBasicMaterial color="#ffcf43" side={THREE.DoubleSide} />
      </mesh>}
      {/* Front frame (posts + crossbar) sits on the goal line */}
      <mesh position={[frontX, goalHeight / 2, -halfGoal]} material={POST_MATERIAL} scale={[1, goalHeight, 1]} geometry={GOAL_POST_GEOMETRY} castShadow />
      <mesh position={[frontX, goalHeight / 2, halfGoal]} material={POST_MATERIAL} scale={[1, goalHeight, 1]} geometry={GOAL_POST_GEOMETRY} castShadow />
      <mesh position={[frontX, goalHeight, 0]} rotation={[Math.PI / 2, 0, 0]} material={POST_MATERIAL} scale={[1, goalWidth, 1]} geometry={GOAL_POST_GEOMETRY} castShadow />

      {/* Back/ground frame */}
      <mesh position={[backX, goalHeight * 0.45, -halfGoal]} material={POST_MATERIAL} scale={[0.7, goalHeight * 0.9, 0.7]} geometry={GOAL_POST_GEOMETRY} />
      <mesh position={[backX, goalHeight * 0.45, halfGoal]} material={POST_MATERIAL} scale={[0.7, goalHeight * 0.9, 0.7]} geometry={GOAL_POST_GEOMETRY} />
      <mesh position={[backX, goalHeight * 0.9, 0]} rotation={[Math.PI / 2, 0, 0]} material={POST_MATERIAL} scale={[0.7, goalWidth, 0.7]} geometry={GOAL_POST_GEOMETRY} />
      {/* bottom side bars */}
      <mesh position={[frontX + side * (goalDepth / 2), 0.04, -halfGoal]} rotation={[0, 0, Math.PI / 2]} material={POST_MATERIAL} scale={[0.5, goalDepth, 0.5]} geometry={GOAL_POST_GEOMETRY} />
      <mesh position={[frontX + side * (goalDepth / 2), 0.04, halfGoal]} rotation={[0, 0, Math.PI / 2]} material={POST_MATERIAL} scale={[0.5, goalDepth, 0.5]} geometry={GOAL_POST_GEOMETRY} />

      <mesh geometry={net.geometry} material={NET_MATERIAL} position={[frontX, 0, 0]} scale={[side, 1, 1]} frustumCulled={false} />
    </group>
  )
}

// Net deformation tuning: a pocket around the real ball plus a travelling ripple across the back panel.
const NET_MAX_RIPPLE = 0.42
const NET_WAVE_SPEED = 5.2
const NET_WAVE_FREQUENCY = 21
const NET_WAVE_DECAY = 3.2
const NET_WAVE_SPREAD = 0.55
const NET_POCKET_SIGMA = 0.38

function animateNet(
  net: NetMesh,
  attribute: THREE.BufferAttribute,
  elapsed: number,
  side: -1 | 1,
  halfLength: number,
  goalDepth: number,
  halfGoal: number,
  backTop: number,
) {
  const hit = gameRuntime.netImpact
  const ball = gameRuntime.ballPosition
  const hitZ = clampValue(Number.isFinite(hit.z) ? hit.z : 0, -halfGoal + 0.05, halfGoal - 0.05)
  const hitY = clampValue(Number.isFinite(hit.y) ? hit.y : backTop * 0.4, 0.05, backTop - 0.05)
  const speed = Number.isFinite(hit.speed) ? Math.max(0, hit.speed) : 0
  const delay = Number.isFinite(hit.delay) ? Math.max(0, hit.delay) : 0
  const t = Math.max(0, elapsed - delay)
  const amplitude = Math.min(NET_MAX_RIPPLE, speed * 0.05)
  const stretch = Math.max(0, side * ball.x - halfLength - goalDepth + BALL_CONFIG.radius)
  const pocket = Math.min(0.72, stretch)
  const ballZ = clampValue(Number.isFinite(ball.z) ? ball.z : 0, -halfGoal + 0.05, halfGoal - 0.05)
  const ballY = clampValue(Number.isFinite(ball.y) ? ball.y : 0.3, 0.05, backTop - 0.05)
  const positions = attribute.array as Float32Array
  const { base, zPlane, yPlane, weight, backVertexCount } = net
  const pocketFalloff = 1 / (2 * NET_POCKET_SIGMA * NET_POCKET_SIGMA)
  for (let i = 0; i < backVertexCount; i++) {
    const w = weight[i]
    const baseIndex = i * 3
    if (w <= 0) {
      positions[baseIndex] = base[baseIndex]
      positions[baseIndex + 1] = base[baseIndex + 1]
      positions[baseIndex + 2] = base[baseIndex + 2]
      continue
    }
    const z = zPlane[i]
    const y = yPlane[i]
    // Bulge: the back net wraps around the real ball while it pushes into the goal.
    let offset = 0
    if (pocket > 0) {
      const bz = z - ballZ
      const by = y - ballY
      offset += pocket * Math.exp(-(bz * bz + by * by) * pocketFalloff)
    }
    // Ripple: a wave front that spreads across the net plane from the predicted impact spot,
    // pushing the net outward and swaying it in-plane so the motion reads from the goal camera.
    let plane = 0
    let rz = 0
    let ry = 0
    if (amplitude > 0 && t > 0) {
      const hz = z - hitZ
      const hy = y - hitY
      const distance = Math.hypot(hz, hy)
      const local = t - distance / NET_WAVE_SPEED
      if (local > 0) {
        const envelope = Math.exp(-NET_WAVE_DECAY * local)
        if (envelope > 0.002) {
          const phase = local * NET_WAVE_FREQUENCY - distance * 2.1
          const falloff = Math.exp(-distance * NET_WAVE_SPREAD)
          offset += amplitude * Math.sin(phase) * envelope * falloff
          plane = amplitude * 0.36 * Math.cos(phase) * envelope * falloff
          if (distance > 0.02) {
            rz = hz / distance
            ry = hy / distance
          }
        }
      }
    }
    const clamped = Math.min(0.88, Math.max(-0.35, offset))
    positions[baseIndex] = base[baseIndex] + clamped * w
    positions[baseIndex + 1] = base[baseIndex + 1] + plane * ry * w
    positions[baseIndex + 2] = base[baseIndex + 2] + plane * rz * w
  }
  attribute.needsUpdate = true
}

function resetNet(net: NetMesh, attribute: THREE.BufferAttribute) {
  const positions = attribute.array as Float32Array
  const { base, backVertexCount } = net
  for (let i = 0; i < backVertexCount * 3; i++) positions[i] = base[i]
  attribute.needsUpdate = true
}

const clampValue = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Procedural ribbon-quad net covering back, roof and sides (local +X points outward from the goal line). */
function buildNetGeometry(width: number, height: number, depth: number): NetMesh {
  const half = width / 2
  const backTop = height * 0.9
  const stepsZ = Math.max(8, Math.min(24, Math.round(width / 0.2)))
  const stepsY = Math.max(5, Math.min(12, Math.round(backTop / 0.19)))
  const stepsX = Math.max(4, Math.round(depth / 0.25))
  const halfStrand = Math.min(0.026, Math.max(0.012, (width / stepsZ) * 0.11)) / 2

  const base: number[] = []
  const zPlane: number[] = []
  const yPlane: number[] = []
  const weight: number[] = []
  const indices: number[] = []

  // The back panel is pinned to the frame at its edges and free in the middle.
  const pin = (y: number, z: number) => Math.min(
    smooth01((half - Math.abs(z)) / 0.16),
    smooth01(y / 0.1),
    smooth01((backTop - y) / 0.1),
  )
  type Point = readonly [number, number, number]
  const quad = (p0: Point, p1: Point, p2: Point, p3: Point, deformable: boolean) => {
    const start = base.length / 3
    for (const p of [p0, p1, p2, p3]) {
      base.push(p[0], p[1], p[2])
      zPlane.push(deformable ? p[2] : 0)
      yPlane.push(deformable ? p[1] : 0)
      weight.push(deformable ? pin(p[1], p[2]) : 0)
    }
    indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3)
  }

  // Back panel: x = depth, strands along Z and Y, split at every crossing so only the pocket moves.
  for (let j = 0; j <= stepsY; j++) {
    const y = (backTop * j) / stepsY
    for (let i = 0; i < stepsZ; i++) {
      const z0 = -half + (width * i) / stepsZ
      const z1 = -half + (width * (i + 1)) / stepsZ
      quad(
        [depth, y + halfStrand, z0],
        [depth, y - halfStrand, z0],
        [depth, y + halfStrand, z1],
        [depth, y - halfStrand, z1],
        true,
      )
    }
  }
  for (let i = 0; i <= stepsZ; i++) {
    const z = -half + (width * i) / stepsZ
    for (let j = 0; j < stepsY; j++) {
      const y0 = (backTop * j) / stepsY
      const y1 = (backTop * (j + 1)) / stepsY
      quad(
        [depth, y0, z + halfStrand],
        [depth, y0, z - halfStrand],
        [depth, y1, z + halfStrand],
        [depth, y1, z - halfStrand],
        true,
      )
    }
  }
  const backVertexCount = base.length / 3

  // Roof from the front crossbar down to the back top bar; kept rigid and attached to the pinned edges.
  const slopeX = depth
  const slopeY = backTop - height
  const slopeLength = Math.hypot(slopeX, slopeY)
  const normalX = -slopeY / slopeLength
  const normalY = slopeX / slopeLength
  const roofPoint = (t: number, z: number): Point => [slopeX * t, height + slopeY * t, z]
  for (let i = 0; i <= stepsX; i++) {
    const t = i / stepsX
    for (let k = 0; k < stepsZ; k++) {
      const z0 = -half + (width * k) / stepsZ
      const z1 = -half + (width * (k + 1)) / stepsZ
      const a = roofPoint(t, z0)
      const b = roofPoint(t, z1)
      quad(
        [a[0] + normalX * halfStrand, a[1] + normalY * halfStrand, z0],
        [a[0] - normalX * halfStrand, a[1] - normalY * halfStrand, z0],
        [b[0] + normalX * halfStrand, b[1] + normalY * halfStrand, z1],
        [b[0] - normalX * halfStrand, b[1] - normalY * halfStrand, z1],
        false,
      )
    }
  }
  for (let k = 0; k <= stepsZ; k++) {
    const z = -half + (width * k) / stepsZ
    for (let i = 0; i < stepsX; i++) {
      const a = roofPoint(i / stepsX, z)
      const b = roofPoint((i + 1) / stepsX, z)
      quad(
        [a[0], a[1], z + halfStrand],
        [a[0], a[1], z - halfStrand],
        [b[0], b[1], z + halfStrand],
        [b[0], b[1], z - halfStrand],
        false,
      )
    }
  }

  // Sides at z = +-half: vertical strands and slanted strands from the front post to the back post.
  for (const zSide of [-half, half]) {
    for (let i = 0; i <= stepsX; i++) {
      const t = i / stepsX
      const x = slopeX * t
      const top = height + slopeY * t
      for (let j = 0; j < stepsY; j++) {
        const y0 = (top * j) / stepsY
        const y1 = (top * (j + 1)) / stepsY
        quad(
          [x + halfStrand, y0, zSide],
          [x - halfStrand, y0, zSide],
          [x + halfStrand, y1, zSide],
          [x - halfStrand, y1, zSide],
          false,
        )
      }
    }
    for (let j = 0; j <= stepsY; j++) {
      const f = j / stepsY
      for (let i = 0; i < stepsX; i++) {
        const t0 = i / stepsX
        const t1 = (i + 1) / stepsX
        const a: Point = [slopeX * t0, f * (height + slopeY * t0), zSide]
        const b: Point = [slopeX * t1, f * (height + slopeY * t1), zSide]
        quad(
          [a[0] + normalX * halfStrand, a[1] + normalY * halfStrand, zSide],
          [a[0] - normalX * halfStrand, a[1] - normalY * halfStrand, zSide],
          [b[0] + normalX * halfStrand, b[1] + normalY * halfStrand, zSide],
          [b[0] - normalX * halfStrand, b[1] - normalY * halfStrand, zSide],
          false,
        )
      }
    }
  }

  const baseArray = new Float32Array(base)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(baseArray.slice(), 3))
  geometry.setIndex(indices)
  return {
    geometry,
    base: baseArray,
    backVertexCount,
    zPlane: new Float32Array(zPlane.slice(0, backVertexCount)),
    yPlane: new Float32Array(yPlane.slice(0, backVertexCount)),
    weight: new Float32Array(weight.slice(0, backVertexCount)),
  }
}
