# Main: kernel của app

> Đọc 3 phút. Công nghệ chung xem `1_công nghệ.md`, mẫu module xem `3_tree file.md`.

## Vai trò

Main là **host đáng tin duy nhất**. Nó chỉ chứa cơ chế (bus, registry, gate, storage, loader, process). Mọi tính năng (coding, agent, extensions, checkpoint) là module riêng ngoài `src/main/`.

```
 Renderer (UI)      Ext process / Python agent
      │                      │
      └──── chỉ nói chuyện qua MAIN ────┘
                    │
 ┌──────────────────▼───────────────────────────────┐
 │ MAIN = KERNEL                                    │
 │ storage · event-bus · command-registry · gate    │
 │ module-loader · process-host · ipc-bridge · app  │
 └───────┬──────────────┬──────────────┬────────────┘
         │              │              │
   runtime=main   runtime=renderer  runtime=process
   (coding,       (render, qua      (agent Python,
    checkpoint)    ipc-bridge)       ext worker)
```

Phép thử kernel: "mọi module đều cần cơ chế này không?". Không thì ra module riêng.

## Ranh giới kernel và module

| Ở kernel (`src/main/`) | Ra module (thư mục gốc, cạnh `render/` `coding/`) |
|---|---|
| storage, event-bus, command-registry | `coding/` (đã có) |
| permission-gate | `checkpoint/` (lưu bền, thay bản RAM) |
| module-loader | `agent/` (cầu nối Python) |
| process-host | `extensions/` (cài/gỡ/ghi file ext) |
| ipc-bridge, app (window, lifecycle) | `render/` (đã có) |

`module-loader` bắt buộc ở kernel, vì để trong module sẽ thành vòng tròn.

## Công nghệ

| Nhu cầu | Chọn |
|---|---|
| Ngôn ngữ main | TypeScript (Node) |
| Lưu trữ | `node:sqlite` (đã có), kiểm `process.versions.node` lúc boot |
| Kiểm manifest/payload | zod, chỉ import trong `api/` và `obj/schema` |
| So version `requires` | semver |
| Renderer ↔ main | `ipcMain.handle` + `webContents.send` (khớp `BridgeChannel`) |
| Ext host | `utilityProcess` + `MessageChannelMain` |
| Ext bậc 3, Python | `child_process.spawn`, main giám sát |
| Main ↔ Python | WebSocket + HTTP trên `127.0.0.1`, port ngẫu nhiên, token (ws) |
| Log, ID | `lib/log` (đã có), `crypto.randomUUID` |

Chỉ thêm 3 thư viện: zod, semver, ws.

## Cách main kết nối module

- Module chỉ biết `api/contract` (command + event). Adapter `hosted` quyết định đi bằng gọi hàm, IPC hay MessagePort/WebSocket.
- Loader tạo **ports** (state, command, event, registry) rồi inject vào adapter `hosted` của module. Module không import `storage` hay module khác.
- Kernel tự khai báo `provides`: `core.storage`, `core.eventBus`, `core.commandRegistry`, để `requires` của module khớp được.
- Module cần thêm field `entry` trong `module.json` (đường dẫn file khởi động hosted). Đây là field mới, thêm vào được theo nguyên tắc "chỉ thêm".
- `runtime` có 3 giá trị: `main`, `renderer`, `process`. Module nặng hoặc có tiến trình riêng dùng `process`.
- Thiếu `requires` thì không nạp, phát `contribution.rejected` kèm lý do. Phát hiện vòng `requires` lúc boot.

```
ipc-bridge ──┐
process-host ├─► command-registry ─► permission-gate ─► storage
module (hosted adapter) ┘      │
                               ▼
                           event-bus ─► ipc-bridge ─► renderer
```

## Cây thư mục

