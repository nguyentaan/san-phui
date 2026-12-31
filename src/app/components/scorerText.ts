import type { MatchScorer } from '../../game/systems/Match'

/** The goals one team gained, such as `Tuấn ×2, Hùng (phản lưới)`, in the order of each entry's first goal. */
export function scorerText(scorers: MatchScorer[], team: number): string {
  const goals = new Map<string, number>()
  for (const { team: side, name, ownGoal } of scorers) {
    if ((ownGoal ? -side : side) !== team) continue
    const key = `${name}|${ownGoal ? ' (phản lưới)' : ''}`
    goals.set(key, (goals.get(key) ?? 0) + 1)
  }
  return [...goals].map(([key, count]) => {
    const [name, own] = key.split('|')
    return `${name}${count > 1 ? ` ×${count}` : ''}${own}`
  }).join(', ')
}
