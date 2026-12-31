import type { MouseEvent } from 'react'
import { useStore } from 'zustand'
import { match, matchUnderway, setDifficulty, setMode, startChallenge, startCup } from '../../game/systems/Match'
import { LEVELS, MODES } from './modes'
import { FOCUS, isTouch } from './touch'

export function MatchOptions() {
  const { size, difficulty, challenge, cup, phase, paused } = useStore(match)
  // Pointer activation returns keys to the game; keyboard activation keeps its place in menus.
  const dropFocus = (event: MouseEvent<HTMLButtonElement>) => { if (!paused && event.detail !== 0) event.currentTarget.blur() }
  const confirmChange = () => phase.kind === 'fullTime' || (!matchUnderway() && !challenge?.attempt) ||
    window.confirm('Kết thúc lượt chơi hiện tại để đổi chế độ?')
  return (
    <div className="flex flex-wrap gap-2">
      <nav aria-label="Chế độ chơi" className="flex flex-wrap gap-1 panel p-0.5">
        {/* A touch device has no controls for practice, so it is not offered. `index` is the team size. */}
        {MODES.map((label, index) => isTouch && !index ? null : (
          <button key={label} type="button" aria-pressed={size === index && !challenge && !cup}
            className={`chip ${FOCUS} px-2 py-1 text-xs ${size === index && !challenge && !cup ? 'on' : 'hover:bg-ink/10'}`}
            onClick={event => {
              dropFocus(event)
              if ((index !== size || challenge || cup) && confirmChange()) setMode(index)
            }}>{label}</button>
        ))}
        <button type="button" aria-pressed={!!challenge} onClick={event => {
          dropFocus(event)
          if (!challenge && confirmChange()) startChallenge()
        }} className={`chip ${FOCUS} px-2 py-1 text-xs ${challenge ? 'on' : 'hover:bg-ink/10'}`}>
          5 cú sút
        </button>
        <button type="button" aria-pressed={!!cup} onClick={event => {
          dropFocus(event)
          if (!cup && confirmChange()) startCup()
        }} className={`chip ${FOCUS} px-2 py-1 text-xs ${cup ? 'on' : 'hover:bg-ink/10'}`}>
          Giải khu phố
        </button>
      </nav>
      {!challenge && !cup && <div role="group" aria-label="Độ khó" className="flex flex-wrap gap-1 panel p-0.5">
        {LEVELS.map(([level, label]) => (
          <button key={level} type="button" aria-pressed={difficulty === level}
            className={`chip ${FOCUS} px-2 py-1 text-xs ${difficulty === level ? 'on' : 'hover:bg-ink/10'}`}
            onClick={event => {
              dropFocus(event)
              setDifficulty(level)
            }}>{label}</button>
        ))}
      </div>}
    </div>
  )
}
