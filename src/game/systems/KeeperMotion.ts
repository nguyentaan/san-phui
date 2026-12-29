import type { Outcome } from './KeeperHandling'
import { MathUtils } from 'three'
import { DEFAULT_PITCH } from '../core/GameConfig'
import { getFieldBounds } from '../core/FieldBounds'
import { PLAYER_ASSET_CONFIG } from '../core/AssetConfig'
import type { GameRuntime } from '../core/GameRuntime'
import { match } from './Match'
import { keeperRestart, type Restart } from './Restarts'
import {
  approach, keeperAttributes, keeperConfig as cfg, profile, isValidKeeperTransition, saveStateFor,
  type Delivery, type KeeperState, type SavePhase, type Technique,
} from './KeeperConfig'
import { KeeperVision, visionInterval } from './KeeperVision'
import { KeeperPrediction, SaveChoice, type SaveReach } from './KeeperPrediction'

const { smoothstep, clamp, damp, lerp } = MathUtils
const field = getFieldBounds(DEFAULT_PITCH)

export type TransitionLog = { time: number; from: KeeperState; to: KeeperState; reason: string }

export class KeeperMotion {
  readonly view = new KeeperVision()
  readonly path = new KeeperPrediction()
  readonly choice = new SaveChoice()
  readonly ratings = { ...keeperAttributes }
  seed = 1729
  state: KeeperState = 'READY'
  previousState: KeeperState = 'READY'
  stateElapsed = 0
  stateDurations: Partial<Record<KeeperState, number>> = {}
  technique: Technique | null = null
  selectedAction: Technique | null = null
  lastSaveAction: Technique | null = null
  decisionReason = ''
  rejectedReasons: string[] = []
  transitionLog: TransitionLog[] = []
  invalidTransitions = 0
  locked = false
  savePhase: SavePhase = 'none'
  savePhases: SavePhase[] = []
  animationProgress = 0
  prepBlend = 0
  delivery: Delivery | null = null
  windup = 0
  advance = 0
  carry = 0
  follow = 0
  scoop = 0
  yaw = 0
  z = 0
  y = 0.58
  roll = 0
  reach = 0
  high = 0
  stride = 0
  forward = 0
  lateral = 0
  ready = 0
  fatigue = 0
  aim = 0
  targetDepth = 1
  targetZ = 0
  baseZ = 0
  reaction = 0
  delay = 0
  outcome: Outcome | null = null
  contacts = 0
  catchable = false
  attempts = 0
  events = 0
  skill = 1
  line: number = field.halfLength
  height: number = DEFAULT_PITCH.goalHeight
  halfWidth: number = field.halfWidth
  reachStanding = cfg.save.standingReach
  reachDiving = cfg.save.divingReach
  diveDir = 0
  diveShift = 0
  private clock = 0
  private scan = 0
  private gait = 0
  private shift = 0
  private start = 0
  private lift = 0
  private incoming = false
  private dribbled = false
  private error = 0
  private strike = -1
  private heldTime = 0
  private lastDirection = 0
  private lastSpeed = 0
  private startDepth = 1
  private team = -1
  private stanceReady = 0
  private saveElapsed = 0
  private prepTime = 0
  private extendTime = 0
  private contactAt = 0
  private landingAt = 0
  private recoveryAt = 0
  private finishAt = 0
  private landingDuration = 0
  private recoveryDuration = 0
  private lastPhase: SavePhase = 'none'

