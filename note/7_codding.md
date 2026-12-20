# Module `core.coding`: code và tree file

## Ngôn ngữ

TypeScript

## Thư viện đề xuất

| Việc | Chọn | Ghi chú |
|---|---|---|
| Editor | `monaco-editor` (dùng trực tiếp, không dùng wrapper React) | Có sẵn diff editor, đủ cho review thay đổi của agent |
| Storage | src/main/core-services/storage/ | |
| Ghi file an toàn | `write-file-atomic` | Ghi tạm rồi rename, tránh file hỏng khi tắt đột ngột |
| Phát hiện binary/encoding | `isbinaryfile`, `jschardet` | MVP chỉ cần UTF-8 và chặn binary |
| Xóa | `shell.trashItem` của Electron | Có sẵn, xóa vào thùng rác |
| Đọc/ghi/path | `node:fs`, `node:path` | Có sẵn |
| Test | `node:test` kèm helper hiện có | Đã dùng ở storage |
| Không thêm | `zod`, thư viện tree, `@monaco-editor/react` | Gate hiện dùng validator tay, tree tự vẽ lazy, renderer không dùng React |

## Cây thư mục theo `3_tree file`

```
src/
coding/
├─ module.json     runtime=main · requires: core.file, core.storage,
│                  core.checkpoint, core.eventBus
├─ api/
│  ├─ contract/    command + event + mã lỗi mới
│  ├─ gate/        khóa đường dẫn trong root, kiểm actor (user/agent)
│  ├─ ports/       FsPort · WatchPort · CheckpointPort · StatePort (dùng lại)
│  └─ adapters/    standalone (fs giả trong RAM) · hosted (qua bus)
├─ domain/         tree-rules · buffer-rules · language-rules
├─ usecase/        tree-ops · file-ops · buffer-ops · watch-ops · agent-ops
├─ lib/            path-normalize · ignore-match · log (dùng chung)
├─ data/           chỉ lưu trạng thái UI vào storage (tab, expanded)
├─ ui/             descriptor: slot sidebar → fileTree, slot main → codeEditor
└─ tests/
```

Vai trò từng lớp:

- `domain`: luật thuần, gồm nút tree, dirty/conflict, ánh xạ đuôi file sang ngôn ngữ.
- `usecase`: mỗi file ≤ 2 nhóm CRUD, theo mẫu `record-ops`.
- `data`: không chứa fs. Nội dung file không vào SQLite, đĩa là nguồn thật.

## Use case

| STT | Nhóm | Tính năng | Giai đoạn |
|---|---|---|---|
| 1 | Tree | Liệt kê con của một thư mục theo kiểu lazy, áp ignore, thư mục xếp trước | MVP |
| 2 | Tree | Mở/đóng thư mục, lưu `core.coding.expanded` vào storage scope workspace | MVP |
| 3 | Tree | Tạo file/thư mục | MVP |
| 4 | Tree | Đổi tên | MVP |
| 5 | Tree | Di chuyển, chặn ra ngoài root và chặn vào chính con của nó | Sau |
| 6 | Tree | Xóa vào thùng rác (tạo checkpoint nếu actor là agent) | MVP |
| 7 | Tree | Theo dõi đĩa, gom lô theo thời gian, phát `core.coding.fs.changed` chỉ mang đường dẫn | MVP |
| 8 | Tree | Đổi workspace: dừng watcher cũ, dựng root mới, khôi phục expanded | MVP |
| 9 | Tree | Quick open theo tên file (chỉ mục tên trong RAM, cập nhật theo watcher) | Sau |
| 10 | Code | Mở file vào tab, kiểm binary/quá lớn, nhận ngôn ngữ | MVP |
| 11 | Code | Sửa trong buffer và đánh dấu dirty (không đi qua storage) | MVP |
| 12 | Code | Lưu atomic, kèm version kỳ vọng, giữ EOL | MVP |
| 13 | Code | File đổi trên đĩa lúc buffer sạch thì tự reload | MVP |
| 14 | Code | File đổi trên đĩa lúc buffer dirty thì báo xung đột, chọn giữ/nạp lại/xem diff | Sau |
| 15 | Code | Quản lý tab, khôi phục tab khi mở lại workspace | MVP |
| 16 | Code | Cài đặt editor (font, wrap, theme) lưu `core.ui.*` qua mirror | Sau |
| 17 | Code | Khi tắt app, hỏi lưu buffer dirty | MVP |
| 18 | Agent | Đọc file và liệt kê tree (chỉ đọc, giới hạn dung lượng) | MVP |
| 19 | Agent | Ghi/tạo/xóa file: qua Gate, checkpoint trước, ghi atomic, phát event | MVP |
| 20 | Agent | Review thay đổi của agent theo checkpoint: diff trước/sau, chấp nhận hoặc hoàn tác | Sau |

