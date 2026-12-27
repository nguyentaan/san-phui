import type { MapConfig } from '../../shared/types/game'
import { saigonNight } from './configurations/saigonNight'

/**
 * Data-driven map registry. Only the active map's assets are ever rendered;
 * future maps are added here without touching gameplay logic.
 */
const MAPS: Record<string, MapConfig> = {
  [saigonNight.id]: saigonNight,
}

export const DEFAULT_MAP_ID = saigonNight.id

export function getMapConfig(id: string = DEFAULT_MAP_ID): MapConfig {
  const config = MAPS[id]
  if (!config) throw new Error(`Unknown map id: ${id}`)
  return config
}

export function listMapConfigs(): MapConfig[] {
  return Object.values(MAPS)
}
