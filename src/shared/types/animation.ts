/** Gameplay animation request names. Phase 1 adds the full locomotion set while preserving legacy names. */
export type PlayerAnimation =
  | 'idle' | 'athleticReady'
  | 'walk' | 'jog' | 'run' | 'sprint'
  | 'accelerate' | 'decelerate' | 'stop'
  | 'turnLeft90' | 'turnRight90' | 'turn180'
  | 'strafeLeft' | 'strafeRight' | 'backpedal'
  | 'kick' | 'pass' | 'tackle' | 'fall' | 'celebrate'
export interface PlayerAnimationState { current: PlayerAnimation }
/** Per-frame motion values shared through refs (never React state) from player/entity controllers. */
export interface PlayerMotionSample {
  speed: number
  /** Local movement direction relative to facing: +right (character's +X) / +forward (+Z). */
  localRight: number
  localForward: number
  /** Ground-speed acceleration in m/s². */
  acceleration: number
  /** Facing angular velocity in rad/s (+ = turning toward character's right). */
  turnRate: number
}
/**
 * Render-only snapshot of an avatar's live playback. `Squad.swap` carries it across a control
 * handoff so the human's rebuilt model continues the receiver's clip and stride phase seamlessly.
 */
export interface PlayerPlaybackSnapshot {
  clip: string | null
  time: number
  duration: number
  timeScale: number
  loop: boolean
}
