import type { Difficulty } from '../../game/core/GameConfig'

export const MODES = ['Tập sút', '1v1 gôn tôm', '2v2', '3v3', '4v4', '5v5']
export const REASONS = {
  late: 'Quá 4 giây',
  twice: 'Chạm bóng hai lần',
  direct: 'Không tính bàn: chưa ai chạm bóng',
  area: 'Ném lại: bóng chưa ra khỏi vòng cấm',
}
export const LEVELS: [Difficulty, string][] = [['easy', 'Dễ'], ['normal', 'Vừa'], ['hard', 'Khó']]
