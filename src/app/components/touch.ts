import type { PointerEvent } from 'react'
import { inputManager } from '../../game/controls/InputManager'

/** The main pointer is a finger. A laptop with a touch screen still gets the keyboard UI. */
export const isTouch = matchMedia('(pointer: coarse)').matches

// Two tones, so it shows on dark keys, on paper and on grass.
export const FOCUS = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-paper focus-visible:shadow-[0_0_0_8px_var(--color-team-blue)]'

/** An on-screen button that stands for a key. */
export function holdButton(code: string) {
  return {
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      inputManager.hold(code)
      event.currentTarget.setPointerCapture(event.pointerId)
    },
    onPointerUp: () => inputManager.release(code),
    // Also follows a cancelled touch. After a normal release it does nothing.
    onLostPointerCapture: () => inputManager.cancel(code),
  }
}
