import { useStore } from 'zustand'
import { match } from '../../game/systems/Match'
import { playerName } from '../../game/core/Roster'

/** The move of each red outfield shirt, lettered like the neighbourhood boards. */
const MOVES: Record<number, string> = {
  4: 'TRÀ ĐÁ BỐC HỎA',
  7: 'GIÓ LỐC VỈA HÈ',
  9: 'ĐẠI BÁC CHỢ LỚN',
  10: 'SẤM SÉT ĐẦU HẺM',
}

/** The comic backdrop over the close-up of a special shot. The camera does the close-up itself. */
export function SpecialCut() {
  const special = useStore(match, state => state.special)
  const paused = useStore(match, state => state.paused)
  const play = { animationPlayState: paused ? 'paused' : 'running' }
  // The live region stays mounted, so the name of the move is announced.
  return <div role="status" className="pointer-events-none absolute inset-0 overflow-hidden">
    {special && <>
      <div aria-hidden="true" className="special-lines" style={play} />
      <p className="special-banner strip" style={play}>
        <b className="key">{special.number}</b>
        <span>
          <span className="block font-comic text-[0.5em]/none font-black text-paper [-webkit-text-stroke:0.15em_var(--color-ink)] [paint-order:stroke_fill]">{playerName(1, special.number).toUpperCase()}</span>
          <span className="shout">{MOVES[special.number]}</span>
        </span>
      </p>
    </>}
  </div>
}
