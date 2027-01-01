export type TeamSide = 'home' | 'away'

export interface Vec2 {
  x: number
  z: number
}

export interface PitchConfig {
  /** Length along the X axis (goal-to-goal), in metres. */
  length: number
  /** Width along the Z axis (sideline-to-sideline), in metres. */
  width: number
  goalWidth: number
  goalHeight: number
  goalDepth: number
  lineWidth: number
}

export type TimeOfDay = 'day' | 'night'

export interface MapLightingConfig {
  timeOfDay: TimeOfDay
  background: string
  fogColor: string
  fogNear: number
  fogFar: number
  ambientIntensity: number
  sunColor: string
  sunIntensity: number
}

export interface MapConfig {
  id: string
  name: string
  subtitle: string
  description: string
  pitch: PitchConfig
  lighting: MapLightingConfig
  unlockRequirements: {
    tournamentId?: string
    teamLevel?: number
    achievementId?: string
  }
  /** Relative path to a thumbnail; omitted until map art exists. */
  thumbnail?: string
  ambientSounds: string[]
  spawnPoints: {
    player: Vec2
  }
}
