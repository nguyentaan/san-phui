import { createStore } from 'zustand/vanilla'
import type { PitchConfig } from '../../shared/types/game'
import { getFieldBounds } from '../core/FieldBounds'
import type { Difficulty } from '../core/GameConfig'
import { emit } from '../core/GameEvents'
import { boundaryRestart, canScoreDirect, kickoffAfter, type Restart } from './Restarts'

export type MatchResult = 'goal' | 'save' | 'away'
export type Phase =
  | { kind: 'playing' }
  | { kind: 'restart'; restart: Restart }
  | { kind: 'result'; result: MatchResult }
  | { kind: 'fullTime' }

export interface MatchSummary {
  shots: { red: number; blue: number }
  /** Red's share of the time in play, as a whole percentage. */
  possession: number
  tackles: number
}

export interface MatchState {
  phase: Phase
  /** Players per side. Zero is shooting practice. */
  size: number
  difficulty: Difficulty
  /** Separate from the phase, which must resume unchanged. */
  paused: boolean
  /** Shirt number of the player under human control. */
  number: number
  goals: number
  away: number
  saves: number
  /** Whole seconds left in the match. Shooting practice has no clock. */
  clock: number
  /** Whole seconds left to take the restart. */
  seconds: number
  power: number
  aim: number
  /** Set at full time. */
  summary: MatchSummary | null
}

const MATCH_LENGTH = 180
const RESTART_LIMIT = 4
const AWAY_RESTART_DELAY = 1.25
const CELEBRATION = 1.65

const store = createStore<MatchState>(() => ({
  phase: { kind: 'playing' }, size: 5, difficulty: 'normal', paused: false, number: 10,
  goals: 0, away: 0, saves: 0, clock: MATCH_LENGTH, seconds: RESTART_LIMIT, power: 0, aim: 0, summary: null,
}))

/** Read-only outside this file. Change the match through the commands below. */
export const match: Pick<typeof store, 'getState' | 'getInitialState' | 'subscribe'> = store

let elapsed = 0
let remaining = MATCH_LENGTH
// Counted here and published once at full time, so a match in play does not re-render the HUD.
let tally = { red: 0, blue: 0, tackles: 0, redTime: 0 }

function enter(phase: Phase, changes: Partial<MatchState> = {}) {
  elapsed = 0
  store.setState({ ...changes, phase })
}

/** Start a new match, or shooting practice, from nil-nil. */
export function setMode(size: number) {
  if (size !== store.getState().size) startMatch(size)
}

function startMatch(size: number) {
  remaining = MATCH_LENGTH
  tally = { red: 0, blue: 0, tackles: 0, redTime: 0 }
  enter({ kind: 'playing' }, { ...store.getInitialState(), size, difficulty: store.getState().difficulty })
}

/** Takes effect at once, without restarting the match. */
export function setDifficulty(difficulty: Difficulty) {
  store.setState({ difficulty })
}

/** Nothing is left to pause after full time. */
export function togglePause() {
  const { paused, phase } = store.getState()
  if (paused || phase.kind !== 'fullTime') store.setState({ paused: !paused })
}

/** Leaving the window pauses a match, but not shooting practice. */
export function pauseMatch() {
  const { size, paused } = store.getState()
  if (size && !paused) togglePause()
}

/** Changing the mode now would throw away a match in progress. */
export function matchUnderway() {
  const { size, phase } = store.getState()
  return size > 0 && remaining < MATCH_LENGTH && phase.kind !== 'fullTime'
}

/** Play is over until the next kickoff. */
export function playStopped() {
  const { kind } = store.getState().phase
  return kind === 'result' || kind === 'fullTime'
}

/** Return the kickoff that follows the current phase. After full time this is a rematch; otherwise the score and clock stay. */
export function resetPlay(): Restart {
  const { phase, size } = store.getState()
  // Asking for a new kickoff in open play gives it to blue, so R cannot rescue red.
  const forfeit = matchUnderway() && phase.kind !== 'result'
  const taker = phase.kind === 'restart' && phase.restart.kind === 'kickoff' ? phase.restart.team : forfeit ? -1 : 0
  if (phase.kind === 'fullTime') startMatch(size)
  else enter({ kind: 'playing' }, { number: 10, power: 0, aim: 0 })
  const next = kickoffAfter(phase.kind === 'result' ? phase.result : '')
  return taker ? { ...next, team: taker } : next
}

