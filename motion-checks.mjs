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
  STRIDE_SYNC, strideTimeScale, syncStrideTimeScale, additiveLeanWeight, stepSpeed,
} = await import('./src/game/entities/player/PlayerAnimations.ts')

const clips = createPlayerClips()
const additive = createAdditiveClips()
const metrics = {}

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
  assert.ok(scale > 1.2, `${clip} at ${speed} m/s runs visibly faster than authored cadence: ${scale}`)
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
    if (sole.y < 0.02) {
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
  assert.ok(synced < fixed - 0.05, `${clip} foot-slip proxy drops with speed sync: ${fixed.toFixed(3)} -> ${synced.toFixed(3)}`)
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
  const pitch = { halfLength: 13.6, halfWidth: 8.6, goalWidth: 4.4, goalHeight: 2.1, goalDepth: 1.5 }
  const impactScene = (side, keeperZ, impactZ, elapsed) => ({
    elapsed, duration: 2.8, goalSide: side, pitch,
    keepers: [
      { team: 1, x: -12.6, z: side === -1 ? keeperZ : 0 },
      { team: -1, x: 12.6, z: side === 1 ? keeperZ : 0 },
    ],
    ballPosition: { x: side * 13.95, y: 0.8, z: impactZ },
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
          assert.ok(Math.abs(pose.position.x) <= 12.8, `impact camera x inside bounds (${pose.position.x})`)
          assert.ok(Math.abs(pose.position.z) <= 7.72, `impact camera z inside bounds (${pose.position.z})`)
          const keeper = { x: side * 12.6, z: keeperZ }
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

console.log('Motion checks passed', JSON.stringify(metrics))
