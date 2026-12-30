import { buildPlayer, disposeSkeletons } from './PlayerRig'
import { useRef, useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useStore } from 'zustand'
import * as THREE from 'three'
import type { PlayerAnimationState } from '../../../shared/types/animation'
import { match } from '../../systems/Match'
import { createPlayerClips, type ClipName } from './PlayerAnimations'
import { createFace, expressionFor, mood } from './Face'

export type PlayerTeam = 'home' | 'away' | 'goalkeeper'
export interface PlayerAppearance { team?: PlayerTeam; number?: number; jerseyColor?: string; scale?: number }

const clips = createPlayerClips()
const once = new Set<ClipName>(['kick', 'pass', 'tackle', 'fall', 'celebrate', 'celebrate2', 'celebrate3'])
const stride = new Set<ClipName>(['walk', 'run', 'sprint'])
const celebrations: ClipName[] = ['celebrate', 'celebrate2', 'celebrate3']

export function PlayerModel({ team = 'home', number = 10, jerseyColor, scale = 1, animation }: PlayerAppearance & { animation: PlayerAnimationState }) {
  const root = useMemo(() => buildPlayer(team, number, jerseyColor), [team, number, jerseyColor])
  const controller = useMemo(() => {
    const mixer = new THREE.AnimationMixer(root)
    const actions = Object.fromEntries(Object.entries(clips).map(([name, clip]) => [name, mixer.clipAction(clip)])) as Record<ClipName, THREE.AnimationAction>
    return { mixer, actions, face: createFace(root) }
  }, [root])
  const active = useRef<ClipName | null>(null)
  const hidden = useStore(match, state => !!state.special && !(team === 'home' && state.special.number === number))
  useEffect(() => () => {
    // A new shirt number builds a new mixer, which has to start its animation again.
    active.current = null
    controller.mixer.stopAllAction()
    disposeSkeletons(root)
  }, [root, controller])
  useFrame((_, dt) => {
    const state = match.getState()
    // In the close-up only the shooter is on screen, in the ready stance with a fighting face.
    const hero = team === 'home' && state.special?.number === number
    const step = state.paused || (state.special && !hero) ? 0 : Math.min(dt, 0.05)
    const feeling = team === 'goalkeeper' ? null : mood(state, team === 'home' ? 1 : -1)
    const wanted = hero ? 'idle' : animation.current
    // Which celebration, and the slump of a beaten side, are only for show: the match does not know.
    const clip: ClipName = wanted === 'celebrate' ? celebrations[Math.floor(number / 3) % 3] : wanted === 'idle' && feeling === 'dismay' ? 'dejected' : wanted
    if (active.current !== clip) {
      const next = controller.actions[clip]
      if (once.has(clip)) {
        next.setLoop(THREE.LoopOnce, 1)
        Object.assign(next, { clampWhenFinished: true })
      }
      const previous = active.current
      next.reset()
      // Teammates do not breathe in step.
      if (!once.has(clip)) Object.assign(next, { time: (number * 0.37 + (team === 'away' ? 0.2 : 0)) % next.getClip().duration })
      if (previous && stride.has(previous) && stride.has(clip)) {
        const old = controller.actions[previous]
        Object.assign(next, { time: old.time / old.getClip().duration * next.getClip().duration })
      }
      next.fadeIn(wanted === 'kick' || wanted === 'pass' ? 0.06 : 0.12).play()
      if (previous) controller.actions[previous].fadeOut(wanted === 'kick' || wanted === 'pass' ? 0.06 : 0.12)
      active.current = clip
    }
    controller.mixer.update(step)
    controller.face(hero ? 'effort' : expressionFor(wanted, feeling), step, hero)
  })
  return <primitive object={root} scale={scale} visible={!hidden} dispose={null} />
}
