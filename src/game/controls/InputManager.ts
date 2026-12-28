import type { Vec2 } from '../../shared/types/game'
import { normalize2D } from '../../shared/utils/math'

const MOVE_KEYS: Record<string, Vec2> = {
  KeyW: { x: 0, z: -1 },
  ArrowUp: { x: 0, z: -1 },
  KeyS: { x: 0, z: 1 },
  ArrowDown: { x: 0, z: 1 },
  KeyA: { x: -1, z: 0 },
  ArrowLeft: { x: -1, z: 0 },
  KeyD: { x: 1, z: 0 },
  ArrowRight: { x: 1, z: 0 },
}

/**
 * Keyboard input state, read directly from the game loop (no React re-renders).
 */
class InputManager {
  private aim = 0
  private pressed = new Set<string>()
  private queued = new Set<string>()

  attach(): () => void {
    const onKeyDown = (event: KeyboardEvent) => {
      // Let Space press a focused button instead of shooting.
      if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return
      if (event.code in MOVE_KEYS || ['Digit1', 'Digit2', 'Digit3', 'KeyZ', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyE', 'KeyQ', 'KeyX', 'KeyF', 'KeyC', 'KeyR', 'KeyP', 'Escape'].includes(event.code)) {
        if (event.code === 'Space') event.preventDefault()
        if (!event.repeat && !this.pressed.has(event.code)) this.queued.add(event.code)
        if (event.code.startsWith('Arrow')) event.preventDefault()
        this.pressed.add(event.code)
        if (!event.repeat && event.code.startsWith('Digit')) this.aim = Number(event.code.slice(-1)) - 2
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space' && this.pressed.has('Space')) this.queued.add('shoot')
      this.pressed.delete(event.code)
    }
    const onBlur = () => {
      this.pressed.clear()
      this.queued.clear()
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      this.pressed.clear()
      this.queued.clear()
    }
  }

  getMoveDirection(): Vec2 {
    let x = 0
    let z = 0
    for (const code of this.pressed) {
      const dir = MOVE_KEYS[code]
      if (dir) {
        x += dir.x
        z += dir.z
      }
    }
    const direction = normalize2D(x, z)
    if (this.pressed.has('KeyZ') && !this.isSprinting()) {
      return { x: direction.x * 0.35, z: direction.z * 0.35 }
    }
    return direction
  }

  /** Lets an on-screen button share the keyboard's path. */
  press(code: string) {
    this.queued.add(code)
  }

  /** Forget key presses that nothing has acted on yet. */
  clearQueue() {
    this.queued.clear()
  }

  resetAim() {
    this.aim = 0
  }

  shotDirection() {
    return this.aim
  }

  isCharging() {
    return this.pressed.has('Space')
  }

  isSprinting(): boolean {
    return this.pressed.has('ShiftLeft') || this.pressed.has('ShiftRight')
  }

  consume(code: string): boolean {
    const present = this.queued.has(code)
    this.queued.delete(code)
    return present
  }
}

export const inputManager = new InputManager()
