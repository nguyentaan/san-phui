import { MathUtils, Vector3 } from 'three'
import type { GameRuntime } from '../core/GameRuntime'
import { keeperConfig as config, type Ratings } from './KeeperConfig'

type Actor = { x: number; z: number; side: number; facing?: number }
const observation = () => ({ x: 0, z: 0, vx: 0, vz: 0, facing: 0, side: 0, distance: 0 })

/** The goal plane is depth zero. Positive depth points into the field. */
export class KeeperVision {
  ball = new Vector3()
  velocity = new Vector3()
  spin = new Vector3()
  acceleration = new Vector3()
  bend = new Vector3()
  bendTime = 0
  players = Array.from({ length: 10 }, observation)
  count = 0
  screened = false
  cover = false
  controlled = false
  opponent = false
  attacker = Infinity
  approachSpeed = 0
  facingGoal = false
  angle = 0
  lane = 0
  private last = new WeakMap<object, { x:number; z:number }>()
  private previous = new Vector3()
  private age = 0

  observe(g: GameRuntime, team: number, line: number, dt: number) {
    const p = g.ballPosition, v = g.ballVelocity
    this.ball.set(line + team*p.x, p.y, -team*p.z)
    this.velocity.set(team*v.x, v.y, -team*v.z)
    // A strike from a slow or unseen ball is not a deflection acceleration spike.
    const wasMoving = this.previous.lengthSq() > 1 && this.age > 1e-4
    this.acceleration.subVectors(this.velocity, this.previous).multiplyScalar(1 / Math.max(0.001,dt))
    if (!wasMoving) this.acceleration.set(0, 0, 0)
    this.previous.copy(this.velocity)
    // Axial vectors flip under the mirrored local frame used by each keeper.
    if (g.ballAngularVelocity) this.spin.set(-team * g.ballAngularVelocity.x, -g.ballAngularVelocity.y, team * g.ballAngularVelocity.z)
    else this.spin.set(0, 0, 0)
    this.bendTime = g.curveTime || 0
    if (this.bendTime > 0) this.bend.set(-team*Math.cos(g.curveAngle)*g.curveAcceleration,0,-team*Math.sin(g.curveAngle)*g.curveAcceleration)
    this.controlled = !!g.controllingBall
    this.opponent = this.controlled ? team < 0 : team > 0 && this.attacker < 1.1 && p.y < 0.45 && this.velocity.length() < 6
    this.age += dt
  }

  scan(g: GameRuntime, team: number, line: number, width: number, depth: number, lateral: number) {
    const b = this.ball
    this.angle = Math.atan2(width/2-b.z,b.x) - Math.atan2(-width/2-b.z,b.x)
    this.screened = this.cover = this.facingGoal = false
    this.attacker = Infinity
    this.approachSpeed = this.count = this.lane = 0
    const field: readonly Actor[] = g.fieldPlayers ?? []
    for (let i = -1; i < field.length && this.count < this.players.length; i++) {
      const human = i < 0
      const actor = human ? g.playerPosition : field[i]
      if (!actor) continue
      const a = this.players[this.count++]
      const old = this.last.get(actor)
      a.x = line + team*actor.x
      a.z = -team*actor.z
      a.side = human ? 1 : field[i].side
      a.facing = human ? g.playerFacing : field[i].facing ?? 0
      const age = Math.max(1e-3, this.age)
      a.vx = old ? MathUtils.clamp((a.x-old.x)/age,-10,10) : 0
      a.vz = old ? MathUtils.clamp((a.z-old.z)/age,-10,10) : 0
      if (old) { old.x = a.x; old.z = a.z }
      else this.last.set(actor,{x:a.x,z:a.z})
      a.distance = Math.hypot(a.x-b.x,a.z-b.z)
      const ratio = (a.x-depth)/Math.max(0.01,b.x-depth)
      const gap = Math.abs(a.z-lateral-(b.z-lateral)*ratio)
      if (ratio > 0 && ratio < 0.93 && gap < 0.39) this.screened = true
      if (a.side === team) {
        if (ratio > 0 && ratio < 1 && gap < 1.25) this.cover = true
      } else {
        if (a.x < 5 && Math.abs(a.z) < width && a.distance > 1.3) this.lane = Math.sign(a.z-b.z)
        if (a.distance < this.attacker) {
          this.attacker = a.distance
          this.approachSpeed = -a.vx
          this.facingGoal = team*Math.sin(a.facing) < -0.45
        }
      }
    }
    if (!this.controlled && this.attacker < 1.1 && b.y < 0.45 && this.velocity.length() < 6) this.opponent = true
    this.age = 0
  }

  /** Intersect the internal angle bisector with the desired depth plane. */
  position(width: number, ratings: Ratings, skill: number, error: number) {
    const { x, z } = this.ball
    const near = MathUtils.smoothstep(7-x,0,5)
    const chip = this.velocity.y > 3 && this.ball.y > 0.65 && this.velocity.length() < 14
    const danger = !this.cover && this.opponent && Math.abs(z) < width &&
      (this.approachSpeed > -0.5 || this.facingGoal)
    const advance = danger && !chip ? 1.48 * ratings.oneOnOne/75 : 0.28
    const depth = MathUtils.clamp(Math.min(x-0.45, 0.96 + near*advance - (chip ? 0.58 : 0)),0.36,3.2)
    const half = width/2
    const left = Math.hypot(x,z+half), right = Math.hypot(x,z-half)
    const base = half * (left-right) / Math.max(0.01,left+right)
    const target = base + (z-base)*Math.min(1,depth/Math.max(0.1,x))
    const bias = error * (100-ratings.positioning)/20 + this.lane*0.08/skill
    return { depth, lateral: MathUtils.clamp(target+bias, -half+0.23, half-0.23), danger, chip }
  }
}

export const visionInterval = 1/config.tactics
