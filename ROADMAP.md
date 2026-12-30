# SÂN PHỦI · Lộ trình phát triển

BảB?n v0.41.1 cho cầu thủ di chuyển như nhau ở mọi tốc độ khung hình (đóng góp của nguyentaan, lúc đầu đánh số 0.38.1).

Bản v0.39.1 vẽ bóng to hơn trên màn hình nhỏ để dễ thấy (không đổi vật lý hay luật; cần thử trên điện thoại thật).

Bản v0.39.0 thêm cú sút đặc biệt: thanh NỘ đầy thì nhấn X để quay cận cảnh và tung chiêu. Lần đầu chỉ đội đỏ có. Cần người chơi thử để chỉnh tốc độ đầy thanh và tỉ lệ ghi bàn.

Bản v0.37.1 có camera thấp và gần hơn, mặt sân mòn đầy nắng, trời mây, tán lá viền khung hình, bảng hiệu xóm dưới chân lưới, cỏ hoa ven sân, bảng điểm phấn, khung giấy vở, chữ truyện tranh và hiệu ứng nét mực, sân chiều muộn theo nét hoạt hình, cầu thủ phong cách anime thể thao (khoảng năm đầu thân, tóc mảng lớn, có biểu cảm), và khu phố vẽ tay với xe bánh mì, cà phê vỉa hè, bảng hiệu, hàng xóm đứng xem (đợt làm lại hình ảnh), có chế độ tập sút, thử thách 5 cú sút chơi được bằng cảm ứng và gửi được kèo cho bạn bè, trận 3v3 đá được bằng cảm ứng (chưa thử trên điện thoại thật), thi đấu 1v1 gôn tôm và 2v2 đến 5v5, giải khu phố ba trận (chỉ trên máy tính), ba mức khó và bảng thống kê cuối trận. Vòng tròn giữa sân dùng bán kính 3 m. Vạch khu phạt đền và luật dùng chung cung 6 m tính từ hai cột dọc.

## Việc cần sửa

| Ưu tiên | Hiện trạng | Cách kiểm tra sau khi sửa |
| --- | --- | --- |
| P2 · HUD trên màn hình hẹp | Thử thách 5 cú sút đã có giao diện cảm ứng riêng, cần kiểm tra trên một iPhone và một máy Android tầm trung. HUD máy tính của trận đấu vẫn cần kiểm tra ở các kích thước nhỏ hơn 774 × 632. Trận 3v3 bằng cảm ứng chưa thử trên điện thoại thật: cần đo tốc độ khung hình và xem người chơi có ngắm trúng góc theo ý muốn bằng cần điều khiển không. | Kiểm tra khi giao bóng, canh lực và hết giờ. Giữ tỷ số, đồng hồ và thao tác chính dễ đọc, tránh che bóng. |

## Lộ trình đề xuất

| Mốc | Công việc | Tiêu chí hoàn thành |
| --- | --- | --- |
| 1 · Luật và vạch sân | Kiểm tra quyền đá biên, đá phạt và ném phát bóng sau va chạm. | Bóng còn chạm vạch vẫn trong cuộc. Bóng ra ngoài sau khi chạm găng được xử lý theo đúng đội chạm cuối. Đá biên quá 4 giây đổi đội. |
| 2 · Điều khiển và AI | Vòng chỉ dẫn đã khớp người nhận ở đường chuyền bổng, đá biên và phạt góc (v0.27.2). Còn lại: rà đường chuyền S trong cuộc, đổi người Q và xoạc A ở ba mức khó. | Vòng chỉ dẫn khớp người nhận hoặc người được chọn. Khi đối thủ cắt bóng, quyền điều khiển và thống kê phản ánh đúng pha bóng. |
| 3 · Trải nghiệm trên web | Chỉnh HUD và đo thời gian dựng khung hình trong thử thách 5 cú sút trên điện thoại và trong trận 5v5. Thêm `?fps` vào địa chỉ để xem số đo. | Ghi lại thiết bị, trình duyệt, độ phân giải và thời gian dựng khung hình trước và sau tối ưu. Trung vị trên điện thoại không quá 34 ms. Kiểm tra riêng lúc tranh bóng và khi camera zoom. |
| 4 · Luật mở rộng | Thiết kế phạm lỗi, phạt gián tiếp và phạt đền. Chốt quy tắc cho trận ngắn trước khi thêm thẻ và lỗi tổng hợp. | Mỗi quyết định có lý do trên HUD, đúng đội thực hiện và đúng vị trí đặt bóng. |

## Kiểm tra trước khi phát hành

Chạy `node check-duel.mjs`, `npm run lint -- src` và `npm run build`. Chơi thử Tập sút, 5 cú sút, 1v1 và 5v5. Kiểm tra kỷ lục sau khi tải lại trang. Gửi thử một đường dẫn thách bạn giữa hai điện thoại. Kiểm tra giao bóng sau bàn thắng, tạm dừng khi rời cửa sổ, kết thúc trận và đá lại.

