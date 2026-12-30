import { MathUtils, Vector3 } from 'three'
import { BALL_CONFIG as ball } from '../core/AssetConfig'
import { keeperConfig as config, saveConfig, type Ratings, type Technique } from './KeeperConfig'
import type { KeeperVision } from './KeeperVision'

const sample = () => ({ x: 0, y: 0, z: 0, time: 0, bounce: false })
const emptyScores = (): Record<Technique, number> => ({
  standingCatch: 0, lowCatch: 0, jumpCatch: 0, spreadBlock: 0, parry: 0,
  diveLowLeft: 0, diveLowRight: 0, diveHighLeft: 0, diveHighRight: 0,
})

export type SaveReach = {
  standing: number
  diving: number
  standingHeight: number
  divingHeight: number
  skill: number
}

const defaultReach: SaveReach = {
  standing: saveConfig.standingReach, diving: saveConfig.divingReach,
  standingHeight: saveConfig.standingHeight, divingHeight: saveConfig.divingHeight, skill: 1,
}

export class KeeperPrediction {
  samples = Array.from({ length: Math.ceil(config.horizon / config.interval) + 1 }, sample)
  count = 0
  plane = sample()
  target = sample()
  onGoal = false
  reachable = false
  standingReachable = false
  divingReachable = false
  allowedDiveReach = saveConfig.standingReach
  allowedHeight = saveConfig.standingHeight
  bounces = 0
  spinBent = false
  private v = new Vector3()
  private w = new Vector3()
  private c = new Vector3()

  /** Interpolated point where the sampled ball trajectory crosses the keeper's depth plane. */
  intercept(depth: number) {
    if (this.count <= 0) return null
    const first = this.samples[0]
    if (first.x <= depth) return { z: first.z, y: first.y, time: first.time }
    for (let i = 1; i < this.count; i++) {
      const a = this.samples[i - 1], b = this.samples[i]
      if (b.x > depth) continue
      const span = a.x - b.x
      const f = span > 1e-5 ? (a.x - depth) / span : 0
      return { z: a.z + (b.z - a.z) * f, y: a.y + (b.y - a.y) * f, time: a.time + (b.time - a.time) * f }
    }
    return null
  }