```
src/
├─ main.ts            entry mỏng, gọi main/run
├─ preload.ts         expose vibeBridge (invoke, onEvent)
└─ main/
   ├─ run.ts          composition root, nơi duy nhất biết mọi service
   ├─ app/            window · lifecycle · workspace · shutdown
   └─ core-services/
      ├─ storage/            giữ nguyên, bọc thêm contract khi cắm bus
      ├─ event-bus/
      ├─ command-registry/
      ├─ permission-gate/
      ├─ module-loader/
      ├─ process-host/
      └─ ipc-bridge/
shared/               nguồn chung: log (lõi thuần), contract (Scope, Entry, StorageChangedEvent)
render/ coding/       đã có
checkpoint/ agent/ extensions/   mới, cùng mẫu module.json

Mỗi core-service theo mẫu rút gọn:
  module.json · obj/{const,entity,schema,error} · api/{contract,gate,ports,adapters}
  domain/ · usecase/ · data/ (nếu cần lưu) · tests/
```

## Bảng use case

| Nhóm | UC | Actor | Luồng chính | Service | Trạng thái |
|---|---|---|---|---|---|
| app | `app.boot` | Electron | ready → storage → bus → registry → gate → loader → mở window | app, run | chưa |
| app | `app.quit` | Electron | before-quit → flushAll → dừng process → closeAll | app | chưa |
| app | `app.flushTick` | timer | flush storage định kỳ (hiện chỉ flush khi đóng/gọi tay) | app | chưa |
| app | `app.switchWorkspace` | User | chọn thư mục → storage.switchWorkspace → scope.changed → coding.watch.switchWorkspace; còn tab dirty thì trả danh sách cho UI hỏi | app | chưa |
| storage | `storage.crud` | module | get/set/delete/list/batch, phát `storage.changed` | storage | có |
| storage | `storage.purge` | loader | gỡ module → xóa key theo namespace | storage | có |
| storage | `storage.backup` | app | tạo/xác minh/khôi phục/dọn, backup trước migration | storage | có |
| bus | `bus.publish` | module | phát event, kiểm namespace theo owner | event-bus | chưa |
| bus | `bus.subscribe` | module, renderer | đăng ký theo type + filter | event-bus | chưa |
| bus | `bus.bridgeStorage` | kernel | `onChanged` của storage → event `storage.changed` | event-bus | chưa |
| registry | `registry.register` | module | đăng ký component/slot/command/event, validate, chống trùng, quota | command-registry | chưa |
| registry | `registry.unregister` | loader | gỡ theo owner → phát `registry.changed(removed)` | command-registry | chưa |
| registry | `registry.snapshot` | renderer | trả danh sách theo kind | command-registry | chưa |
| registry | `command.invoke` | renderer, module, agent | resolve → gate → handler → kết quả hoặc `RendererError` | command-registry | chưa |
| gate | `gate.check` | mọi yêu cầu | kiểm `state.read/write`, `slot.request`, `command.invoke` theo manifest | permission-gate | chưa |
| gate | `gate.reject` | gate | từ chối có lý do → `contribution.rejected` | permission-gate | chưa |
| loader | `module.discover` | boot | quét `module.json` built-in và thư mục user | module-loader | chưa |
| loader | `module.resolve` | boot | check `requires`/`optional`, semver, phát hiện vòng, xếp thứ tự | module-loader | chưa |
| loader | `module.start` | boot | gọi `entry` với ports đã inject, giữ handle `dispose` | module-loader | chưa |
| loader | `module.stop` | User, crash | dispose → unregister → purge namespace → release slot | module-loader | chưa |
| loader | `ui.contribute` | module | đưa descriptor UI vào registry → renderer lấy snapshot rồi xin slot | module-loader | chưa |
| process | `process.spawn` | loader | chạy ext worker/Python, giới hạn số tiến trình | process-host | chưa |
| process | `process.supervise` | kernel | restart khi crash, timeout, kill | process-host | chưa |
| process | `process.handshake` | Python | cổng ngẫu nhiên + token trước khi nhận yêu cầu | process-host | chưa |
| ipc | `ipc.invoke` | renderer | nhận `BridgeRequestEnvelope` → route channel → trả `BridgeResponseEnvelope` | ipc-bridge | chưa |
| ipc | `ipc.subscribe` | renderer | đăng ký/hủy event, đẩy `event.push` | ipc-bridge | chưa |
| ipc | `ipc.expose` | preload | `contextIsolation` bật, chỉ expose `vibeBridge` | preload | chưa |

