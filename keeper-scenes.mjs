// Deterministic goalkeeper scene and naturalness matrix.
// Run: node keeper-scenes.mjs [--seed 1729] [--quick]
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { Quaternion, Vector3 } from 'three'
import { createRig, playMatch, withSeed, DT } from './match-sim.mjs'

const M = await import('./src/game/systems/Match.ts')
const { gameRuntime: g } = await import('./src/game/core/GameRuntime.ts')
const { strikeBall } = await import('./src/game/systems/BallControlSystem.ts')
const { BALL_CONFIG: ballConfig } = await import('./src/game/core/AssetConfig.ts')
const { saveConfig, keeperAttributes } = await import('./src/game/systems/KeeperConfig.ts')
const { keeperConfig } = await import('./src/game/systems/KeeperConfig.ts')
const { KeeperMotion } = await import('./src/game/systems/KeeperMotion.ts')
const { createKeeper } = await import('./src/game/entities/player/KeeperRig.ts')
const { KEEPER_GLOVE } = await import('./src/game/entities/player/PlayerRig.ts')
const { CUP } = await import('./src/game/core/CupConfig.ts')
const { DIFFICULTY_CONFIG, DEFAULT_PITCH } = await import('./src/game/core/GameConfig.ts')
const { getFieldBounds } = await import('./src/game/core/FieldBounds.ts')
const defaultField = getFieldBounds(DEFAULT_PITCH)

const { values: options } = parseArgs({ options: {
  seed: { type: 'string' }, quick: { type: 'boolean' },
} })
const seed = Number(options.seed ?? 1729)
const quick = !!options.quick
assert(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'Seed must be an unsigned 32-bit integer')

const ground = ballConfig.radius + 0.01
const lambda = ballConfig.linearDamping
const grav = 9.81
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

function launchVelocity({ depth, z0, targetZ, targetY, speed, side }) {
  const dx = depth, dz = targetZ - z0
  const D = Math.hypot(dx, dz)
  const T = Math.max(0.05, D / (speed * 0.92))
  const damp = 1 - Math.exp(-lambda * T)
  const vH = D * lambda / Math.max(1e-4, damp)
  const vy = (((targetY - ground) + grav * T / lambda) * lambda / Math.max(1e-4, damp)) - grav / lambda
  return { vx: side * dx / D * vH, vy, vz: side * dz / D * vH }
}

function scaledReach(skill) {
  const a = keeperConfig.save, r = keeperAttributes
  const diving = a.divingReach * clamp(0.82 + 0.18 * (r.diving / 75) * skill, 0.72, 1.22)
  const height = a.divingHeight * (0.86 + 0.14 * r.jumping / 75) * Math.min(1.12, 0.90 + 0.10 * skill)
  return { diving, height }
}

const JOINT_NAMES = ['Hips', 'Spine', 'Head', 'LeftArm', 'RightArm', 'LeftForearm', 'RightForearm',
  'LeftThigh', 'RightThigh', 'LeftShin', 'RightShin']

function sampleJoints(model) {
  const joints = JOINT_NAMES.map(name => model.root.getObjectByName(name))
  const poses = { rotations: joints.map(() => new Quaternion()), gloves: [new Vector3(), new Vector3()], visualPalms: [new Vector3(), new Vector3()], pelvis: new Vector3() }
  const currentPalm = new Vector3()
  const visualPalm = i => currentPalm.set(0, KEEPER_GLOVE.y, KEEPER_GLOVE.z).applyMatrix4(model.sides[i].elbow.matrixWorld)
  const snapshot = () => {
    joints.forEach((joint, i) => joint.getWorldQuaternion(poses.rotations[i]))
    poses.gloves[0].copy(model.sides[0].hand)
    poses.gloves[1].copy(model.sides[1].hand)
    for (let i=0;i<2;i++) poses.visualPalms[i].copy(visualPalm(i))
    poses.pelvis.copy(model.root.position)
  }
  snapshot()
  return {
    joints, poses,
    measure() {
      const cur = new Quaternion()
      const gloveJump = Math.max(poses.gloves[0].distanceTo(model.sides[0].hand), poses.gloves[1].distanceTo(model.sides[1].hand))
      const pelvisJump = poses.pelvis.distanceTo(model.root.position)
      let jointJump = 0
      joints.forEach((joint, i) => {
        joint.getWorldQuaternion(cur)
        jointJump = Math.max(jointJump, poses.rotations[i].angleTo(cur))
        poses.rotations[i].copy(cur)
      })
      let visualGloveJump=0, visualGap=0
      for(let i=0;i<2;i++){
        const v=visualPalm(i)
        visualGloveJump=Math.max(visualGloveJump,poses.visualPalms[i].distanceTo(v))
        visualGap=Math.max(visualGap,model.sides[i].hand.distanceTo(v))
        poses.visualPalms[i].copy(v)
      }
      poses.gloves[0].copy(model.sides[0].hand)
      poses.gloves[1].copy(model.sides[1].hand)
      poses.pelvis.copy(model.root.position)
      return { gloveJump, pelvisJump, jointJump, visualGloveJump, visualGap }
    },
  }
}

function resetCleanRuntime(ball) {
  g.ballPosition.copy(ball.translation())
  g.ballVelocity.set(0, 0, 0)
  g.ballAngularVelocity?.set(0, 0, 0)
  g.controllingBall = false
  g.curveTime = 0
  g.playerVelocity.set(0, 0, 0)
  g.playerFacing = Math.PI / 2
}

