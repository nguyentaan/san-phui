import type { Delivery } from './KeeperConfig'
import { passSpeed, shootBall, strikeBall } from './BallControlSystem'
import { beginRestart, match, resumePlay, setControlled } from './Match'
import { Outfielder } from './Outfielder'
import type { Restart } from './Restarts'
import { CENTRE_DROP, inArea, indirect, keeperRestart, restartAngle } from './Restarts'
import type { RapierRigidBody } from '@react-three/rapier'
import { gameRuntime as game } from '../core/GameRuntime'
import { DEFAULT_PITCH, PLAYER_CONFIG, SET_PIECE_CONFIG, SWITCH_ASSIST_CONFIG, TACKLE_CONFIG } from '../core/GameConfig'
import { getFieldBounds, type FieldBounds } from '../core/FieldBounds'
import type { Vec2 } from '../../shared/types/game'
import type { PlayerMotionSample, PlayerPlaybackSnapshot } from '../../shared/types/animation'
import { clamp, distance } from '../../shared/utils/math'

/** Q while the human has the ball sends a red teammate into space toward the opponent goal. */
export const CALL_RUN_CONFIG = {
  /** Seconds the called run lasts. */
  duration: 2.3,
  /** Running speed of the called teammate, in m/s (faster than normal support). */
  speed: 7.4,
  /** Metres the pass leads the active called runner toward goal. */
  passLead: 1.8,
  /** How far ahead of the runner and ball the run target aims, in metres. */
  runX: 4,
  leadX: 5.5,
  /** Margins kept from the goal line and touchlines when aiming the run. */
  goalMargin: 1.2,
  touchlineMargin: 1.1,
} as const

/** Who is on the pitch, who touched the ball last, and every restart. Home attacks +X. The human fills the fourth home outfield slot. */
export class SquadRestarts {
  players: Outfielder[] = []
  readonly hasKeepers: boolean
  /** Players per side. */
  readonly size: number
  constructor(size: number) {
    this.size = size
    this.hasKeepers = size >= 2
    if (size === 0) return
    this.players.push(new Outfielder(-1, 10, 0, -1.8))
    for (const side of [1, -1]) {
      if (size === 3 || size === 5) this.players.push(new Outfielder(side, 4, 0, -9))
      if (size >= 4) {
        this.players.push(new Outfielder(side, 7, -5, -3), new Outfielder(side, 9, 5, -3))
      }
    }
  }
  /** 1v1 and 2v2 have one outfield player per side, so a restart taker has nobody to pass to. */
  get alone() { return this.players.length === 1 }
  active = false
  lastTeam = 1
  /** Signed shirt number of the last player to touch the ball (`team * number`), 0 when unknown. */
  lastTouchId = 0
  handoff: (Vec2 & { facing: number; playback?: PlayerPlaybackSnapshot; motion?: PlayerMotionSample }) | null = null
  protected taker?: Outfielder
  protected kickoffSupport?: Outfielder
  /** The teammate ringed for a red kick-in or corner, and passed to by S, A and W. */
  restartMate?: Outfielder
  /** Red teammate called by Q to run into space while the human has the ball. */
  calledRunner?: Outfielder
  calledTarget: Vec2 | null = null
  /** Seconds left on the active called run. */
  callTime = 0
  /** Seconds of open-play time left before the near-ball assist may move control again; set by every control change. */
  switchCooldown = 0
  /** Automatic near-ball switches since the last reset (telemetry/tests). */
  assistSwitchCount = 0
  /** Candidate the assist is waiting to settle on, and how long it has stayed the best choice. */
  private assistTarget?: Outfielder
  private assistDwell = 0
  untouched: Restart | null = null
  violation: Restart | null = null
  protected kicker = 0
  protected throwing = false
  protected releaseDelay = 0
  get holdingStep() { return this.releaseDelay > 0 }

