import { useStore } from 'zustand'
import { sound, toggleMuted } from '../../game/audio/Sound'
import { inputManager } from '../../game/controls/InputManager'
import type { Difficulty } from '../../game/core/GameConfig'
import { match, matchUnderway, setDifficulty, setMode } from '../../game/systems/Match'
import { canScoreDirect } from '../../game/systems/Restarts'
import { PauseMenu } from './PauseMenu'
import type { MapConfig } from '../../shared/types/game'

const MODES = ['Tập sút', '1v1', '2v2', '3v3', '4v4', '5v5']

const LEVELS: [Difficulty, string][] = [['easy', 'Dễ'], ['normal', 'Vừa'], ['hard', 'Khó']]

const REASONS = {
  late: 'Quá 4 giây',
  twice: 'Chạm bóng hai lần',
  direct: 'Không tính bàn: chưa ai chạm bóng',
  area: 'Ném lại: bóng chưa ra khỏi vòng cấm',
}

/** `from` is the smallest match size where the key does something. */
const CONTROL_HINTS = [
  { key: 'Z', action: 'Rê sát' },
  { key: 'SPACE', action: 'Sút · Giữ tăng lực' },
  { key: 'E', action: 'Chuyền' },
  { key: 'Q', action: 'Xoạc', from: 1 },
  { key: 'X', action: 'Đổi người', from: 3 },
  { key: 'R', action: 'Đá lại' },
  { key: 'W A S D', action: 'Di chuyển' },
  { key: 'SHIFT', action: 'Chạy nhanh' },
]

