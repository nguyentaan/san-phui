import { PALETTE } from '../../../shared/constants/palette'
import type { MapConfig } from '../../../shared/types/game'
import { DEFAULT_PITCH } from '../../core/GameConfig'

/** Prototype 0.1: an urban artificial-turf street-football pitch in Ho Chi Minh City at night. */
export const saigonNight: MapConfig = {
  id: 'saigon-night',
  name: 'Sài Gòn — Bóng Đá Đêm',
  subtitle: 'Saigon Night Match',
  description:
    'A neighbourhood artificial-turf pitch behind residential alleys, ringed by B40 wire fencing, floodlights and late-night street food stalls.',
  pitch: DEFAULT_PITCH,
  lighting: {
    background: PALETTE.nightSky,
    fogColor: PALETTE.nightSky,
    fogNear: 38,
    fogFar: 95,
    ambientIntensity: 0.55,
    floodlightColor: '#FFE0A3',
    floodlightIntensity: 85,
  },
  unlockRequirements: {},
  ambientSounds: ['city-night', 'floodlight-hum', 'crowd-murmur'],
  spawnPoints: {
    player: { x: -3.5, z: 0 },
  },
}
