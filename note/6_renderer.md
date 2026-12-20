# Thiết kế Renderer

## Vị trí và nguyên tắc

```
Renderer ──IPC──► MAIN ──MessagePort──► Extension Host
```

- Renderer **không biết SQLite**, không biết đường dẫn file. Nó chỉ thấy một kho key-value có scope, qua port.
- Renderer và ext **không nói chuyện trực tiếp**, mọi thứ đi qua main và Event Bus.
- Chỉ **một** renderer dùng chung. Module gửi **data mô tả**, không gửi code vẽ.
- Electron: `contextIsolation = true`, `nodeIntegration = false`.
- Chỉ thêm field trong cùng một version, không đổi hay xóa.

## Phân vai: cái gì ở đâu

| Thứ | Nguồn thật | Nơi giữ khi chạy | Vào SQLite? |
|---|---|---|---|
| Layout, theme, cờ hiển thị, tab đang chọn, cờ reduce-motion | Lựa chọn của người dùng | Mirror ↔ storage | Có |
| Danh sách, slot xin, component, command, event do module đóng góp | Manifest và `ui/` của module | Registry ở main, renderer giữ bản sao qua event | Không (dựng lại mỗi lần chạy) |
| Hover, hoạt ảnh, popup, style từng component | Code renderer | `ui/components` | Không |
| Đang hover, đang kéo, focus | Phát sinh lúc chạy | State cục bộ của component | Không |

Quy tắc phân biệt: thứ có nghĩa nghiệp vụ (mục menu, command, logic tìm) ở module. Thứ thuần thị giác (popup, hover, hoạt ảnh) ở renderer. Module khác hay ext dùng lại được cùng một component mà không viết lại.

Slot cấp cao do **core** mở. Module được khai báo slot con trong vùng của mình, ext chỉ "xin" vào.

## Cây thư mục

```
render/
├─ module.json        id · version · apiVersion · runtime=renderer · provides · requires
│
├─ api/
│  ├─ contract/       schema event + command renderer nhận/gửi
│  ├─ gate/           validate descriptor + kiểm quyền/namespace
│  ├─ ports/          StatePort · CommandPort · EventPort · RegistryPort
│  └─ adapters/
│     ├─ standalone/  bản giả trong RAM, chạy trên trình duyệt, dùng cho test
│     └─ hosted/      cài port qua preload bridge → main
│
├─ domain/            luật slot, phân giải binding, kiểm descriptor (thuần)
├─ usecase/           nạp scope · ghi lạc quan + rollback · đồng bộ · dựng cây UI · cấp slot
├─ lib/               log dùng chung, debounce, so khớp key/prefix
├─ data/              kv-mirror + cài StatePort (tối đa 2 file CRUD)
├─ ui/                shell · slots · components · views · sandbox (code vẽ thật)
├─ tests/
└─ renderer.ts        điểm khởi động
```

## Hướng phụ thuộc

```
domain  → không phụ thuộc gì
usecase → domain + api/ports
data    → api/ports
ui      → usecase (qua hook) + domain (chỉ đọc kiểu)
adapters→ api/ports
lib     → không phụ thuộc ai, ai cũng dùng
module khác ──chỉ qua api/contract──► renderer
```

Điểm khác module thường: `ui/` của renderer là code vẽ, còn `ui/` của module nghiệp vụ là data mô tả. Hai bên gặp nhau ở `api/contract`: module gửi JSON, `gate` kiểm, `usecase` dựng cây, `ui/components` vẽ.

## Luồng chính

```
Component ─► Mirror ─► StatePort ─► Bridge ─► IPC Gateway ─► Permission Gate ─► Storage ─► SQLite
                ▲                                                                │
                └──────────── EventPort ◄── Event Bus ◄── storage.changed ───────┘
```

**Đọc (khởi động, đổi workspace):**

```
1. Hỏi scope đang mở
2. Đăng ký nghe storage.changed trước
3. Snapshot theo prefix (core.ui. · ext.<id>.)
4. Event đến lúc đang snapshot → coi key đó "bẩn" → đọc lại key
```

Xử lý event theo kiểu "đọc lại giá trị hiện tại": không cần số thứ tự event, idempotent.

**Ghi:**

```
UI action → mirror.set (lạc quan, UI đổi ngay)
         → gom/debounce theo key → batch
         → Gate kiểm namespace → storage.batch
         → storage.changed → mirror đối chiếu
         → bị từ chối: rollback mirror + báo lỗi qua event
```

**Binding (hiển thị dữ liệu của module/ext):**

```
prop ← bind: "<key>"          đọc qua mirror, chỉ trong namespace của chủ sở hữu
                              (đọc ngoài phải khai trong manifest permissions)
onAction → command: "<tên>"   bấm vào thì gọi command
```

Đổi giá trị trong storage → event → component tự cập nhật, chủ sở hữu không phải gửi lại JSON.

