# Kiến thức kiến trúc

> Đọc 5 phút.

## Bốn tiến trình

```
 Renderer ──IPC──► MAIN ──MessagePort──► Extension Host
 (giao diện)       (trạm điều phối)      (chạy code ext)
                     │
                     └─WebSocket/HTTP─► Agent Python
```

Quy tắc: renderer và ext host **không nói chuyện trực tiếp**, mọi thứ đi qua main.

## Bên trong MAIN

```
        Renderer
           │ IPC
┌──────────▼───────────────────────────┐
│ MAIN                                 │
│  [Cổng]                              │
│   IPC Gateway   ← từ renderer        │
│   Agent Bridge  ← từ Python          │
│   Kênh Ext Host ← từ extension       │
│        │                             │
│   Permission Gate (kiểm quyền)       │
│        │                             │
│   ══ EVENT BUS (trung tâm) ══        │
│        │                             │
│  [Quản lý module]                    │
│   Extension Manager  (vòng đời)      │
│   Contribution Registry (sổ đăng ký) │
│  [Tính năng lõi]                     │
│   Core Services (file, log, storage, │
│                  checkpoint)         │
└──────────┬───────────────────────────┘
           │ MessagePort
      Extension Host
```

| Lớp | Việc chính |
|---|---|
| IPC Gateway | Cổng duy nhất cho frontend, chỉ cho kênh whitelist |
| Event Bus | Trục trung tâm, ghi lại mọi event để replay/debug |
| Permission Gate | Chắn các đường vào từ ngoài, đọc manifest |
| Contribution Registry | Sổ những thứ ext đóng góp (nút, lệnh, event) |
| Extension Manager | Nạp, dừng, khởi động lại, gỡ sạch ext |
| Agent Bridge | Giám sát tiến trình Python, chuyển tin |
| Core Services | Tính năng lõi do mình viết |

**Hai loại tin trên bus:**

```
Event   = "việc đó ĐÃ xảy ra"      → ai quan tâm thì nghe
Command = "hãy LÀM việc này"        → có người nhận rõ, có kết quả trả về
```

## Bên trong RENDERER

```
        Người dùng
            │
┌───────────▼──────────────────────────┐
│ RENDERER                             │
│  UI Shell        khung cố định       │
│  Core Views      màn hình chính      │
│  Slots           vùng cho ext thêm   │
│  Component Registry  "thực đơn"      │
│  Declarative Renderer JSON → UI      │
│  State Store     trạng thái UI       │
│  Event Client    bus phía renderer   │
│  Sandboxed Frame iframe (tùy chọn)   │
└───────────┬──────────────────────────┘
       Preload Bridge (contextBridge)
            │
          MAIN
```

- **Component Registry** = thực đơn các loại thành phần được phép (button, card, list...) kèm schema thuộc tính. Do mình viết.
- **Declarative Renderer** = người đọc "đơn gọi món" (JSON) từ ext, đối chiếu thực đơn rồi dựng.
- Chỉ **một** renderer dùng chung. "Riêng" của mỗi module nằm ở namespace, quyền và tiến trình phía sau.

## Cấp chỗ trên giao diện

```
Ext đề nghị  ──►  Core cấp phát  ──►  Slot
(chỉ "xin")       (quyết định)       (có sức chứa, cách xếp, order)
```

| Nhu cầu | Cách xử lý |
|---|---|
| Cần card | Gửi JSON `type: card` vào slot cho phép |
| Cần "khoảng trống" | Xin `panel`/tab riêng → tự xếp thành phần con; hoặc thành phần `canvas`; hoặc iframe sandbox |
| Hai ext tranh một chỗ | Core phân xử theo luật slot (ưu tiên/tab/người dùng chọn), bên thua nhận lỗi qua event |

## Cách extension thay đổi app

Có **hai cách**, và có thể dùng kết hợp:

```
Ext muốn thay đổi app
   │
   ├─ Cách 1: ĐĂNG KÝ
   │    khai báo thứ mới vào registry có sẵn của core
   │
   └─ Cách 2: CODE MODULE MỚI
        tự viết code, chạy trong tiến trình riêng
```

### Cách 1: Đăng ký

- Ext gửi **manifest** khai báo, core kiểm duyệt rồi ghi vào registry.
- Không có code mới nào chạy thêm ở phía core.
- Làm được: event mới, command mới, thành phần giao diện ghép từ thứ có sẵn, thêm vào slot.
- Gỡ ext = xóa sạch mọi mục `ext.<id>.*`.

