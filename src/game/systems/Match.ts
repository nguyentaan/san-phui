import { createStore } from 'zustand/vanilla'
import type { PitchConfig } from '../../shared/types/game'
import { CUP } from '../core/CupConfig'
import { getFieldBounds } from '../core/FieldBounds'
import { CHALLENGE_CONFIG, DIFFICULTY_CONFIG, SIZE_CONFIG, SPECIAL_CONFIG, type BlueSkill, type Difficulty } from '../core/GameConfig'
import { emit } from '../core/GameEvents'
import { playerName, type TeamSide } from '../core/Roster'
import { boundaryRestart, canScoreDirect, kickoffAfter, type Restart } from './Restarts'

export type MatchResult = 'goal' | 'save' | 'away' | 'miss'

/** The scorer of the latest goal, kept through the result phase for banners and celebrations. */
export interface MatchScorer {
  team: TeamSide
  number: number
  ownGoal: boolean
  name: string
}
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
  /** Bumped only when a new match, challenge, cup run or rematch starts; match intros watch it. */
  matchSerial: number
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
  challenge: { attempt: number; points: number; best: number; hit: boolean; record: boolean } | null
  /** Round of the neighbourhood cup, counted from 0. */
  cup: { round: number } | null
  chargingPass: boolean
  power: number
  /** Power of the challenge shot just taken, kept until the next one is ready. */
  struck: number | null
  aim: number
  /** Latest goal scorer, kept during the result phase and cleared on reset/new play/save/miss. */
  scorer: MatchScorer | null
  /** Every goal of this match, in order. */
  scorers: MatchScorer[]
  /** The special shot gauge, 0 to 100 in steps of 5. */
  energy: number
  /** Set while the close-up of a special shot holds the match still. */
  special: { number: number } | null
  /** Set at full time. */
  summary: MatchSummary | null
}

const MATCH_LENGTH = 180
const RESTART_LIMIT = 4
const AWAY_RESTART_DELAY = 2.2
/** Practice and the five-shot challenge keep the short pause; matches get the goal cinematic. */
const CELEBRATION_PRACTICE = 1.65
const CELEBRATION_MATCH = 2.8

// Above the store, which is made while this file loads.
const levelKey = 'san-phui-level'

/** The level chosen last time, or Vừa. */
export function readLevel(): Difficulty {
  try {
    const saved = localStorage.getItem(levelKey) ?? ''
    return Object.hasOwn(DIFFICULTY_CONFIG, saved) ? saved as Difficulty : 'normal'
  } catch {
    return 'normal' // Storage is optional.
  }
}

const store = createStore<MatchState>(() => ({
  phase: { kind: 'playing' }, matchSerial: 0, size: 5, difficulty: readLevel(), paused: false, number: 10,
  goals: 0, away: 0, saves: 0, clock: MATCH_LENGTH, seconds: RESTART_LIMIT, challenge: null, cup: null, chargingPass: false, power: 0, struck: null, aim: 0, scorer: null, energy: 0, special: null, summary: null,
  scorers: [],
}))

/** Read-only outside this file. Change the match through the commands below. */
export const match: Pick<typeof store, 'getState' | 'getInitialState' | 'subscribe'> = store

let elapsed = 0
let remaining = MATCH_LENGTH
// Counted here and published once at full time, so a match in play does not re-render the HUD.
let tally = { red: 0, blue: 0, tackles: 0, redTime: 0 }
/** The exact gauge and the time left of the close-up. */
let gauge = 0
let closeUp = 0

function enter(phase: Phase, changes: Partial<MatchState> = {}) {
  elapsed = 0
  // A change of phase always ends the close-up.
  store.setState({ special: null, ...changes, phase })
}

/** Fill red's gauge. Shooting practice stays full, and the challenge has none. */
function fill(amount: number) {
  const { size, challenge, energy } = store.getState()
  if (!size || challenge) return
  gauge = Math.min(100, gauge + amount)
  // Published in steps, so the HUD does not render each frame.
  const step = Math.floor(gauge / 5) * 5
  if (step !== energy) store.setState({ energy: step })
}

