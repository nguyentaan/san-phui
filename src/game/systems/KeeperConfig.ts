import { MathUtils } from 'three'
import { BALL_CONFIG, PLAYER_ASSET_CONFIG } from '../core/AssetConfig'
import { DEFAULT_PITCH, PLAYER_CONFIG } from '../core/GameConfig'

export const keeperAttributes = {
  reflexes: 75, positioning: 80, handling: 70, diving: 75, agility: 80,
  decisionMaking: 70, distribution: 65, recovery: 70,
  acceleration: 75, sprintSpeed: 75, jumping: 75, anticipation: 72,
  oneOnOne: 75, composure: 70, stamina: 80,
}

const scale = PLAYER_ASSET_CONFIG.scale
const radius = BALL_CONFIG.radius
const goal = DEFAULT_PITCH

/**
 * Save tuning. Distances are in pitch units, derived from character scale,
 * character height, goal dimensions and ball radius; timings are seconds and
 * stay in sync with the procedural rig. `timeToHandContact` is the default
 * extension window; every committed save stretches it to the prediction.
 */
const save = {
  standingReach: 0.62 * scale,
  standingHeight: PLAYER_CONFIG.height * 1.03 * scale,
  divingReach: 2.18 * scale,
  divingHeight: goal.goalHeight - radius * 0.1,
  reachSafety: radius * 0.45,
  lowDiveHeight: goal.goalHeight * 0.45,
  highDiveHeight: goal.goalHeight * 0.60,
  lateralDiveSpeed: 6.5 * scale,
  lateralDiveAcceleration: 34 * scale,
  verticalDiveSpeed: 4.1 * scale,
  blendDuration: 0.11,
  anticipationDuration: 0.3,
  preparationDuration: 0.05,
  timeToHandContact: 0.26,
  minExtensionDuration: 0.09,
  maxExtensionDuration: 0.5,
  contactHold: 0.08,
  landingDuration: 0.20,
  recoveryDuration: 0.40,
  spreadTime: 0.26,
  spreadReach: 1.0 * scale,
  catchMaxSpeed: BALL_CONFIG.kickSpeed * 0.81,
  parryMinSpeed: BALL_CONFIG.kickSpeed * 0.80,
  parrySpeedWindow: 5,
  diveShiftCap: 1.25 * scale,
  armReachDive: 0.6 * scale,
  landingHeightDive: 0.46 * scale,
  landingHeightStand: 0.84 * scale,
  // Pelvis heights for the shared field skeleton: standing on the turf, sinking into the ready crouch,
  // stepping and scooping without burying the boots.
  standHeight: 0.875 * scale,
  readyDrop: 0.027 * scale,
  strideDrop: 0.04 * scale,
  scoopDrop: 0.20 * scale,
  goalHalfWidth: goal.goalWidth / 2,
  goalHeight: goal.goalHeight,
}

/** Collider capsule of the keeper torso, shared by the entity and the headless harness. */
export const KEEPER_BODY = { halfHeight: 0.55 * scale, radius: 0.265 * scale, centerY: 1.025 * scale } as const

export const keeperConfig = {
  horizon: 2, interval: 1 / 30, tactics: 15, gravity: 9.81,
  shuffle: 3.2, sprint: 5.8, retreat: 2.2, acceleration: 19, turn: 4.6,
  preparation: save.preparationDuration, landing: save.landingDuration, release: 0.24, deadZone: 0.045,
  easy: { min: 0.09, max: 0.20, error: 0.32 },
  normal: { min: 0.06, max: 0.135, error: 0.24 },
  hard: { min: 0.03, max: 0.07, error: 0.07 },
  save,
}

export const saveConfig = keeperConfig.save

export function profile(skill: number) {
  return skill < 0.95 ? keeperConfig.easy : skill >= 1.2 ? keeperConfig.hard : keeperConfig.normal
}

export function approach(value: number, target: number, step: number) {
  return value + MathUtils.clamp(target - value, -step, step)
}

export type Ratings = typeof keeperAttributes

