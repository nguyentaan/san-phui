/** The address carries the score and nothing else about the player. */
export function challengeUrl(page: string, points: number) {
  return `${page}?keo=${points}`
}

/** The score a friend sent, or null when there is none or somebody damaged it. */
export function readRival(search: string) {
  const value = new URLSearchParams(search).get('keo') ?? ''
  return /^\d{1,3}$/.test(value) ? Number(value) : null
}

export function shareText(points: number) {
  return `Tôi được ${points} điểm ở Sân Phủi. Thua thì bao trà đá nhé!`
}
