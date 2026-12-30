import { useState, type KeyboardEvent } from 'react'
import { useStore } from 'zustand'
import { MatchOptions } from './MatchOptions'
import { inputManager } from '../../game/controls/InputManager'
import { match } from '../../game/systems/Match'
import { FOCUS } from './touch'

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
  ['Q', 'Đổi sang đồng đội có vòng trắng khi không cầm bóng'],
  ['P / Esc', 'Tạm dừng hoặc tiếp tục trận đấu'],
  ['R', 'Giao bóng lại hoặc chơi lại sau khi kết thúc'],
  ['F / C', 'Ngã / Ăn mừng'],
  ['Cần trái', 'Tay cầm: di chuyển, đẩy hết cỡ để chạy; D-pad ngắm góc'],
  ['A B X Y', 'Tay cầm: Sút (giữ/thả, nhấn đôi sút chìm) · Chuyền · Xoạc/Bổng · Đổi người'],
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
  'Trừ giao bóng, mọi quả đá phạt phải thực hiện trong 4 giây.',
  'Từ 3v3, người đá phạt không được chạm bóng hai lần liên tiếp.',
]

export function PauseMenu() {
  const [showSettings, setShowSettings] = useState(false)
  const fixedLevel = useStore(match, state => !!state.challenge || !!state.cup)
  // `inert` hides the page behind, but Tab would still leave for the browser's own controls.
  const wrapTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return
    const buttons = event.currentTarget.querySelectorAll('button')
    const [from, to] = event.shiftKey ? [0, buttons.length - 1] : [buttons.length - 1, 0]
    if (event.target !== buttons[from]) return
    event.preventDefault()
    buttons[to].focus()
  }
  return (
    <div role="dialog" onKeyDown={wrapTab} aria-modal="true" aria-labelledby="pause-title"
      className="pointer-events-auto absolute inset-0 z-10 flex items-center justify-center overflow-y-auto bg-ink/55 p-4">
      <div className="panel sheet m-auto flex max-h-full w-full max-w-xl flex-col py-3 pr-2 pl-3 text-xs">
        <div className="min-h-0 overflow-y-auto py-1 pr-3 pl-4">
        <h2 id="pause-title" className="shout text-3xl">Tạm dừng</h2>
        <div className="mt-1 flex gap-3">
          <button type="button" autoFocus onClick={() => inputManager.press('KeyP')}
            className={`btn btn-main px-6 py-2 text-sm ${FOCUS}`}>
            Tiếp tục (P)
          </button>
          <button type="button" onClick={() => setShowSettings(!showSettings)}
            className={`btn px-5 py-2 text-sm ${FOCUS}`}>
            {showSettings ? 'Cách chơi' : fixedLevel ? 'Chế độ' : 'Chế độ và độ khó'}
          </button>
        </div>
        {showSettings ? <div className="mt-4"><MatchOptions /></div> : <>
        <dl className="mt-4 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1">
          {CONTROLS.map(([key, action]) => (
            <div key={key} className="contents">
              <dt><kbd className="key inline-block min-w-5 px-1.5 text-center text-[11px]/4">{key}</kbd></dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
        <h3 className="mt-2 font-comic text-base font-black">Luật sân phủi</h3>
        <ul className="list-disc pl-5">
          {RULES.map(rule => <li key={rule}>{rule}</li>)}
        </ul>
        </>}
        </div>
      </div>
    </div>
  )
}
