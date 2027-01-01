import { CENTRE_DROP, centreDropFor, keeperRestart, type Restart } from './Restarts'
import type { Squad } from './Squad'
import type { RapierRigidBody } from '@react-three/rapier'
import { awayRestartReady, judgeBall, match, playStopped, score, tick } from './Match'
import { bendBall, touchBall } from './BallControlSystem'
import { getFieldBounds, type FieldBounds } from '../core/FieldBounds'
import { KEEPER_CARRY_CONFIG, SET_PIECE_CONFIG } from '../core/GameConfig'
import { inputManager } from '../controls/InputManager'
import { emit } from '../core/GameEvents'
import { gameRuntime } from '../core/GameRuntime'
import { Vector3 } from 'three'
import { keeperConfig, type Delivery } from './KeeperConfig'
import { resolveContact } from './KeeperHandling'
import type { PitchConfig } from '../../shared/types/game'

/** The ball rules of one mount: goals, restarts, touches and the clock. `Football.tsx` connects them to physics. */
export class BallStep {
  private readonly incoming = new Vector3()
  private release: { angle:number; shoot:boolean; delivery:Delivery; time:number } | null = null
  private challengeDelay = 0
  private shotTime = 0
  private lastTouch = -1
  private parried = false
  private pending: Restart | null = null
  private previous: { x: number; y: number; z: number }
  private readonly bounds: FieldBounds
  private readonly pitch: PitchConfig
  private readonly spawn: [number, number]
  private readonly radius: number
  private readonly squad?: Squad

  constructor(pitch: PitchConfig, spawn: [number, number], radius: number, squad?: Squad) {
    this.pitch = pitch
    this.spawn = spawn
    this.radius = radius
    this.squad = squad
    this.bounds = getFieldBounds(pitch)
    this.previous = { x: spawn[0], y: radius, z: spawn[1] }
  }

  beforePhysics(body: RapierRigidBody, dt: number) {
    const phase = match.getState().phase
    if (phase.kind === 'playing') bendBall(body, dt)
    this.incoming.copy(body.linvel())
    if (phase.kind !== 'result' || (phase.result !== 'goal' && phase.result !== 'away')) return
    const p = body.translation()
    const side = phase.result === 'goal' ? 1 : -1
    const stretch = side * p.x + this.radius - this.bounds.halfLength - this.pitch.goalDepth
    if (stretch > 0) {
      const v = body.linvel()
      const spring = 135 * stretch + 27 * Math.max(0, side * v.x)
      body.setLinvel({ x:v.x - side * spring * dt, y:v.y * 0.86, z:v.z * 0.78 }, true)
    }
  }

  afterPhysics(body: RapierRigidBody) {
    if (this.pending || match.getState().phase.kind !== 'playing') return
    const p = body.translation()
    this.pending = judgeBall(this.previous,p,this.pitch,this.radius,this.squad)
    const phase = match.getState().phase
    if (phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away')) {
      const v = body.linvel()
      const delay = Math.min(0.32, (this.pitch.goalDepth - this.radius * 2) / Math.max(1, Math.abs(v.x)))
      const impact = gameRuntime.netImpact
      impact.z = p.z + v.z * delay
      impact.y = Math.max(this.radius, p.y + v.y * delay - 4.905 * delay ** 2)
      impact.speed = Math.abs(v.x)
      impact.delay = delay
    }
    this.previous = p
    gameRuntime.ballPosition.set(p.x, p.y, p.z)
    const v = body.linvel()
    gameRuntime.ballVelocity.set(v.x, v.y, v.z)
    // A glancing touch can still go in. Wait until the ball is clear.
    if (this.parried && phase.kind === 'playing' && (v.x <= 0 || Math.abs(p.z) > this.pitch.goalWidth / 2 + this.radius)) {
      score('save')
      this.parried = false
    }
  }