UC của tính năng (tree, file, buffer, agent write, checkpoint) thuộc module tương ứng, không liệt ở đây.

## Đối chiếu code hiện có (vấn đề → đề xuất)

| Vấn đề | Đề xuất |
|---|---|
| `coding/module.json` requires `core.file`, `core.checkpoint`, `core.eventBus`, chưa có provider nào. `coding` tự có `FsPort` nên `core.file` thừa | Bỏ `core.file`. `core.eventBus` do kernel cung cấp. `checkpoint/` làm module riêng |
| Checkpoint mặc định ở RAM (`hosted`), mất khi restart, không revert được | `checkpoint/` lưu bền, inject qua tham số `checkpoint` đã có sẵn trong `createHostedCodingPorts` |
| Log có 3 bản (`src/main/lib/log`, `coding/lib/log/`, `render/lib/log.ts`). `coding/lib/log.ts` và `coding/lib/log/` cùng tồn tại (mơ hồ khi resolve), lại import xuyên vào `src/main` | Một lõi log thuần ở `shared/log`, sink theo runtime. Xóa bản trùng |
| `Scope`, `Entry`, `StorageChangedEvent` khai báo lặp ở `storage/types`, `render/api/contract`, `coding` (`StorageServiceLike`) | Nguồn chung `shared/contract`, các nơi chỉ re-export |
| `preload.ts` rỗng nên renderer rơi về `standalone` ports, không thấy dữ liệu thật | Làm `ipc.expose` |
| `fileTree`, `codeEditor` chưa có trong `BUILTIN_COMPONENT_CATALOG` và `UiComponentRegistry`, nên sẽ ra placeholder | Đăng ký component khi module `coding` được nạp (renderer-side) |
| Renderer chỉ xử lý `registry.changed` loại `removed`, chưa có đường đưa descriptor vào slot | Xử lý `added` bằng `registry.snapshot` rồi `requestSlot` |
| Gate và `isKeyAllowed` cho mọi owner `core.*` qua không kiểm | Mọi module khai `permissions` trong manifest, chỉ kernel được miễn |
| `storage` chỉ flush khi đóng hoặc gọi tay | `app.flushTick` + flush ở before-quit |
| Root `index.html` trỏ `/src/renderer.ts` (không tồn tại), `render/index.html` rỗng | Xác nhận cấu hình Vite renderer trước khi test |
| Gate của `coding` chỉ chặn `.git`, `.env`..., agent ghi được mọi nơi trong workspace | Đúng cho IDE. Ràng buộc "chỉ ghi vùng extension" đặt ở gate riêng của `extensions/` |

## Kiểm chứng bằng `npm start`

Main log ra terminal. Renderer log ra DevTools console. Định dạng log: `['task' - 'module' - 'file']: summary`.

| Mốc | Làm | Quan sát khi `npm start` |
|---|---|---|
| M0 hiện trạng | chưa đổi gì | Cửa sổ Hello World + DevTools, chưa có log kernel. Nếu trắng hoặc lỗi 404 thì do entry renderer (xem bảng trên) |
| M1 kernel boot | `run.ts`, storage, bus, registry | Log phiên bản Node/Electron, `opened scope app`, danh sách service đã khởi động đúng thứ tự |
| M2 loader | discover + resolve | `coding` bị từ chối vì thiếu `core.file`/`core.checkpoint` (đây là kết quả đúng). Sửa `requires`, thêm `checkpoint/`, rồi `coding` nạp được |
| M3 bridge | preload + ipc-bridge | DevTools có `renderer runtime initialized`, và `window.vibeBridge` tồn tại |
| M4 coding | `app.switchWorkspace` + `ui.contribute` | Sidebar hiện placeholder `Unknown component "fileTree"` cho tới khi đăng ký component |