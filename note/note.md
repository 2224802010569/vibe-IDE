| Vấn đề | Đề xuất fix |
|---|---|
| **1. An toàn:** Đổi workspace không đổi root, vì `rootDir` của fs và watcher bị khóa lúc tạo | Tạo lại `FsPort` và `WatchPort` khi `switchWorkspace`, hoặc cho port nhận `getRoot()` thay vì giá trị cố định |
| **2. An toàn:** Symlink thoát được root khi file và thư mục cha đều chưa tồn tại (`isInsideRoot` rơi vào nhánh `startsWith`) | Đi lên tổ tiên gần nhất đang tồn tại, `realpath` rồi so với root. Kiểm trước khi `mkdir` |
| **3. An toàn:** Agent đọc/ghi được `.env` và `.git/hooks`, vì ignore chỉ áp cho việc liệt kê tree | Thêm deny-list riêng cho actor agent trong Gate (`.git/**`, `.env*`, khóa, cấu hình CI) |
| **4. An toàn:** `rename` và `move` ghi đè file đích không hỏi | Kiểm đích đã tồn tại, trả `INVALID_OPERATION`, chỉ ghi đè khi có cờ `overwrite` |
| **5. An toàn:** Không có `trashItem` thì rơi về `rmSync` đệ quy, tức xóa vĩnh viễn | Bắt buộc truyền `trashItem`, nếu thiếu thì từ chối xóa |
| **6. An toàn:** Agent xóa hoặc đổi tên thư mục không có checkpoint, nên không hoàn tác được | Checkpoint theo cây (danh sách file kèm nội dung) hoặc chặn agent xóa thư mục |
| **7. An toàn:** File không phải UTF-8 bị hỏng khi lưu (`TextDecoder` thay byte lỗi, bỏ BOM) mà version vẫn khớp | Dùng `fatal: true`, từ chối file không phải UTF-8, giữ BOM nếu có |
| **8. An toàn:** Chuyển workspace và `closeTab` bỏ buffer dirty mà không hỏi | Trả danh sách buffer dirty trước khi chuyển, để renderer hỏi lưu hoặc bỏ |
| **9. Logic:** Báo xung đột giả, vì event đĩa của chính lần lưu đến lúc buffer đã dirty | So version trên đĩa với `savedVersion` trước khi đánh dấu `conflict` |
| **10. Logic:** `restoreTabs` làm tab cuối luôn thành active | Khôi phục buffer trước, rồi đặt lại cờ `active` theo trạng thái đã lưu |
| **11. Logic:** Đổi tên hoặc xóa không cập nhật buffer, tab, expanded, nên lưu sẽ tạo lại file ở đường dẫn cũ | Khi `rename`/`delete`, ánh xạ lại hoặc đóng tab, cập nhật `expanded` và buffer |
| **12. Logic:** Lỗi trong `handleDiskChanges` là rejection không bắt, một file lỗi làm dừng cả lô | Bọc `try/catch` từng file, ghi log, tiếp tục các file còn lại |
| **13. Logic:** Watcher không có handler `error`, không phân biệt `create`/`update` và theo dõi cả `node_modules` | Thêm `watcher.on('error')`, dùng `chokidar` với `ignored` ngay từ đầu, so danh sách để phân biệt create |
| **14. Logic:** `expectedVersion` tùy chọn kể cả với agent, và revert checkpoint không kiểm file đã bị người dùng sửa | Bắt buộc `expectedVersion` với agent. Revert thì so `afterContent` với nội dung hiện tại, lệch thì báo xung đột |
| **15. Logic:** Event `fs.changed` bị phát đôi (do `writeFile` và watcher) | Chỉ để watcher phát, hoặc watcher bỏ qua đường dẫn vừa ghi bởi chính module |
| **16. Logic:** Ghi file mới không giữ EOL cũ khi agent không truyền `eol` | Mặc định dùng EOL của file hiện có |
| **17. Logic:** `readdir` hỏng cả thư mục khi gặp symlink hỏng (`statSync` theo link) | Dùng `lstatSync`, bọc `try/catch` từng mục |
| **18. Storage:** Gọi `storage.get/set` khi scope chưa mở thì ném lỗi, và `switchWorkspace` của coding không tự mở scope | Gọi `storage.switchWorkspace` trước, hoặc đảm bảo thứ tự mở scope rồi mới `restoreTabs` |
| **19. Storage:** Đoạn `if` rỗng trong `state.get` của hosted adapter (gọi `list` mà không làm gì) | Xóa đoạn đó |
| **20. Storage:** Renderer không nạp key `core.coding.*` lúc khởi động (`loadScope` chỉ lấy `core.ui.` và `ext.`) | Thêm `core.coding.` vào `DEFAULT_PREFIXES` |
| **21. Storage:** Ghi vào storage mới chỉ vào cache, chưa thấy timer flush, crash có thể mất tab và expanded | Gọi `scheduleBackup`/flush định kỳ, và `flushScope` khi đổi tab hoặc đóng workspace |
| **22. Nối hệ thống:** Command chưa đăng ký (`file.read`, `file.write`, `tree.*`, `buffer.*`), thiếu `openTab` và `editBuffer` | Đăng ký toàn bộ command ở main, qua Gate. Bổ sung command còn thiếu |
| **23. Nối hệ thống:** `openFile` trỏ sai tới `file.read` | Đổi thành `core.coding.buffer.openTab` |
| **24. Nối hệ thống:** Catalog renderer chỉ có 5 loại, `fileTree` và `codeEditor` sẽ thành placeholder | Thêm hai loại vào catalog và viết renderer ở `render/ui/components` |
| **25. Nối hệ thống:** `core.coding.fs.changed` không nằm trong `RendererEvent`, renderer không nhận được | Thêm event vào contract renderer và bridge |
| **26. Nối hệ thống:** Chưa ai gọi `ui.slot.request` cho `sidebar` và `main` | Gọi request slot với `CODING_UI_DESCRIPTORS` khi module khởi động |
| **27. Nối hệ thống:** Checkpoint nằm trong RAM, mất khi khởi động lại và không giới hạn số lượng | Lưu ra thư mục tạm (hoặc SQLite), đặt giới hạn số lượng và dung lượng, dọn định kỳ |
| **28. Thiết kế:** Buffer nằm ở main nên mỗi lần gõ phải qua IPC (`editBuffer`) | Để text đang sửa ở renderer (model của Monaco). Main chỉ nhận `{path, content, expectedVersion}` lúc lưu. Cần bạn chốt |
| **29. Mã trùng:** `coding/lib/log/` là bản sao của `src/main/lib/log` và là mã chết (bị `log.ts` che) | Xóa thư mục `coding/lib/log/`, chỉ giữ `log.ts` |
| **30. Phụ thuộc:** Hosted adapter `import type` thẳng từ `src/main/core-services/storage` | Nhận `StorageService` qua port, định nghĩa interface riêng trong module |
| **31. Chất lượng:** Không có thư mục `tests/`, và tự viết atomic write, watcher, ignore thay vì dùng thư viện | Thêm test cho watcher, symlink, rename, xung đột. Cân nhắc `write-file-atomic`, `chokidar`, `ignore` |
| **32. Còn thiếu:** UC 14 (xử lý xung đột) mới có cờ `conflict`, chưa có thao tác giữ/nạp lại/xem diff | Làm sau khi chốt vị trí buffer (dòng 28) |

