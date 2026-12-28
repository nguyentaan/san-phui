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
  ['S', 'Chuyền cho đồng đội có vòng xanh. Giữ để tăng lực'],
  ['A', 'Chuyền bổng khi có bóng, xoạc khi mất bóng'],
  ['Q', 'Đổi sang đồng đội có vòng trắng khi không cầm bóng'],
  ['P / Esc', 'Tạm dừng hoặc tiếp tục trận đấu'],
  ['R', 'Giao bóng lại hoặc chơi lại sau khi kết thúc'],
  ['F / C', 'Ngã / Ăn mừng'],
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
      className="pointer-events-auto absolute inset-0 z-10 flex items-center justify-center overflow-y-auto bg-charcoal/60 p-4">
      <div className="m-auto max-h-full w-full max-w-xl overflow-y-auto rounded-2xl bg-charcoal px-5 py-4 text-xs text-cream shadow-lg">
        <h2 id="pause-title" className="text-2xl font-extrabold text-warm-yellow">Tạm dừng</h2>
        <div className="mt-2 flex gap-2">
          <button type="button" autoFocus onClick={() => inputManager.press('KeyP')}
            className={`rounded-lg bg-warm-yellow px-4 py-2 font-bold text-charcoal hover:bg-cream ${FOCUS}`}>
            Tiếp tục (P)
          </button>
          <button type="button" onClick={() => setShowSettings(!showSettings)}
            className={`rounded-lg bg-white/10 px-4 py-2 font-bold hover:bg-white/20 ${FOCUS}`}>
            {showSettings ? 'Cách chơi' : fixedLevel ? 'Chế độ' : 'Chế độ và độ khó'}
          </button>
        </div>
        {showSettings ? <div className="mt-4"><MatchOptions /></div> : <>
        <dl className="mt-2 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-0.5">
          {CONTROLS.map(([key, action]) => (
            <div key={key} className="contents">
              <dt><kbd className="rounded-md border border-white/20 bg-white/10 px-1.5 py-0.5 text-xs font-bold text-warm-yellow">{key}</kbd></dt>
              <dd className="text-cream/90">{action}</dd>
            </div>
          ))}
        </dl>
        <h3 className="mt-2 font-bold">Luật sân phủi</h3>
        <ul className="mt-1 list-disc pl-5 text-cream/90">
          {RULES.map(rule => <li key={rule}>{rule}</li>)}
        </ul>
        </>}
      </div>
    </div>
  )
}
