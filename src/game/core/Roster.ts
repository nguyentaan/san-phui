/**
 * One source of truth for the invented neighbourhood players.
 * Team `1` is red/home and `-1` is blue/away. Shirt numbers include the keeper (`1`).
 */
export type TeamSide = 1 | -1
export type ShirtNumber = 1 | 4 | 7 | 9 | 10

export const SHIRT_NUMBERS: readonly ShirtNumber[] = [1, 4, 7, 9, 10]

export const ROSTER = {
  1: {
    1: 'Bảo',
    4: 'Hùng',
    7: 'Mạnh',
    9: 'Khánh',
    10: 'Tuấn',
  },
  [-1]: {
    1: 'Sơn',
    4: 'Phúc',
    7: 'Lộc',
    9: 'Thắng',
    10: 'Dũng',
  },
} as const satisfies Record<TeamSide, Record<ShirtNumber, string>>

export function teamSide(team: number): TeamSide {
  return team < 0 ? -1 : 1
}

/** Name for a team and shirt number, with a safe Vietnamese fallback for unknown numbers. */
export function playerName(team: number, number: number): string {
  const roster = ROSTER[teamSide(team)] as Record<number, string | undefined>
  return roster[number] ?? `Cầu thủ #${number}`
}

/** Compact label used in the HUD and on the pitch, for example `#10 · TUẤN`. */
export function playerTag(team: number, number: number): string {
  return `#${number} · ${playerName(team, number).toUpperCase()}`
}
