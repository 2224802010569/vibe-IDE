# Quyết định công nghệ

> Đọc 2 phút. Kiến thức nền xem file `02-kien-thuc-kien-truc.md`.

## 1. Mục tiêu dự án

IDE coding do agent điều khiển. Người dùng đưa ý tưởng, agent **tự thêm** event, thành phần giao diện, tính năng mới.
**Ràng buộc cứng:** agent chỉ viết vào "vùng cho phép" (extension), **không sửa mã nguồn app**.

## 2. Công nghệ đã chốt

```
┌──────────────┬──────────────────────────────────────────┐
│ Lớp          │ Quyết định                               │
├──────────────┼──────────────────────────────────────────┤
│ Desktop      │ Electron                                 │
│ Frontend     │ TypeScript (React là ứng viên mặc định)  │
│ Main process │ TypeScript (Node.js)                     │
│ Agent backend│ Python                                   │
│ Mở rộng      │ Extension: đăng ký + tiến trình riêng    │
│ Gọi LLM API  │ Chỉ từ backend Python (không từ app)     │
└──────────────┴──────────────────────────────────────────┘
```

## 3. Sơ đồ tổng thể

```
 Renderer (TS) <--IPC--> MAIN <--MessagePort--> Extension Host
   giao diện            điều phối                chạy code ext
                        kiểm quyền                    │
                           ▲                          ▼
                           │ WebSocket/HTTP     Tiến trình riêng
                           ▼                    (worker/MCP server)
                     Agent Python                do user/agent thêm
```

## 4. Quyết định về cách mở rộng

| Vấn đề | Chọn |
|---|---|
| Tên gọi | **extension** (dùng nhất quán) |
| Cách ext thêm thứ mới | **Đăng ký động** qua manifest |
| Năng lực nặng (background...) | Ext **tự mở tiến trình riêng** |
| Giao diện mới | Ghép từ thành phần có sẵn; cần tự do thì iframe sandbox |
| Agent sửa mã lõi | **Không** (bỏ hẳn) |
| Thiếu năng lực | Từ chối có lý do + `requires`/`optional` trong manifest |

## 5. Bậc tự do của extension (chọn bậc 1-3)

```
Bậc 1  Khai báo JSON          an toàn nhất, làm được ít
Bậc 2  Script trong sandbox   vừa
Bậc 3  Tiến trình riêng       mạnh, cần Permission Gate chặt   <-- chọn
Bậc 4  Sửa mã nguồn chính nó  rủi ro cao                       <-- bỏ
```

## 6. Nguyên tắc bất di bất dịch

- Mọi thứ đi qua **Event Bus** ở main; renderer và ext **không nói chuyện trực tiếp**.
- Mọi yêu cầu của ext phải qua **Permission Gate** (đọc manifest).
- Tên của ext luôn có namespace: `ext.<id>.*`.
- Chỉ **thêm** field/API trong cùng một version, không đổi hay xóa.
- Electron: `contextIsolation = true`, `nodeIntegration = false`.

## 9. Dự án tham khảo

| Dự án | Học được gì |
|---|---|
| OpenHands | Event stream, Action/Observation, runtime sandbox |
| Trixty IDE | Addon sandbox + Monaco (gần stack nhất) |
| Codegen, CyborgOS | Agent tự tạo/đăng ký công cụ, hot-reload |
| VS Code | Extension host, manifest `contributes` |
