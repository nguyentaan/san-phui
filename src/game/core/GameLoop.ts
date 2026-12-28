import { useLayoutEffect } from 'react'
import { useFrame } from '@react-three/fiber'

/** Gameplay runs in this order each frame. The ball step runs ball touch, squad AI and match rules. */
const ORDER = ['player', 'ball'] as const
type StepName = typeof ORDER[number]
type Step = (dt: number, time: number) => void

const steps: Partial<Record<StepName, Step>> = {}

/** Register gameplay here instead of in `useFrame`, so mount order cannot change it. */
export function useGameStep(name: StepName, step: Step) {
  useLayoutEffect(() => {
    steps[name] = step
    return () => {
      if (steps[name] === step) delete steps[name]
    }
  }, [name, step])
}

export function useGameLoop() {
  useFrame(({ clock }, dt) => {
    for (const name of ORDER) steps[name]?.(dt, clock.elapsedTime)
  })
}
