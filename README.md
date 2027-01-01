# SÂN PHỦI

Game bóng đá đường phố trên trình duyệt. Xem [lộ trình và các điểm cần sửa](ROADMAP.md), [kiến trúc](docs/architecture.md), [phong cách hình ảnh](docs/art-direction.md) và [lịch sử phiên bản](CHANGELOG.md).

Chạy `npm ci` rồi `npm run dev -- --host 127.0.0.1 --port 5173`. Mở [sân bóng](http://127.0.0.1:5173/) và nhấn **S** để giao bóng.

Chọn **5 cú sút** để thử ghi bàn vào góc có vòng vàng. Dùng **1 / 2 / 3** để chọn góc trái, giữa hoặc phải, giữ **D** rồi thả. Trúng góc được 2 điểm, ghi bàn ở góc khác được 1 điểm. Game lưu kỷ lục trên trình duyệt. Nhấn **R** sau lượt thứ năm để thử lại.

Trong trận đấu, giữ **S**, **A** hoặc **W** khi đá biên và phạt góc để canh lực, thả phím để chuyền. Phím mũi tên chọn đồng đội được khoanh vòng; S, A và W chuyền cho người đó, còn D đá theo hướng mũi tên. Khi đối thủ giao bóng hoặc đá phạt, dùng phím mũi tên để chọn vị trí phòng ngự. Nhấn **P** để đổi chế độ và độ khó.

Dùng phím mũi tên để di chuyển và ngắm. Giữ **S** để tăng lực chuyền hoặc **D** để tăng lực sút, thả phím để đá. **E** chạy nhanh, **W** chọc khe, **Z + D** sút xoáy, nhấn **D** hai lần để sút chìm. **A** chuyền bổng khi có bóng và xoạc khi không có bóng. **S** hoặc **Q** đổi người khi không cầm bóng. Nhấn **P** để xem hướng dẫn.

### Tay cầm

Trình duyệt hỗ trợ tay cầm chuẩn (USB/Bluetooth, `mapping: "standard"`). Nhấn một nút trên tay cầm để trình duyệt nhận tay cầm; nếu chưa thấy, cắm lại rồi nhấn nút. Bàn phím và cảm ứng vẫn dùng bình thường.

- **Cần trái**: di chuyển analog (vùng chết nhỏ ở giữa); đẩy hết cỡ để chạy nhanh. Cần trái không đổi hướng ngắm. Khi đang dùng cần cảm ứng thì cần cảm ứng được ưu tiên.
- **D-pad**: trái/phải ngắm góc trái/phải (`-1` / `+1`), lên ngắm giữa (`0`) — dùng cho trận đấu, đá phạt và thử thách 5 cú sút.
- **A**: sút — giữ để tăng lực, thả để đá; nhấn **A** hai lần liên tiếp để sút chìm. Trong thử thách 5 cú sút, **A** là nút sút.
- **B**: chuyền (giữ để tăng lực, thả để chuyền); khi không cầm bóng, nhấn **B** để đổi người.
- **X**: xoạc khi không có bóng / chuyền bổng khi có bóng; ở đá phạt, giữ **X** để canh lực chuyền bổng.
- **Y**: đổi người khi phòng thủ.
- **LB**: chọc khe (giữ để canh lực ở đá phạt).
- **RB**: giữ để sút xoáy cùng **A** (như giữ **Z** khi sút bằng bàn phím).
- **RT**: chạy nhanh (giữ).
- **Start**: tạm dừng / tiếp tục. Khi đang tạm dừng, chỉ **Start** có tác dụng; nhả và nhấn lại nút hành động sau khi tiếp tục để tránh sút nhầm.

### Chủ đề Tết Đinh Mùi 2027

From Jan 1 through Feb 21 (Vietnam time), the street lobby and match use the seasonal Tết visuals. Add `?tet=1` to force the preview or `?tet=0` to restore the standard art. The theme is visual only; controls, rules and match physics are unchanged. Run `node check-tet.mjs` for date/override, geometry budget and field-clearance checks.

### Sảnh chờ và chế độ dev

Khi mở game, bạn dừng ở sảnh chờ để chọn kèo, xem phím nhanh rồi bấm **VÀO SÂN** (hoặc nhấn **Enter**). Trận đấu chỉ bắt đầu sau khi vào sân. Thêm `?skipLobby=1` vào địa chỉ để vào thẳng, ví dụ cho kiểm thử tự động.

Thêm `?dev=1` vào địa chỉ để mở bảng kiểm tra dev (trạng thái trận, bóng, cầu thủ, thủ môn, FPS và thông số renderer). Bảng chỉ đọc, không ảnh hưởng lối chơi; nhấn phím **`** (dấu huyền) hoặc nút đóng để ẩn/hiện, nút **DEV** mở lại. Nút **Copy JSON** sao chép ảnh chụp trạng thái hiện tại.

Trong màn hình tạm dừng (**P** hoặc **Esc**), ngoài **Tiếp tục**, **Chế độ và độ khó** và phần hướng dẫn/luật, còn có:

- **Chơi lại**: vào trận mới ngay ở chế độ đang chọn. Thử thách 5 cú sút làm lại từ cú đầu (giữ kỷ lục), Giải khu phố đá lại vòng đang lưu, các chế độ khác bắt đầu lại cùng đội hình và độ khó với tỉ số 0–0, đồng hồ 3:00. Mọi phím đang giữ và lực đang canh được xóa, trạng thái tạm dừng được gỡ, sân được dựng lại và màn hình chuyển cảnh hiện lại.
- **Về màn hình chính**: dừng trận, gỡ tạm dừng, dựng lại trận mới cùng chế độ rồi trở về sảnh chờ; lần vào sân kế tiếp bắt đầu trận mới ở chế độ đang chọn.
- **Dev mode**: bật/tắt bảng kiểm tra dev (dùng chung trạng thái với `?dev=1` và phím **`**).

## React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

### Day and night
In the waiting lobby, choose **Ngày** (day) or **Đêm** (night). The choice is stored on the device, changes the lobby scenery immediately, and is carried into the next match. Night is the default. Preview with `?time=day` or `?time=night`; the independent `?tet=0/1` flag still works. Run `node check-time-of-day.mjs` and `node browser-tet-check.mjs --time day`/ `--time night` for verification.
