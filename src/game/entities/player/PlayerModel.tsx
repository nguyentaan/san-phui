import { buildPlayer, disposeSkeletons } from './PlayerRig'
import { useRef, useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useStore } from 'zustand'
import * as THREE from 'three'
import type { PlayerAnimationState, PlayerMotionSample, PlayerPlaybackSnapshot } from '../../../shared/types/animation'
import { match } from '../../systems/Match'
import { gameRuntime } from '../../core/GameRuntime'
import {
  CLIP_EVENTS, LOOPING_CLIPS, createPlayerClips, createAdditiveClips, strideTimeScale,
  additiveLeanWeight, clavicleMotion, upperArmTwistMotion, dampClavicleAngle, movementAnimation, STRIDE_SYNC, type ClipName, type StrideClip,
} from './PlayerAnimations'
import { createFace, expressionFor, mood } from './Face'
import { LocomotionStateMachine, EMPTY_MOTION_SAMPLE, type LocomotionInput } from './LocomotionStateMachine'
import { CYCLE_LOCOMOTION, GAITS, LOCOMOTION_CLIPS, LOCOMOTION_SYNC, LOCOMOTION_THRESHOLDS, isPlantLockFeasible, transitionFade, type CycleLocomotionClip } from './LocomotionConfig'
import { FootPlantIK } from './FootPlantIK'
import { createPowerKickClip, playbackSource, POWER_KICK_SOURCE } from './mocap/PowerKickClip'
import { configureLiveAction, createLiveBallClips, shouldUseLiveDribble, shouldUseLivePass } from './mocap/LiveBallClips'

export type PlayerTeam = 'home' | 'away' | 'goalkeeper'
export interface PlayerAppearance { team?: PlayerTeam; number?: number; jerseyColor?: string; scale?: number }
/** Per-frame ground speed passed by reference so animation stays out of React state. */
export interface PlayerSpeed { readonly current: number }
/** Mutable per-frame motion sample; entities write it, animation only reads it. */
export interface PlayerMotionRef { current: PlayerMotionSample }
/** Set while a charged shot action is a power shot (>= POWER_SHOT_THRESHOLD); read-only to animation. */
export interface PlayerPowerKickRef { readonly current: boolean }
/**
 * Incoming playback of the teammate whose control the human just took over (pass reception or Q
 * switch). Read once when the human's model/controller is rebuilt so the new avatar continues the
 * receiver's clip and phase instead of flashing a rest pose and snapping to idle.
 */
export interface PlayerHandoffSeed {
  clip: string | null
  time: number
  timeScale: number
  /** Measured ground speed of the outgoing avatar, seeded into the locomotion machine for braking. */
  speed: number
}

const clips = createPlayerClips()
const additive = createAdditiveClips()
// Only the small derived 0.65 s charged-shot segment enters the match bundle (not the preview catalog).
const powerKickClip = createPowerKickClip()
const liveBallClips = createLiveBallClips()
/** Internal playback key: 'kick:power' selects the mocap power kick while keeping logical clip 'kick'. */
type PlaybackKey = ClipName | 'kick:power' | 'pass:mocap' | 'dribble:mocap' | 'touch:mocap'
const logicalClip = (key: PlaybackKey): ClipName => key === 'kick:power' ? 'kick' : key === 'pass:mocap' ? 'pass' : key === 'dribble:mocap' ? 'walk' : key === 'touch:mocap' ? 'idle' : key
// Every cyclic Phase 1 clip (forward gaits, strafes, backpedal) is speed-synced by its authored stride reference.
const stride = new Set<ClipName>(CYCLE_LOCOMOTION)
const LEAN_CLIPS = new Set<ClipName>(['walk', 'jog', 'run', 'sprint', 'accelerate'])
const LOCOMOTION_REQUESTS = new Set<string>(['idle', 'walk', 'run', 'sprint', ...LOCOMOTION_CLIPS])
const isStride = (name: ClipName | null): name is StrideClip => name !== null && stride.has(name)
const celebrations: ClipName[] = ['celebrate', 'celebrate2', 'celebrate3']
const styleActions = new Set<ClipName>(['kick', 'pass'])