function runShotScene(scene) {
  return withSeed(seed, () => {
    const rig = createRig({ arena: true, size: scene.size ?? 5, difficulty: scene.difficulty ?? 'normal' })
    if (scene.practice) M.setMode(0)
    const { ball, bounds, frame, keepers } = rig
    const side = scene.side ?? 1
    const idx = side > 0 ? 0 : 1
    const { motion, x, rig: model } = keepers[idx]
    const line = bounds.halfLength
    const skill = side > 0 ? M.keeperSkill() : 1
    const stats = {
      side, difficulty: scene.difficulty ?? 'normal', depth: scene.depth, z0: scene.z0, speed: scene.speed,
      targetZ: scene.targetZ, targetY: scene.targetY,
      attempts: 0, action: null, goal: false, contact: false, saved: false, falseSaves: 0,
      invalidTransitions: 0, onTarget: false, inReach: false, hit: null, flight: null,
      firstResponseMs: null, commitMs: null, states: new Set(), phases: new Set(),
      maxGloveJump: 0, maxPelvisJump: 0, maxJointJump: 0, maxVisualGloveJump: 0, maxVisualGap: 0, maxContactGap: 0, palmDirectionSum: 0, palmDirectionSamples: 0, maxWristAngle: 0, maxBoundaryGlove: 0, maxBoundaryPelvis: 0,
      maxBoundaryJoint: 0, maxRootRoll: 0, maxFootBelow: 0, minProxyY: Infinity,
      maxArc: 0, maxLandBlend: 0, maxRecoverBlend: 0, maxBank: 0, maxAnticipate: 0,
      minRootY: Infinity, maxRootY: -Infinity, landingDrop: 0, actionSet: new Set(), spills: 0,
    }
    try {
      resetCleanRuntime(ball)
      frame(); M.resumePlay()
      g.fieldPlayers = []
      g.playerPosition.set(-side * line, 0, 0)
      g.playerFacing = Math.PI / 2
      motion.seed = seed
      // Settle the set stance so the shot starts from a realistic ready keeper.
      ball.setEnabled(false)
      for (let i = 0; i < 12; i++) frame()
      ball.setEnabled(true)
      resetCleanRuntime(ball)
      const origin = scene.raw
        ? new Vector3(side * (line - scene.raw.initial[0]), scene.raw.initial[2], side * scene.raw.initial[1])
        : new Vector3(side * (line - scene.depth), ground, side * scene.z0)
      const tv = scene.raw
        ? { vx: side * scene.raw.velocity[0], vy: scene.raw.velocity[1], vz: side * scene.raw.velocity[2] }
        : launchVelocity(scene)
      ball.setTranslation(origin, true)
      strikeBall(ball, 'kick', new Vector3(tv.vx, tv.vy, tv.vz))
      ball.setAngvel({ x: 0, y: 0, z: 0 }, true)
      g.ballPosition.copy(origin); g.ballVelocity.set(tv.vx, tv.vy, tv.vz); g.ballAngularVelocity.set(0, 0, 0)
      motion.advance = 0; motion.z = 0
      model.pose(motion, x)
      keepers[idx].body.setTranslation(model.center, true)
      keepers[idx].hands.forEach((body, i) => body.setTranslation(model.proxies[i].at, true))
      const sampler = sampleJoints(model)
      const palmQ=new Quaternion(), identityQ=new Quaternion(), palmNormal=new Vector3(), incomingNormal=new Vector3()
      const wristAt=new Vector3(), towardBall=new Vector3()
      const baselineHands = [model.sides[0].hand.clone(), model.sides[1].hand.clone()]
      const baselinePelvis = model.root.position.clone()
      let previousState = motion.state, previousPhase = motion.savePhase
      let contacts = 0, previousContacts = 0, goalCrossed = false
      const outcomes = []
      let firstResponse = null, commit = null, shotInfo = null
      for (let tick = 0; tick < (quick ? 100 : 150); tick++) {
        const before = ball.translation()
        frame()
        const p = ball.translation()
        if (tick === 0 && motion.path.plane.time !== Infinity) {
          const hit = motion.path.intercept(1)
          shotInfo = {
            onGoal: motion.path.onGoal, plane: { ...motion.path.plane },
            hit: hit ? { z: hit.z, y: hit.y, time: hit.time } : null,
          }
        }
        stats.states.add(motion.state)
        stats.phases.add(motion.savePhase)
        if (motion.state !== previousState && !isLegalTransition(previousState, motion.state)) stats.invalidTransitions++
        const jumps = sampler.measure()
        stats.maxGloveJump = Math.max(stats.maxGloveJump, jumps.gloveJump)
        stats.maxPelvisJump = Math.max(stats.maxPelvisJump, jumps.pelvisJump)
        stats.maxJointJump = Math.max(stats.maxJointJump, jumps.jointJump)
        stats.maxVisualGloveJump=Math.max(stats.maxVisualGloveJump,jumps.visualGloveJump)
        stats.maxVisualGap=Math.max(stats.maxVisualGap,jumps.visualGap)
        if(motion.contacts!==previousContacts) stats.maxContactGap=Math.max(stats.maxContactGap,jumps.visualGap)
        // Measure the actual latex normal (+Z of wrist); compute a stable aim
        // direction from the observed ball and its incoming trajectory.
        if(motion.locked && motion.reach>.72 && ['extension','contact'].includes(motion.savePhase) && !motion.outcome){
          const action=motion.selectedAction ?? ''
          const lead=motion.aim<0?-1:1
          const v=motion.view.velocity,b=motion.view.ball
          for(const arm of model.sides){
            if((action==='parry'||action.startsWith('dive'))&&arm.sign!==lead)continue
            arm.wrist.getWorldPosition(wristAt)
            towardBall.set(side*(line-b.x),b.y,side*b.z).sub(wristAt)
            const distance=towardBall.length()
            if(distance<.001)continue
            towardBall.multiplyScalar(1/distance)
            if(Math.hypot(v.x,v.y,v.z)>1){
              incomingNormal.set(side*v.x,-v.y,-side*v.z).normalize()
              const t=Math.max(0,Math.min(1,(distance-.12)/(.56-.12)))
              towardBall.lerp(incomingNormal,1-t*t*(3-2*t)).normalize()
            }
            arm.wrist.getWorldQuaternion(palmQ)
            palmNormal.set(0,0,1).applyQuaternion(palmQ)
            stats.palmDirectionSum+=palmNormal.dot(towardBall)
            stats.palmDirectionSamples++
            stats.maxWristAngle=Math.max(stats.maxWristAngle,arm.wrist.quaternion.angleTo(identityQ))
          }
        }
        if (motion.state !== previousState || motion.savePhase !== previousPhase) {
          stats.maxBoundaryGlove = Math.max(stats.maxBoundaryGlove, jumps.gloveJump)
          stats.maxBoundaryPelvis = Math.max(stats.maxBoundaryPelvis, jumps.pelvisJump)
          stats.maxBoundaryJoint = Math.max(stats.maxBoundaryJoint, jumps.jointJump)
        }
        stats.maxRootRoll = Math.max(stats.maxRootRoll, Math.abs(model.root.rotation.x), Math.abs(model.root.rotation.z))
        for (const proxy of model.proxies) {
          if (Number.isFinite(proxy.at.y)) stats.minProxyY = Math.min(stats.minProxyY, proxy.at.y - proxy.radius)
        }
        if (firstResponse === null) {
          const gloveDelta = Math.max(baselineHands[0].distanceTo(model.sides[0].hand), baselineHands[1].distanceTo(model.sides[1].hand))
          const pelvisDelta = baselinePelvis.distanceTo(model.root.position)
          if (gloveDelta > 0.015 || pelvisDelta > 0.015 || jumps.jointJump > 0.025) firstResponse = tick + 1
        }
        if (commit === null && motion.technique) commit = tick + 1
        if (motion.technique) stats.actionSet.add(motion.technique)
        if (motion.lastSaveAction && !motion.technique) stats.actionSet.add(motion.lastSaveAction)
        stats.maxArc = Math.max(stats.maxArc, motion.arc)
        stats.maxLandBlend = Math.max(stats.maxLandBlend, motion.landBlend)
        stats.maxRecoverBlend = Math.max(stats.maxRecoverBlend, motion.recoverBlend)
        stats.maxBank = Math.max(stats.maxBank, Math.abs(motion.bank))
        stats.maxAnticipate = Math.max(stats.maxAnticipate, motion.anticipate)
        stats.minRootY = Math.min(stats.minRootY, model.root.position.y)
        stats.maxRootY = Math.max(stats.maxRootY, model.root.position.y)
        if (motion.contacts !== previousContacts) { previousContacts = motion.contacts; contacts = motion.contacts; outcomes.push(motion.outcome ?? 'block') }
        if (M.crossesGoal(before, p, rig.pitch, ballConfig.radius)) goalCrossed = true
        const phase = M.match.getState().phase
        if (phase.kind === 'restart' && phase.restart.kind === 'keeper' && contacts === 0 && motion.attempts === 0) {
          stats.falseSaves = Math.max(stats.falseSaves, 1)
        }
        previousState = motion.state; previousPhase = motion.savePhase
        if (goalCrossed && tick > 25 && !motion.locked) break
        if (phase.kind === 'result' || phase.kind === 'restart') {
          if (!motion.locked) break
          continue
        }
        if (motion.attempts > 0 && !motion.locked && tick > 35) break
      }
      stats.attempts = motion.attempts
      stats.action = motion.lastSaveAction ?? [...stats.actionSet][0] ?? null
      stats.actions = [...stats.actionSet]
      stats.landingDrop = Number(Math.max(0, stats.maxRootY - stats.minRootY).toFixed(3))
      stats.maxArc = Number(stats.maxArc.toFixed(3)); stats.maxLandBlend = Number(stats.maxLandBlend.toFixed(3))
      stats.maxRecoverBlend = Number(stats.maxRecoverBlend.toFixed(3)); stats.maxBank = Number(stats.maxBank.toFixed(3))
      stats.maxAnticipate = Number(stats.maxAnticipate.toFixed(3))
      stats.goal = goalCrossed || M.match.getState().phase.result === 'goal' || M.match.getState().phase.result === 'away'
      stats.contact = contacts > 0
      stats.saved = contacts > 0 && !stats.goal
      stats.invalidTransitions += motion.invalidTransitions
      stats.outcome = outcomes[0] ?? null
      stats.spills = outcomes.filter(o => o === 'spill').length
      stats.firstResponseMs = firstResponse === null ? null : Number((firstResponse * DT * 1000).toFixed(1))
      stats.commitMs = commit === null ? null : Number((commit * DT * 1000).toFixed(1))
      stats.plan = commit === null ? null : motion.savePlan
      const hit = shotInfo?.hit ?? null
      stats.hit = hit ? { z: Number(hit.z.toFixed(3)), y: Number(hit.y.toFixed(3)), time: Number(hit.time.toFixed(3)) } : null
      stats.flight = hit ? Number(hit.time.toFixed(3)) : null
      const onTarget = !!(shotInfo?.onGoal || stats.goal)
      const reach = scaledReach(skill)
      const minFlight = saveConfig.preparationDuration + saveConfig.minExtensionDuration
      const inReach = !!(hit && hit.time >= minFlight && Math.abs(hit.z) <= reach.diving + saveConfig.reachSafety &&
        hit.y <= reach.height + saveConfig.reachSafety)
      stats.onTarget = onTarget
      stats.inReach = onTarget && inReach
      stats.reach = { diving: Number(reach.diving.toFixed(3)), height: Number(reach.height.toFixed(3)) }
      stats.statue = stats.inReach && stats.attempts === 0
      stats.states = [...stats.states]
      stats.phases = [...stats.phases].filter(value => value !== 'none')
      stats.maxFootBelow = Number(stats.minProxyY.toFixed(3))
      return stats
    } finally { rig.dispose() }
  })
}

