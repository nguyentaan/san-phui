import type { MapConfig } from '../../../shared/types/game'
import { DEFAULT_PITCH } from '../../core/GameConfig'

/** Prototype 0.1: an urban artificial-turf street-football pitch in Ho Chi Minh City in the late afternoon. The id is from the first night version. */
export const saigonNight: MapConfig = {
  id: 'saigon-night',
  name: 'Sài Gòn — Bóng Đá Chiều',
  subtitle: 'Saigon Afternoon Match',
  description:
    'A neighbourhood artificial-turf pitch behind residential alleys, ringed by B40 wire fencing, floodlight towers and street food stalls.',
  pitch: DEFAULT_PITCH,
  lighting: {
    background: '#8FD0F5',
    fogColor: '#F6DDB8',
    fogNear: 42,
    fogFar: 115,
    ambientIntensity: 1.5,
    sunColor: '#FFDDA6',
    sunIntensity: 2.3,
  },
  unlockRequirements: {},
  ambientSounds: ['city-night', 'floodlight-hum', 'crowd-murmur'],
  spawnPoints: {
    player: { x: -3.5, z: 0 },
  },
}