## Chữ ký giao tiếp

Quy ước chung:

- Hàm có từ 3 tham số trở lên, hoặc tham số dễ đổi, dùng **một object**. Cho port cũng áp dụng, để ánh xạ 1-1 với storage.
- Ký hiệu: `tên({ tham số, tham số? }) → kết quả`. Dấu `?` là tùy chọn.
- Lỗi trả về mã cố định (xem cuối phần này), không ném chuỗi tự do.

### Ports (hướng vào trong, renderer cần từ bên ngoài)

**StatePort** (ánh xạ 1-1 với storage)

| Hàm | Chữ ký |
|---|---|
| get | `get({ scope, key, defaultValue? }) → value hoặc undefined` |
| set | `set({ scope, key, value }) → entry` |
| delete | `delete({ scope, key }) → đã tồn tại hay không` |
| list | `list({ scope, prefix? }) → danh sách entry, sắp theo key` |
| batch | `batch({ scope, operations }) → void` (mỗi phần tử: `set` kèm key, value hoặc `delete` kèm key; cùng thành công hoặc cùng hủy) |
| snapshot | `snapshot({ scope, prefixes }) → danh sách entry` (đọc nhiều prefix một lần) |
| activeScope | `activeScope() → danh sách scope đang mở` |

**CommandPort**

| Hàm | Chữ ký |
|---|---|
| invoke | `invoke({ name, args? }) → kết quả hoặc lỗi có mã` |

**EventPort**

| Hàm | Chữ ký |
|---|---|
| subscribe | `subscribe({ type, filter?, handler }) → hàm hủy đăng ký` |

`filter` hỗ trợ: `scope`, `prefix` của key, `owner`.

**RegistryPort**

| Hàm | Chữ ký |
|---|---|
| snapshot | `snapshot({ kinds? }) → danh sách mục đã đăng ký` (`kinds`: component, slot, command, event) |

### Contract: event renderer nhận

| Event | Nội dung | Ghi chú |
|---|---|---|
| `storage.changed` | `{ type, scope, keys, reason, timestamp }` | `reason`: set · delete · batch · purge · restore. `restore` mang `keys = ['*']` |
| `scope.changed` | `{ type, opened, closed, timestamp }` | Phát khi switch workspace |
| `registry.changed` | `{ type, kind, action, names, owner, timestamp }` | `action`: added · updated · removed |
| `contribution.rejected` | `{ type, owner, name, code, reason, timestamp }` | Bên thua tranh slot, hoặc descriptor sai |
| `ui.notify` | `{ type, level, message, owner?, timestamp }` | Thông báo hiển thị cho người dùng |

### Contract: command renderer gửi

| Command | Tham số | Kết quả |
|---|---|---|
| `ui.slot.request` | `{ owner, slotId, descriptor }` | được cấp hoặc `contribution.rejected` |
| `ui.slot.release` | `{ owner, slotId }` | void |
| `ui.view.select` | `{ slotId, itemId }` | void (lưu lựa chọn vào storage) |
| `<command của module/ext>` | `{ args? }` | do chủ sở hữu quyết định |

### Descriptor: mô tả một node giao diện (JSON do module/ext gửi)

| Trường | Ý nghĩa |
|---|---|
| `type` | Loại component, phải có trong thực đơn (component registry) |
| `props` | Thuộc tính tĩnh, kiểm theo schema của `type` |
| `bind` | Bảng `tên prop → key`. Chỉ đọc |
| `onAction` | Bảng `tên sự kiện UI → { command, args? }` |
| `children` | Danh sách descriptor con (chỉ với `type` cho phép) |
| `slot` | Slot muốn vào (do core cấp) |

### Gate (kiểm ở cửa vào/ra)

| Hàm | Chữ ký |
|---|---|
| validateDescriptor | `validateDescriptor({ owner, descriptor }) → { ok, errors }` |
| checkAccess | `checkAccess({ owner, action, target }) → cho phép hoặc mã lỗi` |

`action`: `state.read` · `state.write` · `slot.request` · `command.invoke`. `target` là key, slot hoặc tên command.

### Domain và usecase (chữ ký nội bộ)

| Lớp | Hàm | Chữ ký |
|---|---|---|
| domain | allocateSlot | `allocateSlot({ slot, requests, current }) → { granted, rejected }` |
| domain | resolveBinding | `resolveBinding({ descriptor, read }) → props đã điền` |
| domain | isKeyAllowed | `isKeyAllowed({ owner, key, mode }) → bool` |
| usecase | loadScope | `loadScope({ scope }) → void` |
| usecase | writeOptimistic | `writeOptimistic({ scope, key, value }) → void` |
| usecase | applyStorageEvent | `applyStorageEvent({ event }) → void` |
| usecase | buildTree | `buildTree({ owner, descriptor }) → cây UI hoặc placeholder` |
| usecase | requestSlot | `requestSlot({ owner, slotId, descriptor }) → kết quả cấp phát` |

