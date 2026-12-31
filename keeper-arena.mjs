// Headless 5v5 pitch with only the ball and keepers active. Distances use the current pitch units.
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { Quaternion, Vector3 } from 'three'
import { createRig, withSeed, DT } from './match-sim.mjs'

const M = await import('./src/game/systems/Match.ts')
const { gameRuntime: g } = await import('./src/game/core/GameRuntime.ts')
const { strikeBall } = await import('./src/game/systems/BallControlSystem.ts')
const { inArea } = await import('./src/game/systems/Restarts.ts')
const { BALL_CONFIG: ballConfig } = await import('./src/game/core/AssetConfig.ts')
const { isValidKeeperTransition, saveConfig, saveStateFor } = await import('./src/game/systems/KeeperConfig.ts')

const strings = ['case', 'seed', 'difficulty', 'origin', 'direction', 'speed', 'height', 'spin', 'keeper']
const { values: options } = parseArgs({ options: {
  ...Object.fromEntries(strings.map(key => [key, { type: 'string' }])),
  trace: { type: 'boolean' },
} })
const seed = Number(options.seed ?? 1729)
const difficulty = options.difficulty ?? 'normal'
const chosen = options.case === undefined ? 0 : Number(options.case)
const custom = strings.slice(3).some(key => options[key] !== undefined)
const strict = !custom && difficulty === 'normal' && seed === 1729
assert(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'Seed must be an unsigned 32-bit integer')
assert(['easy', 'normal', 'hard'].includes(difficulty), 'Choose easy, normal or hard')
assert(chosen === 0 || Number.isInteger(chosen) && chosen >= 1 && chosen <= 14, 'Choose case 1-14')
assert(!custom || chosen, 'Specify --case for custom inputs')

function vector(key, count, fallback) {
  if (options[key] === undefined) return fallback
  const values = options[key].split(',').map(Number)
  assert(values.length === count && values.every(Number.isFinite), 'Expected ' + count + ' coordinates for --' + key)
  return values
}

// Each launch uses depth from the right goal, initial height and lateral position,
// followed by world-space velocity. Negative Z is left from the shooter's view.
const ground = ballConfig.radius + 0.01
const cases = [
  { id: 1, name: 'low left corner', initial: [10, ground, -4], velocity: [15, 0, 3.4], action: 'diveLowLeft', dive: true, save: true },
  { id: 2, name: 'low right corner', initial: [10, ground, -4], velocity: [15, 0, 8.6], action: 'diveLowRight', dive: true, save: true },
  { id: 3, name: 'high left corner', initial: [10, ground, 0], velocity: [16, 5.85, -3], action: 'diveHighLeft', dive: true, save: true },
  { id: 4, name: 'high right corner', initial: [10, ground, 0], velocity: [16, 5.85, 3], action: 'diveHighRight', dive: true, save: true },
  { id: 5, name: 'central chest shot', initial: [10, ground, 0], velocity: [14, 5, 0], action: 'standingCatch', save: true, catch: true },
  { id: 6, name: 'central ground shot', initial: [4, ground, 0], velocity: [5, 0, 0], action: 'lowCatch', save: true, catch: true },
  { id: 7, name: 'close-range 1v1', initial: [4.8, ground, 0], velocity: [13, 0, 1.2], action: 'spreadBlock', save: true },
  { id: 8, name: 'powerful shot parry', initial: [10, ground, 0], velocity: [19, 3, 0], action: 'parry', parry: true, save: true },
  { id: 9, name: 'unreachable shot', initial: [3, ground, 0], velocity: [20, 11, 12], goal: true },
  { id: 10, name: 'rebound after dive', initial: [10, ground, 0], velocity: [14, 0, 2.2], dive: true, rebound: true, save: true },
  { id: 11, name: 'shot while repositioning', initial: [10, ground, -4], velocity: [15, 0, 8.4], keeperZ: -0.4, save: true, reposition: true },
  { id: 12, name: 'shot outside goal', initial: [9, ground, 0], velocity: [14, 0, 6], wide: true },
  { id: 13, name: 'late contact after goal', initial: [0.15, 0.9, 0], velocity: [24, 0, 0], keeperX: 0.9, goal: true, late: true },
  { id: 14, name: 'outside area block', initial: [7.9, 0.75, 0.4], velocity: [6, 0, 0], keeperX: -7, boundary: true },
]

