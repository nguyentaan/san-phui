import { inputManager } from '../../game/controls/InputManager'

const CONTROLS = [
  ['W A S D', 'Di chuyển và chọn hướng'],
  ['SHIFT', 'Chạy nhanh'],
  ['Z', 'Rê bóng sát chân'],
  ['SPACE', 'Giữ để tăng lực, thả để sút'],
  ['1 / 2 / 3', 'Chỉnh góc sút'],
  ['E', 'Chuyền cho đồng đội có vòng xanh'],
  ['Q', 'Xoạc bóng'],
  ['X', 'Đổi sang đồng đội có vòng trắng'],
  ['R', 'Đá lại từ giữa sân, đội Xanh giao bóng'],
]

const RULES = [
  'Trận đấu kéo dài 3 phút. Đồng hồ dừng khi bóng ngoài cuộc.',
  'Xoạc trúng bóng thì cướp được bóng. Xoạc hụt thì nằm sân.',
  'Trừ giao bóng, mọi quả đá phạt phải thực hiện trong 4 giây.',
  'Từ 3v3, người đá phạt không được chạm bóng hai lần liên tiếp.',
]

export function PauseMenu() {
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="pause-title"
      className="pointer-events-auto absolute inset-0 z-10 flex items-center justify-center overflow-y-auto bg-charcoal/60 p-4">
      <div className="m-auto w-full max-w-xl rounded-2xl bg-charcoal px-7 py-6 text-sm text-cream shadow-lg">
        <h2 id="pause-title" className="text-2xl font-extrabold text-warm-yellow">Tạm dừng</h2>
        <h3 className="mt-4 font-bold">Cách chơi</h3>
        <dl className="mt-2 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1.5">
          {CONTROLS.map(([key, action]) => (
            <div key={key} className="contents">
              <dt><kbd className="rounded-md border border-white/20 bg-white/10 px-1.5 py-0.5 text-xs font-bold text-warm-yellow">{key}</kbd></dt>
              <dd className="text-cream/90">{action}</dd>
            </div>
          ))}
        </dl>
        <h3 className="mt-4 font-bold">Luật sân phủi</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-cream/90">
          {RULES.map(rule => <li key={rule}>{rule}</li>)}
        </ul>
        <button type="button" autoFocus onClick={() => inputManager.press('KeyP')}
          className="mt-6 cursor-pointer rounded-lg bg-warm-yellow px-5 py-2 font-bold text-charcoal transition-colors hover:bg-cream">
          Tiếp tục (P)
        </button>
      </div>
    </div>
  )
}
