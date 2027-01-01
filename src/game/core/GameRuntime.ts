import type { KeeperMotion } from '../systems/KeeperMotion'
import * as THREE from 'three'
import type { PlayerAnimation } from '../../shared/types/animation'

/**
 * Mutable simulation state shared between game systems inside the render loop.
 * Kept outside React state so positions never trigger component re-renders per frame.
 */
export const gameRuntime = {
  playerPosition: new THREE.Vector3(0, 0, 0),
  playerVelocity: new THREE.Vector3(0, 0, 0),
  playerFacing: 0,
  controllingBall: false,
  isSprinting: false,
  action: null as PlayerAnimation | null,
  actionTime: 0,
  ballActionConsumed: false,
  resetBall: false,
  kickoffTeam: 1,
  /** Bumped when a 1v1/2v2 centre-drop kickoff is set up so keepers reset once per kickoff. */
  kickoffSerial: 0,
  charging: false,
  shotPower: 0,
  shotStyle: 'normal' as 'normal' | 'low' | 'curl',
  shotDistance: 0,
  curveTime: 0,
  curveAngle: 0,
  curveAcceleration: 0,
  passPower: 0.5,
  lofted: false,
  throughPass: false,
  shotAngle: Math.PI / 2,
  /** Aim: -1 or 1 a corner, 0 the middle, or null when the shot follows the player's facing. */
  shotAim: 0 as number | null,
  defenderGap: Infinity,
  /** Near-ball switching assist telemetry (read-only for dev overlay/browser checks). */
  switchAssistTarget: 0,
  switchAssistCooldown: 0,
  switchAssistCount: 0,
  fieldPlayers: [] as ReadonlyArray<{x: number; z: number; side: number; number?: number}>,
  homeMotion: null as KeeperMotion | null,
  awayMotion: null as KeeperMotion | null,
  /** Scripted/test movement override for the human-controlled red keeper while holding the ball. */
  keeperMove: null as { x: number; z: number } | null,
  /** Mounted procedural nameplate sprites (browser render telemetry/check). */
  nameTags: 0,
  /** Whether nameplates are currently hidden for the goal cinematic (telemetry). */
  nameTagsHidden: false,
  /** Projected screen-space impact focus in percent, written by the goal camera for the overlay. */
  goalFocusX: 50,
  goalFocusY: 42,
  homeHands: new THREE.Vector3(),
  awayHands: new THREE.Vector3(),
  strikeTeam: 1,
  powerShot: false,
  /** The kick in progress is a special shot. */
  specialShot: false,
  /** The human kick in progress is a charged power shot playing mocap `Power_Kick_Shot`. */
  powerKick: false,
  /** `strikeId` of the last special shot, for its bigger trail. */
  specialStrikeId: -1,
  netImpact: { y: 0, z: 0, speed: 0, delay: 0 },
  homeKeeperPosition: new THREE.Vector3(),
  keeperPosition: new THREE.Vector3(100, 0, 0),
  strikeId: 0,
  /** Monotonic render-only event id for a successful human first touch of a red pass. */
  firstTouchEventId: 0,
  /** A pass can produce only one first-touch cue, even if its receiver briefly loses control. */
  lastFirstTouchStrikeId: -1,
  /** Strike id of a human pass; it cannot cause a first-touch cue on the same player. */
  humanPassStrikeId: -1,
  humanPassStrikeNumber: 0,
  strikeKind: null as 'kick' | 'pass' | 'tackle' | null,
  strikeOrigin: new THREE.Vector3(),
  ballPosition: new THREE.Vector3(),
  ballVelocity: new THREE.Vector3(),
  ballAngularVelocity: new THREE.Vector3(),
}

export type GameRuntime = typeof gameRuntime

if (import.meta.env.DEV) {
  ;(window as unknown as { __sanPhuiRuntime?: GameRuntime }).__sanPhuiRuntime = gameRuntime
}