/** The special shot, if the gauge is full. The caller checks that the shooter has the ball. */
export function startSpecial() {
  const { phase, paused, energy, challenge, special, size, number } = store.getState()
  if (phase.kind !== 'playing' || paused || energy < 100 || challenge || special) return false
  gauge = size ? 0 : 100
  closeUp = SPECIAL_CONFIG.seconds
  store.setState({ energy: gauge, special: { number }, power: 0 })
  emit({ kind: 'special' })
  return true
}

export function tickSpecial(dt: number) {
  if (!store.getState().special || (closeUp -= dt) > 0) return
  store.setState({ special: null })
}

/** Start a new match, or shooting practice, from nil-nil. */
export const targets = [-1, 1, 1, -1, 1] as const
const bestKey = 'san-phui-five-shots'
const cupKey = 'san-phui-cup'

/** The side to aim for. Bonus shots repeat the five. */
export const targetFor = (attempt: number) => targets[attempt % targets.length]

/** Five shots, then on while every shot is perfect. */
export function challengeOver({ attempt, points }: { attempt: number; points: number }) {
  return attempt >= targets.length && points < attempt * 2
}

/** The opponent's level: the cup sets its own and leaves the player's choice alone. */
export function level(): Difficulty {
  const { cup, difficulty } = store.getState()
  return cup ? CUP[cup.round].difficulty : difficulty
}

/** The opponent's level as it plays with this many a side. */
export function blueSkill(size: number): BlueSkill {
  return { ...DIFFICULTY_CONFIG[level()], ...SIZE_CONFIG[size]?.[level()] }
}

/** How good the blue keeper is. Everyone meets the same one in the challenge, so scores can be compared. */
export function keeperSkill() {
  const { challenge } = store.getState()
  if (!challenge) return DIFFICULTY_CONFIG[level()].keeper
  const bonus = Math.max(0, challenge.attempt - targets.length)
  return Math.min(CHALLENGE_CONFIG.keeperMax, CHALLENGE_CONFIG.keeperStart + bonus * CHALLENGE_CONFIG.keeperStep)
}

/** A whole number from 0 to 999. Anything else in storage counts as 0. */
function readSaved(key: string) {
  try {
    const saved = localStorage.getItem(key) ?? ''
    return /^\d{1,3}$/.test(saved) ? Number(saved) : 0
  } catch {
    return 0 // Storage is optional.
  }
}

export function startChallenge() {
  const best = readSaved(bestKey)
  startMatch(0)
  gauge = 0
  store.setState({ energy: 0, challenge: { attempt: 0, points: 0, best, hit: false, record: false } })
}

/** Continue the cup from the saved round. */
export function startCup() {
  const round = readSaved(cupKey)
  startMatch(5)
  store.setState({ cup: { round: round < CUP.length ? round : 0 } })
}

/** A win moves on, and winning the final starts over. A loss repeats the round. */
function nextRound({ cup, goals, away }: MatchState) {
  return goals > away ? (cup!.round + 1) % CUP.length : cup!.round
}

export function setMode(size: number) {
  if (size === 0 && store.getState().challenge) return startMatch(0)
  if (size !== store.getState().size || store.getState().cup) startMatch(size)
}

function startMatch(size: number) {
  const matchSerial = store.getState().matchSerial + 1
  remaining = MATCH_LENGTH
  tally = { red: 0, blue: 0, tackles: 0, redTime: 0 }
  gauge = size ? 0 : 100
  enter({ kind: 'playing' }, { ...store.getInitialState(), size, difficulty: store.getState().difficulty, energy: gauge, matchSerial })
}

/** Takes effect at once, without restarting the match. */
export function setDifficulty(difficulty: Difficulty) {
  store.setState({ difficulty })
  try { localStorage.setItem(levelKey, difficulty) } catch { /* Storage is optional. */ }
}

/** Nothing is left to pause after full time. */
export function togglePause() {
  const { paused, phase } = store.getState()
  if (paused || phase.kind !== 'fullTime') store.setState({ paused: !paused })
}

