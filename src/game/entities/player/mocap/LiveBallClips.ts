import * as THREE from 'three'
import { ACTION_DURATION } from '../PlayerAnimations'
import { PLAYER_CONFIG, STRIKE_CONTACT } from '../../../core/GameConfig'
import type { MocapClipData } from './MocapTypes'
import { buildMocapClip } from './MocapBuilder'
import Side_Foot_Pass from './clips/Side_Foot_Pass'
import First_Touch from './clips/First_Touch'
import Live_Dribble from './clips/Live_Dribble'

export const LIVE_PASS_SOURCE = 'mocap:Side_Foot_Pass'
export const LIVE_DRIBBLE_SOURCE = 'mocap:Live_Dribble'
export const FIRST_TOUCH_SOURCE = 'mocap:First_Touch'

export function validLivePass(data: MocapClipData): boolean {
  return data.playbackSpeed === 1 && data.duration === ACTION_DURATION.pass &&
    data.contactTime === STRIKE_CONTACT.pass && data.sourceEnd !== undefined &&
    data.duration === data.sourceEnd - data.sourceStart
}

export function shouldUseLivePass(openPlay: boolean, action: string): boolean {
  return openPlay && action === 'pass'
}

export function shouldUseLiveDribble(carrying: boolean, speed: number, action: boolean): boolean {
  return carrying && !action && Number.isFinite(speed) && speed >= 0.35 && speed <= PLAYER_CONFIG.walkSpeed
}

export function createLiveBallClips() {
  if (!validLivePass(Side_Foot_Pass)) throw new Error('Live side-foot pass contact must remain aligned at 1x')
  const pass = buildMocapClip(Side_Foot_Pass)
  const dribble = buildMocapClip(Live_Dribble)
  const touch = buildMocapClip(First_Touch)
  return { pass, dribble, touch }
}

export const livePassData = Side_Foot_Pass

export function configureLiveAction(action: THREE.AnimationAction, loop: boolean) {
  action.enabled = true
  action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1)
  action.clampWhenFinished = !loop
  action.timeScale = 1
}
