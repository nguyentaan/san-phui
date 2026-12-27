import { CylinderCollider, RigidBody } from '@react-three/rapier'
import { useMemo } from 'react'
import * as THREE from 'three'
import { PALETTE } from '../../shared/constants/palette'
import type { PitchConfig } from '../../shared/types/game'
import { getFieldBounds } from '../core/FieldBounds'

const TURF_A = new THREE.MeshStandardMaterial({ color: PALETTE.pitchGreen, roughness: 0.96 })
const TURF_B = new THREE.MeshStandardMaterial({ color: PALETTE.turfStripe, roughness: 0.96 })
const APRON = new THREE.MeshStandardMaterial({ color: '#3D7A52', roughness: 1 })
const CONCRETE_RUNOFF = new THREE.MeshStandardMaterial({ color: '#8C8A84', roughness: 0.95 })
const LINE_MATERIAL = new THREE.MeshBasicMaterial({ color: PALETTE.lineWhite })
const POST_MATERIAL = new THREE.MeshStandardMaterial({ color: '#F3F5F6', roughness: 0.35, metalness: 0.2 })
const NET_MATERIAL = new THREE.LineBasicMaterial({ color: '#DCE8EC', transparent: true, opacity: 0.38 })

const postRadius = 0.06
const GOAL_POST_GEOMETRY = new THREE.CylinderGeometry(postRadius, postRadius, 1, 10)

interface PitchProps {
  config: PitchConfig
}

/** 5-a-side artificial turf pitch with coherent futsal-style markings. */
export function Pitch({ config }: PitchProps) {
  const { halfLength, halfWidth } = getFieldBounds(config)
  const stripeCount = 10
  const stripeLength = (halfLength * 2) / stripeCount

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

      {/* Alternating turf stripes (mowed direction) */}
      {Array.from({ length: stripeCount }, (_, i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[-halfLength + stripeLength * (i + 0.5), 0, 0]}
          material={i % 2 === 0 ? TURF_A : TURF_B}
          receiveShadow
        >
          <planeGeometry args={[stripeLength + 0.01, halfWidth * 2]} />
        </mesh>
      ))}

      {/* Subtle worn patches (kept minimal, outside center action) */}
      <WornPatch position={[-halfLength * 0.45, 0.002, halfWidth * 0.35]} size={[2.2, 1.4]} />
      <WornPatch position={[halfLength * 0.5, 0.002, -halfWidth * 0.3]} size={[1.8, 1.2]} />
      <WornPatch position={[0, 0.002, -halfWidth * 0.55]} size={[1.4, 0.9]} />

      <FieldLines halfLength={halfLength} halfWidth={halfWidth} lineWidth={config.lineWidth} />
      <Goal side={-1} halfLength={halfLength} config={config} />
      <Goal side={1} halfLength={halfLength} config={config} />
    </group>
  )
}

function WornPatch({ position, size }: { position: [number, number, number]; size: [number, number] }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={position}>
      <planeGeometry args={size} />
      <meshStandardMaterial color="#2A7D52" roughness={1} transparent opacity={0.35} />
    </mesh>
  )
}

interface FieldLinesProps {
  halfLength: number
  halfWidth: number
  lineWidth: number
}

function FieldLines({ halfLength, halfWidth, lineWidth }: FieldLinesProps) {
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

  // 5-a-side (futsal-style) proportions, sized for this pitch.
  const penaltyDepth = 4.6
  const penaltyHalfWidth = 4.8 // total width 9.6
  const goalAreaDepth = 1.9
  const goalAreaHalfWidth = 2.8 // total width 5.6
  const centerCircleR = 2.2
  const penaltySpotDist = 5.8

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

      {/* Penalty areas, goal areas, penalty spots (symmetric) */}
      {([-1, 1] as const).map((side) => {
        const goalX = side * halfLength
        const inward = -side // direction from goal line toward pitch center

        // Penalty area: 3 segments (top, bottom, front). Back is the goal line.
        const pFrontX = goalX + inward * penaltyDepth
        const pTopZ = -penaltyHalfWidth
        const pBotZ = penaltyHalfWidth
        // side lines run from goal line inward to front line
        const pSideCx = goalX + inward * (penaltyDepth / 2)
        // Goal area
        const gFrontX = goalX + inward * goalAreaDepth
        const gTopZ = -goalAreaHalfWidth
        const gBotZ = goalAreaHalfWidth
        const gSideCx = goalX + inward * (goalAreaDepth / 2)

        const spotX = goalX + inward * penaltySpotDist

        return (
          <group key={side} name={`markings-${side}`}>
            {/* Penalty area */}
            {seg(pSideCx, pTopZ, penaltyDepth, w, `p-top-${side}`)}
            {seg(pSideCx, pBotZ, penaltyDepth, w, `p-bot-${side}`)}
            {seg(pFrontX, 0, w, penaltyHalfWidth * 2 + w, `p-front-${side}`)}

            {/* Goal area */}
            {seg(gSideCx, gTopZ, goalAreaDepth, w, `g-top-${side}`)}
            {seg(gSideCx, gBotZ, goalAreaDepth, w, `g-bot-${side}`)}
            {seg(gFrontX, 0, w, goalAreaHalfWidth * 2 + w, `g-front-${side}`)}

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

  const netGeometry = useMemo(
    () => buildNetGeometry(goalWidth, goalHeight, goalDepth),
    [goalWidth, goalHeight, goalDepth],
  )

  return (
    <group name={`goal-${side}`}>
      <RigidBody type="fixed" colliders={false}>
        {[-halfGoal, halfGoal].map(z => (
          <CylinderCollider key={z} args={[goalHeight / 2, postRadius]} position={[frontX, goalHeight / 2, z]} />
        ))}
        <CylinderCollider args={[halfGoal, postRadius]} position={[frontX, goalHeight, 0]} rotation={[Math.PI / 2, 0, 0]} />
      </RigidBody>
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

      <lineSegments geometry={netGeometry} material={NET_MATERIAL} position={[frontX, 0, 0]} scale={[side, 1, 1]} />
    </group>
  )
}

/** Wireframe net covering back, roof and sides (local +X points outward from goal line). */
function buildNetGeometry(width: number, height: number, depth: number): THREE.BufferGeometry {
  const points: number[] = []
  const push = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => {
    points.push(x1, y1, z1, x2, y2, z2)
  }
  const half = width / 2
  const backTop = height * 0.9
  const stepsZ = 10
  const stepsY = 6
  const stepsX = 4

  // Back panel
  for (let i = 0; i <= stepsZ; i++) {
    const z = -half + (width * i) / stepsZ
    push(depth, 0, z, depth, backTop, z)
  }
  for (let j = 0; j <= stepsY; j++) {
    const y = (backTop * j) / stepsY
    push(depth, y, -half, depth, y, half)
  }
  // Roof
  for (let i = 0; i <= stepsZ; i++) {
    const z = -half + (width * i) / stepsZ
    push(0, height, z, depth, backTop, z)
  }
  for (let i = 0; i <= stepsX; i++) {
    const t = i / stepsX
    const x = depth * t
    const y = height - (height - backTop) * t
    push(x, y, -half, x, y, half)
  }
  // Sides
  for (const z of [-half, half]) {
    for (let i = 0; i <= stepsX; i++) {
      const t = i / stepsX
      const x = depth * t
      const y = height - (height - backTop) * t
      push(x, 0, z, x, y, z)
    }
    for (let j = 0; j <= stepsY; j++) {
      const t = j / stepsY
      push(0, height * t, z, depth, backTop * t, z)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  return geometry
}
