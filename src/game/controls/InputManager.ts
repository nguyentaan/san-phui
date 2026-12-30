import type { Vec2 } from '../../shared/types/game'
import { normalize2D } from '../../shared/utils/math'

const MOVE_KEYS: Record<string, Vec2> = {
  ArrowUp: { x: 0, z: -1 },
  ArrowDown: { x: 0, z: 1 },
  ArrowLeft: { x: -1, z: 0 },
  ArrowRight: { x: 1, z: 0 },
}

const KEYS = new Set([...Object.keys(MOVE_KEYS), 'Digit1', 'Digit2', 'Digit3', 'KeyZ', 'KeyE', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyF', 'KeyC', 'KeyX', 'KeyR', 'KeyP', 'Escape'])

/** Standard-mapping gamepad (axes 0/1 left stick; buttons A/B/X/Y, LB/RB, RT, Start, D-pad). */
const GAMEPAD_DEAD_ZONE = 0.18
const GAMEPAD_START = 9
const GAMEPAD_BUTTONS: ReadonlyArray<readonly [number, string]> = [
  [0, 'KeyD'], // A: shoot / charge
  [1, 'KeyS'], // B: pass / charge
  [2, 'KeyA'], // X: tackle or loft / set-piece charge
  [3, 'KeyQ'], // Y: switch player
  [4, 'KeyW'], // LB: through ball / set-piece charge
  [5, 'KeyZ'], // RB: curl modifier for shots (like holding Z while shooting)
  [7, 'KeyE'], // RT: sprint
]
const GAMEPAD_DPAD: ReadonlyArray<readonly [number, number]> = [
  [14, -1], // D-pad left: aim left
  [15, 1], // D-pad right: aim right
  [12, 0], // D-pad up: aim centre
]
const GAMEPAD_TRACKED = [0, 1, 2, 3, 4, 5, 7, 9, 12, 13, 14, 15] as const

interface PadButton { pressed?: boolean; value?: number }
interface PadLike {
  index?: number
  connected?: boolean
  mapping?: string
  axes?: ArrayLike<number>
  buttons?: ArrayLike<PadButton | null | undefined>
}

function padPressed(pad: PadLike, index: number): boolean {
  const button = pad.buttons?.[index]
  if (!button) return false
  return !!button.pressed || (typeof button.value === 'number' && button.value > 0.5)
}

/**
 * Keyboard, touch and standard gamepad input state, read directly from the game loop (no React re-renders).
 * Gamepads are polled once per frame from the loop so every source feeds the same actions.
 */
type ChargeKey = 'KeyS' | 'KeyD' | 'KeyA' | 'KeyW'
type InputSource = 'external' | 'pad'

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
  /** Key-down edges not acted on yet; holding a key never adds it twice. */
  private fresh = new Set<string>()
  /** Keys currently held through `hold`/`release` from keyboard, touch or direct callers. */
  private externalHeld = new Set<string>()
  /** Separate pad stick so the touch stick keeps precedence and pad movement never changes aim. */
  private padStick: Vec2 | null = null
  private padHeldKeys = new Set<string>()
  private padHeldButtons = new Set<number>()
  private padIndex: number | null = null
  private padResetRequired = false
  private padStickArmed = true

  attach(): () => void {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!KEYS.has(event.code)) return
      if (event.code.startsWith('Arrow')) event.preventDefault()
      if (!event.repeat) this.hold(event.code, event.timeStamp)
    }
    const onKeyUp = (event: KeyboardEvent) => this.release(event.code, event.timeStamp)
    const onBlur = () => {
      this.clearHeld()
      this.padResetRequired = true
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
  hold(code: string, time = Infinity, source: InputSource = 'external') {
    if (source === 'pad') this.padHeldKeys.add(code)
    else this.externalHeld.add(code)
    if (this.pressed.has(code)) return
    this.fresh.add(code)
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
  release(code: string, time = -Infinity, source: InputSource = 'external') {
    if (source === 'pad') this.padHeldKeys.delete(code)
    else this.externalHeld.delete(code)
    // Another source still holding the same key keeps it alive.
    if (this.pressed.has(code) && (source === 'pad' ? this.externalHeld.has(code) : this.padHeldKeys.has(code))) return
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
  cancel(code: string, source: InputSource = 'external') {
    if (source === 'pad') this.padHeldKeys.delete(code)
    else this.externalHeld.delete(code)
    if (this.pressed.has(code) && (source === 'pad' ? this.externalHeld.has(code) : this.padHeldKeys.has(code))) return
    if (code === this.charge) this.charge = null
    this.pressed.delete(code)
    this.fresh.delete(code)
  }

  /** The on-screen stick, at most 1 long. It also aims, and letting go keeps the last aim. */
  setStick(stick: Vec2 | null) {
    this.stick = stick
    if (stick && Math.hypot(stick.x, stick.z) > 0.35) this.aim = Math.abs(stick.z) > 0.35 ? Math.sign(stick.z) : 0
  }

  /** Gamepad left stick: analog movement only, never changes aim. Touch stick wins when active. */
  setPadStick(stick: Vec2 | null) {
    if (!stick) {
      this.padStick = null
      return
    }
    const length = Math.hypot(stick.x, stick.z)
    if (!Number.isFinite(length) || length <= GAMEPAD_DEAD_ZONE) {
      this.padStick = null
      return
    }
    const scale = length > 1 ? 1 / length : 1
    this.padStick = { x: stick.x * scale, z: stick.z * scale }
  }

  private readPads(): PadLike[] {
    try {
      if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return []
      const pads = navigator.getGamepads() as unknown as ArrayLike<PadLike | null | undefined> | null | undefined
      if (!pads) return []
      return Array.from(pads).filter((pad): pad is PadLike =>
        !!pad && pad.connected !== false && pad.mapping === 'standard')
    } catch {
      return []
    }
  }

  /** Drop pad-held keys without committing their charge (pause, blur or disconnect). */
  private dropPadKeys() {
    for (const code of this.padHeldKeys) {
      if (this.externalHeld.has(code)) continue
      if (this.charge === code) this.charge = null
      if (this.released === code) this.released = null
      this.pressed.delete(code)
      this.queued.delete(code)
      this.fresh.delete(code)
    }
    this.padHeldKeys.clear()
  }

  /**
   * Poll connected standard-mapping gamepads once per frame. While paused only Start is read;
   * held actions are dropped and need a fresh press after resume. Safe when the API is absent.
   */
  pollGamepads(paused = false, now = typeof performance !== 'undefined' ? performance.now() : Date.now()) {
    const pad = this.readPads()[0] ?? null
    if (!pad) {
      if (this.padIndex !== null) {
        this.dropPadKeys()
        this.padIndex = null
        this.padHeldButtons.clear()
        this.padStick = null
        this.padStickArmed = false
        this.padResetRequired = true
      } else this.dropPadKeys()
      this.setPadStick(null)
      this.padHeldButtons.clear()
      return
    }
    const index = typeof pad.index === 'number' ? pad.index : 0
    if (this.padIndex !== null && index !== this.padIndex) {
      this.dropPadKeys()
      this.padHeldButtons.clear()
      this.setPadStick(null)
      this.padStickArmed = false
      this.padResetRequired = true
    }
    this.padIndex = index

    const current = new Set<number>()
    for (const button of GAMEPAD_TRACKED) if (padPressed(pad, button)) current.add(button)
    const rawX = Number(pad.axes?.[0] ?? 0), rawZ = Number(pad.axes?.[1] ?? 0)
    const stickLength = Number.isFinite(rawX) && Number.isFinite(rawZ) ? Math.hypot(rawX, rawZ) : 0
    const stickActive = stickLength > GAMEPAD_DEAD_ZONE

    if (this.padResetRequired) {
      this.dropPadKeys()
      this.padHeldButtons = current
      this.setPadStick(null)
      this.padStickArmed = false
      if (current.size === 0 && !stickActive) {
        this.padResetRequired = false
        this.padStickArmed = true
      }
      return
    }

    const startDown = current.has(GAMEPAD_START)
    if (startDown && !this.padHeldButtons.has(GAMEPAD_START)) this.press('Escape')

    if (paused) {
      // While paused ignore every action and only let Start toggle pause; clear held pad actions.
      this.dropPadKeys()
      this.setPadStick(null)
      this.padStickArmed = false
      this.padHeldButtons = current
      return
    }

    for (const [button, key] of GAMEPAD_BUTTONS) {
      const down = current.has(button), was = this.padHeldButtons.has(button)
      if (down && !was) this.hold(key, now, 'pad')
      else if (!down && was) this.release(key, now, 'pad')
    }
    for (const [button, aim] of GAMEPAD_DPAD) {
      if (current.has(button) && !this.padHeldButtons.has(button)) this.setAim(aim)
    }

    if (!this.padStickArmed) {
      if (!stickActive) {
        this.padStickArmed = true
        this.setPadStick(null)
      } else this.setPadStick(null)
    } else this.setPadStick({ x: rawX, z: rawZ })

    this.padHeldButtons = current
  }

  getMoveDirection(): Vec2 {
    if (this.stick) return this.stick
    if (this.padStick) return this.padStick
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
    this.fresh.clear()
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
    this.externalHeld.clear()
    this.padHeldKeys.clear()
    this.padStick = null
    this.padStickArmed = false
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
    // Touch stick wins over the pad stick for both direction and its >0.9 sprint threshold.
    const activeStick = this.stick ?? this.padStick
    return this.pressed.has('KeyE') || (!!activeStick && Math.hypot(activeStick.x, activeStick.z) > 0.9)
  }

  consume(code: string): boolean {
    const present = this.queued.has(code)
    this.queued.delete(code)
    return present
  }

  /** One-shot fresh key-down edge. Holding the key does not repeat it. */
  consumePress(code: string): boolean {
    const present = this.fresh.has(code)
    this.fresh.delete(code)
    return present
  }

  /** Drop a key's pending press, charge, release and held state without acting on them. */
  discard(code: string) {
    if (this.charge === code) this.charge = null
    if (this.released === code) this.released = null
    this.fresh.delete(code)
    this.pressed.delete(code)
    this.externalHeld.delete(code)
    this.padHeldKeys.delete(code)
  }
}

export const inputManager = new InputManager()
