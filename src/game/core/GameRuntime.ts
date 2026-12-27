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
  isSprinting: false,
  action: null as PlayerAnimation | null,
  actionTime: 0,
  ballActionConsumed: false,
  resetBall: false,
  charging: false,
  shotPower: 0,
  shotAim: 0,
  ballPosition: new THREE.Vector3(),
  ballVelocity: new THREE.Vector3(),
  ballAngularVelocity: new THREE.Vector3(),
}

export type GameRuntime = typeof gameRuntime

if (import.meta.env.DEV) {
  ;(window as unknown as { __sanPhuiRuntime?: GameRuntime }).__sanPhuiRuntime = gameRuntime
}
