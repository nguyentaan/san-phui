/** What just happened in the match. Listeners play effects and never change the match. */
export type GameEvent =
  | { kind: 'kick'; speed: number }
  | { kind: 'goal'; team: number }
  | { kind: 'save' }
  | { kind: 'post' }
  | { kind: 'tackle' }
  | { kind: 'special' }
  | { kind: 'whistle' }
  | { kind: 'fullTime' }
  | { kind: 'tick'; left: number }

const listeners = new Set<(event: GameEvent) => void>()

export function onGameEvent(listener: (event: GameEvent) => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function emit(event: GameEvent) {
  for (const listener of listeners) listener(event)
}