# Hard code
| File | Vị trí | Vấn đề | Cách xử lý |
| :--- | :--- | :--- | :--- |
| `contract/index.ts`, `file-ops.ts`, `tree-ops.ts`, `watch-ops.ts` | Literal `'core.coding.fs.changed'` lặp 4 file | Sai một chỗ là event không khớp | Một hằng `EVENTS.FS_CHANGED`, các nơi import |
| `ui/descriptors.ts` và `data/ui-state.ts` | Key `core.coding.expanded` / `core.coding.tabs` khai báo hai lần | Lệch key thì bind rỗng, không báo lỗi | Một `STORAGE_KEYS`, cả hai import |
| `ui/descriptors.ts` | Tên command (`file.read`, `file.write`, `tree.toggleExpand`, `tree.list`, `buffer.closeTab`) | Hiện chưa có command nào được đăng ký, `openFile` còn trỏ sai | `COMMANDS` là nguồn duy nhất. Dùng nó cho cả descriptor lẫn việc đăng ký, và đổi `openFile` thành `buffer.openTab` |
| `lib/ignore-match.ts` | `DEFAULT_IGNORE_PATTERNS` | Ignore cố định, không đọc `.gitignore`; deny-list cho agent chưa có | Tách `TREE_IGNORE` (hiển thị) khỏi `AGENT_DENY` (an toàn), đọc thêm `.gitignore` và cấu hình workspace |
| `lib/ignore-match.ts` | Thiếu pattern file tạm `.*.tmp` | Ghi atomic tạo file tạm, watcher bắt thành event giả | Thêm `TMP_FILE` vào ignore của watcher |
| `api/gate/index.ts` | `MAX_USER_FILE_BYTES` (5 MB), `MAX_AGENT_FILE_BYTES` (1 MB) | Không chỉnh được theo workspace | Đưa vào `LIMITS` mặc định, cho override qua storage `core.coding.limits` |
| `api/adapters/hosted/index.ts` | `createNodeWatchPort`: debounce 120 ms | Cố định | `WATCH.DEBOUNCE_MS` có thể cấu hình |
| `api/adapters/hosted/index.ts` | `fs.watch(..., { recursive: true })` | Lọc ignore sau khi nhận event, theo dõi cả `node_modules` | Chuyển chokidar với `ignored` ngay từ đầu |
| `usecase/file-ops.ts` | `new TextDecoder('utf-8')` | File không phải UTF-8 bị hỏng, BOM bị bỏ | `fatal: true`, `ignoreBOM: true`, từ chối nếu lỗi |
| `api/adapters/hosted/index.ts` | Checkpoint id `cp-${Date.now()}-${seq}` | `seq` về 0 sau khởi động lại, dễ trùng khi lưu bền | `crypto.randomUUID()` |
| `api/adapters/standalone/index.ts` | Checkpoint id `cp-${cpSeq}` | Cùng vấn đề, và khác định dạng với hosted | Dùng chung hàm tạo id |
| `coding/index.ts` | `initialWorkspaceId ?? 'default'` | Scope `workspace:default` có thể chưa được mở trong storage, `restoreTabs` sẽ ném lỗi | Bắt buộc truyền `workspaceId`, hoặc mở scope trước khi dùng |

