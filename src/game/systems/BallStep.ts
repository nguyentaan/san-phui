import { keeperRestart, timeoutRestart, type Restart } from './Restarts'
import type { Squad } from './Squad'
import type { RapierRigidBody } from '@react-three/rapier'
import { awayRestartReady, judgeBall, match, playStopped, restartTimedOut, score, tick } from './Match'
import { bendBall, touchBall } from './BallControlSystem'
import { getFieldBounds, type FieldBounds } from '../core/FieldBounds'
import { inputManager } from '../controls/InputManager'
import { emit } from '../core/GameEvents'
import { gameRuntime } from '../core/GameRuntime'
import { KEEPER_CONFIG } from '../core/GameConfig'
import type { PitchConfig } from '../../shared/types/game'

/** The ball rules of one mount: goals, restarts, touches and the clock. `Football.tsx` connects them to physics. */
export class BallStep {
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
    if (match.getState().phase.kind === 'playing') bendBall(body, dt)
  }

  afterPhysics(body: RapierRigidBody) {
    if (this.pending || match.getState().phase.kind !== 'playing') return
    const p = body.translation()
    this.pending = judgeBall(this.previous,p,this.pitch,this.radius,this.squad)
    this.previous = p
    gameRuntime.ballPosition.set(p.x, p.y, p.z)
    const v = body.linvel()
    gameRuntime.ballVelocity.set(v.x, v.y, v.z)
    // A glancing touch can still go in. Wait until the ball is clear.
    if (this.parried && (v.x <= 0 || Math.abs(p.z) > this.pitch.goalWidth / 2 + this.radius)) {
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
    // While a restart is leaving, the ball can brush its own taker.
    if (this.squad && !this.squad.holdingStep && match.getState().phase.kind === 'playing' && !gameRuntime.resetBall) {
      const id = name === 'home-keeper' || name === 'home-glove' ? 1 : name === 'goalkeeper' ? -1 :
        name === 'human-player' ? match.getState().number : Number(name)
      if (id) this.squad.recordTouch(id,gameRuntime.ballPosition,this.bounds)
      if (name === 'home-glove' && !this.pending && !this.squad.violation) {
        const v = body.linvel()
        if (Math.hypot(v.x,v.y,v.z)<5 && v.x <= 0 && gameRuntime.ballPosition.x > -this.bounds.halfLength) this.pending = {kind:'keeper',team:1,x:-this.bounds.halfLength+1.85,z:gameRuntime.ballPosition.z}
      }
    }
    if (!this.squad && name === 'goalkeeper' && !gameRuntime.resetBall && match.getState().phase.kind === 'playing') this.parried = true
  }

  /** The blue keeper gathers a ball dribbled or rolling within reach. A struck ball must be saved by contact. */
  private smother(body: RapierRigidBody) {
    const squad = this.squad
    // Not its own throw: touching that again would be a foul.
    if (!squad?.hasKeepers || this.pending || squad.violation || squad.holdingStep || squad.untouched?.team === -1 ||
        match.getState().phase.kind !== 'playing') return
    const p = body.translation(), v = body.linvel(), keeper = gameRuntime.keeperPosition
    if (p.y > KEEPER_CONFIG.smotherHeight || p.x >= this.bounds.halfLength ||
        Math.hypot(p.x-keeper.x,p.z-keeper.z) > KEEPER_CONFIG.smotherReach) return
    if (gameRuntime.controllingBall || Math.hypot(v.x,v.y,v.z) < KEEPER_CONFIG.smotherSpeed) {
      this.pending = {kind:'keeper',team:-1,x:this.bounds.halfLength-1.85,z:p.z}
    }
  }

  step(body: RapierRigidBody, dt: number, time: number) {
    if (gameRuntime.resetBall) {
      inputManager.setRestartControls(false)
      this.pending = this.squad ? { kind:'kickoff', team:gameRuntime.kickoffTeam, x:0, z:0 } : null
      body.setEnabled(true)
      this.squad?.reset()
      gameRuntime.fieldPlayers = this.squad?.players ?? []
      gameRuntime.defenderGap = Infinity
      gameRuntime.keeperPosition.set(100,0,0)
      this.previous = { x: this.spawn[0], y: this.radius + 0.03, z: this.spawn[1] }
      body.setTranslation(this.previous, true)
      this.parried = false
      this.shotTime = 0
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
    this.smother(body)
    if (this.squad?.violation) this.pending = this.squad.violation
    if (this.squad && this.pending) {
      const r = this.pending
      this.pending = null
      gameRuntime.curveTime = 0
      inputManager.setRestartControls(r.team === 1 && (r.kind === 'line' || r.kind === 'corner'))
      this.squad.startRestart(r)
      const spot = { x:r.x, y:this.squad.hasKeepers && keeperRestart(r) ? 0.94 : this.radius, z:r.z }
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
    const { phase } = match.getState()
    if (this.squad && phase.kind === 'restart') {
      const r = phase.restart
      tick(Math.min(dt, 0.05))
      if (restartTimedOut()) {
        this.pending = timeoutRestart(r,this.bounds)
        return
      }
      this.squad.moveForRestart(r, this.bounds, Math.min(dt, 0.05))
      const red = r.team === 1
      const shoot = gameRuntime.action === 'kick'
      if (red ? (shoot || gameRuntime.action === 'pass') : awayRestartReady()) {
        const angle = red ? gameRuntime.shotAngle : this.squad.awayRestartAngle(r)
        body.setEnabled(true)
        body.setTranslation(this.previous,true)
        this.squad.resume(body,r,angle,shoot)
        inputManager.setRestartControls(false)
      }
      return
    }
    const before = this.lastTouch
    const guarded = this.squad?.untouched && this.squad.untouched.team===1 && !keeperRestart(this.squad.untouched) &&
      Math.hypot(gameRuntime.ballPosition.x-this.squad.untouched.x,gameRuntime.ballPosition.z-this.squad.untouched.z)<1.4
    if (!guarded && !this.squad?.holdingStep && !this.shotTime) this.lastTouch = touchBall(body, time, this.lastTouch, this.radius, Math.min(dt, 0.05), this.squad)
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
