import { gameRuntime as game } from '../core/GameRuntime'
import { PASS_CONFIG } from '../core/GameConfig'
import { match, setShot, startSpecial } from './Match'
import type { inputManager } from '../controls/InputManager'

type Input = ReturnType<typeof inputManager.readCharge>

/** Sample the held key once per frame. A release commits the accumulated power exactly once. */
export function chargeKick(input: Input, canStrike: boolean, setPiece: boolean, dt: number): 'pass' | 'kick' | null {
  const { key, released, style } = input
  if (!key || !canStrike) {
    if (game.charging) setShot({ power: 0 })
    game.charging = false
    return null
  }
  const passing = key !== 'KeyD'
  // A pass charges faster than a shot; set pieces keep their longer wind-up.
  const duration = passing ? (setPiece ? 1.2 : PASS_CONFIG.chargeTime) : 0.95
  const previous = game.charging ? game.shotPower : 0
  const power = Math.min(1, previous + dt / duration)
  game.shotPower = style === 'low' && !passing ? Math.max(0.62, power) : power
  game.passPower = power
  game.shotStyle = style
  game.lofted = key === 'KeyA'
  game.throughPass = key === 'KeyW'
  game.charging = !released
  const shown = Math.ceil(power * 20) * 5
  const percent = released ? 0 : shown
  const hud = match.getState()
  if (hud.power !== percent || hud.chargingPass !== passing) setShot({ chargingPass: passing, power: percent })
  if (!released) return null
  if (passing) return 'pass'
  if (hud.challenge) setShot({ struck: shown })
  return 'kick'
}

/** X with a free player: needs the ball in the other half and, without keepers, a player facing that goal. */
export function trySpecial(facing: number, hasKeepers: boolean) {
  return game.controllingBall && !game.charging && game.ballPosition.x > 0 &&
    (hasKeepers || Math.sin(facing) > 0) && startSpecial()
}
