import * as THREE from 'three'

// Three tones for the whole game: shade, half light, sun (docs/art-direction.md).
const gradientMap = new THREE.DataTexture(new Uint8Array([60, 165, 255]), 3, 1, THREE.RedFormat)
gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter
gradientMap.needsUpdate = true

/** The one lit material of the game. */
export function toon(parameters: THREE.MeshToonMaterialParameters) {
  return new THREE.MeshToonMaterial({ gradientMap, ...parameters })
}
