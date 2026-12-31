import type { Camera, Scene, WebGLRenderer } from 'three'

/** Renderer handles published by the mounted canvas for the read-only dev inspection overlay. */
export interface DevSceneBridge {
  gl: WebGLRenderer
  scene: Scene
  camera: Camera
}

let bridge: DevSceneBridge | null = null

/** Called by `GameCanvas` once the renderer exists. */
export function setDevScene(next: DevSceneBridge) {
  bridge = next
}

/** Forget the bridge when a canvas unmounts, unless another canvas already replaced it. */
export function clearDevScene(gl?: WebGLRenderer) {
  if (!gl || bridge?.gl === gl) bridge = null
}

/** Read the live renderer handles; null before the canvas mounts or after a context loss clears it. */
export function getDevScene(): DevSceneBridge | null {
  return bridge
}