function isLegalTransition(from, to) {
  if (from === to) return true
  const table = {
    READY: ['TRACKING', 'POSITIONING', 'PREPARE_SAVE', 'HOLDING_BALL', 'DISTRIBUTION'],
    TRACKING: ['READY', 'POSITIONING', 'PREPARE_SAVE', 'HOLDING_BALL'],
    POSITIONING: ['READY', 'TRACKING', 'PREPARE_SAVE', 'HOLDING_BALL'],
    PREPARE_SAVE: ['STANDING_CATCH', 'JUMP_CATCH', 'SPREAD_BLOCK', 'PARRY', 'DIVING_LOW_LEFT', 'DIVING_LOW_RIGHT', 'DIVING_HIGH_LEFT', 'DIVING_HIGH_RIGHT'],
    STANDING_CATCH: ['LANDING'], JUMP_CATCH: ['LANDING'], SPREAD_BLOCK: ['LANDING'], PARRY: ['LANDING'],
    DIVING_LOW_LEFT: ['LANDING'], DIVING_LOW_RIGHT: ['LANDING'], DIVING_HIGH_LEFT: ['LANDING'], DIVING_HIGH_RIGHT: ['LANDING'],
    LANDING: ['RECOVERY'], RECOVERY: ['READY', 'HOLDING_BALL'], HOLDING_BALL: ['READY', 'DISTRIBUTION'],
    DISTRIBUTION: ['HOLDING_BALL', 'READY', 'TRACKING', 'POSITIONING'],
  }
  return (table[from] ?? []).includes(to)
}

const shotScenes = []
for (const side of [1, -1]) {
  for (const depth of [4, 8, 13]) {
    for (const speed of [14, 20]) {
      for (const [targetZ, targetY] of [
        [0, 0.25], [0, 1.0], [0, 1.8], [-1.65, 0.25], [-1.65, 1.0], [-1.65, 1.8], [1.65, 0.25], [1.65, 1.0], [1.65, 1.8],
      ]) shotScenes.push({ side, depth, z0: 0, speed, targetZ, targetY })
    }
  }
  for (const z0 of [-3.2, 3.2]) {
    for (const depth of [5, 10]) {
      for (const speed of [15, 21]) {
        for (const [targetZ, targetY] of [[z0 < 0 ? -1.65 : 1.65, 0.25], [z0 < 0 ? -1.65 : 1.65, 1.8], [0, 1.0], [z0 < 0 ? 1.65 : -1.65, 1.8]]) {
          shotScenes.push({ side, depth, z0, speed, targetZ, targetY })
        }
      }
    }
  }
  for (const depth of [6, 11]) for (const speed of [15, 21]) for (const [targetZ, targetY] of [[-2.7, 0.5], [2.7, 0.5], [-2.7, 1.8], [2.7, 1.8], [0, 2.6]]) {
    shotScenes.push({ side, depth, z0: 0, speed, targetZ, targetY })
  }
  for (const raw of [
    { name: 'chest catch', depth: 10, z0: 0, speed: 20, targetZ: 0, targetY: 1, initial: [10, 0, ground], velocity: [14, 5, 0] },
    { name: 'ground catch', depth: 4, z0: 0, speed: 20, targetZ: 0, targetY: 0.25, initial: [4, 0, ground], velocity: [5, 0, 0] },
    { name: 'close spread', depth: 4.8, z0: 0, speed: 20, targetZ: 1.2, targetY: 0.25, initial: [4.8, 0, ground], velocity: [13, 0, 1.2] },
    { name: 'power parry', depth: 10, z0: 0, speed: 20, targetZ: 0, targetY: 1, initial: [10, 0, ground], velocity: [19, 3, 0] },
  ]) shotScenes.push({ ...raw, side })
}
const normalScenes = quick ? shotScenes.filter((_, i) => i % 3 === 0) : shotScenes
const spotScenesNormal = []
for (const difficulty of ['easy', 'hard']) {
  for (const scene of shotScenes.filter((_, i) => i % 11 === 0)) spotScenesNormal.push({ ...scene, difficulty })
}
const allScenes = [...normalScenes, ...spotScenesNormal]
console.log('Running shot scenes:', allScenes.length)
const shotResults = []
for (const scene of allScenes) shotResults.push(runShotScene(scene))

