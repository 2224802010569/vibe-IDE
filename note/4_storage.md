# Use case
STT	Tính năng
1	Đọc giá trị theo khóa trong một scope, trả về mặc định nếu chưa có.
2	Ghi giá trị theo khóa vào cache và đánh dấu cần lưu.
3	Xóa một khóa khỏi scope.
4	Liệt kê các khóa theo tiền tố trong một scope.
5	Ghi hoặc xóa nhiều khóa trong một lần, cùng thành công hoặc cùng hủy.
6	Mở kho của một scope và nạp dữ liệu vào cache.
7	Flush gộp các thay đổi đang chờ xuống SQLite.
8	Đóng kho workspace cũ và mở kho workspace mới.
9	Xóa toàn bộ khóa của một namespace khi gỡ extension.
10	Phát event storage.changed khi có khóa thay đổi.
11	Flush rồi đóng mọi kho khi app tắt.
12	Tạo backup thủ công cho một scope, tự flush trước để bản sao nhất quán.
13	Tự động tạo backup theo lịch hoặc ngay trước khi chạy migration.
14	Liệt kê các bản backup kèm thời điểm, scope và dung lượng.
15	Kiểm tra toàn vẹn một bản backup trước khi dùng.
16	Khôi phục một scope từ backup: đóng kho, thay file, mở lại, rồi phát event.
17	Xóa backup cũ theo luật giữ (số bản tối đa hoặc tuổi tối đa).

# tree file
main/
└─ core-services/
   └─ storage/
      ├─ index.ts               điểm vào công khai duy nhất
      ├─ types.ts               Scope, Key, Entry, BackupMeta, options
      ├─ rules.ts               luật khóa, namespace, retention
      ├─ record-ops.ts          get · set · delete · list · batch · purge namespace
      ├─ lifecycle-ops.ts       open · flush · switch workspace · close
      ├─ backup-ops.ts          create · list · verify · restore · prune
      ├─ cache.ts               cache RAM + dirty set
      ├─ sqlite-store.ts        driver SQLite, ghi lô
      ├─ backup-store.ts        snapshot, liệt kê, xóa file backup
      ├─ migrations/            migration SQLite của chính storage
      └─ tests/

# Short decision
- SQLite đặt trong Electron userData: file app, file mỗi workspace theo ID, backup ở thư mục con cùng cấp.