  get animation() {
    switch (this.state) {
      case 'PREPARE_SAVE': return 'prepareSave'
      case 'DIVING_LOW_LEFT': return 'diveLowLeft'
      case 'DIVING_LOW_RIGHT': return 'diveLowRight'
      case 'DIVING_HIGH_LEFT': return 'diveHighLeft'
      case 'DIVING_HIGH_RIGHT': return 'diveHighRight'
      case 'STANDING_CATCH': return this.selectedAction === 'lowCatch' ? 'lowCatch' : 'standingCatch'
      case 'JUMP_CATCH': return 'jumpCatch'
      case 'SPREAD_BLOCK': return 'spreadBlock'
      case 'PARRY': return 'parry'
      case 'LANDING': return this.lastSaveAction?.includes('dive') ? 'diveLanding' : 'landing'
      case 'RECOVERY': return 'groundRecovery'
      case 'HOLDING_BALL': return this.carry > 0.5 ? 'holdingBall' : 'catch'
      case 'DISTRIBUTION': return this.delivery ? `distribution_${this.delivery}` : 'distribution'
      default: break
    }
    if (this.state === 'READY') return this.ready > 0.35 ? 'readyStance' : 'idle'
    if (Math.abs(this.lateral) > Math.max(0.15, Math.abs(this.forward))) return this.lateral > 0 ? 'shuffleRight' : 'shuffleLeft'
    if (this.forward < -0.15) return 'backpedal'
    if (this.forward > 3.2) return 'sprint'
    if (this.forward > 1.7) return 'jog'
    if (this.forward > 0.15) return 'walk'
    return this.state === 'TRACKING' ? 'tracking' : this.state.toLowerCase()
  }

  private transition(next: KeeperState, reason: string) {
    if (next === this.state) return true
    if (!isValidKeeperTransition(this.state, next)) {
      this.invalidTransitions++
      return false
    }
    this.previousState = this.state
    this.stateDurations[this.state] = this.stateElapsed
    this.state = next
    this.stateElapsed = 0
    this.transitionLog.push({ time: Number(this.clock.toFixed(2)), from: this.previousState, to: next, reason })
    if (this.transitionLog.length > 96) this.transitionLog.shift()
    return true
  }

  private position(next: KeeperState, reason: string) {
    if (next === this.state) return
    if (this.stateElapsed < 0.10 && (next === 'TRACKING' || next === 'POSITIONING')) return
    this.transition(next, reason)
  }

  private random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  releaseError() {
    return (this.random() - 0.5) * (100 - this.ratings.distribution) * 0.002
  }

  private observeShot(id: number, dt: number) {
    const v = this.view.velocity
    const direction = Math.atan2(v.z, -v.x)
    // A dribble knocked ahead is not a shot: keep closing it down until someone strikes it.
    if (this.view.controlled) this.dribbled = true
    else if (id !== this.strike) this.dribbled = false
    const moving = !this.view.controlled && !this.dribbled && v.x < -1 && this.view.ball.x > 0
    const deflected = this.incoming && (Math.abs(direction - this.lastDirection) > 0.28 || Math.abs(v.x - this.lastSpeed) > 4)
    if (moving && (!this.incoming || deflected || this.strike !== id)) {
      const a = this.ratings, level = profile(this.skill)
      const uncertainty = (this.random() - 0.5) * 2
      this.error = uncertainty * level.error * (1.7 - a.decisionMaking / 100)
      const difficulty = 0.30 + (75 - a.reflexes) / 65 + this.fatigue * 0.24 + Number(this.view.screened) * 0.4 +
        Number(deflected) * 0.28 + Math.abs(this.yaw) * 0.16 + Math.abs(this.lateral) * 0.04 +
        Math.abs(uncertainty) * 0.19 - this.ready * a.anticipation / 500
      this.delay = level.min + (level.max - level.min) * clamp(difficulty, 0, 1)
      this.reaction = this.delay
      this.events++
      this.scan = 0
    }
    this.strike = id
    this.incoming = moving
    this.lastSpeed = v.x
    this.lastDirection = direction
    if (moving && this.reaction > 0 && this.reaction <= dt) this.scan = 0
    this.reaction = moving ? Math.max(0, this.reaction - dt) : 0
  }

