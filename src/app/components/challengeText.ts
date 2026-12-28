import { challengeOver, targets, type MatchState } from '../../game/systems/Match'

type Challenge = NonNullable<MatchState['challenge']>

export const BONUS = '10/10! Sút tiếp tới khi trượt'

/** After five perfect shots the run goes on until the first one that misses the marked corner. */
export function inBonus(challenge: Challenge) {
  return challenge.attempt >= targets.length && !challengeOver(challenge)
}

/** `playing` means the next shot is still to come, so it is the one to name. */
export function shotLabel({ attempt }: Challenge, playing: boolean, of = '/') {
  const shot = attempt + Number(playing)
  return shot > targets.length ? `Cú thêm ${shot - targets.length}` : `Cú ${shot}${of}${targets.length}`
}

export function rivalLabel(rival: number) {
  return `Kèo của bạn bè: ${rival} điểm`
}

export function endText({ attempt, points, best, record }: Challenge, goals: number, rival: number | null) {
  return {
    title: rival === null ? record ? 'KỶ LỤC MỚI!' : '5 CÚ SÚT' :
      points > rival ? 'THẮNG KÈO!' : points === rival ? 'HÒA KÈO!' : 'THUA KÈO! Bao trà đá nhé.',
    score: points > 10 ? `${points} điểm` : `${points} / 10 điểm`,
    detail: `Vào lưới ${goals}/${attempt} cú` + (!record ? ` · Kỷ lục ${best}` : rival === null ? '' : ' · Kỷ lục mới!'),
    note: rival !== null ? rivalLabel(rival) : points >= 10 ? 'Quá đỉnh!' : points >= 6 ? 'Chân sút cứng đấy!' :
      points ? 'Cũng được đấy, làm ván nữa nhé!' : 'Đen quá, làm lại ván nữa nhé!',
  }
}
