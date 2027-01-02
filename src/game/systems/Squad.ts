import { loftFlight, predictBallLanding, strikeBall } from './BallControlSystem'
import type { Outfielder } from './Outfielder'
import { inArea, keeperRestart, restartAngle, type Restart } from './Restarts'
import { CALL_RUN_CONFIG, SquadRestarts } from './SquadRestarts'
import type { RapierRigidBody } from '@react-three/rapier'
import { blueSkill } from './Match'
import { DIFFICULTY_CONFIG, PASS_CONFIG, PITCH_AI_CONFIG, SMALL_GOAL_AIM } from '../core/GameConfig'
import { gameRuntime as game } from '../core/GameRuntime'
import { BALL_CONFIG } from '../core/AssetConfig'
import type { FieldBounds } from '../core/FieldBounds'
import type { Vec2 } from '../../shared/types/game'
import { clamp, distance } from '../../shared/utils/math'
import { STRIKE_TIMING } from '../entities/player/PlayerAnimations'

const BOT_STRIKE_COOLDOWN = 0.62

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
  /** Aim point chosen by the last `passTarget` call, or null when no teammate is available. */
  passAim: Vec2 | null = null

  /** The red teammate who best matches the direction the human faces, or the one called by Q. */
  findPass(ball: Vec2, facing: number, distribution = false) {
    let best = -Infinity
    let target: Outfielder | undefined
    let called: Outfielder | undefined
    for (const p of this.players) {
      const d = distance(p, ball)
      if (p.side < 0 || d < PASS_CONFIG.minDistance || d > PASS_CONFIG.maxDistance) continue
      if (distribution && p.x < ball.x + 4.2) continue
      if (p === this.calledRunner && this.callTime > 0) called = p
      const alignment = ((p.x-ball.x)*Math.sin(facing) + (p.z-ball.z)*Math.cos(facing)) / d
      const score = alignment - d * 0.025
      if (score > best) { best = score; target = p }
    }
    return called ?? target
  }

  passTarget(ball: Vec2, facing: number, through = false, bounds: FieldBounds = this.field, lofted = false) {
    const target = this.receiver = this.findPass(ball, facing)
    this.receiveTime = through ? PASS_CONFIG.throughReceiveTime : PASS_CONFIG.receiveTime
    this.passAim = null
    if (!target) return facing
    // Lead the runner towards the far goal and leave room to collect the ball.
    // The lead stops at the goal margin line of the active pitch (12.4 m on 28x18, 18.4 m on 40x22).
    const called = target === this.calledRunner && this.callTime > 0
    const goalLine = bounds.halfLength - CALL_RUN_CONFIG.goalMargin
    let x = target.x, z = target.z
    if (through) {
      x += Math.max(0, Math.min(3.4, goalLine - target.x))
    } else if (called) {
      x += Math.min(CALL_RUN_CONFIG.passLead, Math.max(0, goalLine - target.x))
    } else {
      // Lead a moving teammate into stride so the ball meets their run instead of their back.
      const pace = Math.hypot(target.vx, target.vz)
      if (pace > 0.2) {
        const flight = lofted
          ? loftFlight(Math.hypot(target.x - ball.x, target.z - ball.z)) * PASS_CONFIG.loft.leadShare
          : PASS_CONFIG.leadTime
        const cap = lofted ? PASS_CONFIG.loft.maxLead : PASS_CONFIG.maxLead
        const share = Math.min(cap, pace * flight) / pace
        x += target.vx * share
        z += target.vz * share
        const margin = bounds.halfWidth - 0.5
        x = Math.min(goalLine, Math.max(-bounds.halfLength + 0.5, x))
        z = Math.min(margin, Math.max(-margin, z))
      }
    }
    this.passAim = { x, z }
    return Math.atan2(x - ball.x, z - ball.z)
  }

  /**
   * Choose the teammate for a red kick-in or corner, and return the direction of the ball.
   * `origin` is the keeper's current holding spot for keeper restarts once he can move.
   */
  aimRestart(r: Restart, direction: Vec2, through: boolean, kicking: boolean, origin: Vec2 = r) {
    const facing = restartAngle(r, direction)
    const setPiece = r.team === 1 && (r.kind === 'line' || r.kind === 'corner')
    const distribution = this.hasKeepers && r.team === 1 && keeperRestart(r) && !kicking
    const mate = this.restartMate = setPiece || distribution ? this.findPass(origin, facing, distribution) : undefined
    // D follows the arrows. A pass goes to the ring.
    if (!mate || (kicking && (direction.x || direction.z))) return facing
    return Math.atan2(mate.x - origin.x + (through ? 2.6 : 0), mate.z - origin.z)
  }

  update(body: RapierRigidBody, bounds: FieldBounds, dt: number) {
    // Keep the stored pitch bounds current during open play so passTarget leads stay pitch-relative.
    this.field = bounds
    const ball = body.translation(), v = body.linvel(), human = game.playerPosition
    if (this.callTime > 0) {
      this.callTime -= dt
      if (this.callTime <= 0) this.clearCall()
    }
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
    if (this.receiver?.side === 1 && (!red || distance(red,ball)>PASS_CONFIG.receiveRadius)) red = this.receiver
    if (this.receiver?.side === -1) blue = this.receiver
    const { halfLength: length, halfWidth: width } = bounds
    const depthGrowth = length / PITCH_AI_CONFIG.referenceHalfLength - 1
    const formationScale = 1 + depthGrowth * PITCH_AI_CONFIG.formationShare
    const widthScale = width / PITCH_AI_CONFIG.referenceHalfWidth
    const shotRangeScale = 1 + depthGrowth * PITCH_AI_CONFIG.shotRangeShare
    const baseSkill = blueSkill(this.size)
    const theirs = {
      ...baseSkill,
      chase: baseSkill.chase * (1 + depthGrowth * PITCH_AI_CONFIG.chaseShare),
      support: baseSkill.support * (1 + depthGrowth * PITCH_AI_CONFIG.supportShare),
      carry: baseSkill.carry * (1 + depthGrowth * PITCH_AI_CONFIG.carryShare),
    }
    // Without a keeper or teammates, a lone defender needs more speed to matter.
    const blueChase = theirs.chase * (this.hasKeepers ? 1 : 1.15)
    let second: Outfielder | undefined
    if (theirs.doublePress && this.lastTeam > 0) {
      for (const p of this.players) {
        if (p.side < 0 && p !== blue && p.cooldown <= 0 && (!second || distance(p,ball) < distance(second,ball))) second = p
      }
    }
    // When red attacks, the spare blue player nearest the goal stands between the ball and the goal.
    let cover: Outfielder | undefined
    if (this.lastTeam > 0 && ball.x > 0) {
      for (const p of this.players) {
        if (p.side < 0 && p !== blue && p !== second && (!cover || length-p.x < length-cover.x)) cover = p
      }
    }
    for (const p of this.players) {
      if (p===this.taker && this.holdingStep) continue
      const skill = p.side < 0 ? theirs : DIFFICULTY_CONFIG.normal
      const attacking = p.side === this.lastTeam
      const chase = p === blue || p === second || (p === red && !game.controllingBall &&
        (this.receiver === p || distance(human, ball) > 2.3))
      // Shift the formation together, leaving width on the opposite flank. Scale depths and lanes with the pitch.
      let x = p.side * (p.depth + (attacking ? 4.8 : -1.2)) * formationScale + ball.x * 0.37
      let z = p.lane * widthScale + ball.z * 0.26
      if (chase) {
        const lead = p.side < 0 ? Math.min(skill.anticipate, distance(p,ball) / blueChase) : Math.min(0.22, distance(p,ball) / 26)
        x = ball.x + v.x * lead - p.side * 0.43
        z = ball.z + v.z * lead
      }
      // Under a high pass, a red receiver runs to where it comes down, not to where it is.
      if (p === this.receiver && p.side === 1 && ball.y > 0.55) {
        const landing = predictBallLanding(ball, v, BALL_CONFIG.radius)
        x = landing.x
        z = landing.z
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
      // A called runner sprints to the chosen space unless it is coming for a high pass.
      const called = p === this.calledRunner && this.callTime > 0 && this.calledTarget &&
        !(p === this.receiver && ball.y > 0.55)
      if (called && this.calledTarget) {
        x = this.calledTarget.x
        z = this.calledTarget.z
      }
      let dx = clamp(x,-length+0.5,length-0.5)-p.x
      let dz = clamp(z,-width+0.4,width-0.4)-p.z
      const gap = Math.hypot(dx,dz)
      const chasingThroughBall = p === this.receiver && p.side === 1 && game.throughPass
      const pace = Math.min(gap*4, called ? CALL_RUN_CONFIG.speed : chasingThroughBall ? 7.5 : chase || p === cover ? p.side < 0 ? blueChase : skill.chase : skill.support)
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
      const previousX = p.x, previousZ = p.z
      p.x = clamp(p.x+dx*dt,-length+0.36,length-0.36)
      p.z = clamp(p.z+dz*dt,-width+0.36,width-0.36)
      if (dt > 0) {
        p.vx = Math.max(-9.5, Math.min(9.5, (p.x - previousX) / dt))
        p.vz = Math.max(-9.5, Math.min(9.5, (p.z - previousZ) / dt))
      }
      const moving = Math.hypot(dx,dz) > 0.35
      const heading = moving ? Math.atan2(dx,dz) : Math.atan2(ball.x-p.x,ball.z-p.z)
      const turn = heading-p.facing
      p.facing += Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*11)
      const passRecovered = moving && p.animation.current === 'pass' &&
        p.cooldown <= BOT_STRIKE_COOLDOWN - STRIKE_TIMING.pass.follow
      if (p.cooldown < 0.2 || passRecovered) p.animation.current = moving ? (pace > 6 ? 'sprint' : pace > 3 ? 'run' : 'walk') : 'idle'
      if (this.throwing && this.untouched) continue
      if (!chase || this.locked > 0 || ball.y > 0.55 ||
          distance(p,ball) > (p === this.receiver && p.side === 1 ? PASS_CONFIG.receiveRadius : 0.91) ||
          Math.hypot(v.x,v.z) > (p === this.receiver && p.side === 1 ? PASS_CONFIG.receiveSpeed : 13) ||
          (game.controllingBall && distance(p,ball) > skill.steal)) continue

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
      // Vary the distance, corner, pass and dribble, so the same attack does not repeat.
      // An empty goal in 1v1 is worth a longer shot.
      const range = skill.shotRange * (this.hasKeepers ? 1 : 1.4) * shotRangeScale
      const shoot = goalDistance < range * (0.65 + Math.random()*0.35) && Math.abs(ball.z) < 5.6 * widthScale
      const corner = this.hasKeepers ? 1.48 : SMALL_GOAL_AIM.corner
      const error = skill.shotError * (this.hasKeepers ? 1 : SMALL_GOAL_AIM.error)
      let target: Vec2 = { x: p.side*length, z: shoot ? (Math.random() < 0.5 ? -corner : corner) + (Math.random()*2-1)*error : 0 }
      const rivals = [human, ...this.players.filter(q => q.side !== p.side)]
      this.receiver = undefined
      const pressure = Math.min(...rivals.map(q => distance(q,ball)))
      // With room to run, only pass on some touches.
      if (!shoot && (pressure < 2.5 || Math.random() < 0.25)) {
        let best = -Infinity
        for (const mate of this.players) {
          const gain = (mate.x-ball.x)*p.side
          if (mate.side !== p.side || gain < 1 || distance(mate,ball) > 13 ||
              clearance(ball,mate,rivals) < 1.4) continue
          const value = gain * (0.4 + Math.random())
          if (value <= best) continue
          best = value
          this.receiver = mate
          target = { x: clamp(mate.x + p.side*skill.passLead,-length+1,length-1), z: mate.z }
        }
      }
      // Dribbling out of defence with a rival this close loses the ball, so clear it up the wing.
      // Not in 1v1, where the far goal is empty.
      const clear = this.hasKeepers && !shoot && !this.receiver && p.side*ball.x < 0 && pressure < 1.8
      if (clear) target = { x: p.side*length, z: (Math.sign(ball.z) || 1)*width*0.75 }
      const carry = !shoot && !clear && !this.receiver
      let angle = Math.atan2(target.x-ball.x,target.z-ball.z)
      if (carry || clear) {
        let best = -Infinity
        const straight = angle, look = clear ? 6 : 2.5
        for (const turn of [0,0.5,-0.5,1,-1,1.5,-1.5]) {
          const to = { x:ball.x+Math.sin(straight+turn)*look, z:ball.z+Math.cos(straight+turn)*look }
          if (Math.abs(to.z) > width-0.6) continue
          const value = Math.cos(turn) + Math.min(1.6,clearance(ball,to,rivals)) + (carry ? Math.random()*0.3 : 0)
          if (value > best) { best = value; angle = straight+turn }
        }
      }
      const speed = shoot ? skill.shotSpeed : carry ? skill.carry : clear ? 14 : 10
      const velocity = { x: Math.sin(angle)*speed, y: shoot ? 3.1 : clear ? 3.5 : 0.15, z: Math.cos(angle)*speed }
      if (carry) {
        // A carried ball is the carrier's, not a clean pass from the other team.
        game.strikeTeam = p.side
        body.setLinvel(velocity,true)
      } else strikeBall(body, shoot ? 'kick' : 'pass', velocity, p.side)
      game.controllingBall = false
      this.lastTeam = p.side
      this.receiveTime = 1.4
      this.locked = carry ? 0.18 : 0.24
      p.facing = angle
      p.cooldown = carry ? 0.12 : BOT_STRIKE_COOLDOWN
      p.animation.current = shoot ? 'kick' : carry ? 'run' : 'pass'
    }
  }
}