  private predict(depth: number, width: number) {
    const a = this.ratings
    const skill = Math.min(1.2, Math.max(0.7, this.skill))
    const reach: SaveReach = {
      standing: cfg.save.standingReach * (0.90 + 0.10 * a.diving / 75) * Math.min(1.08, 0.92 + 0.08 * skill),
      diving: cfg.save.divingReach * clamp(0.82 + 0.18 * (a.diving / 75) * skill, 0.72, 1.22),
      standingHeight: cfg.save.standingHeight * (0.88 + 0.12 * a.jumping / 75),
      divingHeight: cfg.save.divingHeight * (0.86 + 0.14 * a.jumping / 75) * Math.min(1.12, 0.90 + 0.10 * skill),
      skill: this.skill,
    }
    this.reachStanding = reach.standing
    this.reachDiving = reach.diving
    this.path.predict(this.view, depth, this.z, this.lateral, this.reaction, width, this.height, this.halfWidth, reach)
  }

  private tactics(width: number, depth: number) {
    const view = this.view, a = this.ratings
    const target = view.position(width, a, this.skill, this.incoming ? 0 : this.error)
    this.baseZ = target.lateral
    if (this.incoming) return
    this.targetDepth = target.depth
    this.targetZ = target.lateral
    const gap = view.ball.x - depth
    const distance = Math.hypot(gap, view.ball.z - this.z)
    const loose = !view.controlled && view.ball.y < 0.55 && view.attacker > 1.25
    const race = distance / (cfg.sprint * a.sprintSpeed / 75) + 0.13 < view.attacker / Math.max(4, view.approachSpeed)
    const rush = !this.incoming && loose && race && !view.cover && gap > 0 && view.ball.x < 4.8 && Math.abs(view.ball.z) < width * 0.83
    if (view.opponent && gap > 0 && gap < 3 && view.ball.y < 0.52) {
      // Meet the next touch, allowing for a diagonal run across the goal.
      const lead = Math.min(0.24, gap / Math.max(4, -view.velocity.x))
      const lane = view.ball.z + clamp(view.velocity.z * lead, -1.25, 1.25)
      this.targetZ = clamp(lane, -width / 2, width / 2)
      this.targetDepth = clamp(view.ball.x - 0.48, 0.45, view.cover ? 1.45 : 2.5)
      this.position('POSITIONING', distance < 2.2 ? 'collect loose ball' : 'close down attacker')
    } else if (rush || (target.danger && distance < 1.5)) {
      this.targetDepth = Math.min(4.4, Math.max(0.36, view.ball.x - 0.32))
      this.targetZ = clamp(view.ball.z, -width / 2, width / 2)
      this.position('POSITIONING', rush ? 'rush loose ball' : 'narrow angle')
    } else if (target.chip || gap < 0 || depth > target.depth + 0.4) {
      this.targetDepth = target.depth
      this.position('POSITIONING', 'drop back')
    } else if (Math.abs(this.targetZ - this.z) > 0.16 || (target.danger && view.facingGoal)) {
      this.position('TRACKING', 'track ball and attacker')
    } else {
      this.position('READY', 'hold ready stance')
    }
    this.path.count = 0
    this.path.reachable = this.path.onGoal = false
    this.path.standingReachable = this.path.divingReachable = false
    this.path.target.time = this.path.plane.time = Infinity
  }

