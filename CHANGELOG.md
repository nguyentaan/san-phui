# SÂN PHỦI · Lịch sử phiên bản

## v0.8.0 · Giao bóng giữa sân và hiệu ứng đường bóng

- Từ 1v1 đến 5v5, đội Đỏ giao bóng đầu trận tại tâm sân. Sau bàn thắng, đội vừa thủng lưới giao lại. Đối thủ đứng cách tâm ít nhất 3 m. Theo luật tùy chỉnh, nhấn E để chuyền về sân nhà theo mặc định, WASD để đổi hướng hoặc Space để sút. Có thể ghi bàn trực tiếp.
- Đường chuyền có vệt xanh ngắn, cú sút có vệt vàng cam dài hơn. Hiệu ứng bám theo quỹ đạo bóng, không thay đổi vật lý.
- Chế độ Tập sút giữ nguyên điểm xuất phát.

## v0.7.0 · Đá biên, nhận bóng và hỗ trợ sút

- Trong trận đấu, bóng ra hết biên dọc sẽ được đặt tại điểm ra biên cho đội không chạm cuối. Biên ngang có phạt góc và phát bóng. Dùng WASD để ngắm, E hoặc Space để đưa bóng vào sân.
- Theo [luật bóng đá 5 người VFF năm 1998](https://vff.org.vn/luat-van-ban/luat-bong-da-5-nguoi-do-uy-ban-the-duc-the-thao-ban-hanh/), đá biên quá 4 giây sẽ mất quyền đá, đối thủ phải cách 5 m. Đá biên trực tiếp không tính bàn. Phạt góc trực tiếp có thể ghi bàn. Chạm lần hai trước cầu thủ khác bị phạt gián tiếp.
- Tự chuyển điều khiển khi đồng đội đỏ nhận bóng. Số áo hiện trên HUD. Khi thủ môn nhà giữ được bóng, bạn chọn hướng phát.
- Hỗ trợ ngắm nhẹ trong phạm vi 20° quanh hướng cầu môn. Các cú sút ngang và ngược hướng vẫn tự do.

## v0.6.0 · Chọn số người và thi đấu với AI

- Chọn 1v1, 2v2, 3v3, 4v4 hoặc 5v5 ngay trên sân. Chuyển chế độ sẽ bắt đầu lại tỷ số. Chế độ Tập sút giữ bài tập với thủ môn của v0.5.0.
- 1v1 có hai cầu thủ sân. Từ 2v2 mỗi bên có một thủ môn và các vị trí còn lại là cầu thủ sân.
- Điều khiển số 10 đội đỏ, tấn công sang phải. Đồng đội chạy chỗ và nhận đường chuyền E. Đội xanh áp sát, chuyền và sút về cầu môn trái.
- Tính bàn thắng ở hai đầu sân. Bóng bật ra từ thủ môn vẫn trong cuộc khi thi đấu.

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