```
Manifest ext
   │
   ▼
Extension Manager ──► Permission Gate ──► kiểm quyền + schema
   │
   ├─► Event Bus            event:      ext.A.timer.tick
   ├─► Command Registry     command:    ext.A.startTimer
   └─► Component Registry   thành phần: ext.A.timerCard
```

```json
{ "id": "A", "apiVersion": 1,
  "events":     [{ "name": "ext.A.timer.tick", "schema": {} }],
  "commands":   [{ "name": "ext.A.startTimer", "handler": "host" }],
  "components": [{ "type": "ext.A.timerCard", "kind": "composite" }],
  "permissions": ["slot.sidebar", "emit:ext.A.*"] }
```

- Ưu điểm: an toàn nhất, validate được bằng schema, dễ gỡ.
- Hạn chế: chỉ làm được những gì registry của core hỗ trợ.

### Cách 2: Code module mới

- Ext tự mở **tiến trình riêng** (worker Python/Node, hoặc MCP server) chạy code do user hoặc agent viết.
- Main chỉ biết "command này do module A xử lý", không cần biết bên trong làm gì.
- Làm được: chạy nền, gọi API ngoài, xử lý nặng, backend mới hoàn toàn.
- Cần giao diện vẽ tự do: dùng iframe sandbox, chỉ giao tiếp bằng message qua main.

```
Main ◄──kênh──► Tiến trình riêng (module A)
                 ├─ code tự do
                 ├─ chạy nền
                 └─ gọi dịch vụ ngoài
```

- Ưu điểm: tự do gần như không giới hạn, core không cần sửa.
- Rủi ro: mạnh nên Permission Gate phải chặt hơn.
  - Giới hạn thư mục được ghi, mạng, thời gian chạy, tài nguyên.
  - Người dùng duyệt trước khi chạy tiến trình mới.

### So sánh nhanh

| | Cách 1: Đăng ký | Cách 2: Code module mới |
|---|---|---|
| Bản chất | Khai báo dữ liệu | Chạy code riêng |
| Độ tự do | Trong phạm vi registry | Gần như tự do |
| Rủi ro | Thấp | Cao hơn, cần sandbox |
| Ví dụ | Thêm nút, card, event | Timer chạy nền, kéo dữ liệu từ API |

### Dùng kết hợp (trường hợp phổ biến)

Module code mới (cách 2) vẫn phải **đăng ký** (cách 1) để app biết nó có gì:

```
Module "Timer"
  ├─ code đếm giờ chạy nền      ← cách 2
  ├─ đăng ký event ext.timer.tick ← cách 1
  └─ đăng ký card hiển thị       ← cách 1
```

### Quy tắc chung cho cả hai cách

- Mọi tên đều có namespace `ext.<id>.`
- Mọi yêu cầu đều qua Permission Gate.
- Chỉ thêm, không đổi hay xóa field trong cùng một version.
- Gỡ ext thì dọn sạch mọi thứ mang tên của nó.

## Khi ext xin thứ ngoài nền tảng

Chỉ là lưới an toàn nhỏ, không phải luồng chính.

- Xảy ra khi cần thứ nằm ở **tầng nền của app** mà đăng ký hay tiến trình riêng đều không tạo được.
  - Vị trí mới trên giao diện mà core chưa mở slot (ví dụ thanh trạng thái).
  - Quyền hệ thống mà Permission Gate chưa có (ví dụ camera).
- Cách xử lý: trả lỗi `UNSUPPORTED_CAPABILITY` kèm lý do, agent tự chọn cách khác hoặc gửi yêu cầu tính năng cho dev.
- Manifest có `requires` (thiếu thì không nạp) và `optional` (thiếu thì bỏ phần đó).

## Từ điển nhanh

| Từ | Nghĩa |
|---|---|
| Extension host | Tiến trình riêng chạy ext, chỉ gọi API được cấp phép |
| Manifest | Bản khai "tôi cần gì, đóng góp gì" của ext |
| Slot | Ổ cắm trên UI mà core chủ động mở cho ext |
| Namespace | Tiền tố tên `ext.<id>.` tránh đè lên nhau |
| Capability | Năng lực app cung cấp (slot, quyền...) |
| Declarative UI | Ext gửi dữ liệu mô tả, không gửi code chạy ở frontend |
| Hot-reload | Nạp ext mới mà không khởi động lại app |