  predict(view: KeeperVision, depth: number, lateral: number, momentum: number, delay: number,
    width: number, height: number, halfWidth: number, reach: SaveReach = defaultReach) {
    const v = this.v.copy(view.velocity)
    const w = this.w.copy(view.spin)
    const dt = config.interval
    const prep = saveConfig.preparationDuration
    const extension = saveConfig.timeToHandContact
    const safety = saveConfig.reachSafety
    let { x, y, z } = view.ball
    this.onGoal = this.reachable = this.standingReachable = this.divingReachable = false
    this.count = this.bounces = 0
    this.spinBent = false
    this.plane.time = this.target.time = Infinity
    this.allowedDiveReach = reach.standing
    this.allowedHeight = reach.standingHeight
    let best = Infinity
    for (let i = 0; i < this.samples.length; i++) {
      const t = i * dt
      const s = this.samples[this.count++]
      s.x = x; s.y = y; s.z = z; s.time = t; s.bounce = false
      const bend = Math.min(dt, Math.max(0, view.bendTime - t))
      v.addScaledVector(view.bend, bend)
      // Spin is only supplied as a gentle Magnus nudge when no scripted curve is active.
      if (view.bendTime <= 0 && y > ball.radius * 1.4 && view.spin.lengthSq() > 36) {
        this.c.crossVectors(view.spin, v).multiplyScalar(-0.0011 * dt)
        v.add(this.c)
        this.spinBent = true
      }
      // The observed acceleration is folded into the first short window to follow deflections quickly.
      if (t < 0.12 && Number.isFinite(view.acceleration.x)) {
        v.addScaledVector(view.acceleration, dt * 0.25 * (1 - t / 0.12))
      }
      // Coulomb friction while the ball slides on the pitch, using the observed angular velocity.
      // Once contact slip reaches zero the ball rolls and only damping slows it.
      if (y <= ball.radius + 0.015) {
        const ux = v.x + w.z * ball.radius
        const uz = v.z - w.x * ball.radius
        const slip = Math.hypot(ux, uz)
        if (slip > 0.04) {
          const decel = Math.min(slip, ball.friction * config.gravity * dt)
          const ax = -decel * ux / slip
          const az = -decel * uz / slip
          v.x += ax
          v.z += az
          w.x += -(5 / (2 * ball.radius)) * az
          w.z += (5 / (2 * ball.radius)) * ax
        }
      }
      const next = x + v.x * dt
      const nextY = y + v.y * dt - config.gravity * dt * dt / 2
      const nextZ = z + v.z * dt
      if (Math.abs(nextZ) > halfWidth + ball.radius) break
      if (next <= 0 && x > 0) {
        const f = x / (x - next)
        this.plane.x = 0
        this.plane.time = t + f * dt
        this.plane.y = Math.max(ball.radius, y + (nextY - y) * f)
        this.plane.z = z + (nextZ - z) * f
        this.onGoal = Math.abs(this.plane.z) + ball.radius < width / 2 && this.plane.y + ball.radius < height
        break
      }
      const gap = Math.abs(x - depth)
      const side = Math.abs(z - lateral - momentum * Math.min(0.09, t))
      const excess = Math.max(0, side - reach.standing, y - reach.standingHeight)
      const cost = gap + 0.24 * side + 0.12 * excess
      if (gap < 0.68 && y <= height + 0.45 && t >= Math.max(0, delay * 0.4) && cost < best) {
        best = cost
        Object.assign(this.target, s)
      }
      x = next; y = nextY; z = nextZ
      v.y -= config.gravity * dt
      if (y <= ball.radius) {
        y = ball.radius
        if (v.y < -1) {
          s.bounce = true
          this.bounces++
          v.y *= -ball.restitution
          const friction = Math.min(0.2, ball.friction * v.y / Math.max(1, Math.hypot(v.x, v.z)))
          v.x *= 1 - friction
          v.z *= 1 - friction
        } else {
          v.y = 0
        }
      }
      v.multiplyScalar(1 / (1 + ball.linearDamping * dt))
      w.multiplyScalar(1 / (1 + ball.angularDamping * dt))
    }
    if (!Number.isFinite(this.target.time)) return
    const t = this.target.time
    const available = Math.max(0, t - delay - prep)
    const reachRatio = MathUtils.clamp(available / extension, 0, 1)
    const sideNeed = Math.abs(this.target.z - lateral - momentum * Math.min(0.09, t))
    const heightNeed = this.target.y
    const allowedDive = reach.standing + (reach.diving - reach.standing) * (0.15 + 0.85 * reachRatio)
    const allowedHeight = reach.standingHeight + (reach.divingHeight - reach.standingHeight) * (0.25 + 0.75 * reachRatio)
    this.allowedDiveReach = allowedDive
    this.allowedHeight = allowedHeight
    const enoughTime = available >= 0.035
    this.standingReachable = enoughTime && sideNeed <= reach.standing + safety && heightNeed <= reach.standingHeight + safety
    this.divingReachable = enoughTime && sideNeed <= allowedDive + safety && heightNeed <= allowedHeight + safety
    this.reachable = this.divingReachable || this.standingReachable
  }
}

export class SaveChoice {
  scores: Record<Technique, number> = emptyScores()
  action: Technique | null = null
  reason = ''
  rejected: string[] = []

