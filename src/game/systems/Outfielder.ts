import type { PlayerAnimationState, PlayerMotionSample, PlayerPlaybackSnapshot } from '../../shared/types/animation'

export class Outfielder {
  x = 0
  z = 0
  facing = 0
  cooldown = 0
  /** Last measured movement (m/s), used to lead passes into the runner's stride. */
  vx = 0
  vz = 0
  animation: PlayerAnimationState = { current: 'idle' }
  /** Last rendered playback of this player's AI avatar; `Squad.swap` carries it into a handoff. */
  readonly playbackRef: { current: PlayerPlaybackSnapshot } = {
    current: { clip: null, time: 0, duration: 1, timeScale: 1, loop: true },
  }
  /** Last measured motion sample of this player's AI avatar, captured for the handoff seed. */
  motion: PlayerMotionSample = { speed: 0, localRight: 0, localForward: 1, acceleration: 0, turnRate: 0 }
  /** Set when the body is moved in one step (handoff/swap): the avatar snaps instead of interpolating. */
  snap = false
  /**
   * Set with `snap` while a handoff waits for the human's player step in the paired frame: the
   * outgoing avatar keeps its rendered spot/rotation until `takeHandoff()` releases it, so the
   * human takes the receiver's spot and this body moves to the old human spot in the same frame.
   */
  snapPending = false

  get playback(): PlayerPlaybackSnapshot { return this.playbackRef.current }

  /** Copy the avatar's measured per-frame motion for a possible control handoff. */
  storeMotion(sample: PlayerMotionSample) {
    const m = this.motion
    m.speed = sample.speed
    m.localRight = sample.localRight
    m.localForward = sample.localForward
    m.acceleration = sample.acceleration
    m.turnRate = sample.turnRate
  }

  /** Clear the snap flag after the avatar body was moved to the new position in one step. */
  consumeSnap() {
    this.snap = false
  }

  readonly side: number
  number: number
  original: number
  readonly lane: number
  readonly depth: number
  constructor(side: number, number: number, lane: number, depth: number) {
    this.side = side
    this.original = this.number = number
    this.lane = lane
    this.depth = depth
    this.reset()
  }

  reset() {
    this.number = this.original
    this.x = this.side * this.depth
    this.z = this.lane
    this.facing = this.side * Math.PI / 2
    this.cooldown = 0
    this.vx = 0
    this.vz = 0
    this.animation.current = 'idle'
    this.playbackRef.current.clip = null
    this.playbackRef.current.time = 0
    this.playbackRef.current.duration = 1
    this.playbackRef.current.timeScale = 1
    this.playbackRef.current.loop = true
    this.motion.speed = 0
    this.motion.localRight = 0
    this.motion.localForward = 1
    this.motion.acceleration = 0
    this.motion.turnRate = 0
    this.snap = false
    this.snapPending = false
  }
}
