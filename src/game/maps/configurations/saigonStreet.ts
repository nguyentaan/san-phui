import type { MapConfig } from '../../../shared/types/game'
import { saigonDay, saigonNight } from './saigonNight'

/** A separate playable venue with a local, modelled shopfront strip. */
export const SAIGON_STREET_ID = 'saigon-street'
const identity = {
  id: SAIGON_STREET_ID,
  name: 'Hẻm Sài Gòn',
  subtitle: 'Saigon Alley',
  description: 'An emerald artificial-turf pitch enclosed by old shophouses, taller apartments, covered goal-side stands and connected streets.',
  thumbnail: '/maps/saigon-street/poster-night.webp',
}
export const saigonStreetNight: MapConfig = { ...saigonNight, ...identity }
export const saigonStreetDay: MapConfig = { ...saigonDay, ...identity, thumbnail: '/maps/saigon-street/poster-day.webp' }

/** The four original modelled buildings replace, rather than overlap, old facade houses. */
export const STREET_BUILDINGS = [
  { file: 'SAN_PHUI_SaigonCafe_02.glb', x: -11.0, z: -20.8, scale: .95 },
  { file: 'SAN_PHUI_SaigonHouse_01.glb', x: -5.75, z: -20.9, scale: 1.05 },
  { file: 'SAN_PHUI_SaigonGrocery_04.glb', x: -.45, z: -20.35, scale: .96 },
  { file: 'SAN_PHUI_SaigonMechanic_03.glb', x: 4.95, z: -20.75, scale: .94 },
] as const