  /** Late or desperate attempt toward a point already inside the keeper's full physical reach. */
  desperate(view: KeeperVision, offset: number, ratings: Ratings, balance: number, height: number, time: number) {
    const s = emptyScores()
    this.scores = s
    this.action = null
    this.rejected = []
    this.reason = ''
    const cfg = saveConfig
    const speed = view.velocity.length()
    const side = Math.abs(offset)
    const dir = offset < 0 ? -1 : 1
    const handling = MathUtils.clamp(ratings.handling / 100, 0, 1)
    const catchLimit = cfg.catchMaxSpeed * (0.78 + handling * 0.44) * MathUtils.clamp(balance, 0.55, 1)
    const parryNeeded = speed > catchLimit || balance < 0.64
    const standingSide = side <= cfg.standingReach + cfg.reachSafety
    const standingHeight = height <= cfg.standingHeight + cfg.reachSafety
    const low = height <= cfg.lowDiveHeight
    const jumpZone = height >= cfg.highDiveHeight || height > cfg.standingHeight * 0.86
    if (time <= cfg.spreadTime && height < 1.15 && side <= cfg.spreadReach) s.spreadBlock = 0.95
    if (standingSide) {
      if (standingHeight) {
        if (parryNeeded) s.parry = 0.9
        else if (jumpZone) s.jumpCatch = 0.85
        else if (low) s.lowCatch = 0.86
        else s.standingCatch = 0.84
      } else {
        s.jumpCatch = 0.86
        if (parryNeeded) s.parry = 0.82
      }
    } else if (standingHeight && side <= cfg.spreadReach) {
      s.spreadBlock = Math.max(s.spreadBlock, 0.7)
    }
    if (height <= (cfg.lowDiveHeight + cfg.highDiveHeight) / 2) {
      if (dir < 0) s.diveLowLeft = 0.83
      else s.diveLowRight = 0.83
    } else {
      if (dir < 0) s.diveHighLeft = 0.83
      else s.diveHighRight = 0.83
    }
    let best: Technique | null = null
    for (const key of Object.keys(s) as Technique[]) {
      if (s[key] > (best ? s[best] : 0)) best = key
    }
    this.action = best
    if (!best) {
      this.reason = 'no legal desperate action'
      return null
    }
    const detail = best === 'spreadBlock' ? 'late close-range block'
      : best.startsWith('dive') ? `${height <= cfg.lowDiveHeight ? 'low' : 'high'} desperate dive (${side.toFixed(2)})`
      : best === 'parry' ? `late parry (${speed.toFixed(1)} > ${catchLimit.toFixed(1)})`
      : best === 'jumpCatch' ? `late jump catch (height ${height.toFixed(2)})`
      : best === 'lowCatch' ? `late low catch (height ${height.toFixed(2)})`
      : `late standing catch (height ${height.toFixed(2)})`
    this.reason = `${best}: ${detail}`
    return best
  }

