import { useEffect, useRef } from 'react'
import { PerspectiveCamera } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CAMERA_CONFIG, DEFAULT_PITCH, pitchFor } from '../core/GameConfig'
import { getFieldBounds } from '../core/FieldBounds'
import { gameRuntime } from '../core/GameRuntime'

import { celebrationDuration, celebrationElapsed, match } from '../systems/Match'
import { BroadcastMotion, fitZoom } from './BroadcastMotion'
import { GoalCamera, impactPoint, type GoalCameraPose, type GoalCameraScene } from './GoalCamera'

/** Seconds to ease back to the broadcast camera when a goal result is cut short (R/reset). */
const EARLY_RETURN = 0.22

/** Metres: how far the close-up stands, its height and the height it looks at. Slightly low. */
const CLOSE_UP = { distance: 1.95, height: 0.8, look: 1.16 }

export function SidelineCamera() {
  const cameraRef = useRef<THREE.PerspectiveCamera>(null)
  const motion = useRef(new BroadcastMotion())
  const goal = useRef(new GoalCamera())
  const reduced = useRef(false)
  const lastPose = useRef<GoalCameraPose | null>(null)
  const recovering = useRef(0)
  const focusPoint = useRef(new THREE.Vector3())

  // Follow reduced-motion changes live instead of caching the initial preference.
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => { reduced.current = query.matches }
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useFrame((_, delta) => {
    const camera = cameraRef.current
    if (!camera || match.getState().paused) return

    // The close-up of a special shot. The broadcast motion rests, so the cut back is exact.
    if (match.getState().special) {
      const { playerPosition: p, playerFacing: facing } = gameRuntime
      // In front and three quarters round, on the side towards the middle of the pitch, so no fence is in the way.
      const turn = Math.sin(facing) * (p.z > 0 ? 1 : -1) > 0 ? 0.6 : -0.6
      camera.position.set(p.x + Math.sin(facing + turn) * CLOSE_UP.distance, CLOSE_UP.height, p.z + Math.cos(facing + turn) * CLOSE_UP.distance)
      camera.lookAt(p.x, CLOSE_UP.look, p.z)
      if (camera.zoom !== 1) {
        camera.zoom = 1
        camera.updateProjectionMatrix()
      }
      return
    }

    const state = match.getState()
    const challenge = !!state.challenge
    motion.current.update(gameRuntime, delta, challenge)
    const { target } = motion.current
    // Applied after smoothing, so a rotated phone is right on the next frame.
    const broadcastZoom = Math.min(motion.current.zoom, fitZoom(camera.aspect, challenge ? CAMERA_CONFIG.challengeHalfWidth : CAMERA_CONFIG.matchHalfWidth))
    let px = target.x, py = CAMERA_CONFIG.position.y + target.y - CAMERA_CONFIG.target.y, pz = CAMERA_CONFIG.position.z + target.z
    let tx = target.x, ty = target.y, tz = target.z
    let zoom = broadcastZoom
    let fov: number = CAMERA_CONFIG.fov

    const phase = state.phase
    const goalActive = !reduced.current && state.size > 0 && phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away')
    let scene: GoalCameraScene | null = null
    let applied: GoalCameraPose | null = null
    const applyPose = (pose: GoalCameraPose, weight: number) => {
      px = THREE.MathUtils.lerp(px, pose.position.x, weight)
      py = THREE.MathUtils.lerp(py, pose.position.y, weight)
      pz = THREE.MathUtils.lerp(pz, pose.position.z, weight)
      tx = THREE.MathUtils.lerp(tx, pose.target.x, weight)
      ty = THREE.MathUtils.lerp(ty, pose.target.y, weight)
      tz = THREE.MathUtils.lerp(tz, pose.target.z, weight)
      zoom = THREE.MathUtils.lerp(broadcastZoom, pose.zoom, weight)
      fov = pose.fov
    }

    if (goalActive) {
      const pitch = pitchFor(DEFAULT_PITCH, state.size)
      const bounds = getFieldBounds(pitch)
      scene = {
        elapsed: celebrationElapsed(),
        duration: celebrationDuration(),
        goalSide: phase.result === 'goal' ? 1 : -1,
        scorer: state.scorer,
        controlledNumber: state.number,
        playerPosition: { x: gameRuntime.playerPosition.x, z: gameRuntime.playerPosition.z },
        fieldPlayers: gameRuntime.fieldPlayers,
        keepers: [
          { team: 1, x: gameRuntime.homeKeeperPosition.x, z: gameRuntime.homeKeeperPosition.z },
          { team: -1, x: gameRuntime.keeperPosition.x, z: gameRuntime.keeperPosition.z },
        ],
        ballPosition: { x: gameRuntime.ballPosition.x, y: gameRuntime.ballPosition.y, z: gameRuntime.ballPosition.z },
        netImpact: gameRuntime.netImpact,
        pitch: {
          halfLength: bounds.halfLength, halfWidth: bounds.halfWidth,
          goalWidth: pitch.goalWidth, goalHeight: pitch.goalHeight, goalDepth: pitch.goalDepth,
        },
        reducedMotion: false,
      }
      const pose = goal.current.sample(scene)
      if (pose.active) {
        lastPose.current = pose
        recovering.current = Math.max(0, 1 - pose.blend)
        if (pose.blend < 1) {
          applied = pose
          applyPose(pose, 1 - pose.blend)
        }
      } else {
        lastPose.current = null
        recovering.current = 0
      }
    }
    if (!applied) {
      const last = lastPose.current
      if (!reduced.current && last && recovering.current > 0.001) {
        // Ease back to broadcast when the result was cut short (early reset) instead of snapping.
        recovering.current = Math.max(0, recovering.current - Math.min(delta, 0.05) / EARLY_RETURN)
        if (recovering.current <= 0.001) {
          lastPose.current = null
          recovering.current = 0
        } else {
          applyPose(last, recovering.current)
          if (!goalActive) applied = last
        }
      } else {
        lastPose.current = null
        recovering.current = 0
      }
    }

    const fovChanged = Math.abs(camera.fov - fov) > 0.0001
    if (fovChanged || Math.abs(camera.zoom - zoom) > 0.0001) {
      if (fovChanged) camera.fov = fov
      camera.zoom = zoom
      camera.updateProjectionMatrix()
    }
    // Move vertically with the filtered target to keep pitch and horizon steady.
    camera.position.set(px, py, pz)
    camera.lookAt(tx, ty, tz)
    if (scene && applied && !reduced.current) {
      // Project the real ball/impact point so the overlay speed lines converge on it.
      const point = impactPoint(scene)
      focusPoint.current.set(point.x, point.y, point.z)
      camera.updateMatrixWorld()
      focusPoint.current.project(camera)
      if (Number.isFinite(focusPoint.current.x) && Number.isFinite(focusPoint.current.y)) {
        gameRuntime.goalFocusX = THREE.MathUtils.clamp((focusPoint.current.x * 0.5 + 0.5) * 100, 4, 96)
        gameRuntime.goalFocusY = THREE.MathUtils.clamp((1 - (focusPoint.current.y * 0.5 + 0.5)) * 100, 4, 96)
      }
    } else if (!goalActive) {
      gameRuntime.goalFocusX = 50
      gameRuntime.goalFocusY = 42
    }
  })

  return (
    <PerspectiveCamera
      ref={cameraRef}
      makeDefault
      position={[CAMERA_CONFIG.position.x, CAMERA_CONFIG.position.y, CAMERA_CONFIG.position.z]}
      fov={CAMERA_CONFIG.fov}
      near={CAMERA_CONFIG.near}
      far={CAMERA_CONFIG.far}
    />
  )
}
