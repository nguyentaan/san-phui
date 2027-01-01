import { gameRuntime } from '../core/GameRuntime'
import { useStore } from 'zustand'
import { match, targetFor } from '../systems/Match'
import { useFrame } from '@react-three/fiber'
import { CoefficientCombineRule, CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createDapples, createTurf, createMarketTurf } from './environment/Turf'
import { Baked } from './environment/Baked'
import { toon } from './toon'
import { PALETTE } from '../../shared/constants/palette'
import type { PitchConfig } from '../../shared/types/game'
import { DEFAULT_PITCH } from '../core/GameConfig'
import { CENTER_RADIUS, PENALTY_RADIUS, getFieldBounds } from '../core/FieldBounds'
import { buildNetMesh, deformNetMesh, resetNetMesh, type NetMesh } from './netMotion'

const APRON = toon({ color: '#5FA83C' })
const MARKET_APRON = toon({ color: '#287B63' })
const MARKET_RUNOFF = toon({ color: '#B77B62' })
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

interface PitchNet {
  mesh: NetMesh
  geometry: THREE.BufferGeometry
}

const postRadius = 0.06
const GOAL_POST_GEOMETRY = new THREE.CylinderGeometry(postRadius, postRadius, 1, 10)

interface PitchProps {
  config: PitchConfig
  street?: boolean
}

/** 5-a-side artificial turf pitch with coherent futsal-style markings. */
export function Pitch({ config, street = false }: PitchProps) {
  const { halfLength, halfWidth } = getFieldBounds(config)
  const ground = useMemo(() => createGround(halfLength, halfWidth, street), [halfLength, halfWidth, street])
  useEffect(() => () => ground.dispose(), [ground])
  // The leaf shade moves a few centimetres, as if a breeze were in the crowns.
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  useFrame(({ clock }) => {
    if (!still) ground.sway.set(Math.sin(clock.elapsedTime * 0.8) * 0.004, Math.sin(clock.elapsedTime * 0.53) * 0.003)
  })

  return (
    <group name="pitch">
      {/* Concrete runoff around the turf (typical VN mini-pitch) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} material={street ? MARKET_RUNOFF : CONCRETE_RUNOFF} receiveShadow>
        <planeGeometry args={[config.length + 3.2, config.width + 3.2]} />
      </mesh>
      {/* Green apron just outside lines */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.015, 0]} material={street ? MARKET_APRON : APRON} receiveShadow>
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
function createGround(halfLength: number, halfWidth: number, street: boolean) {
  const turf = street ? createMarketTurf() : createTurf(halfLength, halfWidth)
  if (street) {
    const material = toon({map:turf})
    return {material, sway:new THREE.Vector2(), dispose:()=>{turf.dispose();material.dispose()}}
  }
  const dapples = createDapples(halfLength, halfWidth)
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
  const net = useMemo<PitchNet>(() => {
    const mesh = buildNetMesh(goalWidth, goalHeight, goalDepth)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(mesh.base.slice(), 3))
    geometry.setIndex(mesh.indices)
    return { mesh, geometry }
  }, [goalWidth, goalHeight, goalDepth])
  useEffect(() => () => net.geometry.dispose(), [net])
  const pulse = useRef(0)
  useFrame((_, delta) => {
    const { paused, phase } = match.getState()
    if (paused) return
    const scored = phase.kind === 'result' && phase.result === (side === 1 ? 'goal' : 'away')
    const points = net.geometry.getAttribute('position') as THREE.BufferAttribute
    const positions = points.array as Float32Array
    if (!scored) {
      // Reset every back-panel vertex to its rest position once the goal result ends.
      if (pulse.current !== 0) {
        pulse.current = 0
        resetNetMesh(net.mesh, positions)
        points.needsUpdate = true
      }
      return
    }
    pulse.current += Math.min(delta, 0.05)
    deformNetMesh(net.mesh, positions, {
      elapsed: pulse.current,
      side,
      halfLength,
      goalDepth,
      halfGoal,
      backTop: goalHeight * 0.9,
      ball: gameRuntime.ballPosition,
      impact: gameRuntime.netImpact,
    })
    points.needsUpdate = true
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


