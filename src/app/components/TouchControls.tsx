import type { PointerEvent } from 'react'
import { useStore } from 'zustand'
import { inputManager } from '../../game/controls/InputManager'
import { match, targetFor, targets } from '../../game/systems/Match'
import { BONUS, inBonus } from './challengeText'
import { FOCUS, holdButton } from './touch'

const SIDES = [[-1, 'Trái'], [0, 'Giữa'], [1, 'Phải']] as const
const RESULTS = { goal: 'VÀO LƯỚI +1', save: 'THỦ MÔN CẢN PHÁ!', miss: 'SÚT TRƯỢT', away: '' }

function PowerBar({ power, tip, bonus }: { power: number; tip: string; bonus: boolean }) {
  return (
    <div aria-hidden="true" className="w-full text-xs tabular-nums">
      <div className="flex justify-between"><span>Lực {power}%</span><span>{tip}</span></div>
      <div className="relative mt-2 h-3 rounded-b-md bg-white outline-2 outline-ink">
        <div className={`h-full rounded-bl-md ${power > 85 ? 'bg-team-red' : 'bg-shout'}`} style={{ width: power + '%' }} />
        <div className={`absolute -top-1.5 h-[5px] rounded-t-xs bg-[#2e8b2e] ${bonus ? 'left-[75%] w-[7%]' : 'left-[60%] w-[20%]'}`} />
      </div>
    </div>
  )
}

/** On-screen buttons for the challenge. They only pass input on; the game decides what it does. */
export function TouchControls() {
  const { phase, paused, power, struck, aim, challenge } = useStore(match)
  if (!challenge || phase.kind === 'fullTime') return null
  const result = phase.kind === 'result' ? phase.result : null
  const ready = phase.kind === 'playing' && struck === null && !paused
  const target = targetFor(challenge.attempt)
  const bonus = inBonus(challenge)
  const soft = struck !== null && struck < 45 && 'Nhẹ quá, giữ lâu hơn'
  const tip = result === 'goal' ? challenge.hit ? bonus && challenge.attempt === targets.length && BONUS : 'Đúng góc vòng vàng được +2' :
    result === 'miss' && struck !== null && struck >= 85 ? 'Mạnh quá, thả sớm hơn' : soft
  const key = holdButton('KeyD')
  const shoot = { ...key, onPointerDown: (event: PointerEvent<HTMLButtonElement>) => { if (ready) key.onPointerDown(event) } }
  return (
    <div className="absolute inset-x-4 bottom-6 grid gap-2 short:bottom-4 wide:bottom-4 wide:grid-cols-[256px_1fr_160px] wide:items-end wide:gap-3">
      <div aria-live="polite" className="panel flex h-14 items-center justify-center px-3 text-center text-sm font-semibold short:h-12 wide:w-full wide:max-w-sm wide:justify-self-center">
        {result ? <p>
          <span className="shout pop block text-2xl/7 wide:text-xl/6">
            {result === 'goal' && challenge.hit ? 'TRÚNG ĐÍCH +2' : RESULTS[result]}
          </span>
          {tip && <span className="block text-xs">{tip}</span>}
        </p> : power > 0 || struck !== null ? <PowerBar bonus={bonus} power={struck ?? power} tip={struck === null ? 'Thả ở vạch xanh' : ''} /> : <p>
          {/* A perfect fifth shot is not the last. */}
          {challenge.attempt === targets.length - 1 && challenge.points < challenge.attempt * 2 && 'Cú cuối! '}
          {aim === target ? <>Giữ <b className="text-team-red">SÚT</b>, tới vạch xanh thì thả</> :
            <>Chọn <b className="text-team-red">{target < 0 ? 'Trái' : 'Phải'}</b>, góc có vòng vàng</>}
        </p>}
      </div>
      <div role="group" aria-label="Góc sút" className="panel pointer-events-auto grid grid-cols-3 gap-1 p-1 wide:-order-1">
        {SIDES.map(([side, label]) => {
          const marked = ready && side === target
          // A second finger may give no click, and a screen reader may give only a click.
          const choose = () => { if (ready) inputManager.setAim(side) }
          return (
            <button key={side} type="button" aria-pressed={aim === side} aria-disabled={!ready}
              aria-label={`Góc ${label.toLowerCase()}${marked ? ', có vòng vàng' : ''}`}
              onPointerDown={choose} onClick={choose}
              className={`chip flex h-14 items-center justify-center gap-1.5 text-base short:h-12 ${FOCUS} ${aim === side ? 'on' : ''} ${ready ? '' : 'opacity-40'}`}>
              {label}
              {marked && <span className={`size-3.5 rounded-full border-3 ${aim === side ? 'border-ink' : 'border-[#b97700] motion-safe:animate-pulse'}`} />}
            </button>
          )
        })}
      </div>
      <button type="button" aria-label="SÚT, giữ rồi thả" aria-disabled={!ready} {...shoot}
        className={`btn pointer-events-auto flex h-22 flex-col items-center justify-center short:h-16 wide:h-24 ${FOCUS} ${!ready ? '' : power > 0 ? 'bg-white' : 'btn-yellow'}`}>
        <span className={`text-[28px]/9 font-black ${ready ? '' : 'opacity-40'}`}>SÚT</span>
        <span className={`text-xs font-semibold ${ready ? '' : 'opacity-40'}`}>Giữ rồi thả</span>
      </button>
    </div>
  )
}