const methods = new Set()
let statues = 0, offTargetAttempts = 0, unreachableAttempts = 0, invalid = 0, falseSaves = 0
let attempts = 0, saved = 0, goals = 0, onTarget = 0, inReach = 0, spills = 0
const noAttempts = []
let maxGlove = 0, maxPelvis = 0, maxJoint = 0, maxBoundaryGlove = 0, maxBoundaryPelvis = 0, maxBoundaryJoint = 0, maxRoll = 0, minProxy = Infinity
let responseSum = 0, responseCount = 0, maxResponse = 0, commitSum = 0, commitCount = 0, maxCommit = 0
for (const r of shotResults) {
  for (const a of r.actions) methods.add(a)
  if (r.attempts > 0) {
    attempts++
    if (r.saved) saved++
    if ((!r.onTarget || !r.inReach) && r.attempts > 0) {
      if (!r.onTarget) offTargetAttempts++
      else unreachableAttempts++
    }
  }
  if (r.goal) goals++
  if (r.onTarget) onTarget++
  if (r.inReach) inReach++
  if (r.statue) statues++
  if (!r.onTarget || !r.inReach) {
    if (r.attempts === 0) {
      noAttempts.push({
        side: r.side, difficulty: r.difficulty, depth: r.depth, z0: r.z0, speed: r.speed, targetZ: r.targetZ, targetY: r.targetY,
        onTarget: r.onTarget, inReach: r.inReach, hit: r.hit, flight: r.flight,
        reason: !r.onTarget ? 'wide/off-target' : r.flight !== null && r.flight < saveConfig.preparationDuration + saveConfig.minExtensionDuration
          ? 'flight shorter than minimum physical response' : 'outside full reach envelope',
      })
    }
  }
  invalid += r.invalidTransitions
  falseSaves += r.falseSaves
  spills += r.spills
  maxGlove = Math.max(maxGlove, r.maxGloveJump); maxPelvis = Math.max(maxPelvis, r.maxPelvisJump); maxJoint = Math.max(maxJoint, r.maxJointJump)
  maxBoundaryGlove = Math.max(maxBoundaryGlove, r.maxBoundaryGlove); maxBoundaryPelvis = Math.max(maxBoundaryPelvis, r.maxBoundaryPelvis)
  maxBoundaryJoint = Math.max(maxBoundaryJoint, r.maxBoundaryJoint); maxRoll = Math.max(maxRoll, r.maxRootRoll)
  minProxy = Math.min(minProxy, r.maxFootBelow)
  if (r.firstResponseMs !== null) { responseSum += r.firstResponseMs; responseCount++; maxResponse = Math.max(maxResponse, r.firstResponseMs) }
  if (r.commitMs !== null) { commitSum += r.commitMs; commitCount++; maxCommit = Math.max(maxCommit, r.commitMs) }
}

const techniqueStats = {}
for (const r of shotResults) for (const a of r.actions) {
  const t = techniqueStats[a] ??= { attempts: 0, maxArc: 0, maxLandBlend: 0, maxRecoverBlend: 0, maxJointJump: 0, maxBoundaryJoint: 0, maxGloveJump: 0, maxPelvisJump: 0, maxVisualGloveJump: 0, maxVisualGap: 0, maxContactGap: 0, palmDirectionSum: 0, palmDirectionSamples:0, maxWristAngle:0 }
  t.attempts++
  t.maxArc = Math.max(t.maxArc, r.maxArc); t.maxLandBlend = Math.max(t.maxLandBlend, r.maxLandBlend)
  t.maxRecoverBlend = Math.max(t.maxRecoverBlend, r.maxRecoverBlend)
  t.maxJointJump = Math.max(t.maxJointJump, r.maxJointJump); t.maxBoundaryJoint = Math.max(t.maxBoundaryJoint, r.maxBoundaryJoint)
  t.maxGloveJump = Math.max(t.maxGloveJump, r.maxGloveJump); t.maxPelvisJump = Math.max(t.maxPelvisJump, r.maxPelvisJump)
  t.maxVisualGloveJump=Math.max(t.maxVisualGloveJump,r.maxVisualGloveJump);t.maxVisualGap=Math.max(t.maxVisualGap,r.maxVisualGap);t.maxContactGap=Math.max(t.maxContactGap,r.maxContactGap);t.palmDirectionSum+=r.palmDirectionSum;t.palmDirectionSamples+=r.palmDirectionSamples;t.maxWristAngle=Math.max(t.maxWristAngle,r.maxWristAngle)
}
console.log(JSON.stringify({
  seed,
  scenes: shotResults.length,
  onTarget, inReach, attempts,
  statuesInFullReach: statues,
  offTargetAttempts, unreachableAttempts,
  saveRate: attempts ? Number((saved / attempts).toFixed(3)) : null,
  goals,
  falseSaves, invalidTransitions: invalid, spills,
  meanFirstResponseMs: responseCount ? Number((responseSum / responseCount).toFixed(1)) : null,
  maxFirstResponseMs: maxResponse,
  meanCommitMs: commitCount ? Number((commitSum / commitCount).toFixed(1)) : null,
  maxCommitMs: maxCommit,
  maxGloveJump: Number(maxGlove.toFixed(3)), maxPelvisJump: Number(maxPelvis.toFixed(3)), maxJointJump: Number(maxJoint.toFixed(3)),
  maxBoundaryGloveJump: Number(maxBoundaryGlove.toFixed(3)), maxBoundaryPelvisJump: Number(maxBoundaryPelvis.toFixed(3)),
  maxBoundaryJointJump: Number(maxBoundaryJoint.toFixed(3)), maxRootRoll: maxRoll, lowestProxyAboveGround: Number(minProxy.toFixed(3)),
  techniquesCovered: [...methods].sort(),
  techniqueStats,
  noAttemptCases: noAttempts,
  noAttemptCaseCount: noAttempts.length,
}))

assert.equal(statues, 0, `on-target shots in full reach without an attempt: ${statues}`)
assert.equal(invalid, 0, `invalid keeper transitions: ${invalid}`)
assert.equal(falseSaves, 0, `false saves: ${falseSaves}`)
assert.equal(spills, 0, `soft spill outcomes: ${spills}`)
assert.equal(offTargetAttempts, 0, `wide/off-target shots with attempts: ${offTargetAttempts}`)
assert.equal(unreachableAttempts, 0, `beyond-full-reach shots with attempts: ${unreachableAttempts}`)
console.log('keeper-scenes shot matrix assertions passed')

// ---------------------------------------------------------------------------
// Naturalness: footwork directions, weight shift, foot lift and idle life.
function fakeRuntime(bx, by, bz, controlled) {
  const zero = () => ({ x: 0, y: 0, z: 0 })
  return {
    ballPosition: { x: bx, y: by, z: bz }, ballVelocity: zero(), ballAngularVelocity: zero(),
    curveTime: 0, curveAngle: 0, curveAcceleration: 0, controllingBall: controlled, fieldPlayers: [],
    playerPosition: { x: bx, y: by, z: bz }, playerFacing: 0, playerVelocity: zero(),
  }
}