  /** Where the human throw-in/corner taker stands: beside the ball, legally inside the pitch and off the mate lanes. */
  protected humanSetPieceSpot(r: Restart, field: FieldBounds): Vec2 {
    const inset = PLAYER_CONFIG.radius + 0.03
    if (r.kind === 'corner') {
      const sx = Math.sign(r.x) || 1, sz = Math.sign(r.z) || 1
      return {
        x: clamp(r.x - sx * SET_PIECE_CONFIG.cornerAlong, -field.halfLength + inset, field.halfLength - inset),
        z: clamp(r.z - sz * SET_PIECE_CONFIG.cornerInset, -field.halfWidth + inset, field.halfWidth - inset),
      }
    }
    const sz = Math.sign(r.z) || 1
    // Stand on the own-goal side of the ball; near the goal line that side is out of bounds.
    const ownGoalSide = r.x - SET_PIECE_CONFIG.lineAlong >= -field.halfLength + inset
    const along = ownGoalSide ? -SET_PIECE_CONFIG.lineAlong : SET_PIECE_CONFIG.lineFallback
    return {
      x: clamp(r.x + along, -field.halfLength + inset, field.halfLength - inset),
      z: clamp(r.z - sz * SET_PIECE_CONFIG.lineInset, -field.halfWidth + inset, field.halfWidth - inset),
    }
  }

  /** Active pitch bounds; open play refreshes it from `Squad.update` so pass leads stay pitch-relative. */
  protected field: FieldBounds = getFieldBounds(DEFAULT_PITCH)
  takeHandoff() {
    const next = this.handoff
    this.handoff = null
    if (!next) return next
    // The human's handoff is consumed in this frame's player step; release the held swapped-out
    // avatar too so both bodies render their new spots in the same frame.
    for (const p of this.players) p.snapPending = false
    // The human taker must always be placed legally inside the pitch, even for a corner or throw-in.
    next.x = clamp(next.x, -this.field.halfLength + PLAYER_CONFIG.radius, this.field.halfLength - PLAYER_CONFIG.radius)
    next.z = clamp(next.z, -this.field.halfWidth + PLAYER_CONFIG.radius, this.field.halfWidth - PLAYER_CONFIG.radius)
    return next
  }

  recordTouch(id:number, ball:Vec2, bounds:FieldBounds) {
    if (this.untouched && !this.violation) {
      if (this.throwing && inArea(ball,this.untouched.team,bounds)) this.violation={...this.untouched,reason:'area'}
      else if (id===this.kicker && !this.alone) this.violation={...indirect(ball,-Math.sign(id),bounds),reason:'twice'}
      this.untouched=null
    }
    this.lastTeam=Math.sign(id)
    this.lastTouchId=id
  }

  /** Capture the outgoing avatar's playback/motion, then swap control to the receiving teammate. */
  protected swap(p: Outfielder, at: Vec2, facing: number) {
    this.clearCall()
    // Any control change starts the near-ball assist cooldown, so it never overrules a fresh switch.
    this.switchCooldown = SWITCH_ASSIST_CONFIG.cooldown
    this.clearAssistDwell()
    const old = match.getState().number
    // Snapshot before the receiver turns into the old human's AI body and starts over.
    const playback = { ...p.playback }
    const motion = { ...p.motion }
    setControlled(p.number)
    p.number = old
    p.x = game.playerPosition.x
    p.z = game.playerPosition.z
    p.facing = game.playerFacing
    p.cooldown = 0.55
    p.animation.current = 'idle'
    p.snap = true
    p.snapPending = true
    this.handoff = { x: at.x, z: at.z, facing, playback, motion }
    this.receiver = undefined
    this.locked = 0.27
  }

  /**
   * The red teammate best placed to collect the ball: nearest to it, with a pass receiver
   * preferred when one is set (bonus only while `receiveTime > 0`). Manual switching searches all
   * red mates; the near-ball assist passes its `radius`, so the bonus only ranks mates whose raw
   * distance is already eligible and cannot mask a nearer out-of-range receiver.
   */
  nearestMate(ball: Vec2, within = Infinity) {
    let nearest: Outfielder | undefined
    let best = Infinity
    const bonus = this.receiveTime > 0 ? SWITCH_ASSIST_CONFIG.receiverBonus : 0
    for (const p of this.players) {
      if (p.side <= 0) continue
      const d = distance(p, ball)
      if (d > within) continue
      const score = d - (p === this.receiver ? bonus : 0)
      if (score < best) { best = score; nearest = p }
    }
    return nearest
  }

