import { keeperRestart, timeoutRestart, type Restart } from '../systems/Restarts'
import type { Squad } from '../systems/Squad'
import { getFieldBounds } from '../core/FieldBounds'
import type { PitchConfig } from '../../shared/types/game'
import { awayRestartReady, judgeBall, match, playStopped, restartTimedOut, score, tick } from '../systems/Match'
import { useRef } from 'react'
import { BallCollider, RigidBody, useAfterPhysicsStep, type RapierRigidBody } from '@react-three/rapier'
import { BALL_CONFIG } from '../core/AssetConfig'
import { useGameStep } from '../core/GameLoop'
import { gameRuntime } from '../core/GameRuntime'
import { touchBall } from '../systems/BallControlSystem'
import { BallTrail } from './BallTrail'
import { FootballModel } from './FootballModel'

export function Football({ pitch, squad, spawn, radius = BALL_CONFIG.radius }: { squad?: Squad; pitch: PitchConfig; spawn: [number, number]; radius?: number }) {
  const body = useRef<RapierRigidBody>(null)
  const lastTouch = useRef(-1)
  const parried = useRef(false)
  const pending = useRef<Restart | null>(null)
  const bounds = getFieldBounds(pitch)
  const previous = useRef({ x: spawn[0], y: radius, z: spawn[1] })
  useAfterPhysicsStep(() => {
    const ball = body.current
    if (!ball || pending.current || match.getState().phase.kind !== 'playing') return
    const p = ball.translation()
    pending.current = judgeBall(previous.current,p,pitch,radius,squad)
    previous.current = p
    gameRuntime.ballPosition.set(p.x, p.y, p.z)
    const v = ball.linvel()
    gameRuntime.ballVelocity.set(v.x, v.y, v.z)
    // A glancing touch can still go in. Wait until the ball is clear.
    if (parried.current && (v.x <= 0 || Math.abs(p.z) > pitch.goalWidth / 2 + radius)) {
      score('save')
      parried.current = false
    }
  })
  useGameStep('ball', (dt, time) => {
    if (!body.current) return
    if (gameRuntime.resetBall) {
      pending.current = squad ? { kind:'kickoff', team:gameRuntime.kickoffTeam, x:0, z:0 } : null
      body.current.setEnabled(true)
      squad?.reset()
      gameRuntime.defenderGap = Infinity
      gameRuntime.keeperPosition.set(100,0,0)
      previous.current = { x: spawn[0], y: radius + 0.03, z: spawn[1] }
      body.current.setTranslation(previous.current, true)
      parried.current = false
      gameRuntime.controllingBall = false
      gameRuntime.strikeKind = null
      lastTouch.current = -1
      body.current.setLinvel({ x: 0, y: 0, z: 0 }, true)
      body.current.setAngvel({ x: 0, y: 0, z: 0 }, true)
      gameRuntime.resetBall = false
    }
    if (playStopped()) return
    if (squad?.violation) pending.current=squad.violation
    if (squad && pending.current) {
      const r = pending.current
      pending.current = null
      squad.startRestart(r)
      const spot = { x:r.x, y:squad.hasKeepers && keeperRestart(r) ? 0.94 : radius, z:r.z }
      previous.current = spot
      body.current.setTranslation(spot,true)
      body.current.setLinvel({x:0,y:0,z:0},true)
      body.current.setAngvel({x:0,y:0,z:0},true)
      body.current.setEnabled(false)
      gameRuntime.ballPosition.copy(spot)
      gameRuntime.ballVelocity.set(0,0,0)
      gameRuntime.action=null
      lastTouch.current=-1
    }
    const { phase } = match.getState()
    if (squad && phase.kind === 'restart') {
      const r = phase.restart
      tick(Math.min(dt, 0.05))
      if (restartTimedOut()) {
        pending.current = timeoutRestart(r,bounds)
        return
      }
      const red = r.team === 1
      const shoot = gameRuntime.action === 'kick'
      if (red ? (shoot || gameRuntime.action === 'pass') : awayRestartReady()) {
        const angle = red ? gameRuntime.shotAngle : squad.awayRestartAngle(r)
        body.current.setEnabled(true)
        body.current.setTranslation(previous.current,true)
        squad.resume(body.current,r,angle,shoot)
      }
      return
    }
    const before = lastTouch.current
    const guarded = squad?.untouched && squad.untouched.team===1 && !keeperRestart(squad.untouched) &&
      Math.hypot(gameRuntime.ballPosition.x-squad.untouched.x,gameRuntime.ballPosition.z-squad.untouched.z)<1.4
    if (!guarded && !squad?.holdingStep) lastTouch.current = touchBall(body.current, time, lastTouch.current, radius, Math.min(dt, 0.05), squad)
    if (squad && lastTouch.current !== before) squad.recordTouch(match.getState().number,body.current.translation(),bounds)
    squad?.update(body.current, bounds, Math.min(dt, 0.05))
    tick(Math.min(dt, 0.05), squad?.lastTeam)
    if (playStopped()) squad?.rest()
    const p = body.current.translation()
    gameRuntime.ballPosition.set(p.x, p.y, p.z)
    const v = body.current.linvel(), a = body.current.angvel()
    gameRuntime.ballVelocity.set(v.x, v.y, v.z)
    gameRuntime.ballAngularVelocity.set(a.x, a.y, a.z)
  })
  return <>
  <RigidBody ref={body} colliders={false} position={[spawn[0], radius + 0.03, spawn[1]]}
    onCollisionEnter={({ other }) => {
      const name = other.rigidBodyObject?.name
      // While a restart is leaving, the ball can brush its own taker.
      if (squad && !squad.holdingStep && match.getState().phase.kind === 'playing' && !gameRuntime.resetBall) {
        const id = name === 'home-keeper' ? 1 : name === 'goalkeeper' ? -1 :
          name === 'human-player' ? match.getState().number : Number(name)
        if (id) squad.recordTouch(id,gameRuntime.ballPosition,bounds)
        if (name === 'home-keeper' && body.current && !pending.current && !squad.violation) {
          const v = body.current.linvel()
          if (Math.hypot(v.x,v.y,v.z)<5) pending.current = {kind:'keeper',team:1,x:-bounds.halfLength+1.85,z:gameRuntime.ballPosition.z}
        }
      }
      if (!squad && other.rigidBodyObject?.name === 'goalkeeper' && !gameRuntime.resetBall && match.getState().phase.kind === 'playing') parried.current = true
    }}
    ccd linearDamping={BALL_CONFIG.linearDamping} angularDamping={BALL_CONFIG.angularDamping} name="football">
    <BallCollider args={[radius]} mass={BALL_CONFIG.mass} friction={BALL_CONFIG.friction} restitution={BALL_CONFIG.restitution} />
    <FootballModel radius={radius} />
  </RigidBody>
  <BallTrail radius={radius} />
  </>
}