function runFootwork(mode) {
  M.setMode(0); M.setMode(5)
  const motion = new KeeperMotion()
  const line = defaultField.halfLength, halfWidth = defaultField.halfWidth
  motion.line = line; motion.halfWidth = halfWidth; motion.height = DEFAULT_PITCH.goalHeight; motion.seed = seed
  const rig = createKeeper()
  const x = line - 1, width = DEFAULT_PITCH.goalWidth
  if (mode === 'left' || mode === 'right') {
    motion.advance = 0.7
    motion.targetDepth = 1.7
    motion.targetZ = mode === 'right' ? 1.5 : -1.5
  } else if (mode === 'forward') {
    motion.advance = 0
    motion.targetDepth = 2.05
    motion.targetZ = 0
  } else {
    motion.advance = 2.5
    motion.targetDepth = 1.0
    motion.targetZ = 0
  }
  // Keep tactics from overwriting the commanded footwork target during this test.
  motion.scan = 999
  const runtime = fakeRuntime(line - 6.0, 0.17, 0, false)
  const sampler = sampleJoints(rig)
  const footProxies = rig.proxies.filter(p => p.part === 'foot')
  const footY = footProxies.map(() => [])
  const joints = JOINT_NAMES.map(n => rig.root.getObjectByName(n))
  const initialQuats = joints.map(j => j.getWorldQuaternion(new Quaternion()).clone())
  const ranges = joints.map(() => 0)
  const q = new Quaternion()
  const previousRoot = rig.root.position.clone()
  let maxAxis = 0, strideMin = Infinity, strideMax = -Infinity, bankMin = Infinity, bankMax = -Infinity,
    pitchMin = Infinity, pitchMax = -Infinity, maxBank = 0, maxPitch = 0, maxYawStep = 0, staticSlide = 0,
    movingFrames = 0, maxJointStep = 0, rootRoll = 0, lowest = Infinity
  let previousYaw = motion.yaw
  for (let i = 0; i < 54; i++) {
    motion.update(runtime, x, width, DT, false, 1, -1)
    rig.pose(motion, x)
    const speed = Math.hypot(motion.forward, motion.lateral)
    const jump = sampler.measure()
    const delta = rig.root.position.distanceTo(previousRoot)
    if (i > 2 && speed > 0.6) {
      movingFrames++
      maxAxis = Math.max(maxAxis, Math.abs(mode === 'left' ? Math.min(0, motion.lateral) : mode === 'right' ? motion.lateral
        : mode === 'forward' ? motion.forward : -motion.forward))
      const poseDelta = Math.max(jump.gloveJump, jump.pelvisJump, jump.jointJump * 0.4)
      maxJointStep = Math.max(maxJointStep, jump.jointJump)
      if (delta > 0.003 && poseDelta < 0.0015) staticSlide++
    }
    previousRoot.copy(rig.root.position)
    strideMin = Math.min(strideMin, motion.stride); strideMax = Math.max(strideMax, motion.stride)
    bankMin = Math.min(bankMin, motion.bank); bankMax = Math.max(bankMax, motion.bank)
    pitchMin = Math.min(pitchMin, motion.pitch); pitchMax = Math.max(pitchMax, motion.pitch)
    maxBank = Math.max(maxBank, Math.abs(motion.bank)); maxPitch = Math.max(maxPitch, Math.abs(motion.pitch))
    maxYawStep = Math.max(maxYawStep, Math.abs(motion.yaw - previousYaw)); previousYaw = motion.yaw
    rootRoll = Math.max(rootRoll, Math.abs(rig.root.rotation.x), Math.abs(rig.root.rotation.z))
    for (const proxy of rig.proxies) lowest = Math.min(lowest, proxy.at.y - proxy.radius)
    footProxies.forEach((proxy, j) => footY[j].push(proxy.at.y))
    joints.forEach((joint, j) => {
      joint.getWorldQuaternion(q); initialQuats[j].angleTo(q)
      ranges[j] = Math.max(ranges[j], initialQuats[j].angleTo(q))
    })
  }
  const footLift = Math.max(...footY.map(list => Math.max(...list) - Math.min(...list)))
  const maxJointRange = Math.max(...ranges)
  return {
    mode, maxAxis: Number(maxAxis.toFixed(2)), strideRange: Number((strideMax - strideMin).toFixed(3)),
    footLift: Number(footLift.toFixed(3)), maxJointRange: Number(maxJointRange.toFixed(3)),
    bankRange: Number((bankMax - bankMin).toFixed(3)), pitchRange: Number((pitchMax - pitchMin).toFixed(3)),
    maxBank: Number(maxBank.toFixed(2)), maxPitch: Number(maxPitch.toFixed(2)),
    maxYawStep: Number(maxYawStep.toFixed(4)), maxJointStep: Number(maxJointStep.toFixed(3)),
    movingFrames, staticSlideFrames: staticSlide, rootRoll: Number(rootRoll.toFixed(6)),
    lowestProxy: Number(lowest.toFixed(3)),
  }
}

const footwork = ['left', 'right', 'forward', 'back'].map(runFootwork)
for (const f of footwork) {
  assert.ok(f.maxAxis > 0.8, `${f.mode}: keeper did not translate (${f.maxAxis})`)
  assert.ok(f.strideRange > 0.5, `${f.mode}: stride did not advance (${f.strideRange})`)
  assert.ok(f.footLift > 0.03, `${f.mode}: no visible foot lift (${f.footLift})`)
  assert.ok(f.maxJointRange > 0.2, `${f.mode}: joints stayed stiff (${f.maxJointRange})`)
  assert.ok(f.bankRange > 0.1 || f.pitchRange > 0.1, `${f.mode}: no weight lead into movement`)
  assert.equal(f.staticSlideFrames, 0, `${f.mode}: sliding in a static pose`)
  assert.ok(f.rootRoll < 1e-9, `${f.mode}: root rolled sideways`)
  assert.ok(f.lowestProxy > -0.25, `${f.mode}: body proxy far below the turf (${f.lowestProxy})`)
  assert.ok(f.maxYawStep <= keeperConfig.turn * DT + 1e-4, `${f.mode}: yaw snapped (${f.maxYawStep})`)
}

