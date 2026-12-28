# SÂN PHỦI · Lộ trình phát triển

Mốc hiện tại là v0.19.2. Game có chế độ tập sút, thi đấu 1v1 đến 5v5, ba mức khó và bảng thống kê cuối trận. Mục tiêu tiếp theo là giúp người chơi dự đoán được quyết định của trọng tài và đọc được tình huống trên sân.

## Việc cần sửa

| Ưu tiên | Hiện trạng | Cách kiểm tra sau khi sửa |
| --- | --- | --- |
| P1 · Khu phạt đền | [Pitch.tsx](src/game/scene/Pitch.tsx) vẽ hình chữ nhật sâu 4,6 m. [Restarts.ts](src/game/systems/Restarts.ts) tính vùng phạt theo cung 6 m với tâm lệch 1,5 m, trong khi khung thành rộng 4,4 m. Dùng chung kích thước sân và vị trí cột dọc cho phần vẽ và luật. | Thử bóng cách biên ngang 5 m trên trục giữa cầu môn. Vị trí này hiện nằm ngoài vạch vẽ nhưng được xử lý như trong khu phạt đền. Kiểm tra thêm hai phía của cung ở cả hai đầu sân. |
| P1 · Vòng tròn giữa sân | Bán kính hiển thị là 2,2 m. [SquadRestarts.ts](src/game/systems/SquadRestarts.ts) bố trí đối thủ cách tâm ít nhất 3 m khi giao bóng. | Dùng bán kính 3 m cho cả vạch và kiểm tra khoảng cách. Thử giao bóng của hai đội ở mọi quân số. |
| P2 · HUD trên màn hình hẹp | Ở 774 × 632, hướng dẫn giao bóng và nút tạm dừng xuống dòng. [HUD.tsx](src/app/components/HUD.tsx) cần bố cục gọn hơn để dành chỗ cho sân. | Kiểm tra khi giao bóng, sạc lực và hết giờ ở 774 × 632 và 1280 × 720. Giữ tỷ số, đồng hồ và thao tác chính dễ đọc, không che bóng. |

## Lộ trình đề xuất

| Mốc | Công việc | Tiêu chí hoàn thành |
| --- | --- | --- |
| 1 · Luật và vạch sân | Đồng bộ hình học sân. Kiểm tra quyền đá biên, đá phạt và ném phát bóng sau va chạm. | Bóng còn chạm vạch vẫn trong cuộc. Bóng ra ngoài sau khi chạm găng được xử lý theo đúng đội chạm cuối. Đá biên quá 4 giây đổi đội. |
| 2 · Điều khiển và AI | Rà lại đường chuyền E, đổi người X và xoạc Q ở ba mức khó. | Vòng chỉ dẫn khớp người nhận hoặc người được chọn. Khi đối thủ cắt bóng, quyền điều khiển và thống kê phản ánh đúng pha bóng. |
| 3 · Trải nghiệm trên web | Chỉnh HUD và đo thời gian dựng khung hình trong trận 5v5. | Ghi lại thiết bị, trình duyệt, độ phân giải và thời gian dựng khung hình trước và sau tối ưu. Kiểm tra riêng lúc tranh bóng và khi camera zoom. |
| 4 · Luật mở rộng | Thiết kế phạm lỗi, phạt gián tiếp và phạt đền. Chốt quy tắc cho trận ngắn trước khi thêm thẻ và lỗi tổng hợp. | Mỗi quyết định có lý do trên HUD, đúng đội thực hiện và đúng vị trí đặt bóng. |

## Kiểm tra trước khi phát hành

Chạy `node check-duel.mjs`, `npm run lint -- src` và `npm run build`. Chơi thử Tập sút, 1v1 và 5v5. Kiểm tra giao bóng sau bàn thắng, tạm dừng khi rời cửa sổ, kết thúc trận và đá lại.

Mỗi trận hiện kéo dài 3 phút. Giao bóng mặc định chuyền về sân nhà theo lựa chọn của dự án. Khi bổ sung luật, đối chiếu [bản luật bóng đá 5 người năm 1998 do VFF đăng](https://vff.org.vn/luat-van-ban/luat-bong-da-5-nguoi-do-uy-ban-the-duc-the-thao-ban-hanh/).

Xem thêm [kiến trúc](docs/architecture.md) và [lịch sử phiên bản](CHANGELOG.md).
