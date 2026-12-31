// Fails when a level gets much harder or easier by accident. CI runs it; check-balance.mjs is the tool for tuning.
// node check-levels.mjs   (seeds 1-40 of the scripted red player, so the same code always prints the same lines)
// Not caught: a change of 25 points or less (5v5 easy 89% -> 76% passes), and 1v1, 2v2, 4v4 and 3v3 easy and hard.
import { playMatch } from './match-sim.mjs'

// Win percentages over 160 matches. They record what the game is, not what it should be.
const CELLS = [
  { size: 3, level: 'normal', wins: 38 },
  { size: 5, level: 'easy', wins: 73 },
  { size: 5, level: 'normal', wins: 45 },
  { size: 5, level: 'hard', wins: 28 },
]
const TOLERANCE = 25 // points, about three standard deviations of 40 matches

for (const { size, level, wins } of CELLS) {
  const results = Array.from({ length: 40 }, (_, i) => playMatch({ size, difficulty: level, seed: i + 1 }))
  const average = pick => (results.reduce((sum, r) => sum + pick(r), 0) / results.length).toFixed(1)
  const measured = Math.round(100 * results.filter(r => r.goals > r.away).length / results.length)
  const stuck = results.filter(r => !r.fullTime).length
  const off = Math.abs(measured - wins) > TOLERANCE
  console.log(`${size}v${size} ${level.padEnd(6)} wins ${String(measured).padStart(3)}%  expected ${String(wins).padStart(3)}%  ` +
    `score ${average(r => r.goals)}-${average(r => r.away)}${off ? '  FAIL' : ''}${stuck ? `  FAIL: ${stuck} never reached full time` : ''}`)
  if (off) console.log(`If this change is meant, run: node check-balance.mjs --size ${size} --level ${level} --matches 160, put the new percentage in check-levels.mjs, and say so in the pull request.`)
  if (off || stuck) process.exitCode = 1
}