  private decide(depth: number, width: number) {
    const view = this.view
    if (!this.incoming) {
      const gap = Math.hypot(view.ball.x - depth, view.ball.z - this.z)
      if (view.opponent && gap < 0.95 && view.ball.x > depth && this.ready > 0.4 && view.approachSpeed > 1) {
        const offset = view.ball.z - this.z
        if (Math.abs(offset) > 0.4) {
          this.choice.scores.spreadBlock = 1
          this.decisionReason = 'spreadBlock: close attacker, little time to react'
          this.rejectedReasons = ['standingCatch: close attacker', 'parry: close attacker', 'dive: close attacker']
          this.commit('spreadBlock', offset, 0.25, cfg.save.spreadTime)
        }
      }
      return
    }
    const target = this.path.target
    if (!Number.isFinite(target.time) || this.reaction > 0) return
    const t = target.time
    const a = this.ratings
    const error = this.error * (1 + this.path.bounces * 0.12) * (1.35 - a.composure / 200)
    const offset = target.z + error - this.z
    this.targetZ = clamp(this.z + 0.19 * offset, -width / 2 + 0.18, width / 2 - 0.18)
    this.targetDepth = depth
    if (t > cfg.save.maxExtensionDuration + cfg.save.preparationDuration + 0.02) {
      if (this.state !== 'TRACKING') this.transition('TRACKING', 'tracking shot flight')
      this.decisionReason = `tracking flight: ${t.toFixed(2)}s to interception`
      this.rejectedReasons = []
      return
    }
    if (t < -0.04) {
      this.decisionReason = 'no save: interception window already passed'
      return
    }
    const balance = clamp(1 - Math.abs(this.roll) * 0.12 - Math.abs(this.yaw) * 0.12 - this.fatigue * 0.12, 0.72, 1)
    const action = this.choice.choose(this.path, view, offset, a, balance)
    this.decisionReason = action ? this.choice.reason : `no save: ${this.choice.reason}`
    this.rejectedReasons = this.choice.rejected.slice(0, 10)
    if (action) this.commit(action, offset, target.y, t)
  }

  private commit(action: Technique, offset: number, height: number, timeToTarget: number) {
    const cfgSave = cfg.save
    const dive = action.startsWith('dive')
    const dir = offset < 0 ? -1 : 1
    this.selectedAction = action
    this.technique = action
    this.locked = true
    this.attempts++
    this.saveElapsed = 0
    this.start = this.z
    this.aim = dir || 1
    this.high = smoothstep(height, 0.55, 1.65)
    this.diveDir = dive ? dir : 0
    this.outcome = null
    this.catchable = false
    this.savePhases = []
    this.lastPhase = 'none'
    const targetTime = Math.max(0.06, timeToTarget)
    const wantedPrep = action === 'spreadBlock' ? cfgSave.preparationDuration * 0.5 : cfgSave.preparationDuration
    this.prepTime = Math.min(wantedPrep, Math.max(0.02, targetTime * 0.4))
    this.extendTime = clamp(targetTime - this.prepTime, cfgSave.minExtensionDuration, cfgSave.maxExtensionDuration)
    this.contactAt = this.prepTime + this.extendTime
    const hold = action === 'spreadBlock' || action === 'parry' ? cfgSave.contactHold * 0.55 : cfgSave.contactHold
    this.landingAt = this.contactAt + hold
    this.landingDuration = cfgSave.landingDuration * (dive ? 1 : action === 'jumpCatch' ? 0.82 : 0.58)
    this.recoveryDuration = cfgSave.recoveryDuration * (dive ? 1 : action === 'spreadBlock' ? 0.78 : 0.48) *
      (1.7 - this.ratings.recovery / 100 + this.fatigue * 0.4 + Math.abs(this.lateral) * 0.04) / Math.sqrt(Math.max(0.6, this.skill))
    this.recoveryAt = this.landingAt + this.landingDuration
    this.finishAt = this.recoveryAt + this.recoveryDuration
    const ability = dive ? clamp(0.82 + 0.18 * (this.ratings.diving / 75) * Math.min(1.2, this.skill), 0.72, 1.16) : 1
    const armReach = Math.max(0.1, cfgSave.armReachDive)
    const maxShiftByTime = cfgSave.lateralDiveSpeed * this.extendTime / 1.5
    const maxShift = Math.min(cfgSave.diveShiftCap, maxShiftByTime)
    this.shift = dive ? dir * clamp(Math.abs(offset) - armReach, 0, maxShift) * ability : clamp(offset, -0.22, 0.22) * 0.6
    this.diveShift = this.shift
    const jumpAbility = this.ratings.jumping / 75
    const jumpWindow = cfgSave.verticalDiveSpeed * this.extendTime * 2 / Math.PI
    if (action === 'diveHighLeft' || action === 'diveHighRight' || action === 'jumpCatch') {
      const desired = action === 'jumpCatch' ? clamp(height - 1.1, 0.14, 0.74) : clamp(height - 1.0, 0.2, 0.78)
      this.lift = Math.min(desired * jumpAbility, jumpWindow)
    } else {
      this.lift = 0
    }
    this.forward = 0
    this.lateral = 0
    this.transition('PREPARE_SAVE', `${action}: ${this.decisionReason || 'committed save'}`)
  }

