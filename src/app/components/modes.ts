import type { Difficulty } from '../../game/core/GameConfig'

export const MODES = ['Tập sút', '1v1 gôn tôm', '2v2', '3v3', '4v4', '5v5']
export const REASONS = {
  twice: 'Chạm bóng hai lần',
  direct: 'Không tính bàn: chưa ai chạm bóng',
  area: 'Ném lại: bóng chưa ra khỏi vòng cấm',
}
export const LEVELS: [Difficulty, string][] = [['easy', 'Dễ'], ['normal', 'Vừa'], ['hard', 'Khó']]
/** How to play with a finger, for the lobby and the touch pause menu. */
export const RULES = {
  challenge: [
    'Chọn góc có vòng vàng.',
    'Giữ SÚT, lực tới vạch xanh thì thả.',
    'Vào lưới 1 điểm, trúng góc 2 điểm.',
    'Đủ 10 điểm thì sút tiếp tới khi trượt góc.',
  ],
  match: [
    'Kéo cần bên trái để chạy. Đẩy nhẹ để rê bóng sát chân, đẩy hết cỡ để chạy nhanh.',
    'Đẩy cần lên hoặc xuống cũng là ngắm góc sút.',
    'Giữ Chuyền hoặc SÚT để lấy lực, thả để đá.',
    'Xoạc / Bổng: mất bóng thì xoạc, có bóng thì chuyền bổng.',
    'Nút Đổi người: khi không cầm bóng thì đổi sang đồng đội gần bóng nhất; khi có bóng thì gọi đồng đội chạy chỗ.',
    'Thanh NỘ đầy và có bóng bên sân đối thủ: bấm nút NỘ để tung chiêu.',
  ],
}
