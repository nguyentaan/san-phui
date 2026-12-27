import type { PitchConfig } from '../../shared/types/game'

/** White-line inset from the outer edge of the artificial turf. */
export const LINE_INSET = 0.4

export interface FieldBounds {
  halfLength: number
  halfWidth: number
}

export function getFieldBounds(pitch: PitchConfig): FieldBounds {
  return {
    halfLength: pitch.length / 2 - LINE_INSET,
    halfWidth: pitch.width / 2 - LINE_INSET,
  }
}
