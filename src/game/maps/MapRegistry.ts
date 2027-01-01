import type { MapConfig, TimeOfDay } from '../../shared/types/game'
import { saigonDay, saigonNight } from './configurations/saigonNight'
import { saigonStreetDay, saigonStreetNight } from './configurations/saigonStreet'

/** Only the active map's assets load and render. */
const MAPS: Record<string, { day: MapConfig; night: MapConfig }> = {
  [saigonNight.id]: { day: saigonDay, night: saigonNight },
  [saigonStreetNight.id]: { day: saigonStreetDay, night: saigonStreetNight },
}
export const DEFAULT_MAP_ID = saigonNight.id
export const MAP_PREFERENCE_KEY = 'san-phui-map'
export function getMapConfig(id: string = DEFAULT_MAP_ID, timeOfDay: TimeOfDay = 'night'): MapConfig {
  const config = MAPS[id]
  if (!Object.hasOwn(MAPS, id)) throw new Error(`Unknown map id: ${id}`)
  return config[timeOfDay]
}

export function listMapConfigs(): MapConfig[] {
  return Object.values(MAPS).map(map => map.night)
}

export function resolveMapId(search: string, stored: string | null): string {
  const query = new URLSearchParams(search).get('map')
  if (query && Object.hasOwn(MAPS, query)) return query
  return stored && Object.hasOwn(MAPS, stored) ? stored : DEFAULT_MAP_ID
}
export function readMapId(): string {
  let stored: string | null = null
  try { stored = localStorage.getItem(MAP_PREFERENCE_KEY) } catch { /* private browsing */ }
  return resolveMapId(typeof location === 'undefined' ? '' : location.search, stored)
}
export function writeMapId(id: string) {
  if (!Object.hasOwn(MAPS, id)) return
  try { localStorage.setItem(MAP_PREFERENCE_KEY, id) } catch { /* session only */ }
}
