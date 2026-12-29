import { useStore } from 'zustand'
import { sound, toggleMuted } from '../../game/audio/Sound'
import { inputManager } from '../../game/controls/InputManager'
import { match, setDifficulty, targets } from '../../game/systems/Match'
import { LEVELS } from './modes'
import { FOCUS } from './touch'
import { TouchControls } from './TouchControls'

const ICON_BUTTON = `pointer-events-auto grid size-12 place-items-center rounded-xl bg-night/90 ${FOCUS}`
const MAIN_BUTTON = `h-14 w-full rounded-xl bg-warm-yellow text-base font-bold text-charcoal ${FOCUS}`

function EndCard() {
  const { challenge, goals } = useStore(match)
  if (!challenge) return null
  const { points, best, record } = challenge
  return (
    <div className="absolute left-1/2 top-1/2 w-[300px] -translate-1/2 rounded-2xl bg-charcoal p-6 text-center text-sm font-semibold">
      <p className="font-extrabold text-warm-yellow">{record ? 'KỶ LỤC MỚI!' : '5 CÚ SÚT'}</p>
      <p className="mt-1 text-4xl font-extrabold">{points} / 10 điểm</p>
      <p className="mt-2">Vào lưới {goals}/5 cú{!record && ` · Kỷ lục ${best}`}</p>
      <p>{points === 10 ? 'Quá đỉnh!' : points >= 6 ? 'Chân sút cứng đấy!' : points ? 'Cũng được đấy, làm ván nữa nhé!' : 'Đen quá, làm lại ván nữa nhé!'}</p>
      <button type="button" autoFocus onClick={() => inputManager.press('KeyR')} className={`pointer-events-auto mt-4 ${MAIN_BUTTON}`}>Thử lại</button>
    </div>
  )
}

function TouchPauseMenu() {
  const difficulty = useStore(match, state => state.difficulty)
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="pause-title"
      className="absolute inset-0 z-10 flex overflow-y-auto bg-charcoal/60 p-4 text-cream">
      <div className="m-auto w-full max-w-sm rounded-2xl bg-charcoal p-5 text-sm">
        <h2 id="pause-title" className="text-2xl font-extrabold text-warm-yellow">Tạm dừng</h2>
        <button type="button" autoFocus onClick={() => inputManager.press('KeyP')} className={`mt-3 ${MAIN_BUTTON}`}>Tiếp tục</button>
        <h3 className="mt-4 font-bold">Cách chơi</h3>
        <ul className="mt-1 list-disc pl-5">
          <li>Chọn góc có vòng vàng.</li>
          <li>Giữ SÚT, lực tới vạch xanh thì thả.</li>
          <li>Vào lưới 1 điểm, trúng góc 2 điểm.</li>
        </ul>
        <h3 className="mt-4 font-bold">Độ khó</h3>
        <div role="group" aria-label="Độ khó" className="mt-1 grid grid-cols-3 gap-1 rounded-xl bg-night/90 p-1">
          {LEVELS.map(([level, label]) => (
            <button key={level} type="button" aria-pressed={difficulty === level} onClick={() => setDifficulty(level)}
              className={`h-12 rounded-lg text-base font-bold ${FOCUS} ${difficulty === level ? 'bg-warm-yellow text-charcoal' : ''}`}>{label}</button>
          ))}
        </div>
        <p className="mt-4">Đá trận: mở trên máy tính</p>
      </div>
    </div>
  )
}

/** The whole interface on a touch device, which plays only the five-shot challenge. */
export function TouchHUD() {
  const { phase, paused, challenge } = useStore(match)
  const { muted } = useStore(sound)
  if (!challenge) return null
  const { attempt, points, best } = challenge
  const fullTime = phase.kind === 'fullTime'
  const shot = Math.min(targets.length, attempt + Number(phase.kind === 'playing'))
  return (
    <>
      <div onContextMenu={event => event.preventDefault()}
        className="pointer-events-none absolute inset-0 touch-none select-none text-cream [-webkit-touch-callout:none]">
        <header className="absolute inset-x-4 top-4 flex justify-between">
          {!fullTime && <div role="group" aria-label={`Cú ${shot} trên 5, ${points} điểm${best ? `, kỷ lục ${best}` : ''}`}
            className="flex h-12 flex-col justify-center rounded-xl bg-night/90 px-3">
            <span className="text-sm font-bold text-warm-yellow">Cú {shot}/5 · {points} điểm</span>
            {best > 0 && <span className="text-xs font-semibold">Kỷ lục {best}</span>}
          </div>}
          <div className="ml-auto flex gap-2">
            <button type="button" aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'} onClick={toggleMuted} className={ICON_BUTTON}>
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" />
                <path d={muted ? 'M17 9.5l5 5M22 9.5l-5 5' : 'M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11'} />
              </svg>
            </button>
            {!fullTime && <button type="button" aria-label="Tạm dừng" onClick={() => inputManager.press('KeyP')}
              // A second finger, while the first holds `SÚT`, gives no click.
              onPointerDown={event => { if (!event.isPrimary) inputManager.press('KeyP') }} className={ICON_BUTTON}>
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>}
          </div>
        </header>
        {fullTime ? <EndCard /> : <TouchControls />}
      </div>
      {paused && <TouchPauseMenu />}
    </>
  )
}
