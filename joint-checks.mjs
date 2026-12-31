// Geometry/deformation regression for the shared procedural player rig.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { Vector3 } from 'three'

registerHooks({ resolve(id, context, next) {
  return next(id.startsWith('.') && !id.endsWith('.ts') && context.parentURL?.endsWith('.ts') ? `${id}.ts` : id, context)
} })
globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) }
const { buildPlayer } = await import('./src/game/entities/player/PlayerRig.ts')
const stats = []
for (const [team, number, style] of [
  ...['home', 'away'].flatMap(team => [4, 7, 9, 10].map(number => [team, number, 'coral'])),
  ['goalkeeper', 1, 'coral'], ['goalkeeper', 1, 'mint'],
]) {
  const root = buildPlayer(team, number, undefined, style)
  const meshes = root.children.filter(child => child.isSkinnedMesh), mesh = meshes[0]
  const triangles = meshes.reduce((total, part) => total + part.geometry.index.count / 3, 0)
  assert.ok(triangles <= 8000, `${team} ${number} ${style}: ${triangles} triangles`)
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes
  const blends = new Map()
  for (let i = 0; i < position.count; i++) {
    const weights = [0, 1, 2, 3].map(k => skinWeight.getComponent(i, k))
    assert.ok(weights.every(w => Number.isFinite(w) && w >= 0 && w <= 1))
    assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 1) < 1e-6)
    if (weights[0] > 0 && weights[1] > 0) {
      const key = [0, 1].map(k => mesh.skeleton.bones[skinIndex.getComponent(i, k)].name).sort().join('/')
      blends.set(key, (blends.get(key) ?? 0) + 1)
    }
  }
  for (const side of ['Left', 'Right']) {
    for (const pair of [[`${side}Arm`, 'Spine'], [`${side}Arm`, `${side}Forearm`], [`${side}Thigh`, `${side}Shin`]]) {
      assert.ok(blends.get(pair.sort().join('/')) >= 8, `${team}: missing soft ${pair} transition`)
    }
  }
  const posed = Array.from({ length: position.count }, () => new Vector3())
  const restA = new Vector3(), restB = new Vector3()
  let maxStretch = 0
  for (const bend of [0, 0.6, 1.2, 2.1]) {
    for (const [side, sign] of [['Left', -1], ['Right', 1]]) {
      root.getObjectByName(`${side}Arm`).rotation.z = sign * bend * 0.55
      root.getObjectByName(`${side}Forearm`).rotation.x = -bend
      root.getObjectByName(`${side}Thigh`).rotation.x = -bend * 0.4
      root.getObjectByName(`${side}Shin`).rotation.x = bend
    }
    root.updateMatrixWorld(true)
    mesh.skeleton.update()
    for (let i = 0; i < position.count; i++) {
      mesh.applyBoneTransform(i, posed[i].fromBufferAttribute(position, i))
      assert.ok(posed[i].toArray().every(Number.isFinite), 'Non-finite deformed vertex')
    }
    const indices = mesh.geometry.index
    for (let i = 0; i < indices.count; i += 3) {
      const ids = [0, 1, 2].map(k => indices.getX(i + k))
      if (!ids.some(id => skinWeight.getY(id) > 0 && skinWeight.getY(id) < 1)) continue
      for (let k = 0; k < 3; k++) {
        const a = ids[k], b = ids[(k + 1) % 3]
        const rest = restA.fromBufferAttribute(position, a).distanceTo(restB.fromBufferAttribute(position, b))
        if (rest < 1e-6) continue
        maxStretch = Math.max(maxStretch, posed[a].distanceTo(posed[b]) / rest)
      }
    }
  }
  assert.ok(maxStretch < 3, `${team}: joint surface stretched ${maxStretch}x`)
  stats.push({ team, number, style, triangles, maxStretch: +maxStretch.toFixed(3) })
}
const coral = buildPlayer('goalkeeper', 1), mint = buildPlayer('goalkeeper', 1, undefined, 'mint')
const body = root => root.children.find(child => child.isSkinnedMesh)
assert.notEqual(body(coral).geometry, body(mint).geometry)
assert.deepEqual(body(coral).geometry.attributes.position.array, body(mint).geometry.attributes.position.array)
assert.notDeepEqual(body(coral).geometry.attributes.color.array, body(mint).geometry.attributes.color.array)
assert.equal(body(mint).geometry, body(buildPlayer('goalkeeper', 1, undefined, 'mint')).geometry)
assert.deepEqual(body(coral).skeleton.bones.map(b => [b.name, ...b.position]), body(mint).skeleton.bones.map(b => [b.name, ...b.position]))
console.log('Joint weights, posed surfaces, glove variants and budgets passed', JSON.stringify(stats))