  /** The ball hit the rigid body with this name. */
  touched(body: RapierRigidBody, name?: string) {
    gameRuntime.curveTime = 0
    if (name === 'goal-frame' && match.getState().phase.kind === 'playing' && gameRuntime.ballVelocity.lengthSq() > 9) {
      emit({ kind: 'post' })
    }
    if (match.getState().phase.kind !== 'playing' || gameRuntime.resetBall || this.squad?.holdingStep) return
    const team = name?.startsWith('home-') ? 1 : name === 'goalkeeper' || name?.startsWith('away-') ? -1 : 0
    const id = team || (name === 'human-player' ? match.getState().number : Number(name))
    if (id) this.squad?.recordTouch(id,body.translation(),this.bounds)
    // A deflected pass belongs to the team that touched it last, so an opponent's block is not a clean pass.
    if (team && gameRuntime.strikeKind === 'pass' && team !== gameRuntime.strikeTeam) gameRuntime.strikeTeam = team
    if (!team || this.pending || this.squad?.violation) return
    const motion = team === 1 ? gameRuntime.homeMotion : gameRuntime.awayMotion
    const outcome = resolveContact(body,name?.slice(5) ?? '',team,this.bounds,this.incoming,motion)
    if (motion) {
      motion.contacts++
      motion.outcome = outcome
    }
    // A real challenge interrupts assisted dribble touches until the rebound is playable.
    if (team < 0 && gameRuntime.controllingBall) {
      gameRuntime.controllingBall = false
      this.challengeDelay = 0.23
    }
    if (!this.squad) {
      if (team === -1) this.parried = true
    } else if (outcome === 'catch') {
      this.pending = {kind:'keeper', team, x:team*(1.85-this.bounds.halfLength), z:body.translation().z}
      emit({ kind:'save' })
    }
  }

