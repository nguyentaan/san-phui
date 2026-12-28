import { Vector3 } from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { BallCollider, CapsuleCollider, RigidBody, useBeforePhysicsStep, type RapierRigidBody } from '@react-three/rapier'
import { DIFFICULTY_CONFIG } from '../core/GameConfig'
import { gameRuntime } from '../core/GameRuntime'
import { PLAYER_ASSET_CONFIG } from '../core/AssetConfig'
import { match, playStopped } from '../systems/Match'
import { KeeperMotion } from '../systems/KeeperMotion'
import { createKeeper } from './player/KeeperRig'

const up = new Vector3(0, 1, 0)
const scale = PLAYER_ASSET_CONFIG.scale

export function Goalkeeper({ x, width }: { x: number; width: number }) {
  const body = useRef<RapierRigidBody>(null)
  const left = useRef<RapierRigidBody>(null)
  const right = useRef<RapierRigidBody>(null)
  const motion = useRef(new KeeperMotion())
  const rig = useMemo(() => createKeeper(), [])
  const mirrored = useMemo(() => ({ ...gameRuntime, ballPosition: new Vector3(), ballVelocity: new Vector3() }), [])
  useEffect(() => () => rig.dispose(), [rig])
  useBeforePhysicsStep(world => {
    if (x < 0) {
      mirrored.ballPosition.copy(gameRuntime.ballPosition).applyAxisAngle(up, Math.PI)
      mirrored.ballVelocity.copy(gameRuntime.ballVelocity).applyAxisAngle(up, Math.PI)
    }
    motion.current.update(x < 0 ? mirrored : gameRuntime, Math.abs(x), width, world.timestep, playStopped(),
      x < 0 ? 1 : DIFFICULTY_CONFIG[match.getState().difficulty].keeper)
    rig.pose(motion.current, x)
    if (x > 0) gameRuntime.keeperPosition.copy(rig.center)
    else gameRuntime.homeKeeperPosition.copy(rig.center)
    body.current?.setNextKinematicTranslation(rig.center)
    body.current?.setNextKinematicRotation(rig.root.quaternion)
    left.current?.setNextKinematicTranslation(rig.sides[0].hand)
    right.current?.setNextKinematicTranslation(rig.sides[1].hand)
  })
  return <>
    <primitive object={rig.root} dispose={null} />
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[x, 0.77, 0]} name={x<0?'home-keeper':'goalkeeper'}>
      <CapsuleCollider args={[0.49 * scale, 0.275 * scale]} />
    </RigidBody>
    <RigidBody ref={left} type="kinematicPosition" colliders={false} position={[x, 0.7, -0.4]} name={x<0?'home-glove':'goalkeeper'}>
      <BallCollider args={[0.125 * scale]} restitution={0.48} />
    </RigidBody>
    <RigidBody ref={right} type="kinematicPosition" colliders={false} position={[x, 0.7, 0.4]} name={x<0?'home-glove':'goalkeeper'}>
      <BallCollider args={[0.125 * scale]} restitution={0.48} />
    </RigidBody>
  </>
}