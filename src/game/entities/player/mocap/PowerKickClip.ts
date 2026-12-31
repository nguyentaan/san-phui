import * as THREE from 'three'
import { POWER_SHOT_THRESHOLD } from '../../../core/GameConfig'
import type { PlayerAnimation } from '../../../../shared/types/animation'
import { buildMocapClip } from './MocapBuilder'
import Power_Kick_Shot from './clips/Power_Kick_Shot'

/**
 * Live power-kick mocap wiring. Only the small derived `Power_Kick_Shot` segment (0.65 s at 1x,
 * source 2.05 -> 2.70 s, contact at 0.25 s) is imported here, so the match bundle never pulls in
 * the full preview mocap catalog (`MocapClips.ts`).
 */
export const POWER_KICK_SOURCE = 'mocap:Power_Kick_Shot' as const
export type PlaybackSource = 'procedural' | typeof POWER_KICK_SOURCE

/** Charged shot power reaches the shared power-shot threshold (65% of the 0.95 s hold). */
export function usesPowerKick(power: number): boolean {
  return Number.isFinite(power) && power >= POWER_SHOT_THRESHOLD
}

/** Open-play charged shots only: a normal `kick` strike that is not the special X close-up shot. */
export function selectPowerKick(strike: 'kick' | 'pass' | 'tackle' | null, power: number, special = false): boolean {
  return strike === 'kick' && !special && usesPowerKick(power)
}

/**
 * Restart-path selection: direct charged restart shots use the same threshold, but keeper-held
 * restarts (distribution throws/punts, `keeperRestart`) are passes and never use the power-kick mocap.
 */
export function selectRestartPowerKick(action: PlayerAnimation | null, power: number, keeperHold: boolean): boolean {
  return !keeperHold && action === 'kick' && selectPowerKick('kick', power)
}

/** Playback source for the current animation request; only a charged kick leaves procedural clips. */
export function playbackSource(wanted: PlayerAnimation | string, powerKick: boolean | undefined, hero = false): PlaybackSource {
  return wanted === 'kick' && !hero && powerKick === true ? POWER_KICK_SOURCE : 'procedural'
}

/** Runtime clip for the derived charged-shot segment (contact at 0.25 s matches STRIKE_CONTACT.kick). */
export function createPowerKickClip(): THREE.AnimationClip {
  return buildMocapClip(Power_Kick_Shot)
}
