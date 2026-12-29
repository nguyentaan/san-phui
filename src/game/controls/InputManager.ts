import type { Vec2 } from '../../shared/types/game'
import { normalize2D } from '../../shared/utils/math'

const MOVE_KEYS: Record<string, Vec2> = {
  ArrowUp: { x: 0, z: -1 },
  ArrowDown: { x: 0, z: 1 },
  ArrowLeft: { x: -1, z: 0 },
  ArrowRight: { x: 1, z: 0 },
}

const KEYS = new Set([...Object.keys(MOVE_KEYS), 'Digit1', 'Digit2', 'Digit3', 'KeyZ', 'KeyE', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyF', 'KeyC', 'KeyX', 'KeyR', 'KeyP', 'Escape'])

/**
 * Keyboard and touch input state, read directly from the game loop (no React re-renders).
 */
type ChargeKey = 'KeyS' | 'KeyD' | 'KeyA' | 'KeyW'

class InputManager {
  private setPiece = false
  private aim = 0
  private stick: Vec2 | null = null
  private lastShotRelease = -Infinity
  private low = false
  private curl = false
  private charge: ChargeKey | null = null
  private released: ChargeKey | null = null
  private pressed = new Set<string>()
  private queued = new Set<string>()

  attach(): () => void {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!KEYS.has(event.code)) return
      if (event.code.startsWith('Arrow')) event.preventDefault()
      if (!event.repeat) this.hold(event.code, event.timeStamp)
    }
    const onKeyUp = (event: KeyboardEvent) => this.release(event.code, event.timeStamp)
    const onBlur = () => {
      this.pressed.clear()
      this.stick = null
      this.clearQueue()
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    // Phones may hide the page without a blur.
    window.addEventListener('visibilitychange', onBlur)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('visibilitychange', onBlur)
      onBlur()
    }
  }

  /** Press a key, or the on-screen button that stands for it. Without `time`, a double tap is two normal shots. */
  hold(code: string, time = Infinity) {
    if (this.pressed.has(code)) return
    if (code === 'KeyS' || code === 'KeyD' || (this.setPiece && (code === 'KeyA' || code === 'KeyW'))) {
      if (code === 'KeyD' && !this.charge && (this.released === null || this.released === 'KeyD') && time - this.lastShotRelease <= 240) {
        this.low = true
        this.curl = false
        this.released = 'KeyD'
        this.lastShotRelease = -Infinity
      } else if (!this.charge && !this.released) {
        this.charge = code
        this.low = false
        this.curl = code === 'KeyD' && this.pressed.has('KeyZ')
      }
    } else if (!(code in MOVE_KEYS) && code !== 'KeyE' && code !== 'KeyZ') this.queued.add(code)
    if (code === 'KeyA' || code === 'KeyW' || code === 'KeyS') this.lastShotRelease = -Infinity
    this.pressed.add(code)
    if (code.startsWith('Digit')) this.setAim(Number(code.slice(-1)) - 2)
  }

  /** Let go. A charge commits once; after a reset or a cancel there is nothing left to commit. */
  release(code: string, time = -Infinity) {
    if (code === this.charge) {
      if (this.charge === 'KeyD') {
        this.curl ||= this.pressed.has('KeyZ')
        this.lastShotRelease = this.curl ? -Infinity : time
      }
      this.released = this.charge
      this.charge = null
    }
    this.pressed.delete(code)
  }

  /** The system took the touch away: drop the charge without shooting. */
  cancel(code: string) {
    if (code === this.charge) this.charge = null
    this.pressed.delete(code)
  }

  /** The on-screen stick, at most 1 long. It also aims, and letting go keeps the last aim. */
  setStick(stick: Vec2 | null) {
    this.stick = stick
    if (stick && Math.hypot(stick.x, stick.z) > 0.35) this.aim = Math.abs(stick.z) > 0.35 ? Math.sign(stick.z) : 0
  }

  getMoveDirection(): Vec2 {
    if (this.stick) return this.stick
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

  /** Drop every held key, stick and charge, for example when the match pauses. */
  clearHeld() {
    this.pressed.clear()
    this.stick = null
    this.clearQueue()
  }

  setAim(aim: number) {
    this.aim = aim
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
    return this.pressed.has('KeyE') || (!!this.stick && Math.hypot(this.stick.x, this.stick.z) > 0.9)
  }

  consume(code: string): boolean {
    const present = this.queued.has(code)
    this.queued.delete(code)
    return present
  }
}

export const inputManager = new InputManager()