  private phaseAt(t: number): SavePhase {
    if (t < this.prepTime) return 'preparation'
    if (t < this.prepTime + this.extendTime * 0.28) return 'pushOff'
    if (t < this.contactAt - 0.015) return 'extension'
    if (t < this.landingAt) return 'contact'
    if (t < this.recoveryAt) return 'landing'
    return 'recovery'
  }

  private poseSave() {
    const cfgSave = cfg.save
    const action = this.selectedAction
    if (!action) return
    const t = this.saveElapsed
    const dive = this.diveDir !== 0
    const extension = smoothstep(t, this.prepTime, this.contactAt)
    const recover = smoothstep(t, this.recoveryAt, this.finishAt)
    const rise = t <= this.contactAt
      ? Math.sin(Math.PI / 2 * clamp((t - this.prepTime) / Math.max(0.001, this.extendTime), 0, 1))
      : t <= this.landingAt ? 1 : 1 - smoothstep(t, this.landingAt, this.recoveryAt)
    const settle = smoothstep(t, this.landingAt, this.recoveryAt)
    const standY = 0.60 - 0.04 * this.ready
    const groundY = dive ? cfgSave.landingHeightDive
      : action === 'spreadBlock' ? 0.54 * PLAYER_ASSET_CONFIG.scale
      : action === 'jumpCatch' ? cfgSave.landingHeightStand
      : action === 'lowCatch' ? 0.47 * PLAYER_ASSET_CONFIG.scale
      : action === 'parry' ? lerp(0.54, 0.48, 1 - this.high) * PLAYER_ASSET_CONFIG.scale
      : standY
    const drop = standY - groundY
    const prepProgress = clamp(t / Math.max(0.001, this.prepTime), 0, 1)
    const prepBlend = t <= this.prepTime ? prepProgress
      : 1 - smoothstep(t, this.prepTime, this.prepTime + Math.max(0.001, this.extendTime) * 0.5)
    this.prepBlend = prepBlend
    const prepDrop = prepBlend * 0.09
    const baseY = dive || action === 'spreadBlock' || action === 'jumpCatch' || action === 'lowCatch'
      ? standY + this.lift * rise - drop * (0.72 * extension + 0.28 * settle) - prepDrop
      : standY - drop * extension - prepDrop
    this.reach = extension * (1 - recover)
    this.roll = dive
      ? this.aim * (0.80 + 0.22 * (1 - this.high)) * extension * (1 - recover)
      : action === 'spreadBlock' ? this.aim * 0.34 * extension * (1 - recover)
      : 0
    this.y = Math.max(cfgSave.landingHeightDive, lerp(baseY, standY, recover))
    // Coil slightly away from the ball side during preparation, then push through.
    this.z = this.start + this.shift * extension - this.aim * (dive ? 0.055 : 0.03) * prepBlend
    this.scoop = action === 'lowCatch' ? extension * (1 - recover) : 0
    this.stride = damp(this.stride, 0, 18, 1 / 60)
    this.forward = 0
    this.lateral = 0
    this.animationProgress = this.state === 'PREPARE_SAVE' ? clamp(t / Math.max(0.001, this.prepTime), 0, 1)
      : this.state === 'LANDING' ? clamp((t - this.landingAt) / Math.max(0.001, this.recoveryAt - this.landingAt), 0, 1)
      : this.state === 'RECOVERY' ? clamp((t - this.recoveryAt) / Math.max(0.001, this.finishAt - this.recoveryAt), 0, 1)
      : clamp((t - this.prepTime) / Math.max(0.001, this.landingAt - this.prepTime), 0, 1)
    const phase = this.phaseAt(t)
    if (phase !== this.lastPhase) {
      this.savePhase = phase
      this.savePhases.push(phase)
      this.lastPhase = phase
    }
  }

