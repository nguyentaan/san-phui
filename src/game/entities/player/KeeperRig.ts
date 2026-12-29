import type { KeeperMotion } from '../../systems/KeeperMotion'
import { Vector3 } from 'three'
import { buildPlayer } from './PlayerRig'
import { createFace } from './Face'
import { PLAYER_ASSET_CONFIG } from '../../core/AssetConfig'
const scale = PLAYER_ASSET_CONFIG.scale
export function createKeeper() {
  const root = buildPlayer('goalkeeper', 1)
  root.scale.setScalar(scale)
  const joint = (name: string) => root.getObjectByName(name)!
  const hips = joint('Hips')
  hips.position.y = 0
  const spine = joint('Spine')
  const head = joint('Head')
  const sides = ['Left', 'Right'].map((side, i) => ({
    sign: i ? 1 : -1, arm: joint(side + 'Arm'), elbow: joint(side + 'Forearm'),
    thigh: joint(side + 'Thigh'), knee: joint(side + 'Shin'), hand: new Vector3(),
  }))
  const center = new Vector3()
  function pose(m: KeeperMotion, x: number) {
    root.position.set(x, m.y * scale, Math.sign(x) * m.z)
    root.rotation.set(m.roll * Math.sign(x), -Math.sign(x) * Math.PI / 2, 0, 'XYZ')
    const reach = m.reach
    const overhead = Math.max(m.high, Math.abs(m.roll) / 1.5)
    spine.rotation.x = 0.19 - reach * 0.16
    head.rotation.x = -0.16
    for (const { sign, arm, elbow, thigh, knee } of sides) {
      const lead = sign * m.roll > 0
      arm.rotation.set(-0.5 - reach * (0.24 + 0.62 * (1 - overhead)), 0,
        sign * (0.42 + reach * (overhead * (lead ? 2.53 : 2.22) - 0.32 * (1 - overhead))), 'ZXY')
      elbow.rotation.x = -0.72 + 0.63 * reach
      thigh.rotation.set(-0.45 + reach * (lead ? 0.36 : -0.22), 0,
        sign * (0.23 + m.stride * sign * 0.26 + reach * 0.12))
      knee.rotation.x = 0.77 + Math.max(0, sign * m.stride) * 0.38 - reach * (lead ? 0.6 : 0.12)
    }
    root.updateMatrixWorld(true)
    center.set(0, 0.19, 0).applyMatrix4(root.matrixWorld)
    for (const side of sides) side.hand.set(0, -0.205, 0.015).applyMatrix4(side.elbow.matrixWorld)
  }
  return { root, pose, center, sides, face: createFace(root) }
}

