import { useStore } from 'zustand'
import { match, matchUnderway, setDifficulty, setMode, startChallenge, startCup } from '../../game/systems/Match'
import { LEVELS, MODES } from './modes'

export function MatchOptions() {
  const { size, difficulty, challenge, cup, phase } = useStore(match)
  const confirmChange = () => phase.kind === 'fullTime' || (!matchUnderway() && !challenge?.attempt) ||
    window.confirm('Kết thúc lượt chơi hiện tại để đổi chế độ?')
  return (
    <div className="flex flex-wrap gap-2">
      <nav aria-label="Chế độ chơi" className="flex flex-wrap gap-1 rounded-xl bg-night/90 p-1 shadow-lg">
        {MODES.map((label, index) => (
          <button key={label} type="button" aria-pressed={size === index && !challenge && !cup}
            className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${size === index && !challenge && !cup ? 'bg-warm-yellow text-charcoal' : 'text-cream hover:bg-white/15'}`}
            onClick={event => {
              event.currentTarget.blur()
              if ((index !== size || challenge || cup) && confirmChange()) setMode(index)
            }}>{label}</button>
        ))}
        <button type="button" aria-pressed={!!challenge} onClick={event => {
          event.currentTarget.blur()
          if (!challenge && confirmChange()) startChallenge()
        }} className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${challenge ? 'bg-warm-yellow text-charcoal' : 'hover:bg-white/15'}`}>
          5 cú sút
        </button>
        <button type="button" aria-pressed={!!cup} onClick={event => {
          event.currentTarget.blur()
          if (!cup && confirmChange()) startCup()
        }} className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${cup ? 'bg-warm-yellow text-charcoal' : 'hover:bg-white/15'}`}>
          Giải khu phố
        </button>
      </nav>
      {!challenge && !cup && <div role="group" aria-label="Độ khó" className="flex flex-wrap gap-1 rounded-xl bg-night/90 p-1 shadow-lg">
        {LEVELS.map(([level, label]) => (
          <button key={level} type="button" aria-pressed={difficulty === level}
            className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${difficulty === level ? 'bg-warm-yellow text-charcoal' : 'text-cream hover:bg-white/15'}`}
            onClick={event => {
              event.currentTarget.blur()
              setDifficulty(level)
            }}>{label}</button>
        ))}
      </div>}
    </div>
  )
}
