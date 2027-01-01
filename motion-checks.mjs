// Focused deterministic checks for the Three.js motion layer:
// - AnimationAction.timeScale stride speed sync (phase continuity across stride clips)
// - AnimationUtils.makeClipAdditive additive lean/bank layer and its weight/fade/reset behaviour
// - Foot-slip proxy before/after speed sync, using the real player rig
// Run: node motion-checks.mjs
import { registerHooks } from 'node:module'
import assert from 'node:assert/strict'
import * as THREE from 'three'

registerHooks({
  resolve(id, ctx, next) {
    return next(id.startsWith('.') && !id.endsWith('.ts') && ctx.parentURL?.endsWith('.ts') ? id + '.ts' : id, ctx)
  },
})

// PlayerRig paints its face/shirt atlas into a canvas; the checks only need the geometry and skeleton.
globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) }

const { buildPlayer, disposeSkeletons } = await import('./src/game/entities/player/PlayerRig.ts')
const {
  createPlayerClips, createAdditiveClips, ACTION_DURATION, CONTACT_TIME, STRIKE_TIMING,
  STRIDE_SYNC, strideTimeScale, syncStrideTimeScale, additiveLeanWeight, clavicleMotion, upperArmTwistMotion, dampClavicleAngle, stepSpeed,
} = await import('./src/game/entities/player/PlayerAnimations.ts')
const { DEFAULT_PITCH, PLAYER_CONFIG, POWER_SHOT_THRESHOLD, STRIKE_CONTACT } = await import('./src/game/core/GameConfig.ts')
const { getFieldBounds } = await import('./src/game/core/FieldBounds.ts')
const defaultField = getFieldBounds(DEFAULT_PITCH)
const defaultPitch = {
  halfLength: defaultField.halfLength, halfWidth: defaultField.halfWidth,
  goalWidth: DEFAULT_PITCH.goalWidth, goalHeight: DEFAULT_PITCH.goalHeight, goalDepth: DEFAULT_PITCH.goalDepth,
}

const clips = createPlayerClips()
const additive = createAdditiveClips()
const metrics = {}
const claviclePair = (clip, phase, powerKick = false) => [
  clavicleMotion(clip, phase, 0, powerKick), clavicleMotion(clip, phase, 1, powerKick),
]
const twistPair = (clip, phase, powerKick = false) => [
  upperArmTwistMotion(clip, phase, 0, powerKick), upperArmTwistMotion(clip, phase, 1, powerKick),
]

function freshRig(team = 'home', number = 10) {
  return buildPlayer(team, number)
}
function soleOf(root, side = 'Left') {
  root.updateMatrixWorld(true)
  return new THREE.Vector3(0, -0.43, 0.045).applyMatrix4(root.getObjectByName(side + 'Shin').matrixWorld)
}
function quatOf(root, name) {
  root.updateMatrixWorld(true)
  return root.getObjectByName(name).quaternion.clone()
}
/** Angle between two possibly non-unit quaternions (Float32 tracks can be slightly off unit length). */
function quatDelta(a, b) {
  return a.clone().normalize().angleTo(b.clone().normalize())
}

// --- 1. Timing contract stays intact and the additive layer is not mixed into the gameplay clip map. ---
assert.deepEqual([ACTION_DURATION.kick, ACTION_DURATION.pass, ACTION_DURATION.tackle, ACTION_DURATION.fall, ACTION_DURATION.celebrate], [0.65, 0.5, 0.85, 1.3, 1.8])
assert.deepEqual(CONTACT_TIME, { kick: 0.25, pass: 0.19 })
assert.equal(STRIKE_TIMING.kick.contact, 0.25)
assert.equal(STRIKE_TIMING.pass.contact, 0.19)
assert.equal(clips.lean, undefined, 'additive clip does not join createPlayerClips')
assert.equal(typeof additive.lean, 'object')
for (const phase of Array.from({ length: 13 }, (_, i) => i / 12)) {
  const motion = claviclePair('run', phase)
  assert.ok(motion.every(Number.isFinite) && motion.every(value => Math.abs(value) <= 0.025), 'locomotion clavicle follow-through is finite and subtle')
}
assert.deepEqual(claviclePair('kick', 0), [0, 0], 'action shoulder motion resets at clip entry')
assert.deepEqual(claviclePair('kick', 1), [0, 0], 'action shoulder motion resets at clip exit')
assert.notDeepEqual(claviclePair('kick', 0.5), [0, 0], 'procedural kick has a controlled shoulder follow-through')
assert.deepEqual(claviclePair('idle', 0.5), [0, 0], 'idle shoulder motion stays neutral')
assert.deepEqual(claviclePair('kick', 0.5, true), [0, 0], 'mocap Power_Kick bypasses procedural shoulder offsets')
assert.deepEqual(twistPair('kick', 0.5, true), [0, 0], 'mocap Power_Kick bypasses render-only upper-arm twist')
for (const phase of Array.from({ length: 13 }, (_, i) => i / 12)) {
  const twist = twistPair('run', phase)
  assert.ok(twist.every(Number.isFinite) && twist.every(value => Math.abs(value) <= 0.035), 'locomotion twist stays finite and subtle')
}
assert.notDeepEqual(twistPair('kick', 0.5), [0, 0], 'procedural kick drives upper-arm twist')
assert.deepEqual(twistPair('kick', 0), [0, 0], 'upper-arm action twist resets at clip entry')
assert.deepEqual(twistPair('kick', 1), [0, 0], 'upper-arm action twist resets at clip exit')
const shoulderStep = dampClavicleAngle(0, clavicleMotion('kick', 0.5, 0), 1 / 60)
assert.ok(shoulderStep > 0 && shoulderStep < clavicleMotion('kick', 0.5, 0), 'action transition damps instead of snapping')
const twistStep = dampClavicleAngle(0, upperArmTwistMotion('kick', 0.5, 0), 1 / 60)
assert.ok(twistStep > 0 && twistStep < upperArmTwistMotion('kick', 0.5, 0), 'upper-arm twist transition damps instead of snapping')
assert.equal(dampClavicleAngle(shoulderStep, 0, 0), shoulderStep, 'paused pose is held exactly')
assert.ok(Math.abs(dampClavicleAngle(shoulderStep, 0, 0.05)) < shoulderStep, 'returning to idle relaxes shoulder pose')
assert.deepEqual([clavicleMotion('kick', 0.5, 0, true), upperArmTwistMotion('kick', 0.5, 0, true)], [0, 0], 'mocap Power_Kick clears render offsets immediately')
metrics.clavicleMotion = { runQuarter: claviclePair('run', 0.25), kickPeak: claviclePair('kick', 0.5) }
metrics.upperArmTwist = { runQuarter: twistPair('run', 0.25), kickPeak: twistPair('kick', 0.5), powerKickBypass: twistPair('kick', 0.5, true) }

