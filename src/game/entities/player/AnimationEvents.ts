/**
 * Configurable animation markers shared by gameplay, rendering and debug tools.
 * Events are expressed in clip-local seconds; a looping clip samples them with wrap-around.
 */
export type AnimationMarker = 'FootPlant' | 'FootLift' | 'BallContact' | 'FollowThrough' | 'RecoveryEnd'

export interface AnimationEvent {
  readonly kind: AnimationMarker
  readonly time: number
  readonly foot?: 'left' | 'right'
  /** Optional note for the debug overlay / documentation. */
  readonly note?: string
}

export interface ClipEvents {
  readonly duration: number
  readonly loop: boolean
  readonly events: readonly AnimationEvent[]
}

export const REQUIRED_MARKERS: readonly AnimationMarker[] = [
  'FootPlant', 'FootLift', 'BallContact', 'FollowThrough', 'RecoveryEnd',
]

export const EVENT_KINDS: readonly AnimationMarker[] = REQUIRED_MARKERS

export interface SampledAnimationEvent extends AnimationEvent {
  /** Seconds into the current clip time when the marker fired (strictly in (fromTime, toTime]). */
  readonly clipTime: number
}

/**
 * Return the markers whose clip times are crossed between `fromTime` and `toTime`.
 * Looping clips wrap around duration; one-shot clips only fire once.
 */
export function eventsBetween(config: ClipEvents, fromTime: number, toTime: number): SampledAnimationEvent[] {
  if (!(config.duration > 0) || !config.events.length || !Number.isFinite(fromTime) || !Number.isFinite(toTime)) return []
  if (toTime <= fromTime) return []
  const out: SampledAnimationEvent[] = []
  for (const event of config.events) {
    if (config.loop) {
      // First occurrence strictly after fromTime; one report per event per call.
      let k = Math.floor((fromTime - event.time) / config.duration) + 1
      let time = event.time + k * config.duration
      if (!(time > fromTime)) { k += 1; time = event.time + k * config.duration }
      if (time <= toTime) out.push({ ...event, clipTime: time })
    } else if (event.time > fromTime && event.time <= Math.min(toTime, config.duration)) {
      out.push({ ...event, clipTime: event.time })
    }
  }
  out.sort((a, b) => a.clipTime - b.clipTime)
  return out
}

/** Next marker occurrence strictly after `time`, or Infinity when a one-shot has none left. */
export function nextEventTime(config: ClipEvents, kind: AnimationMarker, time: number): number {
  let best = Infinity
  for (const event of config.events) {
    if (event.kind !== kind) continue
    if (config.loop) {
      const occurrence = event.time + Math.ceil((time - event.time + 1e-9) / config.duration) * config.duration
      if (occurrence < best) best = occurrence
    } else if (event.time > time + 1e-9 && event.time <= config.duration && event.time < best) {
      best = event.time
    }
  }
  return best
}

/** Whether a clip crosses its `BallContact` marker in the step. */
export function hasBallContact(config: ClipEvents, fromTime: number, toTime: number): boolean {
  return eventsBetween(config, fromTime, toTime).some(event => event.kind === 'BallContact')
}
