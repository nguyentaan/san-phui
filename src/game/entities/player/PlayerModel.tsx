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

export type PlayerTeam = 'home' | 'away' | 'goalkeeper'
export interface PlayerAppearance { team?: PlayerTeam; number?: number; jerseyColor?: string; scale?: number }
/** Per-frame ground speed passed by reference so animation stays out of React state. */
export interface PlayerSpeed { readonly current: number }
/** Mutable per-frame motion sample; entities write it, animation only reads it. */
export interface PlayerMotionRef { current: PlayerMotionSample }

const clips = createPlayerClips()
const additive = createAdditiveClips()
// Every cyclic Phase 1 clip (forward gaits, strafes, backpedal) is speed-synced by its authored stride reference.
const stride = new Set<ClipName>(CYCLE_LOCOMOTION)
const LEAN_CLIPS = new Set<ClipName>(['walk', 'jog', 'run', 'sprint', 'accelerate'])
const LOCOMOTION_REQUESTS = new Set<string>(['idle', 'walk', 'run', 'sprint', ...LOCOMOTION_CLIPS])
const isStride = (name: ClipName | null): name is StrideClip => name !== null && stride.has(name)
const celebrations: ClipName[] = ['celebrate', 'celebrate2', 'celebrate3']
const styleActions = new Set<ClipName>(['kick', 'pass'])

export function PlayerModel({
  team = 'home', number = 10, jerseyColor, scale = 1, animation, speed, motion,
}: PlayerAppearance & { animation: PlayerAnimationState; speed?: PlayerSpeed; motion?: PlayerMotionRef }) {
  const root = useMemo(() => buildPlayer(team, number, jerseyColor), [team, number, jerseyColor])
  const controller = useMemo(() => {
    const mixer = new THREE.AnimationMixer(root)
    const actions = Object.fromEntries(Object.entries(clips).map(([name, clip]) => [name, mixer.clipAction(clip)])) as Record<ClipName, THREE.AnimationAction>
    // Additive clip carries AdditiveAnimationBlendMode from AnimationUtils.makeClipAdditive.
    const lean = mixer.clipAction(additive.lean)
    lean.setLoop(THREE.LoopRepeat, Infinity)
    return {
      mixer, actions, lean, face: createFace(root),
      machine: new LocomotionStateMachine(),
      footIK: new FootPlantIK(root),
      input: { requested: 'idle', speed: 0, localRight: 0, localForward: 1, acceleration: 0, turnRate: 0, calm: false, hero: false } as LocomotionInput,
    }
  }, [root])
  const active = useRef<ClipName | null>(null)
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
    let clipTimeScale = 1
    let fade = styleActions.has(wanted as ClipName) ? LOCOMOTION_THRESHOLDS.fade.action : 0.12
    if (action) {
      // One-shot gameplay actions (kick/pass/tackle/fall/celebrate) keep their authored clips/timings.
      clip = wanted === 'celebrate' ? celebrations[Math.floor(number / 3) % 3] : wanted as ClipName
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
      clipTimeScale = out.timeScale
      fade = out.fade
    }
    if (active.current !== clip) {
      const previous = active.current
      const next = controller.actions[clip]
      const loop = LOOPING_CLIPS.has(clip)
      next.enabled = true
      next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1)
      next.clampWhenFinished = !loop
      next.reset()
      if (loop) {
        const phaseOffset = (number * 0.37 + (team === 'away' ? 0.2 : 0)) % next.getClip().duration
        Object.assign(next, { time: phaseOffset })
        // Carry normalized stride phase across cyclic speed-band changes.
        if (previous && isStride(previous) && isStride(clip)) {
          const old = controller.actions[previous]
          Object.assign(next, { time: old.time / old.getClip().duration * next.getClip().duration })
        }
      }
      if (isStride(clip)) Object.assign(next, { timeScale: clipTimeScale })
      else next.timeScale = 1
      next.fadeIn(fade).play()
      if (previous && previous !== clip) controller.actions[previous].fadeOut(fade)
      active.current = clip
      controller.footIK.reset()
    }
    const activeClip = active.current!
    const current = controller.actions[activeClip]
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
    root.userData.animationState = {
      clip: activeClip,
      requested: wanted,
      time: current.time,
      duration: current.getClip().duration,
      timeScale: current.timeScale,
      events: CLIP_EVENTS[activeClip],
    }
  })
  return <primitive object={root} scale={scale} visible={!hidden} dispose={null} />
}
