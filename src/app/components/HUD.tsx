import { useStore } from 'zustand'
import { match, setMode } from '../../game/systems/Match'
import type { MapConfig } from '../../shared/types/game'

const MODES = ['Tập sút', '1v1', '2v2', '3v3', '4v4', '5v5']

const CONTROL_HINTS = [
  { key: 'Z', action: 'Rê sát' },
  { key: 'SPACE', action: 'Sút · Giữ tăng lực' },
  { key: 'E', action: 'Chuyền' },
  { key: 'Q', action: 'Xoạc' },
  { key: 'R', action: 'Đá lại' },
  { key: 'W A S D', action: 'Di chuyển' },
  { key: 'SHIFT', action: 'Chạy nhanh' },
]

export function HUD({ mapConfig }: { mapConfig: MapConfig }) {
  const { phase, seconds, number, size, away, goals, saves, power, aim } = useStore(match)
  const restart = phase.kind === 'restart' ? phase.restart : null
  const result = phase.kind === 'result' ? phase.result : null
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
          <span className="text-white/40">/</span>
          <div className="text-center text-xs font-bold text-sky-300">{size ? 'XANH' : 'CẢN PHÁ'}<div className="text-2xl text-white">{size ? away : saves}</div></div>
        </div>
      </header>
      <nav aria-label="Chế độ chơi" className="pointer-events-auto absolute top-24 left-5 flex gap-1 rounded-xl bg-charcoal/90 p-1 shadow-lg">
        {MODES.map((label, index) => (
          <button key={label} type="button" aria-pressed={size === index}
            className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${size === index ? 'bg-warm-yellow text-charcoal' : 'text-cream hover:bg-white/15'}`}
            onClick={event => {
              event.currentTarget.blur()
              setMode(index)
            }}>{label}</button>
        ))}
      </nav>
      <div aria-live="polite" className="absolute bottom-24 left-1/2 -translate-x-1/2 rounded-xl bg-charcoal/90 px-5 py-3 text-center text-sm font-bold shadow-lg">
        {restart ? <span className="text-warm-yellow">
          {restart.team === 1 ? 'ĐỎ' : 'XANH'} · {{kickoff:'Giao bóng',line:'Đá biên',corner:'Phạt góc',indirect:'Phạt gián tiếp',clearance:size >= 2 ? 'Ném phát bóng' : 'Phát bóng',keeper:'Thủ môn giữ bóng'}[restart.kind]}{restart.kind !== 'kickoff' && ` · ${seconds}s`}
          {restart.team < 0 ? ' · Chờ đối thủ đá' : restart.kind === 'kickoff' ? ' · E chuyền về · WASD đổi hướng' : ' · WASD ngắm · E chuyền / Space sút'}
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
          {CONTROL_HINTS.map(({ key, action }) => (
            <span key={key} className="flex items-center gap-1.5 pr-2 last:pr-0">
              <kbd className="rounded-md border border-white/20 bg-white/10 px-1.5 py-0.5 font-bold text-warm-yellow">{key}</kbd>
              <span className="text-cream/80">{action}</span>
            </span>
          ))}
        </div>

        <div className="rounded-xl border border-white/10 bg-charcoal/65 px-3 py-1.5 text-[11px] text-cream/60 backdrop-blur-sm">
          F · Ngã   C · Ăn mừng
        </div>
      </footer>
    </div>
  )
}