// --- 2. Stride timeScale mapping: monotonic in speed, clamped, finite, and phase carried across clips. ---
assert.ok(STRIDE_SYNC.reference.walk < STRIDE_SYNC.reference.run && STRIDE_SYNC.reference.run < STRIDE_SYNC.reference.sprint)
for (const clip of ['walk', 'run', 'sprint']) {
  assert.equal(strideTimeScale(clip, 0), STRIDE_SYNC.min, `${clip} zero speed hits min clamp`)
  assert.equal(strideTimeScale(clip, -5), STRIDE_SYNC.min, `${clip} negative speed is safe`)
  assert.equal(strideTimeScale(clip, Number.NaN), STRIDE_SYNC.min, `${clip} NaN speed is safe`)
  assert.equal(strideTimeScale(clip, 1e6), STRIDE_SYNC.max, `${clip} huge speed hits max clamp`)
  let last = -Infinity
  for (let speed = 0; speed <= 12; speed += 0.25) {
    const value = strideTimeScale(clip, speed)
    assert.ok(Number.isFinite(value) && value >= STRIDE_SYNC.min && value <= STRIDE_SYNC.max, `${clip} scale in range`)
    assert.ok(value >= last - 1e-9, `${clip} scale is monotonic in speed`)
    last = value
  }
}
const representative = [['walk', 2.5], ['run', 6.4], ['sprint', 9.2]]
for (const [clip, speed] of representative) {
  const scale = strideTimeScale(clip, speed)
  assert.ok(Math.abs(scale - 1) <= 0.15, `${clip} at ${speed} m/s plays at natural 1x speed: ${scale}`)
}

// AnimationAction.timeScale actually changes mixer playback rate and pauses without drifting.
{
  const root = freshRig()
  const mixer = new THREE.AnimationMixer(root)
  const run = mixer.clipAction(clips.run)
  run.play()
  for (let i = 0; i < 120; i++) syncStrideTimeScale(run, 'run', 6.4, 1 / 60)
  const expected = strideTimeScale('run', 6.4)
  assert.ok(Math.abs(run.timeScale - expected) < 1e-3, `timeScale damps to target: ${run.timeScale} vs ${expected}`)
  const before = run.time
  mixer.update(0.2)
  assert.ok(Math.abs((run.time - before) - 0.2 * expected) < 1e-3, 'mixer advances the stride clip at the synced rate')
  const paused = run.timeScale
  syncStrideTimeScale(run, 'run', 9.2, 0)
  assert.equal(run.timeScale, paused, 'paused frames (dt 0) do not change timeScale')
  run.stop()
  mixer.stopAllAction()
  disposeSkeletons(root)
}

// Switching stride clips carries normalised phase, and a cross-fade keeps the first pose step smooth.
{
  const root = freshRig()
  const mixer = new THREE.AnimationMixer(root)
  const run = mixer.clipAction(clips.run)
  run.play()
  for (let i = 0; i < 60; i++) syncStrideTimeScale(run, 'run', 6.4, 1 / 60)
  mixer.update(0.17)
  const phase = run.time / clips.run.duration
  const previousPose = quatOf(root, 'LeftThigh')
  const sprint = mixer.clipAction(clips.sprint)
  sprint.reset()
  sprint.time = phase * clips.sprint.duration
  sprint.timeScale = strideTimeScale('sprint', 9.2)
  sprint.fadeIn(0.12).play()
  run.fadeOut(0.12)
  assert.ok(Math.abs(sprint.time / clips.sprint.duration - phase) < 1e-6, 'stride phase is continuous across clip switch')
  mixer.update(1 / 60)
  const nextPose = quatOf(root, 'LeftThigh')
  const stepAngle = previousPose.angleTo(nextPose)
  assert.ok(stepAngle < 0.35, `cross-fade first frame stays smooth: ${stepAngle.toFixed(3)} rad`)
  metrics.strideSwitchStepRad = +stepAngle.toFixed(4)
  mixer.stopAllAction()
  disposeSkeletons(root)
}

// --- 3. Real-rig stance foot speed and foot-slip proxy before/after speed sync. ---
function stanceSpeed(name) {
  const clip = clips[name]
  const root = freshRig()
  const mixer = new THREE.AnimationMixer(root)
  const action = mixer.clipAction(clip)
  action.play()
  const n = 240, dt = clip.duration / n
  let previous = null, total = 0, count = 0
  const sole = new THREE.Vector3()
  const shin = root.getObjectByName('LeftShin')
  for (let i = 0; i <= n; i++) {
    mixer.setTime(i * dt)
    root.updateMatrixWorld(true)
    sole.set(0, -0.43, 0.045).applyMatrix4(shin.matrixWorld)
    // The boot rolls from toe to heel on the shin bone; the mid-foot can sit a few cm up while
    // the toe/heel edge is still in stance, so sample contact within a 4.5 cm sole window.
    if (sole.y < 0.045) {
      if (previous !== null) {
        total += -(sole.z - previous) / dt
        count++
      }
      previous = sole.z
    } else previous = null
  }
  disposeSkeletons(root)
  return count ? total / count : 0
}
metrics.footSlip = {}
for (const [clip, speed] of representative) {
  const local = stanceSpeed(clip)
  assert.ok(local > 0.2, `${clip} stance foot moves backward locally: ${local}`)
  const fixed = Math.max(0, speed - local) / speed
  const synced = Math.max(0, speed - local * strideTimeScale(clip, speed)) / speed
  metrics.footSlip[clip] = { speed, localFootSpeed: +local.toFixed(3), slipFixed: +fixed.toFixed(3), slipSynced: +synced.toFixed(3), timeScale: +strideTimeScale(clip, speed).toFixed(3) }
  // Locomotion now intentionally plays at natural 1x (no time-scaling); the slip metric records
  // the short-rig trade-off instead of demanding acceleration that caused the jitter regression.
  assert.ok(Math.abs(synced - fixed) < 0.02, `${clip} stays at authored cadence: ${fixed.toFixed(3)} -> ${synced.toFixed(3)}`)
}

// --- 4. Additive clip: built by AnimationUtils.makeClipAdditive, deltas, cyclic, upper body only. ---
const leanClip = additive.lean
assert.equal(leanClip.blendMode, THREE.AdditiveAnimationBlendMode, 'makeClipAdditive marks the clip additive')
assert.ok(leanClip.duration > 0.5 && leanClip.duration < 1.5)
const leanNames = leanClip.tracks.map(track => track.name).sort()
assert.deepEqual(leanNames, ['Head.quaternion', 'LeftArm.quaternion', 'LeftForearm.quaternion', 'RightArm.quaternion', 'RightForearm.quaternion', 'Spine.quaternion'])
for (const name of leanNames) {
  assert.ok(!/Hips|Thigh|Shin/.test(name), 'additive layer leaves legs untouched')
  const track = leanClip.tracks.find(t => t.name === name)
  assert.equal(track.ValueTypeName, 'quaternion')
  const v = track.values, stride = track.getValueSize()
  const first = new THREE.Quaternion().fromArray(v, 0).normalize()
  const last = new THREE.Quaternion().fromArray(v, v.length - stride).normalize()
  assert.ok(first.angleTo(last) < 1e-4, `${name} loops seamlessly`)
}
const spineSource = leanClip.tracks.find(t => t.name === 'Spine.quaternion')
const spineKey0 = new THREE.Quaternion().fromArray(spineSource.values, 0)
const spineDeltaAngle = spineKey0.angleTo(new THREE.Quaternion())
// Neutral Spine is 0.07 rad and the lean pose adds ~0.06 rad: the stored delta must be the difference (~0.06), not the source pose (~0.13).
assert.ok(spineDeltaAngle > 0.04 && spineDeltaAngle < 0.095, `Spine delta is relative to the neutral reference: ${spineDeltaAngle}`)
metrics.leanSpineDeltaRad = +spineDeltaAngle.toFixed(4)