// Idle breathing/sway: even at rest the stance keeps living subtly.
{
  M.setMode(0); M.setMode(5)
  const motion = new KeeperMotion()
  const line = defaultField.halfLength, halfWidth = defaultField.halfWidth
  motion.line = line; motion.halfWidth = halfWidth; motion.height = DEFAULT_PITCH.goalHeight; motion.seed = seed
  const rig = createKeeper()
  const runtime = fakeRuntime(line - 8.0, 0.17, 0, false)
  const spine = rig.root.getObjectByName('Spine'), arm = rig.root.getObjectByName('LeftArm')
  const q = new Quaternion(), firstSpine = new Quaternion(), firstArm = new Quaternion()
  let spineRange = 0, armRange = 0, gloveRange = 0
  const hand = new Vector3()
  for (let i = 0; i < 100; i++) {
    motion.update(runtime, line - 1, DEFAULT_PITCH.goalWidth, DT, false, 1, -1)
    rig.pose(motion, line - 1)
    spine.getWorldQuaternion(q)
    if (i === 12) firstSpine.copy(q); else if (i > 12) spineRange = Math.max(spineRange, firstSpine.angleTo(q))
    arm.getWorldQuaternion(q)
    if (i === 12) firstArm.copy(q); else if (i > 12) armRange = Math.max(armRange, firstArm.angleTo(q))
    if (i === 12) hand.copy(rig.sides[0].hand); else if (i > 12) gloveRange = Math.max(gloveRange, hand.distanceTo(rig.sides[0].hand))
  }
  var idleNaturalness = { spineRange: Number(spineRange.toFixed(4)), armRange: Number(armRange.toFixed(4)), gloveRange: Number(gloveRange.toFixed(4)) }
  assert.ok(armRange > 0.003 || gloveRange > 0.002 || spineRange > 0.003, 'idle keeper is frozen')
}

// Save-technique naturalness: every save arcs, cushions and recovers; all nine techniques covered.
const requiredTechniques = ['standingCatch', 'lowCatch', 'jumpCatch', 'spreadBlock', 'parry',
  'diveLowLeft', 'diveLowRight', 'diveHighLeft', 'diveHighRight']
for (const technique of requiredTechniques) assert.ok(techniqueStats[technique]?.attempts > 0, `technique not covered: ${technique}`)
for (const [technique, t] of Object.entries(techniqueStats)) {
  assert.ok(t.maxArc >= (technique.startsWith('dive') ? 0.75 : 0.25), `${technique}: no arcing/coil motion (${t.maxArc})`)
  assert.ok(t.maxLandBlend >= 0.8, `${technique}: no cushioned landing (${t.maxLandBlend})`)
  assert.ok(t.maxRecoverBlend >= 0.8, `${technique}: no recovery push (${t.maxRecoverBlend})`)
  if(t.palmDirectionSamples>=6) {
    assert.ok(t.palmDirectionSum/t.palmDirectionSamples >= .60, `${technique}: palm does not face the incoming ball`)
    assert.ok(t.maxWristAngle <= .82, `${technique}: hyperextended/twisted wrist (${t.maxWristAngle})`)
  }
  assert.ok(t.maxJointJump <= 0.9, `${technique}: joint snap ${t.maxJointJump}`)
  assert.ok(t.maxGloveJump <= 0.7 && t.maxPelvisJump <= 0.7, `${technique}: world jump too large`)
  if(technique.startsWith('dive')){
    // v0.58 quick baseline: 0.831 rad; protect the visual improvement, and
    // bound contact alignment while the real physical hand continues unchanged.
    assert.ok(t.maxJointJump <= .72, `${technique}: anticipation still snaps (${t.maxJointJump})`)
    assert.ok(t.maxContactGap <= .085, `${technique}: visible/physical palm mismatch at contact (${t.maxContactGap})`)
  }
}
assert.ok(maxBoundaryJoint <= 0.9, `state-boundary joint pop ${maxBoundaryJoint}`)
assert.ok(maxBoundaryGlove <= 0.7 && maxBoundaryPelvis <= 0.7, `state-boundary world pop`)
assert.ok(maxGlove <= 0.7 && maxPelvis <= 0.7 && maxJoint <= 0.9, 'per-frame pose jump exceeded F1-04 limits')
assert.ok(minProxy >= -0.25, `body proxy sank far below turf: ${minProxy}`)
const landingDropMax = Math.max(...shotResults.map(r => r.landingDrop))
assert.ok(landingDropMax > 0.05, `no landing drop/settle: ${landingDropMax}`)

