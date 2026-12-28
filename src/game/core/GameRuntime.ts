import * as THREE from 'three'
import type { PlayerAnimation } from '../entities/player/PlayerAnimations'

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
  charging: false,
  shotPower: 0,
  shotAngle: Math.PI / 2,
  defenderGap: Infinity,
  keeperPosition: new THREE.Vector3(100, 0, 0),
  strikeId: 0,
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
