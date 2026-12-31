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
import { useMatchSession } from './matchSession'

const ICON_BUTTON = `btn pointer-events-auto grid size-12 place-items-center ${FOCUS}`
const MAIN_BUTTON = `btn btn-main h-14 w-full text-xl ${FOCUS}`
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
    'Nút Đổi người (Q): khi không cầm bóng thì đổi sang đồng đội gần bóng nhất; khi có bóng thì gọi đồng đội chạy chỗ.',
    'Thanh NỘ đầy và có bóng bên sân đối thủ: bấm nút NỘ để tung chiêu.',
  ],
}

function TouchPauseMenu() {
  const { difficulty, challenge } = useStore(match)
  const session = useMatchSession()
  const devOn = session.devMode && session.devOpen
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="pause-title"
      className="touch-pause absolute inset-0 z-10 flex overflow-y-auto bg-ink/55 p-4">
      <div className="touch-pause-panel panel sheet m-auto h-fit w-full max-w-sm py-5 pr-5 pl-7 text-sm">
        <h2 id="pause-title" className="shout text-3xl">Tạm dừng</h2>
        <button type="button" autoFocus onClick={() => inputManager.press('KeyP')} className={`mt-3 ${MAIN_BUTTON}`}>Tiếp tục</button>
        <div role="group" aria-label="Điều khiển trận đấu" className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => session.restartCurrent()}
            className={`btn h-12 px-1 text-[13px] ${FOCUS}`}>Chơi lại</button>
          <button type="button" onClick={() => session.returnToLobby()}
            className={`btn btn-yellow h-12 px-1 text-[13px] ${FOCUS}`}>Về màn hình chính</button>
        </div>
        <button type="button" aria-pressed={session.introEnabled} onClick={() => session.toggleIntro()}
          className={`btn mt-2 h-11 w-full text-[13px] ${FOCUS} ${session.introEnabled ? 'btn-yellow' : ''}`}>Hiện màn giới thiệu · {session.introEnabled ? 'Bật' : 'Tắt'}</button>
        <button type="button" aria-pressed={devOn} onClick={() => session.toggleDev()}
          className={`btn mt-2 h-11 w-full text-sm ${FOCUS} ${devOn ? 'btn-yellow' : ''}`}>Dev mode · {devOn ? 'Bật' : 'Tắt'}</button>
        <button type="button" onClick={() => challenge ? setMode(3) : startChallenge()}
          className={`btn mt-3 h-12 w-full text-base ${FOCUS}`}>{challenge ? 'Đá trận 3v3' : 'Chơi 5 cú sút'}</button>
        {!challenge && <>
        <h3 className="mt-4 font-comic text-base font-black">Độ khó</h3>
        <div role="group" aria-label="Độ khó" className="panel mt-1 grid grid-cols-3 gap-1 p-1">
          {LEVELS.map(([level, label]) => (
            <button key={level} type="button" aria-pressed={difficulty === level} onClick={() => setDifficulty(level)}
              className={`chip h-12 text-base ${FOCUS} ${difficulty === level ? 'on' : ''}`}>{label}</button>
          ))}
        </div>
        </>}
        <h3 className="mt-4 font-comic text-base font-black">Cách chơi</h3>
        <ul className="mt-1 list-disc pl-5">
          {RULES[challenge ? 'challenge' : 'match'].map(rule => <li key={rule}>{rule}</li>)}
        </ul>
      </div>
    </div>
  )
}

/** The whole interface on a touch device: the five-shot challenge or a match. */
export function TouchHUD() {
  const { phase, paused, challenge, size, special } = useStore(match)
  const { muted } = useStore(sound)
  if (!challenge && !size) return null
  const rival = readRival(location.search)
  const fullTime = phase.kind === 'fullTime'
  const playing = phase.kind === 'playing'
  // A match goal plays the F4 full-screen cinematic: hide the touch chrome, keeping TouchPauseMenu usable when paused.
  const cinematic = size > 0 && phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away')
  return (
    <>
      <div onContextMenu={event => event.preventDefault()}
        className={`pointer-events-none absolute inset-0 touch-none select-none text-ink [-webkit-touch-callout:none] ${special ? 'invisible' : ''}`}>
        <header className={`absolute inset-x-4 top-4 flex justify-between ${cinematic ? 'hidden' : ''}`}>
          {challenge && !fullTime && <div role="group" aria-label={`${shotLabel(challenge, playing, ' trên ')}, ${challenge.points} điểm${challenge.best ? `, kỷ lục ${challenge.best}` : ''}${rival === null ? '' : `, ${rivalLabel(rival).toLowerCase()}`}`}
            className="panel flex h-12 flex-col justify-center px-3.5">
            <span className="font-comic text-sm font-black text-team-red">{shotLabel(challenge, playing)} · {challenge.points} điểm</span>
            {(rival !== null || challenge.best > 0) && <span className="text-xs font-semibold">{rival === null ? `Kỷ lục ${challenge.best}` : rivalLabel(rival)}</span>}
          </div>}
          <div className="ml-auto flex gap-3">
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
