import { buildPlayer, disposeSkeletons } from './PlayerRig'
import { useRef, useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useStore } from 'zustand'
import * as THREE from 'three'
import type { PlayerAnimationState } from '../../../shared/types/animation'
import { match } from '../../systems/Match'
import {
  CLIP_EVENTS, LOOPING_CLIPS, createPlayerClips, createAdditiveClips, strideTimeScale,
  additiveLeanWeight, STRIDE_SYNC, type ClipName, type StrideClip,
} from './PlayerAnimations'
import { createFace, expressionFor, mood } from './Face'
import { LocomotionStateMachine, EMPTY_MOTION_SAMPLE, type LocomotionInput, type PlayerMotionSample } from './LocomotionStateMachine'
import { CYCLE_LOCOMOTION, GAITS, LOCOMOTION_CLIPS, LOCOMOTION_SYNC, LOCOMOTION_THRESHOLDS, isPlantLockFeasible, type CycleLocomotionClip } from './LocomotionConfig'
import { FootPlantIK } from './FootPlantIK'
import { createPowerKickClip, playbackSource, POWER_KICK_SOURCE } from './mocap/PowerKickClip'

export type PlayerTeam = 'home' | 'away' | 'goalkeeper'
export interface PlayerAppearance { team?: PlayerTeam; number?: number; jerseyColor?: string; scale?: number }
/** Per-frame ground speed passed by reference so animation stays out of React state. */
export interface PlayerSpeed { readonly current: number }
/** Mutable per-frame motion sample; entities write it, animation only reads it. */
export interface PlayerMotionRef { current: PlayerMotionSample }
/** Set while a charged shot action is a power shot (>= POWER_SHOT_THRESHOLD); read-only to animation. */
export interface PlayerPowerKickRef { readonly current: boolean }

const clips = createPlayerClips()
const additive = createAdditiveClips()
// Only the small derived 0.65 s charged-shot segment enters the match bundle (not the preview catalog).
const powerKickClip = createPowerKickClip()
/** Internal playback key: 'kick:power' selects the mocap power kick while keeping logical clip 'kick'. */
type PlaybackKey = ClipName | 'kick:power'
const logicalClip = (key: PlaybackKey): ClipName => key === 'kick:power' ? 'kick' : key
// Every cyclic Phase 1 clip (forward gaits, strafes, backpedal) is speed-synced by its authored stride reference.
const stride = new Set<ClipName>(CYCLE_LOCOMOTION)
const LEAN_CLIPS = new Set<ClipName>(['walk', 'jog', 'run', 'sprint', 'accelerate'])
const LOCOMOTION_REQUESTS = new Set<string>(['idle', 'walk', 'run', 'sprint', ...LOCOMOTION_CLIPS])
const isStride = (name: ClipName | null): name is StrideClip => name !== null && stride.has(name)
const celebrations: ClipName[] = ['celebrate', 'celebrate2', 'celebrate3']
const styleActions = new Set<ClipName>(['kick', 'pass'])

