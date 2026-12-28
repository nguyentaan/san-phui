import { useEffect, useRef } from 'react'
import type { PitchConfig, Vec2 } from '../../shared/types/game'
import { getFieldBounds, CENTER_RADIUS } from '../../game/core/FieldBounds'
import { gameRuntime as game } from '../../game/core/GameRuntime'
import { match } from '../../game/systems/Match'

/** Read the simulation directly, keeping position updates outside React. */
export function Radar({ pitch }: { pitch: PitchConfig }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const { halfLength, halfWidth } = getFieldBounds(pitch)
    const scale = 128 / halfLength
    const dx = halfLength * scale, dz = halfWidth * scale
    let frame = 0, last = -Infinity
    const dot = (p: Vec2, color: string, radius: number, outline = '#0c1522') => {
      ctx.beginPath()
      ctx.arc(p.x * scale, p.z * scale, radius, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
      ctx.lineWidth = 2.4
      ctx.strokeStyle = outline
      ctx.stroke()
    }
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      if (now - last < 32 || match.getState().paused) return
      last = now
      ctx.setTransform(1, 0, 0, 1, 140, 90)
      ctx.clearRect(-140, -90, 280, 180)
      ctx.strokeStyle = '#ffffff80'
      ctx.lineWidth = 1.6
      ctx.strokeRect(-dx, -dz, dx * 2, dz * 2)
      ctx.beginPath()
      ctx.moveTo(0, -dz)
      ctx.lineTo(0, dz)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(0, 0, CENTER_RADIUS * scale, 0, Math.PI * 2)
      ctx.stroke()
      for (const side of [-1, 1]) {
        const width = pitch.goalWidth * scale
        ctx.strokeRect(side * dx, -width / 2, side * 8, width)
      }
      for (const player of game.fieldPlayers) dot(player, player.side > 0 ? '#ff5849' : '#54affe', 5)
      if (match.getState().size > 1) {
        dot(game.keeperPosition, '#54affe', 5, '#ffd45b')
        dot(game.homeKeeperPosition, '#ff5849', 5, '#ffd45b')
      }
      dot(game.playerPosition, '#ff554a', 7.5, '#ffd65e')
      dot(game.ballPosition, '#fff', 4)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [pitch])
  return <canvas ref={canvas} width={280} height={180} aria-label="Sơ đồ vị trí hai đội"
    className="w-28 rounded-xl bg-[#0a1927]/75 p-1 shadow-md sm:w-36" />
}