// ---------------------------------------------------------------------------
// Hold and all five distributions.
function runDistribution(expected, distance) {
  const rig = createRig({ arena: true, size: 5, difficulty: 'normal' })
  const { ball, bounds, frame, keepers, squad } = rig
  const { motion, rig: model } = keepers[0]
  const line = bounds.halfLength
  let result
  try {
    resetCleanRuntime(ball)
    frame(); M.resumePlay()
    g.fieldPlayers = []
    g.playerPosition.set(-line, 0, 0); g.playerFacing = Math.PI / 2
    squad.moveForRestart = () => {}
    let target = null
    for (const p of squad.players) {
      if (p.side < 0 && !target) { target = p; p.x = line - 1.2 - distance; p.z = 0 }
      else if (p.side < 0) { p.x = line - 0.4; p.z = p.number }
      else { p.x = -line + 2; p.z = 0 }
      p.cooldown = 9
    }
    motion.seed = seed
    ball.setEnabled(false)
    M.beginRestart({ kind: 'keeper', team: -1, x: line - 1.2, z: 0 })
    const sampler = sampleJoints(model)
    const states = new Set(), transitions = []
    let maxWindup = 0, releaseFrame = -1, releaseVel = 0, delivery = null, minProxy = Infinity, rootRoll = 0
    let maxGloveJump = 0, maxPelvisJump = 0, maxJointJump = 0, maxWindupJointJump = 0
    // Sample the follow-through beyond release using the animated body joints, not just the release frame.
    const followJoints = ['Spine', 'Head', 'RightArm', 'LeftArm', 'RightThigh'].map(n => model.root.getObjectByName(n))
    const followPose = followJoints.map(() => new Quaternion()), followCur = new Quaternion()
    let followFrames = 0, followTravel = 0, maxFollow = 0, released = false
    let supportMin = Infinity, supportMax = -Infinity, supportSamples = 0, supportNear = 0
    let footTwist = 0, footPitch = 0, maxReleasePalmGap = 0
    const sole = new Vector3()
    const support = model.sides[0], striking = model.sides[1]
    for (let tick = 0; tick < 300; tick++) {
      const before = M.match.getState().phase
      frame()
      const phase = M.match.getState().phase
      if (phase !== before) transitions.push(`${before.kind}${before.restart?.kind ? ':' + before.restart.kind : ''}->${phase.kind}${phase.restart?.kind ? ':' + phase.restart.kind : ''}`)
      states.add(motion.state)
      const jump = sampler.measure()
      maxGloveJump = Math.max(maxGloveJump, jump.gloveJump)
      maxPelvisJump = Math.max(maxPelvisJump, jump.pelvisJump)
      maxJointJump = Math.max(maxJointJump, jump.jointJump)
      if (motion.windup > .55 || motion.follow > .55) {
        sole.set(0,-.072,.04).applyMatrix4(support.ankle.matrixWorld)
        supportMin = Math.min(supportMin,sole.y)
        supportMax = Math.max(supportMax,sole.y)
        supportSamples++
        if (sole.y > -.04 && sole.y < .12) supportNear++
        footTwist = Math.max(footTwist,Math.abs(striking.ankle.rotation.y))
        footPitch = Math.max(footPitch,Math.abs(striking.ankle.rotation.x))
        if (motion.windup > .55) maxReleasePalmGap = Math.max(maxReleasePalmGap,jump.visualGap)
      }
      if (!released && motion.windup > 0 && motion.windup < 1) maxWindupJointJump = Math.max(maxWindupJointJump, jump.jointJump)
      maxWindup = Math.max(maxWindup, motion.windup)
      if (motion.delivery) delivery = motion.delivery
      rootRoll = Math.max(rootRoll, Math.abs(model.root.rotation.x), Math.abs(model.root.rotation.z))
      for (const proxy of model.proxies) minProxy = Math.min(minProxy, proxy.at.y - proxy.radius)
      if (!released && phase.kind === 'playing' && delivery) {
        released = true
        releaseFrame = tick
        releaseVel = Math.hypot(ball.linvel().x, ball.linvel().y, ball.linvel().z)
        maxFollow = Math.max(maxFollow, motion.follow)
        followJoints.forEach((joint, i) => joint.getWorldQuaternion(followPose[i]))
      } else if (released) {
        followFrames++
        maxFollow = Math.max(maxFollow, motion.follow)
        followJoints.forEach((joint, i) => {
          joint.getWorldQuaternion(followCur)
          followTravel = Math.max(followTravel, followPose[i].angleTo(followCur))
        })
        if (followFrames >= 18 && motion.follow <= 0.01) break
        if (followFrames >= 30) break
        continue
      }
      if (phase.kind === 'fullTime' || phase.kind === 'result') break
    }
    result = {
      expected, distance, delivery, releaseFrame, maxWindup: Number(maxWindup.toFixed(2)), states: [...states],
      transitions, releaseVel: Number(releaseVel.toFixed(2)),
      maxGloveJump: Number(maxGloveJump.toFixed(3)), maxPelvisJump: Number(maxPelvisJump.toFixed(3)), maxJointJump: Number(maxJointJump.toFixed(3)),
      maxWindupJointJump: Number(maxWindupJointJump.toFixed(3)),
      followThrough: { frames: followFrames, jointTravel: Number(followTravel.toFixed(3)), maxFollow: Number(maxFollow.toFixed(2)) },
      support: {samples:supportSamples, near:supportNear, min:+supportMin.toFixed(3),max:+supportMax.toFixed(3)},
      boot: {twist:+footTwist.toFixed(3),pitch:+footPitch.toFixed(3)}, maxReleasePalmGap:+maxReleasePalmGap.toFixed(3),
      rootRoll: Number(rootRoll.toFixed(6)), minProxy: Number(minProxy.toFixed(3)),
      invalidTransitions: motion.invalidTransitions,
    }
  } finally { rig.dispose() }
  return result
}
const distributionPlan = [
  ['roll', 5.8], ['ground', 7.4], ['underarm', 9.8], ['overarm', 13.0], ['punt', 16.5],
]
const distributions = distributionPlan.map(([expected, distance]) => withSeed(seed, () => runDistribution(expected, distance)))
for (const d of distributions) {
  assert.equal(d.delivery, d.expected, `distribution ${d.expected} got ${d.delivery}`)
  assert.ok(d.states.includes('HOLDING_BALL') && d.states.includes('DISTRIBUTION'), `${d.expected}: hold/distribution states missing`)
  assert.ok(d.maxWindup >= 1, `${d.expected}: no wind-up`)
  assert.ok(d.releaseFrame >= 0 && d.releaseVel > 1, `${d.expected}: no release`)
  // Split units: world glove/pelvis jumps are metres, joint jumps are radians.
  assert.ok(d.maxJointJump <= 0.7, `${d.expected}: joint pop ${d.maxJointJump} rad`)
  assert.ok(d.maxGloveJump <= 0.35 && d.maxPelvisJump <= 0.25, `${d.expected}: world pop glove ${d.maxGloveJump} m / pelvis ${d.maxPelvisJump} m`)
  assert.ok(d.followThrough.frames >= 8 && d.followThrough.jointTravel > 0.08, `${d.expected}: follow-through continues after release ${JSON.stringify(d.followThrough)}`)
  assert.ok(d.followThrough.maxFollow >= 0.5, `${d.expected}: follow-through envelope missing`)
  assert.ok(d.rootRoll < 1e-9 && d.minProxy >= -0.25, `${d.expected}: distribution grounded/root check`)
  assert.ok(d.support.samples>=12 && d.support.near===d.support.samples, `${d.expected}: support foot not near the turf ${JSON.stringify(d.support)}`)
  assert.ok(d.maxReleasePalmGap<=.05, `${d.expected}: visual hand deviates from release anchor`)
  assert.equal(d.invalidTransitions, 0, `${d.expected}: distribution invalid transitions`)
}
{
  // P8/F1 polish: kick deliveries (ground/punt) use a bounded-slope leg wind-up arc; their wind-up per-frame
  // joint jump improves on the previous ~0.26 rad baseline while the held-ball hand midpoint, release pose
  // (fixed throwPhase terms) and release timing stay exactly baseline. Arm deliveries keep their baseline path.
  const groundKick = distributions.find(d => d.expected === 'ground')
  const punt = distributions.find(d => d.expected === 'punt')
  assert.ok(groundKick.boot.twist > punt.boot.twist + .15, 'ground pass must visibly open the boot')
  assert.ok(punt.boot.pitch > groundKick.boot.pitch + .1, 'punt must visibly extend the instep')
  for (const kind of ['ground', 'punt']) {
    const kick = distributions.find(d => d.expected === kind)
    assert.ok(kick.maxWindupJointJump <= 0.23, `${kind} wind-up joint jump should be <= 0.23 rad, got ${kick.maxWindupJointJump}`)
  }
}

// Keeper hold without release: dead-ball restarts have no 4 s timeout, so the hold waits indefinitely.
{
  const rig = createRig({ arena: true, size: 5, difficulty: 'normal' })
  const { ball, bounds, frame, keepers, squad } = rig
  const line = bounds.halfLength
  const { motion, rig: model } = keepers[1]
  try {
    resetCleanRuntime(ball); frame(); M.resumePlay()
    g.fieldPlayers = []
    g.playerPosition.set(line, 0, 0)
    squad.moveForRestart = () => {}
    for (const p of squad.players) { p.x = p.side * (line - 2); p.z = p.number; p.cooldown = 9 }
    motion.seed = seed
    ball.setEnabled(false)
    M.beginRestart({ kind: 'keeper', team: 1, x: -(line - 1.2), z: 0 })
    let leftHoldAt = -1, states = new Set(), phases = new Set(), maxJump = 0, rootRoll = 0
    const sampler = sampleJoints(model)
    for (let tick = 0; tick < 360; tick++) {
      frame()
      const phase = M.match.getState().phase
      phases.add(phase.kind + (phase.restart ? ':' + phase.restart.kind + ':' + phase.restart.team : ''))
      states.add(motion.state)
      const jump = sampler.measure()
      maxJump = Math.max(maxJump, jump.gloveJump, jump.pelvisJump, jump.jointJump)
      rootRoll = Math.max(rootRoll, Math.abs(model.root.rotation.x), Math.abs(model.root.rotation.z))
      if (phase.kind !== 'restart' || phase.restart.kind !== 'keeper' || phase.restart.team !== 1) {
        leftHoldAt = tick; break
      }
    }
    var holdScene = { frames: 360, seconds: Number((360 * DT).toFixed(2)), leftHoldAt, states: [...states], phases: [...phases], maxJump: Number(maxJump.toFixed(3)), rootRoll, invalidTransitions: motion.invalidTransitions }
    assert.equal(leftHoldAt, -1, `keeper hold timed out or changed phase (frame ${leftHoldAt})`)
    assert.ok(states.has('HOLDING_BALL'), 'keeper keeps holding the ball past the old limit')
    assert.ok(holdScene.maxJump <= 0.7 && rootRoll < 1e-9, 'long hold pose continuity')
    assert.equal(motion.invalidTransitions, 0, 'red keeper carry/long hold invalid transitions')
  } finally { rig.dispose() }
}

