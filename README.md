# SÂN PHỦI

Game bóng đá đường phố trên trình duyệt. Xem [lộ trình và các điểm cần sửa](ROADMAP.md), [kiến trúc](docs/architecture.md), [phong cách hình ảnh](docs/art-direction.md) và [lịch sử phiên bản](CHANGELOG.md).

Chạy `npm ci` rồi `npm run dev -- --host 127.0.0.1 --port 5173`. Mở [sân bóng](http://127.0.0.1:5173/) và nhấn **S** để giao bóng.

Chọn **5 cú sút** để thử ghi bàn vào góc có vòng vàng. Dùng **1 / 2 / 3** để chọn góc trái, giữa hoặc phải, giữ **D** rồi thả. Trúng góc được 2 điểm, ghi bàn ở góc khác được 1 điểm. Game lưu kỷ lục trên trình duyệt. Nhấn **R** sau lượt thứ năm để thử lại.

Trong trận đấu, giữ **S**, **A** hoặc **W** khi đá biên và phạt góc để canh lực, thả phím để chuyền. Phím mũi tên chọn đồng đội được khoanh vòng; S, A và W chuyền cho người đó, còn D đá theo hướng mũi tên. Khi đối thủ giao bóng hoặc đá phạt, dùng phím mũi tên để chọn vị trí phòng ngự. Nhấn **P** để đổi chế độ và độ khó.

Dùng phím mũi tên để di chuyển và ngắm. Giữ **S** để tăng lực chuyền hoặc **D** để tăng lực sút, thả phím để đá. **E** chạy nhanh, **W** chọc khe, **Z + D** sút xoáy, nhấn **D** hai lần để sút chìm. **A** chuyền bổng khi có bóng và xoạc khi không có bóng. **Q** đổi người khi phòng thủ. Nhấn **P** để xem hướng dẫn.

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
