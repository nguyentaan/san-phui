// Whole matches without a browser, through the game's own ball rules (BallStep).
// check-duel.mjs uses it, and so can balance work.
import { registerHooks } from 'node:module'
import R from '@dimforge/rapier3d-compat'
registerHooks({resolve(id,ctx,next) {
  return next(id.startsWith('.') && !id.endsWith('.ts') && ctx.parentURL?.endsWith('.ts') ? id+'.ts' : id,ctx)
},load(url,ctx,next) {
  const module = next(url,ctx)
  if (url.endsWith('/GameRuntime.ts')) return {...module,source:module.source.toString().replace('import.meta.env.DEV','false')}
  return module
}})
// The keeper rig only needs a canvas that accepts drawing calls.
globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) }
const load = path => import('./src/game/' + path)
const M = await load('systems/Match.ts')
const { BallStep } = await load('systems/BallStep.ts')
const { Squad } = await load('systems/Squad.ts')
const { KeeperMotion } = await load('systems/KeeperMotion.ts')
const { KEEPER_BODY } = await load('systems/KeeperConfig.ts')
const { createKeeper } = await load('entities/player/KeeperRig.ts')
const { aimAtGoal } = await load('systems/BallControlSystem.ts')
const { trySpecial } = await load('systems/KickControl.ts')
const { updateMovement, separatePlayers, defendRestart, returnRestartTaker } = await load('systems/MovementSystem.ts')
const { keeperRestart, groundRestart, restartTakerPose } = await load('systems/Restarts.ts')
const { gameRuntime: g } = await load('core/GameRuntime.ts')
const { DEFAULT_PITCH, PLAYER_CONFIG, SET_PIECE_CONFIG, pitchFor } = await load('core/GameConfig.ts')
const { BALL_CONFIG: b } = await load('core/AssetConfig.ts')
const { getFieldBounds } = await load('core/FieldBounds.ts')
const { getMapConfig } = await load('maps/MapRegistry.ts')
const { ACTION_DURATION } = await load('entities/player/PlayerAnimations.ts')
await R.init()

export const DT = 1 / 60
const random = Math.random
const BODY_Y = PLAYER_CONFIG.height / 2
const still = () => ({ move: { x: 0, z: 0 }, strike: null })
const fresh = Object.entries(g).map(([key, value]) => [key, value?.isVector3 ? value.clone() : value])

/** Run `fn` with a repeatable Math.random. */
export function withSeed(seed, fn) {
  const real = Math.random
  let s = seed >>> 0
  Math.random = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 2 ** 32)
  try { return fn() } finally { Math.random = real }
}

