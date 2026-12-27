import { strikeBall } from './BallControlSystem'
import { beginRestart, match, resumePlay, setControlled } from './Match'
import { Outfielder } from './Outfielder'
import type { Restart } from './Restarts'
import { inArea, indirect, keeperRestart, restartAngle } from './Restarts'
import type { RapierRigidBody } from '@react-three/rapier'
import { gameRuntime as game } from '../core/GameRuntime'
import { TACKLE_CONFIG } from '../core/GameConfig'
import type { FieldBounds } from '../core/FieldBounds'
import type { Vec2 } from '../../shared/types/game'
import { distance } from '../../shared/utils/math'

/** Who is on the pitch, who touched the ball last, and every restart. Home attacks +X. The human fills the fourth home outfield slot. */
export class SquadRestarts {
  players: Outfielder[] = []
  readonly hasKeepers: boolean
  constructor(size: number) {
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
  handoff: (Vec2 & { facing: number }) | null = null
  protected taker?: Outfielder
  protected kickoffSupport?: Outfielder
  untouched: Restart | null = null
  violation: Restart | null = null
  protected kicker = 0
  protected throwing = false
  protected releaseDelay = 0
  get holdingStep() { return this.releaseDelay > 0 }

  takeHandoff() {
    const next = this.handoff
    this.handoff = null
    return next
  }

  recordTouch(id:number, ball:Vec2, bounds:FieldBounds) {
    if (this.untouched && !this.violation) {
      if (this.throwing && inArea(ball,this.untouched.team,bounds)) this.violation={...this.untouched,reason:'area'}
      else if (id===this.kicker && !this.alone) this.violation={...indirect(ball,-Math.sign(id),bounds),reason:'twice'}
      this.untouched=null
    }
    this.lastTeam=Math.sign(id)
  }

  protected swap(p: Outfielder, at: Vec2, facing: number) {
    const old = match.getState().number
    setControlled(p.number)
    p.number = old
    p.x = game.playerPosition.x
    p.z = game.playerPosition.z
    p.facing = game.playerFacing
    p.cooldown = 0.55
    p.animation.current = 'idle'
    this.handoff = { x: at.x, z: at.z, facing }
    this.receiver = undefined
    this.locked = 0.27
  }

  nearestMate(ball: Vec2) {
    let nearest: Outfielder | undefined
    for (const p of this.players) {
      if (p.side > 0 && (!nearest || distance(p,ball) < distance(nearest,ball))) nearest = p
    }
    return nearest
  }

  /** Hand control to the teammate nearest the ball. */
  switchPlayer(ball: Vec2) {
    const next = this.nearestMate(ball)
    if (!next) return
    const { locked, receiver } = this
    this.swap(next,{x:next.x,z:next.z},next.facing)
    // Switching must not interrupt what blue is doing.
    this.locked = locked
    if (receiver?.side === -1) this.receiver = receiver
  }

  startRestart(r: Restart) {
    this.releaseDelay = 0
    this.untouched = this.violation = null
    this.receiver = undefined
    this.taker = undefined
    this.locked = 0.32
    this.lastTeam = r.team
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
      if (nearest && distance(nearest,r)<distance(game.playerPosition,r)) this.swap(nearest,at,facing)
      else this.handoff = {...at,facing}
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

  /** The blue keeper throws to the teammate furthest from red. */
  awayRestartAngle(r: Restart) {
    if (this.hasKeepers && keeperRestart(r)) {
      let best = 0, target: Outfielder | undefined
      for (const p of this.players) {
        if (p.side > 0) continue
        const space = Math.min(distance(p,game.playerPosition), ...this.players.filter(q=>q.side>0).map(q=>distance(p,q)))
        if (space > best) { best = space; target = p }
      }
      if (target) return Math.atan2(target.x-r.x,target.z-r.z)
    }
    // With no teammate behind, open forwards and away from the human.
    if (r.kind === 'kickoff') return restartAngle(r,!this.alone ? {x:0,z:0} : {x:-1,z:-Math.sign(game.playerPosition.z)})
    return restartAngle(r,{x:-0.8,z:-Math.sign(r.z)})
  }

  resume(body: RapierRigidBody, r: Restart, angle: number, shoot: boolean) {
    this.releaseDelay=0.24
    this.untouched=r
    this.throwing=this.hasKeepers && r.kind==='clearance'
    this.kicker = r.team * (this.hasKeepers && keeperRestart(r) ? 1 : this.taker?.number ?? match.getState().number)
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
    const speed = shoot ? 15 : this.alone && !thrown ? 5 : 10
    // Keepers throw over nearby players, because a throw touched inside the area is retaken.
    const lift = shoot ? 1.8 : thrown ? 4 : 0.2
    strikeBall(body,shoot?'kick':'pass',{ x:Math.sin(angle)*speed,y:lift,z:Math.cos(angle)*speed },r.team)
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
    for (const p of this.players) {
      if (p.side < 0 && distance(p,ball) < TACKLE_CONFIG.stunRadius) p.cooldown = TACKLE_CONFIG.stun
    }
  }

  /** Stop bots running on the spot once updates end. */
  rest() {
    for (const p of this.players) p.animation.current = 'idle'
  }
  protected locked = 0
  protected receiver: Outfielder | undefined
  protected receiveTime = 0

  /** Positions only. `resetPlay` in Match.ts resets the phase and controlled number. */
  reset() {
    for (const p of this.players) p.reset()
    this.active = false
    this.releaseDelay = 0
    this.handoff = null
    this.untouched = this.violation = null
    this.taker = undefined
    this.lastTeam = 1
    this.locked = this.receiveTime = 0
    this.receiver = undefined
  }
}
