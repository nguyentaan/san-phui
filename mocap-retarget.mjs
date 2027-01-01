#!/usr/bin/env node
// Offline mocap retarget tool for the Anderson Rohr football pack in D:\mocap.
// Raw FBX stays outside the repository; only derived runtime mocap data (joint quaternions +
// hips vertical height, horizontal root travel stripped, 1x real-time duration) is written.
// No new dependency: parses FBX with the Three.js FBXLoader already shipped in node_modules.
//
// Usage:
//   Single clip:
//     node mocap-retarget.mjs --in <source.fbx> --out <target.json> [--fps 30]
//   Phase 2-4 preset (regenerates the committed runtime clip modules under src/):
//     node mocap-retarget.mjs --pack D:\mocap\Rokoko_Default --out-dir src/game/entities/player/mocap/clips [--fps 30]
//     add --only Side_Foot_Pass,First_Touch,Live_Dribble to regenerate selected segments only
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
const pack = arg('--pack')
const outDir = arg('--out-dir')
const onlyIds = (arg('--only', '') || '').split(',').filter(Boolean)
const fps = Math.max(1, Math.min(120, Number(arg('--fps', '30')) || 30))
const usage = 'Usage: node mocap-retarget.mjs --in <source.fbx> --out <target.json> [--fps 30]\n' +
  '   or: node mocap-retarget.mjs --pack <pack dir> --out-dir <clip dir> [--fps 30]'
if ((!input || !output) && (!pack || !outDir)) {
  console.error(usage)
  process.exit(2)
}

const { MOCAP_JOINTS } = await import('./src/game/entities/player/mocap/MocapTypes.ts')
const JOINT_ORDER = MOCAP_JOINTS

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

/** Field and goalkeeper share the same 19-bone skeleton; only the kit/gloves/cap differ. */
const { buildPlayer, disposeSkeletons } = await import('./src/game/entities/player/PlayerRig.ts')
const target = buildPlayer('home', 10)
target.updateMatrixWorld(true)
const targetRestWorld = new Map()
const targetCalibrationWorld = new Map()
const targetParent = new Map()
const targetRestHipsY = target.getObjectByName('Hips').getWorldPosition(new THREE.Vector3()).y
// Rokoko's rest/bind pose is a T-pose (arms straight out sideways); the semi-chibi rig rests with
// arms hanging down. World-delta retargeting therefore needs a T-pose arm calibration for the
// target, otherwise lowering the mocap arms rotates the target from arms-down another ~90 degrees
// into the torso (gloves appear detached / elbows fold backwards).
const armTpose = {
  LeftArm: -Math.PI / 2,
  LeftForearm: -Math.PI / 2,
  RightArm: Math.PI / 2,
  RightForearm: Math.PI / 2,
}
for (const name of JOINT_ORDER) {
  const bone = target.getObjectByName(name)
  if (!bone) throw new Error(`retarget: target rig is missing ${name}`)
  const restWorld = bone.getWorldQuaternion(new THREE.Quaternion())
  targetRestWorld.set(name, restWorld)
  const armAngle = armTpose[name]
  targetCalibrationWorld.set(
    name,
    typeof armAngle === 'number'
      ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), armAngle).multiply(restWorld)
      : restWorld,
  )
  targetParent.set(name, bone.parent?.name ?? '')
}
disposeSkeletons(target)