/** Leaving the window pauses a match, but not shooting practice, unless a special shot is on its way. */
export function pauseMatch() {
  const { size, paused, special } = store.getState()
  if ((size || special) && !paused) togglePause()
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
  const state = store.getState()
  const { phase, size, challenge, cup, goals, away } = state
  // A golden goal: the celebration is over, and so is the match.
  if (cup && phase.kind === 'result' && remaining <= 0 && goals !== away) {
    finish()
    return kickoffAfter('')
  }
  if (cup && phase.kind === 'fullTime') {
    const round = nextRound(state)
    startMatch(size)
    store.setState({ cup: { round } })
    return kickoffAfter('')
  }
  if (challenge && phase.kind === 'result' && challengeOver(challenge)) {
    enter({ kind: 'fullTime' })
    return kickoffAfter('')
  }
  if (challenge && phase.kind === 'fullTime') {
    startChallenge()
    return kickoffAfter('')
  }
  // Asking for a new kickoff in open play gives it to blue, so R cannot rescue red.
  const forfeit = matchUnderway() && phase.kind !== 'result'
  const taker = phase.kind === 'restart' && phase.restart.kind === 'kickoff' ? phase.restart.team : forfeit ? -1 : 0
  if (phase.kind === 'fullTime') startMatch(size)
  else enter({ kind: 'playing' }, { number: 10, power: 0, struck: null, aim: 0, scorer: null })
  const next = kickoffAfter(phase.kind === 'result' ? phase.result : '')
  return taker ? { ...next, team: taker } : next
}

/** Signed touch id (`team * shirtNumber`) to scorer; unknown touches fall back to the scoring team's #10. */
function scorerFor(result: 'goal' | 'away', touchId?: number | null): MatchScorer {
  const scoring: TeamSide = result === 'goal' ? 1 : -1
  const id = typeof touchId === 'number' && Number.isFinite(touchId) ? Math.trunc(touchId) : 0
  if (!id) return { team: scoring, number: 10, ownGoal: false, name: playerName(scoring, 10) }
  const team: TeamSide = id > 0 ? 1 : -1
  const number = Math.abs(id)
  return { team, number, ownGoal: team !== scoring, name: playerName(team, number) }
}

export function score(result: MatchResult, goalZ = 0, touchId?: number | null) {
  const state = store.getState()
  if (state.phase.kind !== 'playing') return
  let challenge = state.challenge
  if (challenge) {
    const hit = result === 'goal' && goalZ * targetFor(challenge.attempt) >= 0.9
    const points = challenge.points + (hit ? 2 : result === 'goal' ? 1 : 0)
    const attempt = challenge.attempt + 1
    // Saved after every bonus shot too, so leaving halfway keeps the record.
    const best = attempt >= targets.length ? Math.max(points, challenge.best) : challenge.best
    const record = challenge.record || best > challenge.best
    if (best > challenge.best) {
      try { localStorage.setItem(bestKey, String(best)) } catch { /* Storage is optional. */ }
    }
    challenge = { attempt, points, best, hit, record }
  }
  const scorer = result === 'goal' || result === 'away' ? scorerFor(result, touchId) : null
  enter({ kind: 'result', result }, {
    challenge, scorer,
    scorers: scorer && state.size ? [...state.scorers, scorer] : state.scorers,
    away: state.away + Number(result === 'away'), goals: state.goals + Number(result === 'goal'),
    saves: state.saves + Number(result === 'save'), power: 0, aim: 0,
  })
  if (result === 'goal') fill(SPECIAL_CONFIG.goal)
  if (result === 'away') fill(SPECIAL_CONFIG.conceded)
  if (result === 'miss') return
  emit(result === 'save' ? { kind: 'save' } : { kind: 'goal', team: result === 'goal' ? 1 : -1 })
}

/** Also replaces a restart that timed out. */
export function beginRestart(restart: Restart) {
  if (playStopped()) return
  enter({ kind: 'restart', restart }, {
    power: 0, seconds: RESTART_LIMIT, scorer: null, ...(restart.kind === 'kickoff' && { number: 10 }),
  })
  // A keeper picking the ball up is normal play, so the referee stays quiet.
  if (restart.kind !== 'keeper') emit({ kind: 'whistle' })
}

export function resumePlay() {
  if (store.getState().phase.kind === 'restart') enter({ kind: 'playing' }, { power: 0 })
}

export function setControlled(number: number) {
  store.setState({ number })
}

export function setShot(shot: Partial<Pick<MatchState, 'power' | 'struck' | 'aim' | 'chargingPass'>>) {
  store.setState(shot)
}

/** Count a strike for the full-time summary and the gauge. The special shot does not fill it again. */
export function recordStrike(kind: 'kick' | 'pass' | 'tackle', team: number, special = false) {
  if (kind === 'kick') {
    tally[team > 0 ? 'red' : 'blue']++
    if (team > 0 && !special) fill(SPECIAL_CONFIG.shot)
  }
  if (kind === 'tackle') {
    tally.tackles++
    fill(SPECIAL_CONFIG.tackle)
  }
}

