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
import { Gauge } from './Gauge'
import { FOCUS } from './touch'
import { PauseMenu } from './PauseMenu'
import { Scorers } from './Scorers'
import type { MapConfig } from '../../shared/types/game'

/** A key cap in the help, with its own colour. */
function Key({ children, className = '' }: { children: string; className?: string }) {
  return <kbd className={`key ml-1.5 inline-block min-w-6 px-1.5 text-center text-xs/5 [-webkit-text-stroke:0] ${className}`}>{children}</kbd>
}

export function HUD({ mapConfig }: { mapConfig: MapConfig }) {
  const { phase, clock, number, size, paused, away, goals, saves, power, aim, chargingPass, scorer, summary, challenge, cup, special } = useStore(match)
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
    {/* A match goal plays the full-screen F4 cinematic: hide standard HUD chrome, keeping PauseMenu usable when paused. */}
    <div inert={paused} className={`pointer-events-none absolute inset-0 flex flex-col justify-between p-5 text-ink ${teamGoal ? 'hidden' : special ? 'invisible' : ''}`}>
      <header className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 font-comic font-black">
          <div className="board flex items-center gap-2 px-2.5 py-0.5">
            <span className="border-b-4 border-[#ff5a4e] text-sm">{size ? 'ĐỎ' : 'BÀN'}</span>
            <span className="min-w-6 text-center text-3xl tabular-nums">{goals}</span>
            <span aria-hidden="true">–</span>
            <span className="min-w-6 text-center text-3xl tabular-nums">{size ? away : saves}</span>
            <span className="border-b-4 border-[#54affe] text-sm">{size ? opponent || 'XANH' : 'CẢN PHÁ'}</span>
          </div>
          {size > 0 && <span role="timer" aria-label="Thời gian còn lại"
            className={`panel -rotate-2 px-2.5 py-1.5 text-lg tabular-nums ${clock <= 10 ? 'text-team-red' : ''}`}>
            {Math.floor(clock / 60)}:{String(clock % 60).padStart(2, '0')}
          </span>}
        </div>
        <h1 className={`shout hidden text-lg lg:block ${!paused && !matchUnderway() || (cup && clock === 0) ? 'xl:invisible' : ''}`} title={mapConfig.name}>SÂN PHỦI</h1>
        <div className={`pointer-events-auto flex shrink-0 gap-2.5 ${cup ? 'flex-col items-end sm:flex-row' : ''}`}>
          <button type="button" aria-pressed={!muted} onClick={event => {
            event.currentTarget.blur()
            toggleMuted()
          }} className={`btn px-3 py-2 text-xs ${FOCUS}`}>
            Âm thanh {muted ? 'tắt' : 'bật'}
          </button>
          {!fullTime && <button type="button" onClick={event => {
            event.currentTarget.blur()
            inputManager.press('KeyP')
          }} className={`btn px-3 py-2 text-xs ${FOCUS}`}>
            Tạm dừng (P)
          </button>}
        </div>
      </header>
      {!paused && !matchUnderway() && <div className={`pointer-events-auto absolute right-5 left-5 flex flex-wrap gap-2 xl:top-5.5 xl:right-auto xl:left-[calc(50%+2rem)] xl:w-max xl:-translate-x-1/2 ${cup ? 'top-28 sm:top-18' : 'top-18'}`}>
        <MatchOptions />
      </div>}
      {cup && clock === 0 && !fullTime && <div role="status" className="strip absolute! top-28 left-1/2 w-max max-w-[90vw] -translate-x-1/2 px-8 py-1.5 text-center font-comic text-sm font-black text-paper! sm:top-18 xl:top-5.5">
        BÀN THẮNG VÀNG! Ai ghi trước thắng
      </div>}
      {challenge && !fullTime && <div className="panel sheet absolute! top-44 left-5 py-2.5 pr-4 pl-6 text-xs font-bold sm:top-32">
        <span className="font-comic text-sm font-black text-team-red">{shotLabel(challenge, !result)} · {challenge.points} điểm</span>
        <span className="ml-3">Kỷ lục {challenge.best}</span>
        {rival !== null && <div className="mt-1">{rivalLabel(rival)}</div>}
        {inBonus(challenge) && <div className="mt-1 text-team-red">{BONUS}</div>}
        {!result && <div className="mt-1">Nhắm {targetFor(challenge.attempt) === -1 ? 'góc trái (1)' : 'góc phải (3)'} · Giữ D rồi thả</div>}
      </div>}
      {fullTime && challenge && <ChallengeEnd />}
      {/* Always there, so the live region inside is never remounted. */}
      <div className={fullTime && !challenge ? 'end-stage' : 'contents'}>
      <div className={`text-center text-sm font-bold ${fullTime && !challenge ? 'panel sheet py-5 pr-10 pl-12' :
        `absolute left-1/2 -translate-x-1/2 ${fullTime ? '' : `bottom-32 max-w-[85vw] ${restart || power > 0 ? 'panel absolute! px-5 py-2' : ''}`}`}`}>
        {/* Always mounted so each new message is announced. Ticking numbers and hints stay outside it. */}
        <div aria-live="polite" className={`inline ${fullTime ? 'low:grid low:grid-cols-[auto_auto] low:items-center low:gap-x-8' : ''}`}>
        {message && (fullTime ? <>
          <p className="pop low:col-start-1"><span className="strip [--strip:var(--color-ink)] text-4xl"><span className="shout">HẾT GIỜ</span></span></p>
          <p className={`low:col-start-1 mt-1 font-comic text-3xl/10 font-black ${goals > away ? 'text-team-red' : goals < away ? 'text-team-blue' : ''}`}>{champion ? 'VÔ ĐỊCH KHU PHỐ!' : goals > away ? 'ĐỘI ĐỎ THẮNG!' : goals < away ? `${blueTeam} THẮNG!` : 'HÒA!'}</p>
          <p className="low:col-start-1 font-comic text-5xl/14 font-black tabular-nums"><span className="circled"><span className="text-team-red">{goals}</span> – <span className="text-team-blue">{away}</span></span></p>
          <Scorers className="mx-auto mt-1 max-w-64 low:col-span-2 low:col-start-1 low:row-start-4 low:max-w-none" />
          {summary && <table className="low:col-start-2 low:row-start-1 low:row-span-2 mx-auto mt-2 tabular-nums">
            <thead>
              <tr className="font-comic text-xs font-black">
                <th scope="col" className="text-right text-team-red">ĐỎ</th>
                <td />
                <th scope="col" className="text-left text-team-blue">{opponent || 'XANH'}</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Cú sút', summary.shots.red, summary.shots.blue],
                ['Giữ bóng', `${summary.possession}%`, `${100 - summary.possession}%`],
                ['Xoạc trúng bóng', summary.tackles, '–'],
              ].map(([label, red, blue]) => <tr key={label}>
                <td className="text-right text-team-red">{red}</td>
                <th scope="row" className="px-4 py-0.5 font-medium">{label}</th>
                <td className="text-left text-team-blue">{blue}</td>
              </tr>)}
            </tbody>
          </table>}
          <button type="button" onClick={() => inputManager.press('KeyR')}
            className={`btn btn-main low:col-start-2 low:row-start-3 pointer-events-auto mt-4 low:mt-0 low:justify-self-center px-8 py-2.5 text-lg ${FOCUS}`}>
            {!cup ? 'Đấu lại (R)' : goals > away && !champion ? 'Trận tiếp (R)' : 'Đá lại (R)'}
          </button>
        </> : restart ? <span className="font-comic text-base font-black">
          {restart.reason && <span className="mb-1 block text-team-red">{REASONS[restart.reason]}</span>}
          {restart.team === 1 ? 'ĐỎ' : opponent || 'XANH'} · {{kickoff:'Giao bóng',line:'Đá biên',corner:'Phạt góc',indirect:'Phạt gián tiếp',clearance:size >= 2 ? 'Ném phát bóng' : 'Phát bóng',keeper:'Thủ môn giữ bóng'}[restart.kind]}
        </span> : result && <span className={`strip pop text-4xl whitespace-nowrap ${result === 'miss' ? '[--strip:var(--color-ink)]' : result === 'goal' ? '' : '[--strip:var(--color-team-blue)]'}`}><span className="shout">
          {result === 'away' ? `${blueTeam} GHI BÀN!${scorerLabel ? ` · ${scorerLabel}` : ''}` : result === 'goal' ? challenge ? challenge.hit ? 'TRÚNG ĐÍCH +2' : 'VÀO LƯỚI +1' : `VÀOOO!${scorerLabel ? ` · ${scorerLabel}` : ''}` : result === 'miss' ? 'SÚT TRƯỢT' : 'THỦ MÔN CẢN PHÁ!'}
        </span></span>)}
        </div>
        {restart && <span>
          {keeperControl ? ' · ↑↓←→ Di chuyển · S chuyền / D ném xa' : restart.team < 0 ? ' · ↑↓←→ Chọn vị trí' : distributing ? ' · S chuyền / D ném xa' : power > 0 ? ' · Thả phím để đá' :
            ` · Giữ S chuyền / D ${canScoreDirect(restart, 1) ? 'sút' : 'đá mạnh'}`}
        </span>}
        {power > 0 && <div aria-hidden="true" className="mt-1 text-xs tabular-nums">
          {keeperControl || distributing ? 'Lực ném' : chargingPass ? 'Lực chuyền' : 'Lực sút'} · {power}%
          <div className="mt-1.5 h-3 w-48 overflow-hidden rounded-full border-2 border-ink bg-white">
            <div className={`h-full ${power > 85 ? 'bg-team-red' : 'bg-shout'}`} style={{ width: power + '%' }} />
          </div>
        </div>}
      </div>
      </div>
      <footer className="flex items-end justify-between gap-2">
        <div className="flex flex-col items-start gap-2.5">
        <Gauge />
        <div className="panel px-4 py-2">
          <div className="font-comic text-base font-black">{controlledTag}
            <span className="ml-2 text-xs text-team-red">{challenge ? '5 cú sút' : cup ? `Trận ${cup.round + 1}/${CUP.length}` : MODES[size]}</span>
          </div>
          <div className="text-[11px] font-semibold">{keeperControl ? 'Thủ môn · ↑↓←→ di chuyển' : size === 1 ? 'Sút theo hướng mặt' : <>Góc sút · {aim < 0 ? 'Trái' : aim > 0 ? 'Phải' : 'Giữa'}</>}</div>
        </div>
        </div>
        {size > 0 && <div className="absolute bottom-4 left-1/2 hidden -translate-x-1/2 sm:block"><Radar pitch={pitch} /></div>}
        <div className="say flex flex-col items-end gap-1.5 text-[13px]">
          {keeperControl ? <>
          <div><Key>↑↓←→</Key> Di chuyển thủ môn</div>
          <div><Key className="text-[#8fd0ff]">S</Key> Chuyền <Key className="text-[#ff8a7a]">D</Key> Ném xa</div>
          </> : challenge ? <div><Key className="text-shout">1 / 2 / 3</Key> Chọn góc <Key className="text-[#ff8a7a]">D</Key> Sút</div> : <>
          <div><Key>↑↓←→</Key> Di chuyển <Key className="text-[#9fe08a]">E</Key> Chạy</div>
          <div><Key className="text-[#8fd0ff]">S</Key> Chuyền <Key className="text-[#ff8a7a]">D</Key> Sút <Key className="text-shout">A</Key> {size ? 'Xoạc / Bổng' : 'Bổng'}</div>
          {size >= 3 && <div><Key className="text-[#8fd0ff]">S</Key> / <Key className="text-[#ffb45e]">Q</Key> Đổi người khi không cầm bóng · <Key className="text-[#ffb45e]">Q</Key> khi có bóng: gọi đồng đội chạy chỗ</div>}
          {size >= 3 && <div><Key className="text-[#e3b5ff]">W</Key> Chọc khe</div>}
          </>}
        </div>
      </footer>
    </div>
    {paused && <PauseMenu />}
  </>)
}