  choose(path: KeeperPrediction, view: KeeperVision, offset: number, ratings: Ratings, balance: number) {
    const s = emptyScores()
    this.scores = s
    this.action = null
    this.rejected = []
    this.reason = ''
    const { y, time } = path.target
    const cfg = saveConfig
    const speed = view.velocity.length()
    const side = Math.abs(offset)
    const dir = offset < 0 ? -1 : 1
    const prep = cfg.preparationDuration
    const available = time - prep
    const close = time <= cfg.spreadTime || (view.opponent && view.attacker < 1.3)
    const low = y <= cfg.lowDiveHeight
    const high = y >= cfg.highDiveHeight
    const standingSide = side <= cfg.standingReach + cfg.reachSafety
    const standingHeight = y <= cfg.standingHeight + cfg.reachSafety
    const canStand = standingSide && standingHeight && available >= 0.025
    const canJump = standingSide && y <= path.allowedHeight + cfg.reachSafety && available >= 0.03
    const canSpread = close && y < 1.15 && side <= cfg.spreadReach
    const canDive = path.divingReachable && side > cfg.standingReach - cfg.reachSafety
    const handling = MathUtils.clamp(ratings.handling / 100, 0, 1)
    const catchLimit = cfg.catchMaxSpeed * (0.78 + handling * 0.44) * MathUtils.clamp(balance, 0.55, 1)
    const parryNeeded = speed > catchLimit || balance < 0.64
    const fail = (why: string) => { this.rejected.push(why) }
    const reject = (why: string) => this.rejected.push(why)

    if (!Number.isFinite(time) || time <= 0) {
      fail('no predicted interception window')
      return null
    }
    if (!path.onGoal) {
      fail('ball predicted to miss the goal')
      return null
    }
    if (close) s.spreadBlock = canSpread ? 0.97 : 0
    if (!canSpread && close) reject(`spreadBlock: height ${y.toFixed(2)} or offset ${side.toFixed(2)} outside spread reach`)
    const jumpZone = high || y > cfg.standingHeight * 0.86
    const handsReach = standingSide && canJump
    if (handsReach && parryNeeded) {
      s.parry = 0.9 + Math.min(0.08, (speed - catchLimit) * 0.01)
      reject(`standingCatch: ball speed ${speed.toFixed(1)} above catch limit ${catchLimit.toFixed(1)}`)
      reject(`lowCatch: ball speed ${speed.toFixed(1)} above catch limit ${catchLimit.toFixed(1)}`)
      reject(`jumpCatch: ball speed ${speed.toFixed(1)} above catch limit ${catchLimit.toFixed(1)}`)
    } else if (handsReach && jumpZone) {
      s.jumpCatch = 0.84 + 0.1 * handling
      reject(`standingCatch: ball height ${y.toFixed(2)} beyond standing height ${cfg.standingHeight.toFixed(2)}`)
      reject('lowCatch: ball above low catch height')
      reject('parry: ball speed within safe catch limit')
    } else if (canStand && low) {
      s.lowCatch = 0.88 + 0.09 * handling
      reject('standingCatch: low ball handled as lowCatch')
      reject('jumpCatch: ball below jump height threshold')
      reject('parry: ball speed within safe catch limit')
    } else if (canStand) {
      s.standingCatch = 0.86 + 0.1 * handling
      reject('lowCatch: ball above low catch height')
      reject('jumpCatch: ball below jump height threshold')
      reject('parry: ball speed within safe catch limit')
    } else {
      if (!standingSide) {
        reject(`standingCatch: lateral offset ${side.toFixed(2)} beyond standing reach ${cfg.standingReach.toFixed(2)}`)
        reject(`lowCatch: lateral offset ${side.toFixed(2)} beyond standing reach ${cfg.standingReach.toFixed(2)}`)
        reject(`jumpCatch: lateral offset ${side.toFixed(2)} beyond standing reach ${cfg.standingReach.toFixed(2)}`)
        reject(`parry: lateral offset ${side.toFixed(2)} beyond standing reach ${cfg.standingReach.toFixed(2)}`)
      } else if (jumpZone) {
        reject(`jumpCatch: ball height ${y.toFixed(2)} or timing outside timed vertical reach`)
        reject(`standingCatch: ball height ${y.toFixed(2)} beyond standing height ${cfg.standingHeight.toFixed(2)}`)
      } else if (!standingHeight) {
        reject(`standingCatch: ball height ${y.toFixed(2)} beyond standing height ${cfg.standingHeight.toFixed(2)}`)
      }
      if (available < 0.025) reject('standing save: not enough time after reaction and preparation')
    }
    if (canDive) {
      // Low points outside standing reach use a low dive; elevated points use a high dive.
      const lowDive = y <= (cfg.lowDiveHeight + cfg.highDiveHeight) / 2
      const score = Math.min(1, 0.82 + side * 0.06 + Math.min(0.08, available * 0.12)) * MathUtils.clamp(balance, 0.6, 1)
      if (lowDive) {
        if (dir < 0) s.diveLowLeft = score
        else s.diveLowRight = score
        reject('diveHigh: ball below low/high dive threshold')
      } else {
        if (dir < 0) s.diveHighLeft = score
        else s.diveHighRight = score
        reject('diveLow: ball above low/high dive threshold')
      }
    } else {
      const why = !path.divingReachable
        ? `dive: target outside timed diving reach (offset ${side.toFixed(2)}, height ${y.toFixed(2)}, time ${time.toFixed(2)}s)`
        : 'dive: ball within standing reach, standing save preferred'
      reject(why)
    }

    let best: Technique | null = null
    for (const key of Object.keys(s) as Technique[]) {
      if (s[key] > (best ? s[best] : 0)) best = key
    }
    this.action = best
    if (!best) {
      this.reason = this.rejected[0] ?? 'no legal save action'
      return null
    }
    const detail = best === 'parry'
      ? `fast or off-balance ball (${speed.toFixed(1)} > ${catchLimit.toFixed(1)})`
      : best.includes('Dive') || best.includes('dive')
        ? `${y <= cfg.lowDiveHeight ? 'low' : 'high'} point outside standing reach (${side.toFixed(2)} > ${cfg.standingReach.toFixed(2)})`
        : best === 'spreadBlock'
          ? 'close range or little time, blocking space'
          : best === 'jumpCatch'
            ? `elevated central ball (height ${y.toFixed(2)})`
            : best === 'lowCatch'
              ? `low ball within standing reach (height ${y.toFixed(2)})`
              : `ball within standing reach at height ${y.toFixed(2)}`
    this.reason = `${best}: ${detail}`
    return best
  }
}