export function PlayerModel({
  team = 'home', number = 10, jerseyColor, scale = 1, animation, speed, motion, powerKick, playbackRef, handoffRef, debugKey, livePass, firstTouchRef, ballCarrier = false,
}: PlayerAppearance & {
  animation: PlayerAnimationState; speed?: PlayerSpeed; motion?: PlayerMotionRef; powerKick?: PlayerPowerKickRef
  livePass?: { readonly current: boolean }; firstTouchRef?: { current: boolean }; ballCarrier?: boolean
  playbackRef?: { current: PlayerPlaybackSnapshot }; handoffRef?: { current: PlayerHandoffSeed | null }; debugKey?: string
}) {
  const root = useMemo(() => buildPlayer(team, number, jerseyColor), [team, number, jerseyColor])
  const controller = useMemo(() => {
    const mixer = new THREE.AnimationMixer(root)
    const clavicles = ['LeftClavicle', 'RightClavicle'].map(name => {
      const bone = root.getObjectByName(name)
      if (!(bone instanceof THREE.Bone)) throw new Error(`PlayerModel: missing render bone ${name}`)
      return bone
    })
    const armTwists = ['LeftArmTwist', 'RightArmTwist'].map(name => {
      const bone = root.getObjectByName(name)
      if (!(bone instanceof THREE.Bone)) throw new Error(`PlayerModel: missing render bone ${name}`)
      return bone
    })
    const actions = Object.fromEntries(Object.entries(clips).map(([name, clip]) => [name, mixer.clipAction(clip)])) as Record<ClipName, THREE.AnimationAction>
    // Additive clip carries AdditiveAnimationBlendMode from AnimationUtils.makeClipAdditive.
    const lean = mixer.clipAction(additive.lean)
    lean.setLoop(THREE.LoopRepeat, Infinity)
    // Dedicated one-shot action for the 1x mocap charged-shot segment (procedural kick stays for lower power/special).
    const powerKick = mixer.clipAction(powerKickClip)
    powerKick.setLoop(THREE.LoopOnce, 1)
    powerKick.clampWhenFinished = true
    const live = {
      pass: mixer.clipAction(liveBallClips.pass),
      dribble: mixer.clipAction(liveBallClips.dribble),
      touch: mixer.clipAction(liveBallClips.touch),
    }
    return {
      mixer, actions, lean, powerKick, live, clavicles, armTwists, face: createFace(root),
      machine: new LocomotionStateMachine(),
      footIK: new FootPlantIK(root),
      input: { requested: 'idle', speed: 0, localRight: 0, localForward: 1, acceleration: 0, turnRate: 0, calm: false, hero: false } as LocomotionInput,
    }
  }, [root])
  const active = useRef<PlaybackKey | null>(null)
  const touchActive = useRef(false)
  const completedMovingPass = useRef(false)
  const leanOn = useRef(false)
  const leanStrength = useRef(0)
  const clavicleAngles = useRef<[number, number]>([0, 0])
  const upperArmTwists = useRef<[number, number]>([0, 0])
  /** Controller instance `active` belongs to: a root/number rebuild is a new mixer that must start cleanly. */
  const activeController = useRef<typeof controller | null>(null)
  const lastPlayback = useRef<PlayerPlaybackSnapshot>({ clip: null, time: 0, duration: 1, timeScale: 1, loop: true })
  const hidden = useStore(match, state => !!state.special && !(team === 'home' && state.special.number === number))
  useEffect(() => () => {
    // Dispose only this model's own mixer/rig; the shared playback refs are reset on controller change.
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
    const controllerChanged = activeController.current !== controller
    if (controllerChanged) {
      // A new number/mixer (handoff, Q switch) starts from a clean action state in this same frame:
      // do not inherit the old controller's key (that skipped starting an action and flashed the
      // bind pose for a frame) and do not let the old cleanup effect reset it afterwards.
      activeController.current = controller
      active.current = null
      touchActive.current = false
      completedMovingPass.current = false
      leanOn.current = false
      leanStrength.current = 0
      clavicleAngles.current = [0, 0]
      upperArmTwists.current = [0, 0]
    }
    if (state.phase.kind !== 'playing') {
      touchActive.current = false
      if (firstTouchRef) firstTouchRef.current = false
    }
    if (state.phase.kind === 'playing' && !hero && firstTouchRef?.current) {
      touchActive.current = true
      firstTouchRef.current = false
    }
    const feeling = team === 'goalkeeper' ? null : mood(state, team === 'home' ? 1 : -1)
    const rawSpeed = speed?.current ?? 0
    const groundSpeed = Number.isFinite(rawSpeed) ? Math.max(0, rawSpeed) : 0
    const requested: PlayerAnimationState['current'] = hero ? 'idle' : animation.current
    if (requested !== 'pass') completedMovingPass.current = false
    // A clamped one-shot must never become the walking pose if a stale visual
    // request lingers. Stay in gait until the request changes, without replaying
    // the pass on every frame or affecting the authoritative strike timer.
    if (requested === 'pass' && groundSpeed > 0.35 && step > 0 &&
        (active.current === 'pass' || active.current === 'pass:mocap')) {
      const pass = active.current === 'pass:mocap' ? controller.live.pass : controller.actions.pass
      if (pass.time >= pass.getClip().duration - 1e-5) completedMovingPass.current = true
    }
    const wanted = completedMovingPass.current ? movementAnimation(groundSpeed, groundSpeed > 7.6) : requested
    const action = !LOCOMOTION_REQUESTS.has(wanted)
    // A first-touch cue interrupted by a pass/kick/tackle has been consumed;
    // it must not reappear after the action and hold a planted receiving pose.
    if (action) touchActive.current = false
    // A handoff seed is only consumed by the first update of a rebuilt controller.
    const seed = controllerChanged && !action && !hero ? handoffRef?.current ?? null : null
    const seedClip = seed && seed.clip && LOCOMOTION_REQUESTS.has(seed.clip) && Object.hasOwn(controller.actions, seed.clip) ? seed.clip as ClipName : null
    if (controllerChanged && handoffRef?.current) handoffRef.current = null
    let clip: ClipName
    let key: PlaybackKey
    let clipTimeScale = 1
    let fade = styleActions.has(wanted as ClipName) ? LOCOMOTION_THRESHOLDS.fade.action : 0.12
    if (action) {
      // One-shot gameplay actions (kick/pass/tackle/fall/celebrate) keep their authored clips/timings.
      clip = wanted === 'celebrate' ? celebrations[Math.floor(number / 3) % 3] : wanted as ClipName
      // Charged open-play shots at >= POWER_SHOT_THRESHOLD play the mocap Power_Kick_Shot segment at 1x.
      key = playbackSource(wanted, powerKick?.current, hero) === POWER_KICK_SOURCE ? 'kick:power' : clip
      if (wanted === 'pass' && shouldUseLivePass(livePass?.current === true, wanted)) key = 'pass:mocap'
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
      // Brake from the receiver's incoming speed/clip instead of snapping straight to the ready stance.
      if (seed && seedClip) controller.machine.seedHandoff(seed.clip, seed.time, seed.speed)
      const out = controller.machine.update(input, step)
      // A beaten idle side still slumps, as before.
      clip = out.clip === 'idle' && wanted === 'idle' && !hero && feeling === 'dismay' ? 'dejected' : out.clip
      key = clip
      if (touchActive.current) {
        key = 'touch:mocap'
      } else if (shouldUseLiveDribble(state.phase.kind === 'playing' && ballCarrier && team === 'home' && gameRuntime.controllingBall, groundSpeed, false)) {
        key = 'dribble:mocap'
      }
      clipTimeScale = out.timeScale
      fade = out.fade
      if (seed && seedClip) {
        // First frame after a handoff: keep playing the outgoing avatar's clip/time so the model
        // swap (FieldBot -> human) is visually continuous; the machine takes over next frame.
        clip = seedClip
        key = clip
        clipTimeScale = Number.isFinite(seed.timeScale) && seed.timeScale > 0 ? seed.timeScale : 1
      }
    }
    if (active.current !== key) {
      const previous = active.current
      const previousClip = previous ? logicalClip(previous) : null
      const next = key === 'kick:power' ? controller.powerKick : key === 'pass:mocap' ? controller.live.pass : key === 'dribble:mocap' ? controller.live.dribble : key === 'touch:mocap' ? controller.live.touch : controller.actions[clip]
      const loop = key === 'dribble:mocap' || (key !== 'kick:power' && key !== 'pass:mocap' && key !== 'touch:mocap' && LOOPING_CLIPS.has(clip))
      configureLiveAction(next, loop)
      next.reset()
      let start: number | null = null
      let startTimeScale: number | null = null
      if (controllerChanged && seed && seedClip && key === seedClip) {
        start = seed.time
        startTimeScale = clipTimeScale
      } else if (controllerChanged && lastPlayback.current.clip === clip) {
        // Same logical clip on a freshly built model: carry its phase instead of popping to the start.
        const old = lastPlayback.current
        start = loop && old.loop && old.duration > 0 ? (old.time / old.duration) * next.getClip().duration : old.time
        startTimeScale = old.timeScale
      }
      if (start !== null && Number.isFinite(start)) {
        const duration = next.getClip().duration
        start = loop ? ((start % duration) + duration) % duration : Math.min(Math.max(start, 0), duration)
        Object.assign(next, { time: start })
      } else if (loop) {
        const phaseOffset = (number * 0.37 + (team === 'away' ? 0.2 : 0)) % next.getClip().duration
        Object.assign(next, { time: phaseOffset })
        // Carry normalized stride phase across cyclic speed-band changes.
        if (previousClip && isStride(previousClip) && isStride(clip)) {
          const old = controller.actions[previousClip]
          Object.assign(next, { time: old.time / old.getClip().duration * next.getClip().duration })
        }
      }
      // Mocap Power_Kick_Shot stays at 1x with no stride/phase sync; IK is not applied to actions.
      if (key !== 'kick:power' && key !== 'dribble:mocap' && isStride(clip)) Object.assign(next, { timeScale: startTimeScale ?? clipTimeScale })
      else next.timeScale = startTimeScale ?? 1
      if (controllerChanged) {
        // Fresh model/controller: pose it at full weight in this frame instead of fading in from bind pose.
        next.weight = 1
        next.play()
      } else {
        // The machine can hold a one-shot with fade 0 after a handoff seed showed a different clip
        // for one frame; use the clip's normal crossfade instead of cutting/fading over 0 s.
        const crossfade = fade > 0 ? fade : transitionFade(clip)
        next.fadeIn(crossfade).play()
        if (previous && previous !== key) {
          const old = previous === 'kick:power' ? controller.powerKick : previous === 'pass:mocap' ? controller.live.pass : previous === 'dribble:mocap' ? controller.live.dribble : previous === 'touch:mocap' ? controller.live.touch : controller.actions[previousClip!]
          old.fadeOut(crossfade)
        }
      }
      active.current = key
      controller.footIK.reset()
    }
    const activeKey = active.current!
    const activeClip = logicalClip(activeKey)
    const current = activeKey === 'kick:power' ? controller.powerKick : activeKey === 'pass:mocap' ? controller.live.pass : activeKey === 'dribble:mocap' ? controller.live.dribble : activeKey === 'touch:mocap' ? controller.live.touch : controller.actions[activeClip]
    if (activeKey !== 'dribble:mocap' && isStride(activeClip) && step > 0) {
      const target = clipTimeScale || strideTimeScale(activeClip, groundSpeed)
      current.timeScale = THREE.MathUtils.damp(current.timeScale, target, LOCOMOTION_SYNC.damp, step)
    }
    const leanClip = step > 0 && LEAN_CLIPS.has(activeClip) && !hero && !activeKey.endsWith(':mocap')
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
    if (activeKey === 'touch:mocap' && current.time >= current.getClip().duration) touchActive.current = false
    // Render-only shoulder and upper-arm offsets; keep the derived Power_Kick mocap pose untouched.
    const shoulderPhase = current.getClip().duration > 0 ? current.time / current.getClip().duration : 0
    if (activeKey === 'kick:power' || activeKey.endsWith(':mocap')) {
      clavicleAngles.current = [0, 0]
      upperArmTwists.current = [0, 0]
    } else {
      for (const side of [0, 1] as const) {
        clavicleAngles.current[side] = dampClavicleAngle(clavicleAngles.current[side], clavicleMotion(activeClip, shoulderPhase, side), step)
        upperArmTwists.current[side] = dampClavicleAngle(upperArmTwists.current[side], upperArmTwistMotion(activeClip, shoulderPhase, side), step)
      }
    }
    controller.clavicles[0].rotation.set(0, clavicleAngles.current[0], 0)
    controller.clavicles[1].rotation.set(0, clavicleAngles.current[1], 0)
    controller.armTwists[0].rotation.set(0, upperArmTwists.current[0], 0)
    controller.armTwists[1].rotation.set(0, upperArmTwists.current[1], 0)
    // Runtime plant-foot lock/IK after the mixer pose, before rendering. Cyclic gaits only lock
    // while the turf speed actually matches their authored stance sweep; otherwise natural 1x
    // playback wins over dragging/pelvis-snapping the short rig.
    const gait = activeKey === 'dribble:mocap' ? null : activeClip in GAITS ? activeClip as CycleLocomotionClip : null
    const wasLocked = controller.footIK.isLocked('left') || controller.footIK.isLocked('right')
    const lockAllowed = !gait || isPlantLockFeasible(gait, groundSpeed, current.timeScale, wasLocked)
    controller.footIK.update(activeClip, step, !hero && !activeKey.endsWith(':mocap'), current.time, lockAllowed)
    controller.face(hero ? 'effort' : expressionFor(wanted, feeling), step, hero)
    // Publish the live playback for a possible handoff (FieldBot -> human) and for same-clip phase continuity.
    const activeLoop = activeKey === 'dribble:mocap' || (activeKey !== 'kick:power' && activeKey !== 'pass:mocap' && activeKey !== 'touch:mocap' && LOOPING_CLIPS.has(activeClip))
    const playbackTime = current.time
    const playbackDuration = current.getClip().duration
    const playbackTimeScale = current.timeScale
    const last = lastPlayback.current
    last.clip = activeClip
    last.time = playbackTime
    last.duration = playbackDuration
    last.timeScale = playbackTimeScale
    last.loop = activeLoop
    if (playbackRef) {
      const pb = playbackRef.current
      pb.clip = activeClip
      pb.time = playbackTime
      pb.duration = playbackDuration
      pb.timeScale = playbackTimeScale
      pb.loop = activeLoop
    }
    // Expose a read-only debug summary on the root for the animation debug tooling/tests.
    const animationState = {
      clip: activeClip,
      source: activeKey === 'kick:power' ? POWER_KICK_SOURCE : activeKey === 'pass:mocap' ? 'mocap:Side_Foot_Pass' : activeKey === 'dribble:mocap' ? 'mocap:Live_Dribble' : activeKey === 'touch:mocap' ? 'mocap:First_Touch' : 'procedural',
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
