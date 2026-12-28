import type { Vec2 } from '../../shared/types/game'
import { normalize2D } from '../../shared/utils/math'

const MOVE_KEYS: Record<string, Vec2> = {
  ArrowUp: { x: 0, z: -1 },
  ArrowDown: { x: 0, z: 1 },
  ArrowLeft: { x: -1, z: 0 },
  ArrowRight: { x: 1, z: 0 },
}

/**
 * Keyboard input state, read directly from the game loop (no React re-renders).
 */
type ChargeKey = 'KeyS' | 'KeyD' | 'KeyA' | 'KeyW'

class InputManager {
  private setPiece = false
  private aim = 0
  private lastShotRelease = -Infinity
  private low = false
  private curl = false
  private charge: ChargeKey | null = null
  private released: ChargeKey | null = null
  private pressed = new Set<string>()
  private queued = new Set<string>()

  attach(): () => void {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code in MOVE_KEYS || ['Digit1', 'Digit2', 'Digit3', 'KeyZ', 'KeyE', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyF', 'KeyC', 'KeyR', 'KeyP', 'Escape'].includes(event.code)) {
        if (event.code.startsWith('Arrow')) event.preventDefault()
        if (event.repeat || this.pressed.has(event.code)) return
        if (event.code === 'KeyS' || event.code === 'KeyD' || (this.setPiece && (event.code === 'KeyA' || event.code === 'KeyW'))) {
          if (event.code === 'KeyD' && !this.charge && (this.released === null || this.released === 'KeyD') && event.timeStamp - this.lastShotRelease <= 240) {
            this.low = true
            this.curl = false
            this.released = 'KeyD'
            this.lastShotRelease = -Infinity
          } else if (!this.charge && !this.released) {
            this.charge = event.code
            this.low = false
            this.curl = event.code === 'KeyD' && this.pressed.has('KeyZ')
          }
        } else if (!(event.code in MOVE_KEYS) && event.code !== 'KeyE' && event.code !== 'KeyZ') this.queued.add(event.code)
        if (event.code === 'KeyA' || event.code === 'KeyW' || event.code === 'KeyS') this.lastShotRelease = -Infinity
        this.pressed.add(event.code)
        if (event.code.startsWith('Digit')) this.aim = Number(event.code.slice(-1)) - 2
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === this.charge) {
        if (this.charge === 'KeyD') {
          this.curl ||= this.pressed.has('KeyZ')
          this.lastShotRelease = this.curl ? -Infinity : event.timeStamp
        }
        this.released = this.charge
        this.charge = null
      }
      this.pressed.delete(event.code)
    }
    const onBlur = () => {
      this.pressed.clear()
      this.clearQueue()
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      this.pressed.clear()
      this.clearQueue()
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
    this.charge = this.released = null
    this.lastShotRelease = -Infinity
    this.low = this.curl = false
    this.pressed.delete('KeyA')
    this.pressed.delete('KeyW')
    this.pressed.delete('KeyD')
    this.pressed.delete('KeyS')
  }

  resetAim() {
    this.aim = 0
  }

  shotDirection() {
    return this.aim
  }

  setRestartControls(enabled: boolean) {
    this.setPiece = enabled
    this.clearQueue()
  }

  readCharge() {
    const key = this.released ?? this.charge
    const released = this.released !== null
    this.released = null
    const style = this.low ? 'low' : this.curl || this.pressed.has('KeyZ') ? 'curl' : 'normal'
    return { key, released, style } as const
  }

  isSprinting(): boolean {
    return this.pressed.has('KeyE')
  }

  consume(code: string): boolean {
    const present = this.queued.has(code)
    this.queued.delete(code)
    return present
  }
}

export const inputManager = new InputManager()
