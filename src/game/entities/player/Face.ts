import * as THREE from 'three'
import type { PlayerAnimation } from '../../../shared/types/animation'
import type { MatchState } from '../../systems/Match'
import { EXPRESSIONS, type Expression } from './PlayerArt'

/** How a side feels once play has stopped for a goal, save, miss or full time. `side` is 1 for red, -1 for blue. */
export function mood({ phase, goals, away }: Pick<MatchState, 'phase' | 'goals' | 'away'>, side: number): 'joy' | 'dismay' | null {
  let winner = 0
  if (phase.kind === 'fullTime') winner = Math.sign(goals - away)
  else if (phase.kind === 'result') {
    if (phase.result === 'miss') return side > 0 ? 'dismay' : null
    winner = phase.result === 'goal' ? 1 : -1
  }
  return winner ? winner === side ? 'joy' : 'dismay' : null
}

const busy: Partial<Record<PlayerAnimation, Expression>> = { sprint: 'effort', kick: 'effort', tackle: 'effort', pass: 'focused', run: 'focused', fall: 'pain', celebrate: 'joy' }

export function expressionFor(animation: PlayerAnimation, feeling: 'joy' | 'dismay' | null): Expression {
  if (animation === 'fall') return 'pain'
  return feeling ?? busy[animation] ?? 'neutral'
}

const TURN = 0.75

/** Shows one of the face patches and blinks at irregular moments. Presentation only, nothing reads it back. */
export function createFace(root: THREE.Object3D) {
  const faces = EXPRESSIONS.map((_, i) => root.getObjectByName(`Face${i}`)!)
  let shown = 0, wait = 1 + Math.random() * 4
  const look = root.getObjectByName('Look')!
  return (expression: Expression, dt: number, straight = false) => {
    // The anime cheat: running along the touchline, the head turns part-way to the camera (+z) so the face reads.
    // Facing the camera or away, it stays put. The body, feet and nose still show the true direction.
    const along = root.matrixWorld.elements[8] / (Math.hypot(root.matrixWorld.elements[8], root.matrixWorld.elements[10]) || 1)
    const turn = straight ? 0 : -Math.sign(along) * TURN * THREE.MathUtils.smoothstep(Math.abs(along), 0.6, 0.95)
    look.rotation.y += (turn - look.rotation.y) * (1 - Math.exp(-10 * dt))
    wait -= dt
    if (wait < -0.12) wait = 1.2 + Math.random() * 4
    const blinking = wait < 0 && (expression === 'neutral' || expression === 'focused')
    const next = EXPRESSIONS.indexOf(blinking ? 'blink' : expression)
    if (next === shown) return
    faces[shown].scale.setScalar(0)
    faces[next].scale.setScalar(1)
    shown = next
  }
}