export function PlayerModel({
  team = 'home', number = 10, jerseyColor, scale = 1, animation, speed, motion, powerKick, debugKey,
}: PlayerAppearance & { animation: PlayerAnimationState; speed?: PlayerSpeed; motion?: PlayerMotionRef; powerKick?: PlayerPowerKickRef; debugKey?: string }) {
  const root = useMemo(() => buildPlayer(team, number, jerseyColor), [team, number, jerseyColor])
  const controller = useMemo(() => {
    const mixer = new THREE.AnimationMixer(root)
    const actions = Object.fromEntries(Object.entries(clips).map(([name, clip]) => [name, mixer.clipAction(clip)])) as Record<ClipName, THREE.AnimationAction>
    // Additive clip carries AdditiveAnimationBlendMode from AnimationUtils.makeClipAdditive.
    const lean = mixer.clipAction(additive.lean)
    lean.setLoop(THREE.LoopRepeat, Infinity)
    // Dedicated one-shot action for the 1x mocap charged-shot segment (procedural kick stays for lower power/special).
    const powerKick = mixer.clipAction(powerKickClip)
    powerKick.setLoop(THREE.LoopOnce, 1)
    powerKick.clampWhenFinished = true
    return {
      mixer, actions, lean, powerKick, face: createFace(root),
      machine: new LocomotionStateMachine(),
      footIK: new FootPlantIK(root),
      input: { requested: 'idle', speed: 0, localRight: 0, localForward: 1, acceleration: 0, turnRate: 0, calm: false, hero: false } as LocomotionInput,
    }
  }, [root])
  const active = useRef<PlaybackKey | null>(null)
  const leanOn = useRef(false)
  const leanStrength = useRef(0)
  const hidden = useStore(match, state => !!state.special && !(team === 'home' && state.special.number === number))
  useEffect(() => () => {
    // A new shirt number builds a new mixer, which has to start its animation again.
    active.current = null
    leanOn.current = false
    leanStrength.current = 0
    controller.machine.reset()
    controller.footIK.reset()
    controller.mixer.stopAllAction()
    disposeSkeletons(root)
  }, [root, controller])

  useFrame((_, dt) => {
    const state = match.getState()
    // In the close-up only the shooter is on screen, in the ready stance with a fighting face.
    const hero = team === 'home' && state.special?.number === number
    const step = state.paused || (state.special && !hero) ? 0 : Math.min(dt, 0.05)
    const feeling = team === 'goalkeeper' ? null : mood(state, team === 'home' ? 1 : -1)
    const rawSpeed = speed?.current ?? 0
    const groundSpeed = Number.isFinite(rawSpeed) ? Math.max(0, rawSpeed) : 0
    const wanted: PlayerAnimationState['current'] = hero ? 'idle' : animation.current
    const action = !LOCOMOTION_REQUESTS.has(wanted)
    let clip: ClipName
    let key: PlaybackKey
    let clipTimeScale = 1
    let fade = styleActions.has(wanted as ClipName) ? LOCOMOTION_THRESHOLDS.fade.action : 0.12
    if (action) {
      // One-shot gameplay actions (kick/pass/tackle/fall/celebrate) keep their authored clips/timings.
      clip = wanted === 'celebrate' ? celebrations[Math.floor(number / 3) % 3] : wanted as ClipName
      // Charged open-play shots at >= POWER_SHOT_THRESHOLD play the mocap Power_Kick_Shot segment at 1x.
      key = playbackSource(wanted, powerKick?.current, hero) === POWER_KICK_SOURCE ? 'kick:power' : clip
    } else {
      const sample = motion?.current ?? EMPTY_MOTION_SAMPLE
      const input = controller.input
      input.requested = wanted
      input.speed = groundSpeed
      input.localRight = Number.isFinite(sample.localRight) ? sample.localRight : 0
      input.localForward = Number.isFinite(sample.localForward) ? sample.localForward : 1
      input.acceleration = Number.isFinite(sample.acceleration) ? sample.acceleration : 0
      input.turnRate = Number.isFinite(sample.turnRate) ? sample.turnRate : 0
      input.calm = state.phase.kind === 'result' || state.phase.kind === 'fullTime'
      input.hero = hero
      const out = controller.machine.update(input, step)
      // A beaten idle side still slumps, as before.
      clip = out.clip === 'idle' && wanted === 'idle' && !hero && feeling === 'dismay' ? 'dejected' : out.clip
      key = clip
      clipTimeScale = out.timeScale
      fade = out.fade
    }
    if (active.current !== key) {
      const previous = active.current
      const previousClip = previous ? logicalClip(previous) : null
      const next = key === 'kick:power' ? controller.powerKick : controller.actions[clip]
      const loop = key === 'kick:power' ? false : LOOPING_CLIPS.has(clip)
      next.enabled = true
      next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1)
      next.clampWhenFinished = !loop
      next.reset()
      if (loop) {
        const phaseOffset = (number * 0.37 + (team === 'away' ? 0.2 : 0)) % next.getClip().duration
        Object.assign(next, { time: phaseOffset })
        // Carry normalized stride phase across cyclic speed-band changes.
        if (previousClip && isStride(previousClip) && isStride(clip)) {
          const old = controller.actions[previousClip]
          Object.assign(next, { time: old.time / old.getClip().duration * next.getClip().duration })
        }
      }
      // Mocap Power_Kick_Shot stays at 1x with no stride/phase sync; IK is not applied to actions.
      if (key !== 'kick:power' && isStride(clip)) Object.assign(next, { timeScale: clipTimeScale })
      else next.timeScale = 1
      next.fadeIn(fade).play()
      if (previous && previous !== key) {
        const old = previous === 'kick:power' ? controller.powerKick : controller.actions[previousClip!]
        old.fadeOut(fade)
      }
      active.current = key
      controller.footIK.reset()
    }
    const activeKey = active.current!
    const activeClip = logicalClip(activeKey)
    const current = activeKey === 'kick:power' ? controller.powerKick : controller.actions[activeClip]
    if (isStride(activeClip) && step > 0) {
      const target = clipTimeScale || strideTimeScale(activeClip, groundSpeed)
      current.timeScale = THREE.MathUtils.damp(current.timeScale, target, LOCOMOTION_SYNC.damp, step)
    }
    const leanClip = step > 0 && LEAN_CLIPS.has(activeClip) && !hero
    if (leanClip) {
      const lean = controller.lean
      if (!leanOn.current) {
        lean.reset()
        Object.assign(lean, { weight: 0, time: 0 })
        lean.play()
        lean.fadeIn(STRIDE_SYNC.leanFadeIn)
        leanOn.current = true
        leanStrength.current = 0
      }
      leanStrength.current = THREE.MathUtils.damp(leanStrength.current, additiveLeanWeight(groundSpeed), STRIDE_SYNC.damp, step)
      Object.assign(lean, { weight: leanStrength.current, timeScale: current.timeScale })
    } else if (leanOn.current && step > 0) {
      controller.lean.fadeOut(STRIDE_SYNC.leanFadeOut)
      leanOn.current = false
      leanStrength.current = 0
    }
    controller.mixer.update(step)
    // Runtime plant-foot lock/IK after the mixer pose, before rendering. Cyclic gaits only lock
    // while the turf speed actually matches their authored stance sweep; otherwise natural 1x
    // playback wins over dragging/pelvis-snapping the short rig.
    const gait = activeClip in GAITS ? activeClip as CycleLocomotionClip : null
    const wasLocked = controller.footIK.isLocked('left') || controller.footIK.isLocked('right')
    const lockAllowed = !gait || isPlantLockFeasible(gait, groundSpeed, current.timeScale, wasLocked)
    controller.footIK.update(activeClip, step, !hero, current.time, lockAllowed)
    controller.face(hero ? 'effort' : expressionFor(wanted, feeling), step, hero)
    // Expose a read-only debug summary on the root for the animation debug tooling/tests.
    const animationState = {
      clip: activeClip,
      source: activeKey === 'kick:power' ? POWER_KICK_SOURCE : 'procedural',
      powerKick: activeKey === 'kick:power',
      requested: wanted,
      time: current.time,
      duration: current.getClip().duration,
      timeScale: current.timeScale,
      events: CLIP_EVENTS[activeClip],
    }
    root.userData.animationState = animationState
    // Dev-only browser probe hook for the human player (same read-only summary as root.userData.animationState).
    if (debugKey && import.meta.env.DEV && typeof window !== 'undefined') {
      const probe = window as unknown as { __sanPhuiAnimation?: Record<string, unknown> }
      ;(probe.__sanPhuiAnimation ??= {})[debugKey] = animationState
    }
  })
  return <primitive object={root} scale={scale} visible={!hidden} dispose={null} />
}