function run(id) {
  const fixture = cases[id - 1]
  const [name, initial, velocity] = [fixture.name, fixture.initial, fixture.velocity]
  const rig = createRig({ arena: true, size: 5, difficulty })
  const { ball, bounds, frame } = rig
  const { motion, x, rig: model } = rig.keepers[0]
  const line = bounds.halfLength
  const stats = {
    id, name, attempts: 0, saves: 0, catches: 0, parries: 0, goals: 0, falseSaves: 0,
    reactionsMs: [], positionErrors: [], preparationsMs: [], landingsMs: [], recoveriesMs: [],
    invalidTransitions: 0, contacts: 0, techniques: [], outcomes: [],
    shots: 0, updateUs: 0, frames: 0, states: [], phases: [], released: false, glove: false, lateContact: false,
    maxLockedStep: 0, sequenceErrors: 0, lockedWhileAction: true, reboundedDuringLock: false,
    maxGloveJump: 0, maxPelvisJump: 0, maxJointJump: 0,
    maxBoundaryGloveJump: 0, maxBoundaryPelvisJump: 0, maxBoundaryJointJump: 0, maxRootRoll: 0,
  }
  // Continuity sampling: glove and pelvis world positions plus major-joint world rotations.
  const joints = ['Hips', 'Spine', 'Head', 'LeftArm', 'RightArm', 'LeftForearm', 'RightForearm',
    'LeftThigh', 'RightThigh', 'LeftShin', 'RightShin'].map(name => model.root.getObjectByName(name))
  const previous = {
    gloves: [new Vector3(), new Vector3()],
    pelvis: new Vector3(),
    rotations: joints.map(() => new Quaternion()),
  }
  const current = new Quaternion()
  const snapshot = () => {
    previous.gloves[0].copy(model.sides[0].hand)
    previous.gloves[1].copy(model.sides[1].hand)
    previous.pelvis.copy(model.root.position)
    joints.forEach((joint, i) => joint.getWorldQuaternion(previous.rotations[i]))
  }
  let calls = 0, elapsed = 0
  const update = motion.update.bind(motion)
  motion.update = (...args) => {
    const startAdvance = motion.advance
    const start = performance.now()
    update(...args)
    elapsed += performance.now() - start
    calls++
    // Boundary fixtures place a stationary keeper beyond the normal movement limits.
    if (calls > 1 && !custom && (fixture.boundary || fixture.late)) motion.advance = startAdvance
  }
  try {
    frame()
    M.resumePlay()
    ball.setEnabled(true)
    g.fieldPlayers = []
    g.playerPosition.set(-line, 0, 0)
    g.playerFacing = Math.PI / 2
    motion.seed = seed
    const keeperX = fixture.keeperX ? line + fixture.keeperX : x
    const keeperZ = vector('keeper', 2, [keeperX, fixture.keeperZ ?? 0])[1]
    motion.advance = x - keeperX
    motion.z = keeperZ
    model.pose(motion, x)
    rig.keepers[0].body.setTranslation(model.center, true)
    rig.keepers[0].hands.forEach((body, i) => body.setTranslation(model.proxies[i].at, true))
    snapshot()
    const origin = vector('origin', 3, [line - initial[0], initial[1], initial[2]])
    origin[1] = Number(options.height ?? origin[1])
    const direction = new Vector3(...vector('direction', 3, velocity))
    const speed = Number(options.speed ?? direction.length())
    assert(Number.isFinite(speed) && speed >= 0 && (speed === 0 || direction.length()), 'Invalid speed or direction')
    assert(origin[1] >= ballConfig.radius, 'Ball height must be at least its radius')
    direction.setLength(speed)
    const spin = new Vector3(...vector('spin', 3, [0, 0, 0]))
    let shotFrame = 0, reactionFrame = -1, reacted = false, touched = false, released = false, lateContact = false
    let previousEvents = 0, previousContacts = 0
    let lastState = motion.state, lastPhase = motion.savePhase, lastZ = motion.z, lastAdvance = motion.advance, prevLateral = 0, prevForward = 0, prevMoveState = motion.state
    let saveAction = null, saveStates = [], savePhases = new Set(), saveSnapshots = [], saveHadLock = true, saveMaxStep = 0
    let shotRecords = [{ touched: false, goal: false, outcomes: [] }]
    let currentShot = 0
    let repositioned = false
    const states = new Set()
    const phases = new Set()
    const maxStepLimit = saveConfig.lateralDiveSpeed * DT * 1.35 + 1e-3

    function launch(at, v, tick, rebound = false) {
      ball.setTranslation(new Vector3(...at), true)
      if (v.lengthSq()) strikeBall(ball, 'kick', v)
      ball.setAngvel(spin, true)
      g.ballPosition.copy(ball.translation())
      g.ballVelocity.copy(ball.linvel())
      g.ballAngularVelocity.copy(spin)
      shotFrame = tick
      reactionFrame = -1
      reacted = touched = false
      stats.shots++
      shotRecords.push({ touched: false, goal: false, outcomes: [] })
      currentShot = shotRecords.length - 1
      if (rebound) stats.reboundedDuringLock = stats.reboundedDuringLock || motion.locked
    }
    launch(origin, direction, 0)
    let resolvedTick = -1

    for (let tick = 0; tick < 480; tick++) {
      const p = ball.translation()
      if (!custom && fixture.opponent && !touched) {
        g.playerPosition.set(p.x - 0.55, 0, p.z - 0.23)
        g.playerVelocity.copy(ball.linvel())
        g.playerFacing = Math.atan2(g.playerVelocity.x, g.playerVelocity.z)
        g.controllingBall = true
      }
      frame()
      const { phase } = M.match.getState()
      states.add(motion.state)
      for (const value of motion.savePhases) savePhases.add(value)
      phases.add(motion.savePhase)
      // Pose continuity: world jumps of gloves/pelvis, major-joint rotation jumps and state-boundary pops.
      const gloveJump = Math.max(
        previous.gloves[0].distanceTo(model.sides[0].hand),
        previous.gloves[1].distanceTo(model.sides[1].hand))
      const pelvisJump = previous.pelvis.distanceTo(model.root.position)
      let jointJump = 0
      joints.forEach((joint, i) => {
        joint.getWorldQuaternion(current)
        jointJump = Math.max(jointJump, previous.rotations[i].angleTo(current))
        previous.rotations[i].copy(current)
      })
      previous.gloves[0].copy(model.sides[0].hand)
      previous.gloves[1].copy(model.sides[1].hand)
      previous.pelvis.copy(model.root.position)
      stats.maxGloveJump = Math.max(stats.maxGloveJump, gloveJump)
      stats.maxPelvisJump = Math.max(stats.maxPelvisJump, pelvisJump)
      stats.maxJointJump = Math.max(stats.maxJointJump, jointJump)
      if (motion.state !== lastState || motion.savePhase !== lastPhase) {
        stats.maxBoundaryGloveJump = Math.max(stats.maxBoundaryGloveJump, gloveJump)
        stats.maxBoundaryPelvisJump = Math.max(stats.maxBoundaryPelvisJump, pelvisJump)
        stats.maxBoundaryJointJump = Math.max(stats.maxBoundaryJointJump, jointJump)
      }
      stats.maxRootRoll = Math.max(stats.maxRootRoll,
        Math.abs(model.root.rotation.x), Math.abs(model.root.rotation.z))

      if (motion.events !== previousEvents) {
        reactionFrame = tick
        previousEvents = motion.events
        reacted = false
      }
      if (reactionFrame >= 0 && !reacted && motion.reaction === 0) {
        if ((tick - reactionFrame + 1) * DT >= motion.delay) stats.reactionsMs.push(Math.round((tick - reactionFrame + 1) * DT * 1000))
        reacted = true
      }
      if (motion.state !== lastState) {
        if (!isValidKeeperTransition(lastState, motion.state)) stats.invalidTransitions++
        if (saveAction) saveStates.push(motion.state)
      }
      // Save sequence bookkeeping: commit, lock, phases and no teleport.
      if (motion.technique && !saveAction) {
        saveAction = motion.technique
        stats.techniques.push(saveAction)
        saveStates = [motion.state]
        savePhases = new Set(motion.savePhases)
        saveHadLock = motion.locked
        saveMaxStep = 0
        const ideal = motion.view.position(rig.pitch.goalWidth, motion.ratings, motion.skill, 0)
        stats.positionErrors.push(Math.hypot(motion.z - ideal.lateral, motion.advance + line - x - ideal.depth))
        if (motion.reaction > 0 || lastState === 'RECOVERY' || motion.state !== 'PREPARE_SAVE' || !motion.locked) stats.invalidTransitions++
        repositioned = repositioned || prevMoveState === 'TRACKING' || prevMoveState === 'POSITIONING' || Math.abs(prevLateral) > 0.1 || Math.abs(prevForward) > 0.1
      } else if (saveAction && motion.technique && motion.technique !== saveAction) {
        stats.sequenceErrors++
      }
      if (saveAction && motion.locked) {
        if (!motion.technique) stats.sequenceErrors++
        saveHadLock = saveHadLock && motion.locked
        const stepZ = Math.abs(motion.z - lastZ), stepX = Math.abs(motion.advance - lastAdvance)
        saveMaxStep = Math.max(saveMaxStep, stepZ)
        stats.maxLockedStep = Math.max(stats.maxLockedStep, stepZ)
        if (stepZ > maxStepLimit || stepX > 0.01) stats.sequenceErrors++
      }
      if (saveAction && !motion.technique) {
        const actionState = saveStateFor(saveAction)
        const expected = [actionState, 'LANDING', 'RECOVERY']
        let cursor = -1
        for (const state of saveStates) {
          if (cursor + 1 < expected.length && state === expected[cursor + 1]) cursor++
        }
        if (cursor !== expected.length - 1) stats.sequenceErrors++
        if (!saveHadLock) stats.sequenceErrors++
        if (motion.state !== 'READY' && motion.state !== 'HOLDING_BALL') stats.sequenceErrors++
        if (!shotRecords.some(record => record.goal)) {
          // Expected save phases from preparation through recovery; very late boundary cases can be shorter.
          for (const value of ['preparation', 'pushOff', 'extension', 'contact', 'landing', 'recovery']) {
            if (!savePhases.has(value) && !custom) stats.sequenceErrors++
          }
        }
        saveSnapshots.push({ action: saveAction, states: [...saveStates], phases: [...savePhases] })
        const plan = motion.savePlan
        stats.preparationsMs.push(plan.preparation * 1000)
        stats.landingsMs.push(plan.landing * 1000)
        stats.recoveriesMs.push(plan.recovery * 1000)
        saveAction = null
        saveStates = []
      }
      if (options.trace && (lastState !== motion.state || motion.contacts !== previousContacts)) {
        console.log(id, tick, motion.state, motion.savePhase, motion.selectedAction ?? '-', ball.translation(), motion.outcome)
      }
      prevLateral = motion.lateral
      prevForward = motion.forward
      prevMoveState = motion.state
      lastZ = motion.z
      lastAdvance = motion.advance
      lastState = motion.state
      lastPhase = motion.savePhase

      if (motion.contacts !== previousContacts) {
        touched = true
        const shot = shotRecords[currentShot]
        shot.touched = true
        const outcome = motion.outcome ?? 'block'
        stats.outcomes.push(outcome)
        shot.outcomes.push(outcome)
        if (outcome === 'parry') stats.parries++
        if (outcome === 'catch') stats.catches++
        if (!custom && fixture.boundary) {
          stats.glove = model.proxies.some((proxy, i) => proxy.part === 'glove' &&
            ball.collider(0).contactCollider(rig.keepers[0].hands[i].collider(0), 0.06))
          assert(!inArea(ball.translation(), -1, bounds) || custom, name)
          resolvedTick = tick
        }
        previousContacts = motion.contacts
      }
      if (phase.kind === 'result') {
        if (phase.result === 'goal' || phase.result === 'away') shotRecords[currentShot].goal = true
        if (resolvedTick < 0) resolvedTick = tick
        if (!custom && fixture.late && motion.attempts === 0) {
          for (let after = 0; after < 10 && !lateContact; after++) {
            frame()
            lateContact = [rig.keepers[0].body, ...rig.keepers[0].hands].some(body =>
              ball.collider(0).contactCollider(body.collider(0), 0))
          }
          assert.equal(M.match.getState().goals, 1, name)
          break
        }
      }
      if (phase.kind === 'restart' && phase.restart.kind === 'keeper' && !touched && motion.attempts === 0) stats.falseSaves++
      if (g.strikeTeam === -1) released = true
      if (!custom && fixture.rebound && stats.shots === 1 && touched && phase.kind === 'playing' &&
          motion.technique?.startsWith('dive') && ball.linvel().x < 0) {
        // A striker returns the live rebound while the keeper is still committed.
        shotRecords[currentShot].rebound = true
        launch(new Vector3().copy(ball.translation()).toArray(), new Vector3(12, 1, -4), tick, true)
        continue
      }
      // Keep stepping until any committed save finishes landing and recovery.
      if (motion.locked) continue
      if (!custom && fixture.boundary) {
        if (resolvedTick >= 0 && tick > resolvedTick) break
        if (resolvedTick >= 0) continue
        continue
      }
      if (resolvedTick >= 0) {
        if (phase.kind === 'restart' && phase.restart.kind === 'keeper' && phase.restart.team === -1 && !released) continue
        break
      }
      if (!fixture.save && !fixture.goal && !fixture.wide && !custom) {
        // A live rebound or deflection that leaves the area can end without a goal.
        if (stats.shots === 1 && tick - shotFrame > 140) break
      } else if (fixture.goal && phase.kind !== 'result' && tick - shotFrame > 120) break
      else if (fixture.wide && tick - shotFrame > 120) break
      else if (custom && tick - shotFrame > 240) break
    }
    stats.attempts = motion.attempts
    for (const record of shotRecords) if (record.touched && !record.goal) {
      // A save is any keeper contact that stops the ball crossing the goal line.
      stats.saves++
    }
    stats.goals = shotRecords.filter(record => record.goal).length
    stats.contacts = motion.contacts
    stats.updateUs = Math.round(elapsed * 1000 / Math.max(1, calls))
    stats.frames = calls
    stats.positionErrors = stats.positionErrors.map(error => Number(error.toFixed(3)))
    stats.states = [...states]
    stats.phases = [...phases].filter(value => value !== 'none')
    stats.released = released
    stats.lateContact = lateContact
    stats.repositioned = repositioned
    stats.saveSequences = saveSnapshots
    // Any success criteria attached to the fixture.
    assert.equal(stats.falseSaves, 0, name)
    assert.equal(stats.invalidTransitions, 0, name)
    assert.equal(stats.sequenceErrors, 0, name)
    assert.equal(motion.invalidTransitions, 0, name)
    assert(!stats.outcomes.includes('spill'), `${name}: soft spill outcome`)
    assert(stats.catches <= stats.contacts && stats.saves <= stats.shots, name)
    assert(stats.maxGloveJump <= 0.7, `${name}: glove jumped ${stats.maxGloveJump.toFixed(3)} m in one frame`)
    assert(stats.maxPelvisJump <= 0.7, `${name}: pelvis jumped ${stats.maxPelvisJump.toFixed(3)} m in one frame`)
    assert(stats.maxJointJump <= 0.9, `${name}: joint rotated ${stats.maxJointJump.toFixed(3)} rad in one frame`)
    assert(stats.maxBoundaryGloveJump <= 0.7, `${name}: boundary glove pop ${stats.maxBoundaryGloveJump.toFixed(3)} m`)
    assert(stats.maxBoundaryPelvisJump <= 0.7, `${name}: boundary pelvis pop ${stats.maxBoundaryPelvisJump.toFixed(3)} m`)
    assert(stats.maxBoundaryJointJump <= 0.9, `${name}: boundary joint pop ${stats.maxBoundaryJointJump.toFixed(3)} rad`)
    assert.ok(stats.maxRootRoll < 1e-9, `${name}: keeper root rolled sideways ${stats.maxRootRoll}`)
    if (!custom) {
      // Rule invariants hold at every profile and seed.
      if (fixture.wide) assert.equal(stats.goals, 0, name)
      if (fixture.wide || fixture.id === 9) assert.equal(stats.attempts, 0, `${name}: keeper should not dive`)
      if (fixture.id === 9) assert.equal(stats.contacts, 0, name)
      if (fixture.id === 9 || fixture.id === 13) assert.equal(stats.goals, 1, name)
      if (fixture.late) assert(lateContact && stats.contacts === 0, name)
      if (fixture.boundary) assert(stats.contacts > 0 && stats.outcomes[0] === 'block' && stats.catches === 0, name)
      // The reference profile is the reproducible technical regression set.
      if (strict) {
        if (fixture.action) assert(stats.techniques.includes(fixture.action), `${name}: action ${fixture.action} missing in ${stats.techniques}`)
        if (fixture.dive) assert(stats.techniques.some(a => a.startsWith('dive')), `${name}: no dive action`)
        if (fixture.save) assert(stats.saves > 0, `${name}: not saved`)
        if (fixture.catch) assert(stats.catches > 0 && stats.released, `${name}: not caught and released`)
        if (fixture.parry) assert(stats.parries > 0, `${name}: no parry outcome`)
        if (fixture.reposition) assert(repositioned, `${name}: keeper was not repositioning`)
        if (fixture.rebound) {
          assert(stats.shots >= 2, `${name}: rebound was not struck`)
          assert(stats.reboundedDuringLock, `${name}: rebound did not arrive during the committed dive`)
          assert.equal(stats.goals, 0, name)
        }
      }
    }
    return stats
  } finally {
    rig.dispose()
  }
}