  /**
   * Hand control to the teammate nearest the ball. Returns the newly controlled shirt number.
   * `within` optionally restricts candidates by raw distance (the assist passes its radius).
   */
  switchPlayer(ball: Vec2, within = Infinity) {
    const next = this.nearestMate(ball, within)
    if (!next) return undefined
    const number = next.number
    const { locked, receiver } = this
    this.swap(next,{x:next.x,z:next.z},next.facing)
    // Switching must not interrupt what blue is doing.
    this.locked = locked
    if (receiver?.side === -1) this.receiver = receiver
    return number
  }

  /** Shirt number of the teammate the near-ball assist is currently watching, 0 when none. */
  get switchAssistTargetNumber() {
    return this.assistTarget?.number ?? 0
  }

  private clearAssistDwell() {
    this.assistTarget = undefined
    this.assistDwell = 0
  }

  /**
   * Near-ball switching assist. While play is open and the human is off the ball, hand control to
   * the red teammate best placed to collect a nearby loose ball. Deterministic: needs the same
   * candidate to stay clearly closer than the human for `dwell` seconds and respects `cooldown`.
   * Cooldown ticks only in open-play game time (phase `playing`, not paused), never during
   * dead-ball restarts. `allowed` lets the caller veto during actions/charges that already guard
   * manual switching.
   */
  updateSwitchAssist(ball: Vec2, human: Vec2, dt: number, allowed = true): number | undefined {
    const cfg = SWITCH_ASSIST_CONFIG
    const { phase, paused } = match.getState()
    if (phase.kind !== 'playing') { this.clearAssistDwell(); return undefined }
    if (paused) return undefined
    this.switchCooldown = Math.max(0, this.switchCooldown - dt)
    // 1v1/2v2 have no red teammate; keeper holds are restarts; a called run or pending handoff wins.
    // An untouched restart pass is still on its way to the ringed taker/receiver: let that play out first.
    if (!allowed || game.controllingBall || this.holdingStep || this.handoff || this.untouched ||
        this.callTime > 0 || this.alone) {
      this.clearAssistDwell()
      return undefined
    }
    // Radius is a hard per-candidate filter; the receiver bonus only ranks eligible teammates.
    const best = this.nearestMate(ball, cfg.radius)
    if (!best) { this.clearAssistDwell(); return undefined }
    const mateDistance = distance(best, ball)
    const humanDistance = distance(human, ball)
    if (mateDistance > cfg.radius || humanDistance - mateDistance < cfg.hysteresis || this.switchCooldown > 0) {
      this.clearAssistDwell()
      return undefined
    }
    if (this.assistTarget !== best) {
      this.assistTarget = best
      this.assistDwell = 0
    }
    this.assistDwell += dt
    if (this.assistDwell < cfg.dwell) return undefined
    const switched = this.switchPlayer(ball, cfg.radius)
    if (switched !== undefined) this.assistSwitchCount++
    return switched
  }

  /** End the Q called run. */
  clearCall() {
    this.calledRunner = undefined
    this.calledTarget = null
    this.callTime = 0
  }

  /** Pick a useful space for a red teammate to run into toward the opponent goal (+X). */
  private runTarget(p: Outfielder, ball: Vec2, field: FieldBounds, rivals: readonly Outfielder[]): Vec2 {
    const { halfLength: L, halfWidth: W } = field
    const ahead = clamp(Math.max(p.x + CALL_RUN_CONFIG.runX, ball.x + CALL_RUN_CONFIG.leadX), -L + 0.9, L - CALL_RUN_CONFIG.goalMargin)
    // Never send the runner backwards if already beyond the goal-margin line.
    const x = Math.max(p.x, ahead)
    const maxZ = W - CALL_RUN_CONFIG.touchlineMargin
    const candidates = [p.z, 0, p.z + 3.2, p.z - 3.2, p.z + 1.8, p.z - 1.8, p.lane].map(z => clamp(z, -maxZ, maxZ))
    let bestZ = candidates[0], bestScore = -Infinity
    for (const z of candidates) {
      const space = Math.min(8, ...rivals.map(r => Math.hypot(x - r.x, z - r.z)))
      const score = space * 0.9 - Math.abs(z - p.z) * 0.25 - Math.abs(z) * 0.08
      if (score > bestScore) { bestScore = score; bestZ = z }
    }
    return { x, z: bestZ }
  }

