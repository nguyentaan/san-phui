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
const NET_MATERIAL = new THREE.LineBasicMaterial({ color: '#DCE8EC', transparent: true, opacity: 0.38 })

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
  const net = useRef<THREE.LineSegments>(null)
  const pulse = useRef(0)
  useFrame((_, delta) => {
    const { paused, phase } = match.getState()
    if (!net.current || paused) return
    const scored = phase.kind === 'result' && phase.result === (side === 1 ? 'goal' : 'away')
    if (!scored && pulse.current === 0) return
    pulse.current = scored ? pulse.current + Math.min(delta, 0.05) : 0
    const t = Math.max(0, pulse.current - 0.05)
    net.current.scale.x = side * (1 + Math.sin(t * 21) * Math.exp(-6 * t) * 0.22)
  })
  const netGeometry = useMemo(
    () => buildNetGeometry(goalWidth, goalHeight, goalDepth),
    [goalWidth, goalHeight, goalDepth],
  )

  return (
    <group name={`goal-${side}`}>
      <RigidBody type="fixed" colliders={false} name="goal-frame">
        <CuboidCollider args={[0.035, goalHeight / 2, halfGoal]} position={[backX, goalHeight / 2, 0]} restitution={0} restitutionCombineRule={CoefficientCombineRule.Min} />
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

      <lineSegments ref={net} geometry={netGeometry} material={NET_MATERIAL} position={[frontX, 0, 0]} scale={[side, 1, 1]} />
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
