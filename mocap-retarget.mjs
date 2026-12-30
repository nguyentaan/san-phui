#!/usr/bin/env node
// Offline mocap retarget tool for the Anderson Rohr football pack in D:\mocap.
// Raw FBX stays outside the repository; only derived JSON (joint quaternions + scaled
// hips height, no horizontal root motion) is written to --out. No new dependency: parses
// FBX with the Three.js FBXLoader already shipped in node_modules.
//
// Usage:
//   node mocap-retarget.mjs --in <source.fbx> --out <target.json> [--fps 30]
import fs from 'node:fs'
import path from 'node:path'
import { registerHooks } from 'node:module'
import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'

// The game modules are TypeScript with extensionless relative imports; resolve them like the other root checks.
registerHooks({
  resolve(id, ctx, next) {
    return next(id.startsWith('.') && !id.endsWith('.ts') && ctx.parentURL?.endsWith('.ts') ? id + '.ts' : id, ctx)
  },
})
// PlayerRig paints its atlas into a canvas at build time; retargeting only reads the rest skeleton.
globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) }

const args = process.argv.slice(2)
function arg(name, fallback) {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback
}
const input = arg('--in')
const output = arg('--out')
const fps = Math.max(1, Math.min(120, Number(arg('--fps', '30')) || 30))
if (!input || !output) {
  console.error('Usage: node mocap-retarget.mjs --in <source.fbx> --out <target.json> [--fps 30]')
  process.exit(2)
}

// Rokoko anatomical Left is on +X while the semi-chibi rig names its +X side Right (and vice versa),
// so map by world side to preserve the visible foot/arm motion.
const SOURCE_BY_TARGET = {
  Hips: 'Hips',
  Spine: 'Spine2',
  Head: 'Head',
  LeftArm: 'RightArm',
  RightArm: 'LeftArm',
  LeftForearm: 'RightForeArm',
  RightForearm: 'LeftForeArm',
  LeftThigh: 'RightThigh',
  RightThigh: 'LeftThigh',
  LeftShin: 'RightShin',
  RightShin: 'LeftShin',
}
const JOINT_ORDER = [
  'Hips', 'Spine', 'Head',
  'LeftArm', 'LeftForearm', 'RightArm', 'RightForearm',
  'LeftThigh', 'LeftShin', 'RightThigh', 'RightShin',
]

const { buildPlayer, disposeSkeletons } = await import('./src/game/entities/player/PlayerRig.ts')
const target = buildPlayer('home', 10)
target.updateMatrixWorld(true)
const targetRestWorld = new Map()
const targetParent = new Map()
const targetRestHipsY = target.getObjectByName('Hips').getWorldPosition(new THREE.Vector3()).y
for (const name of JOINT_ORDER) {
  const bone = target.getObjectByName(name)
  if (!bone) throw new Error(`retarget: target rig is missing ${name}`)
  targetRestWorld.set(name, bone.getWorldQuaternion(new THREE.Quaternion()))
  targetParent.set(name, bone.parent?.name ?? '')
}
disposeSkeletons(target)

const buffer = fs.readFileSync(input)
const source = new FBXLoader().parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength), '')
source.updateMatrixWorld(true)
const clip = source.animations?.[0]
if (!clip) throw new Error(`retarget: no animation clip in ${path.basename(input)}`)
const sourceBones = new Map()
for (const targetName of JOINT_ORDER) {
  const sourceName = SOURCE_BY_TARGET[targetName]
  const bone = source.getObjectByName(sourceName)
  if (!bone) throw new Error(`retarget: source clip is missing ${sourceName}`)
  sourceBones.set(targetName, bone)
}
const mixer = new THREE.AnimationMixer(source)
const action = mixer.clipAction(clip)
action.play()

const worldQ = new THREE.Quaternion()
const sourceRestWorld = new Map()
const sourceRestHips = new THREE.Vector3()
mixer.setTime(0)
source.updateMatrixWorld(true)
for (const [targetName, bone] of sourceBones) {
  sourceRestWorld.set(targetName, bone.getWorldQuaternion(new THREE.Quaternion()))
}
sourceBones.get('Hips').getWorldPosition(sourceRestHips)
const heightScale = targetRestHipsY / Math.max(1e-6, sourceRestHips.y)

const frames = Math.max(2, Math.round(clip.duration * fps) + 1)
const times = []
const tracks = Object.fromEntries(JOINT_ORDER.map(name => [name, []]))
const hipsY = []
const parentWorld = new Map()
const localQ = new THREE.Quaternion()
const invParent = new THREE.Quaternion()

function sampleAt(time) {
  const t = Math.min(clip.duration, Math.max(0, time))
  mixer.setTime(t)
  source.updateMatrixWorld(true)
  parentWorld.clear()
  // JOINT_ORDER is parent-before-child for the target chain.
  for (const targetName of JOINT_ORDER) {
    const bone = sourceBones.get(targetName)
    bone.getWorldQuaternion(worldQ)
    // deltaWorld = sourceWorld(t) * inverse(sourceWorld(rest)), applied to the target rest orientation.
    const delta = worldQ.clone().multiply(sourceRestWorld.get(targetName).clone().invert())
    const targetWorld = delta.multiply(targetRestWorld.get(targetName))
    const parentName = targetParent.get(targetName)
    const parentQ = parentWorld.get(parentName) ?? new THREE.Quaternion()
    localQ.copy(invParent.copy(parentQ).invert()).multiply(targetWorld).normalize()
    parentWorld.set(targetName, targetWorld)
    tracks[targetName].push(...localQ.toArray().map(value => Number(value.toFixed(6))))
  }
  const hipsWorld = sourceBones.get('Hips').getWorldPosition(new THREE.Vector3())
  // Vertical bob only: gameplay translation owns horizontal movement (no double movement/root motion).
  hipsY.push(Number((targetRestHipsY + (hipsWorld.y - sourceRestHips.y) * heightScale).toFixed(5)))
}

for (let i = 0; i < frames; i++) {
  const time = clip.duration * i / (frames - 1)
  times.push(Number(time.toFixed(5)))
  sampleAt(time)
}
mixer.stopAllAction()
if (sourceBones.size === 0) throw new Error('retarget: empty skeleton mapping')

const result = {
  format: 'san-phui-mocap-retarget@1',
  source: path.basename(input),
  sourceUnit: 'cm',
  fps,
  duration: Number(clip.duration.toFixed(5)),
  frameCount: frames,
  heightScale: Number(heightScale.toFixed(6)),
  targetRig: 'PlayerRig field skeleton (19 bones)',
  mapping: SOURCE_BY_TARGET,
  tracks: Object.fromEntries(JOINT_ORDER.map(name => [name, tracks[name]])),
  hipsY,
  rootMotion: 'stripped (XZ gameplay-driven; vertical hips bob kept)',
}
fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true })
fs.writeFileSync(output, JSON.stringify(result))
console.log(JSON.stringify({
  ok: true,
  out: output,
  source: result.source,
  duration: result.duration,
  fps,
  frames,
  joints: JOINT_ORDER.length,
  heightScale: result.heightScale,
}))
