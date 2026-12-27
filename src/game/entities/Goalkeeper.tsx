import { useEffect, useMemo, useRef } from 'react'
import { BallCollider, CapsuleCollider, RigidBody, useBeforePhysicsStep, type RapierRigidBody } from '@react-three/rapier'
import { gameRuntime } from '../core/GameRuntime'
import { PLAYER_ASSET_CONFIG } from '../core/AssetConfig'
import { duel } from '../systems/Duel'
import { KeeperMotion } from '../systems/KeeperMotion'
import { createKeeper } from './player/KeeperRig'

const scale = PLAYER_ASSET_CONFIG.scale

export function Goalkeeper({ x, width }: { x: number; width: number }) {
  const body = useRef<RapierRigidBody>(null)
  const left = useRef<RapierRigidBody>(null)
  const right = useRef<RapierRigidBody>(null)
  const motion = useRef(new KeeperMotion())
  const rig = useMemo(() => createKeeper(), [])
  useEffect(() => () => rig.dispose(), [rig])
  useBeforePhysicsStep(world => {
    motion.current.update(gameRuntime, x, width, world.timestep, !!duel.getState().result)
    rig.pose(motion.current, x)
    gameRuntime.keeperPosition.copy(rig.center)
    body.current?.setNextKinematicTranslation(rig.center)
    body.current?.setNextKinematicRotation(rig.root.quaternion)
    left.current?.setNextKinematicTranslation(rig.sides[0].hand)
    right.current?.setNextKinematicTranslation(rig.sides[1].hand)
  })
  return <>
    <primitive object={rig.root} dispose={null} />
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[x, 0.77, 0]} name="goalkeeper">
      <CapsuleCollider args={[0.49 * scale, 0.275 * scale]} />
    </RigidBody>
    <RigidBody ref={left} type="kinematicPosition" colliders={false} position={[x, 0.7, -0.4]} name="goalkeeper">
      <BallCollider args={[0.125 * scale]} restitution={0.48} />
    </RigidBody>
    <RigidBody ref={right} type="kinematicPosition" colliders={false} position={[x, 0.7, 0.4]} name="goalkeeper">
      <BallCollider args={[0.125 * scale]} restitution={0.48} />
    </RigidBody>
  </>
}