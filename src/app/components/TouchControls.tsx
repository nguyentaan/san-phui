import type { PointerEvent } from 'react'
import { useStore } from 'zustand'
import { inputManager } from '../../game/controls/InputManager'
import { match, targetFor, targets } from '../../game/systems/Match'
import { BONUS, inBonus } from './challengeText'
import { FOCUS } from './touch'

const SIDES = [[-1, 'Trái'], [0, 'Giữa'], [1, 'Phải']] as const
const RESULTS = { goal: 'VÀO LƯỚI +1', save: 'THỦ MÔN CẢN PHÁ!', miss: 'SÚT TRƯỢT', away: '' }

function PowerBar({ power, tip, bonus }: { power: number; tip: string; bonus: boolean }) {
  return (
    <div aria-hidden="true" className="w-full text-xs tabular-nums">
      <div className="flex justify-between"><span>Lực {power}%</span><span>{tip}</span></div>
      <div className="relative mt-2 h-3 rounded-b-md bg-night outline outline-cream/60">
        <div className={`h-full rounded-bl-md ${power > 85 ? 'bg-coral' : 'bg-warm-yellow'}`} style={{ width: power + '%' }} />
        <div className={`absolute -top-1.5 h-[5px] rounded-t-xs bg-fresh-green ${bonus ? 'left-[75%] w-[7%]' : 'left-[60%] w-[20%]'}`} />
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
  const shoot = {
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      if (!ready) return
      inputManager.hold('KeyD')
      event.currentTarget.setPointerCapture(event.pointerId)
    },
    onPointerUp: () => inputManager.release('KeyD'),
    // Also follows a cancelled touch. After a normal release it does nothing.
    onLostPointerCapture: () => inputManager.cancel('KeyD'),
  }
  return (
    <div className="absolute inset-x-4 bottom-6 grid gap-2 short:bottom-4 wide:bottom-4 wide:grid-cols-[256px_1fr_160px] wide:items-end wide:gap-3">
      <div aria-live="polite" className="flex h-14 items-center justify-center rounded-xl bg-night/90 px-3 text-center text-sm font-semibold short:h-12 wide:w-full wide:max-w-sm wide:justify-self-center">
        {result ? <p>
          <span className="goal-banner block text-xl/6 font-black italic text-warm-yellow wide:text-base/5">
            {result === 'goal' && challenge.hit ? 'TRÚNG ĐÍCH +2' : RESULTS[result]}
          </span>
          {tip && <span className="block text-xs">{tip}</span>}
        </p> : power > 0 || struck !== null ? <PowerBar bonus={bonus} power={struck ?? power} tip={struck === null ? 'Thả ở vạch xanh' : ''} /> : <p>
          {/* A perfect fifth shot is not the last. */}
          {challenge.attempt === targets.length - 1 && challenge.points < challenge.attempt * 2 && 'Cú cuối! '}
          {aim === target ? <>Giữ <b className="text-warm-yellow">SÚT</b>, tới vạch xanh thì thả</> :
            <>Chọn <b className="text-warm-yellow">{target < 0 ? 'Trái' : 'Phải'}</b>, góc có vòng vàng</>}
        </p>}
      </div>
      <div role="group" aria-label="Góc sút" className="pointer-events-auto grid grid-cols-3 gap-1 rounded-xl bg-night/90 p-1 wide:-order-1">
        {SIDES.map(([side, label]) => {
          const marked = ready && side === target
          // A second finger may give no click, and a screen reader may give only a click.
          const choose = () => { if (ready) inputManager.setAim(side) }
          return (
            <button key={side} type="button" aria-pressed={aim === side} aria-disabled={!ready}
              aria-label={`Góc ${label.toLowerCase()}${marked ? ', có vòng vàng' : ''}`}
              onPointerDown={choose} onClick={choose}
              className={`flex h-14 items-center justify-center gap-1.5 rounded-lg text-base font-bold short:h-12 ${FOCUS} ${aim === side ? 'bg-warm-yellow text-charcoal' : 'text-cream'} ${ready ? '' : 'opacity-40'}`}>
              {label}
              {marked && <span className={`size-3.5 rounded-full border-3 ${aim === side ? 'border-charcoal' : 'border-[#ffcf43] motion-safe:animate-pulse'}`} />}
            </button>
          )
        })}
      </div>
      <button type="button" aria-label="SÚT, giữ rồi thả" aria-disabled={!ready} {...shoot}
        className={`pointer-events-auto flex h-22 flex-col items-center justify-center rounded-2xl ring-4 ring-night/90 short:h-16 wide:h-24 ${FOCUS} ${!ready ? 'bg-night/90 text-cream' : power > 0 ? 'bg-cream text-charcoal' : 'bg-warm-yellow text-charcoal'}`}>
        <span className={`text-[28px]/8 font-extrabold ${ready ? '' : 'opacity-40'}`}>SÚT</span>
        <span className={`text-xs font-semibold ${ready ? '' : 'opacity-40'}`}>Giữ rồi thả</span>
      </button>
    </div>
  )
}
