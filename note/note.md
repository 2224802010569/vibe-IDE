src/
├─ main.ts            chỉ gọi main/run (entry của Forge)
├─ preload.ts         chỉ expose vibeBridge
└─ main/
   ├─ run.ts          composition root, nơi duy nhất biết mọi module
   ├─ app/            window · lifecycle · shutdown
   ├─ lib/            log (đã có) · hàm thuần dùng chung
   └─ core-services/
      ├─ storage/             giữ nguyên
      ├─ event-bus/
      ├─ command-registry/
      ├─ permission-gate/
      ├─ extension-manager/
      ├─ process-host/
      ├─ agent-bridge/
      └─ ipc-bridge/

Mỗi core-service theo mẫu rút gọn của "3_tree file":
  <svc>/
  ├─ module.json
  ├─ obj/{const,entity,schema,error}
  ├─ api/{contract,gate,ports,adapters}
  ├─ domain/   luật thuần
  ├─ usecase/  luồng nghiệp vụ
  ├─ data/     chỉ module cần lưu (extension-manager)
  └─ tests/