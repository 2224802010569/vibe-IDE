# Sơ đồ
<module>/
├─ module.json        id · version · apiVersion · runtime · provides · requires
│
├─ obj/               dữ liệu dùng chung, KHÔNG import gì ngoài obj
│  ├─ const/          hằng `as const`: tên module, event, command, storage key,
│  │                  id/slot UI, giới hạn, ignore, ngôn ngữ...
│  ├─ entity/         kiểu dữ liệu thuần (không có hàm xử lý)
│  ├─ schema/         schema kiểm payload của command + event (nếu dùng zod,
│  │                  kiểu entity suy ra từ đây)
│  └─ error/          mã lỗi + class lỗi của module
│
├─ api/               TẤT CẢ ranh giới với bên ngoài
│  ├─ contract/       command + event công khai (phần công khai duy nhất - hướng ra ngoài)
│  ├─ gate/           kiểm quyền + validate ở cửa vào/ra
│  ├─ ports/          những thứ module cần từ bên ngoài (giao diện - hướng vào trong)
│  └─ adapters/
│     ├─ standalone/  chạy độc lập (bản giả trong RAM, dùng cho test)
│     └─ hosted/      cắm vào main qua bus; đăng ký command theo obj/const/commands
│
├─ domain/            luật nghiệp vụ thuần (hàm), không I/O
├─ usecase/           luồng nghiệp vụ
├─ lib/               hàm tiện ích thuần
├─ data/              lưu trữ riêng: migrations/ · seed/ · cài đặt các port lưu trữ
├─ ui/                mô tả giao diện bằng data, chỉ ghép từ obj/const
│                     (slot, component, event khi bấm)
├─ tests/
└─ run.*              điểm khởi động (run.py hoặc run.ts tùy runtime)

# Hướng phụ thuộc (mũi tên là "được phép dùng"):

        ┌──────────── api ────────────┐
Ngoài ─►│ gate ─► adapters ─► usecase │
        │            │          │     │
        │            ▼          ▼     │
        │          ports ◄──── domain │
        └─────────────▲───────┬───────┘
                      │       │
                    data      │
                      │       │
                      └──► obj ◄── ui, lib (khi cần)

obj     → không phụ thuộc gì (mọi lớp khác đều được import xuống obj)
domain  → obj
usecase → domain + obj + api/ports
gate    → obj (hằng, schema, mã lỗi)
data    → api/ports + obj
ui      → obj (không import domain, usecase)
lib     → không phụ thuộc ai, ai cũng dùng được
module A ──chỉ qua api/contract──► module B

# Quy tắc
- Chuỗi dùng từ hai nơi trở lên (tên event, command, storage key, id UI) chỉ khai báo một lần trong obj/const.
- Kiểu dữ liệu đi qua ranh giới module khai báo trong obj/entity (hoặc suy ra từ obj/schema), contract chỉ re-export.
- domain chỉ chứa hàm luật, không khai báo kiểu dữ liệu riêng (đặt ở obj/entity) để tránh vòng phụ thuộc với contract.
- Thư viện API (zod, tRPC, event bus) chỉ được import trong api/ và obj/schema; domain, usecase, lib và ui không import trực tiếp, mà dùng kiểu và hằng từ obj, nên đổi thư viện chỉ sửa trong api/.