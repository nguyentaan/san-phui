import type { Restart } from './Restarts'
import { createStore } from 'zustand/vanilla'
import type { PitchConfig } from '../../shared/types/game'
import { getFieldBounds } from '../core/FieldBounds'

export const duel = createStore(() => ({
  seconds: 4, restart: null as Restart | null, number: 10,
  size: 5, away: 0, goals: 0, saves: 0, result: '' as '' | 'goal' | 'save' | 'away',
  power: 0, aim: 0,
}))

export function finish(result: 'goal' | 'save' | 'away') {
  const state = duel.getState()
  if (state.result) return
  duel.setState({
    result, away: state.away + Number(result === 'away'), goals: state.goals + Number(result === 'goal'),
    saves: state.saves + Number(result === 'save'), power: 0, aim: 0,
  })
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

export function keeperStep(z: number, ball: Point, velocity: Point, x: number, width: number, dt: number) {
  const flight = velocity.x > 3 ? (x - ball.x) / velocity.x : Infinity
  const tracking = flight > 0 && flight < 0.30
  const target = tracking ? ball.z + velocity.z * flight : ball.z * Math.min(0.48, 1.1 / Math.max(1, x - ball.x))
  const limit = width / 2 - 0.35
  const step = (tracking ? 2.65 : 1.9) * dt
  return Math.max(-limit, Math.min(limit, z + Math.max(-step, Math.min(step, target - z))))
}