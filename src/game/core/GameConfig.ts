import type { PitchConfig } from '../../shared/types/game'

/** Gameplay tuning shared by movement, camera and physics systems. */
export const PLAYER_CONFIG = {
  radius: 0.42,
  height: 1.32,
  walkSpeed: 6.4,
  sprintSpeed: 9.2,
  acceleration: 39,
  deceleration: 58,
  rotationLerp: 16,
} as const

/** Seconds a high pass takes to come down on the teammate it is meant for at the reference distance. */
export const LOB_FLIGHT = 1.06

/**
 * Open-play passing and receiving tuning.
 * Ground passes speed up with the charge hold; lofted passes scale their flight time with distance
 * so short chips are snappy and long lobs drop on the runner instead of floating or landing short.
 */
export const PASS_CONFIG = {
  /** Hold time (seconds) for a full-power open-play pass; shots keep the 0.95 s charge. */
  chargeTime: 0.6,
  /** Ground pass speed (m/s) at zero and full charge (was 9.36..15.36). */
  minSpeed: 10.4,
  maxSpeed: 16.4,
  /** Teammates closer than `minDistance` or further than `maxDistance` (m) are not selected (was 15). */
  minDistance: 1.4,
  maxDistance: 19,
  /** Seconds a receiver keeps running for the pass after the strike (normal / through ball; was 1.45 / 2.15). */
  receiveTime: 1.8,
  throughReceiveTime: 2.5,
  /** Lead a moving teammate by this many seconds of their current velocity (normal ground pass). */
  leadTime: 0.26,
  maxLead: 2.0,
  /** Lofted pass arc: flight time at `referenceDistance` grows by `flightPerMetre` per metre. */
  loft: {
    referenceDistance: 8,
    flightPerMetre: 0.015,
    minFlight: 0.9,
    maxFlight: 1.3,
    /** Share of the flight time used to lead a moving receiver, capped in metres. */
    leadShare: 0.6,
    maxLead: 3.2,
  },
  /** Human first-touch control of a struck red pass (`strikeKind === 'pass'`, `strikeTeam === 1`). */
  trapReach: 1.18,
  trapSpeed: 17,
  trapLift: 5.5,
  /** Speed cap (m/s) of the cushioning first touch so a fast pass does not overrun the player. */
  softTouchSpeed: 9.5,
  /** Red AI receiver: collection radius (m) and trap speed cap (m/s) for the faster passes. */
  receiveRadius: 0.91,
  receiveSpeed: 18,
} as const

/**
 * Human throw-in and corner takers stand inside the pitch beside the ball (never clamped across
 * its launch line), and launch with the taker's body temporarily unable to deflect the ball.
 */
export const SET_PIECE_CONFIG = {
  /** Metres along the touchline on the own-goal side of the ball for a throw-in taker. */
  lineAlong: 0.95,
  /** Metres inside the touchline for a throw-in taker. */
  lineInset: 0.45,
  /** Fallback distance along the touchline when the own-goal side is at the goal line. */
  lineFallback: 1.55,
  /** Metres inside the goal line for a corner taker. */
  cornerAlong: 1.55,
  /** Metres inside the touchline for a corner taker. */
  cornerInset: 0.45,
  /** Ball-to-restart-spot radius while the taker's collider and launch touch guard are off. */
  shieldRadius: 3,
} as const

/** Foot contact times (seconds from the key press) shared by ball striking and the outfield kick/pass clips. */
export const STRIKE_CONTACT = { kick: 0.25, pass: 0.19 } as const

/**
 * Charge fraction of the 0.95 s shot hold (65%) from which a charged shot counts as a power shot.
 * Shared by `BallControlSystem.strikeBall` (`powerShot`) and the live mocap `Power_Kick_Shot`
 * animation selection, so the visual switch and the gameplay flag use the same boundary.
 */
export const POWER_SHOT_THRESHOLD = 0.65

/**
 * Human-controlled goalkeeper carrying the ball during a keeper restart.
 * Local depth is measured from the keeper's own goal line; margins keep the
 * keeper inside the penalty arc (same 6 m arc around the posts as `inArea`)
 * and in front of the goal line.
 */
