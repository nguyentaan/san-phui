import { strikeBall } from './BallControlSystem'
import { beginRestart, match, resumePlay, setControlled } from './Match'
import type { Restart } from './Restarts'
import { inArea, indirect, keeperRestart, restartAngle } from './Restarts'
import type { RapierRigidBody } from '@react-three/rapier'
import { MathUtils } from 'three'
import { gameRuntime as game } from '../core/GameRuntime'
import { TACKLE_CONFIG } from '../core/GameConfig'
import type { FieldBounds } from '../core/FieldBounds'
import type { Vec2 } from '../../shared/types/game'
import type { PlayerAnimationState } from '../entities/player/PlayerModel'

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z)
const clamp = MathUtils.clamp

export class Outfielder {
  x = 0
  z = 0
  facing = 0
  cooldown = 0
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
    this.animation.current = 'idle'
  }
}

/** Home attacks +X. The human fills the fourth home outfield slot. */
export class Squad {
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
  active = false
  lastTeam = 1
  handoff: (Vec2 & { facing: number }) | null = null
  private taker?: Outfielder
  private kickoffSupport?: Outfielder
  untouched: Restart | null = null
  violation: Restart | null = null
  private kicker = 0
  private throwing = false
  private releaseDelay = 0
  get holdingStep() { return this.releaseDelay > 0 }

  takeHandoff() {
    const next = this.handoff
    this.handoff = null
    return next
  }

  recordTouch(id:number, ball:Vec2, bounds:FieldBounds) {
    if (this.untouched && !this.violation) {
      if (this.throwing && inArea(ball,this.untouched.team,bounds)) this.violation=this.untouched
      // Alone in 1v1, the taker has nobody to pass to and may play the ball again.
      else if (id===this.kicker && this.hasKeepers) this.violation=indirect(ball,-Math.sign(id),bounds)
      this.untouched=null
    }
    this.lastTeam=Math.sign(id)
  }

