import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useStore } from 'zustand'
import { match, celebrationDuration, celebrationElapsed } from '../../game/systems/Match'
import { GOAL_CAMERA_IMPACT_DURATION } from '../../game/camera/GoalCamera'
import { gameRuntime } from '../../game/core/GameRuntime'
import { CUP } from '../../game/core/CupConfig'
import { playerName } from '../../game/core/Roster'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (value: number) => {
  const t = clamp(value, 0, 1)
  return t * t * (3 - 2 * t)
}

const STREAKS = [
  { angle: -18, length: 36, colour: 'white' },
  { angle: 12, length: 52, colour: 'cyan' },
  { angle: 38, length: 28, colour: 'white' },
  { angle: 64, length: 44, colour: 'gold' },
  { angle: 96, length: 32, colour: 'white' },
  { angle: 130, length: 50, colour: 'cyan' },
  { angle: 158, length: 30, colour: 'white' },
  { angle: 188, length: 46, colour: 'gold' },
  { angle: 216, length: 34, colour: 'white' },
  { angle: 244, length: 40, colour: 'cyan' },
  { angle: 282, length: 28, colour: 'white' },
  { angle: 316, length: 48, colour: 'gold' },
] as const

export function GoalMoment() {
  const phase = useStore(match, state => state.phase)
  const paused = useStore(match, state => state.paused)
  const scorer = useStore(match, state => state.scorer)
  const root = useRef<HTMLDivElement>(null)
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  const { size, goals, away, cup } = match.getState()
  const isGoal = size > 0 && phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away')
  const home = phase.kind === 'result' && phase.result === 'goal'
  const team = home ? 'Đội đỏ' : cup ? CUP[cup.round].name : 'Đội xanh'
  const number = scorer?.number ?? 10
  const name = (scorer?.name ?? playerName(home ? 1 : -1, number)).toUpperCase()
  const ownGoal = !!scorer?.ownGoal
  const description = `VÀO!!! ${ownGoal ? `Phản lưới, ${team} hưởng lợi` : `${team} ghi bàn`}. #${number} ${name}. Tỉ số ${goals} – ${away}.`
  const duration = celebrationDuration()
  const elapsed = celebrationElapsed()
  const impactEnd = Math.min(GOAL_CAMERA_IMPACT_DURATION, duration)

  useEffect(() => {
    if (!isGoal) return
    const element = root.current
    if (!element) return
    let frame = 0
    const paint = () => {
      frame = requestAnimationFrame(paint)
      const state = match.getState()
      const time = celebrationElapsed()
      const total = Math.max(0.01, celebrationDuration())
      const end = Math.min(GOAL_CAMERA_IMPACT_DURATION, total)
      const progress = clamp(time / total, 0, 1)
      // Impact layer: quick flash, decaying shake and a one-way burst that hands over to the hero card.
      const impactIn = clamp(time / 0.05, 0, 1)
      const impactOut = 1 - smooth(clamp((time - (end - 0.1)) / 0.2, 0, 1))
      const impactOpacity = reduced ? 0 : impactIn * impactOut
      const flash = reduced ? 0 : clamp(time / 0.02, 0, 1) * Math.max(0, 1 - time / 0.26) * 0.88
      const shake = reduced ? 0 : Math.exp(-time * 6.5) * 7
      const shakeX = Math.sin(time * 67) * shake
      const shakeY = Math.sin(time * 73 + 1.1) * shake * 0.7
      const burstScale = reduced ? 1 : lerp(0.72, 1.32, smooth(clamp(time / Math.max(0.1, end), 0, 1)))
      // Hero layer: manga title slams in, then the scorer card slides up and both hold until the whistle.
      const heroIn = reduced ? smooth(clamp(time / 0.35, 0, 1)) : smooth(clamp((time - (end - 0.14)) / 0.3, 0, 1))
      const heroOut = 1 - smooth(clamp((time - (total - 0.32)) / 0.32, 0, 1))
      const heroOpacity = heroIn * heroOut
      const titleClock = clamp((time - (end - 0.05)) / 0.42, 0, 1)
      const titleSettle = clamp((time - (end + 0.28)) / 0.3, 0, 1)
      const titleScale = reduced ? 1 : lerp(0.5, 1.08, smooth(titleClock)) - 0.08 * smooth(titleSettle)
      const titleRotate = reduced ? -3 : lerp(-12, -4, smooth(titleClock))
      const cardClock = smooth(clamp((time - (end + 0.14)) / 0.36, 0, 1))
      const cardShift = reduced ? 0 : lerp(88, 0, cardClock)
      const cardOpacity = reduced ? 1 : clamp((time - (end + 0.1)) / 0.24, 0, 1)
      const style = element.style
      style.setProperty('--goal-play', state.paused ? 'paused' : 'running')
      style.setProperty('--goal-progress', progress.toFixed(4))
      // Screen-space focus of the real ball/impact point, projected by the goal camera.
      style.setProperty('--burst-x', `${gameRuntime.goalFocusX.toFixed(2)}%`)
      style.setProperty('--burst-y', `${gameRuntime.goalFocusY.toFixed(2)}%`)
      style.setProperty('--impact-opacity', impactOpacity.toFixed(3))
      style.setProperty('--flash-opacity', flash.toFixed(3))
      style.setProperty('--impact-scale', burstScale.toFixed(3))
      style.setProperty('--shake-x', `${shakeX.toFixed(2)}px`)
      style.setProperty('--shake-y', `${shakeY.toFixed(2)}px`)
      style.setProperty('--hero-opacity', heroOpacity.toFixed(3))
      style.setProperty('--title-scale', titleScale.toFixed(3))
      style.setProperty('--title-rotate', `${titleRotate.toFixed(2)}deg`)
      style.setProperty('--card-shift', `${cardShift.toFixed(1)}px`)
      style.setProperty('--card-alpha', cardOpacity.toFixed(3))
      element.dataset.phase = time < end ? 'impact' : 'hero'
    }
    paint()
    return () => cancelAnimationFrame(frame)
  }, [isGoal, reduced])

  if (!isGoal) return null
  const style = {
    '--goal-duration': `${duration}s`,
    '--goal-elapsed': `${elapsed}s`,
    '--goal-play': paused ? 'paused' : 'running',
    '--burst-x': `${gameRuntime.goalFocusX}%`,
    '--burst-y': `${gameRuntime.goalFocusY}%`,
  } as CSSProperties

  return (
    <div ref={root} className="goal-moment" data-side={home ? 'red' : 'blue'}
      data-paused={paused ? 'true' : 'false'} data-reduced={reduced ? 'true' : 'false'}
      data-phase={elapsed < impactEnd ? 'impact' : 'hero'}
      role="status" aria-live="assertive" aria-label={description} style={style}>
      <div className="goal-impact" aria-hidden="true">
        <div className="goal-impact-dim" />
        <div className="goal-impact-ring" />
        <div className="goal-impact-lines" />
        <div className="goal-impact-streaks">
          {STREAKS.map((streak, index) => <i key={index} data-colour={streak.colour}
            style={{ '--angle': `${streak.angle}deg`, '--length': `${streak.length}px`, '--delay': `${-index * 0.055}s` } as CSSProperties} />)}
        </div>
        <div className="goal-impact-flash" />
      </div>
      <div className="goal-hero" aria-hidden="true">
        <div className="goal-halftone" />
        <div className="goal-ribbon">
          <strong className="goal-title">VÀO!!!</strong>
        </div>
        <div className="goal-card">
          <span className="goal-number">{number}</span>
          <div className="goal-identity">
            <strong>{name}</strong>
            <span>{ownGoal ? 'Phản lưới' : 'Ghi bàn'} · {team}</span>
          </div>
          <span className="goal-score"><span>{goals}</span><i>–</i><span>{away}</span></span>
          <svg className="goal-ball" viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="27" fill="#fff7e7" stroke="#0b1622" strokeWidth="6" />
            <path d="M32 13l13 9-5 15H24l-5-15z" fill="#0b1622" />
            <path d="M32 13v-8M45 22l8-3M40 37l5 10M24 37l-5 10M19 22l-8-3" stroke="#0b1622" strokeWidth="4" fill="none" />
          </svg>
        </div>
      </div>
      <span className="sr-only">{description}</span>
    </div>
  )
}
