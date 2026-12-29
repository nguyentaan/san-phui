// How often the scripted red player of match-sim.mjs wins. For tuning, not part of check-duel: the result is a judgement.
// node check-balance.mjs [--size 5] [--level hard] [--matches 40] [--seed 1] [--run-in]   (no size or level means all)
// --run-in: the player never shoots and only dribbles into the goal. It should seldom win.
import { createHash } from 'node:crypto'
import { parseArgs } from 'node:util'
import { playMatch, redPlayer, runInPlayer } from './match-sim.mjs'

const { values } = parseArgs({ options: {
  size: { type: 'string' }, level: { type: 'string' }, matches: { type: 'string', default: '40' }, seed: { type: 'string', default: '1' }, 'run-in': { type: 'boolean' },
} })
const player = values['run-in'] ? runInPlayer : redPlayer
const count = Number(values.matches), first = Number(values.seed)
for (const size of values.size ? [Number(values.size)] : [1, 2, 3, 4, 5]) {
  for (const difficulty of values.level ? [values.level] : ['easy', 'normal', 'hard']) {
    const results = Array.from({ length: count }, (_, i) => playMatch({ size, difficulty, seed: first + i, player }))
    const average = pick => (results.reduce((sum, r) => sum + pick(r), 0) / count).toFixed(1)
    // The same digest means every match ended the same way.
    const digest = createHash('sha1').update(JSON.stringify(results)).digest('hex').slice(0, 8)
    console.log(`${size}v${size} ${difficulty.padEnd(6)} wins ${String(Math.round(100 * results.filter(r => r.goals > r.away).length / count)).padStart(3)}%  ` +
      `score ${average(r => r.goals)}-${average(r => r.away)}  seeds ${first}-${first + count - 1}  ${digest}`)
  }
}
