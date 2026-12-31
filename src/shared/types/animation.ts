/** Gameplay animation request names. Phase 1 adds the full locomotion set while preserving legacy names. */
export type PlayerAnimation =
  | 'idle' | 'athleticReady'
  | 'walk' | 'jog' | 'run' | 'sprint'
  | 'accelerate' | 'decelerate' | 'stop'
  | 'turnLeft90' | 'turnRight90' | 'turn180'
  | 'strafeLeft' | 'strafeRight' | 'backpedal'
  | 'kick' | 'pass' | 'tackle' | 'fall' | 'celebrate'
export interface PlayerAnimationState { current: PlayerAnimation }
