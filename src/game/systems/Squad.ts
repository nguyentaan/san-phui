import { strikeBall } from './BallControlSystem'
import type { Outfielder } from './Outfielder'
import { inArea } from './Restarts'
import { SquadRestarts } from './SquadRestarts'
import type { RapierRigidBody } from '@react-three/rapier'
import { match } from './Match'
import { DIFFICULTY_CONFIG } from '../core/GameConfig'
import { gameRuntime as game } from '../core/GameRuntime'
import type { FieldBounds } from '../core/FieldBounds'
import type { Vec2 } from '../../shared/types/game'
import { clamp, distance } from '../../shared/utils/math'

/** How far the nearest rival stands from the straight line between two points. */
export function clearance(from: Vec2, to: Vec2, rivals: Vec2[]) {
  const dx = to.x-from.x, dz = to.z-from.z
  const length2 = Math.max(0.01,dx*dx+dz*dz)
  return Math.min(...rivals.map(r => {
    const t = clamp(((r.x-from.x)*dx+(r.z-from.z)*dz)/length2,0,1)
    return Math.hypot(from.x+dx*t-r.x,from.z+dz*t-r.z)
  }))
}

/** Bot decisions while the ball is in play: position, chase, pass and shoot. */
export class Squad extends SquadRestarts {
  private wedge = { x: 0, z: 0, time: 0 }

  /** The red teammate who best matches the direction the human faces. */
  findPass(ball: Vec2, facing: number) {
    let best = -Infinity
    let target: Outfielder | undefined
    for (const p of this.players) {
      const d = distance(p, ball)
      if (p.side < 0 || d < 1.4 || d > 15) continue
      const alignment = ((p.x-ball.x)*Math.sin(facing) + (p.z-ball.z)*Math.cos(facing)) / d
      const score = alignment - d * 0.025
      if (score > best) { best = score; target = p }
    }
    return target
  }

  passTarget(ball: Vec2, facing: number, through = false) {
    const target = this.receiver = this.findPass(ball, facing)
    this.receiveTime = through ? 2.15 : 1.45
    if (!target) return facing
    // Lead the runner towards the far goal and leave room to collect the ball.
    const lead = through ? Math.max(0, Math.min(3.4, 12.4 - target.x)) : 0
    return Math.atan2(target.x + lead - ball.x, target.z - ball.z)
  }