const results = []
for (let id = 1; id <= cases.length; id++) {
  if (!chosen || chosen === id) results.push(withSeed(seed, () => run(id)))
}
const total = key => results.reduce((sum, result) => sum + result[key], 0)
const max = key => results.length ? Number(Math.max(...results.map(result => result[key])).toFixed(3)) : null
const mean = key => {
  const samples = results.flatMap(result => result[key])
  return samples.length ? Number((samples.reduce((a, b) => a + b, 0) / samples.length).toFixed(3)) : null
}
console.log(JSON.stringify({
  seed, difficulty, cases: results.length, attempts: total('attempts'), saves: total('saves'),
  catches: total('catches'), parries: total('parries'), goals: total('goals'), falseSaves: total('falseSaves'),
  invalidTransitions: total('invalidTransitions'), sequenceErrors: total('sequenceErrors'),
  meanReactionMs: mean('reactionsMs'), meanPositionError: mean('positionErrors'),
  meanUpdateUs: Math.round(results.reduce((sum, r) => sum + r.updateUs * r.frames, 0) / Math.max(1, total('frames'))),
  meanPreparationMs: mean('preparationsMs'), meanLandingMs: mean('landingsMs'), meanRecoveryMs: mean('recoveriesMs'),
  maxGloveJump: max('maxGloveJump'), maxPelvisJump: max('maxPelvisJump'), maxJointJump: max('maxJointJump'),
  maxBoundaryGloveJump: max('maxBoundaryGloveJump'), maxBoundaryPelvisJump: max('maxBoundaryPelvisJump'),
  maxBoundaryJointJump: max('maxBoundaryJointJump'), maxRootRoll: max('maxRootRoll'),
}))
