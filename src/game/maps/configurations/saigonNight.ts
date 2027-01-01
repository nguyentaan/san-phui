import type { MapConfig } from '../../../shared/types/game'
import { DEFAULT_PITCH } from '../../core/GameConfig'

/** Urban neighbourhood football, after sunset under the floodlights. */
export const saigonNight: MapConfig = {
  id: 'saigon-night',
  name: 'Sài Gòn — Bóng Đá Đêm',
  subtitle: 'Saigon Night Match',
  description:
    'A neighbourhood artificial-turf pitch behind residential alleys, ringed by B40 wire fencing, floodlight towers and street food stalls.',
  pitch: DEFAULT_PITCH,
  lighting: {
    timeOfDay: 'night',
    background: '#151C3B',
    fogColor: '#333653',
    fogNear: 36,
    fogFar: 105,
    ambientIntensity: 0.95,
    sunColor: '#FFF0D3',
    sunIntensity: 1.8,
  },
  unlockRequirements: {},
  ambientSounds: ['city-night', 'floodlight-hum', 'crowd-murmur'],
  spawnPoints: {
    player: { x: -3.5, z: 0 },
  },
}

/** Exactly the same playable map, with the original warm afternoon lighting. */
export const saigonDay: MapConfig = {
  ...saigonNight,
  name: 'Sài Gòn — Bóng Đá Ngày',
  subtitle: 'Saigon Day Match',
  lighting: {
    timeOfDay: 'day',
    background: '#8FD0F5',
    fogColor: '#F6DDB8',
    fogNear: 42,
    fogFar: 115,
    ambientIntensity: 1.5,
    sunColor: '#FFDDA6',
    sunIntensity: 2.3,
  },
}