### Mirror (data/)

| Hàm | Chữ ký |
|---|---|
| read | `read({ scope, key }) → value hoặc undefined` |
| apply | `apply({ scope, entries, deletes }) → void` |
| subscribe | `subscribe({ scope, key hoặc prefix, handler }) → hàm hủy` |
| reset | `reset({ scope }) → void` (dùng khi đổi workspace hoặc `restore`) |

Component chỉ đăng ký theo key hoặc prefix của mình, nên chỉ vẽ lại khi key đó đổi.

### Preload bridge (ranh giới Electron)

Chỉ lộ các hàm cụ thể, không lộ `ipcRenderer` thô. Kênh whitelist:

| Kênh | Hướng | Dùng cho |
|---|---|---|
| `storage.snapshot` | renderer → main | StatePort.snapshot |
| `storage.list` | renderer → main | StatePort.list |
| `storage.batch` | renderer → main | StatePort.batch (mọi ghi đều đi qua batch) |
| `scope.active` | renderer → main | StatePort.activeScope |
| `registry.snapshot` | renderer → main | RegistryPort.snapshot |
| `command.invoke` | renderer → main | CommandPort.invoke |
| `event.subscribe` / `event.unsubscribe` | renderer → main | EventPort |
| `event.push` | main → renderer | Giao event đã lọc theo đăng ký |

Mọi kênh mang envelope chung: `{ channel, requestId, payload }`. Phản hồi: `{ requestId, ok, result? hoặc error? }`.

### Mã lỗi

| Mã | Khi nào |
|---|---|
| `INVALID_KEY` | Key sai mẫu (đồng bộ với `rules.ts` của storage) |
| `INVALID_NAMESPACE` | Namespace không hợp lệ |
| `SCOPE_NOT_OPEN` | Ghi vào scope đã đóng |
| `PERMISSION_DENIED` | Gate từ chối |
| `INVALID_SCHEMA` | Descriptor sai schema hoặc `type` lạ |
| `SLOT_CONFLICT` | Thua phân xử slot |
| `UNSUPPORTED_CAPABILITY` | Thiếu năng lực nền tảng (slot chưa mở, quyền hệ thống chưa có) |
| `NOT_FOUND` | Command hoặc component không tồn tại |

## Vòng đời và trường hợp biên

| Sự kiện | Renderer phải làm |
|---|---|
| `scope.changed` / switch workspace | Bỏ mirror scope cũ, nạp scope mới |
| `storage.changed` với `restore` | Reset mirror của scope, nạp lại toàn bộ |
| `storage.changed` với `purge` | Đọc lại theo danh sách key trong event, binding thấy key biến mất thì hiện placeholder |
| Ghi dồn dập (kéo resize) | Debounce, gom một batch |
| Descriptor sai hoặc `type` lạ | Placeholder, không làm sập slot |
| Ext/module lỗi khi vẽ | Error boundary theo từng slot |
| Gỡ ext | `registry.changed` kèm `removed`, gỡ node của owner đó khỏi slot |

## Bảo mật

- Preload chỉ lộ hàm cụ thể ở bảng bridge.
- Quyền đọc/ghi key kiểm hai lần: ở Gate của renderer (từ chối sớm) và ở Permission Gate của main (nguồn quyết định cuối).
- iframe sandbox không cấp `allow-same-origin`, chỉ giao tiếp bằng message qua main.
- CSP chặn script inline. UI từ module/ext là data, không phải code.

## Điểm cần chốt

- Namespace của module: dùng `core.<moduleId>.*` (không đổi code) hay thêm `mod.*` vào `NAMESPACE_PATTERN` (chỉ thêm). Cần chốt sớm vì `purgeNamespace` và Permission Gate dựa vào tiền tố này.
- Vị trí file: `index.html` ở gốc trỏ `/src/renderer.ts` nhưng renderer nằm ở `render/`. Cần thống nhất một vị trí.
- `lib/log` đang ở `src/main/lib`. Tách phần thuần (`scope`, `freeze`, `format`) ra chỗ dùng chung, mỗi tiến trình tự có `sink` riêng.
- Storage chỉ có key-value JSON, đủ cho trạng thái UI và cài đặt. Dữ liệu nhiều dòng của ext thuộc tiến trình riêng của ext.
- `storage.changed` chỉ mang key, không mang value. Giữ nguyên, cần tối ưu thì chỉ thêm field.
- Component nặng (editor) có code ở `ui/components`, module chỉ tham chiếu `type`.

## Thứ tự dựng

```
ports + adapter standalone + mirror      đọc/ghi/đồng bộ 1 key end-to-end (test không cần Electron)
   → adapter hosted + bridge             nối thật với main
      → gate + descriptor + binding      dựng giao diện từ JSON
         → slot (domain + ui)            cấp chỗ, phân xử
            → sandbox                    cuối, chỉ khi có ext cần
```