  private swap(p: Outfielder, at: Vec2, facing: number) {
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
    if (r.kind === 'kickoff') return restartAngle(r,this.hasKeepers ? {x:0,z:0} : {x:-1,z:-Math.sign(game.playerPosition.z)})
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
    const speed = shoot ? 15 : this.hasKeepers ? 10 : 5
    // Keepers throw over nearby players, because a throw touched inside the area is retaken.
    const lift = shoot ? 1.8 : this.hasKeepers && keeperRestart(r) ? 4 : 0.2
    strikeBall(body,shoot?'kick':'pass',{ x:Math.sin(angle)*speed,y:lift,z:Math.cos(angle)*speed })
    body.setAngvel({x:0,y:0,z:0},true)
    if (this.taker) {
      this.taker.cooldown = this.hasKeepers ? 0.65 : 0.3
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
  private locked = 0
  private receiver: Outfielder | undefined
  private receiveTime = 0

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

  passTarget(ball: Vec2, facing: number) {
    let best = -Infinity
    let target: Outfielder | undefined
    for (const p of this.players) {
      const d = distance(p, ball)
      if (p.side < 0 || d < 1.4 || d > 15) continue
      const alignment = ((p.x-ball.x)*Math.sin(facing) + (p.z-ball.z)*Math.cos(facing)) / d
      const score = alignment - d * 0.025
      if (score > best) { best = score; target = p }
    }
    this.receiver = target
    this.receiveTime = 1.45
    return target ? Math.atan2(target.x - ball.x, target.z - ball.z) : facing
  }

  update(body: RapierRigidBody, bounds: FieldBounds, dt: number) {
    const ball = body.translation(), v = body.linvel(), human = game.playerPosition
    if (this.throwing && this.untouched && !inArea(ball,this.untouched.team,bounds)) this.throwing=false
    this.active ||= game.playerVelocity.lengthSq() > 0.01 || game.strikeKind !== null
    if (!this.active) return
    game.defenderGap = Infinity
    for (const p of this.players) {
      if (p.side < 0) game.defenderGap = Math.min(game.defenderGap, distance(p,ball))
    }
    this.releaseDelay = Math.max(0,this.releaseDelay-dt)
    this.locked -= dt
    this.receiveTime -= dt
    if (this.receiveTime <= 0) this.receiver = undefined
    if (game.controllingBall && !this.untouched) this.lastTeam = 1
    let red: Outfielder | undefined, blue: Outfielder | undefined
    for (const p of this.players) {
      p.cooldown -= dt
      if (p.cooldown > 0) continue
      if (p.side > 0 && (!red || distance(p,ball) < distance(red,ball))) red = p
      if (p.side < 0 && (!blue || distance(p,ball) < distance(blue,ball))) blue = p
    }
    if (this.receiver?.side === 1 && (!red || distance(red,ball)>0.91)) red = this.receiver
    if (this.receiver?.side === -1) blue = this.receiver
    const { halfLength: length, halfWidth: width } = bounds
    for (const p of this.players) {
      if (p===this.taker && this.holdingStep) continue
      const attacking = p.side === this.lastTeam
      const chase = p === blue || (p === red && !game.controllingBall &&
        (this.receiver === p || distance(human, ball) > 2.3))
      // Shift the formation together, leaving width on the opposite flank.
      let x = p.side * (p.depth + (attacking ? 4.8 : -1.2)) + ball.x * 0.37
      let z = p.lane + ball.z * 0.26
      if (chase) {
        const lead = Math.min(0.22, distance(p,ball) / 26)
        x = ball.x + v.x * lead - p.side * 0.43
        z = ball.z + v.z * lead
      }
      let dx = clamp(x,-length+0.5,length-0.5)-p.x
      let dz = clamp(z,-width+0.4,width-0.4)-p.z
      const gap = Math.hypot(dx,dz)
      const pace = Math.min(gap*4, chase ? 5.15 : 3.65)
      dx *= pace / Math.max(0.01,gap)
      dz *= pace / Math.max(0.01,gap)
      for (let i=0; i<=this.players.length; i++) {
        const other = this.players[i] ?? human
        if (other === p) continue
        const d = distance(p, other)
        if (d >= 1.05) continue
        const push = (1.05-d) * 8 / Math.max(d,0.01)
        dx += (p.x-other.x)*push
        dz += (p.z-other.z)*push
      }
      p.x = clamp(p.x+dx*dt,-length+0.36,length-0.36)
      p.z = clamp(p.z+dz*dt,-width+0.36,width-0.36)
      const moving = Math.hypot(dx,dz) > 0.35
      const heading = moving ? Math.atan2(dx,dz) : Math.atan2(ball.x-p.x,ball.z-p.z)
      const turn = heading-p.facing
      p.facing += Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*11)
      if (p.cooldown < 0.2) p.animation.current = moving ? (pace > 3 ? 'run' : 'walk') : 'idle'
      if (this.throwing && this.untouched) continue
      if (!chase || this.locked > 0 || ball.y > 0.55 || distance(p,ball) > 0.91 ||
          Math.hypot(v.x,v.z) > 13 || (game.controllingBall && distance(p,ball) > 0.65)) continue

      this.recordTouch(p.side*p.number,ball,bounds)
      if (this.violation) return
      if (p.side === 1) {
        const facing = Math.atan2(ball.x-p.x,ball.z-p.z)
        this.swap(p,{x:p.x,z:p.z},facing)
        body.setLinvel({x:0,y:0,z:0},true)
        body.setAngvel({x:0,y:0,z:0},true)
        game.controllingBall = true
        this.lastTeam = 1
        return
      }
      const goalDistance = length - p.side * ball.x
      const shoot = goalDistance < 8 && Math.abs(ball.z) < 5.6
      let target: Vec2 = { x: p.side*length, z: shoot ? (ball.z > 0 ? -1.48 : 1.48) : 0 }
      this.receiver = undefined
      if (!shoot) {
        let best = -Infinity
        for (const mate of this.players) {
          const gain = (mate.x-ball.x)*p.side
          if (mate.side !== p.side || gain < 1 || distance(mate,ball) > 13 || gain <= best) continue
          best = gain
          this.receiver = mate
          target = mate
        }
      }
      const carry = !shoot && !this.receiver
      const angle = Math.atan2(target.x-ball.x,target.z-ball.z)
      const speed = shoot ? 17 : carry ? 4.4 : 10
      const velocity = { x: Math.sin(angle)*speed, y: shoot ? 3.1 : 0.15, z: Math.cos(angle)*speed }
      if (carry) body.setLinvel(velocity,true)
      else strikeBall(body, shoot ? 'kick' : 'pass', velocity)
      game.controllingBall = false
      this.lastTeam = p.side
      this.receiveTime = 1.4
      this.locked = carry ? 0.18 : 0.24
      p.facing = angle
      p.cooldown = carry ? 0.12 : 0.62
      p.animation.current = shoot ? 'kick' : carry ? 'run' : 'pass'
    }
  }
}