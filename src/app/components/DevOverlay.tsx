import { useCallback, useEffect, useRef, useState } from 'react'
import { gameRuntime } from '../../game/core/GameRuntime'
import { getDevScene } from '../../game/core/DevInspector'
import type { KeeperMotion } from '../../game/systems/KeeperMotion'
import { match } from '../../game/systems/Match'
import { MODES } from './modes'
import './devOverlay.css'

type Vec3Like = { x: number; y: number; z: number }

interface DevFieldPlayer {
  side: number
  number?: number
  x: number
  z: number
  facing?: number
  animation?: { current?: string } | string
  cooldown?: number
  active?: boolean
  receiver?: boolean
}

interface DevRestartLike {
  kind: string
  team: number
  x: number
  z: number
  reason?: string
}

interface SnapshotExtras {
  tick: number
  fps: number
  frameMs: number
  homeVelocity: Vec3Like | null
  awayVelocity: Vec3Like | null
}

const round = (value: number, digits = 2) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null
const vec = (value: Vec3Like, digits = 2) => ({ x: round(value.x, digits), y: round(value.y, digits), z: round(value.z, digits) })
const numberText = (value: number | null | undefined, digits = 2) =>
  typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—'
const vecText = (value: { x: number | null; y: number | null; z: number | null } | null) =>
  value ? `(${numberText(value.x)}, ${numberText(value.y)}, ${numberText(value.z)})` : '—'
const restartObject = (value: DevRestartLike | null | undefined) =>
  value ? { kind: value.kind, team: value.team, x: round(value.x), z: round(value.z), reason: value.reason ?? null } : null

