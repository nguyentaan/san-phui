import type { Squad } from '../systems/Squad'
import type { PitchConfig } from '../../shared/types/game'
import { useRef, useState } from 'react'
import { BallCollider, RigidBody, useAfterPhysicsStep, useBeforePhysicsStep, type RapierRigidBody } from '@react-three/rapier'
import { BALL_CONFIG } from '../core/AssetConfig'
import { useGameStep } from '../core/GameLoop'
import { BallStep } from '../systems/BallStep'
import { PowerShot } from './PowerShot'
import { BallTrail } from './BallTrail'
import { FootballModel } from './FootballModel'

export function Football({ pitch, squad, spawn, radius = BALL_CONFIG.radius }: { squad?: Squad; pitch: PitchConfig; spawn: [number, number]; radius?: number }) {
  const body = useRef<RapierRigidBody>(null)
  const [rules] = useState(() => new BallStep(pitch, spawn, radius, squad))
  useBeforePhysicsStep(world => {
    if (body.current) {
      // Dev-only handle so browser checks can stage a real physics shot instead of faking the ball.
      if (import.meta.env.DEV) {
        const debug = window as unknown as { __sanPhuiBallBody?: RapierRigidBody; __sanPhuiSquad?: Squad }
        debug.__sanPhuiBallBody = body.current
        debug.__sanPhuiSquad = squad
      }
      rules.beforePhysics(body.current, world.timestep)
    }
  })
  useAfterPhysicsStep(() => {
    if (body.current) rules.afterPhysics(body.current)
  })
  useGameStep('ball', (dt, time) => {
    if (body.current) rules.step(body.current, dt, time)
  })
  return <>
  <RigidBody ref={body} colliders={false} position={[spawn[0], radius + 0.03, spawn[1]]}
    onCollisionEnter={({ other }) => {
      if (body.current) rules.touched(body.current, other.rigidBodyObject?.name)
    }}
    ccd linearDamping={BALL_CONFIG.linearDamping} angularDamping={BALL_CONFIG.angularDamping} name="football">
    <BallCollider args={[radius]} mass={BALL_CONFIG.mass} friction={BALL_CONFIG.friction} restitution={BALL_CONFIG.restitution} />
    <FootballModel radius={radius} />
  </RigidBody>
  <BallTrail radius={radius} />
  <PowerShot />
  </>
}
