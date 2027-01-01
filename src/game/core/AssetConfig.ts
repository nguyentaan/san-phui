/** Visual scale is independent of the controller capsule; change capsule config separately if needed. */
export const PLAYER_ASSET_CONFIG = { scale: 1 } as const
/** Render-only shoulder-girdle motion; keeper offsets are applied after sampling physical proxies. */
export const PLAYER_POSE_CONFIG = {
  clavicle: {
    locomotion: [0.025, -0.018],
    action: [0.055, -0.04],
    damping: 12,
    keeper: { readyRoll: 0.014, prepTwist: 0.018, reachTwist: 0.025, followTwist: 0.012, prepRoll: 0.022, reachRoll: 0.028 },
  },
  upperArmTwist: {
    weight: 0.26,
    locomotion: [0.035, -0.028],
    action: [0.065, -0.045],
  },
} as const
export const BALL_CONFIG = {
  radius: 0.17,
  mass: 0.43,
  friction: 0.65,
  restitution: 0.52,
  linearDamping: 0.18,
  angularDamping: 0.28,
  touchReach: 1.05,
  touchInterval: 0.095,
  kickSpeed: 18,
} as const
