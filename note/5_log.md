# Thiết kế tính năng log

## Mục tiêu

- Dùng ở mọi module, mọi lớp (kể cả `domain`), không giới hạn chỗ dùng.
- Phục vụ debug khi cần.
- Log **mặc định bật**. Muốn ẩn thì thêm 1 dòng vào danh sách bỏ.
- Không cần người dùng thao tác lúc chạy. Nơi xuất: terminal.
- `log()` không được làm hỏng luồng nghiệp vụ, hạn chế try/catch.

## Quyết định đã chốt

| Vấn đề | Chọn |
|---|---|
| Vị trí | `lib/log/` (thuần, không phụ thuộc ai, ai cũng dùng được) |
| Định dạng | `[task - module - file]: summary` theo `rule.md`, tiếng Anh |
| Trạng thái mặc định | Bật |
| Cách ẩn log | Danh sách hằng (const) các tiền tố, 1 dòng = 1 luật |
| Nơi xuất | Terminal (console) |
| Bật/tắt lúc chạy | Không có, muốn đổi thì sửa danh sách |
| Công tắc tổng | Bỏ (vì mặc định bật và không thao tác lúc chạy) |

## Cấu trúc

```
lib/log/
├─ scope    ghép khóa định danh module.task.file
├─ freeze   danh sách hằng các tiền tố bị ẩn + so khớp
├─ format   dựng dòng "[task - module - file]: summary"
├─ sink     xuất ra terminal (điểm duy nhất có bảo vệ lỗi)
└─ index    createLogger()  (điểm vào duy nhất)
```

`lib/log` không import gì từ module, nên `domain` dùng được mà không phá luật phụ thuộc.

## Luồng một lần gọi

```
đầu file:  logger = createLogger({ task, module, file })   (1 lần / file)

logger(summary, data?)
        │
   khóa module.task.file khớp tiền tố trong danh sách ẩn? ──có──► thoát
        │không
   format  [task - module - file]: summary
        │
   terminal
```

- Lọc xong mới format, nên log bị ẩn gần như không tốn chi phí.
- Chữ ký tách hai tầng: `createLogger` nhận object (3 tham số, dễ mở rộng), `logger` chỉ có `summary` và `data?`.

## Danh sách ẩn (đóng băng theo tiền tố)

Một const duy nhất, mỗi phần tử là một tiền tố theo thứ tự `module.task.file`:

```
A            ẩn cả module A
A.X          ẩn tính năng X của module A
A.X.file     ẩn đúng một file
```

- Thêm 1 dòng = ẩn. Xóa dòng = hiện lại. Không cần cờ nào khác.
- Khóa so khớp (`module.task.file`) tách biệt với thứ tự hiển thị (`task - module - file`), hai thứ không cần giống nhau.
- So khớp bằng cách tra tập hợp với 3 tiền tố (module, module.task, module.task.file): không vòng lặp, không if/else.
- Danh sách nằm ở một chỗ, cùng `lib/log/freeze`, để dễ tìm và dễ sửa.

## Độ an toàn (giảm try/catch)

- Mọi bước trước sink đều là hàm toàn phần: ép về chuỗi, thiếu giá trị thì dùng mặc định `unknown`, `data` serialize an toàn (chống vòng tham chiếu).
- Chỉ **một** bảo vệ lỗi duy nhất, nằm ở sink. Xuất terminal lỗi thì nuốt lỗi, không ném ra ngoài.
- Nơi gọi không cần bọc `log()`.