import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { useStore } from 'zustand'
import { inputManager } from '../../game/controls/InputManager'
import { match } from '../../game/systems/Match'
import { playerTag } from '../../game/core/Roster'
import { REASONS } from './modes'
import { Gauge } from './Gauge'
import { Scorers } from './Scorers'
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
      <span className="grid size-32 place-items-center rounded-full border-3 border-chalk bg-ink/35 shadow-[0_0_0_2px_var(--color-ink)]">
        <span ref={knob} className="key size-14" />
      </span>
    </div>
  )
}

const BUTTON = `key pointer-events-auto grid size-18 place-items-center text-center text-sm/4 active:translate-y-0.5 active:bg-chalk active:text-ink ${FOCUS}`

/** Unmounts whenever play cannot use it, so nothing stays pressed under a menu or a card. */
function Pad({ canSwitch, keeperControl }: { canSwitch: boolean; keeperControl: boolean }) {
  const full = useStore(match, state => state.energy >= 100)
  // A removed button never hears its finger lift.
  useEffect(() => () => ['KeyQ', 'KeyA', 'KeyS', 'KeyD'].forEach(code => inputManager.cancel(code)), [])
  return (
    <div className="absolute inset-x-4 bottom-6 flex items-end justify-between wide:bottom-4">
      <div>
        {/* Held flat, the stick is high enough for the gauge to hide a goalkeeper, so it goes under the score. */}
        <div className="landscape:fixed landscape:top-17 landscape:left-4"><Gauge /></div>
        <Stick />
      </div>
      <div className="relative grid grid-cols-2 gap-3">
        {full && <button type="button" aria-label="NỘ, tung chiêu" onPointerDown={() => inputManager.press('KeyX')}
          // A screen reader may give only a click. A second press finds the gauge empty.
          onClick={() => inputManager.press('KeyX')}
          className={`${BUTTON} absolute right-0 -top-21 text-xl bg-team-red!`}>NỘ</button>}
        <button type="button" {...holdButton('KeyQ')} className={`${BUTTON} ${canSwitch ? '' : 'invisible'}`}>Đổi người</button>
        <button type="button" {...holdButton('KeyA')} className={BUTTON}>Xoạc / Bổng</button>
        <button type="button" {...holdButton('KeyS')} className={BUTTON}>Chuyền</button>
        <button type="button" {...holdButton('KeyD')} className={`${BUTTON} bg-shout! text-ink! ${keeperControl ? 'text-base' : 'text-xl'}`}>{keeperControl ? 'NÉM XA' : 'SÚT'}</button>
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
      <div className={`absolute top-4 left-4 flex h-12 items-center gap-1 wide:gap-2 font-comic text-sm font-black tabular-nums ${cinematic ? 'hidden' : ''}`}>
        <div className="board flex h-11 items-center gap-1.5 px-1.5">
          <span className="border-b-4 border-[#ff5a4e]">ĐỎ</span>
          <span className="min-w-4 text-center text-2xl">{goals}</span>
          <span aria-hidden="true">–</span>
          <span className="min-w-4 text-center text-2xl">{away}</span>
          <span className="border-b-4 border-[#54affe]">XANH</span>
        </div>
        <span role="timer" aria-label="Thời gian còn lại" className={`panel -rotate-2 px-2 py-2 ${clock <= 10 ? 'text-team-red' : ''}`}>{Math.floor(clock / 60)}:{String(clock % 60).padStart(2, '0')}</span>
        <span className="panel hidden wide:block px-2 py-1.5 text-xs font-bold">{controlledTag}</span>
      </div>
      {/* Always in the page, or a screen reader misses the first message. */}
      <div aria-live="polite" className={`absolute inset-x-4 top-19 mx-auto w-fit text-center text-sm font-bold ${cinematic ? 'hidden' : ''}`}>
        {!fullTime && !paused && <>{phase.kind === 'result' ? null : power > 0 ? <div aria-hidden="true" className="panel w-44 px-3 py-2 text-xs tabular-nums">
          {keeperControl ? 'Lực ném' : 'Lực'} {power}%
          <div className="mt-1 h-3 overflow-hidden rounded-full border-2 border-ink bg-white">
            <div className={`h-full ${power > 85 ? 'bg-team-red' : 'bg-shout'}`} style={{ width: power + '%' }} />
          </div>
        </div> : restart && <span className="panel block px-5 py-2">
          {restart.reason && <span className="block text-team-red">{REASONS[restart.reason]}</span>}
          <span className="font-comic text-base font-black">{restart.team === 1 ? (keeperControl ? `ĐỎ ${playerTag(1, 1)}` : 'ĐỎ') : 'XANH'} · {RESTARTS[restart.kind]}{restart.kind !== 'kickoff' && ` · ${seconds}s`}</span>
          <span className="block text-xs">{restart.team === 1
            ? keeperControl ? 'Cần di chuyển thủ môn · S chuyền · D ném xa' : 'Đẩy cần chọn hướng, giữ nút rồi thả'
            : 'Đẩy cần để chọn vị trí'}</span>
          {/* Only the kickoff that opens a match. */}
          {restart.kind === 'kickoff' && !played && !goals && !away && clock === 180 && <span className="block text-xs font-medium landscape:hidden">Xoay ngang máy để dễ đá hơn</span>}
        </span>}</>}
      </div>
      {fullTime ? <div aria-live="polite" className="panel sheet absolute! top-1/2 left-1/2 w-[300px] -translate-1/2 py-4 pr-5 pl-7 text-center text-sm font-semibold">
        <p className="pop"><span className={`strip text-2xl ${goals > away ? '' : goals < away ? '[--strip:var(--color-team-blue)]' : '[--strip:var(--color-ink)]'}`}><span className="shout">{goals > away ? 'ĐỘI ĐỎ THẮNG!' : goals < away ? 'ĐỘI XANH THẮNG!' : 'HÒA!'}</span></span></p>
        <p className="my-1 font-comic text-5xl/14 font-black tabular-nums"><span className="circled"><span className="text-team-red">{goals}</span> – <span className="text-team-blue">{away}</span></span></p>
        <Scorers className="mb-1" />
        {summary && <p>Cú sút {summary.shots.red}–{summary.shots.blue} · Giữ bóng {summary.possession}%</p>}
        <button type="button" autoFocus onClick={() => inputManager.press('KeyR')}
          className={`btn btn-main pointer-events-auto mt-3 h-14 w-full text-xl ${FOCUS}`}>Đấu lại</button>
      </div> : !paused && !cinematic && <Pad canSwitch={phase.kind === 'playing'} keeperControl={keeperControl} />}
    </>
  )
}
