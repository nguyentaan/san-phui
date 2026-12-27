import type { PitchConfig } from '../../shared/types/game'
import { getFieldBounds } from '../core/FieldBounds'
import { crossesGoal, duel, finish } from '../systems/Duel'
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BallCollider, RigidBody, useAfterPhysicsStep, type RapierRigidBody } from '@react-three/rapier'
import { BALL_CONFIG } from '../core/AssetConfig'
import { gameRuntime } from '../core/GameRuntime'
import { touchBall } from '../systems/BallControlSystem'
import { FootballModel } from './FootballModel'

export function Football({ pitch, spawn, radius = BALL_CONFIG.radius }: { pitch: PitchConfig; spawn: [number, number]; radius?: number }) {
  const body = useRef<RapierRigidBody>(null)
  const lastTouch = useRef(-1)
  const parried = useRef(false)
  const goalX = getFieldBounds(pitch).halfLength
  const previous = useRef({ x: spawn[0], y: radius, z: spawn[1] })
  useAfterPhysicsStep(() => {
    const ball = body.current
    if (!ball) return
    const p = ball.translation()
    if (crossesGoal(previous.current, p, pitch, radius)) finish('goal')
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
  useFrame(({ clock }) => {
    if (!body.current) return
    if (gameRuntime.resetBall) {
      previous.current = { x: spawn[0], y: radius + 0.03, z: spawn[1] }
      body.current.setTranslation(previous.current, true)
      parried.current = false
      lastTouch.current = -1
      body.current.setLinvel({ x: 0, y: 0, z: 0 }, true)
      body.current.setAngvel({ x: 0, y: 0, z: 0 }, true)
      gameRuntime.resetBall = false
    }
    if (duel.getState().result) return
    lastTouch.current = touchBall(body.current, clock.elapsedTime, lastTouch.current, radius, goalX, pitch.goalWidth)
    const p = body.current.translation()
    gameRuntime.ballPosition.set(p.x, p.y, p.z)
    const v = body.current.linvel(), a = body.current.angvel()
    gameRuntime.ballVelocity.set(v.x, v.y, v.z)
    gameRuntime.ballAngularVelocity.set(a.x, a.y, a.z)
  })
  return <RigidBody ref={body} colliders={false} position={[spawn[0], radius + 0.03, spawn[1]]}
    onCollisionEnter={({ other }) => {
      if (other.rigidBodyObject?.name === 'goalkeeper' && !gameRuntime.resetBall && !duel.getState().result) parried.current = true
    }}
    ccd linearDamping={BALL_CONFIG.linearDamping} angularDamping={BALL_CONFIG.angularDamping} name="football">
    <BallCollider args={[radius]} mass={BALL_CONFIG.mass} friction={BALL_CONFIG.friction} restitution={BALL_CONFIG.restitution} />
    <FootballModel radius={radius} />
  </RigidBody>
}
