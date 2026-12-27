# SÂN PHỦI · Lịch sử phiên bản

## v0.5.0 · Rê bóng, sút tự do và camera bám bóng

### Thay đổi so với v0.4.0

- **Rê bóng** — Bóng đi sát chân hơn khi đổi hướng và được hãm khi thả phím. Giữ **Z** để rê sát hoặc **Shift** để đẩy bóng dài hơn khi tăng tốc.
- **Sút tự do** — Bóng đi theo hướng WASD lúc nhả **Space**, hoặc hướng cầu thủ đang nhìn nếu đứng yên. Trước đây, cú sút luôn hướng về cầu môn đối phương. Phím **1 / 2 / 3** giờ chỉnh lệch trái 6°, sút thẳng hoặc lệch phải 6° so với hướng sút. Mũi tên vàng cho biết hướng bóng trước khi sút.
- **Camera bám bóng** — Góc nhìn gần hơn, giữ ổn định đường chân trời. Camera zoom gần 10% khi cầu thủ và thủ môn cùng áp sát bóng, zoom xa 12% khi đường chuyền đi ít nhất 3,5 m và 17% khi sút. Giới hạn tốc độ chuyển động và khoảng chờ giúp giảm thay đổi khung hình liên tục.
- **Khả năng quan sát** — Phần bóng bị cầu thủ hoặc cảnh vật che khuất hiện dưới dạng bóng mờ.
- **Hai đầu sân** — Thêm lối đi, bồn cây, ghế gỗ và bàn trà có dù ngoài hàng rào. Các chi tiết tĩnh dùng chung một mesh và một vật liệu.

### Kiểm thử

Chạy `node check-duel.mjs` để kiểm tra 9 tình huống đối đầu thủ môn, 8 hướng sút, 12 trường hợp rê bóng và chuyển động camera ở 20, 30, 60 và 120 FPS mô phỏng.

Bản này vẫn là chế độ tập 1 đấu 1 với thủ môn.