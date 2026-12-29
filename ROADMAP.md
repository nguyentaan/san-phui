# SÂN PHỦI · Lộ trình phát triển

Bản v0.38.0 có thủ môn không còn đứng chờ khi bóng rê lăn khỏi chân người chơi (chạy thẳng bóng vào lưới khó hơn nhưng vẫn còn quá dễ), camera thấp và gần hơn, mặt sân mòn đầy nắng, trời mây, tán lá viền khung hình, bảng hiệu xóm dưới chân lưới, cỏ hoa ven sân, bảng điểm phấn, khung giấy vở, chữ truyện tranh và hiệu ứng nét mực, sân chiều muộn theo nét hoạt hình, cầu thủ phong cách anime thể thao (khoảng năm đầu thân, tóc mảng lớn, có biểu cảm), và khu phố vẽ tay với xe bánh mì, cà phê vỉa hè, bảng hiệu, hàng xóm đứng xem (đợt làm lại hình ảnh), có chế độ tập sút, thử thách 5 cú sút chơi được bằng cảm ứng và gửi được kèo cho bạn bè, trận 3v3 đá được bằng cảm ứng (chưa thử trên điện thoại thật), thi đấu 1v1 gôn tôm và 2v2 đến 5v5, giải khu phố ba trận (chỉ trên máy tính), ba mức khó và bảng thống kê cuối trận. Vòng tròn giữa sân dùng bán kính 3 m. Vạch khu phạt đền và luật dùng chung cung 6 m tính từ hai cột dọc.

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
