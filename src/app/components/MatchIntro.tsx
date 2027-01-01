import { useEffect, useRef, useState, type AnimationEvent, type CSSProperties } from 'react'
import { useStore } from 'zustand'
import { CUP } from '../../game/core/CupConfig'
import { match } from '../../game/systems/Match'
import { MODES } from './modes'
import './matchIntro.css'
import { tetTheme } from '../../shared/utils/tetTheme'
import type { TimeOfDay } from '../../shared/types/game'

/** Playable time of the intro; the CSS wipe, hold and exit use the same duration. */
const INTRO_MS = 2600
const REDUCED_MS = 1400
const MOTION_QUERY = '(prefers-reduced-motion: reduce)'

/**
 * Full-screen comic transition shown whenever a new match, challenge, cup round or rematch starts.
 * Display only: it never pauses or changes match rules. Skips on the Bỏ qua button, tap/click or any key press;
 * the skip is consumed by the overlay and never becomes a gameplay charge or shot.
 */
export function MatchIntro({ ready = true, enabled = true, timeOfDay = 'night' }: { ready?: boolean; enabled?: boolean; timeOfDay?: TimeOfDay }) {
  const serial = useStore(match, state => state.matchSerial)
  const size = useStore(match, state => state.size)
  const challenge = useStore(match, state => !!state.challenge)
  const cupRound = useStore(match, state => state.cup?.round ?? null)
  const seen = useRef<number | null>(null)
  const [run, setRun] = useState<number | null>(null)
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOTION_QUERY).matches)

  useEffect(() => {
    const media = window.matchMedia(MOTION_QUERY)
    const update = () => setReduced(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  // Initial mount shows once the first frame is ready; later runs follow matchSerial.
  // When the intro option is off the serial is still consumed, so enabling it later never pops an old start.
  useEffect(() => {
    if (!ready || seen.current === serial) return
    seen.current = serial
    // The intro is a display transition driven by the external match serial; effect-driven state is intentional.
    // oxlint-disable-next-line react/set-state-in-effect
    if (enabled) setRun(serial)
  }, [ready, serial, enabled])

  // Turning the option off while an intro is on screen dismisses it at once.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    if (!enabled) setRun(null)
  }, [enabled])

  const active = enabled && run !== null
  const duration = reduced ? REDUCED_MS : INTRO_MS

  // The root lifetime CSS animation owns auto-dismiss, so tools can pause it; child animations bubble too.
  const finish = (event: AnimationEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    if (event.animationName !== 'match-intro-lifetime' && event.animationName !== 'match-intro-reduced') return
    setRun(null)
  }

  // Any key skips the intro without blocking the key from the game input it also belongs to.
  useEffect(() => {
    if (!active) return
    const skip = () => setRun(null)
    window.addEventListener('keydown', skip)
    return () => window.removeEventListener('keydown', skip)
  }, [active])

  if (!active) return null

  const cup = cupRound !== null && CUP[cupRound] ? CUP[cupRound] : null
  const mode = challenge ? '5 cú sút'
    : cup ? `Giải khu phố · Trận ${(cupRound ?? 0) + 1}/${CUP.length}`
    : MODES[size] ?? 'Sân phủi'
  const teams = challenge ? 'Đỏ vs Thủ môn'
    : cup ? `Đỏ vs ${cup.name}`
    : size === 0 ? 'Đỏ vs Thủ môn'
    : size === 1 ? 'Đỏ vs Xanh · Gôn nhỏ'
    : 'Đỏ vs Xanh'
  const label = `${tetTheme ? 'Tết Đinh Mùi 2027. ' : ''}Sân Phủi. ${mode}. Vào trận! ${teams}. Nhấn phím, chạm hoặc chọn Bỏ qua để bỏ qua.`
  const skip = () => setRun(null)

  return (
    <div key={run} className="match-intro" role="status" aria-live="polite"
      data-serial={run} data-reduced={reduced ? 'true' : 'false'} data-duration={duration}
      style={{ '--intro-duration': `${duration}ms` } as CSSProperties}
      onAnimationEnd={finish}
      onPointerDown={event => { event.preventDefault(); skip() }}>
      <div className="match-intro-backdrop" aria-hidden="true">
        <span className="match-intro-burst" />
        <span className="match-intro-halftone match-intro-halftone-a" />
        <span className="match-intro-halftone match-intro-halftone-b" />
      </div>
      <div className="match-intro-wipe" aria-hidden="true">
        <i className="match-intro-sheet match-intro-sheet-a" />
        <i className="match-intro-sheet match-intro-sheet-b" />
        <i className="match-intro-sheet match-intro-sheet-c" />
      </div>
      <div className="match-intro-card" aria-hidden="true">
        <span className="match-intro-kicker">{tetTheme ? 'Tết Đinh Mùi · Khai xuân 2027' : (timeOfDay === 'day' ? 'Sân phủi Sài Gòn · Kèo chiều nay' : 'Sân phủi Sài Gòn · Kèo tối nay')}</span>
        <strong className="match-intro-title">SÂN PHỦI</strong>
        <span className="match-intro-mode">{mode}</span>
        <span className="match-intro-versus"><b>VÀO TRẬN!</b><span>{teams}</span></span>
        <span className="match-intro-stamp">{tetTheme ? 'KHAI XUÂN · 2027' : (timeOfDay === 'day' ? 'ĐÁ PHỦI · 16:30' : 'ĐÁ PHỦI · 18:30')}</span>
        <span className="match-intro-skip">Chạm hoặc nhấn phím để bỏ qua</span>
      </div>
      <button type="button" className="match-intro-skip-btn"
        onPointerDown={event => { event.stopPropagation(); event.preventDefault(); skip() }}
        onClick={skip}>
        Bỏ qua <span aria-hidden="true">→</span>
      </button>
      <span className="match-intro-sr">{label}</span>
    </div>
  )
}