/**
 * Catch-vs-parry speed threshold shared by save selection (KeeperPrediction) and physical
 * handling (KeeperHandling), so a predicted catch is not rejected at contact as a soft spill.
 */
export function catchSpeedLimit(ratings: Ratings, balance: number) {
  const handling = MathUtils.clamp(ratings.handling / 100, 0, 1)
  return saveConfig.catchMaxSpeed * (0.78 + handling * 0.44) * MathUtils.clamp(balance, 0.55, 1)
}

export type Delivery = 'roll' | 'underarm' | 'overarm' | 'ground' | 'punt'
export type SaveAction = 'standingCatch' | 'lowCatch' | 'jumpCatch' | 'spreadBlock' | 'parry' |
  'diveLowLeft' | 'diveLowRight' | 'diveHighLeft' | 'diveHighRight'
export type Technique = SaveAction
export type SaveState = 'STANDING_CATCH' | 'JUMP_CATCH' | 'SPREAD_BLOCK' | 'PARRY' |
  'DIVING_LOW_LEFT' | 'DIVING_LOW_RIGHT' | 'DIVING_HIGH_LEFT' | 'DIVING_HIGH_RIGHT'
export type KeeperState = 'READY' | 'TRACKING' | 'POSITIONING' | 'PREPARE_SAVE' | SaveState |
  'LANDING' | 'RECOVERY' | 'HOLDING_BALL' | 'DISTRIBUTION'
export type SavePhase = 'none' | 'preparation' | 'pushOff' | 'extension' | 'contact' | 'landing' | 'recovery'

export const SAVE_STATES: readonly SaveState[] = [
  'STANDING_CATCH', 'JUMP_CATCH', 'SPREAD_BLOCK', 'PARRY',
  'DIVING_LOW_LEFT', 'DIVING_LOW_RIGHT', 'DIVING_HIGH_LEFT', 'DIVING_HIGH_RIGHT',
]

export function saveStateFor(action: SaveAction): SaveState {
  switch (action) {
    case 'standingCatch':
    case 'lowCatch': return 'STANDING_CATCH'
    case 'jumpCatch': return 'JUMP_CATCH'
    case 'spreadBlock': return 'SPREAD_BLOCK'
    case 'parry': return 'PARRY'
    case 'diveLowLeft': return 'DIVING_LOW_LEFT'
    case 'diveLowRight': return 'DIVING_LOW_RIGHT'
    case 'diveHighLeft': return 'DIVING_HIGH_LEFT'
    case 'diveHighRight': return 'DIVING_HIGH_RIGHT'
  }
}

export const KEEPER_TRANSITIONS: Record<KeeperState, readonly KeeperState[]> = {
  READY: ['TRACKING', 'POSITIONING', 'PREPARE_SAVE', 'HOLDING_BALL', 'DISTRIBUTION'],
  TRACKING: ['READY', 'POSITIONING', 'PREPARE_SAVE', 'HOLDING_BALL'],
  POSITIONING: ['READY', 'TRACKING', 'PREPARE_SAVE', 'HOLDING_BALL'],
  PREPARE_SAVE: SAVE_STATES,
  STANDING_CATCH: ['LANDING'],
  JUMP_CATCH: ['LANDING'],
  SPREAD_BLOCK: ['LANDING'],
  PARRY: ['LANDING'],
  DIVING_LOW_LEFT: ['LANDING'],
  DIVING_LOW_RIGHT: ['LANDING'],
  DIVING_HIGH_LEFT: ['LANDING'],
  DIVING_HIGH_RIGHT: ['LANDING'],
  LANDING: ['RECOVERY'],
  RECOVERY: ['READY', 'HOLDING_BALL'],
  HOLDING_BALL: ['READY', 'DISTRIBUTION'],
  DISTRIBUTION: ['HOLDING_BALL', 'READY', 'TRACKING', 'POSITIONING'],
}

export function isValidKeeperTransition(from: KeeperState, to: KeeperState) {
  return from === to || KEEPER_TRANSITIONS[from].includes(to)
}
