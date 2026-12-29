import * as THREE from 'three'
import { toon } from '../toon'
import { paintCutouts } from './cutouts'
import { paintFacades } from './facades'
import { paintSigns } from './signs'
import { createChainLinkTexture, createCorrugatedTexture, createFlagTexture, createPavingTexture } from './textures'

/** Textured materials created once per mount and shared by all reused props. */
export interface EnvAssets {
  fenceFarLong: THREE.Material
  fenceFarEnd: THREE.Material
  fenceNearLong: THREE.Material
  fenceNearEnd: THREE.Material
  corrugatedGreen: THREE.Material
  corrugatedGray: THREE.Material
  flag: THREE.Material
  paving: THREE.Material
}

export function createEnvAssets(): EnvAssets {
  paintFacades()
  paintCutouts()
  paintSigns()

  const chainLink = (rx: number, ry: number, opacity: number) =>
    new THREE.MeshBasicMaterial({
      map: createChainLinkTexture(rx, ry),
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    })

  return {
    fenceFarLong: chainLink(62, 4, 0.6),
    fenceFarEnd: chainLink(42, 4, 0.6),
    fenceNearLong: chainLink(62, 1, 0.5),
    fenceNearEnd: chainLink(42, 1, 0.5),

    corrugatedGreen: toon({
      map: createCorrugatedTexture('#2F7F6E', '#236155'),
    }),
    corrugatedGray: toon({
      map: createCorrugatedTexture('#6A7178', '#50565D'),
    }),
    paving: toon({ map: createPavingTexture() }),
    flag: toon({
      map: createFlagTexture(),
      side: THREE.DoubleSide,
    }),
  }
}