  /** Q on the ball: call the best red teammate to make a run into space toward +X. */
  callRunner(ball: Vec2, field: FieldBounds = this.field): Outfielder | undefined {
    const mates = this.players.filter(p => p.side > 0)
    if (!mates.length) return undefined
    const rivals = this.players.filter(p => p.side < 0)
    let best: Outfielder | undefined, target: Vec2 | null = null, bestScore = -Infinity
    for (const p of mates) {
      const at = this.runTarget(p, ball, field, rivals)
      const space = Math.min(8, ...rivals.map(r => Math.hypot(at.x - r.x, at.z - r.z)))
      const score = space * 0.55 + (p.x - ball.x) * 0.25 + (at.x - ball.x) * 0.15 - distance(p, ball) * 0.08
      if (score > bestScore) { bestScore = score; best = p; target = at }
    }
    if (!best || !target) return undefined
    this.calledRunner = best
    this.calledTarget = target
    this.callTime = CALL_RUN_CONFIG.duration
    return best
  }

  /** 1v1 and 2v2 kickoff: no taker or possession, both outfield players in their own halves around the centre. */
  startCentreDrop(field: FieldBounds = getFieldBounds(DEFAULT_PITCH)) {
    this.reset()
    this.field = field
    for (const p of this.players) {
      p.x = -p.side * CENTRE_DROP.gap
      p.z = 0
      p.facing = p.side * Math.PI / 2
    }
    this.handoff = { x: -CENTRE_DROP.gap, z: 0, facing: Math.PI / 2 }
    this.lastTeam = 0
    this.active = true
  }

  startRestart(r: Restart, field: FieldBounds = getFieldBounds(DEFAULT_PITCH)) {
    this.field = field
    this.clearCall()
    this.clearAssistDwell()
    this.releaseDelay = 0
    game.charging = false
    game.passPower = 0.5
    game.shotPower = 0
    game.lofted = game.throughPass = false
    this.untouched = this.violation = null
    this.receiver = undefined
    this.taker = this.restartMate = undefined
    this.locked = 0.32
    this.lastTeam = r.team
    this.lastTouchId = 0
    game.controllingBall = false
    game.strikeKind = null
    const facing = restartAngle(r,{x:0,z:0})
    const at = { x:r.x-Math.sin(facing)*0.72, z:r.z-Math.cos(facing)*0.72 }
    if (r.kind === 'kickoff') {
      // Stand beside the ball so the return pass clears the taker.
      at.x = -0.08 * r.team
      at.z = 0.72
      for (const player of this.players) {
        player.reset()
        if (player.side !== r.team) player.x = -player.side * Math.max(3.4,Math.abs(player.x))
      }
      const blue = this.players.find(p => p.side === -1 && p.number === 10)!
      const support = this.players.find(p => p.side === r.team && p.number === 7)
        ?? this.players.find(p => p.side === r.team && p.number !== 10)
      this.kickoffSupport = support
      if (support) {
        support.x = -r.team * 4
        support.z = -1.8
      }
      if (r.team === 1) {
        blue.z = 1.4
        this.handoff = { ...at, facing }
      } else {
        this.taker = blue
        Object.assign(blue, at, { facing })
        this.handoff = { x: -3.5, z: 1.4, facing: Math.PI / 2 }
      }
      beginRestart(r)
      return
    }
    const candidates = this.players.filter(p=>p.side===r.team).sort((a,b)=>distance(a,r)-distance(b,r))
    const nearest = candidates[0]
    const throwing = this.hasKeepers && keeperRestart(r)
    if (r.team < 0 && !throwing) {
      this.taker = nearest
      Object.assign(nearest,at,{facing})
    } else if (!throwing) {
      const setPiece = r.kind === 'line' || r.kind === 'corner'
      const spot = setPiece ? this.humanSetPieceSpot(r, this.field) : at
      if (nearest && distance(nearest,r)<distance(game.playerPosition,r)) this.swap(nearest,spot,facing)
      else this.handoff = {...spot,facing}
    }
    if (r.team<0 || throwing) {
      const gap = throwing ? 6.25 : 5.1
      if (distance(game.playerPosition,r)<gap) {
        const angle = Math.atan2(-r.x,-r.z)
        this.handoff = {x:r.x+Math.sin(angle)*gap,z:r.z+Math.cos(angle)*gap,facing:angle+Math.PI}
      }
    }
    for (const p of this.players) {
      p.animation.current='idle'
      if (p === this.taker) continue
      const gap = throwing ? 6.25 : p.side===r.team ? 1.5 : 5.1
      if (distance(p,r)<gap) {
        const angle = Math.atan2(-r.x,-r.z) + (this.players.indexOf(p)%3-1)*0.24
        p.x = r.x + Math.sin(angle)*gap
        p.z = r.z + Math.cos(angle)*gap
      }
    }
    beginRestart(r)
  }