  update(body: RapierRigidBody, bounds: FieldBounds, dt: number) {
    const ball = body.translation(), v = body.linvel(), human = game.playerPosition
    if (this.throwing && this.untouched && !inArea(ball,this.untouched.team,bounds)) this.throwing=false
    this.active ||= game.playerVelocity.lengthSq() > 0.01 || game.strikeKind !== null
    if (!this.active) return
    // A ball resting on players is too high for anyone to play, so bounce it clear towards midfield.
    // It can vibrate, so judge by distance and not by speed.
    if (ball.y < 0.45 || Math.hypot(v.x,v.z) > 1 || distance(ball,this.wedge) > 0.3) this.wedge = { x:ball.x, z:ball.z, time:0 }
    else this.wedge.time += dt
    if (this.wedge.time > 0.5) {
      this.wedge.time = 0
      // Squeezed between bodies, it ignores a push until it is above their heads.
      body.setTranslation({ x:ball.x, y:1.55, z:ball.z },true)
      body.setLinvel({ x:-Math.sign(ball.x || 1)*4, y:1.5, z:-Math.sign(ball.z || 1)*2 },true)
    }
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
      // The taker leaves the ball to a teammate. A second touch is a foul.
      if (this.untouched && !this.alone && p.side*p.number === this.kicker) continue
      if (p.side > 0 && (!red || distance(p,ball) < distance(red,ball))) red = p
      if (p.side < 0 && (!blue || distance(p,ball) < distance(blue,ball))) blue = p
    }
    if (this.receiver?.side === 1 && (!red || distance(red,ball)>0.91)) red = this.receiver
    if (this.receiver?.side === -1) blue = this.receiver
    const { halfLength: length, halfWidth: width } = bounds
    // When red attacks, the spare blue player nearest the goal stands between the ball and the goal.
    let cover: Outfielder | undefined
    if (this.lastTeam > 0 && ball.x > 0) {
      for (const p of this.players) {
        if (p.side < 0 && p !== blue && (!cover || length-p.x < length-cover.x)) cover = p
      }
    }
    const blueSkill = DIFFICULTY_CONFIG[match.getState().difficulty]
    for (const p of this.players) {
      if (p===this.taker && this.holdingStep) continue
      const skill = p.side < 0 ? blueSkill : DIFFICULTY_CONFIG.normal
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
      if (attacking && !chase && p.side === 1 && game.controllingBall && p.lane !== 0) {
        // Overlap the ball carrier and offer a clear passing option on either wing.
        x = Math.max(x, ball.x + 3.4)
        z = p.lane + ball.z * 0.32
      }
      if (p === cover) {
        x = ball.x + (length-ball.x)*0.4
        z = ball.z*0.6
      }
      let dx = clamp(x,-length+0.5,length-0.5)-p.x
      let dz = clamp(z,-width+0.4,width-0.4)-p.z
      const gap = Math.hypot(dx,dz)
      const chasingThroughBall = p === this.receiver && p.side === 1 && game.throughPass
      const pace = Math.min(gap*4, chasingThroughBall ? 7.5 : chase || p === cover ? skill.chase : skill.support)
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
      if (p.cooldown < 0.2) p.animation.current = moving ? (pace > 6 ? 'sprint' : pace > 3 ? 'run' : 'walk') : 'idle'
      if (this.throwing && this.untouched) continue
      if (!chase || this.locked > 0 || ball.y > 0.55 || distance(p,ball) > 0.91 ||
          Math.hypot(v.x,v.z) > (p === this.receiver && p.side === 1 ? 16 : 13) || (game.controllingBall && distance(p,ball) > skill.steal)) continue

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
      const shoot = goalDistance < skill.shotRange && Math.abs(ball.z) < 5.6
      let target: Vec2 = { x: p.side*length, z: shoot ? (ball.z > 0 ? -1.48 : 1.48) + (Math.random()*2-1)*skill.shotError : 0 }
      const rivals = [human, ...this.players.filter(q => q.side !== p.side)]
      this.receiver = undefined
      if (!shoot) {
        let best = -Infinity
        for (const mate of this.players) {
          const gain = (mate.x-ball.x)*p.side
          if (mate.side !== p.side || gain < 1 || distance(mate,ball) > 13 || gain <= best ||
              (skill.findsSpace && clearance(ball,mate,rivals) < 1.4)) continue
          best = gain
          this.receiver = mate
          target = mate
        }
      }
      // Dribbling out of defence with a rival this close loses the ball, so clear it up the wing.
      // Not in 1v1, where the far goal is empty.
      const clear = this.hasKeepers && !shoot && !this.receiver && skill.findsSpace && p.side*ball.x < 0 && Math.min(...rivals.map(q => distance(q,ball))) < 1.8
      if (clear) target = { x: p.side*length, z: (Math.sign(ball.z) || 1)*width*0.75 }
      const carry = !shoot && !clear && !this.receiver
      let angle = Math.atan2(target.x-ball.x,target.z-ball.z)
      if ((carry || clear) && skill.findsSpace) {
        let best = -Infinity
        const straight = angle, look = clear ? 6 : 2.5
        for (const turn of [0,0.5,-0.5,1,-1,1.5,-1.5]) {
          const to = { x:ball.x+Math.sin(straight+turn)*look, z:ball.z+Math.cos(straight+turn)*look }
          if (Math.abs(to.z) > width-0.6) continue
          const value = Math.cos(turn) + Math.min(1.6,clearance(ball,to,rivals))
          if (value > best) { best = value; angle = straight+turn }
        }
      }
      const speed = shoot ? skill.shotSpeed : carry ? skill.carry : clear ? 14 : 10
      const velocity = { x: Math.sin(angle)*speed, y: shoot ? 3.1 : clear ? 3.5 : 0.15, z: Math.cos(angle)*speed }
      if (carry) body.setLinvel(velocity,true)
      else strikeBall(body, shoot ? 'kick' : 'pass', velocity, p.side)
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
