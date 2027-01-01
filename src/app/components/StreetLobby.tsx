import { useEffect, useLayoutEffect, useState } from 'react'
import { useStore } from 'zustand'
import { match } from '../../game/systems/Match'
import { MatchOptions } from './MatchOptions'
import { useMatchSession } from './matchSession'
import { LEVELS, MODES, RULES } from './modes'
import { FOCUS, isTouch } from './touch'
import './streetLobby.css'
import { tetTheme } from '../../shared/utils/tetTheme'
import { TetBackdrop, TetBadge } from './TetLobby'
import { listMapConfigs } from '../../game/maps/MapRegistry'
import { SAIGON_STREET_ID } from '../../game/maps/configurations/saigonStreet'
import type { TimeOfDay } from '../../shared/types/game'

/** Clean inline football icon: white ball, dark pentagon panels and seams (no bitmap assets). */
function FootballIcon({ className }: { className?: string }) {
  const patch = 'M32 4.8 L37.9 9.1 L35.64 16 L28.36 16 L26.1 9.1 Z'
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="32" r="28" className="football-skin" />
      <g className="football-patches">
        <path d={patch} transform="rotate(36 32 32)" />
        <path d={patch} transform="rotate(108 32 32)" />
        <path d={patch} transform="rotate(180 32 32)" />
        <path d={patch} transform="rotate(252 32 32)" />
        <path d={patch} transform="rotate(324 32 32)" />
        <path d="M32 23.5 L40.08 29.37 L37 38.88 L27 38.88 L23.92 29.37 Z" className="football-core" />
      </g>
      <g className="football-seams">
        <path d="M32 23.5 V4" />
        <path d="M40.08 29.37 L59.4 21.8" />
        <path d="M37 38.88 L49.8 56.4" />
        <path d="M27 38.88 L14.2 56.4" />
        <path d="M23.92 29.37 L4.6 21.8" />
      </g>
    </svg>
  )
}

/**
 * Pre-game waiting lobby: a selectable day/night Saigon street pitch drawn with CSS/DOM only.
 * Nothing from the simulation mounts while it is shown; `onEnter` is the single way into the match.
 */