// Rebound while the keeper is committed: second shot arrives during lock, dive is not restarted.
let reboundScene
{
  const rig = createRig({ arena: true, size: 5, difficulty: 'normal' })
  const { ball, bounds, frame, keepers } = rig
  const { motion, x, rig: model } = keepers[0]
  const line = bounds.halfLength
  try {
    resetCleanRuntime(ball); frame(); M.resumePlay()
    g.fieldPlayers = []
    g.playerPosition.set(-line, 0, 0); g.playerFacing = Math.PI / 2
    motion.seed = seed
    const origin = new Vector3(line - 10, ground, 0)
    ball.setEnabled(true)
    ball.setTranslation(origin, true)
    strikeBall(ball, 'kick', new Vector3(14, 0, 2.2))
    g.ballPosition.copy(origin); g.ballVelocity.set(14, 0, 2.2); g.ballAngularVelocity.set(0, 0, 0)
    model.pose(motion, x)
    keepers[0].body.setTranslation(model.center, true)
    keepers[0].hands.forEach((body, i) => body.setTranslation(model.proxies[i].at, true))
    let shots = 1, reboundDuringLock = false, goal = false, invalid = 0
    let previousContacts = 0
    for (let tick = 0; tick < 200; tick++) {
      const before = ball.translation()
      frame()
      const phase = M.match.getState().phase
      if (M.crossesGoal(before, ball.translation(), rig.pitch, ballConfig.radius) || (phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away'))) goal = true
      if (motion.contacts !== previousContacts) previousContacts = motion.contacts
      if (shots === 1 && motion.contacts > 0 && motion.technique?.startsWith('dive') && ball.linvel().x < 0) {
        reboundDuringLock = motion.locked
        shots++
        const p = ball.translation()
        ball.setTranslation(new Vector3(p.x, p.y, p.z), true)
        strikeBall(ball, 'kick', new Vector3(12, 1, -4))
        g.ballPosition.copy(ball.translation()); g.ballVelocity.copy(ball.linvel())
        continue
      }
      if (motion.attempts > 0 && !motion.locked && tick > 35) break
      if (phase.kind === 'result' || phase.kind === 'restart') { if (!motion.locked) break; else continue }
    }
    invalid = motion.invalidTransitions
    reboundScene = { shots, reboundDuringLock, goal, attempts: motion.attempts, invalid, phases: motion.savePhases }
    assert.ok(reboundDuringLock && shots === 2, 'rebound did not arrive during the committed dive')
    assert.equal(goal, false, 'rebound fixture conceded')
    assert.equal(invalid, 0, 'rebound invalid transitions')
  } finally { rig.dispose() }
}

// ---------------------------------------------------------------------------
// Modes: 2v2-5v5 matches, 1v1 unchanged, challenge, shooting practice, cup/difficulty.
const modeMatches = []
for (const [size, difficulty] of [[2, 'normal'], [3, 'normal'], [4, 'normal'], [5, 'normal'], [5, 'easy'], [5, 'hard']]) {
  if (quick && !(size === 5 && difficulty === 'normal')) continue
  const res = withSeed(seed, () => playMatch({ size, difficulty, seed: seed % 100 + size }))
  modeMatches.push({ size, difficulty, fullTime: res.fullTime, goals: res.goals, away: res.away })
  assert.ok(res.fullTime, `${size}v${size} ${difficulty} did not reach full time`)
  assert.ok(Number.isFinite(res.goals) && Number.isFinite(res.away), `${size}v${size} ${difficulty} non-finite score`)
}
let oneOnOne
{
  const rig = createRig({ size: 1, difficulty: 'normal' })
  const keeperCount = rig.keepers.length
  rig.dispose()
  const res = withSeed(seed, () => playMatch({ size: 1, difficulty: 'normal', seed: seed % 100 + 7 }))
  oneOnOne = { keeperCount, fullTime: res.fullTime, goals: res.goals, away: res.away }
  assert.equal(keeperCount, 0, '1v1 must have no keeper')
  assert.ok(res.fullTime, '1v1 did not reach full time')
}
// Challenge shot (size 0, challenge keeper) and shooting practice (size 0 mode).
const challengeShot = runShotScene({ side: 1, size: 0, difficulty: 'hard', depth: 10, z0: 0, speed: 15, targetZ: 0, targetY: 1.0, name: 'challenge central' })
assert.ok(challengeShot.attempts > 0 && challengeShot.invalidTransitions === 0 && challengeShot.falseSaves === 0,
  `challenge keeper did not respond cleanly: ${JSON.stringify({ attempts: challengeShot.attempts, inv: challengeShot.invalidTransitions })}`)
const practiceShot = runShotScene({ side: 1, practice: true, difficulty: 'normal', depth: 10, z0: 0, speed: 15, targetZ: 1.4, targetY: 1.0, name: 'practice corner' })
assert.ok(practiceShot.attempts > 0 && practiceShot.invalidTransitions === 0, 'shooting practice keeper did not respond')
let cupProfiles
{
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  try {
    const store = new Map()
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) } })
    cupProfiles = []
    for (let round = 0; round < CUP.length; round++) {
      store.set('san-phui-cup', String(round))
      M.startCup()
      const state = M.match.getState()
      const expect = CUP[round]
      cupProfiles.push({ round, difficulty: M.level(), expected: expect.difficulty, keeperSkill: M.keeperSkill(), size: state.size })
      assert.equal(state.cup.round, round, `cup round ${round}`)
      assert.equal(state.size, 5, 'cup mode is 5v5')
      assert.equal(M.level(), expect.difficulty, `cup level ${round}`)
      assert.equal(M.keeperSkill(), DIFFICULTY_CONFIG[expect.difficulty].keeper, `cup keeper skill ${round}`)
    }
  } finally {
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved)
    else delete globalThis.localStorage
  }
}

console.log(JSON.stringify({
  seed, kind: 'keeper-scenes-extra',
  naturalness: { footwork, idle: idleNaturalness, landingDropMax: Number(landingDropMax.toFixed(3)), techniqueStats },
  distributions, holdScene, reboundScene,
  modes: { matches: modeMatches, oneOnOne, challengeShot: { attempts: challengeShot.attempts, action: challengeShot.action, invalid: challengeShot.invalidTransitions }, practiceShot: { attempts: practiceShot.attempts, action: practiceShot.action, invalid: practiceShot.invalidTransitions }, cupProfiles },
}))
console.log('keeper-scenes naturalness, techniques, hold/distributions, rebounds, long holds and modes passed')