Mỗi trận hiện kéo dài 3 phút. Giao bóng mặc định chuyền về sân nhà theo lựa chọn của dự án. Khi bổ sung luật, đối chiếu [bản luật bóng đá 5 người năm 1998 do VFF đăng](https://vff.org.vn/luat-van-ban/luat-bong-da-5-nguoi-do-uy-ban-the-duc-the-thao-ban-hanh/).

Xem thêm [kiến trúc](docs/architecture.md) và [lịch sử phiên bản](CHANGELOG.md).

---

## Multi-agent delivery roadmap (initialized 2026-12-29)

The Vietnamese product roadmap above is preserved verbatim as product-owner context. The sections below track delivery order for the multi-agent workflow. Measurable criteria live in [ACCEPTANCE_CRITERIA.md](ACCEPTANCE_CRITERIA.md); live status, evidence and cycle history live in [PROGRESS.md](PROGRESS.md).

Baseline: v0.34.0 is a playable prototype with all areas represented, but no requirement below is marked done until QA verifies every criterion against the current working tree. Initialization itself changes no gameplay.

| Priority | Requirement | Delivery focus | Phase | Status |
|---|---|---|---|---|
| 1 | Player movement | Verify and harden input response, speeds, turning, bounds, separation and tackling; add deterministic movement checks. | A — Core feel | Next |
| 2 | Ball physics | Verify roll/bounce/dribble/CCD/wedge/net behavior and cost; add seeded physics scenarios. | A — Core feel | Not started |
| 3 | Passing and shooting | Verify every input path, charge semantics, target selection, set pieces and shot outcomes; close gaps between HUD/help and behavior. | A — Core feel | Not started |
| 4 | Player switching | Verify Q conditions, handoff, shirt number/ring sync, automatic handoff and restart takers. | A — Core feel | Not started |
| 5 | Goalkeeper intelligence | Keep the 14-scenario arena green across difficulties, close refactor/coverage gaps, verify physical honesty and distribution. | B — Opponents and rules | Not started |
| 6 | Team AI | Verify roles, decisions, difficulty/size profiles and balance table; remove passive or exploitable behavior. | B — Opponents and rules | Not started |
| 7 | Match rules | Verify phases, clock, restarts, modes, challenge, cup, persistence, pause and full time end to end. | B — Opponents and rules | Not started |
| 8 | Character animations | Verify clip coverage, timing sync with gameplay, transitions, model cache, faces and budgets. | C — Presentation | Not started |
| 9 | Anime visual effects | Verify toon/outline look, ball trail, power-shot burst, goal/net/supporter feedback, reduced motion and budgets. | C — Presentation | Not started |
| 10 | Vietnamese football environments | Verify neighbourhood identity, map data path, fence/pitch consistency, Vietnamese copy and scene budgets. | C — Presentation | Not started |

### Existing roadmap items mapped to priorities

- Vietnamese roadmap item **P2 · HUD on narrow screens / real-phone testing** maps to global gates G-08/G-09 and priorities P3, P4, P6, P8, P9, P10.
- Proposed milestones **1 · Rules and field markings** and **2 · Controls and AI** map mainly to P3, P4, P5, P6 and P7.
- Proposed milestone **3 · Web experience** (frame time via `?fps`, median ≤ 34 ms on phones) maps to the performance gates in P1, P2, P8 and P10.
- Proposed milestone **4 · Extended rules** (fouls, indirect free kicks, penalties, cards) remains future product work; when selected, add new criteria to `ACCEPTANCE_CRITERIA.md` before implementation.

### Product-owner feedback sprint (2026-12-29)

Play-test feedback on the v0.34.0 prototype adds a short sprint ahead of P1–P10. Criteria are in [ACCEPTANCE_CRITERIA.md](ACCEPTANCE_CRITERIA.md) § F1–F4; live status is in [PROGRESS.md](PROGRESS.md).

| Order | ID | Feedback | Target |
|---|---|---|---|
| 1 | **F1 (critical)** | Goalkeeper reflexes too slow and motion not smooth. | Faster reaction windows, quicker commit/recovery, more agile footwork, continuous smooth save/landing/recovery poses; arena + balance preserved. |
| 2 | F2 | Control goalkeeper while they hold the ball. | Arrows/stick move the red keeper inside their own half while carrying; S/A/W/D distribution and 4 s rule still work; touch supported. |
| 3 | F3 | Add player names. | Stable Vietnamese roster per team/shirt number; nameplates on every player and keeper; HUD and scorer card use the same names; goal scorer attribution in Match. |
| 4 | F4 | Cinematic goal celebrations. | Animated net-impact close-up with speed lines, then cel-shaded “VÀO!!!” title with scorer name/number and score; dedicated goal camera; pause/reduced-motion safe; references from product owner. |

After F4, the original P1–P10 delivery backlog (table above) resumes.

### Release verification expectation

Every gameplay-affecting release continues to require `node check-duel.mjs`, `npm run lint`, `npm run build`, plus `node keeper-arena.mjs` when keepers/ball physics are touched and `node check-balance.mjs` for AI/balance changes. Manual play-through of Tập sút, 5 cú sút, 1v1 and 5v5, records persistence, friend-link flow, kickoff after goals, pause on window blur, full time and rematch remains part of QA sign-off where tooling allows.
