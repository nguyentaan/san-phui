import { Card } from './Card'
import { SIGN } from './paint'
import { signPlane, SLOGANS } from './signs'
import { random } from './Turf'

/** A low row of painted boards on the pitch side of the far fence, about knee to hip height. */
export function FarBoards({ z }: { z: number }) {
  return (
    <group name="far-boards">
      {SLOGANS.map(([text], i) => (
        <mesh key={text} geometry={signPlane(`board${i}`)} material={SIGN} position={[(i - (SLOGANS.length - 1) / 2) * 3.4, 0.33, z]}
          rotation={[0, 0, (i % 3 - 1) * 0.008]} scale={[3.2, 0.58, 1]} />
      ))}
    </group>
  )
}

/**
 * Tufts and wild flowers outside the touchlines. Near ones stay low just outside the line, so they never reach the ball;
 * taller ones grow further out. The far ones only dress the foot of the boards.
 */
export function WildGrass({ halfLength, halfWidth }: { halfLength: number; halfWidth: number }) {
  const next = random(11)
  // Keep the same tuft density as the pitch grows along its length.
  const stretch = (2 * halfLength + 4) / 31.2
  // count, z from the touchline, depth of the band, height, share with flowers
  const bands = [
    [Math.round(90 * stretch), 0.45, 0.6, 0.26, 0.45],
    [Math.round(70 * stretch), 1.4, 1.6, 0.46, 0.6],
    [Math.round(30 * stretch), -2 * halfWidth - 0.55, 0.3, 0.2, 0.3],
  ]
  return (
    <group name="wild-grass">
      {bands.flatMap(([count, from, depth, tall, share], band) => Array.from({ length: count }, (_, i) => {
        // Clumped, not evenly spaced.
        const x = -halfLength - 2 + (i + next() * 2.5) * (2 * halfLength + 4) / count
        const height = tall * (0.6 + next() * 0.6)
        return <Card key={`${band} ${i}`} cell={next() < share ? 'flowers' : 'tuft'} position={[x, height / 2 - 0.02, halfWidth + from + next() * depth]}
          width={height * 1.7} height={height} flip={next() < 0.5} />
      }))}
    </group>
  )
}
