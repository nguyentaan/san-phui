import { useStore } from 'zustand'
import { match } from '../../game/systems/Match'
import { isTouch } from './touch'

/** Red's special shot gauge. The five-shot challenge has none. */
export function Gauge() {
  const energy = useStore(match, state => state.energy)
  const challenge = useStore(match, state => !!state.challenge)
  if (challenge) return null
  const full = energy >= 100
  return <div className={`panel flex w-max items-center gap-2 px-3 py-1.5 font-comic font-black ${full ? 'gauge-full' : ''}`}>
    <span aria-hidden="true" className="text-sm text-team-red">NỘ</span>
    <div role="meter" aria-label="Thanh nộ" aria-valuemin={0} aria-valuemax={100} aria-valuenow={energy}
      className="h-3.5 w-24 overflow-hidden rounded-full border-2 border-ink bg-white">
      {/* Clipped, not narrowed, so the colour at each point stays put. */}
      <div className="h-full bg-linear-to-r from-shout to-team-red" style={{ clipPath: `inset(0 ${100 - energy}% 0 0)` }} />
    </div>
    {full && !isTouch && <kbd className="key min-w-6 px-1.5 text-center text-xs/5">X</kbd>}
    {/* Always there, so becoming full is announced, once. */}
    <span role="status" className="sr-only">{full ? `Thanh nộ đầy. ${isTouch ? 'Bấm nút NỘ' : 'Nhấn X'} khi có bóng bên sân đối thủ.` : ''}</span>
  </div>
}