  /** Move to passing lanes while the ball stays dead. Defenders mark from outside 5 m. */
  moveForRestart(r: Restart, bounds: FieldBounds, dt: number) {
    if (r.kind !== 'line' && r.kind !== 'corner') return
    const { halfLength: length, halfWidth: width } = bounds
    const runners = this.players.filter(p => p.side === r.team && p !== this.taker)
    let marker = 0
    for (const p of this.players) {
      if (p === this.taker) continue
      p.cooldown = 0
      const attack = p.side === r.team
      const mate = attack ? p : runners[marker++]
      const lane = attack ? runners.indexOf(p) : marker - 1
      const depth = r.kind === 'corner' ? 3 + lane * 2.6 : 2.5 + lane * 1.9
      const side = Math.sign(r.z)
      let x = r.x - r.team * depth
      let z = r.z - side * (3.1 + lane * 2.1)
      if (r.kind === 'line' && lane === 0) x = r.x + r.team * 3
      if (!attack && mate) {
        x = mate.x + r.team * 1.35
        z = mate.z - side * 0.8
      }
      if (!attack && !mate) {
        x = r.x - r.team * 1.7
        z = r.z - side * 6.2
      }
      x = clamp(x,-length+0.5,length-0.5)
      z = clamp(z,-width+0.5,width-0.5)
      const dx = x-p.x, dz = z-p.z
      const gap = Math.hypot(dx,dz)
      const factor = Math.min(1, 3.8*dt / Math.max(0.01,gap))
      const next = { x:p.x+dx*factor, z:p.z+dz*factor }
      if (!attack && distance(next,r)<5) {
        p.animation.current = 'idle'
        continue
      }
      p.x = next.x
      p.z = next.z
      p.facing = gap > 0.1 ? Math.atan2(dx,dz) : Math.atan2(r.x-p.x,r.z-p.z)
      p.animation.current = gap > 0.1 ? 'run' : 'idle'
    }
  }

  /** The blue keeper throws to the teammate furthest from red. */
  outletRange(r: Restart) {
    const mate = r.team === 1 ? this.restartMate : this.receiver
    return mate ? distance(mate,r) : 12
  }

  awayRestartAngle(r: Restart) {
    if (this.hasKeepers && keeperRestart(r)) {
      let best = 0, target: Outfielder | undefined
      for (const p of this.players) {
        // A throw to a teammate still in the area is retaken, which could repeat for ever.
        if (p.side > 0 || r.x-p.x < 4.1) continue
        const dx=p.x-r.x, dz=p.z-r.z
        const safety = (q: {x:number;z:number}) => {
          const t = Math.max(0,Math.min(1,((q.x-r.x)*dx+(q.z-r.z)*dz)/(dx*dx+dz*dz)))
          return Math.min(4,distance(p,q)) + 2*Math.min(2,Math.hypot(q.x-r.x-t*dx,q.z-r.z-t*dz))
        }
        let space = safety(game.playerPosition)
        for (const q of this.players) if (q.side>0) space = Math.min(space,safety(q))
        space += Math.min(12,-dx)*0.09
        if (space > best) { best = space; target = p }
      }
      if (target) {
        this.receiver = target
        this.receiveTime = 1.65
        return Math.atan2(target.x-r.x,target.z-r.z)
      }
    }
    // With no teammate behind, open forwards and away from the human.
    if (r.kind === 'kickoff') return restartAngle(r,!this.alone ? {x:0,z:0} : {x:-1,z:-Math.sign(game.playerPosition.z)})
    if (!this.alone && (r.kind === 'corner' || r.kind === 'line')) {
      const candidates = this.players.filter(p => p.side < 0 && p !== this.taker)
      const target = candidates.sort((a,b) => distance(a,r) - distance(b,r))[0]
      if (target) {
        this.receiver = target
        this.receiveTime = 1.7
        return Math.atan2(target.x-r.x,target.z-r.z)
      }
    }
    return restartAngle(r,{x:-0.8,z:-Math.sign(r.z)})
  }

