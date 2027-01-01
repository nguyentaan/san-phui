import { KeeperDebug } from './KeeperDebug'
import type { PitchConfig } from '../../shared/types/game'
import { getFieldBounds } from '../core/FieldBounds'
import { useEffect, useMemo, useRef } from 'react'
import { useStore } from 'zustand'
import { BallCollider, CapsuleCollider, RigidBody, useBeforePhysicsStep, type RapierRigidBody } from '@react-three/rapier'
import { gameRuntime } from '../core/GameRuntime'
import { PLAYER_ASSET_CONFIG } from '../core/AssetConfig'
import { keeperSkill, match, playStopped } from '../systems/Match'
import { KeeperMotion } from '../systems/KeeperMotion'
import { KEEPER_BODY } from '../systems/KeeperConfig'
import { createKeeper } from './player/KeeperRig'
import { NameTag } from './NameTag'
import { mood } from './player/Face'
import { disposeSkeletons } from './player/PlayerRig'

const scale = PLAYER_ASSET_CONFIG.scale

export function Goalkeeper({ x, pitch }: { x: number; pitch: PitchConfig }) {
  const { halfLength, halfWidth } = getFieldBounds(pitch)
  const team = x < 0 ? 1 : -1
  const body = useRef<RapierRigidBody>(null)
  const limbs = useRef<(RapierRigidBody | null)[]>([])
  const motion = useMemo(() => Object.assign(new KeeperMotion(), {
    line:halfLength, halfWidth, height:pitch.goalHeight,
  }), [halfLength,halfWidth,pitch.goalHeight])
  const resultPose = useRef<{ motion: KeeperMotion | null; elapsed: number } | null>(null)
  const rig = useMemo(() => {
    const model = createKeeper(team === 1 ? 'coral' : 'mint')
    model.root.name = team === 1 ? 'home-keeper-visual' : 'away-keeper-visual'
    return model
  }, [team])
  // Hidden in the close-up of a special shot, so no one stands before the lens.
  const closeUp = useStore(match, state => !!state.special)
  useEffect(() => () => disposeSkeletons(rig.root), [rig])
  useEffect(() => () => {
    if (gameRuntime.homeMotion === motion) gameRuntime.homeMotion = null
    if (gameRuntime.awayMotion === motion) gameRuntime.awayMotion = null
  }, [motion])
  useBeforePhysicsStep(world => {
    if (team === 1) gameRuntime.homeMotion = motion
    else gameRuntime.awayMotion = motion
    const stopped = playStopped()
    if (!stopped) {
      resultPose.current = null
      motion.update(gameRuntime, Math.abs(x), pitch.goalWidth, world.timestep, stopped,
        team === 1 ? 1 : keeperSkill(), team)
      rig.pose(motion, x)
    } else {
      // Freeze simulation/collision anchors exactly as before. Only the visible
      // model completes the committed dive while the result camera is playing.
      if (!resultPose.current) {
        rig.pose(motion, x)
        resultPose.current = {
          motion: match.getState().phase.kind === 'result' ? motion.forkResultPresentation() : null,
          elapsed: 0,
        }
      }
      const presentation = resultPose.current
      if (presentation.motion && !match.getState().paused) {
        presentation.elapsed += world.timestep
        presentation.motion.advanceResultPresentation(world.timestep)
        rig.pose(presentation.motion, x, false, Math.min(1, presentation.elapsed / 0.16), world.timestep)
      }
    }
    const hands = x < 0 ? gameRuntime.homeHands : gameRuntime.awayHands
    hands.lerpVectors(rig.sides[0].hand, rig.sides[1].hand, 0.5)
    const diving = motion.locked && motion.reach > 0.2
    // The keeper at +X defends blue's goal.
    rig.face(mood(match.getState(), x > 0 ? -1 : 1) ?? (diving ? 'effort' : 'focused'), world.timestep)
    if (x > 0) gameRuntime.keeperPosition.copy(rig.center)
    else gameRuntime.homeKeeperPosition.copy(rig.center)
    body.current?.setNextKinematicTranslation(rig.center)
    body.current?.setNextKinematicRotation(rig.bodyQuaternion)
    for (let i=0; i<rig.proxies.length; i++) limbs.current[i]?.setNextKinematicTranslation(rig.proxies[i].at)
  })
  return <>
    {import.meta.env.DEV && new URLSearchParams(location.search).has('keeperDebug') &&
      <KeeperDebug motion={motion} rig={rig} team={team}/>}
    <primitive object={rig.root} visible={!closeUp} dispose={null} />
    <NameTag team={team} number={1} headTop={1.08} anchor={rig.root} />
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[x, KEEPER_BODY.centerY, 0]} name={x<0?'home-keeper':'goalkeeper'}>
      <CapsuleCollider collisionGroups={0x00020001} args={[KEEPER_BODY.halfHeight, KEEPER_BODY.radius]} />
    </RigidBody>
    {rig.proxies.map((proxy,i) => <RigidBody key={i} ref={value => { limbs.current[i] = value }}
      type="kinematicPosition" colliders={false} position={[x,0.7,0]} name={(x<0?'home-':'away-')+proxy.part}>
      <BallCollider args={[proxy.radius*scale]} collisionGroups={0x00020001} restitution={proxy.part === 'glove' ? 0.48 : 0.22} />
    </RigidBody>)}
  </>
}
