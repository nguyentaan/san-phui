import { useStore } from 'zustand'
import { sound, toggleMuted } from '../../game/audio/Sound'
import { inputManager } from '../../game/controls/InputManager'
import { match, setDifficulty, setMode, startChallenge } from '../../game/systems/Match'
import { ChallengeEnd } from './ChallengeEnd'
import { readRival } from './challengeLink'
import { rivalLabel, shotLabel } from './challengeText'
import { LEVELS } from './modes'
import { FOCUS } from './touch'
import { TouchControls } from './TouchControls'
import { TouchMatch } from './TouchMatch'

const ICON_BUTTON = `pointer-events-auto grid size-12 place-items-center rounded-xl bg-night/90 ${FOCUS}`
const MAIN_BUTTON = `h-14 w-full rounded-xl bg-warm-yellow text-base font-bold text-charcoal ${FOCUS}`
const RULES = {
  challenge: [
    'Chọn góc có vòng vàng.',
    'Giữ SÚT, lực tới vạch xanh thì thả.',
    'Vào lưới 1 điểm, trúng góc 2 điểm.',
    'Đủ 10 điểm thì sút tiếp tới khi trượt góc.',
  ],
  match: [
    'Kéo cần bên trái để chạy. Đẩy nhẹ để rê bóng sát chân, đẩy hết cỡ để chạy nhanh.',
    'Đẩy cần lên hoặc xuống cũng là ngắm góc sút.',
    'Giữ Chuyền hoặc SÚT để lấy lực, thả để đá.',
    'Xoạc / Bổng: mất bóng thì xoạc, có bóng thì chuyền bổng.',
    'Đổi người: sang đồng đội gần bóng nhất khi không cầm bóng.',
  ],
}

function TouchPauseMenu() {
  const { difficulty, challenge } = useStore(match)
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="pause-title"
      className="absolute inset-0 z-10 flex overflow-y-auto bg-charcoal/60 p-4 text-cream">
      <div className="m-auto w-full max-w-sm rounded-2xl bg-charcoal p-5 text-sm">
        <h2 id="pause-title" className="text-2xl font-extrabold text-warm-yellow">Tạm dừng</h2>
        <button type="button" autoFocus onClick={() => inputManager.press('KeyP')} className={`mt-3 ${MAIN_BUTTON}`}>Tiếp tục</button>
        <button type="button" onClick={() => challenge ? setMode(3) : startChallenge()}
          className={`mt-2 h-12 w-full rounded-xl bg-white/15 text-base font-bold ${FOCUS}`}>{challenge ? 'Đá trận 3v3' : 'Chơi 5 cú sút'}</button>
        {!challenge && <>
        <h3 className="mt-4 font-bold">Độ khó</h3>
        <div role="group" aria-label="Độ khó" className="mt-1 grid grid-cols-3 gap-1 rounded-xl bg-night/90 p-1">
          {LEVELS.map(([level, label]) => (
            <button key={level} type="button" aria-pressed={difficulty === level} onClick={() => setDifficulty(level)}
              className={`h-12 rounded-lg text-base font-bold ${FOCUS} ${difficulty === level ? 'bg-warm-yellow text-charcoal' : ''}`}>{label}</button>
          ))}
        </div>
        </>}
        <h3 className="mt-4 font-bold">Cách chơi</h3>
        <ul className="mt-1 list-disc pl-5">
          {RULES[challenge ? 'challenge' : 'match'].map(rule => <li key={rule}>{rule}</li>)}
        </ul>
      </div>
    </div>
  )
}

/** The whole interface on a touch device: the five-shot challenge or a match. */
export function TouchHUD() {
  const { phase, paused, challenge, size } = useStore(match)
  const { muted } = useStore(sound)
  if (!challenge && !size) return null
  const rival = readRival(location.search)
  const fullTime = phase.kind === 'fullTime'
  const playing = phase.kind === 'playing'
  const cinematic = size > 0 && phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away')
  return (
    <>
      <div onContextMenu={event => event.preventDefault()}
        className="pointer-events-none absolute inset-0 touch-none select-none text-cream [-webkit-touch-callout:none]">
        <header className={`absolute inset-x-4 top-4 flex justify-between ${cinematic ? 'hidden' : ''}`}>
          {challenge && !fullTime && <div role="group" aria-label={`${shotLabel(challenge, playing, ' trên ')}, ${challenge.points} điểm${challenge.best ? `, kỷ lục ${challenge.best}` : ''}${rival === null ? '' : `, ${rivalLabel(rival).toLowerCase()}`}`}
            className="flex h-12 flex-col justify-center rounded-xl bg-night/90 px-3">
            <span className="text-sm font-bold text-warm-yellow">{shotLabel(challenge, playing)} · {challenge.points} điểm</span>
            {(rival !== null || challenge.best > 0) && <span className="text-xs font-semibold">{rival === null ? `Kỷ lục ${challenge.best}` : rivalLabel(rival)}</span>}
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
        {!challenge ? <TouchMatch /> : fullTime ? <ChallengeEnd /> : <TouchControls />}
      </div>
      {paused && <TouchPauseMenu />}
    </>
  )
}