  resume(body: RapierRigidBody, r: Restart, angle: number, shoot: boolean, delivery?: Delivery) {
    this.releaseDelay = 0.24
    this.untouched=r
    this.throwing=this.hasKeepers && r.kind==='clearance'
    this.kicker = r.team * (this.hasKeepers && keeperRestart(r) ? 1 : this.taker?.number ?? match.getState().number)
    this.lastTouchId = this.kicker
    if (r.kind === 'kickoff' && !shoot && Math.abs(angle-restartAngle(r,{x:0,z:0})) < 0.001) {
      const support = this.kickoffSupport
      if (support) {
        this.receiver = support
        this.receiveTime = 1
        angle = Math.atan2(support.x,support.z)
      }
    }
    // With no teammate, a restart is a tap the taker can run on to.
    const thrown = this.hasKeepers && keeperRestart(r)
    const human = r.team === 1
    const lofted = human && !shoot && game.lofted && !thrown
    let speed = human && !thrown ? passSpeed(game.passPower) : 10
    if (this.alone && !thrown) speed = human ? speed * 0.5 : 5
    if (lofted) speed = 7 + 6 * game.passPower
    if (shoot) speed = 15
    if (thrown && human) speed = shoot ? 14 + game.shotPower * 4 : 10 + game.passPower * 3
    if (human && !shoot && this.restartMate) {
      this.receiver = this.restartMate
      this.receiveTime = 1.7
    }
    // Keepers throw over nearby players, because a throw touched inside the area is retaken.
    if (delivery === 'punt') speed = Math.max(16,speed)
    if (delivery === 'ground' || delivery === 'roll') speed = delivery === 'roll' ? 7 : 9
    const lift = delivery === 'roll' || delivery === 'ground' ? 0.18 :
      delivery === 'underarm' ? 2.1 : delivery === 'punt' ? 5.5 : thrown ? (shoot ? 5 : 4) : shoot ? 1.8 : lofted ? 3.2 + 4.8 * game.passPower : 0.2
    if (shoot && human && (r.kind === 'corner' || r.kind === 'kickoff')) shootBall(body)
    else strikeBall(body,shoot && !thrown ? 'kick' : 'pass',{ x:Math.sin(angle)*speed,y:lift,z:Math.cos(angle)*speed },r.team)
    body.setAngvel({x:0,y:0,z:0},true)
    if (this.taker) {
      this.taker.cooldown = this.alone ? 0.3 : 0.65
      this.taker.animation.current='pass'
    }
    this.active = true
    game.ballVelocity.copy(body.linvel())
    game.ballActionConsumed=true
    resumePlay()
  }

  /** The human won the ball in a tackle. */
  dispossess(ball: Vec2) {
    this.receiver = undefined
    this.locked = TACKLE_CONFIG.stun
    for (const p of this.players) {
      if (p.side < 0 && distance(p,ball) < TACKLE_CONFIG.stunRadius) p.cooldown = TACKLE_CONFIG.stun
    }
  }

  /** Let the scorers celebrate while the other team stands still. */
  rest() {
    const phase = match.getState().phase
    const winner = phase.kind === 'result' ? phase.result === 'goal' ? 1 : -1 : 0
    for (const p of this.players) p.animation.current = p.side === winner ? 'celebrate' : 'idle'
  }
  protected locked = 0
  protected receiver: Outfielder | undefined
  protected receiveTime = 0

  /** Positions only. `resetPlay` in Match.ts resets the phase and controlled number. */
  reset() {
    for (const p of this.players) p.reset()
    this.clearCall()
    this.active = false
    this.releaseDelay = 0
    this.handoff = null
    this.untouched = this.violation = null
    this.taker = this.restartMate = undefined
    this.kicker = 0
    this.throwing = false
    this.kickoffSupport = undefined
    this.lastTeam = 1
    this.lastTouchId = 0
    this.locked = this.receiveTime = 0
    this.receiver = undefined
    this.switchCooldown = 0
    this.assistSwitchCount = 0
    this.clearAssistDwell()
  }
}