export function StreetLobby({ onEnter, timeOfDay, onTimeOfDay, mapId, onMap }: { onEnter: () => void; timeOfDay: TimeOfDay; onTimeOfDay: (value: TimeOfDay) => void; mapId: string; onMap: (id: string) => void }) {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const size = useStore(match, state => state.size)
  const difficulty = useStore(match, state => state.difficulty)
  const challenge = useStore(match, state => !!state.challenge)
  const cup = useStore(match, state => state.cup)
  const session = useMatchSession()

  // The inline loading card from index.html is meant to be removed once the pitch is drawn.
  // The lobby replaces that first frame, so it removes the card itself.
  useLayoutEffect(() => {
    document.getElementById('loading')?.remove()
  }, [])

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  // Enter or Space enters too when focus is on the page itself instead of a control.
  // When the CTA has focus, the button's own native activation handles it.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || (event.key !== 'Enter' && event.key !== ' ' && event.code !== 'NumpadEnter')) return
      const target = event.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      event.preventDefault()
      onEnter()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onEnter])

  const street = mapId === SAIGON_STREET_ID
  const mode = challenge ? '5 cú sút' : cup ? `Giải khu phố · Trận ${cup.round + 1}` : MODES[size] ?? 'Sân phủi'
  const level = LEVELS.find(([id]) => id === difficulty)?.[1] ?? ''

  return (
    <section className="street-lobby" aria-labelledby="lobby-title" data-reduced={reduced ? 'true' : 'false'} data-tet={tetTheme ? 'true' : 'false'} data-time={timeOfDay} data-map={mapId}>
      <div className="lobby-scene" aria-hidden="true">
        <div className="lobby-sky" />
        <div className="lobby-sun"><i /></div>
        <div className="lobby-cloud lobby-cloud-a" />
        <div className="lobby-cloud lobby-cloud-b" />
        <div className="lobby-cloud lobby-cloud-c" />
        <div className="lobby-birds"><i /><i /><i /></div>
        <div className="lobby-wires"><i /><i /><i /></div>
        <div className="lobby-pole lobby-pole-a" />
        <div className="lobby-pole lobby-pole-b" />
        <div className="lobby-floodlight"><span className="lobby-flood-head"><i /><i /><i /><i /></span><b /></div>
        <div className="lobby-skyline">
          <div className="lobby-tube lobby-tube-a"><span className="lobby-tube-sign">CƠM TẤM</span></div>
          <div className="lobby-tube lobby-tube-b"><span className="lobby-tube-sign lobby-tube-sign-blue">TRÀ SỮA</span></div>
          <div className="lobby-tube lobby-tube-c" />
          <div className="lobby-tube lobby-tube-d"><span className="lobby-tube-sign lobby-tube-sign-red">SỬA XE</span></div>
          <div className="lobby-tube lobby-tube-e" />
          <div className="lobby-tube lobby-tube-f" />
        </div>
        <div className="lobby-tree lobby-tree-a"><i /><i /><i /><i /></div>
        <div className="lobby-tree lobby-tree-b"><i /><i /><i /></div>
        <div className="lobby-fence" />
        <div className="lobby-pitch">
          <span className="lobby-pitch-arc" />
          <span className="lobby-pitch-goal"><i /></span>
        </div>
        <div className="lobby-props">
          <div className="lobby-cart">
            <span className="lobby-cart-umbrella" />
            <span className="lobby-cart-sign lobby-sign-banhmi">BÁNH MÌ</span>
            <span className="lobby-cart-body" />
            <span className="lobby-cart-wheel" />
            <span className="lobby-steam"><i /><i /><i /></span>
          </div>
          <div className="lobby-table-set">
            <span className="lobby-drink-sign">TRÀ ĐÁ</span>
            <span className="lobby-table" />
            <span className="lobby-glass" />
            <span className="lobby-stool lobby-stool-red" />
            <span className="lobby-stool lobby-stool-blue" />
          </div>
          <div className="lobby-moto">
            <span className="lobby-moto-sign">XE ÔM</span>
            <span className="lobby-moto-body" />
            <span className="lobby-moto-wheel lobby-moto-wheel-a" />
            <span className="lobby-moto-wheel lobby-moto-wheel-b" />
          </div>
        </div>
        <div className="lobby-ball-wrap">
          <span className="lobby-ball-speed"><i /><i /><i /></span>
          <FootballIcon className="lobby-ball" />
        </div>
        {tetTheme && <TetBackdrop />}
        <div className="lobby-grain" />
        <div className="lobby-vignette" />
      </div>

      <div className="lobby-content">
        <div className="lobby-masthead">
          <div className="lobby-brand">
            <span className="lobby-crest"><FootballIcon /></span>
            <span>SÂN PHỦI · BÓNG ĐÁ KHU PHỐ SÀI GÒN</span>
          </div>
          <span className="lobby-open">{tetTheme ? 'XUÂN 2027 · KHAI SÂN' : (timeOfDay === 'day' ? 'SÂN ĐÃ SẴN SÀNG · 16:30' : 'SÂN ĐÃ SẴN SÀNG · 18:30')}</span>
        </div>

        <header className="lobby-hero">
          {tetTheme ? <TetBadge /> : <p className="lobby-kicker">Sân phủi Sài Gòn · Bóng đá đường phố · {timeOfDay === 'day' ? 'Chiều cuối tuần' : 'Kèo đêm'}</p>}
          <h1 id="lobby-title" className="lobby-title"><span>SÂN</span>{' '}<span>PHỦI</span></h1>
          <p className="lobby-tagline">{tetTheme ? 'Khai xuân lên sân. Cả năm may mắn!' : 'Hết giờ làm. Tới giờ ra sân.'}</p>
          <p className="lobby-lede">{tetTheme ? 'Mai vàng trước ngõ, đèn lồng rực sắc, anh em tụ họp làm một kèo đầu năm.' : (timeOfDay === 'day' ? 'Cỏ nhân tạo còn ấm nắng, trà đá đã rót sẵn, kèo chiều nay đang chờ bạn xỏ giày.' : 'Đèn sân đã sáng, trà đá đã rót sẵn, kèo tối nay đang chờ bạn xỏ giày.')}</p>
          <div className="lobby-tags" aria-hidden="true">
            <span className="lobby-tag">Đá phủi</span>
            <span className="lobby-tag lobby-tag-blue">{street ? "Hẻm Sài Gòn" : "Sài Gòn"}</span>
            <span className="lobby-tag lobby-tag-paper">{tetTheme ? 'Lì xì may mắn' : 'Trà đá 0đ'}</span>
          </div>
          {size > 0 && !challenge && <div className="lobby-scoreboard" aria-hidden="true">
            <span className="lobby-score-label">{tetTheme ? 'KÈO KHAI XUÂN' : (timeOfDay === 'day' ? 'KÈO CHIỀU NAY' : 'KÈO TỐI NAY')}</span>
            <span className="lobby-score-team lobby-score-red">ĐỎ</span>
            <strong>{size}</strong><i>VS</i><strong>{size}</strong>
            <span className="lobby-score-team lobby-score-blue">XANH</span>
          </div>}
        </header>

        <div className="lobby-panel">
          <span className="lobby-panel-tape lobby-panel-tape-a" aria-hidden="true" />
          <span className="lobby-panel-tape lobby-panel-tape-b" aria-hidden="true" />
          <section className="lobby-section lobby-options" aria-labelledby="lobby-options-title">
            <div className="lobby-section-head">
              <div>
                <p className="lobby-eyebrow">CHỌN KÈO · XỎ GIÀY · VÀO SÂN</p>
                <h2 id="lobby-options-title">Kèo hôm nay</h2>
              </div>
              <div className="lobby-session-strip">
                <label className="lobby-map-select">
                  <span className="sr-only">Chọn sân</span>
                  <select aria-label="Chọn sân" value={mapId} onChange={event => onMap(event.target.value)} className={FOCUS} title={mode + (level ? ` · ${level}` : '')}>
                    {listMapConfigs().map(map => <option key={map.id} value={map.id}>{map.id === SAIGON_STREET_ID ? map.name : 'Sân khu phố'}</option>)}
                  </select>
                </label>
                <div className="lobby-time-select" role="group" aria-label="Thời gian thi đấu">
                  <button type="button" aria-pressed={timeOfDay === 'day'} className={FOCUS} onClick={() => onTimeOfDay('day')}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9 7 7m10 10 2.1 2.1m0-14.2L17 7M7 17l-2.1 2.1"/></svg>Ngày
                  </button>
                  <button type="button" aria-pressed={timeOfDay === 'night'} className={FOCUS} onClick={() => onTimeOfDay('night')}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 13.4A9 9 0 0 1 10.6 3 9 9 0 1 0 21 13.4Z"/></svg>Đêm
                  </button>
                </div>
              </div>
            </div>
            <MatchOptions />
          </section>

          <section className="lobby-section lobby-help" aria-label="Hướng dẫn nhanh">
            {isTouch ? <div className="lobby-help-col">
              <h3>Cách chơi</h3>
              <ul>
                {(challenge ? RULES.challenge : RULES.match.slice(0, 4)).map(rule => <li key={rule}>{rule}</li>)}
              </ul>
            </div> : <>
              <div className="lobby-help-col">
                <h3>Phím nhanh</h3>
                <ul className="lobby-keys">
                  <li><kbd>← ↑ ↓ →</kbd> di chuyển</li>
                  <li><kbd>E</kbd> chạy nhanh</li>
                  <li><kbd>S</kbd> chuyền · <kbd>D</kbd> sút (giữ để lấy lực)</li>
                  <li><kbd>A</kbd> xoạc / chuyền bổng · <kbd>Q</kbd> đổi người</li>
                  <li><kbd>1 2 3</kbd> ngắm góc · <kbd>P</kbd> tạm dừng</li>
                </ul>
              </div>
              <div className="lobby-help-col">
                <h3>Mẹo sân phủi</h3>
                <ul className="lobby-tips">
                  <li>Giữ D rồi thả đúng lúc, đừng sút như trời giáng.</li>
                  <li>Chọc khe W cho đồng đội bứt tốc vào khoảng trống.</li>
                  <li>Z + D xoáy bóng, nhấn D hai lần để sút chìm.</li>
                  <li>Thua thì bao trà đá, thắng thì… cũng bao.</li>
                </ul>
              </div>
            </>}
          </section>

          <div className="lobby-cta-row">
            <button type="button" autoFocus className={`lobby-cta ${FOCUS}`} onClick={onEnter}>
              <span className="lobby-cta-label">VÀO SÂN</span>
              <span className="lobby-cta-sub" aria-hidden="true">{tetTheme ? 'Khai xuân ngay' : 'Vào trận ngay'}</span>
              <span className="lobby-cta-arrow" aria-hidden="true">{tetTheme ? <svg width="24" height="24" viewBox="0 0 24 24"><path d="M5 19 19 5 M8 5h11v11" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg> : '↗'}</span>
            </button>
            <p className="lobby-cta-hint">{!isTouch && <>Nhấn <kbd>Enter</kbd> hoặc chạm để vào sân · </>}Trận đấu bắt đầu sau khi bạn vào</p>
          </div>

          <div className="lobby-panel-foot">
            <label className="intro-toggle">
              <input type="checkbox" checked={session.introEnabled} onChange={() => session.toggleIntro()} />
              <span className="intro-toggle-ui" aria-hidden="true"><i /></span>
              <span>Hiện màn giới thiệu</span>
            </label>
            <span className="lobby-foot">Hình ảnh và âm thanh dựng bằng mã nguồn · Bản thử nghiệm</span>
          </div>
        </div>
      </div>
    </section>
  )
}