/** The colliders and per-frame calls of GameScene. Size 0 is the five-shot challenge. */
export function createRig({ size = 5, arena = false, difficulty = 'normal' } = {}) {
  for (const [key, value] of fresh) {
    if (value?.isVector3) g[key].copy(value)
    else g[key] = value
  }
  M.setMode(0)
  if (size) { M.setMode(size) } else { M.startChallenge() }
  M.setDifficulty(difficulty)
  const pitch = pitchFor(DEFAULT_PITCH, size), bounds = getFieldBounds(pitch)
  const { halfLength, halfWidth } = bounds
  const spawn = size ? getMapConfig().spawnPoints.player : { x: halfLength - 10.5, z: 0 }
  const squad = size ? new Squad(size) : undefined
  const world = new R.World({ x: 0, y: -9.81, z: 0 }), events = new R.EventQueue(true)
  world.timestep = DT
  const names = new Map()
  const add = (body, shape, name) => {
    const collider = world.createCollider(shape, body)
    names.set(collider.handle, name)
    return collider
  }
  const fixed = () => world.createRigidBody(R.RigidBodyDesc.fixed())
  const kinematic = (x, y, z) => world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z))

  const ground = fixed(), l = halfLength + Math.max(1.2, pitch.goalDepth + 0.85), w = halfWidth + 1.2
  for (const [hx, hy, hz, x, y, z] of [[l + 1, 0.1, w + 1, 0, -0.1, 0], [l, 1.5, 0.12, 0, 1.5, -w],
    [l, 1.5, 0.12, 0, 1.5, w], [0.12, 1.5, w, -l, 1.5, 0], [0.12, 1.5, w, l, 1.5, 0]]) {
    add(ground, R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z), 'pitch-bounds')
  }
  const { goalWidth, goalHeight, goalDepth } = pitch
  for (const side of [-1, 1]) {
    const goal = fixed(), x = side * halfLength
    add(goal, R.ColliderDesc.cuboid(0.035, goalHeight / 2, goalWidth / 2).setTranslation(x + side * (goalDepth + 0.64), goalHeight / 2, 0)
      .setRestitution(0).setRestitutionCombineRule(R.CoefficientCombineRule.Min), 'goal-net')
    const mid = x + side * goalDepth / 2
    add(goal, R.ColliderDesc.cuboid(goalDepth / 2, 0.025, goalWidth / 2).setTranslation(mid, goalHeight + 0.04, 0), 'goal-net')
    for (const edge of [-1, 1]) {
      add(goal, R.ColliderDesc.cuboid(goalDepth / 2, goalHeight / 2, 0.025)
        .setTranslation(mid, goalHeight / 2, edge * (goalWidth / 2 + 0.04)), 'goal-net')
    }
    for (const z of [-goalWidth / 2, goalWidth / 2]) {
      add(goal, R.ColliderDesc.cylinder(goalHeight / 2, 0.06).setTranslation(x, goalHeight / 2, z), 'goal-frame')
    }
    add(goal, R.ColliderDesc.cylinder(goalWidth / 2, 0.06).setTranslation(x, goalHeight, 0)
      .setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }), 'goal-frame')
  }

  const ball = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(spawn.x + 0.75, b.radius + 0.03, spawn.z)
    .setLinearDamping(b.linearDamping).setAngularDamping(b.angularDamping).setCcdEnabled(true))
  const ballCollider = world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass).setFriction(b.friction)
    .setRestitution(b.restitution).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), ball)
  const human = kinematic(spawn.x, BODY_Y, spawn.z)
  const humanCollider = add(human, R.ColliderDesc.capsule(Math.max(0.01, (PLAYER_CONFIG.height - PLAYER_CONFIG.radius * 2) / 2), PLAYER_CONFIG.radius), 'human-player')
  const bots = (squad?.players ?? []).map(p => {
    const body = kinematic(p.x, 0, p.z)
    // Shirt numbers move with control, so the name is read at contact time.
    add(body, R.ColliderDesc.capsule(0.35, 0.32).setTranslation(0, 0.67, 0), () => String(p.side * p.number))
    return body
  })
  if (arena) {
    human.setEnabled(false)
    bots.forEach(body=>body.setEnabled(false))
    if (squad) squad.update = () => {}
  }
  const keepers = [size !== 1 && halfLength - 1, size >= 2 && 1 - halfLength].filter(Boolean).map(x => {
    // Three.js draws object ids from Math.random: keep the model's size out of the match's seed.
    const seeded = Math.random
    Math.random = random
    const rig = createKeeper(), body = kinematic(x, KEEPER_BODY.centerY, 0)
    Math.random = seeded
    add(body, R.ColliderDesc.capsule(KEEPER_BODY.halfHeight, KEEPER_BODY.radius).setCollisionGroups(0x00020001), x < 0 ? 'home-keeper' : 'goalkeeper')
    const hands = rig.proxies.map(proxy => {
      const hand = kinematic(x,0.7,0)
      add(hand, R.ColliderDesc.ball(proxy.radius).setCollisionGroups(0x00020001)
        .setRestitution(proxy.part === 'glove' ? 0.48 : 0.22), (x < 0 ? 'home-' : 'away-')+proxy.part)
      return hand
    })
    const motion = new KeeperMotion()
    motion.line = halfLength
    motion.halfWidth = halfWidth
    motion.height = goalHeight
    if (x < 0) g.homeMotion = motion
    else g.awayMotion = motion
    return { x, rig, body, hands, motion }
  })

  const rules = new BallStep(pitch, [spawn.x + 0.75, spawn.z], b.radius, squad)
  const state = { position: { ...spawn }, velocity: { x: 0, z: 0 }, facing: Math.PI / 2 }
  let action = null, initial = true, time = 0, afterCloseUp = false

  // The parts of ChibiPlayer that change the match. It owns the reset after a goal, so that is copied here.
  function playerStep(control) {
    const { phase } = M.match.getState()
    const restart = phase.kind === 'restart' ? phase.restart : null
    const result = phase.kind === 'result'
    const reset = initial
    initial = false
    // Mirror ChibiPlayer: the red throw-in/corner taker's body cannot deflect the ball during setup and launch.
    const deadBall = restart ?? squad?.untouched
    const shieldTaker = !reset && !!squad && !!deadBall && deadBall.team === 1 &&
      (deadBall.kind === 'line' || deadBall.kind === 'corner') &&
      (!!restart || Math.hypot(g.ballPosition.x - deadBall.x, g.ballPosition.z - deadBall.z) < SET_PIECE_CONFIG.shieldRadius)
    humanCollider.setCollisionGroups(shieldTaker ? 0 : 0xffffffff)
    // Clear the previous frame's scripted keeper direction before recording this frame's input.
    g.keeperMove = null
    // Mirror ChibiPlayer's near-ball switching assist before the handoff block, so the handoff
    // the assist sets is consumed in this same playerStep (ChibiPlayer consumes it the same frame).
    const canSwitch = phase.kind === 'playing' && !reset && !action && !g.charging && !squad?.holdingStep
    if (squad) squad.updateSwitchAssist(g.ballPosition, g.playerPosition, DT, canSwitch && !g.controllingBall)
    g.switchAssistTarget = squad?.switchAssistTargetNumber ?? 0
    g.switchAssistCooldown = squad?.switchCooldown ?? 0
    g.switchAssistCount = squad?.assistSwitchCount ?? 0
    if (squad?.handoff && !reset) {
      const next = squad.takeHandoff()
      Object.assign(state, { position: { x: next.x, z: next.z }, facing: next.facing, velocity: { x: 0, z: 0 } })
      action = null
      g.ballActionConsumed = false
      g.playerPosition.set(next.x, BODY_Y, next.z)
      g.playerVelocity.set(0, 0, 0)
      human.setTranslation({ x: next.x, y: BODY_Y, z: next.z }, true)
    }
    const input = control(rig)
    const publish = () => {
      g.playerPosition.set(state.position.x, BODY_Y, state.position.z)
      g.playerFacing = state.facing
      g.isSprinting = true
      human.setNextKinematicTranslation({ x: state.position.x, y: BODY_Y, z: state.position.z })
    }
    if (restart && squad && !reset) {
      action = null
      g.action = null
      if (restart.team < 0) {
        defendRestart(state, input.move, true, DT, bounds, restart, squad.players)
      } else {
        const keeperHold = squad.hasKeepers && keeperRestart(restart)
        if (keeperHold && (input.move?.x || input.move?.z)) g.keeperMove = { x: input.move.x, z: input.move.z }
        const origin = keeperHold ? { x: g.ballPosition.x, z: g.ballPosition.z } : restart
        const lofted = !keeperHold && input.strike === 'pass' && input.lofted === true
        const through = !keeperHold && input.strike === 'pass' && input.through === true
        if (lofted || through) {
          g.lofted = lofted
          g.throughPass = through
          g.passPower = lofted ? 0.5 : 0.72
        }
        const angle = squad.aimRestart(restart, input.move, through, input.strike === 'kick', origin)
        state.velocity = { x: 0, z: 0 }
        if (groundRestart(restart, squad.hasKeepers)) {
          const pose = restartTakerPose(restart, angle)
          state.position = { x:pose.x, z:pose.z }
          state.facing = pose.facing
        } else if (!keeperHold) state.facing = angle
        g.shotAngle = angle
        g.action = input.strike
      }
      g.playerVelocity.set(state.velocity.x, 0, state.velocity.z)
      publish()
      return
    }
    if (restart) afterCloseUp = false
    if (input.special && !restart && !result && !action && !squad?.holdingStep &&
        trySpecial(state.facing, squad?.hasKeepers ?? true)) {
      afterCloseUp = true
      state.velocity = { x: 0, z: 0 }
      g.playerVelocity.set(0, 0, 0)
      publish()
      return
    }
    if (result) M.tick(DT)
    if (reset || M.celebrationOver()) {
      action = null
      g.kickoffTeam = M.resetPlay().team
      if (M.match.getState().phase.kind === 'fullTime') return
      Object.assign(g, { resetBall: true, charging: false, shotPower: 0, curveTime: 0, passPower: 0.5, lofted: false, throughPass: false })
      Object.assign(state, { position: { ...spawn }, velocity: { x: 0, z: 0 }, facing: Math.PI / 2 })
      human.setTranslation({ ...spawn, y: BODY_Y }, true)
    } else if (result || phase.kind === 'fullTime') {
      return
    } else if (afterCloseUp) {
      afterCloseUp = false
      action = { name: 'kick', time: 0, special: true }
      g.ballActionConsumed = false
      Object.assign(g, { shotPower: 1, shotStyle: 'normal' })
    } else if (input.strike && !action && !squad?.holdingStep && g.controllingBall) {
      action = { name: input.strike, time: 0 }
      g.ballActionConsumed = false
      if (input.strike === 'kick') Object.assign(g, { shotPower: input.power, shotStyle: 'normal' })
    }
    // Hold the shooter's feet through the special wind-up until the ball is struck at contact.
    const specialWindup = !!action?.special && !g.ballActionConsumed
    if (size && !reset && !result && !(squad.holdingStep && squad.untouched?.team === 1)) {
      if (specialWindup) {
        state.velocity = { x: 0, z: 0 }
      } else if (!returnRestartTaker(state, DT, bounds)) {
        updateMovement(state, input.move, true, DT, halfLength, halfWidth, g.controllingBall)
        separatePlayers(state, squad.players, bounds)
      }
      g.playerVelocity.set(state.velocity.x, 0, state.velocity.z)
    }
    if (action?.name !== 'kick' || action.time === 0 || action.special) {
      aimAtGoal(g.ballPosition, halfLength, goalWidth, input.aim ?? 0, squad && !squad.hasKeepers ? state.facing : undefined, action?.special)
    }
    if (action) {
      action.time += DT
      if (action.time >= ACTION_DURATION[action.name]) action = null
    }
    g.action = action?.name ?? null
    g.actionTime = action?.time ?? 0
    g.specialShot = !!action?.special && !g.ballActionConsumed
    publish()
    if (g.resetBall) g.playerVelocity.set(0, 0, 0)
  }

  /** One frame in the game's order. `contacts` adds body names to the ball's contacts of this frame. */
  function frame(control = still, contacts = []) {
    // The close-up holds everything still.
    if (M.match.getState().special) return M.tickSpecial(DT)
    time += DT
    // Physics runs first: one step a frame at 60 frames a second.
    rules.beforePhysics(ball, DT)
    const stopped = M.playStopped()
    for (const { x, rig, body, hands, motion } of keepers) {
      // Freeze keepers during the goal result/full time so kickoff state does not depend on result duration.
      if (!stopped) motion.update(g, Math.abs(x), goalWidth, DT, stopped, x < 0 ? 1 : M.keeperSkill(), x < 0 ? 1 : -1)
      rig.pose(motion, x)
      const gloves = x < 0 ? g.homeHands : g.awayHands
      gloves.lerpVectors(rig.sides[0].hand, rig.sides[1].hand, 0.5)
      ;(x > 0 ? g.keeperPosition : g.homeKeeperPosition).copy(rig.center)
      body.setNextKinematicTranslation(rig.center)
      body.setNextKinematicRotation(rig.bodyQuaternion)
      hands.forEach((hand, i) => hand.setNextKinematicTranslation(rig.proxies[i].at))
    }
    world.step(events)
    rules.afterPhysics(ball)
    // The library hands out contacts after the frame's physics steps, so after the goal check.
    const touched = []
    events.drainCollisionEvents((first, second, started) => {
      if (started) touched.push(names.get(first === ballCollider.handle ? second : first))
    })
    for (const name of [...touched, ...contacts]) rules.touched(ball, typeof name === 'function' ? name() : name)
    if (!arena || initial) playerStep(control)
    rules.step(ball, DT, time)
    // FieldBot moves its body after the game steps.
    squad?.players.forEach((p, i) => {
      const body = bots[i], at = body.translation(), target = { x: p.x, y: 0, z: p.z }
      if (p.snap || Math.hypot(at.x - p.x, at.z - p.z) > 2) {
        body.setTranslation(target, true)
        p.snap = false
      }
      body.setNextKinematicTranslation(target)
    })
  }

  function dispose() {
    events.free()
    world.free()
  }
  const rig = { ball, keepers, squad, pitch, bounds, state, frame, dispose }
  return rig
}

