import { Vector3, MathUtils } from 'three'
import { CAMERA_CONFIG as cfg } from '../core/GameConfig'
import { BALL_CONFIG } from '../core/AssetConfig'
import type { GameRuntime } from '../core/GameRuntime'

const DISTANCE = Math.hypot(cfg.position.y - cfg.target.y, cfg.position.z - cfg.target.z)

/** The largest zoom that shows `halfWidth` metres each side of the target. */
export function fitZoom(aspect: number, halfWidth: number) {
  return DISTANCE * Math.tan(MathUtils.degToRad(cfg.fov / 2)) * aspect / halfWidth
}

/** How much larger to draw a ball `distance` metres from the camera, on a canvas `height` CSS pixels tall. */
export function ballScale(distance: number, zoom: number, height: number) {
  const pixels = BALL_CONFIG.radius * zoom * height / (Math.tan(MathUtils.degToRad(cfg.fov / 2)) * distance)
  return MathUtils.clamp(cfg.minBallPixels / pixels, 1, cfg.maxBallScale)
}

const followZ = (z: number) => MathUtils.clamp(z, cfg.farFollowLimit, cfg.nearFollowLimit)

/** Two cascaded filters ease into changes as well as easing out of them. */
export class BroadcastMotion {
  readonly target = new Vector3(cfg.target.x, cfg.target.y, cfg.target.z)
  private readonly focus = new Vector3()
  private readonly offset = new Vector3()
  private ready = false
  private strike = 0
  private passPending = false
  private wideHold = 0
  private wideRatio = 1
  private contestTime = 0
  private close = false
  private lens = 1
  zoom = 1

  update(state: GameRuntime, delta: number, challenge = false) {
    const dt = Math.min(delta, 0.05)
    const { ballPosition: ball, playerPosition: player, keeperPosition: keeper, ballVelocity: velocity } = state
    const speed = Math.hypot(velocity.x, velocity.z)
    const attackerGap = Math.hypot(player.x - ball.x, player.z - ball.z)
    const keeperGap = Math.min(state.defenderGap, Math.hypot(keeper.x - ball.x, keeper.z - ball.z))

    // Trigger on actual foot contact. Ignore missed kicks and short passes.
    if (state.strikeId !== this.strike) {
      this.strike = state.strikeId
      this.passPending = state.strikeKind === 'pass'
      if (state.strikeKind === 'kick') {
        this.wideRatio = cfg.shotZoom
        this.wideHold = 1.05
      }
    }
    if (!state.strikeKind || state.controllingBall || speed < 2) this.passPending = false
    if (this.passPending && Math.hypot(ball.x - state.strikeOrigin.x, ball.z - state.strikeOrigin.z) >= cfg.longPassDistance) {
      this.wideRatio = cfg.passZoom
      this.wideHold = 0.85
      this.passPending = false
    }
    if (this.wideHold > 0 && speed > 6 && !state.controllingBall && state.strikeKind) {
      this.wideHold = Math.max(this.wideHold, 0.48)
    }
    this.wideHold = Math.max(0, this.wideHold - dt)

    // Different entry and exit thresholds prevent pumping on the edge of a duel.
    if (this.wideHold > 0 || attackerGap > 2.4 || keeperGap > 3.6 || ball.y > 1.6) {
      this.contestTime = 0
      this.close = false
    } else if (attackerGap < 1.55 && keeperGap < 2.85 && ball.y < 1.1) {
      this.contestTime += dt
      if (this.contestTime >= 0.12) this.close = true
    } else this.contestTime = 0

    const desired = challenge ? 0.8 : this.wideHold > 0 ? this.wideRatio : this.close ? cfg.closeZoom : 1
    const rate = desired < this.zoom ? 9 : 5
    this.lens = MathUtils.damp(this.lens, desired, rate, dt)
    const step = MathUtils.damp(this.zoom, this.lens, rate, dt) - this.zoom
    this.zoom += MathUtils.clamp(step, -cfg.zoomRate * dt, cfg.zoomRate * dt)

    const height = cfg.target.y + Math.max(0, ball.y - 0.25) * cfg.heightFollow
    // The challenge aims past the ball at the goal, and keeps doing so.
    const side = challenge ? Infinity : cfg.sideFollowLimit
    const followX = (x: number) => MathUtils.clamp(x, -side, side)
    if (!this.ready) {
      this.target.set(followX(ball.x), height, followZ(ball.z))
      this.focus.copy(this.target)
      this.ready = true
    }
    const alpha = 1 - Math.exp(-cfg.followLerp * dt)
    // Look ahead on a long ball, leaving room to see a runner meet it.
    const lookAhead = state.controllingBall ? 0.09 : 0.065
    const leadX = challenge && state.controllingBall ? 4.4 : MathUtils.clamp(velocity.x * lookAhead, -1.6, 1.6)
    const leadZ = MathUtils.clamp(velocity.z * lookAhead, -1, 1)
    this.offset.set(followX(ball.x + leadX), height, followZ(ball.z + leadZ)).sub(this.focus).multiplyScalar(alpha)
    this.focus.add(this.offset.clampLength(0, cfg.maxPanSpeed * dt))
    this.target.lerp(this.focus, alpha)
  }
}