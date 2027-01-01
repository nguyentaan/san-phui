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