  step(body: RapierRigidBody, dt: number, time: number) {
    if (gameRuntime.resetBall) {
      inputManager.setRestartControls(false)
      this.release = null
      this.pending = this.squad ? { kind:'kickoff', team:gameRuntime.kickoffTeam, x:0, z:0 } : null
      body.setEnabled(true)
      this.squad?.reset()
      gameRuntime.fieldPlayers = this.squad?.players ?? []
      gameRuntime.defenderGap = Infinity
      gameRuntime.keeperPosition.set(100,0,0)
      this.previous = { x: this.spawn[0], y: this.radius + 0.03, z: this.spawn[1] }
      body.setTranslation(this.previous, true)
      this.parried = false
      this.shotTime = this.challengeDelay = 0
      gameRuntime.controllingBall = false
      gameRuntime.strikeKind = null
      this.lastTouch = -1
      body.setLinvel({ x: 0, y: 0, z: 0 }, true)
      body.setAngvel({ x: 0, y: 0, z: 0 }, true)
      gameRuntime.resetBall = false
    }
    if (playStopped()) {
      this.squad?.rest()
      gameRuntime.ballPosition.copy(body.translation())
      gameRuntime.ballVelocity.copy(body.linvel())
      return
    }
    if (match.getState().challenge && gameRuntime.strikeKind === 'kick') {
      this.shotTime += Math.min(dt, 0.05)
      if (this.shotTime >= 2.5) {
        score('miss')
        return
      }
    }
    if (this.squad?.violation) this.pending = this.squad.violation
    if (this.squad && this.pending) {
      const r = this.pending
      this.pending = null
      this.release = null
      gameRuntime.curveTime = 0
      this.challengeDelay = 0
      if (centreDropFor(r, this.squad.alone)) {
        // 1v1 and 2v2 kickoffs: drop the ball over the centre spot with no taker or team possession.
        this.squad.startCentreDrop(this.bounds)
        gameRuntime.kickoffSerial++
        inputManager.setRestartControls(false)
        const spot = { x: 0, y: CENTRE_DROP.height, z: 0 }
        this.previous = spot
        body.setEnabled(true)
        body.setTranslation(spot, true)
        body.setLinvel({ x: 0, y: 0, z: 0 }, true)
        body.setAngvel({ x: 0, y: 0, z: 0 }, true)
        gameRuntime.ballPosition.copy(spot)
        gameRuntime.ballVelocity.set(0, 0, 0)
        gameRuntime.ballAngularVelocity.set(0, 0, 0)
        gameRuntime.controllingBall = false
        gameRuntime.strikeKind = null
        gameRuntime.action = null
        this.lastTouch = -1
        this.parried = false
        this.shotTime = 0
      } else {
        inputManager.setRestartControls(r.team === 1 && (r.kind === 'line' || r.kind === 'corner'))
        this.squad.startRestart(r, this.bounds)
        const spot = r.kind === 'keeper' ? body.translation() : { x:r.x, y:this.squad.hasKeepers && keeperRestart(r) ? 0.94 : this.radius, z:r.z }
        this.previous = spot
        body.setTranslation(spot,true)
        body.setLinvel({x:0,y:0,z:0},true)
        body.setAngvel({x:0,y:0,z:0},true)
        body.setEnabled(false)
        gameRuntime.ballPosition.copy(spot)
        gameRuntime.ballVelocity.set(0,0,0)
        gameRuntime.action=null
        this.lastTouch=-1
      }
    }
    const { phase } = match.getState()
    if (this.squad && phase.kind === 'restart') {
      const r = phase.restart
      const red = r.team === 1
      const held = this.squad.hasKeepers && keeperRestart(r)
      tick(Math.min(dt, 0.05))
      this.squad.moveForRestart(r, this.bounds, Math.min(dt, 0.05))
      const keeper = red ? gameRuntime.homeMotion : gameRuntime.awayMotion
      if (held) {
        const hands = red ? gameRuntime.homeHands : gameRuntime.awayHands
        if (hands.x*r.team < 0) {
          const wind = keeper?.windup ?? 0
          const low = keeper?.delivery === 'ground' || keeper?.delivery === 'roll'
          const hold = KEEPER_CARRY_CONFIG
          // Red's keeper is human-carried and keeps the ball tight to the hands; blue AI keeps its proven throw placement.
          const offset = red ? hold.holdOffset : hold.aiHoldOffset
          const windup = red ? hold.windupOffset : hold.aiWindupOffset
          const rate = wind ? (red ? hold.windupFollow : hold.aiWindupFollow) : (red ? hold.holdFollow : hold.aiHoldFollow)
          // While winding up, the ball stays in front of the hands in the actual throw direction.
          const heading = keeper?.distributionAngle ?? r.team * Math.PI / 2
          const ahead = offset + wind * windup
          const spot = new Vector3().copy(this.previous).lerp({
            x:hands.x + Math.sin(heading)*ahead,
            y:Math.max(this.radius,hands.y*(low ? 1-wind : 1)), z:hands.z + Math.cos(heading)*ahead
          }, 1-Math.exp(-dt*rate))
          this.previous = spot
          body.setTranslation(spot, true)
          gameRuntime.ballPosition.copy(spot)
        }
      }
      const shoot = gameRuntime.action === 'kick'
      if (this.release || (red ? (shoot || gameRuntime.action === 'pass') : awayRestartReady())) {
        const origin = held ? { ...r, x:this.previous.x, z:this.previous.z } : r
        let angle = this.release?.angle ?? (red ? gameRuntime.shotAngle : this.squad.awayRestartAngle(origin))
        if (held && red && !shoot && this.squad.restartMate) {
          const mate = this.squad.restartMate
          angle = Math.atan2(mate.x - origin.x, mate.z - origin.z)
        }
        if (held && keeper) {
          if (!this.release) {
            const range = this.squad.outletRange(origin)
            const delivery = r.kind === 'clearance' ? (range < 8 && !shoot ? 'underarm' : 'overarm') :
              shoot || range > 14 ? 'punt' : range > 10 ? 'overarm' : range > 7 ? 'underarm' :
              range > 5 ? 'ground' : 'roll'
            this.release = { angle:angle+keeper.releaseError(), shoot, delivery, time:0 }
          }
          if (keeper.technique) return
          keeper.delivery = this.release.delivery
          keeper.distributionAngle = this.release.angle
          this.release.time += Math.min(dt,0.05)
          keeper.windup = Math.min(1,this.release.time/keeperConfig.release)
          if (keeper.windup < 1) return
        }
        body.setEnabled(true)
        body.setTranslation(this.previous,true)
        this.squad.resume(body,origin,this.release?.angle ?? angle,this.release?.shoot ?? shoot,this.release?.delivery)
        this.release = null
        inputManager.setRestartControls(false)
      }
      return
    }
    const before = this.lastTouch
    const guarded = this.squad?.untouched && this.squad.untouched.team===1 && !keeperRestart(this.squad.untouched) &&
      Math.hypot(gameRuntime.ballPosition.x-this.squad.untouched.x,gameRuntime.ballPosition.z-this.squad.untouched.z)<SET_PIECE_CONFIG.shieldRadius
    this.challengeDelay = Math.max(0,this.challengeDelay-dt)
    if (!this.challengeDelay && !guarded && !this.squad?.holdingStep && !this.shotTime) this.lastTouch = touchBall(body, time, this.lastTouch, this.radius, Math.min(dt, 0.05), this.squad)
    if (this.squad && this.lastTouch !== before) this.squad.recordTouch(match.getState().number,body.translation(),this.bounds)
    this.squad?.update(body, this.bounds, Math.min(dt, 0.05))
    tick(Math.min(dt, 0.05), this.squad?.lastTeam)
    const p = body.translation()
    gameRuntime.ballPosition.set(p.x, p.y, p.z)
    const v = body.linvel(), a = body.angvel()
    gameRuntime.ballVelocity.set(v.x, v.y, v.z)
    gameRuntime.ballAngularVelocity.set(a.x, a.y, a.z)
  }
}