/** A simple red player: chase the ball, run at goal, shoot when the line is open, pass under pressure. */
export function redPlayer(random = Math.random) {
  // It sees the ball this many frames late, as a person would.
  const LAG = 14, RANGE = 9
  const seen = []
  let restart, waited = 0, delay = 0, wobble = 0
  return ({ squad, pitch, bounds, state }) => {
    const { phase } = M.match.getState()
    if (phase.kind === 'restart') {
      if (phase !== restart) {
        restart = phase
        waited = 0
        // Now and then it dawdles past the time limit.
        delay = random() < 0.1 ? 5 : 0.5 + random() * 1.5
      }
      waited += DT
      return { ...still(), strike: phase.restart.team === 1 && waited >= delay ? 'pass' : null }
    }
    if (phase.kind !== 'playing' || (squad.holdingStep && squad.untouched?.team === 1)) return still()
    seen.push([g.ballPosition.x, g.ballPosition.z])
    if (seen.length > LAG) seen.shift()
    const [bx, bz] = g.controllingBall ? [g.ballPosition.x, g.ballPosition.z] : seen[0]
    const out = still()
    let x = bx - state.position.x + g.ballVelocity.x * 0.15, z = bz - state.position.z + g.ballVelocity.z * 0.15
    if (g.controllingBall) {
      const gap = bounds.halfLength - bx, toGoal = Math.hypot(gap, bz)
      if (random() < 0.03) wobble = (random() - 0.5) * 1.6
      x = gap / toGoal
      z = -bz / toGoal + wobble
      for (const q of squad.players) {
        if (q.side > 0) continue
        const dx = bx - q.x, dz = bz - q.z, d = Math.hypot(dx, dz)
        if (d >= 3.2) continue
        const push = (3.2 - d) * 0.9 / Math.max(d, 0.2)
        x += dx * push * 0.4
        z += (dz || 0.3) * push
      }
      if (Math.abs(bz) > 7.6) z -= Math.sign(bz) * 1.2
      // Without keepers the shot goes where the player faces.
      const sx = squad.hasKeepers ? gap / toGoal : Math.sin(state.facing)
      const sz = squad.hasKeepers ? -bz / toGoal : Math.cos(state.facing)
      const open = sx > 0.2 && Math.abs(bz + gap * sz / sx) < pitch.goalWidth / 2 - 0.15 &&
        squad.players.every(q => q.side > 0 || q.x < bx - 0.2 || Math.abs((q.x - bx) * sz - (q.z - bz) * sx) > 0.6)
      if (gap < RANGE && open) Object.assign(out, { strike: 'kick', power: 0.3 + random() * 0.5, aim: random() < 0.5 ? -1 : 1 })
      else if (g.defenderGap < 1.3 && random() < 0.06) out.strike = 'pass'
    }
    // Arrow keys give eight directions.
    if (Math.hypot(x, z) > 0.2) {
      const angle = Math.round(Math.atan2(x, z) / (Math.PI / 4)) * Math.PI / 4
      out.move = { x: Math.sin(angle), z: Math.cos(angle) }
    }
    return out
  }
}

