import type { Outcome } from './KeeperHandling'
import { MathUtils } from 'three'
import { DEFAULT_PITCH, KEEPER_CARRY_CONFIG } from '../core/GameConfig'
import { getFieldBounds, PENALTY_RADIUS } from '../core/FieldBounds'
import { PLAYER_ASSET_CONFIG } from '../core/AssetConfig'
import type { GameRuntime } from '../core/GameRuntime'
import { inputManager } from '../controls/InputManager'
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
  /** World heading of the selected throw/punt, fixed during its wind-up. */
  distributionAngle: number | null = null
  windup = 0
  advance = 0
  carry = 0
  follow = 0
  scoop = 0
  yaw = 0
  z = 0
  y = cfg.save.standHeight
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
  bank = 0
  pitch = 0
  breath = 0
  arc = 0
  landBlend = 0
  recoverBlend = 0
  anticipate = 0
  private clock = 0
  private waitTime = 0
  private extendStart = 0
  private prevLateral = 0
  private prevForward = 0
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
  private kickoffSeen = false
  private kickoffSerial = 0
  private startY = cfg.save.standHeight
  private shotStart = 0
  private hasIntercept = false
  private interceptZ = 0
  private interceptY = 0
  private interceptClock = 0
  private interceptFlight = 0
  private presentationOnly = false

  /** Distance-driven cycle, independent of the save/hold animation progress. */
  get locomotionPhase() {
    return ((this.gait / (Math.PI * 2)) % 1 + 1) % 1
  }

  /** Timing plan of the latest committed (or finished) save, in seconds. */
  get savePlan() {
    return {
      preparation: this.prepTime,
      extension: this.extendTime,
      contactHold: Math.max(0, this.landingAt - this.contactAt),
      landing: this.landingDuration,
      recovery: this.recoveryDuration,
    }
  }

  /**
   * The visible arms begin moving before the short physical extension. This exposes
   * the committed timing plan without changing the interception timeline or colliders.
   * A longer anticipation wait still keeps the goalkeeper coiled until the final 0.24 s.
   */
  get diveReachLead() {
    if (!this.locked || !this.selectedAction?.startsWith('dive') || this.saveElapsed >= this.contactAt) return 0
    const start = Math.max(0, this.contactAt - Math.max(0.24, this.extendTime + 0.12))
    return Math.max(0, smoothstep(this.saveElapsed, start, this.contactAt) - this.reach)
  }

  /** Trailing-foot push overlaps the final coil and the first third of extension. */
  get diveDrive() {
    if (!this.locked || !this.selectedAction?.startsWith('dive')) return 0
    const start = Math.max(0, this.extendStart - 0.065)
    return smoothstep(this.saveElapsed, start, this.extendStart + this.extendTime * 0.13) *
      (1 - smoothstep(this.saveElapsed, this.extendStart + this.extendTime * 0.21, this.contactAt))
  }

  /**
   * Only the rendered actor may finish a committed dive after play stops. Fork the
   * current pose/timing scalars and any arrays poseSave writes; the real motion, AI,
   * ball anchors, fatigue, transition log and kickoff reset all stay frozen.
   */
  forkResultPresentation(): KeeperMotion | null {
    if (!this.locked || !this.selectedAction?.startsWith('dive')) return null
    return Object.assign(new KeeperMotion(), this, {
      presentationOnly: true,
      savePhases: [...this.savePhases],
      transitionLog: [],
      stateDurations: { ...this.stateDurations },
      rejectedReasons: [...this.rejectedReasons],
    })
  }

  /** Advance only the fork's existing visual plan, with no game state/ball calls. */
  advanceResultPresentation(dt: number) {
    if (!this.presentationOnly || !this.locked || !this.selectedAction) return
    const elapsed = Math.max(0, Math.min(dt, 0.05))
    this.saveElapsed = Math.min(this.finishAt, this.saveElapsed + elapsed)
    this.clock += elapsed
    if (this.saveElapsed >= this.recoveryAt) this.state = 'RECOVERY'
    else if (this.saveElapsed >= this.landingAt) this.state = 'LANDING'
    else if (this.saveElapsed >= this.extendStart) this.state = saveStateFor(this.selectedAction)
    this.poseSave(elapsed)
    // poseSave has reached the exact end of the recovery envelope. Settle in place
    // rather than teleporting to centre; actual kickoff remains the simulation's job.
    if (this.saveElapsed >= this.finishAt) {
      this.lastSaveAction = this.selectedAction
      this.selectedAction = null
      this.technique = null
      this.locked = false
      this.state = 'READY'
      this.savePhase = 'none'
      this.animationProgress = 0
      this.reach = 0
      this.roll = 0
      this.arc = 0
      this.prepBlend = 0
      this.landBlend = 0
      this.recoverBlend = 0
    }
  }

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

  /**
   * Canonical ready stance at kickoff. Keepers freeze during the result, then start each kickoff
   * from the same pose/position so the celebration length or a pre-goal dive cannot change kickoff.
   */
  private resetForKickoff() {
    this.previousState = this.state
    this.state = 'READY'
    this.stateElapsed = 0
    this.locked = false
    this.savePhase = 'none'
    this.savePhases = []
    this.technique = null
    this.selectedAction = null
    this.lastSaveAction = null
    this.animationProgress = 0
    this.prepBlend = 0
    this.delivery = null
    this.distributionAngle = null
    this.windup = 0
    this.carry = 0
    this.follow = 0
    this.scoop = 0
    this.yaw = 0
    this.z = 0
    this.y = cfg.save.standHeight
    this.roll = 0
    this.reach = 0
    this.high = 0
    this.stride = 0
    this.forward = 0
    this.lateral = 0
    this.ready = 0
    this.aim = 0
    this.targetDepth = 1
    this.targetZ = 0
    this.baseZ = 0
    this.reaction = 0
    this.delay = 0
    this.outcome = null
    this.catchable = false
    this.advance = 0
    this.diveDir = 0
    this.diveShift = 0
    this.bank = 0
    this.pitch = 0
    this.arc = 0
    this.landBlend = 0
    this.recoverBlend = 0
    this.anticipate = 0
    this.incoming = false
    this.scan = 0
    this.heldTime = 0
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
      this.shotStart = this.clock
      this.hasIntercept = false
      // Plant the current stance instead of drifting toward a pre-shot target during the reaction delay.
      this.targetZ = this.z
      this.targetDepth = this.startDepth + this.advance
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
    const skill = Math.min(1.8, Math.max(0.7, this.skill))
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
    if (this.view.ball.x > depth) {
      const hit = this.path.intercept(depth)
      if (hit) {
        const age = Math.max(0, this.clock - this.shotStart)
        this.hasIntercept = true
        this.interceptZ = hit.z
        this.interceptY = hit.y
        this.interceptFlight = age + Math.max(0, hit.time)
        this.interceptClock = this.shotStart + this.interceptFlight
      }
    }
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
      // Controlled dribbles stay with footwork/close-down: committing a spread body block while the
      // attacker is still moving lets them step around a locked keeper instead of contesting the ball.
      return
    }
    if (this.reaction > 0) return
    const target = this.path.target
    const t = target.time
    const a = this.ratings
    const error = this.error * (1 + this.path.bounces * 0.12) * (1.35 - a.composure / 200)
    const balance = clamp(1 - Math.abs(this.roll) * 0.12 - Math.abs(this.yaw) * 0.12 - this.fatigue * 0.12, 0.72, 1)
    if (Number.isFinite(t)) {
      const offset = target.z + error - this.z
      const tracking = t > cfg.save.maxExtensionDuration + cfg.save.preparationDuration + cfg.save.anticipationDuration
      if (tracking) {
        this.targetZ = clamp(this.z + 0.19 * offset, -width / 2 + 0.18, width / 2 - 0.18)
        this.targetDepth = depth
        if (this.state !== 'TRACKING') this.transition('TRACKING', 'tracking shot flight')
        this.decisionReason = `tracking flight: ${t.toFixed(2)}s to interception`
        this.rejectedReasons = []
        return
      }
      if (t > -0.04) {
        const action = this.choice.choose(this.path, view, offset, a, balance)
        this.decisionReason = action ? this.choice.reason : `no save: ${this.choice.reason}`
        this.rejectedReasons = this.choice.rejected.slice(0, 10)
        if (action) {
          // Shift footwork toward the incoming ball only when a save is actually chosen.
          this.targetZ = clamp(this.z + 0.19 * offset, -width / 2 + 0.18, width / 2 - 0.18)
          this.targetDepth = depth
          this.commit(action, offset, target.y, t)
          return
        }
      } else {
        this.decisionReason = 'no save: interception window already passed'
      }
    }
    // A late or desperate on-target shot inside the keeper's full physical diving envelope
    // still gets a committed attempt toward the ball. Impossible or off-target shots do not.
    const late = this.latePoint()
    if (!late) {
      if (!Number.isFinite(t)) this.decisionReason = 'no save: no on-target interception'
      return
    }
    const lateOffset = late.z - this.z
    if (!this.withinFullReach(late, lateOffset, late.flight)) {
      this.decisionReason = 'no save: beyond full physical reach'
      return
    }
    const action = this.choice.desperate(view, lateOffset, a, balance, late.y, Math.max(0, late.time))
    if (!action) {
      this.decisionReason = `no save: ${this.choice.reason || 'no desperate action'}`
      return
    }
    const attemptTime = Math.min(0.3, Math.max(0.22, late.time))
    this.decisionReason = `desperate ${this.choice.reason}`
    this.rejectedReasons = this.choice.rejected.slice(0, 10)
    this.targetZ = clamp(this.z + 0.19 * lateOffset, -width / 2 + 0.18, width / 2 - 0.18)
    this.targetDepth = depth
    this.commit(action, lateOffset, late.y, attemptTime)
  }

  /** Interception point at the keeper's depth plane for a shot that can no longer be read in time. */
  private latePoint(): { z: number; y: number; time: number; flight: number } | null {
    const plane = this.path.plane
    if (!this.path.onGoal || !Number.isFinite(plane.time)) return null
    if (this.hasIntercept) {
      return {
        z: this.interceptZ, y: this.interceptY,
        time: Math.max(0, this.interceptClock - this.clock), flight: this.interceptFlight,
      }
    }
    return {
      z: plane.z, y: plane.y, time: Math.max(0, plane.time),
      flight: Math.max(0, this.clock - this.shotStart) + Math.max(0, plane.time),
    }
  }

  /** True when the shot is on target and inside the full reach a dive can physically cover in its flight time. */
  private withinFullReach(point: { z: number; y: number }, side: number, flight: number) {
    const a = this.ratings, s = cfg.save
    const skill = Math.max(0.7, this.skill)
    if (flight < s.preparationDuration + s.minExtensionDuration) return false
    const height = s.divingHeight * (0.86 + 0.14 * a.jumping / 75) * Math.min(1.12, 0.90 + 0.10 * skill)
    return Math.abs(side) <= this.reachDiving + s.reachSafety && point.y <= height + s.reachSafety
  }

  private commit(action: Technique, offset: number, height: number, timeToTarget: number) {
    // Refuse an illegal state transition before touching any lock/timeline fields.
    const from = this.state
    if (!this.transition('PREPARE_SAVE', `${action}: ${this.decisionReason || 'committed save'}`)) {
      this.decisionReason = `cannot commit ${action} from ${from}`
      return
    }
    const cfgSave = cfg.save
    const dive = action.startsWith('dive')
    const dir = offset < 0 ? -1 : 1
    this.selectedAction = action
    this.technique = action
    this.locked = true
    this.attempts++
    this.saveElapsed = 0
    this.start = this.z
    this.startY = this.y
    this.aim = dir || 1
    this.high = smoothstep(height, 0.55, 1.65)
    this.diveDir = dive ? dir : 0
    this.outcome = null
    this.catchable = false
    this.savePhases = []
    this.lastPhase = 'none'
    const targetTime = Math.max(0.02, timeToTarget)
    const wantedPrep = action === 'spreadBlock' ? cfgSave.preparationDuration * 0.5 : cfgSave.preparationDuration
    this.prepTime = Math.min(wantedPrep, Math.max(0.02, targetTime * 0.4))
    // Coil/anticipate first, then extend so contact still lands on the predicted arrival time.
    this.waitTime = action === 'spreadBlock' ? 0
      : Math.max(0, targetTime - this.prepTime - cfgSave.maxExtensionDuration)
    this.waitTime = Math.min(this.waitTime, cfgSave.anticipationDuration)
    this.extendTime = clamp(targetTime - this.prepTime - this.waitTime, cfgSave.minExtensionDuration, cfgSave.maxExtensionDuration)
    this.extendStart = this.prepTime + this.waitTime
    this.contactAt = this.extendStart + this.extendTime
    const hold = action === 'spreadBlock' || action === 'parry' ? cfgSave.contactHold * 0.55 : cfgSave.contactHold
    this.landingAt = this.contactAt + hold
    this.landingDuration = cfgSave.landingDuration * (dive ? 1 : action === 'jumpCatch' ? 0.82 : 0.58)
    this.recoveryDuration = cfgSave.recoveryDuration * (dive ? 1 : action === 'spreadBlock' ? 0.78 : 0.48) *
      (1.7 - this.ratings.recovery / 100 + this.fatigue * 0.4 + Math.abs(this.lateral) * 0.04) / Math.sqrt(Math.max(0.6, this.skill))
    this.recoveryAt = this.landingAt + this.landingDuration
    this.finishAt = this.recoveryAt + this.recoveryDuration
    const ability = dive ? clamp(0.82 + 0.18 * (this.ratings.diving / 75) * Math.min(1.8, this.skill), 0.72, 1.16) : 1
    const armReach = Math.max(0.1, cfgSave.armReachDive)
    // Smoothstep extension: peak lateral speed is 1.5 * shift / T and peak acceleration is 6 * shift / T^2.
    const maxShiftByTime = Math.min(
      cfgSave.lateralDiveSpeed * this.extendTime / 1.5,
      cfgSave.lateralDiveAcceleration * this.extendTime * this.extendTime / 6,
    )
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
  }

  private phaseAt(t: number): SavePhase {
    if (t < this.prepTime || t < this.extendStart) return 'preparation'
    if (t < this.extendStart + this.extendTime * 0.28) return 'pushOff'
    if (t < this.contactAt - 0.015) return 'extension'
    if (t < this.landingAt) return 'contact'
    if (t < this.recoveryAt) return 'landing'
    return 'recovery'
  }

  private poseSave(dt: number) {
    const cfgSave = cfg.save
    const action = this.selectedAction
    if (!action) return
    const t = this.saveElapsed
    const dive = this.diveDir !== 0
    const extension = smoothstep(t, this.extendStart, this.contactAt)
    const recover = smoothstep(t, this.recoveryAt, this.finishAt)
    const extendU = clamp((t - this.extendStart) / Math.max(0.001, this.extendTime), 0, 1)
    const rise = t <= this.contactAt
      ? Math.sin(Math.PI / 2 * extendU)
      : 1 - smoothstep(t, this.contactAt, this.recoveryAt)
    const settle = smoothstep(t, this.landingAt, this.recoveryAt)
    const landingU = clamp((t - this.landingAt) / Math.max(0.001, this.recoveryAt - this.landingAt), 0, 1)
    const recoveryU = clamp((t - this.recoveryAt) / Math.max(0.001, this.finishAt - this.recoveryAt), 0, 1)
    this.arc = Math.sin(Math.PI * extendU) * (dive ? 1 : action === 'spreadBlock' ? 0.45 : 0.35)
    this.landBlend = t >= this.landingAt && t < this.recoveryAt ? Math.sin(Math.PI * landingU) : 0
    this.recoverBlend = t >= this.recoveryAt ? Math.sin(Math.PI * recoveryU) : 0
    this.anticipate = this.waitTime > 0 && t > this.prepTime && t < this.extendStart
      ? Math.sin(Math.PI * clamp((t - this.prepTime) / Math.max(0.001, this.waitTime), 0, 1)) : 0
    const standY = cfgSave.standHeight - cfgSave.readyDrop * this.ready - 0.01 * PLAYER_ASSET_CONFIG.scale
    const groundY = dive ? cfgSave.landingHeightDive
      : action === 'spreadBlock' ? 0.82 * PLAYER_ASSET_CONFIG.scale
      : action === 'jumpCatch' ? cfgSave.landingHeightStand
      : action === 'lowCatch' ? 0.72 * PLAYER_ASSET_CONFIG.scale
      : action === 'parry' ? lerp(0.68, 0.86, this.high) * PLAYER_ASSET_CONFIG.scale
      : standY
    const drop = standY - groundY
    const prepProgress = clamp(t / Math.max(0.001, this.prepTime), 0, 1)
    const prepBlend = t <= this.prepTime ? prepProgress
      : t <= this.extendStart ? 1
      : 1 - smoothstep(t, this.extendStart, this.extendStart + Math.max(0.001, this.extendTime) * 0.5)
    this.prepBlend = prepBlend
    const prepDrop = prepBlend * 0.10 + this.anticipate * 0.03
    // Carry the small stance offset from locomotion into the save so the pelvis does not snap on commit.
    const entry = (this.startY - standY) * (1 - smoothstep(t, 0, Math.max(0.09, this.prepTime + 0.08)))
    // The taller field skeleton carries the pelvis down with the reaching limb by contact, leaving a small
    // cushioned settle for the landing window instead of hovering over ground balls.
    const baseY = (dive || action === 'spreadBlock' || action === 'jumpCatch' || action === 'lowCatch'
      ? standY + this.lift * rise - drop * (0.95 * extension + 0.05 * settle) - prepDrop
      : standY - drop * (0.95 * extension + 0.05 * settle) - prepDrop) + entry - this.landBlend * 0.03
    this.reach = extension * (1 - recover)
    // The field skeleton carries a longer torso and arms, so a high dive rolls slightly less to keep the same
    // recorded glove envelope over the bar's corners; low dives keep their full upper roll.
    this.roll = dive
      ? this.aim * (0.64 + 0.38 * (1 - this.high)) * extension * (1 - recover)
      : action === 'spreadBlock' ? this.aim * 0.34 * extension * (1 - recover)
      : 0
    this.y = Math.max(cfgSave.landingHeightDive, lerp(baseY, standY, recover))
    // Coil slightly away from the ball side during preparation, then push through.
    this.z = this.start + this.shift * extension - this.aim * (dive ? 0.055 : 0.03) * prepBlend
    // Locomotion blends out smoothly; nothing snaps to zero on the commit or save frames.
    const targetScoop = action === 'lowCatch' ? extension * (1 - recover) : 0
    this.scoop = damp(this.scoop, targetScoop, 22, dt)
    this.stride = damp(this.stride, 0, 18, dt)
    this.forward = damp(this.forward, 0, 14, dt)
    this.lateral = damp(this.lateral, 0, 14, dt)
    this.prevForward = this.forward
    this.prevLateral = this.lateral
    this.bank = damp(this.bank, -this.aim * 0.18 * this.prepBlend, 10, dt)
    this.pitch = damp(this.pitch, 0, 10, dt)
    this.breath = Math.sin(this.clock * 2.1)
    this.animationProgress = this.state === 'PREPARE_SAVE' ? clamp(t / Math.max(0.001, this.extendStart), 0, 1)
      : this.state === 'LANDING' ? landingU
      : this.state === 'RECOVERY' ? recoveryU
      : clamp((t - this.extendStart) / Math.max(0.001, this.landingAt - this.extendStart), 0, 1)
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
    this.arc = 0
    this.landBlend = 0
    this.recoverBlend = 0
    this.anticipate = 0
    this.waitTime = 0
    this.extendStart = 0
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
    if (this.state === 'PREPARE_SAVE' && this.saveElapsed >= this.extendStart) {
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
    this.poseSave(dt)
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
    const lateralAccel = (this.lateral - this.prevLateral) / Math.max(0.001, dt)
    const forwardAccel = (this.forward - this.prevForward) / Math.max(0.001, dt)
    const accelUnit = Math.max(1, cfg.acceleration * (pressing ? 1.65 : 1) * scale * a.acceleration / 75)
    this.bank = damp(this.bank, clamp(this.lateral / Math.max(1, pace) * 0.85 + lateralAccel / accelUnit * 0.3, -1.15, 1.15), 10, dt)
    this.pitch = damp(this.pitch, clamp(this.forward / Math.max(1, speed * scale) * 0.7 + forwardAccel / accelUnit * 0.25, -1.15, 1.15), 9, dt)
    this.prevLateral = this.lateral
    this.prevForward = this.forward
    this.breath = Math.sin(this.clock * 2.1)
    this.arc = damp(this.arc, 0, 14, dt)
    this.landBlend = damp(this.landBlend, 0, 14, dt)
    this.recoverBlend = damp(this.recoverBlend, 0, 14, dt)
    this.anticipate = damp(this.anticipate, 0, 16, dt)
    // Allow a wide own-half range so a keeper who collected the ball walks back
    // to his goal area instead of snapping to the shot-stopping depth clamp.
    const minDepth = Math.min(0.28, KEEPER_CARRY_CONFIG.goalMargin)
    const maxDepth = Math.max(4.55, this.line - 1)
    this.advance = clamp(this.advance + dt * this.forward, minDepth - this.startDepth, maxDepth - this.startDepth)
    this.z += dt * this.lateral
    const gait = Math.hypot(this.forward, this.lateral)
    this.gait += gait * dt * 7
    this.stride = damp(this.stride, Math.sin(this.gait) * Math.min(1, gait), 16, dt)
    const angle = Math.atan2(this.view.ball.z - this.z, Math.max(0.5, this.view.ball.x - depth))
    const yawTarget = this.carry ? 0 : clamp(angle, -0.72, 0.72)
    const yawStep = clamp(damp(this.yaw, yawTarget, 6.5, dt) - this.yaw, -cfg.turn * dt, cfg.turn * dt)
    this.yaw += yawStep
    this.ready = damp(this.ready, this.carry || !this.stanceReady ? 0 : 1, 10, dt)
    const collecting = this.state === 'POSITIONING' && this.view.opponent && this.view.ball.x > depth &&
      Math.hypot(this.view.ball.x - depth, this.view.ball.z - this.z) < 2.2
    this.scoop = damp(this.scoop, collecting ? 1 : 0, 21, dt)
    this.roll = damp(this.roll, 0, 12, dt)
    this.reach = damp(this.reach, 0, 12, dt)
    this.y = damp(this.y, cfg.save.standHeight - cfg.save.readyDrop * this.ready - cfg.save.strideDrop * Math.abs(this.stride) - cfg.save.scoopDrop * this.scoop, 15, dt)
    this.fatigue = clamp(this.fatigue + dt * (gait * 0.013 * (1.3 - a.stamina / 100) - 0.009), 0, 1)
    this.animationProgress = Math.abs(gait) > 0.05
      ? ((this.gait / (Math.PI * 2)) % 1 + 1) % 1
      : (this.stateElapsed * 0.5) % 1
  }

  /**
   * Project a local (depth, lateral z) point into the penalty arc and the depth floor.
   * Returns the projected point and the outward boundary normal when the projection moved it.
   */
  private clampCarry(depth: number, z: number, floor: number, post: number, radius: number) {
    let d = depth, nextZ = z
    let nx = 0, nz = 0
    if (d < floor) {
      // Outward normal at the goal-line floor points back toward the goal.
      d = floor
      nx = -1
      nz = 0
    }
    const dz = Math.max(0, Math.abs(nextZ) - post)
    const len = Math.hypot(d, dz)
    if (len > radius) {
      const sign = nextZ < 0 ? -1 : 1
      if (Math.abs(nextZ) <= post) {
        d = radius
        nx = 1
        nz = 0
      } else {
        const ux = d / len, uz = dz / len
        d = radius * ux
        nextZ = sign * (post + radius * uz)
        nx = ux
        nz = sign * uz
      }
    }
    // The arc curves back toward the goal line beside the posts; keep the depth floor too.
    if (d < floor) {
      d = floor
      const outer = Math.sqrt(Math.max(0, radius * radius - d * d))
      if (Math.abs(nextZ) > post + outer) nextZ = (nextZ < 0 ? -1 : 1) * (post + outer)
      nx = -1
      nz = 0
    }
    return { depth: d, z: nextZ, nx, nz }
  }

  /** Human-controlled carry: accelerate, clamp inside the penalty arc, face and walk with the ball. */
  private carryStep(dt: number, ix: number, iz: number, width: number) {
    const c = KEEPER_CARRY_CONFIG
    const team = this.team || 1
    const mag = Math.hypot(ix, iz)
    const scale = mag > 1 ? 1 / mag : 1
    // World input maps to keeper-local depth (+depth toward the opposite goal) and lateral (+local z).
    const wantDepth = team * ix * scale * c.speed
    const wantLateral = -team * iz * scale * c.speed
    const limit = (mag > 0.001 ? c.acceleration : c.stopAcceleration) * dt
    const dd = wantDepth - this.forward
    const dl = wantLateral - this.lateral
    const gap = Math.hypot(dd, dl)
    if (gap > 0) {
      const step = Math.min(1, limit / gap)
      this.forward += dd * step
      this.lateral += dl * step
    }
    const depthNow = this.startDepth + this.advance
    // A keeper who collected the ball shallower than the carry margin keeps his current spot and can only walk out;
    // never snap forward on the first hold frame. Once above the margin the normal floor applies.
    const floor = Math.min(c.goalMargin, depthNow)
    const post = width / 2
    const radius = Math.max(0.5, PENALTY_RADIUS - c.areaMargin)
    const tentative = this.clampCarry(depthNow + this.forward * dt, this.z + this.lateral * dt, floor, post, radius)
    if (tentative.nx || tentative.nz) {
      // Stop outward velocity but keep the tangential component so the keeper slides along the arc.
      const outward = this.forward * tentative.nx + this.lateral * tentative.nz
      if (outward > 0) {
        this.forward -= outward * tentative.nx
        this.lateral -= outward * tentative.nz
      }
    }
    const settled = this.clampCarry(tentative.depth, tentative.z, floor, post, radius)
    this.advance = settled.depth - this.startDepth
    this.z = settled.z
    const forwardAccel = (this.forward - this.prevForward) / Math.max(0.001, dt)
    const lateralAccel = (this.lateral - this.prevLateral) / Math.max(0.001, dt)
    this.bank = damp(this.bank, clamp(this.lateral / c.speed * 0.85 + lateralAccel / c.acceleration * 0.25, -1.15, 1.15), 10, dt)
    this.pitch = damp(this.pitch, clamp(this.forward / c.speed * 0.7 + forwardAccel / c.acceleration * 0.25, -1.15, 1.15), 9, dt)
    this.prevForward = this.forward
    this.prevLateral = this.lateral
    const speed = Math.hypot(this.forward, this.lateral)
    this.gait += speed * dt * 7
    this.stride = damp(this.stride, Math.sin(this.gait) * Math.min(1, speed / c.speed), 16, dt)
    if (speed > 0.35) {
      const target = Math.atan2(this.lateral, this.forward)
      const diff = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw))
      this.yaw += clamp(diff * (1 - Math.exp(-10 * dt)), -cfg.turn * dt, cfg.turn * dt)
    }
    this.breath = Math.sin(this.clock * 2.1)
    this.arc = damp(this.arc, 0, 14, dt)
    this.landBlend = damp(this.landBlend, 0, 14, dt)
    this.recoverBlend = damp(this.recoverBlend, 0, 14, dt)
    this.anticipate = damp(this.anticipate, 0, 16, dt)
    this.ready = damp(this.ready, 0, 10, dt)
    this.roll = damp(this.roll, 0, 12, dt)
    this.reach = damp(this.reach, 0, 12, dt)
    this.scoop = damp(this.scoop, 0, 18, dt)
    this.y = damp(this.y, cfg.save.standHeight - cfg.save.strideDrop * Math.abs(this.stride), 15, dt)
    this.fatigue = clamp(this.fatigue + dt * (speed * 0.013 * (1.3 - this.ratings.stamina / 100) - 0.009), 0, 1)
    this.animationProgress = speed > 0.05
      ? ((this.gait / (Math.PI * 2)) % 1 + 1) % 1
      : (this.stateElapsed * 0.5) % 1
  }

  private hold(r: Restart, dt: number, width: number, runtime: GameRuntime, controlled: boolean) {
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
    if (controlled) {
      const input = runtime.keeperMove ?? inputManager.getMoveDirection()
      this.carryStep(dt, input.x, input.z, width)
      if (this.state === 'DISTRIBUTION') this.animationProgress = this.windup
    } else {
      const walk = smoothstep(this.heldTime, 0.22, 1.45)
      this.targetDepth = this.line - Math.abs(r.x) - 0.53 + 1.18 * walk
      this.targetZ = -r.team * r.z * (1 - 0.32 * walk)
      this.move(dt, width)
      this.animationProgress = this.state === 'HOLDING_BALL' ? clamp(this.heldTime / 0.32, 0, 1) : this.windup
    }
    // The carry can face any movement direction; an actual distribution must face its delivery.
    if (this.distributionAngle !== null && this.delivery) {
      const local = this.distributionAngle - this.team * Math.PI / 2
      this.yaw = Math.atan2(Math.sin(local), Math.cos(local))
    }
  }

  update(runtime: GameRuntime, x: number, width: number, dt: number, finished: boolean, skill = 1, team = -1) {
    this.skill = skill
    this.team = team
    // A goal result or full time freezes the keeper entirely: recovery, repositioning, gait and fatigue
    // must not depend on how long the celebration lasts, so kickoff starts from identical state.
    if (finished) return
    this.clock += dt
    this.stateElapsed += dt
    this.startDepth = this.line - x
    this.view.observe(runtime, team, this.line, dt)
    const { phase } = match.getState()
    // Reset once per kickoff in every caller (browser and match-sim) without logging an invalid transition.
    // 1v1/2v2 centre drops stay in `playing`, so BallStep bumps `runtime.kickoffSerial` for those.
    const serial = typeof runtime.kickoffSerial === 'number' ? runtime.kickoffSerial : 0
    const kickoff = (phase.kind === 'restart' && phase.restart.kind === 'kickoff') || serial !== this.kickoffSerial
    if (kickoff) {
      this.kickoffSerial = serial
      if (!this.kickoffSeen) {
        this.kickoffSeen = true
        this.resetForKickoff()
      }
    } else {
      this.kickoffSeen = false
    }
    if (phase.kind === 'restart' && phase.restart.team === team && keeperRestart(phase.restart)) {
      // Red's keeper is the human player's keeper; blue's keeper keeps its AI distribution walk.
      this.hold(phase.restart, dt, width, runtime, team === 1)
      return
    }
    this.catchable = false
    this.heldTime = 0
    if (this.carry > 0.02 && this.windup > 0.5 && phase.kind === 'playing' && !this.follow) this.follow = 1
    this.carry = damp(this.carry, 0, 18, dt)
    if (this.carry < 0.001) this.carry = 0
    this.windup = 0
    this.follow = Math.max(0, this.follow - dt * 2.4)
    if (!this.follow) this.delivery = null
    this.distributionAngle = null
    this.scan -= dt
    const depth = this.startDepth + this.advance
    let scanned = false
    if (!finished && phase.kind !== 'restart') {
      if (this.scan <= 0 && !this.locked) {
        this.view.scan(runtime, team, this.line, width, depth, this.z)
        scanned = true
      }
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
    // Release must always leave both hold/distribution states immediately, before a quick rebound or shot is read.
    if (this.state === 'HOLDING_BALL' || this.state === 'DISTRIBUTION') this.transition('READY', 'possession released')
    if (this.incoming) {
      if (this.state === 'READY' || this.state === 'POSITIONING') this.transition('TRACKING', 'incoming shot')
      else if (this.state === 'TRACKING' && this.scan <= 0) this.transition('TRACKING', 'reading shot')
    }
    if (this.scan <= 0) {
      if (!this.incoming && !scanned) this.view.scan(runtime, team, this.line, width, depth, this.z)
      this.tactics(width, depth)
      this.scan = visionInterval
    }
    if (this.incoming) this.predict(depth, width)
    this.decide(depth, width)
    if (this.locked) this.save(dt)
    else this.move(dt, width)
  }
}