export function HUD({ mapConfig }: { mapConfig: MapConfig }) {
  const { phase, clock, seconds, number, size, difficulty, paused, away, goals, saves, power, aim, summary } = useStore(match)
  const { muted } = useStore(sound)
  const restart = phase.kind === 'restart' ? phase.restart : null
  const result = phase.kind === 'result' ? phase.result : null
  const fullTime = phase.kind === 'fullTime'
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-5 text-cream">
      <header className="flex items-start justify-between gap-4">
        <div className="rounded-2xl border border-white/10 bg-charcoal/75 px-4 py-3 shadow-lg backdrop-blur-sm">
          <div className="flex items-center gap-2.5">
            <span className="inline-block h-3 w-3 rounded-full bg-coral shadow-[0_0_10px_#E76F51]" />
            <h1 className="text-xl font-extrabold tracking-wide text-cream">SÂN PHỦI</h1>
            <span className="rounded-full bg-warm-yellow/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-warm-yellow">
              {MODES[size]} · #{restart?.team === 1 && size >= 2 && (restart.kind === 'keeper' || restart.kind === 'clearance') ? 1 : number}
            </span>
          </div>
          <p className="mt-1 hidden md:block text-xs font-medium text-cream/70">{mapConfig.name} · {mapConfig.subtitle}</p>
        </div>

        <div className="flex items-center gap-4 rounded-2xl border border-white/15 bg-charcoal/90 px-5 py-2 shadow-lg">
          <div className="text-center text-xs font-bold text-coral">{size ? 'ĐỎ' : 'BÀN THẮNG'}<div className="text-2xl text-white">{goals}</div></div>
          {size ? <span role="timer" aria-label="Thời gian còn lại"
            className={`w-14 text-center text-xl font-extrabold tabular-nums ${clock <= 10 ? 'text-coral' : 'text-warm-yellow'}`}>
            {Math.floor(clock / 60)}:{String(clock % 60).padStart(2, '0')}
          </span> : <span className="text-white/40">/</span>}
          <div className="text-center text-xs font-bold text-sky-300">{size ? 'XANH' : 'CẢN PHÁ'}<div className="text-2xl text-white">{size ? away : saves}</div></div>
        </div>
      </header>
      <div className="pointer-events-auto absolute top-24 left-5 flex flex-wrap gap-2">
      <nav aria-label="Chế độ chơi" className="flex gap-1 rounded-xl bg-charcoal/90 p-1 shadow-lg">
        {MODES.map((label, index) => (
          <button key={label} type="button" aria-pressed={size === index}
            className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${size === index ? 'bg-warm-yellow text-charcoal' : 'text-cream hover:bg-white/15'}`}
            onClick={event => {
              event.currentTarget.blur()
              if (index !== size && matchUnderway() && !window.confirm('Bỏ trận đang đá và bắt đầu lại từ 0 – 0?')) return
              setMode(index)
            }}>{label}</button>
        ))}
      </nav>
      <div role="group" aria-label="Độ khó" className="flex gap-1 rounded-xl bg-charcoal/90 p-1 shadow-lg">
        {LEVELS.map(([level, label]) => (
          <button key={level} type="button" aria-pressed={difficulty === level}
            className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${difficulty === level ? 'bg-warm-yellow text-charcoal' : 'text-cream hover:bg-white/15'}`}
            onClick={event => {
              event.currentTarget.blur()
              setDifficulty(level)
            }}>{label}</button>
        ))}
      </div>
      </div>
      <div aria-live="polite" className={`absolute left-1/2 -translate-x-1/2 rounded-xl bg-charcoal/90 text-center text-sm font-bold shadow-lg ${fullTime ? 'top-1/2 -translate-y-1/2 px-10 py-7' : 'bottom-24 px-5 py-3'}`}>
        {fullTime ? <>
          <p className="text-cream/70">HẾT GIỜ</p>
          <p className="mt-1 text-2xl text-warm-yellow">{goals > away ? 'ĐỘI ĐỎ THẮNG!' : goals < away ? 'ĐỘI XANH THẮNG!' : 'HÒA!'}</p>
          <p className="mt-2 text-4xl font-extrabold tabular-nums"><span className="text-coral">{goals}</span> – <span className="text-sky-300">{away}</span></p>
          {summary && <table className="mx-auto mt-4 tabular-nums">
            <tbody>
              {[
                ['Cú sút', summary.shots.red, summary.shots.blue],
                ['Giữ bóng', `${summary.possession}%`, `${100 - summary.possession}%`],
                ['Xoạc trúng bóng', summary.tackles, '–'],
              ].map(([label, red, blue]) => <tr key={label}>
                <td className="text-right text-coral">{red}</td>
                <th scope="row" className="px-4 py-0.5 font-medium text-cream/80">{label}</th>
                <td className="text-left text-sky-300">{blue}</td>
              </tr>)}
            </tbody>
          </table>}
          <button type="button" onClick={() => inputManager.press('KeyR')}
            className="pointer-events-auto mt-5 cursor-pointer rounded-lg bg-warm-yellow px-5 py-2 text-charcoal transition-colors hover:bg-cream">
            Đấu lại (R)
          </button>
        </> : restart ? <span className="text-warm-yellow">
          {restart.reason && <span className="mb-1 block text-white">{REASONS[restart.reason]}</span>}
          {restart.team === 1 ? 'ĐỎ' : 'XANH'} · {{kickoff:'Giao bóng',line:'Đá biên',corner:'Phạt góc',indirect:'Phạt gián tiếp',clearance:size >= 2 ? 'Ném phát bóng' : 'Phát bóng',keeper:'Thủ môn giữ bóng'}[restart.kind]}{restart.kind !== 'kickoff' && ` · ${seconds}s`}
          {restart.team < 0 ? ' · Chờ đối thủ đá' : ` · WASD ngắm · E ${size >= 3 ? 'chuyền' : 'chạm bóng'} / Space ${canScoreDirect(restart, 1) ? 'sút' : 'đá mạnh'}`}
        </span> : result ? <span className="text-xl text-warm-yellow">{result === 'away' ? 'ĐỘI XANH GHI BÀN!' : result === 'goal' ? 'VÀOOO!' : 'THỦ MÔN CẢN PHÁ!'}</span> :
          power ? <>
            {aim < 0 ? 'Chỉnh trái' : aim > 0 ? 'Chỉnh phải' : 'Sút thẳng'} · {power}%
            <div className="mt-2 h-2 w-52 overflow-hidden rounded-full bg-white/20">
              <div className="h-full bg-warm-yellow" style={{ width: power + '%' }} />
            </div>
          </> : <span>WASD · Hướng sút　1 / 2 / 3 · Chỉnh góc　<strong className="text-warm-yellow">{aim < 0 ? 'Chỉnh trái' : aim > 0 ? 'Chỉnh phải' : 'Sút thẳng'}</strong></span>}
      </div>

      <footer className="flex items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-charcoal/75 px-3 py-2 text-xs backdrop-blur-sm">
          {CONTROL_HINTS.filter(({ from = 0 }) => size >= from).map(({ key, action }) => (
            <span key={key} className="flex items-center gap-1.5 pr-2 last:pr-0">
              <kbd className="rounded-md border border-white/20 bg-white/10 px-1.5 py-0.5 font-bold text-warm-yellow">{key}</kbd>
              <span className="text-cream/80">{action}</span>
            </span>
          ))}
        </div>

        <div className="flex flex-col items-end gap-2">
          <button type="button"
            onClick={event => {
              event.currentTarget.blur()
              inputManager.press('KeyP')
            }}
            className="pointer-events-auto cursor-pointer rounded-xl bg-charcoal/90 px-3 py-1.5 text-xs font-bold text-cream shadow-lg transition-colors hover:bg-charcoal">
            Tạm dừng (P)
          </button>
          <button type="button" aria-pressed={!muted}
            onClick={event => {
              event.currentTarget.blur()
              toggleMuted()
            }}
            className="pointer-events-auto cursor-pointer rounded-xl bg-charcoal/90 px-3 py-1.5 text-xs font-bold text-cream shadow-lg transition-colors hover:bg-charcoal">
            Âm thanh: {muted ? 'Tắt' : 'Bật'}
          </button>
          <div className="rounded-xl border border-white/10 bg-charcoal/65 px-3 py-1.5 text-[11px] text-cream/60 backdrop-blur-sm">
            F · Ngã   C · Ăn mừng
          </div>
        </div>
      </footer>
      {paused && <PauseMenu />}
    </div>
  )
}
