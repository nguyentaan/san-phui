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

/** Times are seconds from the key press. A miss costs the whole tackle animation. */
export const TACKLE_CONFIG = {
  slideSpeed: 10,
  slideTime: 0.5,
  winUntil: 0.35,
  followThrough: 0.3,
  reach: 1.1,
  /** Cosine of the widest angle between the slide and the ball. */
  cone: 0.35,
  ballSpeed: 6,
  /** Opponents this close to the ball cannot win it back for `stun` seconds. */
  stunRadius: 1.6,
  stun: 0.8,
} as const

export const CAMERA_CONFIG = {
  // Translate parallel to the pitch to preserve screen-relative WASD.
  mode: 'ball-sideline',
  position: { x: 0, y: 9, z: 17 },
  target: { x: 0, y: 0.48, z: 0 },
  fov: 44,
  near: 0.1,
  far: 200,
  followLerp: 14,
  heightFollow: 0.22,
  // Optical zoom ratios and time constants for the broadcast camera.
  closeZoom: 1.10,
  shotZoom: 0.83,
  passZoom: 0.88,
  longPassDistance: 3.5,
  zoomRate: 0.39,
  maxPanSpeed: 29,
} as const

export const DEFAULT_PITCH: PitchConfig = {
  length: 28,
  width: 18,
  goalWidth: 4.4,
  goalHeight: 2.1,
  goalDepth: 1.5,
  lineWidth: 0.1,
}
