import * as THREE from 'three'
import { MOCAP_JOINTS, type MocapClipData } from './MocapTypes'

/**
 * Builds a runtime `THREE.AnimationClip` from derived mocap data. The clip keeps the derived
 * duration (`data.duration`, seconds) so playback defaults to 1x real-time speed. Rotation tracks
 * cover the 11 animated joints; Hips.position carries vertical bob only (X/Z stay at 0), keeping
 * horizontal translation under gameplay control.
 */
export function buildMocapClip(data: MocapClipData): THREE.AnimationClip {
  const times = data.times
  const tracks: THREE.KeyframeTrack[] = MOCAP_JOINTS.map(joint =>
    new THREE.QuaternionKeyframeTrack(`${joint}.quaternion`, times, data.tracks[joint]))
  const hips = new Array<number>(times.length * 3).fill(0)
  for (let i = 0; i < times.length; i++) hips[i * 3 + 1] = data.hipsY[i]
  tracks.push(new THREE.VectorKeyframeTrack('Hips.position', times, hips))
  return new THREE.AnimationClip(`mocap:${data.id}`, data.duration, tracks)
}
