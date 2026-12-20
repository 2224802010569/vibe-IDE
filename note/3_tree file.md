# Sơ đồ
<module>/
├─ module.json        id · version · apiVersion · runtime · provides · requires
│
├─ api/               TẤT CẢ ranh giới với bên ngoài
│  ├─ contract/       schema event + command (phần công khai duy nhất - hướng ra ngoài)
│  ├─ gate/           kiểm quyền + validate ở cửa vào/ra
│  ├─ ports/          những thứ module cần từ bên ngoài (giao diện - hướng vào trong)
│  └─ adapters/
│     ├─ standalone/  chạy độc lập
│     └─ hosted/      cắm vào main qua bus
│
├─ domain/            entity + luật nghiệp vụ, thuần, không I/O
├─ usecase/           luồng nghiệp vụ
├─ lib/               hàm tiện ích thuần
├─ data/              lưu trữ riêng: migrations/ · seed/ · cài đặt các port lưu trữ
├─ ui/                mô tả giao diện bằng data (slot, component, event khi bấm)
├─ tests/
└─ run.*              điểm khởi động (run.py hoặc run.ts tùy runtime)

# Hướng phụ thuộc (mũi tên là "được phép dùng"):

        ┌──────────── api ────────────┐
Ngoài ─►│ gate ─► adapters ─► usecase │
        │            │          │     │
        │            ▼          ▼     │
        │          ports ◄──── domain │
        └─────────────▲───────────────┘
                      │
                    data (cài đặt port lưu trữ)

domain  → không phụ thuộc gì
usecase → domain + api/ports
data    → api/ports
lib     → không phụ thuộc ai, ai cũng dùng được
module A ──chỉ qua api/contract──► module B