import { canScoreDirect, boundaryRestart, keeperRestart, timeoutRestart, restartAngle, type Restart } from '../systems/Restarts'
import type { Squad } from '../systems/Squad'
import { getFieldBounds } from '../core/FieldBounds'
import type { PitchConfig } from '../../shared/types/game'
import { crossesGoal, duel, finish } from '../systems/Duel'
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BallCollider, RigidBody, useAfterPhysicsStep, type RapierRigidBody } from '@react-three/rapier'
import { BALL_CONFIG } from '../core/AssetConfig'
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
    if (!ball || duel.getState().restart || pending.current || duel.getState().result) return
    const p = ball.translation()
    const goal = crossesGoal(previous.current,p,pitch,radius) ? 1 :
      squad && crossesGoal(previous.current,p,pitch,radius,-1) ? -1 : 0
    const direct = squad?.untouched
    if (goal && canScoreDirect(direct,goal)) {
      finish(goal===1?'goal':'away')
    }
    if (squad && !duel.getState().result) {
      pending.current = boundaryRestart(previous.current,p,bounds,radius,squad.lastTeam)
    }
    previous.current = p
    gameRuntime.ballPosition.set(p.x, p.y, p.z)
    const v = ball.linvel()
    gameRuntime.ballVelocity.set(v.x, v.y, v.z)
    // A glancing touch can still go in. Wait until the ball is clear.
    if (parried.current && (v.x <= 0 || Math.abs(p.z) > pitch.goalWidth / 2 + radius)) {
      finish('save')
      parried.current = false
    }
  })
  useFrame(({ clock }, dt) => {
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
    if (duel.getState().result) return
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
    const r = duel.getState().restart
    if (squad && r) {
      squad.tickRestart(dt)
      if (r.kind !== 'kickoff' && squad.restartTime >= 4) {
        pending.current = timeoutRestart(r,bounds)
        return
      }
      const red = r.team === 1
      const shoot = gameRuntime.action === 'kick'
      if (red ? (shoot || gameRuntime.action === 'pass') : squad.restartTime >= 1.25) {
        const angle = red ? gameRuntime.shotAngle : restartAngle(r,r.kind === 'kickoff' ? {x:0,z:0} : {x:-0.8,z:-Math.sign(r.z)})
        body.current.setEnabled(true)
        body.current.setTranslation(previous.current,true)
        squad.resume(body.current,r,angle,shoot)
      }
      return
    }
    const before = lastTouch.current
    const guarded = squad?.untouched && squad.untouched.team===1 && !keeperRestart(squad.untouched) &&
      Math.hypot(gameRuntime.ballPosition.x-squad.untouched.x,gameRuntime.ballPosition.z-squad.untouched.z)<1.4
    if (!guarded && !squad?.holdingStep) lastTouch.current = touchBall(body.current, clock.elapsedTime, lastTouch.current, radius, Math.min(dt, 0.05), squad)
    if (squad && lastTouch.current !== before) squad.recordTouch(duel.getState().number,body.current.translation(),bounds)
    squad?.update(body.current, bounds, Math.min(dt, 0.05))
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
      if (squad && !duel.getState().restart && !duel.getState().result && !gameRuntime.resetBall) {
        const id = name === 'home-keeper' ? 1 : name === 'goalkeeper' ? -1 :
          name === 'human-player' ? duel.getState().number : Number(name)
        if (id) squad.recordTouch(id,gameRuntime.ballPosition,bounds)
        if (name === 'home-keeper' && body.current && !pending.current && !squad.violation) {
          const v = body.current.linvel()
          if (Math.hypot(v.x,v.y,v.z)<5) pending.current = {kind:'keeper',team:1,x:-bounds.halfLength+1.85,z:gameRuntime.ballPosition.z}
        }
      }
      if (!squad && other.rigidBodyObject?.name === 'goalkeeper' && !gameRuntime.resetBall && !duel.getState().result) parried.current = true
    }}
    ccd linearDamping={BALL_CONFIG.linearDamping} angularDamping={BALL_CONFIG.angularDamping} name="football">
    <BallCollider args={[radius]} mass={BALL_CONFIG.mass} friction={BALL_CONFIG.friction} restitution={BALL_CONFIG.restitution} />
    <FootballModel radius={radius} />
  </RigidBody>
  <BallTrail radius={radius} />
  </>
}