function finish() {
  const state = store.getState()
  // Saved now and not on the next kickoff, so a reload on the end card keeps the win.
  if (state.cup && state.goals > state.away) {
    try { localStorage.setItem(cupKey, String(nextRound(state))) } catch { /* Storage is optional. */ }
  }
  const { red, blue, tackles, redTime } = tally
  const possession = Math.round(100 * redTime / (MATCH_LENGTH - remaining))
  enter({ kind: 'fullTime' }, { clock: 0, power: 0, aim: 0, summary: { shots: { red, blue }, possession, tackles } })
  emit({ kind: 'fullTime' })
}

/** Advance the timer of the current phase. The match clock runs only while the ball is in play. */
export function tick(dt: number, lastTeam = 1) {
  if (store.getState().paused) return
  elapsed += dt
  const { phase, seconds, size, clock, cup, goals, away } = store.getState()
  if (phase.kind === 'playing' && size) {
    remaining -= dt
    if (lastTeam > 0) {
      tally.redTime += dt
      fill(dt * SPECIAL_CONFIG.perSecond)
    }
    // A level cup match plays on for a golden goal, with the clock held at 0.
    if (remaining <= 0 && !(cup && goals === away)) return finish()
    const left = Math.max(0, Math.ceil(remaining))
    if (left !== clock) {
      store.setState({ clock: left })
      if (left > 0 && left <= 10) emit({ kind: 'tick', left })
    }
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

/** Goal-result duration: 2.8 s in matches/cup (size > 0), 1.65 s in practice/challenge. */
export function celebrationDuration() {
  return store.getState().size > 0 ? CELEBRATION_MATCH : CELEBRATION_PRACTICE
}

/** Seconds spent in the current result phase, frozen while the match is paused. */
export function celebrationElapsed() {
  return store.getState().phase.kind === 'result' ? elapsed : 0
}

/** 0..1 progress through the current goal result, using Match's game-time clock. */
export function celebrationProgress() {
  if (store.getState().phase.kind !== 'result') return 0
  return Math.min(1, Math.max(0, elapsed / celebrationDuration()))
}

export function celebrationOver() {
  return store.getState().phase.kind === 'result' && elapsed >= celebrationDuration()
}

/** Judge one physics step: award a goal, or return the restart if the ball went out. */
export function judgeBall(prev: Point, next: Point, pitch: PitchConfig, radius: number,
  squad?: { untouched: Restart | null; lastTeam: number; lastTouchId?: number }): Restart | null {
  if (store.getState().phase.kind !== 'playing') return null
  const goal = crossesGoal(prev, next, pitch, radius) ? 1 :
    squad && crossesGoal(prev, next, pitch, radius, -1) ? -1 : 0
  if (goal && canScoreDirect(squad?.untouched, goal)) {
    const edge = getFieldBounds(pitch).halfLength + radius + pitch.lineWidth / 2
    const fraction = (goal * edge - prev.x) / (next.x - prev.x)
    score(goal === 1 ? 'goal' : 'away', prev.z + fraction * (next.z - prev.z), squad?.lastTouchId)
    return null
  }
  if (store.getState().challenge && next.x > getFieldBounds(pitch).halfLength + radius + pitch.lineWidth / 2) {
    score('miss')
  }
  const restart = squad ? boundaryRestart(prev, next, getFieldBounds(pitch), radius + pitch.lineWidth / 2, squad.lastTeam) : null
  return restart && goal ? { ...restart, reason: 'direct' } : restart
}

type Point = { x: number; y: number; z: number }

// Check the trailing edge at the instant the whole ball clears the line.
export function crossesGoal(prev: Point, next: Point, pitch: PitchConfig, radius: number, side = 1) {
  const line = getFieldBounds(pitch).halfLength + radius + pitch.lineWidth / 2
  if (side * prev.x > line || side * next.x <= line) return false
  const t = (side * line - prev.x) / (next.x - prev.x)
  return Math.abs(prev.z + (next.z - prev.z) * t) + radius < pitch.goalWidth / 2 &&
    prev.y + (next.y - prev.y) * t + radius < pitch.goalHeight
}