## Luồng dữ liệu

```
Tree/Editor (renderer) ──command.invoke──► main ► Gate ► core.coding ► FsPort ► đĩa
        ▲                                                   │
        └────── event core.coding.fs.changed (chỉ path) ◄───┘
Trạng thái UI (tab, expanded) ──► mirror ──► storage (scope workspace)
```

## Phản biện và điểm cần chốt

- **Vấn đề:** nội dung file đi qua KV mirror, vì storage chỉ lưu JSON nhỏ và `storage.changed` không mang value. **Đề xuất:** nội dung file chỉ đi qua command `core.coding.file.read/write`. Không thêm kênh bridge, vì `command.invoke` đã đủ.
- **Vấn đề:** renderer không được biết đường dẫn tuyệt đối. **Đề xuất:** contract chỉ dùng đường dẫn tương đối theo root workspace. Gate chặn `..`, symlink thoát root và dùng chung với actor agent.
- **Vấn đề:** user sửa trong khi agent ghi cùng file. **Đề xuất:** mỗi file có version (mtime + hash), ghi phải gửi `expectedVersion`, sai thì trả lỗi xung đột.
- **Vấn đề:** Monaco cần web worker, trong khi CSP đang chặn script inline. **Đề xuất:** nạp worker từ file bundle của Vite (`?worker`), cho phép `worker-src 'self' blob:` và không mở `unsafe-inline`. Cần thử sớm với Electron Forge Vite.
- **Mã lỗi thêm vào contract** (chỉ thêm, không đổi): `FILE_CONFLICT`, `PATH_OUTSIDE_ROOT`, `FILE_TOO_LARGE`, `BINARY_FILE`.
- **Component catalog:** thêm `fileTree` và `codeEditor` vào catalog, vì hiện chỉ có 5 loại. Code vẽ nằm ở `render/ui/components`, module chỉ tham chiếu `type`.
- **Namespace:** `core.coding.*` đã khớp `NAMESPACE_PATTERN`, không cần sửa.
- **Cần làm rõ:** `core.file` và `core.checkpoint` chưa có trong tài liệu hay mã đã gửi. Nên chốt chữ ký `FsPort` và `CheckpointPort` trước, nếu chưa có thì module dùng bản standalone để test.
- **Cần làm rõ:** nếu ưu tiên gói nhẹ, CodeMirror 6 thay Monaco được nhưng mất diff editor dựng sẵn. Bạn chọn Monaco hay CodeMirror?
- **Ngoài phạm vi:** LSP, terminal và tìm kiếm toàn workspace. Làm sau dưới dạng ext (Cách 2: tiến trình riêng).

## Thứ tự dựng

```
ports + adapter standalone + domain       tree và buffer chạy được không cần Electron
   → hosted + watcher + file-ops          nối fs thật, ghi atomic, checkpoint
      → ui: fileTree, rồi codeEditor      lazy tree, một tab
         → tab, dirty, lưu trạng thái     UC 10–17
            → agent-ops + review diff     UC 18–20
```