export const KEEPER_CARRY_CONFIG = {
  speed: 3.6,
  acceleration: 18,
  stopAcceleration: 30,
  goalMargin: 0.75,
  /** Body margin kept inside the penalty arc radius. */
  areaMargin: 0.55,
  /** Ball offset in front of the glove midpoint for the human-controlled red carry. */
  holdOffset: 0.01,
  windupOffset: 0.36,
  /** Exponential tracking rates that keep the held ball attached at carry speed. */
  holdFollow: 120,
  windupFollow: 120,
  /** Blue AI keeper keeps its original hold release placement and smoothing. */
  aiHoldOffset: 0.09,
  aiWindupOffset: 0.36,
  aiHoldFollow: 23,
  aiWindupFollow: 58,
} as const

/**
 * Near-ball switching assist: while the human is off the ball in open play, control moves to the
 * red teammate best placed to collect a loose or nearby ball. Tuned to help without taking over.
 */
export const SWITCH_ASSIST_CONFIG = {
  /** Maximum horizontal distance (m) from the ball to the target teammate. */
  radius: 6.5,
  /** The teammate must be at least this much closer to the ball than the human before control moves. */
  hysteresis: 1.2,
  /** Seconds the same teammate must remain the best choice before the automatic switch fires. */
  dwell: 0.15,
  /** Seconds of open-play game time after any switch (manual or automatic) before the assist may switch again.
   * Ticks only while the phase is `playing` and the match is not paused (not during dead-ball restarts). */
  cooldown: 1.5,
  /** Metres subtracted from a red pass receiver's distance score, so a pass in flight targets the receiver. */
  receiverBonus: 1.5,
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
  /** No bot can take the ball for `stun` seconds. Opponents this close also stand still. */
  stunRadius: 1.6,
  stun: 0.8,
} as const

export type Difficulty = 'easy' | 'normal' | 'hard'

export interface BlueSkill {
  /** Running speed towards the ball, and into position without it. */
  chase: number
  support: number
  /** Seconds ahead blue reads the ball, so it cuts off a runner instead of following. */
  anticipate: number
  /** Whether a second blue player closes down the ball. */
  doublePress: boolean
  /** How close blue must get to take the ball off the human. */
  steal: number
  shotRange: number
  shotSpeed: number
  /** Metres a shot can miss its target by. */
  shotError: number
  /** Speed of each dribbling touch. */
  carry: number
  /** Metres ahead of a running teammate that blue passes. */
  passLead: number
  /** Multiplies the keeper's reach and footwork. */
  keeper: number
}

/** Blue only, so red teammates and the red keeper play the same at every level. */
export const DIFFICULTY_CONFIG: Record<Difficulty, BlueSkill> = {
  easy: { chase: 5.8, support: 4, anticipate: 0.2, doublePress: false, steal: 0.6, shotRange: 9, shotSpeed: 15.5, shotError: 0.9, carry: 5, passLead: 0, keeper: 0.8 },
  normal: { chase: 6.8, support: 4.8, anticipate: 0.35, doublePress: false, steal: 0.75, shotRange: 9.5, shotSpeed: 18, shotError: 0.4, carry: 5.2, passLead: 1, keeper: 1.05 },
  hard: { chase: 7.4, support: 5.2, anticipate: 0.4, doublePress: true, steal: 0.85, shotRange: 10, shotSpeed: 19, shotError: 0.35, carry: 6.4, passLead: 1.5, keeper: 1.25 },
}

/** Changes to a level for one team size. The keeper is not here: `keeperSkill` in Match.ts owns it. */
export const SIZE_CONFIG: Partial<Record<number, Partial<Record<Difficulty, Partial<Omit<BlueSkill, 'keeper'>>>>>> = {
  // Two pressers leave a small team nobody to mark the pass.
  3: { hard: { doublePress: false } },
  4: { hard: { doublePress: false } },
  // normal: accurate movement made Vừa much harder to win; a slightly slower chase gives that back.
  5: { normal: { chase: 6.3 }, hard: { doublePress: false, carry: 7 } },
}

