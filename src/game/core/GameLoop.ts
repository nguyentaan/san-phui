import { useLayoutEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { inputManager } from '../controls/InputManager'
import { match, tickSpecial, togglePause } from '../systems/Match'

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
    // Poll standard gamepads through InputManager before pause handling, including while paused for Start.
    inputManager.pollGamepads(match.getState().paused)
    const pause = inputManager.consume('KeyP')
    if (inputManager.consume('Escape') || pause) {
      togglePause()
      // Keys pressed while paused must not kick the ball on return.
      inputManager.clearQueue()
    }
    if (match.getState().paused) {
      // Keys or a stick held across a pause must not move or kick on resume.
      inputManager.clearHeld()
      return
    }
    if (match.getState().special) {
      // R still restarts. Everything else, with any held charge, is dropped by the cut.
      const restart = inputManager.consume('KeyR')
      inputManager.clearQueue()
      if (!restart) return tickSpecial(Math.min(dt, 0.05))
      inputManager.press('KeyR')
    }
    for (const name of ORDER) {
      steps[name]?.(dt, clock.elapsedTime)
      // Nothing after a special shot starts may move.
      if (match.getState().special) break
    }
  })
}