/** Phase 2-4 preset: the field and goalkeeper clips previewed/consumed by the runtime loader. */
const PRESET = [
  { id: 'Dribble_01', label: 'Dribble 01', purpose: 'dribble', role: 'field', rig: { team: 'home', number: 10 }, file: '01_Dribble_01.fbx' },
  { id: 'Side_Foot_Kick', label: 'Side-Foot Kick (pass)', purpose: 'pass', role: 'field', rig: { team: 'home', number: 10 }, file: '08_Side_Foot_Kick.fbx' },
  // Source 1.427–1.927 s: inspected RightToeTip reaches its forward strike apex at ~1.617 s.
  // The 0.50 s segment therefore places contact at 0.19 s without time scaling.
  { id: 'Side_Foot_Pass', label: 'Side-Foot Pass (live segment)', purpose: 'pass', role: 'field', rig: { team: 'home', number: 10 }, file: '08_Side_Foot_Kick.fbx', segment: { start: 1.427, end: 1.927 }, contactTime: 0.19 },
  // A short in-place touch cue from Dribble 01; rendered only on a receiver handoff.
  { id: 'First_Touch', label: 'First Touch (derived cue)', purpose: 'dribble', role: 'field', rig: { team: 'home', number: 10 }, file: '01_Dribble_01.fbx', segment: { start: 0.4, end: 0.9 } },
  { id: 'Live_Dribble', label: 'Dribble (live cycle)', purpose: 'dribble', role: 'field', rig: { team: 'home', number: 10 }, file: '01_Dribble_01.fbx', segment: { start: 2.7, end: 3.43333 } },
  { id: 'Power_Kick', label: 'Power Kick (shot)', purpose: 'shot', role: 'field', rig: { team: 'home', number: 10 }, file: '09_Power_Kick.fbx' },
  // Charged-shot segment of Power_Kick: the kick swing (source 2.05 s -> 2.70 s) at 1x. The source
  // right-toe forward extension peaks at ~2.30-2.37 s, so the ball contact at 2.30 s lands at 0.25 s
  // from clip start, matching STRIKE_CONTACT.kick and the 0.65 s kick action duration.
  {
    id: 'Power_Kick_Shot', label: 'Power Kick (charged shot segment)', purpose: 'shot', role: 'field',
    rig: { team: 'home', number: 10 }, file: '09_Power_Kick.fbx', segment: { start: 2.05, end: 2.7 },
  },
  { id: 'Goalkeeper_Save_01', label: 'Goalkeeper Save 01', purpose: 'keeper-save', role: 'goalkeeper', rig: { team: 'goalkeeper', number: 1 }, file: '15_Goalkeeper_Save_01.fbx' },
  { id: 'Goalkeeper_Save_02', label: 'Goalkeeper Save 02', purpose: 'keeper-save', role: 'goalkeeper', rig: { team: 'goalkeeper', number: 1 }, file: '16_Goalkeeper_Save_02.fbx' },
  { id: 'Goalkeeper_Save_03', label: 'Goalkeeper Save 03', purpose: 'keeper-save', role: 'goalkeeper', rig: { team: 'goalkeeper', number: 1 }, file: '17_Goalkeeper_Save_03.fbx' },
]

