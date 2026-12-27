/**
 * SÂN PHỦI core palette. Shared by 3D materials and the UI theme.
 */
export const PALETTE = {
  pitchGreen: '#258653',
  warmYellow: '#F2C14E',
  coralRed: '#E76F51',
  skyBlue: '#2878B8',
  warmCream: '#F2E8D5',
  deepCharcoal: '#263238',
  freshGreen: '#8BBA75',
  sunsetOrange: '#F5A65B',
  nightSky: '#111C29',
  turfStripe: '#2C9660',
  lineWhite: '#F2E8D5',
  metalDark: '#37474F',
} as const

export const TEAM_COLORS = {
  home: { jersey: PALETTE.coralRed, shorts: PALETTE.warmCream, socks: PALETTE.coralRed },
  away: { jersey: PALETTE.skyBlue, shorts: PALETTE.deepCharcoal, socks: PALETTE.skyBlue },
} as const

export type TeamId = keyof typeof TEAM_COLORS