/** Read every value the dev overlay shows without touching simulation or match state. */
function buildSnapshot(extras: SnapshotExtras) {
  const state = match.getState()
  const phase = state.phase
  const restart = phase.kind === 'restart' ? phase.restart : null
  const runtime = gameRuntime
  // Optional bridge fields: a squad snapshot may be published later; read safely and stay null when absent.
  const extrasRuntime = runtime as unknown as { untouched?: DevRestartLike | null; violation?: DevRestartLike | null }
  const players = (runtime.fieldPlayers as unknown as ReadonlyArray<DevFieldPlayer>).map(player => {
    const animation = typeof player.animation === 'string' ? player.animation : player.animation?.current ?? null
    return {
      side: player.side,
      number: player.number ?? null,
      x: round(player.x),
      z: round(player.z),
      facing: typeof player.facing === 'number' ? round(player.facing, 3) : null,
      animation,
      active: typeof player.active === 'boolean' ? player.active : null,
      receiver: typeof player.receiver === 'boolean' ? player.receiver : null,
    }
  })
  const keeper = (motion: KeeperMotion | null, position: Vec3Like | null, velocity: Vec3Like | null) => {
    if (!motion) return null
    return {
      state: motion.state,
      previousState: motion.previousState,
      savePhase: motion.savePhase,
      locked: motion.locked,
      technique: motion.technique,
      lastSaveAction: motion.lastSaveAction,
      outcome: motion.outcome,
      attempts: motion.attempts,
      contacts: motion.contacts,
      delivery: motion.delivery,
      windup: round(motion.windup, 3),
      z: round(motion.z, 3),
      y: round(motion.y, 3),
      advance: round(motion.advance, 3),
      lateral: round(motion.lateral, 3),
      reach: round(motion.reach, 3),
      position: position ? vec(position, 3) : null,
      velocity: velocity ? vec(velocity, 3) : null,
    }
  }
  let renderer: Record<string, number> | null = null
  try {
    const bridge = getDevScene()
    if (bridge) {
      const info = bridge.gl.info
      renderer = {
        calls: info.render.calls,
        triangles: info.render.triangles,
        lines: info.render.lines,
        points: info.render.points,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        programs: info.programs?.length ?? 0,
      }
    }
  } catch {
    renderer = null
  }
  const mode = state.challenge ? '5 cú sút' : state.cup ? `Giải khu phố (trận ${state.cup.round + 1})` : MODES[state.size] ?? `size ${state.size}`
  const humanSpeed = Math.hypot(runtime.playerVelocity.x, runtime.playerVelocity.z)
  const ballSpeed = Math.hypot(runtime.ballVelocity.x, runtime.ballVelocity.y, runtime.ballVelocity.z)
  return {
    tick: extras.tick,
    fps: round(extras.fps, 1),
    frameMs: round(extras.frameMs, 2),
    viewport: { width: window.innerWidth, height: window.innerHeight, dpr: round(window.devicePixelRatio, 2) },
    match: {
      phase: phase.kind,
      result: phase.kind === 'result' ? phase.result : null,
      restart: restartObject(restart),
      matchSerial: state.matchSerial,
      size: state.size,
      mode,
      difficulty: state.difficulty,
      challenge: state.challenge,
      cup: state.cup,
      clock: state.size > 0 ? state.clock : null,
      // Restart countdown was removed from MatchState; keep reading it optionally for older/newer states.
      seconds: phase.kind === 'restart' ? (state as unknown as { seconds?: number }).seconds ?? null : null,
      number: state.number,
      paused: state.paused,
      special: state.special,
      goals: state.goals,
      away: state.away,
      saves: state.saves,
      power: state.power,
      aim: state.aim,
      chargingPass: state.chargingPass,
      energy: state.energy,
      scorer: state.scorer,
      summary: state.summary,
    },
    ball: {
      position: vec(runtime.ballPosition, 3),
      velocity: vec(runtime.ballVelocity, 3),
      speed: round(ballSpeed, 2),
      angularVelocity: vec(runtime.ballAngularVelocity, 3),
    },
    human: {
      position: vec(runtime.playerPosition, 3),
      velocity: vec(runtime.playerVelocity, 3),
      speed: round(humanSpeed, 2),
      facing: round(runtime.playerFacing, 3),
      sprinting: runtime.isSprinting,
      action: runtime.action,
      actionTime: round(runtime.actionTime, 3),
      controllingBall: runtime.controllingBall,
      strikeKind: runtime.strikeKind,
      charging: runtime.charging,
      shotPower: round(runtime.shotPower, 3),
      passPower: round(runtime.passPower, 3),
      shotStyle: runtime.shotStyle,
      shotAim: runtime.shotAim,
      lofted: runtime.lofted,
      throughPass: runtime.throughPass,
    },
    restart: {
      kind: restart?.kind ?? null,
      team: restart?.team ?? null,
      x: restart ? round(restart.x) : null,
      z: restart ? round(restart.z) : null,
      reason: restart?.reason ?? null,
      kickoffTeam: runtime.kickoffTeam,
      untouched: restartObject(extrasRuntime.untouched),
      violation: restartObject(extrasRuntime.violation),
    },
    keepers: {
      // `keeperPosition` starts at the (100, 0, 0) "no keeper" sentinel until the away keeper's first physics step.
      home: keeper(runtime.homeMotion, runtime.homeMotion ? runtime.homeKeeperPosition : null, extras.homeVelocity),
      away: keeper(runtime.awayMotion, runtime.awayMotion && runtime.keeperPosition.x < 50 ? runtime.keeperPosition : null, extras.awayVelocity),
    },
    players,
    renderer,
  }
}

type DevSnapshot = ReturnType<typeof buildSnapshot>