// --- 5. Additive action blending: adds lean, scales with weight, resets/fades cleanly, never touches legs. ---
assert.equal(mixerBlendMode(), THREE.AdditiveAnimationBlendMode)
function mixerBlendMode() {
  const root = freshRig()
  const mixer = new THREE.AnimationMixer(root)
  const action = mixer.clipAction(leanClip)
  const mode = action.blendMode
  mixer.stopAllAction()
  disposeSkeletons(root)
  return mode
}
function poseWithLean(weight) {
  const root = freshRig()
  const mixer = new THREE.AnimationMixer(root)
  const base = mixer.clipAction(clips.run)
  base.play()
  let lean = null
  if (weight !== null) {
    lean = mixer.clipAction(leanClip)
    lean.weight = weight
    lean.play()
  }
  mixer.update(0.2)
  const sample = {
    spine: quatOf(root, 'Spine'),
    head: quatOf(root, 'Head'),
    arm: quatOf(root, 'LeftArm'),
    shin: quatOf(root, 'LeftShin'),
    sole: soleOf(root).y,
  }
  mixer.stopAllAction()
  disposeSkeletons(root)
  return sample
}
const base = poseWithLean(null)
const half = poseWithLean(0.5)
const full = poseWithLean(1)
const baseToHalf = quatDelta(base.spine, half.spine)
const baseToFull = quatDelta(base.spine, full.spine)
assert.ok(baseToFull > 0.02, `additive lean changes the spine: ${baseToFull.toFixed(4)} rad`)
assert.ok(baseToHalf > 0 && baseToHalf < baseToFull - 0.005, `additive weight scales the lean: ${baseToHalf.toFixed(4)} vs ${baseToFull.toFixed(4)}`)
assert.ok(quatDelta(base.head, full.head) > 0.005, 'additive layer counter-rotates the head')
assert.ok(quatDelta(base.arm, full.arm) > 0.005, 'additive layer shifts the arms')
assert.ok(quatDelta(base.shin, full.shin) < 1e-6, 'additive layer does not change the shin')
assert.ok(Math.abs(base.sole - full.sole) < 1e-6, 'additive layer does not lift or sink the feet')
metrics.additiveLeanRad = { half: +baseToHalf.toFixed(4), full: +baseToFull.toFixed(4) }

// Fade in, fade out, reset and re-enter. Weight is driven by speed through additiveLeanWeight.
assert.equal(additiveLeanWeight(0), 0)
assert.equal(additiveLeanWeight(-3), 0)
assert.equal(additiveLeanWeight(Number.NaN), 0)
assert.equal(additiveLeanWeight(100), 1)
assert.ok(additiveLeanWeight(6.4) > additiveLeanWeight(2.5))
{
  const root = freshRig()
  const mixer = new THREE.AnimationMixer(root)
  const baseAction = mixer.clipAction(clips.run)
  baseAction.play()
  const lean = mixer.clipAction(leanClip)
  lean.weight = 0.8
  lean.play()
  lean.fadeIn(0.1)
  mixer.update(0.05)
  const mid = lean.getEffectiveWeight()
  assert.ok(mid > 0.05 && mid < 0.75, `fadeIn ramps weight: ${mid}`)
  mixer.update(0.1)
  const settled = lean.getEffectiveWeight()
  assert.ok(Math.abs(settled - 0.8) < 1e-3, `fadeIn settles at weight: ${settled}`)
  lean.fadeOut(0.1)
  mixer.update(0.05)
  const fadingOut = lean.getEffectiveWeight()
  assert.ok(fadingOut > 0 && fadingOut < settled, `fadeOut ramps down: ${fadingOut}`)
  mixer.update(0.1)
  assert.equal(lean.getEffectiveWeight(), 0, 'fadeOut reaches zero')
  assert.equal(lean.enabled, false)
  // Re-entering stride must reset the additive action and fade in again.
  lean.reset()
  lean.weight = 0.8
  lean.time = 0
  lean.play()
  lean.fadeIn(0.1)
  mixer.update(0.15)
  assert.ok(lean.enabled && Math.abs(lean.getEffectiveWeight() - 0.8) < 1e-3, 'reset + fadeIn re-enables additive layer')
  // Removing it restores the pure base pose (no residual additive).
  const residualRoot = freshRig()
  const residualMixer = new THREE.AnimationMixer(residualRoot)
  const residualBase = residualMixer.clipAction(clips.run)
  residualBase.play()
  residualMixer.update(0.2)
  const afterRemoval = quatOf(residualRoot, 'Spine')
  assert.ok(quatDelta(afterRemoval, base.spine) < 1e-6, 'base pose has no additive residue')
  mixer.stopAllAction()
  residualMixer.stopAllAction()
  disposeSkeletons(root)
  disposeSkeletons(residualRoot)
}

// --- 6. Bot visual speed measurement used by FieldBot. ---
assert.equal(stepSpeed({ x: 0, z: 0 }, { x: 0, z: 0 }, 1 / 60), 0)
assert.equal(stepSpeed({ x: 0, z: 0 }, { x: 0.1, z: 0 }, 1 / 60) > 5.9 && stepSpeed({ x: 0, z: 0 }, { x: 0.1, z: 0 }, 1 / 60) < 6.1, true)
assert.equal(stepSpeed({ x: 0, z: 0 }, { x: 2, z: 0 }, 1 / 60), 0, 'teleport/reset placement is ignored')
assert.equal(stepSpeed({ x: 0, z: 0 }, { x: 0.2, z: 0 }, Number.NaN), 0)
assert.equal(stepSpeed({ x: 0, z: 0 }, { x: 0.25, z: 0 }, 1 / 60), 12, 'visual speed is capped')

// --- 7. Goal impact camera keeps the goal-side keeper out of the ball/net sightline. ---
{
  const { GoalCamera } = await import('./src/game/camera/GoalCamera.ts')
  const camera = new GoalCamera()
  const pitch = defaultPitch
  const keeperX = pitch.halfLength - 1
  const impactScene = (side, keeperZ, impactZ, elapsed) => ({
    elapsed, duration: 2.8, goalSide: side, pitch,
    keepers: [
      { team: 1, x: -keeperX, z: side === -1 ? keeperZ : 0 },
      { team: -1, x: keeperX, z: side === 1 ? keeperZ : 0 },
    ],
    ballPosition: { x: side * (pitch.halfLength + 0.35), y: 0.8, z: impactZ },
    netImpact: { y: 0.85, z: impactZ, speed: 18, delay: 0.05 },
  })
  // Horizontal distance from the keeper to the camera -> impact sightline, when the keeper lies on it.
  const sightlineClearance = (pose, keeper) => {
    const dx = pose.target.x - pose.position.x
    const dz = pose.target.z - pose.position.z
    const lengthSq = dx * dx + dz * dz
    if (lengthSq < 1e-9) return 0
    const u = ((keeper.x - pose.position.x) * dx + (keeper.z - pose.position.z) * dz) / lengthSq
    if (u <= 0 || u >= 1) return Infinity
    const px = pose.position.x + dx * u
    const pz = pose.position.z + dz * u
    return Math.hypot(keeper.x - px, keeper.z - pz)
  }
  let cases = 0
  let minClearance = Infinity
  let minPitchMargin = Infinity
  for (const side of [1, -1]) {
    for (const keeperZ of [-1.6, -0.8, 0, 0.55, 1.4]) {
      for (const impactZ of [-1.8, -1.2, 0, 0.5, 1.4, 1.9]) {
        for (const elapsed of [0, 0.2, 0.4, 0.6, 0.79]) {
          const pose = camera.sample(impactScene(side, keeperZ, impactZ, elapsed))
          assert.ok(pose.active && pose.phase === 'impact', `impact pose at ${elapsed}`)
          const pitchMargin = pitch.halfLength - side * pose.position.x
          minPitchMargin = Math.min(minPitchMargin, pitchMargin)
          assert.ok(pitchMargin >= 1.0, `impact camera stays on the pitch side of the goal line (${pitchMargin.toFixed(2)} m)`)
          assert.ok(Math.abs(pose.position.x) <= pitch.halfLength - 0.8, `impact camera x inside bounds (${pose.position.x})`)
          assert.ok(Math.abs(pose.position.z) <= pitch.halfWidth - 0.88, `impact camera z inside bounds (${pose.position.z})`)
          const keeper = { x: side * keeperX, z: keeperZ }
          const clearance = sightlineClearance(pose, keeper)
          if (Number.isFinite(clearance)) {
            minClearance = Math.min(minClearance, clearance)
            assert.ok(clearance >= 0.8, `keeper clear of sightline at side ${side} keeperZ ${keeperZ} impactZ ${impactZ} t ${elapsed}: ${clearance.toFixed(3)} m`)
          }
          cases++
        }
      }
    }
  }
  // Mirrored goals share the same z framing for symmetric scenes.
  const plus = camera.sample(impactScene(1, 1.4, 1.4, 0.3))
  const minus = camera.sample(impactScene(-1, 1.4, 1.4, 0.3))
  assert.ok(Math.abs(plus.position.x + minus.position.x) < 1e-6, 'impact camera mirrors in x')
  assert.ok(Math.abs(plus.position.z - minus.position.z) < 1e-6, 'impact camera keeps z when mirrored')
  metrics.goalImpact = { cases, minKeeperClearance: +minClearance.toFixed(3), minPitchMargin: +minPitchMargin.toFixed(3) }
}

