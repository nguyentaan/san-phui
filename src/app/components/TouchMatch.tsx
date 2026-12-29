import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { useStore } from 'zustand'
import { inputManager } from '../../game/controls/InputManager'
import { match } from '../../game/systems/Match'
import { playerTag } from '../../game/core/Roster'
import { REASONS } from './modes'
import { FOCUS, holdButton } from './touch'

const RADIUS = 48
const RESTARTS = { kickoff: 'Giao bóng', line: 'Đá biên', corner: 'Phạt góc', indirect: 'Phạt gián tiếp', clearance: 'Ném phát bóng', keeper: 'Thủ môn giữ bóng' }

/** The stick starts where the thumb lands. It moves by ref, because React need not know. */
function Stick() {
  const knob = useRef<HTMLSpanElement>(null)
  const start = useRef<{ id: number; x: number; y: number } | null>(null)
  const show = (x: number, y: number) => { knob.current!.style.transform = `translate(${x}px, ${y}px)` }
  useEffect(() => {
    // A rotated screen leaves the start point somewhere else, so the thumb must lift and push again.
    const drop = () => {
      start.current = null
      inputManager.setStick(null)
      show(0, 0)
    }
    window.addEventListener('resize', drop)
    return () => {
      window.removeEventListener('resize', drop)
      inputManager.setStick(null)
    }
  }, [])
  const move = (event: PointerEvent) => {
    if (start.current?.id !== event.pointerId) return
    const x = event.clientX - start.current.x, y = event.clientY - start.current.y
    const length = Math.hypot(x, y), scale = Math.min(1, RADIUS / Math.max(1, length))
    show(x * scale, y * scale)
    // A resting thumb is never quite still.
    inputManager.setStick(length < 6 ? { x: 0, z: 0 } : { x: x * scale / RADIUS, z: y * scale / RADIUS })
  }
  return (
    <div role="application" aria-label="Cần di chuyển" className="pointer-events-auto flex h-44 w-44 touch-none items-end"
      onPointerDown={event => {
        if (start.current) return
        start.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={move}
      onLostPointerCapture={event => {
        if (start.current?.id !== event.pointerId) return
        start.current = null
        inputManager.setStick(null)
        show(0, 0)
      }}>
      <span className="grid size-32 place-items-center rounded-full border-2 border-cream/50 bg-night/50">
        <span ref={knob} className="size-14 rounded-full bg-cream/90" />
      </span>
    </div>
  )
}

const BUTTON = `pointer-events-auto grid size-18 place-items-center rounded-full text-center text-sm/4 font-bold active:bg-cream active:text-charcoal ${FOCUS}`

/** Unmounts whenever play cannot use it, so nothing stays pressed under a menu or a card. */
function Pad({ canSwitch, keeperControl }: { canSwitch: boolean; keeperControl: boolean }) {
  // A removed button never hears its finger lift.
  useEffect(() => () => ['KeyQ', 'KeyA', 'KeyS', 'KeyD'].forEach(code => inputManager.cancel(code)), [])
  return (
    <div className="absolute inset-x-4 bottom-6 flex items-end justify-between wide:bottom-4">
      <Stick />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" {...holdButton('KeyQ')} className={`${BUTTON} bg-night/90 ${canSwitch ? '' : 'invisible'}`}>Đổi người</button>
        <button type="button" {...holdButton('KeyA')} className={`${BUTTON} bg-night/90`}>Xoạc / Bổng</button>
        <button type="button" {...holdButton('KeyS')} className={`${BUTTON} bg-night/90`}>Chuyền</button>
        <button type="button" {...holdButton('KeyD')} className={`${BUTTON} bg-warm-yellow text-charcoal ${keeperControl ? 'text-base' : 'text-lg'}`}>{keeperControl ? 'NÉM XA' : 'SÚT'}</button>
      </div>
    </div>
  )
}

/** Score, messages and controls for a match on a touch device. */
export function TouchMatch() {
  const { phase, paused, clock, seconds, goals, away, power, summary, size, number } = useStore(match)
  const restart = phase.kind === 'restart' ? phase.restart : null
  const fullTime = phase.kind === 'fullTime'
  const cinematic = size > 0 && phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away')
  const keeperControl = size >= 2 && restart?.team === 1 && (restart.kind === 'keeper' || restart.kind === 'clearance')
  const controlledTag = playerTag(1, keeperControl ? 1 : number)
  // Stays mounted through rematches, so the portrait hint is not repeated after the first match.
  const [played, setPlayed] = useState(false)
  if (fullTime && !played) setPlayed(true)
  return (
    <>
      <div className={`absolute top-4 left-4 flex h-12 items-center gap-2 rounded-xl bg-night/90 px-3 text-sm font-bold tabular-nums ${cinematic ? 'hidden' : ''}`}>
        <span className="text-[#ff8176]">ĐỎ</span><span className="text-lg">{goals}</span>
        <span role="timer" aria-label="Thời gian còn lại" className="text-warm-yellow">{Math.floor(clock / 60)}:{String(clock % 60).padStart(2, '0')}</span>
        <span className="text-lg">{away}</span><span className="text-sky-300">XANH</span>
        <span className="rounded-md bg-white/10 px-2 py-1 text-[11px] font-semibold text-warm-yellow">{controlledTag}</span>
      </div>
      {/* Always in the page, or a screen reader misses the first message. */}
      <div aria-live="polite" className={`absolute inset-x-4 top-19 mx-auto w-fit text-center text-sm font-bold ${cinematic ? 'hidden' : ''}`}>
        {!fullTime && !paused && <>{phase.kind === 'result' ? null : power > 0 ? <div aria-hidden="true" className="w-44 rounded-xl bg-night/90 px-3 py-2 text-xs tabular-nums">
          {keeperControl ? 'Lực ném' : 'Lực'} {power}%
          <div className="mt-1 h-2.5 rounded-full bg-night outline outline-cream/60">
            <div className={`h-full rounded-full ${power > 85 ? 'bg-coral' : 'bg-warm-yellow'}`} style={{ width: power + '%' }} />
          </div>
        </div> : restart && <span className="block rounded-xl bg-night/90 px-4 py-2">
          {restart.reason && <span className="block">{REASONS[restart.reason]}</span>}
          {restart.team === 1 ? (keeperControl ? `ĐỎ ${playerTag(1, 1)}` : 'ĐỎ') : 'XANH'} · {RESTARTS[restart.kind]}{restart.kind !== 'kickoff' && ` · ${seconds}s`}
          <span className="block text-xs text-warm-yellow">{restart.team === 1
            ? keeperControl ? 'Cần di chuyển thủ môn · S chuyền · D ném xa' : 'Đẩy cần chọn hướng, giữ nút rồi thả'
            : 'Đẩy cần để chọn vị trí'}</span>
          {/* Only the kickoff that opens a match. */}
          {restart.kind === 'kickoff' && !played && !goals && !away && clock === 180 && <span className="block text-xs font-medium landscape:hidden">Xoay ngang máy để dễ đá hơn</span>}
        </span>}</>}
      </div>
      {fullTime ? <div aria-live="polite" className="absolute top-1/2 left-1/2 w-[300px] -translate-1/2 rounded-2xl bg-charcoal p-5 text-center text-sm font-semibold">
        <p className="font-extrabold text-warm-yellow">{goals > away ? 'ĐỘI ĐỎ THẮNG!' : goals < away ? 'ĐỘI XANH THẮNG!' : 'HÒA!'}</p>
        <p className="text-4xl font-extrabold tabular-nums">{goals} – {away}</p>
        {summary && <p className="mt-2">Cú sút {summary.shots.red}–{summary.shots.blue} · Giữ bóng {summary.possession}%</p>}
        <button type="button" autoFocus onClick={() => inputManager.press('KeyR')}
          className={`pointer-events-auto mt-4 h-14 w-full rounded-xl bg-warm-yellow text-base font-bold text-charcoal ${FOCUS}`}>Đấu lại</button>
      </div> : !paused && !cinematic && <Pad canSwitch={phase.kind === 'playing'} keeperControl={keeperControl} />}
    </>
  )
}