function formatSnapshot(snapshot: DevSnapshot): string {
  const m = snapshot.match
  const h = snapshot.human
  const b = snapshot.ball
  const r = snapshot.restart
  const lines = [
    `#${snapshot.tick}  ${numberText(snapshot.fps, 1)} fps  ${numberText(snapshot.frameMs)} ms  ${snapshot.viewport.width}x${snapshot.viewport.height}@${numberText(snapshot.viewport.dpr)}`,
    `match   phase=${m.phase}${m.result ? `(${m.result})` : ''}  mode=${m.mode}  size=${m.size}  difficulty=${m.difficulty}  serial=${m.matchSerial}`,
    `        challenge=${m.challenge ? `#${m.challenge.attempt}/${m.challenge.points}pts` : 'no'}  cup=${m.cup ? `R${m.cup.round + 1}` : 'no'}  clock=${m.clock === null ? '—' : `${Math.floor(m.clock / 60)}:${String(m.clock % 60).padStart(2, '0')}`}  seconds=${m.seconds ?? '—'}`,
    `        number=#${m.number}  paused=${m.paused}  special=${m.special ? 'yes' : 'no'}  energy=${m.energy}`,
    `score   red=${m.goals}  blue=${m.away}  saves=${m.saves}  power=${m.power}  aim=${m.aim}  chargingPass=${m.chargingPass}`,
    `ball    pos=${vecText(b.position)}  vel=${vecText(b.velocity)}  speed=${numberText(b.speed)}`,
    `human   pos=${vecText(h.position)}  vel=${vecText(h.velocity)}  speed=${numberText(h.speed)}  facing=${numberText(h.facing, 3)}  sprint=${h.sprinting}`,
    `        action=${h.action ?? 'none'}  controllingBall=${h.controllingBall}  strikeKind=${h.strikeKind ?? 'none'}  charging=${h.charging}`,
    `        power=${numberText(h.shotPower, 3)}  passPower=${numberText(h.passPower, 3)}  shotStyle=${h.shotStyle}  shotAim=${h.shotAim ?? '—'}  lofted=${h.lofted}  through=${h.throughPass}`,
    `restart kind=${r.kind ?? '—'}  team=${r.team ?? '—'}  pos=${r.x === null ? '—' : `(${numberText(r.x)}, ${numberText(r.z)})`}  reason=${r.reason ?? '—'}`,
    `        kickoffTeam=${r.kickoffTeam}  untouched=${r.untouched ? r.untouched.kind : 'n/a'}  violation=${r.violation ? r.violation.kind : 'n/a'}`,
  ]
  const keeperText = (label: string, k: DevSnapshot['keepers']['home']) => k
    ? `keeper ${label} state=${k.state}  phase=${k.savePhase}  locked=${k.locked}  action=${k.lastSaveAction ?? k.technique ?? '—'}  z=${numberText(k.z)}  adv=${numberText(k.advance)}  pos=${vecText(k.position)}  vel=${vecText(k.velocity)}`
    : `keeper ${label} none`
  lines.push(keeperText('home', snapshot.keepers.home), keeperText('away', snapshot.keepers.away))
  const receivers = snapshot.players.filter(player => player.receiver).map(player => `${player.side > 0 ? 'R' : 'B'}${player.number ?? '?'}`)
  lines.push(`squad   players=${snapshot.players.length}  receiver=${receivers.length ? receivers.join(',') : '—'}`)
  for (const player of snapshot.players) {
    lines.push(`  ${player.side > 0 ? 'R' : 'B'} #${String(player.number ?? '?').padEnd(2)}  x=${numberText(player.x).padStart(6)}  z=${numberText(player.z).padStart(6)}  f=${player.facing === null ? '  — ' : `${numberText(player.facing * 180 / Math.PI, 0).padStart(4)}°`}  anim=${player.animation ?? '—'}${player.active ? '  active' : ''}`)
  }
  const ren = snapshot.renderer
  lines.push(ren
    ? `renderer calls=${ren.calls}  tris=${ren.triangles}  geom=${ren.geometries}  tex=${ren.textures}  programs=${ren.programs}`
    : 'renderer n/a')
  return lines.join('\n')
}