/** Never shoots: passes its restarts, then runs the ball at the middle of the goal. */
export function runInPlayer() {
  let waited = 0
  return ({ bounds, state }) => {
    const { phase } = M.match.getState()
    if (phase.kind === 'restart') {
      waited += DT
      const go = phase.restart.team === 1 && waited > 0.7
      if (go) waited = 0
      return { ...still(), strike: go ? 'pass' : null }
    }
    const ball = g.ballPosition
    const x = g.controllingBall ? bounds.halfLength + 0.5 - ball.x : ball.x - state.position.x
    const z = g.controllingBall ? -ball.z : ball.z - state.position.z
    const angle = Math.round(Math.atan2(x, z) / (Math.PI / 4)) * Math.PI / 4
    return { ...still(), move: { x: Math.sin(angle), z: Math.cos(angle) } }
  }
}

/** Play one match of 1 to 5 a side to full time. `onFrame` sees the rig after every frame. */
export function playMatch({ size = 5, seed = 1, difficulty = 'normal', onFrame, player = redPlayer } = {}) {
  return withSeed(seed, () => {
    const rig = createRig({ size, difficulty }), control = player()
    try {
      // A match is 180 s of play. The limit stops a stuck one.
      for (let i = 0; i < 900 / DT && M.match.getState().phase.kind !== 'fullTime'; i++) {
        rig.frame(control)
        onFrame?.(rig)
      }
      const { phase, goals, away, clock, summary } = M.match.getState()
      return { fullTime: phase.kind === 'fullTime', goals, away, clock, ...summary }
    } finally {
      rig.dispose()
    }
  })
}
