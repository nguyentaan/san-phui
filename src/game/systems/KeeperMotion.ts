import { MathUtils } from 'three'
import type { GameRuntime } from '../core/GameRuntime'

const smooth = MathUtils.smoothstep

type Point = { x: number; y: number; z: number }

function keeperStep(z: number, ball: Point, velocity: Point, x: number, width: number, dt: number, skill: number, dribbled: boolean) {
  const flight = !dribbled && velocity.x > 3 ? (x - ball.x) / velocity.x : Infinity
  const tracking = flight > 0 && flight < 0.30
  const target = tracking ? ball.z + velocity.z * flight : ball.z * Math.min(0.48, 1.1 / Math.max(1, x - ball.x))
  const limit = width / 2 - 0.35
  const step = (tracking ? 2.65 : 1.9) * skill * dt
  return Math.max(-limit, Math.min(limit, z + Math.max(-step, Math.min(step, target - z))))
}

/** Fixed-step motion. Commit to one intercept and let the ball beat the keeper. */
export class KeeperMotion {
  z = 0
  y = 0.58
  roll = 0
  reach = 0
  high = 0
  stride = 0
  private phase = 0
  private elapsed = -1
  private start = 0
  private shift = 0
  private lean = 0
  private lift = 0
  private incoming = 0

  update(runtime: GameRuntime, x: number, width: number, dt: number, finished: boolean, skill = 1) {
    const { ballPosition: p, ballVelocity: v } = runtime
    // A ball at the human's feet is not a shot, however fast it runs.
    const flight = !runtime.controllingBall && v.x > 5 ? (x - p.x) / v.x : Infinity
    this.incoming = flight > 0 && flight < 2 ? this.incoming + dt : 0
    if (this.elapsed < 0) {
      if (finished) {
        this.z = MathUtils.damp(this.z, 0, 6, dt)
        this.stride = 0
        return
      }
      const next = keeperStep(this.z, p, v, x, width, dt, skill, runtime.controllingBall)
      const step = next - this.z
      this.phase += step * 11
      this.stride = MathUtils.damp(this.stride, Math.abs(step) > 0.001 ? Math.sin(this.phase) : 0, 16, dt)
      this.z = next
      this.y = 0.58 - 0.035 * Math.abs(this.stride)
      if (this.incoming < 0.14 || flight > 0.33 || flight <= 0) return
      const target = p.z + v.z * flight
      if (Math.abs(target) > width / 2 + 0.25) return
      const height = Math.max(0.17, p.y + v.y * flight - 4.905 * flight ** 2)
      const offset = target - this.z
      this.start = this.z
      this.elapsed = 0
      this.high = smooth(height, 0.55, 1.65)
      const wide = smooth(Math.abs(offset), 0.32, 1.25)
      this.lean = Math.sign(offset) * wide * (1.52 - this.high * 0.68)
      this.shift = MathUtils.clamp(offset * 0.43 * skill, -0.66 * skill, 0.66 * skill)
      this.lift = 0.36 * this.high + 0.09 * wide
    }

    this.elapsed += dt
    const t = this.elapsed
    const extend = smooth(t, 0.055, 0.33)
    const recover = smooth(t, 0.68, 1.18)
    const fall = smooth(t, 0.32, 0.62)
    const spread = Math.abs(this.lean) / 1.52
    const jump = MathUtils.clamp((t - 0.055) / 0.53, 0, 1)
    this.stride = 0
    this.reach = extend * (1 - recover)
    this.roll = this.lean * this.reach
    this.z = this.start + this.shift * smooth(t, 0.05, 0.5)
    this.y = 0.58 - 0.09 * Math.sin(Math.PI * Math.min(1, t / 0.13))
      + this.lift * 4 * jump * (1 - jump)
      - (0.29 * spread + 0.055) * (0.48 * extend + 0.52 * fall) * (1 - recover)
    if (t >= 1.18) {
      this.elapsed = -1
      this.incoming = 0
    }
  }
}