export function score(result: MatchResult) {
  const state = store.getState()
  if (state.phase.kind !== 'playing') return
  enter({ kind: 'result', result }, {
    away: state.away + Number(result === 'away'), goals: state.goals + Number(result === 'goal'),
    saves: state.saves + Number(result === 'save'), power: 0, aim: 0,
  })
  emit(result === 'save' ? { kind: 'save' } : { kind: 'goal', team: result === 'goal' ? 1 : -1 })
}

/** Also replaces a restart that timed out. */
export function beginRestart(restart: Restart) {
  if (playStopped()) return
  enter({ kind: 'restart', restart }, {
    power: 0, seconds: RESTART_LIMIT, ...(restart.kind === 'kickoff' && { number: 10 }),
  })
  // A keeper picking the ball up is normal play, so the referee stays quiet.
  if (restart.kind !== 'keeper') emit({ kind: 'whistle' })
}

export function resumePlay() {
  if (store.getState().phase.kind === 'restart') enter({ kind: 'playing' })
}

export function setControlled(number: number) {
  store.setState({ number })
}

export function setShot(shot: Partial<Pick<MatchState, 'power' | 'aim'>>) {
  store.setState(shot)
}

/** Count a strike for the full-time summary. */
export function recordStrike(kind: 'kick' | 'pass' | 'tackle', team: number) {
  if (kind === 'kick') tally[team > 0 ? 'red' : 'blue']++
  if (kind === 'tackle') tally.tackles++
}

/** Advance the timer of the current phase. The match clock runs only while the ball is in play. */
export function tick(dt: number, lastTeam = 1) {
  elapsed += dt
  const { phase, seconds, size, clock } = store.getState()
  if (phase.kind === 'playing' && size) {
    remaining -= dt
    if (lastTeam > 0) tally.redTime += dt
    if (remaining <= 0) {
      const { red, blue, tackles, redTime } = tally
      const possession = Math.round(100 * redTime / (MATCH_LENGTH - remaining))
      enter({ kind: 'fullTime' }, { clock: 0, power: 0, aim: 0, summary: { shots: { red, blue }, possession, tackles } })
      return emit({ kind: 'fullTime' })
    }
    if (Math.ceil(remaining) !== clock) store.setState({ clock: Math.ceil(remaining) })
  }
  if (phase.kind !== 'restart' || phase.restart.kind === 'kickoff') return
  const left = Math.max(0, Math.ceil(RESTART_LIMIT - elapsed))
  if (left !== seconds) store.setState({ seconds: left })
}

export function restartTimedOut() {
  const { phase } = store.getState()
  return phase.kind === 'restart' && phase.restart.kind !== 'kickoff' && elapsed >= RESTART_LIMIT
}

export function awayRestartReady() {
  const { phase } = store.getState()
  return phase.kind === 'restart' && phase.restart.team < 0 && elapsed >= AWAY_RESTART_DELAY
}

export function celebrationOver() {
  return store.getState().phase.kind === 'result' && elapsed >= CELEBRATION
}

/** Judge one physics step: award a goal, or return the restart if the ball went out. */
export function judgeBall(prev: Point, next: Point, pitch: PitchConfig, radius: number,
  squad?: { untouched: Restart | null; lastTeam: number }): Restart | null {
  if (store.getState().phase.kind !== 'playing') return null
  const goal = crossesGoal(prev, next, pitch, radius) ? 1 :
    squad && crossesGoal(prev, next, pitch, radius, -1) ? -1 : 0
  if (goal && canScoreDirect(squad?.untouched, goal)) {
    score(goal === 1 ? 'goal' : 'away')
    return null
  }
  const restart = squad ? boundaryRestart(prev, next, getFieldBounds(pitch), radius, squad.lastTeam) : null
  return restart && goal ? { ...restart, reason: 'direct' } : restart
}

type Point = { x: number; y: number; z: number }

// Check the trailing edge at the instant the whole ball clears the line.
export function crossesGoal(prev: Point, next: Point, pitch: PitchConfig, radius: number, side = 1) {
  const line = getFieldBounds(pitch).halfLength + radius
  if (side * prev.x >= line || side * next.x < line) return false
  const t = (side * line - prev.x) / (next.x - prev.x)
  return Math.abs(prev.z + (next.z - prev.z) * t) + radius < pitch.goalWidth / 2 &&
    prev.y + (next.y - prev.y) * t + radius < pitch.goalHeight
}
