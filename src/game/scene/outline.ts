import * as THREE from 'three'

/** Line width as a share of the screen: about 1.6 px on a 800 px tall view, whatever the distance or zoom. */
const WIDTH = 0.0042
/** On a phone the same share would muddy the small figures, so below a desktop-sized view the line thins further. */
const thin = { value: 1 }, view = new THREE.Vector2()

/**
 * Inverted-hull ink line: back faces pushed outwards on screen. The geometry needs smooth normals.
 * Meshes that use it must not cast shadows.
 */
function inkLine(width: number) {
  const material = new THREE.MeshBasicMaterial({ color: '#35170F', side: THREE.BackSide })
  material.onBeforeRender = renderer => {
    const { x, y } = renderer.getSize(view)
    thin.value = THREE.MathUtils.clamp((Math.min(x, y) - 300) / 400, 0, 1) * 0.7 + 0.3
  }
  material.onBeforeCompile = shader => {
    shader.uniforms.inkThin = thin
    shader.vertexShader = 'uniform float inkThin;\n' + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vec3 inkNormal = vec3( normal );
  #ifdef USE_SKINNING
    inkNormal = objectNormal;
  #endif
  float inkAspect = projectionMatrix[1][1] / projectionMatrix[0][0];
  vec2 inkAway = ( projectionMatrix * vec4( normalMatrix * inkNormal, 0.0 ) ).xy * vec2( inkAspect, 1.0 );
  inkAway = normalize( inkAway + 1e-6 ) / vec2( inkAspect, 1.0 );
  gl_Position.xy += inkAway * ${width.toFixed(5)} * inkThin * gl_Position.w;
  // A little deeper, so parts that only just overlap do not scratch lines into each other.
  gl_Position.z += 0.00002 * gl_Position.w;`)
  }
  // Each width compiles its own shader: they differ only inside the source.
  material.customProgramCacheKey = () => `ink ${width}`
  return material
}
export const ink = inkLine(WIDTH)
/** A finer line for faces and limbs. */
export const fineInk = inkLine(WIDTH * 0.7)