/**
 * Read-only live inspection overlay for `?dev=1` (open state lives in MatchPage so the pause menu shares it).
 * One requestAnimationFrame loop writes textContent; no per-frame React state.
 * Toggle with Backquote (`), the close button, or the DEV chip. It never calls match commands or mutates runtime values.
 */
export function DevOverlay({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [copyStatus, setCopyStatus] = useState('')
  const pre = useRef<HTMLPreElement>(null)
  const snapshot = useRef<DevSnapshot | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'Backquote' || event.repeat) return
      event.preventDefault()
      onOpenChange(!open)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open) return
    let frame = 0
    let windowStart = performance.now()
    let windowFrames = 0
    let tick = 0
    let fps = 0
    let frameMs = 0
    let painted = 0
    let previousSample = 0
    const previous = { home: null as Vec3Like | null, away: null as Vec3Like | null }

    const paint = (now: number) => {
      frame = requestAnimationFrame(paint)
      tick++
      windowFrames++
      if (now - windowStart >= 400) {
        fps = windowFrames * 1000 / Math.max(1, now - windowStart)
        frameMs = (now - windowStart) / windowFrames
        windowFrames = 0
        windowStart = now
      }
      if (painted && now - painted < 100) return
      const dt = previousSample ? Math.min(0.5, Math.max(0.001, (now - previousSample) / 1000)) : 0
      previousSample = now
      painted = now
      const homePos = gameRuntime.homeMotion ? gameRuntime.homeKeeperPosition : null
      const awayPos = gameRuntime.awayMotion && gameRuntime.keeperPosition.x < 50 ? gameRuntime.keeperPosition : null
      const velocity = (current: Vec3Like | null, before: Vec3Like | null): Vec3Like | null =>
        current && before && dt > 0
          ? { x: (current.x - before.x) / dt, y: (current.y - before.y) / dt, z: (current.z - before.z) / dt }
          : null
      const homeVelocity = velocity(homePos, previous.home)
      const awayVelocity = velocity(awayPos, previous.away)
      previous.home = homePos ? { x: homePos.x, y: homePos.y, z: homePos.z } : null
      previous.away = awayPos ? { x: awayPos.x, y: awayPos.y, z: awayPos.z } : null
      const next = buildSnapshot({ tick, fps, frameMs, homeVelocity, awayVelocity })
      snapshot.current = next
      if (pre.current) pre.current.textContent = formatSnapshot(next)
    }
    frame = requestAnimationFrame(paint)
    return () => cancelAnimationFrame(frame)
  }, [open])

  const copyJson = useCallback(async () => {
    const data = snapshot.current
    if (!data) return
    const text = JSON.stringify(data, null, 2)
    try {
      await navigator.clipboard.writeText(text)
      setCopyStatus('Đã copy JSON')
    } catch {
      try {
        const area = document.createElement('textarea')
        area.value = text
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        const copied = document.execCommand('copy')
        area.remove()
        setCopyStatus(copied ? 'Đã copy JSON' : 'Không copy được')
      } catch {
        setCopyStatus('Không copy được')
      }
    }
  }, [])

  if (!open) {
    return <button type="button" className="dev-chip" onClick={() => onOpenChange(true)}
      aria-label="Mở bảng kiểm tra dev (phím dấu huyền)">DEV</button>
  }

  return (
    <aside className="dev-overlay" data-dev-overlay aria-label="Bảng kiểm tra dev" role="complementary">
      <header className="dev-head">
        <strong>DEV</strong>
        <span className="dev-key">` ẩn/hiện</span>
        <button type="button" className="dev-btn" onClick={copyJson}>Copy JSON</button>
        <button type="button" className="dev-btn dev-close" onClick={() => onOpenChange(false)} aria-label="Đóng bảng dev">×</button>
      </header>
      {copyStatus && <p className="dev-status" aria-live="polite">{copyStatus}</p>}
      <pre ref={pre} className="dev-lines" />
    </aside>
  )
}