  private finishSave() {
    this.lastSaveAction = this.selectedAction
    this.technique = null
    this.selectedAction = null
    this.locked = false
    this.savePhase = 'none'
    this.lastPhase = 'none'
    this.reach = 0
    this.roll = 0
    this.scoop = 0
    this.diveDir = 0
    this.lift = 0
    this.shift = 0
    this.diveShift = 0
    this.animationProgress = 0
    this.prepBlend = 0
    const phase = match.getState().phase
    const held = phase.kind === 'restart' && phase.restart.team === this.team && keeperRestart(phase.restart)
    this.transition(held ? 'HOLDING_BALL' : 'READY', 'save sequence complete')
    if (this.state === 'READY') {
      this.savePhases = []
      this.lastPhase = 'none'
    }
  }

  private save(dt: number) {
    if (!this.selectedAction) return
    this.saveElapsed += dt
    const actionState = saveStateFor(this.selectedAction)
    if (this.state === 'PREPARE_SAVE' && this.saveElapsed >= this.prepTime) {
      this.transition(actionState, 'preparation complete')
    }
    if (this.state === actionState && this.saveElapsed >= this.landingAt) {
      this.transition('LANDING', 'landing')
    }
    if (this.state === 'LANDING' && this.saveElapsed >= this.recoveryAt) {
      this.transition('RECOVERY', 'ground recovery')
    }
    if (this.state === 'RECOVERY' && this.saveElapsed >= this.finishAt) {
      this.finishSave()
      return
    }
    this.poseSave()
  }

  private move(dt: number, width: number) {
    const a = this.ratings
    const depth = this.startDepth + this.advance
    const scale = PLAYER_ASSET_CONFIG.scale * (1 - this.fatigue * 0.1)
    const pressing = this.view.opponent && this.view.ball.x < 5
    const pace = scale * (pressing ? cfg.sprint : cfg.shuffle) * Math.min(this.skill, 1.3) * a.agility / 80
    const acceleration = cfg.acceleration * (pressing ? 1.65 : 1) * dt * scale * a.acceleration / 75
    const dz = clamp(this.targetZ, -width / 2 + 0.18, width / 2 - 0.18) - this.z
    const dx = this.targetDepth - depth
    const speed = this.state === 'POSITIONING' ? cfg.sprint * a.sprintSpeed / 75 : 2.9
    this.forward = approach(this.forward, Math.abs(dx) < cfg.deadZone ? 0 : clamp(dx * 6, -cfg.retreat * scale, speed * scale), acceleration)
    this.lateral = approach(this.lateral, Math.abs(dz) < cfg.deadZone ? 0 : clamp(dz * (pressing ? 14 : 8), -pace, pace), acceleration)
    this.advance = clamp(this.advance + dt * this.forward, 0.28 - this.startDepth, 4.55 - this.startDepth)
    this.z += dt * this.lateral
    const gait = Math.hypot(this.forward, this.lateral)
    this.gait += gait * dt * 7
    this.stride = damp(this.stride, Math.sin(this.gait) * Math.min(1, gait), 16, dt)
    const angle = Math.atan2(this.view.ball.z - this.z, Math.max(0.5, this.view.ball.x - depth))
    this.yaw = approach(this.yaw, this.carry ? 0 : clamp(angle, -0.72, 0.72), cfg.turn * dt)
    this.ready = damp(this.ready, this.carry || !this.stanceReady ? 0 : 1, 10, dt)
    const collecting = this.state === 'POSITIONING' && this.view.opponent && this.view.ball.x > depth &&
      Math.hypot(this.view.ball.x - depth, this.view.ball.z - this.z) < 2.2
    this.scoop = damp(this.scoop, collecting ? 1 : 0, 21, dt)
    this.roll = damp(this.roll, 0, 12, dt)
    this.reach = damp(this.reach, 0, 12, dt)
    this.y = damp(this.y, 0.62 - 0.045 * this.ready - 0.035 * Math.abs(this.stride) - 0.18 * this.scoop, 15, dt)
    this.fatigue = clamp(this.fatigue + dt * (gait * 0.013 * (1.3 - a.stamina / 100) - 0.009), 0, 1)
    this.animationProgress = Math.abs(gait) > 0.05
      ? ((this.gait / (Math.PI * 2)) % 1 + 1) % 1
      : (this.stateElapsed * 0.5) % 1
  }