// --- 8. Goal net geometry and pocket/ripple deformation (R2-01 / R2-02, pure TS module). ---
{
  const { buildNetMesh, deformNetMesh, resetNetMesh, NET_MOTION } = await import('./src/game/scene/netMotion.ts')
  const halfLength = defaultField.halfLength
  const full = { width: 4.4, height: 2.1, depth: 1.5 }
  const small = { width: 1.6, height: 1.2, depth: 0.9 }

  const checkMesh = (label, size) => {
    const mesh = buildNetMesh(size.width, size.height, size.depth)
    const vertexCount = mesh.base.length / 3
    const backTop = size.height * 0.9
    const half = size.width / 2
    assert.ok(vertexCount > 0 && mesh.base.length % 3 === 0, `${label}: position buffer size`)
    assert.ok(mesh.base.every(Number.isFinite), `${label}: finite rest positions`)
    assert.ok(mesh.zPlane.length === mesh.backVertexCount && mesh.yPlane.length === mesh.backVertexCount && mesh.weight.length === mesh.backVertexCount, `${label}: back-panel metadata length`)
    assert.ok(mesh.zPlane.every(Number.isFinite) && mesh.yPlane.every(Number.isFinite) && mesh.weight.every(Number.isFinite), `${label}: finite back-panel metadata`)
    assert.ok(mesh.backVertexCount > 0 && mesh.backVertexCount < vertexCount, `${label}: back panel is a proper leading subset`)
    assert.ok(mesh.indices.length > 0 && mesh.indices.length % 3 === 0, `${label}: triangle index count`)
    assert.equal(mesh.triangleCount, mesh.indices.length / 3, `${label}: reported triangle count`)
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const a = mesh.indices[i], b = mesh.indices[i + 1], c = mesh.indices[i + 2]
      for (const idx of [a, b, c]) assert.ok(Number.isInteger(idx) && idx >= 0 && idx < vertexCount, `${label}: index in range`)
      assert.ok(a !== b && b !== c && a !== c, `${label}: triangle has distinct vertices`)
    }
    for (let i = 0; i < mesh.backVertexCount; i++) {
      assert.ok(Math.abs(mesh.base[i * 3] - size.depth) < 1e-5, `${label}: back vertex sits on the back plane`)
      assert.ok(Math.abs(mesh.zPlane[i]) <= half + 0.03, `${label}: back z inside panel`)
      assert.ok(mesh.yPlane[i] >= -0.03 && mesh.yPlane[i] <= backTop + 0.03, `${label}: back y inside panel`)
      assert.ok(mesh.weight[i] >= 0 && mesh.weight[i] <= 1, `${label}: weight in [0, 1]`)
    }
    let pinned = 0, free = 0, maxWeight = 0
    for (let i = 0; i < mesh.backVertexCount; i++) {
      const w = mesh.weight[i]
      maxWeight = Math.max(maxWeight, w)
      if (w === 0) pinned++
      if (w > 0) free++
      const onEdge = Math.abs(mesh.zPlane[i]) >= half - 1e-9 || Math.abs(mesh.yPlane[i]) <= 1e-9 || Math.abs(mesh.yPlane[i] - backTop) <= 1e-9
      if (onEdge) assert.equal(w, 0, `${label}: frame edge vertex is pinned (z ${mesh.zPlane[i]}, y ${mesh.yPlane[i]})`)
    }
    assert.ok(pinned > 0, `${label}: pinned edge vertices exist`)
    assert.ok(free > 0, `${label}: free interior vertices exist`)
    assert.ok(Math.abs(maxWeight - 1) < 1e-6, `${label}: interior reaches full weight`)
    return { mesh, vertexCount, pinned, free }
  }
  const fullNet = checkMesh('full goal', full)
  const smallNet = checkMesh('1v1 goal', small)
  assert.ok(fullNet.mesh.triangleCount >= 1800 && fullNet.mesh.triangleCount <= 2600, `full goal triangle range (${fullNet.mesh.triangleCount})`)
  assert.ok(fullNet.mesh.backVertexCount >= 1500, `full goal back panel size (${fullNet.mesh.backVertexCount})`)
  assert.ok(smallNet.mesh.triangleCount >= 450 && smallNet.mesh.triangleCount <= 800, `1v1 goal triangle range (${smallNet.mesh.triangleCount})`)
  assert.ok(smallNet.mesh.backVertexCount >= 300, `1v1 goal back panel size (${smallNet.mesh.backVertexCount})`)
  assert.ok(smallNet.mesh.triangleCount < fullNet.mesh.triangleCount && smallNet.mesh.backVertexCount < fullNet.mesh.backVertexCount, '1v1 net is smaller than the full goal net')

  const baseInput = (over = {}) => ({
    elapsed: 0.4, side: 1, halfLength, goalDepth: full.depth, halfGoal: full.width / 2, backTop: full.height * 0.9,
    ball: { x: halfLength - 2, y: 0.4, z: 0 }, impact: null, ...over,
  })
  const run = (mesh, input) => {
    const positions = new Float32Array(mesh.base)
    deformNetMesh(mesh, positions, input)
    return positions
  }
  const diffStats = (mesh, positions) => {
    let maxX = 0, minX = 0, maxY = 0, maxZ = 0, moved = 0
    for (let i = 0; i < mesh.backVertexCount; i++) {
      const dx = positions[i * 3] - mesh.base[i * 3]
      const dy = positions[i * 3 + 1] - mesh.base[i * 3 + 1]
      const dz = positions[i * 3 + 2] - mesh.base[i * 3 + 2]
      maxX = Math.max(maxX, dx); minX = Math.min(minX, dx)
      maxY = Math.max(maxY, Math.abs(dy)); maxZ = Math.max(maxZ, Math.abs(dz))
      if (Math.abs(dx) > 1e-9 || Math.abs(dy) > 1e-9 || Math.abs(dz) > 1e-9) moved++
    }
    return { maxX, minX, maxY, maxZ, moved }
  }

  // Zero impact: ball before the back plane and no ripple leaves every vertex exactly at rest.
  const rest = run(fullNet.mesh, baseInput())
  assert.ok(rest.every((v, i) => v === fullNet.mesh.base[i]), 'net rests before the ball reaches the back plane')

  // Pocket: a ball past the back plane bulges the back net around it and stays finite.
  const pocketInput = baseInput({ ball: { x: halfLength + full.depth + 0.3, y: 0.85, z: 1.4 } })
  const pocketPositions = run(fullNet.mesh, pocketInput)
  assert.ok(pocketPositions.every(Number.isFinite), 'pocket positions stay finite')
  const pocket = diffStats(fullNet.mesh, pocketPositions)
  assert.ok(pocket.maxX > 0.05, `ball past the back plane bulges the pocket outward (${pocket.maxX.toFixed(3)} m)`)
  let near = -1, nearDist = Infinity
  for (let i = 0; i < fullNet.mesh.backVertexCount; i++) {
    if (fullNet.mesh.weight[i] <= 0.5) continue
    const d = Math.hypot(fullNet.mesh.zPlane[i] - 1.4, fullNet.mesh.yPlane[i] - 0.85)
    if (d < nearDist) { nearDist = d; near = i }
  }
  assert.ok(near >= 0 && nearDist < 0.3, 'found a free back vertex near the ball')
  const nearDx = pocketPositions[near * 3] - fullNet.mesh.base[near * 3]
  assert.ok(nearDx > 0.1, `pocket near the ball pushes outward (${nearDx.toFixed(3)} m)`)
  // Pinned edge vertices stay fixed even under the strongest pocket/ripple.
  for (let i = 0; i < fullNet.mesh.backVertexCount; i++) {
    if (fullNet.mesh.weight[i] !== 0) continue
    const k = i * 3
    assert.ok(pocketPositions[k] === fullNet.mesh.base[k] && pocketPositions[k + 1] === fullNet.mesh.base[k + 1] && pocketPositions[k + 2] === fullNet.mesh.base[k + 2], 'pinned edge vertices stay fixed')
  }
  // Side mirror: the same pocket works for the -X goal.
  const mirrored = run(fullNet.mesh, baseInput({ side: -1, ball: { x: -(halfLength + full.depth + 0.3), y: 0.85, z: 1.4 } }))
  assert.ok(diffStats(fullNet.mesh, mirrored).maxX > 0.05, 'mirrored -X goal bulges the pocket')
  // 1v1 small goal pocket too.
  const smallPocket = run(smallNet.mesh, baseInput({
    goalDepth: small.depth, halfGoal: small.width / 2, backTop: small.height * 0.9,
    ball: { x: halfLength + small.depth + 0.2, y: 0.5, z: 0.3 },
  }))
  assert.ok(smallPocket.every(Number.isFinite), '1v1 pocket positions stay finite')
  assert.ok(diffStats(smallNet.mesh, smallPocket).maxX > 0.03, '1v1 small goal net bulges')

  // Ripple: wave travels across the panel with in-plane sway and evolves over time.
  const rippleImpact = { y: 0.9, z: 0, speed: 18, delay: 0.05 }
  const rippleBase = baseInput({ impact: rippleImpact, ball: { x: halfLength - 2, y: 0.4, z: 0 } })
  const beforeDelay = run(fullNet.mesh, { ...rippleBase, elapsed: 0.03 })
  assert.ok(beforeDelay.every((v, i) => v === fullNet.mesh.base[i]), 'ripple does not start before the impact delay')
  const rippleA = run(fullNet.mesh, { ...rippleBase, elapsed: 0.22 })
  const rippleStats = diffStats(fullNet.mesh, rippleA)
  assert.ok(rippleStats.maxX > 0.01, `impact area ripples along the net normal (${rippleStats.maxX.toFixed(3)} m)`)
  assert.ok(rippleStats.maxY > 0.002 && rippleStats.maxZ > 0.002, `ripple sways in-plane (y ${rippleStats.maxY.toFixed(3)}, z ${rippleStats.maxZ.toFixed(3)})`)
  const zeroSpeed = run(fullNet.mesh, { ...rippleBase, elapsed: 0.22, impact: { ...rippleImpact, speed: 0 } })
  assert.ok(zeroSpeed.every((v, i) => v === fullNet.mesh.base[i]), 'zero impact speed leaves the net at rest')
  const noImpact = run(fullNet.mesh, { ...rippleBase, elapsed: 0.22, impact: null })
  assert.ok(noImpact.every((v, i) => v === fullNet.mesh.base[i]), 'missing impact leaves the net at rest')
  const rippleB = run(fullNet.mesh, { ...rippleBase, elapsed: 0.32 })
  let phaseDiff = 0
  for (let i = 0; i < rippleA.length; i++) phaseDiff = Math.max(phaseDiff, Math.abs(rippleA[i] - rippleB[i]))
  assert.ok(phaseDiff > 0.01, `ripple phase advances over time (${phaseDiff.toFixed(3)} m)`)
  assert.ok(rippleB.every(Number.isFinite), 'ripple stays finite')

  // Clamp: extreme impact speed and pocket stay within the configured excursion limits.
  const extreme = run(fullNet.mesh, baseInput({
    elapsed: 0.14, ball: { x: halfLength + full.depth + 5, y: 0.9, z: 0 },
    impact: { y: 0.9, z: 0, speed: 500, delay: 0 },
  }))
  const extremeStats = diffStats(fullNet.mesh, extreme)
  assert.ok(extreme.every(Number.isFinite), 'extreme deformation stays finite')
  assert.ok(extremeStats.maxX <= NET_MOTION.maxOutward + 1e-6, `outward excursion clamped (${extremeStats.maxX.toFixed(3)} <= ${NET_MOTION.maxOutward})`)
  assert.ok(extremeStats.minX >= -NET_MOTION.maxInward - 1e-6, `inward excursion clamped (${extremeStats.minX.toFixed(3)} >= -${NET_MOTION.maxInward})`)
  const planeLimit = NET_MOTION.maxRipple * NET_MOTION.planeRatio + 1e-6
  assert.ok(extremeStats.maxY <= planeLimit && extremeStats.maxZ <= planeLimit, `in-plane sway clamped (y ${extremeStats.maxY.toFixed(3)}, z ${extremeStats.maxZ.toFixed(3)} <= ${planeLimit.toFixed(3)})`)

  // Reset restores every back vertex exactly to rest.
  resetNetMesh(fullNet.mesh, pocketPositions)
  assert.ok(pocketPositions.every((v, i) => v === fullNet.mesh.base[i]), 'reset restores every back vertex exactly')
  const mixed = run(fullNet.mesh, { ...rippleBase, elapsed: 0.22, ball: { x: halfLength + full.depth + 0.3, y: 0.85, z: 1.4 } })
  assert.ok(diffStats(fullNet.mesh, mixed).maxX > 0.1, 'combined pocket and ripple deform the net')
  resetNetMesh(fullNet.mesh, mixed)
  assert.ok(mixed.every((v, i) => v === fullNet.mesh.base[i]), 'reset clears combined pocket and ripple')

  metrics.netMotion = {
    full: { vertices: fullNet.vertexCount, triangles: fullNet.mesh.triangleCount, backVertexCount: fullNet.mesh.backVertexCount, pinned: fullNet.pinned, free: fullNet.free },
    small: { vertices: smallNet.vertexCount, triangles: smallNet.mesh.triangleCount, backVertexCount: smallNet.mesh.backVertexCount, pinned: smallNet.pinned, free: smallNet.free },
    pocketPeak: +pocket.maxX.toFixed(3),
    ripple: { normal: +rippleStats.maxX.toFixed(3), swayY: +rippleStats.maxY.toFixed(3), swayZ: +rippleStats.maxZ.toFixed(3), phaseDiff: +phaseDiff.toFixed(3) },
    clamp: { maxX: +extremeStats.maxX.toFixed(3), minX: +extremeStats.minX.toFixed(3), maxY: +extremeStats.maxY.toFixed(3), maxZ: +extremeStats.maxZ.toFixed(3) },
    resetExact: true,
  }
}

