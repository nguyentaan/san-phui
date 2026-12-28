/** Visual scale is independent of the controller capsule; change capsule config separately if needed. */
export const PLAYER_ASSET_CONFIG = { scale: 1 } as const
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
  passSpeed: 12,
} as const
