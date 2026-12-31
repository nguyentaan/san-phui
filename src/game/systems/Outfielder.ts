import type { PlayerAnimationState } from '../../shared/types/animation'

export class Outfielder {
  x = 0
  z = 0
  facing = 0
  cooldown = 0
  /** Last measured movement (m/s), used to lead passes into the runner's stride. */
  vx = 0
  vz = 0
  animation: PlayerAnimationState = { current: 'idle' }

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
  }
}