// --- 8. Derived Phase 2-4 mocap clips: content, 1x duration, unit quaternions, stripped root XZ. ---
{
  const { MOCAP_CLIPS, MOCAP_CLIP_BY_ID, createMocapClips } = await import('./src/game/entities/player/mocap/MocapClips.ts')
  const { MOCAP_JOINTS } = await import('./src/game/entities/player/mocap/MocapTypes.ts')
  const expected = {
    Dribble_01: { role: 'field', rig: ['home', 10], source: '01_Dribble_01.fbx', duration: 5.93333 },
    Side_Foot_Kick: { role: 'field', rig: ['home', 10], source: '08_Side_Foot_Kick.fbx', duration: 4.51667 },
    Power_Kick: { role: 'field', rig: ['home', 10], source: '09_Power_Kick.fbx', duration: 4.45 },
    // Derived charged-shot segment: source 2.05 -> 2.70 s, 0.65 s at 1x (no time scaling), 21 samples.
    Power_Kick_Shot: { role: 'field', rig: ['home', 10], source: '09_Power_Kick.fbx', duration: 4.45, segment: { start: 2.05, end: 2.7, playback: 0.65 } },
    Side_Foot_Pass: { role: 'field', rig: ['home', 10], source: '08_Side_Foot_Kick.fbx', duration: 4.51667, segment: { start: 1.427, end: 1.927, playback: 0.5 } },
    First_Touch: { role: 'field', rig: ['home', 10], source: '01_Dribble_01.fbx', duration: 5.93333, segment: { start: 0.4, end: 0.9, playback: 0.5 } },
    Live_Dribble: { role: 'field', rig: ['home', 10], source: '01_Dribble_01.fbx', duration: 5.93333, segment: { start: 2.7, end: 3.43333, playback: 0.73333 } },
    Goalkeeper_Save_01: { role: 'goalkeeper', rig: ['goalkeeper', 1], source: '15_Goalkeeper_Save_01.fbx', duration: 7.18333 },
    Goalkeeper_Save_02: { role: 'goalkeeper', rig: ['goalkeeper', 1], source: '16_Goalkeeper_Save_02.fbx', duration: 4.38333 },
    Goalkeeper_Save_03: { role: 'goalkeeper', rig: ['goalkeeper', 1], source: '17_Goalkeeper_Save_03.fbx', duration: 8.91667 },
  }
  assert.deepEqual(MOCAP_CLIPS.map(clip => clip.id).sort(), Object.keys(expected).sort(), 'all existing and live Phase 2-4 mocap clips are present')
  const built = createMocapClips()
  const summary = {}
  for (const [id, meta] of Object.entries(expected)) {
    const data = MOCAP_CLIP_BY_ID[id]
    assert.equal(data.role, meta.role, `${id} role`)
    assert.deepEqual([data.rig.team, data.rig.number], meta.rig, `${id} rig preset`)
    assert.equal(data.source, meta.source, `${id} source file`)
    assert.equal(data.playbackSpeed, 1, `${id} playback speed contract is 1x`)
    assert.equal(data.fps, 30, `${id} sample rate`)
    assert.equal(data.sourceDuration, meta.duration, `${id} matches the audited full FBX source duration`)
    if (meta.segment) {
      // Derived segment: a trimmed source range played at 1x; the full source duration stays recorded.
      assert.equal(data.sourceStart, meta.segment.start, `${id} segment source start`)
      assert.equal(data.sourceEnd, meta.segment.end, `${id} segment source end`)
      assert.equal(data.duration, meta.segment.playback, `${id} segment playback duration`)
      assert.ok(Math.abs(data.duration - (data.sourceEnd - data.sourceStart)) <= 2e-5, `${id} segment duration is the trimmed source span at 1x (no time scaling)`)
      assert.ok(data.duration < data.sourceDuration, `${id} segment is shorter than the full source clip`)
      if (id === 'Side_Foot_Pass') {
        assert.equal(data.contactTime, STRIKE_CONTACT.pass, 'side-foot pass contact metadata matches gameplay')
        assert.equal(data.sourceStart + data.contactTime, 1.617, 'inspected toe-tip strike apex at 1.617 s aligns to 0.19 s clip time')
        assert.equal(data.duration, ACTION_DURATION.pass, 'side-foot pass segment matches action length')
      }
    } else {
      // Source FBX clips have a 1-frame bind/T-pose lead-in at t=0; trim it while keeping 1x speed.
      assert.ok(Math.abs(data.sourceStart - 1 / 60) < 1e-4, `${id} trims one 60fps bind lead-in frame`)
      assert.equal(data.sourceEnd, undefined, `${id} full clip has no segment end`)
      assert.ok(Math.abs(data.duration - (data.sourceDuration - data.sourceStart)) <= 2e-5, `${id} playback duration is the trimmed source span at 1x`)
      assert.ok(data.duration < data.sourceDuration, `${id} trims only the bind lead-in`)
    }
    // Inclusive endpoints: frameCount - 1 covers the playback duration at the sample rate (within half a frame).
    assert.ok(Math.abs((data.frameCount - 1) - data.duration * data.fps) <= 0.51, `${id} inclusive endpoint frame count matches duration*fps`)
    assert.ok(Math.abs((data.frameCount - 1) / data.fps - data.duration) <= 1 / data.fps + 1e-6, `${id} frameCount/fps matches the 1x duration`)
    assert.equal(data.times.length, data.frameCount, `${id} times length`)
    assert.equal(data.times[0], 0, `${id} starts at 0`)
    assert.equal(data.times[data.times.length - 1], data.duration, `${id} ends at duration`)
    for (let i = 1; i < data.times.length; i++) {
      const step = data.times[i] - data.times[i - 1]
      assert.ok(step > 0 && Math.abs(step - data.duration / (data.frameCount - 1)) < 1e-4, `${id} uniform source-time samples`)
    }
    // 11 joints, finite unit quaternions, vertical hips only (horizontal root travel stripped).
    assert.deepEqual(Object.keys(data.tracks).sort(), [...MOCAP_JOINTS].sort(), `${id} has all 11 joints`)
    for (const joint of MOCAP_JOINTS) {
      const q = data.tracks[joint]
      assert.equal(q.length, data.frameCount * 4, `${id} ${joint} quaternion count`)
      for (let i = 0; i < q.length; i += 4) {
        assert.ok(q.slice(i, i + 4).every(Number.isFinite), `${id} ${joint} frame ${i / 4} is finite`)
        const length = Math.hypot(q[i], q[i + 1], q[i + 2], q[i + 3])
        assert.ok(Math.abs(length - 1) < 1e-4, `${id} ${joint} frame ${i / 4} is unit length (${length})`)
      }
    }
    // Endpoint continuity: no bind/T-pose snap at the start and no LoopRepeat wrap to rest at the end.
    {
      const at = (joint, i) => {
        const q = data.tracks[joint]
        return new THREE.Quaternion(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3])
      }
      let maxStart = 0, maxEnd = 0, endVsStart = 0
      for (const joint of MOCAP_JOINTS) {
        maxStart = Math.max(maxStart, at(joint, 0).angleTo(at(joint, 1)))
        maxEnd = Math.max(maxEnd, at(joint, data.frameCount - 2).angleTo(at(joint, data.frameCount - 1)))
        endVsStart = Math.max(endVsStart, at(joint, 0).angleTo(at(joint, data.frameCount - 1)))
      }
      assert.ok(maxStart < 0.45, `${id} starts on the take pose without a bind/T-pose snap (${(maxStart * 180 / Math.PI).toFixed(1)} deg)`)
      assert.ok(maxEnd < 0.45, `${id} ends on the true source end pose without a wrapped rest snap (${(maxEnd * 180 / Math.PI).toFixed(1)} deg)`)
      assert.ok(endVsStart > 0.15, `${id} end pose differs from the start pose (${(endVsStart * 180 / Math.PI).toFixed(1)} deg)`)
      if (id === 'Live_Dribble') {
        let seam = 0
        for (const joint of MOCAP_JOINTS) seam = Math.max(seam, at(joint, 0).angleTo(at(joint, data.frameCount - 1)))
        assert.ok(seam < 0.5, `Live_Dribble loop seam stays under 0.5 rad (${seam.toFixed(3)})`)
      }
    }
    assert.equal(data.hipsY.length, data.frameCount, `${id} hipsY count`)
    assert.ok(data.hipsY.every(y => Number.isFinite(y) && y > 0.2 && y < 1.4), `${id} hips height is finite and in rig range`)
    assert.ok(Math.max(...data.hipsY) - Math.min(...data.hipsY) > (id === 'Live_Dribble' ? 0 : 0.02), `${id} keeps vertical hips motion`)
    assert.equal('x' in data || 'z' in data, false, `${id} has no horizontal root arrays`)
    // Runtime AnimationClip built from the data.
    const clip = built[id]
    assert.equal(clip.duration, data.duration, `${id} AnimationClip duration is the derived duration`)
    const span = (data.sourceEnd ?? data.sourceDuration) - data.sourceStart
    assert.ok(Math.abs(clip.duration - span) <= 2e-5, `${id} AnimationClip keeps 1x playback speed (trimmed span only)`)
    assert.equal(clip.tracks.filter(t => t.name.endsWith('.quaternion')).length, 11, `${id} AnimationClip has 11 quaternion tracks`)
    for (const track of clip.tracks) {
      assert.ok(track.values.every(Number.isFinite), `${id} ${track.name} values are finite`)
      assert.equal(track.times.length, data.frameCount, `${id} ${track.name} key count`)
      assert.equal(track.times[0], 0, `${id} ${track.name} first key is 0`)
      assert.ok(Math.abs(track.times[track.times.length - 1] - data.duration) < 1e-5, `${id} ${track.name} last key is at duration`)
    }
    assert.deepEqual(clip.tracks.filter(t => t.name.endsWith('.position')).map(t => t.name), ['Hips.position'], `${id} only Hips position track`)
    const pos = clip.tracks.find(t => t.name === 'Hips.position')
    for (let i = 0; i < pos.values.length; i += 3) {
      assert.equal(pos.values[i], 0, `${id} Hips X stripped`)
      assert.equal(pos.values[i + 2], 0, `${id} Hips Z stripped`)
      assert.ok(pos.values[i + 1] > 0.2 && pos.values[i + 1] < 1.4, `${id} Hips Y kept`)
    }
    summary[id] = { duration: clip.duration, sourceStart: data.sourceStart, frames: data.frameCount, fps: data.fps, tracks: clip.tracks.length }
  }
  {
    const live = await import('./src/game/entities/player/mocap/LiveBallClips.ts')
    assert.equal(live.validLivePass(MOCAP_CLIP_BY_ID.Side_Foot_Pass), true)
    assert.equal(live.shouldUseLivePass(true, 'pass'), true)
    assert.equal(live.shouldUseLivePass(false, 'pass'), false, 'set pieces keep procedural fallback')
    assert.equal(live.shouldUseLivePass(true, 'kick'), false)
    assert.equal(live.shouldUseLiveDribble(true, 1.8, false), true)
    assert.equal(live.shouldUseLiveDribble(false, 1.8, false), false)
    assert.equal(live.shouldUseLiveDribble(true, 0, false), false, 'idle does not select dribble cycle')
    assert.equal(live.shouldUseLiveDribble(true, PLAYER_CONFIG.walkSpeed, false), true, 'sustained normal carry speed selects live dribble')
    assert.equal(live.shouldUseLiveDribble(true, PLAYER_CONFIG.sprintSpeed, false), false, 'sprint stays on procedural locomotion')
    assert.equal(live.shouldUseLiveDribble(true, PLAYER_CONFIG.walkSpeed, true), false, 'actions have priority over dribble')
    assert.equal(live.shouldUseLiveDribble(true, 1.8, true), false, 'actions have priority over dribble')
    assert.ok(MOCAP_CLIP_BY_ID.Live_Dribble.playbackSpeed === 1, 'normal-speed dribble remains at the clip’s authored 1x cadence')
    const dribbleAction = new THREE.AnimationMixer(new THREE.Group()).clipAction(live.createLiveBallClips().dribble)
    live.configureLiveAction(dribbleAction, true)
    assert.equal(dribbleAction.timeScale, 1, 'live carry action stays at 1x rather than freezing at walking speed')
    assert.equal(dribbleAction.loop, THREE.LoopRepeat, 'live carry cycles continuously while the selector is active')
  }
  // Charged-shot segment contract: 0.65 s at 1x, source contact 2.30 s lands at 0.25 s (STRIKE_CONTACT.kick),
  // shared power threshold 0.65, and the live mocap selector/playback source helpers.
  {
    const shot = MOCAP_CLIP_BY_ID.Power_Kick_Shot
    assert.equal(shot.sourceStart, 2.05, 'Power_Kick_Shot sourceStart')
    assert.equal(shot.sourceEnd, 2.7, 'Power_Kick_Shot sourceEnd')
    assert.equal(shot.sourceDuration, 4.45, 'Power_Kick_Shot keeps full source duration metadata')
    assert.equal(shot.duration, 0.65, 'Power_Kick_Shot plays 0.65 s at 1x')
    assert.equal(shot.playbackSpeed, 1, 'Power_Kick_Shot is 1x real-time')
    assert.equal(shot.fps, 30, 'Power_Kick_Shot sample rate')
    assert.equal(shot.frameCount, 21, 'Power_Kick_Shot has 21 samples including endpoints')
    assert.equal(shot.times.length, 21)
    assert.equal(shot.times[0], 0)
    assert.equal(shot.times[20], 0.65)
    assert.equal(shot.duration, ACTION_DURATION.kick, 'derived duration matches the kick action duration')
    assert.equal(STRIKE_CONTACT.kick, 0.25, 'kick contact time unchanged')
    assert.ok(Math.abs(shot.sourceStart + STRIKE_CONTACT.kick - 2.30) < 1e-9, 'mocap contact maps to 0.25 s clip time')
    assert.ok(shot.sourceStart + STRIKE_CONTACT.kick < shot.sourceEnd && shot.sourceEnd - (shot.sourceStart + STRIKE_CONTACT.kick) > 0.3, 'contact sits inside the segment with follow-through after it')
    // 1x mixer playback: 0.25 s of mixer time is contact, 0.65 s lands on the clamped last frame.
    const rig = buildPlayer('home', 10)
    const mixer = new THREE.AnimationMixer(rig)
    const { createPowerKickClip, usesPowerKick, selectPowerKick, playbackSource, POWER_KICK_SOURCE } =
      await import('./src/game/entities/player/mocap/PowerKickClip.ts')
    const liveClip = createPowerKickClip()
    assert.equal(liveClip.duration, 0.65, 'live PowerKick clip duration')
    assert.equal(liveClip.tracks.filter(track => track.name.endsWith('.quaternion')).length, 11, 'live PowerKick clip has 11 quaternion tracks')
    const action = mixer.clipAction(liveClip)
    action.setLoop(THREE.LoopOnce, 1)
    action.clampWhenFinished = true
    action.play()
    assert.equal(action.timeScale, 1, 'Power_Kick_Shot plays at 1x by default')
    mixer.update(0.25)
    assert.ok(Math.abs(action.time - STRIKE_CONTACT.kick) < 1e-6, 'ball contact at 0.25 s of mocap playback')
    mixer.update(0.40)
    assert.ok(Math.abs(action.time - liveClip.duration) < 1e-6 && action.paused, 'one-shot ends clamped at 0.65 s')
    mixer.update(0.5)
    assert.equal(action.time, liveClip.duration, 'finished action stays at the end pose')
    mixer.stopAllAction()
    disposeSkeletons(rig)
    // Shared power threshold (0.65): below stays procedural, at/above selects mocap; special/pass excluded.
    assert.equal(POWER_SHOT_THRESHOLD, 0.65, 'shared power-shot threshold')
    assert.equal(usesPowerKick(0), false)
    assert.equal(usesPowerKick(POWER_SHOT_THRESHOLD - 1e-6), false, 'below 0.65 stays procedural')
    assert.equal(usesPowerKick(POWER_SHOT_THRESHOLD), true, 'at 0.65 uses mocap')
    assert.equal(usesPowerKick(0.95), true, 'full charge uses mocap')
    assert.equal(usesPowerKick(Number.NaN), false)
    assert.equal(selectPowerKick('kick', 0.649), false, 'charged kick below threshold stays procedural')
    assert.equal(selectPowerKick('kick', 0.65), true, 'charged kick at threshold uses mocap')
    assert.equal(selectPowerKick('pass', 0.95), false, 'passes never use mocap kick')
    assert.equal(selectPowerKick(null, 1), false, 'non-strike actions never use mocap kick')
    assert.equal(selectPowerKick('kick', 1, true), false, 'special X close-up is excluded')
    assert.equal(playbackSource('kick', true), POWER_KICK_SOURCE)
    assert.equal(playbackSource('kick', false), 'procedural')
    assert.equal(playbackSource('kick', undefined), 'procedural')
    assert.equal(playbackSource('pass', true), 'procedural')
    assert.equal(playbackSource('kick', true, true), 'procedural', 'hero close-up stays on idle/procedural')
    metrics.powerKick = {
      threshold: POWER_SHOT_THRESHOLD, duration: liveClip.duration, contact: STRIKE_CONTACT.kick,
      frames: shot.frameCount, sourceStart: shot.sourceStart, sourceEnd: shot.sourceEnd, sourceDuration: shot.sourceDuration,
    }
  }
  // Default mixer playback is 1x: half a source duration advances the action by half, full duration finishes it.
  {
    const data = MOCAP_CLIP_BY_ID.Goalkeeper_Save_01
    const rig = buildPlayer('goalkeeper', 1)
    for (const name of MOCAP_JOINTS) assert.ok(rig.getObjectByName(name), `mocap joint ${name} exists on the keeper rig`)
    const armProbe = new THREE.AnimationMixer(rig)
    const armAction = armProbe.clipAction(built.Goalkeeper_Save_01)
    armAction.play()
    const jointPos = name => rig.getObjectByName(name).getWorldPosition(new THREE.Vector3())
    // At ~1.36 s the real take has lowered arms: with T-pose arm calibration the target forearms
    // hang below the shoulders instead of rotating past arms-down into the torso/chest.
    armProbe.setTime(1.36)
    rig.updateMatrixWorld(true)
    assert.ok(jointPos('LeftForearm').y < jointPos('LeftArm').y - 0.05, 'lowered left arm hangs from the shoulder, not folded into the chest')
    assert.ok(jointPos('RightForearm').y < jointPos('RightArm').y - 0.05, 'lowered right arm hangs from the shoulder, not folded into the chest')
    assert.ok(Math.abs(jointPos('LeftForearm').x) > 0.15 && Math.abs(jointPos('RightForearm').x) > 0.15, 'forearms stay on their own side of the torso')
    armProbe.stopAllAction()
    disposeSkeletons(rig)
    // LoopOnce+clampWhenFinished marks the action paused at the natural end; clearing paused before
    // setTime is what lets the preview evaluate real poses again on replay/scrub (regression guard).
    {
      const replayRig = buildPlayer('goalkeeper', 1)
      const replayMixer = new THREE.AnimationMixer(replayRig)
      const replayAction = replayMixer.clipAction(built.Goalkeeper_Save_01)
      replayAction.setLoop(THREE.LoopOnce, 1)
      replayAction.clampWhenFinished = true
      replayAction.play()
      replayMixer.setTime(data.duration)
      assert.equal(replayAction.paused, true, 'finished LoopOnce action reports paused')
      replayAction.paused = false
      replayAction.enabled = true
      replayMixer.setTime(1.36)
      replayRig.updateMatrixWorld(true)
      const pos = name => replayRig.getObjectByName(name).getWorldPosition(new THREE.Vector3())
      assert.ok(pos('LeftForearm').y < pos('LeftArm').y - 0.05, 'unpausing and setting time re-evaluates the clip pose after the end')
      replayMixer.stopAllAction()
      disposeSkeletons(replayRig)
    }
    const checkRig = buildPlayer('goalkeeper', 1)
    const mixer = new THREE.AnimationMixer(checkRig)
    const action = mixer.clipAction(built.Goalkeeper_Save_01)
    action.setLoop(THREE.LoopOnce, 1)
    action.clampWhenFinished = true
    action.play()
    assert.equal(action.timeScale, 1, 'mocap action plays at 1x by default')
    mixer.update(data.duration / 2)
    assert.ok(Math.abs(action.time - data.duration / 2) < 1e-6, 'mixer advances mocap in source seconds at 1x')
    mixer.update(data.duration / 2 + 0.01)
    assert.ok(action.time <= built.Goalkeeper_Save_01.duration + 1e-6, 'one-shot mocap ends at the source duration')
    mixer.stopAllAction()
    disposeSkeletons(checkRig)
  }
  metrics.mocap = summary
}

console.log('Motion checks passed', JSON.stringify(metrics))
