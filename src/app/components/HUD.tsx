import { useMemo } from 'react'
import { useStore } from 'zustand'
import { sound, toggleMuted } from '../../game/audio/Sound'
import { inputManager } from '../../game/controls/InputManager'
import { MatchOptions } from './MatchOptions'
import { MODES, REASONS } from './modes'
import { match, matchUnderway, targetFor } from '../../game/systems/Match'
import { playerTag } from '../../game/core/Roster'
import { CUP } from '../../game/core/CupConfig'
import { canScoreDirect } from '../../game/systems/Restarts'
import { ChallengeEnd } from './ChallengeEnd'
import { readRival } from './challengeLink'
import { BONUS, inBonus, rivalLabel, shotLabel } from './challengeText'
import { pitchFor } from '../../game/core/GameConfig'
import { Radar } from './Radar'
import { FOCUS } from './touch'
import { PauseMenu } from './PauseMenu'
import type { MapConfig } from '../../shared/types/game'

export function HUD({ mapConfig }: { mapConfig: MapConfig }) {
  const { phase, clock, seconds, number, size, paused, away, goals, saves, power, aim, chargingPass, scorer, summary, challenge, cup } = useStore(match)
  const { muted } = useStore(sound)
  const pitch = useMemo(() => pitchFor(mapConfig.pitch, size), [mapConfig.pitch, size])
  const restart = phase.kind === 'restart' ? phase.restart : null
  const result = phase.kind === 'result' ? phase.result : null
  const fullTime = phase.kind === 'fullTime'
  const rival = readRival(location.search)
  const opponent = cup && CUP[cup.round].name
  const blueTeam = opponent ? opponent.toUpperCase() : 'ĐỘI XANH'
  const champion = cup?.round === CUP.length - 1 && goals > away
  const distributing = size >= 2 && (restart?.kind === 'keeper' || restart?.kind === 'clearance')
  const keeperControl = distributing && restart?.team === 1
  const controlledTag = playerTag(1, keeperControl ? 1 : number)
  const scorerLabel = scorer ? `${scorer.ownGoal ? 'Phản lưới · ' : ''}#${scorer.number} ${scorer.name.toUpperCase()}` : ''
  const teamGoal = size > 0 && (result === 'goal' || result === 'away')
  const message = fullTime ? !challenge : !teamGoal && !!(result || restart)
  return (<>
    {/* A match goal plays the full-screen cinematic: hide the standard HUD chrome so only the title/card show. */}
    <div inert={paused} className={`pointer-events-none absolute inset-0 flex flex-col justify-between p-5 text-cream ${teamGoal ? 'hidden' : ''}`}>
      <header className="flex items-start justify-between gap-2">
        <div className="flex items-center overflow-hidden rounded-xl bg-[#0a1726]/95 text-xs font-black shadow-lg">
          <div className="flex items-center gap-2 border-l-4 border-[#ff574c] px-3 py-2">
            <span className="text-[#ff8176]">{size ? 'ĐỎ' : 'BÀN'}</span>
            <span className="text-xl text-white">{goals}</span>
          </div>
          {size && <span role="timer" aria-label="Thời gian còn lại"
            className={`bg-white/10 px-3 py-3 text-sm tabular-nums ${clock <= 10 ? 'text-coral' : 'text-warm-yellow'}`}>
            {Math.floor(clock / 60)}:{String(clock % 60).padStart(2, '0')}
          </span>}
          <div className="flex items-center gap-2 border-r-4 border-[#4b9fff] px-3 py-2">
            <span className="text-xl text-white">{size ? away : saves}</span>
            <span className="text-sky-300">{size ? opponent || 'XANH' : 'CẢN PHÁ'}</span>
          </div>
        </div>
        <h1 className="hidden text-sm font-black italic tracking-wider text-white drop-shadow-md lg:block" title={mapConfig.name}>SÂN PHỦI</h1>
        <div className={`pointer-events-auto flex shrink-0 gap-1.5 ${cup ? 'flex-col items-end sm:flex-row' : ''}`}>
          <button type="button" aria-pressed={!muted} onClick={event => {
            event.currentTarget.blur()
            toggleMuted()
          }} className={`rounded-lg bg-[#0a1726]/90 px-3 py-2.5 text-xs font-bold hover:bg-night ${FOCUS}`}>
            Âm thanh {muted ? 'tắt' : 'bật'}
          </button>
          {!fullTime && <button type="button" onClick={event => {
            event.currentTarget.blur()
            inputManager.press('KeyP')
          }} className={`rounded-lg bg-[#0a1726]/90 px-3 py-2.5 text-xs font-bold hover:bg-night ${FOCUS}`}>
            Tạm dừng (P)
          </button>}
        </div>
      </header>
      {!paused && !matchUnderway() && <div className={`pointer-events-auto absolute right-5 left-5 flex flex-wrap gap-2 ${cup ? 'top-28 sm:top-18' : 'top-18'}`}>
        <MatchOptions />
      </div>}
      {cup && clock === 0 && !fullTime && <div role="status" className="absolute top-28 left-1/2 w-max max-w-[90vw] sm:top-18 -translate-x-1/2 rounded-lg bg-warm-yellow px-4 py-2 text-center text-xs font-black text-charcoal shadow-lg">
        BÀN THẮNG VÀNG! Ai ghi trước thắng
      </div>}
      {challenge && !fullTime && <div className="absolute top-44 left-5 rounded-lg sm:top-32 bg-night/90 px-4 py-2 text-xs font-bold">
        <span className="text-warm-yellow">{shotLabel(challenge, !result)} · {challenge.points} điểm</span>
        <span className="ml-3">Kỷ lục {challenge.best}</span>
        {rival !== null && <div className="mt-1">{rivalLabel(rival)}</div>}
        {inBonus(challenge) && <div className="mt-1 text-warm-yellow">{BONUS}</div>}
        {!result && <div className="mt-1">Nhắm {targetFor(challenge.attempt) === -1 ? 'góc trái (1)' : 'góc phải (3)'} · Giữ D rồi thả</div>}
      </div>}
      {fullTime && challenge && <ChallengeEnd />}
      <div className={`absolute left-1/2 -translate-x-1/2 text-center text-sm font-bold ${fullTime ? 'top-1/2 -translate-y-1/2' : 'bottom-32 max-w-[85vw]'} ${message || power > 0 ? `rounded-xl bg-charcoal/90 shadow-lg ${fullTime ? 'px-10 py-7' : 'px-4 py-2'}` : ''}`}>
        {/* Always mounted so each new message is announced. Ticking numbers and hints stay outside it. */}
        <div aria-live="polite" className="inline">
        {message && (fullTime ? <>
          <p className="text-cream/70">HẾT GIỜ</p>
          <p className="mt-1 text-2xl text-warm-yellow">{champion ? 'VÔ ĐỊCH KHU PHỐ!' : goals > away ? 'ĐỘI ĐỎ THẮNG!' : goals < away ? `${blueTeam} THẮNG!` : 'HÒA!'}</p>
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
            className={`pointer-events-auto mt-5 cursor-pointer rounded-lg bg-warm-yellow px-5 py-2 text-charcoal transition-colors hover:bg-cream ${FOCUS}`}>
            {!cup ? 'Đấu lại (R)' : goals > away && !champion ? 'Trận tiếp (R)' : 'Đá lại (R)'}
          </button>
        </> : restart ? <span className="text-warm-yellow">
          {restart.reason && <span className="mb-1 block text-white">{REASONS[restart.reason]}</span>}
          {restart.team === 1 ? 'ĐỎ' : opponent || 'XANH'} · {{kickoff:'Giao bóng',line:'Đá biên',corner:'Phạt góc',indirect:'Phạt gián tiếp',clearance:size >= 2 ? 'Ném phát bóng' : 'Phát bóng',keeper:'Thủ môn giữ bóng'}[restart.kind]}
        </span> : result && <span className="goal-banner block text-xl font-black italic text-warm-yellow">
          {result === 'away' ? `${blueTeam} GHI BÀN!${scorerLabel ? ` · ${scorerLabel}` : ''}` : result === 'goal' ? challenge ? challenge.hit ? 'TRÚNG ĐÍCH +2' : 'VÀO LƯỚI +1' : `VÀOOO!${scorerLabel ? ` · ${scorerLabel}` : ''}` : result === 'miss' ? 'SÚT TRƯỢT' : 'THỦ MÔN CẢN PHÁ!'}
        </span>)}
        </div>
        {restart && <span className="text-warm-yellow">
          {restart.kind !== 'kickoff' && ` · ${seconds}s`}
          {restart.team < 0 ? ' · ↑↓←→ Chọn vị trí' : keeperControl ? ' · ↑↓←→ Di chuyển · S chuyền / D ném xa' : distributing ? ' · S chuyền / D ném xa' : power > 0 ? ' · Thả phím để đá' :
            ` · Giữ S chuyền / D ${canScoreDirect(restart, 1) ? 'sút' : 'đá mạnh'}`}
        </span>}
        {power > 0 && <div aria-hidden="true" className="mt-1 text-xs tabular-nums">
          {keeperControl || distributing ? 'Lực ném' : chargingPass ? 'Lực chuyền' : 'Lực sút'} · {power}%
          <div className="mt-1.5 h-2 w-48 overflow-hidden rounded-full bg-white/20">
            <div className={`h-full ${power > 85 ? 'bg-coral' : 'bg-warm-yellow'}`} style={{ width: power + '%' }} />
          </div>
        </div>}
      </div>
      <footer className="flex items-end justify-between gap-2">
        <div className="rounded-xl border-l-4 border-[#ff574c] bg-[#0a1726]/90 px-3 py-2 shadow-lg">
          <div className="text-sm font-black text-white">{controlledTag}
            <span className="ml-2 text-xs font-bold text-warm-yellow">{challenge ? '5 cú sút' : cup ? `Trận ${cup.round + 1}/${CUP.length}` : MODES[size]}</span>
          </div>
          <div className="mt-1 text-[11px] text-white/80">{keeperControl ? 'Thủ môn · ↑↓←→ di chuyển' : size === 1 ? 'Sút theo hướng mặt' : <>Góc sút · {aim < 0 ? 'Trái' : aim > 0 ? 'Phải' : 'Giữa'}</>}</div>
        </div>
        {size > 0 && <div className="absolute bottom-4 left-1/2 hidden -translate-x-1/2 sm:block"><Radar pitch={pitch} /></div>}
        <div className="rounded-xl bg-[#0a1726]/85 px-3 py-2 text-right text-[11px] font-semibold text-cream shadow-md">
          {keeperControl ? <>
          <div>↑↓←→ Di chuyển thủ môn</div>
          <div className="mt-1">S Chuyền · D Ném xa</div>
          </> : challenge ? <div>1 / 2 / 3 Chọn góc · D Sút</div> : <>
          <div>↑↓←→ Di chuyển · E Chạy</div>
          <div className="mt-1">S Chuyền · D Sút · A {size ? 'Xoạc / Bổng' : 'Bổng'}</div>
          {size >= 3 && <div className="mt-1">W Chọc khe · Q Đổi người</div>}
          </>}
        </div>
      </footer>
    </div>
    {paused && <PauseMenu />}
  </>)
}
