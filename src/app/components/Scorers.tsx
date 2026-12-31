import { useStore } from 'zustand'
import { CUP } from '../../game/core/CupConfig'
import { match } from '../../game/systems/Match'
import { scorerText } from './scorerText'

/** Who scored, one line for each team that did. */
export function Scorers({ className = '' }: { className?: string }) {
  const { scorers, cup } = useStore(match)
  if (!scorers.length) return null
  const teams = [
    { team: 1, label: 'ĐỎ', color: 'text-team-red' },
    { team: -1, label: cup ? CUP[cup.round].name : 'XANH', color: 'text-team-blue' },
  ]
  return <div className={className}>
    {teams.map(({ team, label, color }) => {
      const names = scorerText(scorers, team)
      return names && <p key={team} className="text-sm">
        <span className={`mr-1.5 font-comic text-xs font-black ${color}`}>{label}</span> {names.replaceAll(' ×', '\u00a0×')}
      </p>
    })}
  </div>
}
