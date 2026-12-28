import { buildPlayer } from './PlayerRig'
import { useRef, useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { PlayerAnimation, PlayerAnimationState } from '../../../shared/types/animation'
import { match } from '../../systems/Match'
import { createPlayerClips } from './PlayerAnimations'

export type PlayerTeam = 'home' | 'away' | 'goalkeeper'
export interface PlayerAppearance { team?: PlayerTeam; number?: number; jerseyColor?: string; scale?: number }

const clips = createPlayerClips()

export function PlayerModel({ team = 'home', number = 10, jerseyColor, scale = 1, animation }: PlayerAppearance & { animation: PlayerAnimationState }) {
  const asset = useMemo(() => buildPlayer(team, number, jerseyColor), [team, number, jerseyColor])
  const controller = useMemo(() => {
    const mixer = new THREE.AnimationMixer(asset.root)
    const actions = Object.fromEntries(Object.entries(clips).map(([name, clip]) => [name, mixer.clipAction(clip)])) as Record<PlayerAnimation, THREE.AnimationAction>
    return { mixer, actions }
  }, [asset])
  const active = useRef<PlayerAnimation | null>(null)
  useEffect(() => () => {
    // A new shirt number builds a new mixer, which has to start its animation again.
    active.current = null
    controller.mixer.stopAllAction()
    asset.dispose()
  }, [asset, controller])
  useFrame((_, dt) => {
    if (active.current !== animation.current) {
      const next = controller.actions[animation.current]
      if (['kick', 'pass', 'tackle', 'fall', 'celebrate'].includes(animation.current)) {
        next.setLoop(THREE.LoopOnce, 1)
        Object.assign(next, { clampWhenFinished: true })
      }
      const previous = active.current
      const stride = ['walk','run','sprint']
      next.reset()
      if (previous && stride.includes(previous) && stride.includes(animation.current)) {
        const old = controller.actions[previous]
        Object.assign(next, { time: old.time / old.getClip().duration * next.getClip().duration })
      }
      next.fadeIn(0.12).play()
      if (active.current) controller.actions[active.current as PlayerAnimation].fadeOut(0.12)
      active.current = animation.current
    }
    controller.mixer.update(match.getState().paused ? 0 : Math.min(dt, 0.05))
  })
  return <primitive object={asset.root} scale={scale} dispose={null} />
}
