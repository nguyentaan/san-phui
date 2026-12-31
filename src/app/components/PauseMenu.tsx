import { useState, type KeyboardEvent } from 'react'
import { useStore } from 'zustand'
import { MatchOptions } from './MatchOptions'
import { inputManager } from '../../game/controls/InputManager'
import { match } from '../../game/systems/Match'
import { FOCUS } from './touch'
import { MODES } from './modes'
import { CUP } from '../../game/core/CupConfig'
import { useMatchSession } from './matchSession'
import './pauseMenu.css'

const CONTROLS = [
  ['← ↑ ↓ →', 'Di chuyển và chọn hướng'],
  ['E', 'Chạy nhanh'],
  ['Z', 'Rê bóng sát chân'],
  ['D', 'Sút bóng. Giữ để tăng lực, thả để sút'],
  ['Z + D', 'Giữ Z và sút để bóng xoáy'],
  ['D × 2', 'Nhấn D hai lần liên tiếp để sút chìm'],
  ['W', 'Chọc khe vào khoảng trống trước đồng đội'],
  ['1 / 2 / 3', 'Ngắm góc trái, giữa hoặc phải cầu môn đối phương'],
  ['X', 'Tung chiêu khi thanh NỘ đầy và có bóng bên sân đối thủ'],
  ['S', 'Chuyền cho đồng đội có vòng xanh. Giữ để tăng lực. Khi không cầm bóng, nhấn S để đổi người'],
  ['A', 'Chuyền bổng khi có bóng, xoạc khi mất bóng'],
  ['Q', 'Có bóng: gọi đồng đội chạy chỗ. Không cầm bóng: đổi sang đồng đội có vòng trắng'],
  ['P / Esc', 'Tạm dừng hoặc tiếp tục trận đấu'],
  ['R', 'Giao bóng lại hoặc chơi lại sau khi kết thúc'],
  ['F / C', 'Ngã / Ăn mừng'],
  ['Cần trái', 'Tay cầm: di chuyển, đẩy hết cỡ để chạy; D-pad ngắm góc'],
  ['A B X Y', 'Tay cầm: Sút (giữ/thả, nhấn đôi sút chìm) · Chuyền · Xoạc/Bổng · Đổi người / Gọi chạy chỗ'],
  ['LB RB RT · Start', 'Tay cầm: Chọc khe · Giữ xoáy · Chạy nhanh · Tạm dừng'],
]

const RULES = [
  'Thử thách 5 cú sút. Vào lưới được 1 điểm, đúng góc được 2 điểm. Đủ 10 điểm thì sút tiếp tới khi trượt góc. Chỉ dùng cú sút thường.',
  '1v1 gôn tôm. Gôn nhỏ, không thủ môn, bóng đi theo hướng mặt cầu thủ.',
  'Trận đấu kéo dài 3 phút. Đồng hồ dừng khi bóng ngoài cuộc.',
  'Giải khu phố: thắng cả 3 trận để vô địch. Trong giải, hòa khi hết giờ thì ai ghi bàn trước thắng.',
  'Xoạc trúng bóng thì cướp được bóng. Xoạc hụt thì nằm sân.',
  'Khi đối thủ đá, dùng phím mũi tên để chọn vị trí phòng thủ.',
  'Đá biên và phạt góc, giữ S, A hoặc W để canh lực rồi thả phím.',
  'Từ 3v3, người đá phạt không được chạm bóng hai lần liên tiếp.',
]