function retargetClip(file, meta) {
  const buffer = fs.readFileSync(file)
  const source = new FBXLoader().parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength), '')
  source.updateMatrixWorld(true)
  const clip = source.animations?.[0]
  if (!clip) throw new Error(`retarget: no animation clip in ${path.basename(file)}`)
  const sourceBones = new Map()
  for (const targetName of JOINT_ORDER) {
    const sourceName = SOURCE_BY_TARGET[targetName]
    const bone = source.getObjectByName(sourceName)
    if (!bone) throw new Error(`retarget: source clip is missing ${sourceName}`)
    sourceBones.set(targetName, bone)
  }
  const mixer = new THREE.AnimationMixer(source)
  const action = mixer.clipAction(clip)
  // Source FBX clips start with one bind/T-pose frame at t=0 then jump to the real take on
  // frame 1 (1/60 s). Trim that lead-in (keeps playback 1x), and sample with LoopOnce so the
  // final key is the true source end pose instead of LoopRepeat wrapping back to frame 0.
  const keyStep = clip.tracks[0]?.times?.[1] - clip.tracks[0]?.times?.[0]
  const leadIn = Number.isFinite(keyStep) && keyStep > 0 && keyStep < 0.1 ? keyStep : 0
  action.setLoop(THREE.LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()

  const worldQ = new THREE.Quaternion()
  const sourceRestWorld = new Map()
  const sourceRestHips = new THREE.Vector3()
  // t=0 is the source bind/T-pose lead-in frame; use it as the retarget rest reference.
  mixer.setTime(0)
  source.updateMatrixWorld(true)
  for (const [targetName, bone] of sourceBones) {
    sourceRestWorld.set(targetName, bone.getWorldQuaternion(new THREE.Quaternion()))
  }
  sourceBones.get('Hips').getWorldPosition(sourceRestHips)
  const heightScale = targetRestHipsY / Math.max(1e-6, sourceRestHips.y)

  // Inclusive endpoint sampling over [sourceStart, sourceEnd] (full clip or an explicit segment),
  // uniformly at the output rate. Trimming only, never time-scaling: the source span is played 1x.
  const sourceDuration = Number(clip.duration.toFixed(5))
  const segment = meta.segment ?? null
  if (segment && !(segment.end > segment.start && segment.start >= leadIn && segment.end <= clip.duration + 1e-5)) {
    throw new Error(`retarget: ${meta.id}: segment ${segment.start}-${segment.end} is outside the source clip (${clip.duration})`)
  }
  const segmentStart = segment ? segment.start : leadIn
  const segmentEnd = segment ? Math.min(clip.duration, segment.end) : clip.duration
  const rawPlaybackDuration = Math.max(1 / fps, segmentEnd - segmentStart)
  const duration = Number(rawPlaybackDuration.toFixed(5))
  const sourceStart = Number(segmentStart.toFixed(5))
  const sourceEnd = segment ? Number(segmentEnd.toFixed(5)) : null
  const frames = Math.max(2, Math.round(rawPlaybackDuration * fps) + 1)
  const times = []
  const tracks = Object.fromEntries(JOINT_ORDER.map(name => [name, []]))
  const hipsY = []
  const parentWorld = new Map()
  const localQ = new THREE.Quaternion()
  const invParent = new THREE.Quaternion()

  function sampleAt(time) {
    const t = Math.min(segmentEnd, Math.max(segmentStart, time))
    mixer.setTime(t)
    source.updateMatrixWorld(true)
    parentWorld.clear()
    // JOINT_ORDER is parent-before-child for the target chain.
    for (const targetName of JOINT_ORDER) {
      const bone = sourceBones.get(targetName)
      bone.getWorldQuaternion(worldQ)
      // deltaWorld = sourceWorld(t) * inverse(sourceWorld(rest)), applied to the target T-pose calibration.
      const delta = worldQ.clone().multiply(sourceRestWorld.get(targetName).clone().invert())
      const targetWorld = delta.multiply(targetCalibrationWorld.get(targetName))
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
    const time = rawPlaybackDuration * i / (frames - 1)
    times.push(Number(time.toFixed(5)))
    sampleAt(segmentStart + time)
  }
  mixer.stopAllAction()
  if (sourceBones.size === 0) throw new Error('retarget: empty skeleton mapping')

  const result = {
    format: 'san-phui-mocap-retarget@1',
    id: meta.id,
    label: meta.label,
    purpose: meta.purpose,
    role: meta.role,
    rig: meta.rig,
    source: path.basename(file),
    sourceUnit: 'cm',
    fps,
    playbackSpeed: 1,
    sourceStart,
    ...(sourceEnd !== null ? { sourceEnd } : {}),
    ...(meta.contactTime !== undefined ? { contactTime: meta.contactTime } : {}),
    sourceDuration,
    duration,
    frameCount: frames,
    heightScale: Number(heightScale.toFixed(6)),
    targetRig: 'PlayerRig field/keeper skeleton (19 bones)',
    mapping: SOURCE_BY_TARGET,
    times,
    tracks: Object.fromEntries(JOINT_ORDER.map(name => [name, tracks[name]])),
    hipsY,
    rootMotion: 'stripped (XZ gameplay-driven; vertical hips bob kept)',
  }
  validate(result)
  return result
}

/** Rejects non-finite values, non-unit quaternions, bad timing or missing horizontal stripping. */
function validate(result) {
  const n = result.frameCount
  if (result.times.length !== n || result.hipsY.length !== n) throw new Error(`${result.id}: sample count mismatch`)
  if (result.times[0] !== 0 || Math.abs(result.times[n - 1] - result.duration) > 1e-5) throw new Error(`${result.id}: times must span [0, duration]`)
  for (let i = 1; i < n; i++) if (!(result.times[i] > result.times[i - 1])) throw new Error(`${result.id}: times not strictly increasing`)
  const spanEnd = result.sourceEnd ?? result.sourceDuration
  if (!(result.sourceStart >= 0 && spanEnd <= result.sourceDuration + 2e-5 && spanEnd > result.sourceStart)) {
    throw new Error(`${result.id}: invalid source span ${result.sourceStart}-${spanEnd}`)
  }
  if (Math.abs(result.duration - (spanEnd - result.sourceStart)) > 2e-5) {
    throw new Error(`${result.id}: duration must equal the trimmed source span at 1x`)
  }
  if (result.contactTime !== undefined && !(Number.isFinite(result.contactTime) && result.contactTime > 0 && result.contactTime < result.duration)) {
    throw new Error(`${result.id}: contactTime must be a finite point inside the derived segment`)
  }
  // Inclusive endpoints: frameCount = round(duration * fps) + 1, so (frameCount - 1) / fps lands within half a frame.
  if (Math.abs((n - 1) / result.fps - result.duration) > 1 / result.fps + 1e-5) throw new Error(`${result.id}: frame count does not match duration/fps`)
  if ('x' in result || 'z' in result) throw new Error(`${result.id}: horizontal root arrays are not allowed`)
  for (const joint of JOINT_ORDER) {
    const values = result.tracks[joint]
    if (!values || values.length !== n * 4) throw new Error(`${result.id}: ${joint} quaternion sample count mismatch`)
    for (let i = 0; i < values.length; i += 4) {
      const [x, y, z, w] = [values[i], values[i + 1], values[i + 2], values[i + 3]]
      const length = Math.hypot(x, y, z, w)
      if (!values.slice(i, i + 4).every(Number.isFinite) || Math.abs(length - 1) > 1e-4) {
        throw new Error(`${result.id}: ${joint} frame ${i / 4} has a non-finite or non-unit quaternion (|q|=${length})`)
      }
    }
  }
  for (const y of result.hipsY) if (!Number.isFinite(y) || y <= 0) throw new Error(`${result.id}: invalid hips height ${y}`)
  // Endpoint continuity (LoopOnce sampling): no bind/T-pose snap on the first step and no rest wrap on
  // the last step; the end pose must be a real take pose distinct from the start.
  const quat = (joint, frame) => {
    const q = result.tracks[joint]
    return new THREE.Quaternion(q[frame * 4], q[frame * 4 + 1], q[frame * 4 + 2], q[frame * 4 + 3])
  }
  let maxStart = 0, maxEnd = 0, endVsStart = 0
  for (const joint of JOINT_ORDER) {
    maxStart = Math.max(maxStart, quat(joint, 0).angleTo(quat(joint, 1)))
    maxEnd = Math.max(maxEnd, quat(joint, n - 2).angleTo(quat(joint, n - 1)))
    endVsStart = Math.max(endVsStart, quat(joint, 0).angleTo(quat(joint, n - 1)))
  }
  if (!(maxStart < 0.45)) throw new Error(`${result.id}: first step jumps ${maxStart} rad (bind/T-pose snap?)`)
  if (!(maxEnd < 0.45)) throw new Error(`${result.id}: last step jumps ${maxEnd} rad (LoopRepeat wrap?)`)
  if (!(endVsStart > 0.15)) throw new Error(`${result.id}: end pose matches the start pose (${endVsStart} rad)`)
}

function writeTsClip(result, targetDir) {
  const { tracks, mapping, ...rest } = result
  const lines = [
    `// Generated by mocap-retarget.mjs from the licensed Anderson Rohr pack. Do not edit by hand.`,
    result.sourceEnd !== undefined
      ? `// Source: ${result.source} · ${result.fps} fps · ${result.frameCount} samples · 1x real-time (${result.duration} s playback; segment ${result.sourceStart}-${result.sourceEnd} s of ${result.sourceDuration} s source, no time scaling).`
      : `// Source: ${result.source} · ${result.fps} fps · ${result.frameCount} samples · 1x real-time (${result.duration} s playback; source ${result.sourceDuration} s, bind lead-in ${result.sourceStart} s trimmed).`,
    `// Regenerate: node mocap-retarget.mjs --pack D:\\mocap\\Rokoko_Default --out-dir ${path.relative(process.cwd(), path.resolve(targetDir)).replaceAll('\\', '/')} --fps ${result.fps}${onlyIds.length ? ` --only ${onlyIds.join(',')}` : ''}`,
    `import type { MocapClipData } from '../MocapTypes'`,
    ``,
    `const clip: MocapClipData = {`,
  ]
  for (const [key, value] of Object.entries(rest)) {
    if (key === 'mapping') continue
    lines.push(`  ${key}: ${JSON.stringify(value)},`)
  }
  lines.push('  mapping: {')
  for (const [joint, source] of Object.entries(mapping)) lines.push(`    ${joint}: ${JSON.stringify(source)},`)
  lines.push('  },')
  lines.push('  tracks: {')
  for (const joint of JOINT_ORDER) lines.push(`    ${joint}: [${tracks[joint].join(',')}],`)
  lines.push('  },')
  lines.push('}')
  lines.push('')
  lines.push('export default clip')
  lines.push('')
  fs.mkdirSync(targetDir, { recursive: true })
  const outFile = path.join(targetDir, `${result.id}.ts`)
  fs.writeFileSync(outFile, lines.join('\n'))
  return outFile
}

if (pack && outDir) {
  const written = []
  for (const preset of PRESET.filter(entry => !onlyIds.length || onlyIds.includes(entry.id))) {
    const file = path.join(pack, preset.file)
    if (!fs.existsSync(file)) throw new Error(`retarget: missing pack clip ${file}`)
    const result = retargetClip(file, preset)
    const outFile = writeTsClip(result, outDir)
    written.push({ id: result.id, out: outFile, source: result.source, duration: result.duration, fps, frames: result.frameCount })
  }
  console.log(JSON.stringify({ ok: true, pack, outDir, clips: written }))
} else {
  const meta = {
    id: path.basename(input).replace(/\.fbx$/i, ''),
    label: path.basename(input).replace(/\.fbx$/i, ''),
    purpose: 'dribble',
    role: 'field',
    rig: { team: 'home', number: 10 },
  }
  const result = retargetClip(input, meta)
  fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true })
  fs.writeFileSync(output, JSON.stringify(result))
  console.log(JSON.stringify({
    ok: true,
    out: output,
    source: result.source,
    duration: result.duration,
    fps,
    frames: result.frameCount,
    joints: JOINT_ORDER.length,
    heightScale: result.heightScale,
  }))
}
