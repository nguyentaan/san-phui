import type { PitchConfig } from '../../shared/types/game'

/** Gameplay tuning shared by movement, camera and physics systems. */
export const PLAYER_CONFIG = {
  radius: 0.42,
  height: 1.32,
  walkSpeed: 6.4,
  sprintSpeed: 9.2,
  acceleration: 44,
  deceleration: 58,
  rotationLerp: 14,
} as const

export const CAMERA_CONFIG = {
  /**
   * Fixed TV-broadcast sideline camera.
   * Positioned outside the +Z long sideline, looking across the pitch toward -Z.
   * Pitch plane is XZ (length = X goal-to-goal, width = Z sideline-to-sideline).
   * Tune without touching scene code.
   */
  mode: 'fixed-sideline' as const,
  /**
   * Camera position (metres). Angle above pitch:
   *   atan2(position.y - target.y, position.z - target.z) ≈ 23° (TV broadcast feel).
   */
  position: { x: 0, y: 12, z: 26 },
  /** Look-at point (metres). */
  target: { x: 0, y: 1.0, z: 0 },
  /** Perspective vertical FOV (degrees). */
  fov: 48,
  near: 0.1,
  far: 200,
  /**
   * Gentle follow (0 = fully fixed, 1 = lock to player). Small values keep framing stable.
   */
  followStrengthX: 0.12,
  followStrengthZ: 0.06,
  followLerp: 2.5,
} as const

export const DEFAULT_PITCH: PitchConfig = {
  length: 28,
  width: 18,
  goalWidth: 4.4,
  goalHeight: 2.1,
  goalDepth: 1.5,
  lineWidth: 0.1,
}
