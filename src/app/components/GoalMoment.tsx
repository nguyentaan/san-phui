import { useStore } from 'zustand'
import { match } from '../../game/systems/Match'
import { CUP } from '../../game/core/CupConfig'

export function GoalMoment() {
  const phase = useStore(match, state => state.phase)
  const paused = useStore(match, state => state.paused)
  const { size, goals, away, cup } = match.getState()
  if (!size || phase.kind !== 'result' || (phase.result !== 'goal' && phase.result !== 'away')) return null
  const home = phase.result === 'goal'
  const team = home ? 'Đội đỏ' : cup ? CUP[cup.round].name : 'Đội xanh'
  return <div className="goal-moment" data-side={home ? 'red' : 'blue'} role="status"
    style={{ animationPlayState: paused ? 'paused' : 'running' }}>
    <div className="goal-lines" aria-hidden="true" style={{ animationPlayState: 'inherit' }} />
    <div className="goal-card" style={{ animationPlayState: 'inherit' }}>
      <strong className="strip"><span className="shout">VÀOOO!</span></strong>
      <span className="panel">{team} ghi bàn <b>{goals} – {away}</b></span>
    </div>
  </div>
}