  private hold(r: Restart, dt: number, width: number) {
    this.heldTime += dt
    this.incoming = false
    if (this.locked) {
      this.save(dt)
      this.carry = Math.min(1, this.heldTime * 4)
      return
    }
    this.stanceReady = 0
    const next: KeeperState = this.delivery ? 'DISTRIBUTION' : 'HOLDING_BALL'
    if (this.state === 'DISTRIBUTION' && !this.delivery) this.transition('HOLDING_BALL', 'release cancelled')
    else if (this.state !== next) this.transition(next, this.delivery ? 'distribution windup' : 'gather possession')
    this.carry = Math.min(1, this.heldTime * 4)
    this.follow = 0
    this.reach = damp(this.reach, 0, 12, dt)
    this.roll = damp(this.roll, 0, 9, dt)
    this.scoop = damp(this.scoop, 0, 18, dt)
    const walk = smoothstep(this.heldTime, 0.22, 1.45)
    this.targetDepth = this.line - Math.abs(r.x) - 0.53 + 1.18 * walk
    this.targetZ = -r.team * r.z * (1 - 0.32 * walk)
    this.move(dt, width)
    this.animationProgress = this.state === 'HOLDING_BALL' ? clamp(this.heldTime / 0.32, 0, 1) : this.windup
  }

  update(runtime: GameRuntime, x: number, width: number, dt: number, finished: boolean, skill = 1, team = -1) {
    this.clock += dt
    this.stateElapsed += dt
    this.skill = skill
    this.team = team
    this.startDepth = this.line - x
    this.view.observe(runtime, team, this.line, dt)
    const { phase } = match.getState()
    if (phase.kind === 'restart' && phase.restart.team === team && keeperRestart(phase.restart)) {
      this.hold(phase.restart, dt, width)
      return
    }
    this.catchable = false
    this.heldTime = 0
    if (this.carry && phase.kind === 'playing') this.follow = 1
    this.carry = this.windup = 0
    this.follow = Math.max(0, this.follow - dt * 2.4)
    if (!this.follow) this.delivery = null
    this.scan -= dt
    const depth = this.startDepth + this.advance
    if (!finished && phase.kind !== 'restart') {
      if (this.scan <= 0 && !this.locked) this.view.scan(runtime, team, this.line, width, depth, this.z)
      this.observeShot(runtime.strikeId, dt)
    }
    if (this.locked) {
      this.save(dt)
      return
    }
    if (finished || phase.kind === 'restart') {
      this.targetZ = 0
      this.targetDepth = 1
      this.incoming = false
      this.scan = 0
      this.stanceReady = 0
      if (this.state !== 'READY') this.transition('READY', 'play stopped')
      this.move(dt, width)
      return
    }
    this.stanceReady = 1
    if (this.state === 'HOLDING_BALL') this.transition('READY', 'possession released')
    if (this.incoming) {
      if (this.state === 'READY' || this.state === 'POSITIONING') this.transition('TRACKING', 'incoming shot')
      else if (this.state === 'TRACKING' && this.scan <= 0) this.transition('TRACKING', 'reading shot')
    }
    if (this.scan <= 0) {
      if (!this.incoming) this.view.scan(runtime, team, this.line, width, depth, this.z)
      this.tactics(width, depth)
      this.scan = visionInterval
    }
    if (this.incoming) this.predict(depth, width)
    this.decide(depth, width)
    if (this.locked) this.save(dt)
    else this.move(dt, width)
  }
}