export function PauseMenu() {
  const [showSettings, setShowSettings] = useState(false)
  const fixedLevel = useStore(match, state => !!state.challenge || !!state.cup)
  const { size, clock, goals, away, saves, challenge, cup } = useStore(match)
  const mode = challenge ? '5 cú sút' : cup ? `Giải khu phố · Trận ${cup.round + 1}` : MODES[size]
  const session = useMatchSession()
  const devOn = session.devMode && session.devOpen
  // `inert` hides the page behind, but Tab would still leave for the browser's own controls.
  const wrapTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return
    const buttons = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]')
    const [from, to] = event.shiftKey ? [0, buttons.length - 1] : [buttons.length - 1, 0]
    if (event.target !== buttons[from]) return
    event.preventDefault()
    buttons[to].focus()
  }
  return (
    <div role="dialog" onKeyDown={wrapTab} aria-modal="true" aria-labelledby="pause-title"
      className="pause-overlay">
      <div className="pause-panel">
        <header className="pause-header">
          <div className="pause-brand"><span>SÂN PHỦI</span><span>NGHỈ MỘT NHỊP</span></div>
          <h2 id="pause-title">Tạm dừng</h2>
          <p className="pause-subtitle">Uống ngụm trà đá. Kèo vẫn đang chờ.</p>
          <div className="pause-match" aria-label="Tình hình trận đấu">
            <div><span className="pause-mode">{mode}</span><span className="pause-clock">{size > 0 ? `${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, '0')} còn lại` : challenge ? `${challenge.points} điểm` : 'Tập luyện tự do'}</span></div>
            <div className="pause-score"><span>{size ? 'ĐỎ' : 'BÀN'}</span><strong>{goals} <i>–</i> {size ? away : saves}</strong><span>{size ? cup ? CUP[cup.round].name : 'XANH' : 'CẢN PHÁ'}</span></div>
          </div>
        </header>
        <div className="pause-actions">
          <button type="button" autoFocus onClick={() => inputManager.press('KeyP')}
            className={`pause-resume ${FOCUS}`}>
            <span>Tiếp tục</span><span className="pause-resume-key">P / Esc <b aria-hidden="true">↗</b></span>
          </button>
          <button type="button" aria-expanded={showSettings} aria-controls="pause-content" onClick={() => setShowSettings(!showSettings)}
            className={`pause-settings ${FOCUS}`}>
            {showSettings ? 'Cách chơi' : fixedLevel ? 'Chế độ' : 'Chế độ và độ khó'}
          </button>
        </div>
        <div className="pause-actions-extra" role="group" aria-label="Điều khiển trận đấu">
          <button type="button" className={`pause-extra ${FOCUS}`} title="Bắt đầu lại trận hiện tại"
            onClick={() => session.restartCurrent()}>
            Chơi lại
          </button>
          <button type="button" className={`pause-extra pause-extra-home ${FOCUS}`} title="Trở về sảnh chờ"
            onClick={() => session.returnToLobby()}>
            Về màn hình chính
          </button>
          <button type="button" className={`pause-extra ${session.introEnabled ? 'is-on' : ''} ${FOCUS}`}
            aria-pressed={session.introEnabled} title="Bật hoặc tắt màn giới thiệu trước mỗi trận"
            onClick={() => session.toggleIntro()}>
            Hiện màn giới thiệu <span className="pause-extra-state">{session.introEnabled ? 'Bật' : 'Tắt'}</span>
          </button>
          <button type="button" className={`pause-extra pause-extra-dev ${devOn ? 'is-on' : ''} ${FOCUS}`}
            aria-pressed={devOn} title="Bật hoặc tắt bảng kiểm tra dev"
            onClick={() => session.toggleDev()}>
            Dev mode <span className="pause-extra-state">{devOn ? 'Bật' : 'Tắt'}</span>
          </button>
        </div>
        <div className="pause-scroll" id="pause-content" tabIndex={0} role="region" aria-label={showSettings ? 'Thiết lập trận đấu' : 'Hướng dẫn chơi'}>
        {showSettings ? <><h3>Chọn kèo của bạn</h3><MatchOptions /></> : <>
        <h3>Đường bóng trong tay bạn</h3>
        <dl className="pause-controls">
          {CONTROLS.map(([key, action]) => (
            <div key={key} className="contents">
              <dt><kbd>{key}</kbd></dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
        <h3>Luật sân phủi</h3>
        <ul className="pause-rules">
          {RULES.map(rule => <li key={rule}>{rule}</li>)}
        </ul>
        </>}
        </div>
      </div>
    </div>
  )
}