/** The special shot. `shot` to `perSecond` fill the gauge of 100; `perSecond` counts red's time on the ball. */
export const SPECIAL_CONFIG = {
  shot: 6, tackle: 12, goal: 10, conceded: 15, perSecond: 0.6,
  /** Length of the close-up. */
  seconds: 0.95,
  /** Into a corner: times the hardest normal shot, and the height in metres it is aimed to cross the line at.
   * Slower than this, the hard keeper reaches a corner from 16 m. */
  corner: { speed: 1.45, height: 1.5 },
  /** 1v1, where the shot follows the player's facing: under the bar of the small goal. */
  facing: { speed: 1.45, height: 0.6 },
} as const

/** The keeper starts at `keeperStart`, below `normal` so the taller body lets as many shots in as before,
 * and gains `keeperStep` with each bonus shot. At `keeperMax`, shots at 76 to 82% power still score. */
export const CHALLENGE_CONFIG = { keeperStart: 0.94, keeperStep: 0.1, keeperMax: 1.8 } as const

export const CAMERA_CONFIG = {
  // Translate parallel to the pitch to preserve screen-relative arrow keys.
  mode: 'ball-sideline',
  position: { x: 0, y: 5.4, z: 15.8 },
  target: { x: 0, y: 1.5, z: 0 },
  fov: 42,
  near: 0.1,
  far: 200,
  /** Furthest the camera follows towards the near touchline: a ball there stays above the radar and key help. */
  nearFollowLimit: 5.5,
  /** The same towards the far side, as a negative z: any further and near players stand against the lens. */
  farFollowLimit: -3,
  /** Furthest it follows towards either goal line in matches, so the yard behind does not fill half the picture. */
  sideFollowLimit: 16.5,
  followLerp: 14,
  heightFollow: 0.22,
  // Optical zoom ratios and time constants for the broadcast camera.
  closeZoom: 1.10,
  shotZoom: 0.83,
  passZoom: 0.88,
  longPassDistance: 3.5,
  /** Metres that must fit each side of the target in the challenge, from the player to the near post. */
  challengeHalfWidth: 7,
  /** The same for matches, where the camera follows the ball. */
  matchHalfWidth: 5.5,
  /** The drawn ball is enlarged until it is this many CSS pixels across, at most `maxBallScale` times. Drawing only. */
  minBallPixels: 12,
  maxBallScale: 1.6,
  zoomRate: 0.39,
  maxPanSpeed: 29,
} as const

export const DEFAULT_PITCH: PitchConfig = {
  length: 40,
  width: 22,
  goalWidth: 4.4,
  goalHeight: 2.1,
  goalDepth: 1.5,
  lineWidth: 0.1,
}

/**
 * Team AI formation depths, lanes and decision ranges were tuned on the original 28x18 m pitch.
 * `referenceHalfLength` and `referenceHalfWidth` are that pitch's field bounds. Formation shape
 * scales with the active pitch; the shares below say how much of the extra pitch length is also
 * applied to opponent movement/decision ranges so the larger 40x22 pitch keeps the same balance.
 */
export const PITCH_AI_CONFIG = {
  referenceHalfLength: 13.6,
  referenceHalfWidth: 8.6,
  /** Share of pitch-length growth applied to opponent chase speed (blue only; red teammates keep base skill). */
  chaseShare: 0.4,
  /** Share applied to opponent off-ball support speed. */
  supportShare: 0.25,
  /** Share applied to opponent carrying/dribbling speed; kept 0 so deterministic dribble/tackle timings stay unchanged. */
  carryShare: 0,
  /** Share applied to AI shot range (both AI sides); the shooting-lane width scales with pitch width. */
  shotRangeShare: 0.7,
  /** Share applied to formation depth/attacking shift (both AI sides); lanes always scale with width. */
  formationShare: 1,
}

/** 1v1 has no goalkeepers, so it uses small goals. Blue's error shrinks with them. */
export const SMALL_GOAL = { goalWidth: 1.6, goalHeight: 1.2, goalDepth: 0.9 }
export const SMALL_GOAL_AIM = { corner: 0.42, error: 0.5 }

export function pitchFor(pitch: PitchConfig, size: number): PitchConfig {
  return size === 1 ? { ...pitch, ...SMALL_GOAL } : pitch
}
