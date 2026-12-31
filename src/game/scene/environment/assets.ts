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

export function createEnvAssets(fenceHalfLength: number, fenceHalfWidth: number): EnvAssets {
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

  // Keep the diamond mesh at the same physical size as the fence grows with the pitch.
  const longRepeats = Math.round((fenceHalfLength * 2) / 0.477)
  const endRepeats = Math.round((fenceHalfWidth * 2) / 0.467)

  return {
    fenceFarLong: chainLink(longRepeats, 4, 0.6),
    fenceFarEnd: chainLink(endRepeats, 4, 0.6),
    fenceNearLong: chainLink(longRepeats, 1, 0.5),
    fenceNearEnd: chainLink(endRepeats, 1, 0.5),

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
