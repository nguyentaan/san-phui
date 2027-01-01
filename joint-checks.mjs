// Geometry/deformation regression for the shared procedural player rig.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { Vector3 } from 'three'

registerHooks({ resolve(id, context, next) {
  return next(id.startsWith('.') && !id.endsWith('.ts') && context.parentURL?.endsWith('.ts') ? `${id}.ts` : id, context)
} })
globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) }
const { BODY, buildPlayer } = await import('./src/game/entities/player/PlayerRig.ts')
const stats = []
for (const [team, number, style] of [
  ...['home', 'away'].flatMap(team => [4, 7, 9, 10].map(number => [team, number, 'coral'])),
  ['goalkeeper', 1, 'coral'], ['goalkeeper', 1, 'mint'],
]) {
  const root = buildPlayer(team, number, undefined, style)
  const meshes = root.children.filter(child => child.isSkinnedMesh), mesh = meshes[0]
  assert.equal(meshes.length, 2, `${team} ${number} ${style}: body and outline meshes only`)
  const triangles = meshes.reduce((total, part) => total + part.geometry.index.count / 3, 0)
  assert.ok(triangles <= 8000, `${team} ${number} ${style}: ${triangles} triangles`)
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes
  const soleSamples = { Left: [], Right: [] }
  const boneIndex = new Map(mesh.skeleton.bones.map((bone, index) => [bone.name, index]))
  const armRestY = Object.fromEntries(['Left', 'Right'].map(side => {
    const point = root.getObjectByName(`${side}Arm`).getWorldPosition(new Vector3())
    return [side, point.y]
  }))
  root.updateMatrixWorld(true)
  for (const side of ['Left', 'Right']) {
    const shin = root.getObjectByName(`${side}Shin`), ankle = root.getObjectByName(`${side}Ankle`), toe = root.getObjectByName(`${side}Toe`)
    assert.equal(ankle.parent, shin, `${team}: ${side}Ankle is parented to Shin`)
    assert.equal(toe.parent, ankle, `${team}: ${side}Toe is parented to Ankle`)
    assert.ok(Math.abs(ankle.position.y + 0.37) < 1e-8, `${team}: ${side}Ankle rest offset`)
    assert.ok(Math.abs(toe.position.z - 0.105) < 1e-8, `${team}: ${side}Toe rest offset`)
    const oldBootCenter = new Vector3(0, -0.368, 0.038).applyMatrix4(shin.matrixWorld)
    const newBootCenter = new Vector3(0, -0.43 + 0.37 + 0.062, 0.038).applyMatrix4(ankle.matrixWorld)
    assert.ok(oldBootCenter.distanceTo(newBootCenter) < 1e-6, `${team}: ${side} boot rest center is unchanged`)
  }
  for (let i = 0; i < position.count; i++) {
    const xyz = [position.getX(i), position.getY(i), position.getZ(i)]
    const normal = mesh.geometry.attributes.normal
    const nxyz = [normal.getX(i), normal.getY(i), normal.getZ(i)]
    assert.ok([...xyz, ...nxyz].every(Number.isFinite), `${team}: vertex ${i} has finite position and normal`)
    const ids = [0, 1, 2, 3].map(k => skinIndex.getComponent(i, k))
    assert.ok(ids.every(index => index < mesh.skeleton.bones.length), `${team}: vertex ${i} references an existing bone`)
    for (const side of ['Left', 'Right']) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      const footIds = new Set([boneIndex.get(`${side}Ankle`), boneIndex.get(`${side}Toe`)])
      if (ids.some(index => footIds.has(index)) && y <= 0.025 && Math.abs(x - (side === 'Left' ? -0.098 : 0.098)) < 0.07 && z > -0.09 && z < 0.17) {
        soleSamples[side].push(i)
      }
    }
  }
  for (const side of ['Left', 'Right']) assert.ok(soleSamples[side].length >= 3, `${team}: ${side} has real skinned outsole samples`)
  const blends = new Map(), twistSamples = { Left: 0, Right: 0 }, maxTwistWeight = { Left: 0, Right: 0 }
  const twistProfile = { Left: new Map(), Right: new Map() }
  for (const side of ['Left', 'Right']) {
    const clavicle = root.getObjectByName(`${side}Clavicle`), arm = root.getObjectByName(`${side}Arm`)
    const shoulder = new Vector3(), armOrigin = new Vector3()
    clavicle.getWorldPosition(shoulder)
    arm.getWorldPosition(armOrigin)
    assert.equal(clavicle.parent.name, 'Spine', `${team}: clavicle is inserted below spine`)
    assert.equal(arm.parent, clavicle, `${team}: arm follows clavicle`)
    assert.ok(shoulder.distanceTo(armOrigin) < 1e-6, `${team}: arm rest-world origin is unchanged`)
    assert.ok(arm.position.length() < 1e-9, `${team}: arm local offset preserves shoulder anchor`)
    assert.ok(Math.abs(clavicle.position.x - (side === 'Left' ? -0.218 : 0.218)) < 1e-8 && Math.abs(clavicle.position.y - 0.35) < 1e-8, `${team}: clavicle retains the original shoulder offset`)
  }
  for (let i = 0; i < position.count; i++) {
    const weights = [0, 1, 2, 3].map(k => skinWeight.getComponent(i, k))
    assert.ok(weights.every(w => Number.isFinite(w) && w >= 0 && w <= 1))
    assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 1) < 1e-6)
    for (const side of ['Left', 'Right']) {
      const twistIndex = boneIndex.get(`${side}ArmTwist`)
      const slot = [0, 1, 2, 3].findIndex(k => skinIndex.getComponent(i, k) === twistIndex)
      if (slot >= 0) {
        const localY = position.getY(i) - armRestY[side]
        if (localY < -0.06 && localY > -0.23) twistProfile[side].set(localY.toFixed(3), weights[slot])
        if (weights[slot] > 0) {
          twistSamples[side]++
          maxTwistWeight[side] = Math.max(maxTwistWeight[side], weights[slot])
          assert.ok(localY < -0.06 && localY > -0.23, `${team}: ${side} twist influences upper arm only (${localY})`)
        }
      }
    }
    const active = [0, 1, 2, 3].filter(k => weights[k] > 0)
      .map(k => mesh.skeleton.bones[skinIndex.getComponent(i, k)].name)
    for (let a = 0; a < active.length; a++) for (let b = a + 1; b < active.length; b++) {
      const key = [active[a], active[b]].sort().join('/')
      blends.set(key, (blends.get(key) ?? 0) + 1)
    }
  }
  for (const side of ['Left', 'Right']) {
    const arm = root.getObjectByName(`${side}Arm`), twist = root.getObjectByName(`${side}ArmTwist`)
    const forearm = root.getObjectByName(`${side}Forearm`), wrist = root.getObjectByName(`${side}Wrist`)
    const elbowAnchor = new Vector3(), wristAnchor = new Vector3()
    forearm.getWorldPosition(elbowAnchor)
    wrist.getWorldPosition(wristAnchor)
    assert.equal(twist.parent, arm, `${team}: twist bone is a render-only Arm child`)
    assert.equal(forearm.parent, arm, `${team}: forearm chain remains independent of twist bone`)
    assert.ok(twist.position.distanceTo(new Vector3(0, -BODY.field.elbow * 0.45, 0)) < 1e-6, `${team}: twist pivot lies inside upper arm`)
    assert.ok(twistSamples[side] >= 8 && maxTwistWeight[side] > 0.2, `${team}: ${side} has distributed upper-arm twist weights`)
    const expectedX = side === 'Left' ? -BODY.field.shoulder[0] : BODY.field.shoulder[0]
    assert.ok(elbowAnchor.distanceTo(new Vector3(expectedX, BODY.field.hips + BODY.field.spine + BODY.field.shoulder[1] - BODY.field.elbow, 0)) < 1e-6, `${team}: ${side} elbow rest-world anchor matches v0.53`)
    assert.ok(wristAnchor.distanceTo(new Vector3(expectedX, BODY.field.hips + BODY.field.spine + BODY.field.shoulder[1] - BODY.field.elbow - BODY.field.hand + 0.04, 0)) < 1e-6, `${team}: ${side} wrist rest-world anchor matches v0.53`)
    const profile = [...twistProfile[side]].map(([y, weight]) => [+y, weight]).sort((a, b) => a[0] - b[0])
    assert.ok(profile.length >= 3 && profile.slice(1).every((entry, i) => entry[1] >= profile[i][1] - 1e-6), `${team}: ${side} twist weights taper gradually along distal upper arm`)
    assert.ok(elbowAnchor.distanceTo(forearm.getWorldPosition(new Vector3())) < 1e-6 && wristAnchor.distanceTo(wrist.getWorldPosition(new Vector3())) < 1e-6, `${team}: twist branch preserves elbow and wrist rest anchors`)
    for (const pair of [[`${side}Arm`, `${side}Clavicle`], [`${side}Clavicle`, 'Spine'], [`${side}Arm`, `${side}ArmTwist`], [`${side}Arm`, `${side}Forearm`], [`${side}Thigh`, `${side}Shin`], [`${side}Ankle`, `${side}Toe`]]) {
      assert.ok(blends.get(pair.sort().join('/')) >= 8, `${team}: missing soft ${pair} transition`)
    }
  }
  assert.ok(blends.get('Hips/Spine') >= 8, `${team}: missing blended hip/waist transition`)
  const posed = Array.from({ length: position.count }, () => new Vector3())
  const restA = new Vector3(), restB = new Vector3()
  let maxStretch = 0
  for (const bend of [0, Math.PI / 6, Math.PI / 3, Math.PI / 2, 2 * Math.PI / 3]) {
    root.getObjectByName('Hips').rotation.y = bend
    root.getObjectByName('Spine').rotation.y = -bend
    for (const [side, sign] of [['Left', -1], ['Right', 1]]) {
      root.getObjectByName(`${side}Clavicle`).rotation.y = sign * bend
      root.getObjectByName(`${side}Arm`).rotation.z = sign * bend * 0.55
      root.getObjectByName(`${side}Forearm`).rotation.x = -bend
      root.getObjectByName(`${side}Thigh`).rotation.x = -bend
      root.getObjectByName(`${side}Shin`).rotation.x = bend
      root.getObjectByName(`${side}Ankle`).rotation.x = -bend * 0.35
      root.getObjectByName(`${side}Toe`).rotation.x = bend * 0.15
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
  const twistMetrics = {}
  root.getObjectByName('Hips').rotation.set(0, 0, 0)
  root.getObjectByName('Spine').rotation.set(0, 0, 0)
  for (const side of ['Left', 'Right']) {
    root.getObjectByName(`${side}Clavicle`).rotation.set(0, 0, 0)
    root.getObjectByName(`${side}Arm`).rotation.set(0, 0, 0)
    root.getObjectByName(`${side}Forearm`).rotation.set(0, 0, 0)
  }
  root.updateMatrixWorld(true)
  for (const side of ['Left', 'Right']) {
    const twist = root.getObjectByName(`${side}ArmTwist`), twistIndex = boneIndex.get(twist.name)
    const shoulder = root.getObjectByName(`${side}Arm`).getWorldPosition(new Vector3())
    const elbowAnchor = root.getObjectByName(`${side}Forearm`).getWorldPosition(new Vector3())
    const wristAnchor = root.getObjectByName(`${side}Wrist`).getWorldPosition(new Vector3())
    const restRadii = [], affected = [], affectedSet = new Set()
    for (let i = 0; i < position.count; i++) {
      const ids = [0, 1, 2, 3].map(k => skinIndex.getComponent(i, k))
      const slot = ids.indexOf(twistIndex)
      if (slot < 0 || skinWeight.getComponent(i, slot) <= 0) continue
      affected.push(i)
      affectedSet.add(i)
      restRadii[i] = Math.hypot(position.getX(i) - shoulder.x, position.getZ(i))
    }
    let minRadiusRatio = Infinity, maxTwistStretch = 0
    for (const degrees of [0, 30, 60, 90, 120]) {
      twist.rotation.y = (side === 'Left' ? -1 : 1) * degrees * Math.PI / 180
      root.updateMatrixWorld(true)
      mesh.skeleton.update()
      for (const i of affected) {
        mesh.applyBoneTransform(i, posed[i].fromBufferAttribute(position, i))
        const radius = Math.hypot(posed[i].x - shoulder.x, posed[i].z)
        if (restRadii[i] > 1e-4) minRadiusRatio = Math.min(minRadiusRatio, radius / restRadii[i])
        assert.ok(posed[i].toArray().every(Number.isFinite), `${team}: finite ${side} surface at ${degrees}° twist`)
      }
      for (let i = 0; i < mesh.geometry.index.count; i += 3) {
        const ids = [0, 1, 2].map(k => mesh.geometry.index.getX(i + k))
        if (!ids.every(id => affectedSet.has(id))) continue
        for (let k = 0; k < 3; k++) {
          const a = ids[k], b = ids[(k + 1) % 3]
          const rest = restA.fromBufferAttribute(position, a).distanceTo(restB.fromBufferAttribute(position, b))
          if (rest > 1e-6) maxTwistStretch = Math.max(maxTwistStretch, posed[a].distanceTo(posed[b]) / rest)
        }
      }
      assert.ok(shoulder.distanceTo(root.getObjectByName(`${side}Arm`).getWorldPosition(new Vector3())) < 1e-6, `${team}: ${side} twist leaves shoulder anchor fixed at ${degrees}°`)
      assert.ok(elbowAnchor.distanceTo(root.getObjectByName(`${side}Forearm`).getWorldPosition(new Vector3())) < 1e-6, `${team}: ${side} twist leaves elbow anchor fixed at ${degrees}°`)
      assert.ok(wristAnchor.distanceTo(root.getObjectByName(`${side}Wrist`).getWorldPosition(new Vector3())) < 1e-6, `${team}: ${side} twist leaves wrist anchor fixed at ${degrees}°`)
    }
    assert.ok(minRadiusRatio > 0.62, `${team}: ${side} arm twist retains section radius (${minRadiusRatio})`)
    assert.ok(maxTwistStretch < 1.7, `${team}: ${side} twist surface stretch stays bounded (${maxTwistStretch})`)
    twistMetrics[side] = { samples: affected.length, maxWeight: +maxTwistWeight[side].toFixed(3), minRadiusRatio: +minRadiusRatio.toFixed(3), maxSurfaceStretch: +maxTwistStretch.toFixed(3) }
    twist.rotation.y = 0
  }
  stats.push({ team, number, style, triangles, soleSamples: { Left: soleSamples.Left.length, Right: soleSamples.Right.length }, twist: twistMetrics, maxStretch: +maxStretch.toFixed(3) })
}
const coral = buildPlayer('goalkeeper', 1), mint = buildPlayer('goalkeeper', 1, undefined, 'mint')
{
  const { createKeeper } = await import('./src/game/entities/player/KeeperRig.ts')
  const keeper = createKeeper()
  keeper.pose({ state: 'PREPARE_SAVE', prepBlend: 1, ready: 1 }, 0)
  const animatedShoulder = keeper.sides[0].clavicle.rotation.clone()
  assert.ok(Math.hypot(animatedShoulder.x, animatedShoulder.y, animatedShoulder.z) > 0, 'keeper prep drives render-only clavicle motion')
  const proxyPose = keeper.proxies.map(proxy => proxy.at.clone())
  for (const side of keeper.sides) side.clavicle.rotation.set(0, 0, 0)
  keeper.root.updateMatrixWorld(true)
  for (const proxy of keeper.proxies) {
    const neutralAnchor = new Vector3(0, proxy.y, proxy.z).applyMatrix4(proxy.joint.matrixWorld)
    assert.ok(proxy.at.distanceTo(neutralAnchor) < 1e-6, `keeper ${proxy.part} anchor is sampled before render clavicle motion`)
  }
  keeper.pose({ state: 'PREPARE_SAVE', prepBlend: 1, ready: 1 }, 0)
  assert.deepEqual(keeper.proxies.map(proxy => proxy.at.toArray()), proxyPose.map(point => point.toArray()), 'keeper shoulder render motion leaves sampled collider anchors deterministic')
  keeper.pose({ state: 'READY', ready: 0 }, 0)
  assert.ok(keeper.sides.every(side => Math.hypot(side.clavicle.rotation.x, side.clavicle.rotation.y, side.clavicle.rotation.z) === 0), 'keeper pose reset clears clavicle offsets')
}
const body = root => root.children.find(child => child.isSkinnedMesh)
assert.notEqual(body(coral).geometry, body(mint).geometry)
assert.deepEqual(body(coral).geometry.attributes.position.array, body(mint).geometry.attributes.position.array)
assert.notDeepEqual(body(coral).geometry.attributes.color.array, body(mint).geometry.attributes.color.array)
assert.equal(body(mint).geometry, body(buildPlayer('goalkeeper', 1, undefined, 'mint')).geometry)
assert.deepEqual(body(coral).skeleton.bones.map(b => [b.name, ...b.position]), body(mint).skeleton.bones.map(b => [b.name, ...b.position]))
console.log('Joint weights, posed surfaces, glove variants and budgets passed', JSON.stringify(stats))
