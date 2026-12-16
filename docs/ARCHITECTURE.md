# Kiến trúc – Payment Security Lab

## 1. Tổng quan

```
┌──────────────────────────┐        HTTP /api        ┌───────────────────────────┐
│  React 19 + TypeScript   │ ──────────────────────▶ │  FastAPI (Python)         │
│  HeroUI v3 + Tailwind v4 │ ◀────────────────────── │  hmac · hashlib · sqlite3 │
└──────────────────────────┘   JSON (không có khoá)  └─────────────┬─────────────┘
                                                                   │
                                                        ┌──────────▼──────────┐
                                                        │ SQLite (file .db)   │
                                                        └─────────────────────┘
```

Nguyên tắc bất biến: **mọi quyết định bảo mật nằm ở backend**. Frontend chỉ gửi dữ liệu đầu vào,
hiển thị kết quả và giải thích; frontend không bao giờ tự tính hash/HMAC và không gửi lên trạng thái
`verified` hay `status` của giao dịch.

## 2. Ranh giới tin cậy

| Thành phần | Được tin cậy? | Ghi chú |
| --- | --- | --- |
| Trình duyệt (React) | ❌ không | Input của người dùng có thể bị sửa bằng DevTools |
| API FastAPI | ✅ có | Nơi duy nhất giữ HMAC key và thực hiện verify |
| SQLite | ✅ có | Lưu bản ghi gốc, hash, signature, nonce |
| HMAC secret key | ✅ có | Chỉ tồn tại trong process backend (env var), không nằm trong response |

Hệ quả thiết kế:

- Request tạo giao dịch **không** chứa `hash`, `signature`, `status`.
- Request giả lập tấn công **không** chứa `verification_result`; backend tự tính lại.
- Không endpoint nào trả về secret key.

## 3. Cấu trúc thư mục


```
backend/
  app/
    config.py      # Settings bất biến, đọc từ env (PSL_*), gồm hmac_secret (repr=False)
    db.py          # connect() / session() / init_db() / healthcheck(), schema v3
    main.py        # FastAPI app + CORS + router hệ thống
    crypto/        # crypto engine (Phase 3)
      canonical.py # SIGNED_FIELDS + canonical JSON bytes
      engine.py    # SHA-256, HMAC-SHA256, verify dùng compare_digest
    transactions/  # domain giao dịch (Phase 2 + 3)
      schemas.py   # Pydantic: validate input, lọc output, TransactionVerification
      repository.py # SQL: insert (+ processed_nonces) / get / get_raw / list / update_status
      service.py   # id/nonce/timestamp, ký khi tạo, verify khi đọc
      router.py    # POST/GET /api/transactions, GET /api/transactions/{id}/verify
    attacks/       # domain giả lập tấn công (Phase 4)
      schemas.py   # TamperAttack*, ReplayAttack*, SecurityEvent*, SecurityEventDetail
      repository.py # security_events + is_already_processed(id, nonce) + get_event(id)
      service.py   # tamper() / replay() / list_events() / get_event(), tính lại hash/HMAC, ghi event
      router.py    # POST /api/attacks/tamper, /replay; GET /api/attacks/events[/{event_id}]
  tests/           # pytest, DB trỏ vào thư mục tạm qua tests/conftest.py
    test_integration.py # Phase 6: full API flow, restart persistence, OpenAPI, CORS, schema backfill
frontend/
  src/
    App.tsx        # shell + hash routing
    lib/api.ts     # client fetch có kiểu, ném ApiError (kèm payload cho báo cáo 409)
    lib/reports.ts # chuẩn hoá báo cáo backend (tamper/replay/verify) cho UI
    hooks/         # useBackendHealth, useTransactions, useSecurityEvents
    pages/         # một page cho mỗi màn hình F01/F02/F04/F05/F06
    components/    # UI dùng lại: Sidebar, StatCard, AttackFlow, VerificationReport, CompareDigest, StatusChip
docs/
  ARCHITECTURE.md
  DEMO_SCRIPT.md   # khung thuyết trình + demo bổ trợ + lệnh API trực tiếp
```

Quy ước lớp UI: `pages/` sở hữu state của màn hình, `components/` chỉ trình bày và nhận
props. Không component nào gọi `fetch` trực tiếp — mọi lời gọi đi qua `lib/api.ts`.

## 4. Quyết định kiến trúc (ADR rút gọn)

### ADR-001 – Dùng `sqlite3` thuần thay vì ORM

- **Bối cảnh:** dự án giáo dục, cần thấy rõ dữ liệu được lưu và đọc như thế nào.
- **Quyết định:** dùng `sqlite3` của standard library, một connection cho mỗi unit of work.
- **Hệ quả:** ít dependency, dễ đọc; phải tự viết SQL và tự quản lý transaction. Toàn bộ SQL của
  domain giao dịch nằm trong `app/transactions/repository.py` (Phase 2).

### ADR-002 – HMAC key không rời backend, sinh ở runtime

- **Bối cảnh:** yêu cầu bảo mật số 1 của đặc tả.
- **Quyết định:** key đọc từ `PSL_HMAC_SECRET` (`Settings.hmac_secret`, `repr=False`); nếu chưa
  cấu hình thì sinh ngẫu nhiên 32 byte một lần khi khởi động và ghi cảnh báo rằng chế độ này chỉ
  dùng cho demo (đã hiện thực ở Phase 3).
- **Hệ quả:** restart backend có thể làm chữ ký cũ không còn verify được; tài liệu phải nêu rõ và
  hướng dẫn đặt `PSL_HMAC_SECRET` cố định khi muốn dữ liệu tồn tại lâu dài.

### ADR-003 – Vite proxy `/api` thay vì CORS rộng

- **Quyết định:** dev server proxy `/api` → `127.0.0.1:8000`; backend chỉ cho phép origin
  `localhost:5173` / `127.0.0.1:5173`.
- **Hệ quả:** không cần `allow_origins=["*"]`; môi trường khác phải khai báo `PSL_CORS_ORIGINS`.

### ADR-004 – Test cô lập dữ liệu bằng biến môi trường

- **Quyết định:** `backend/tests/conftest.py` đặt `PSL_DATABASE_PATH` vào thư mục tạm **trước khi**
  import package app, nhờ vậy `Settings` (frozen dataclass) không cần bị patch.
- **Hệ quả:** test không bao giờ ghi vào `backend/data/payment_lab.db`.

### ADR-005 – Hash routing thay vì React Router

- **Bối cảnh:** ứng dụng có đúng 5 màn hình cố định, cần deep link và giữ trạng thái khi tải lại.
- **Quyết định:** hook `useHashRoute()` đọc `location.hash`, lắng nghe `hashchange`.
- **Hệ quả:** không thêm dependency; đổi màn hình không remount toàn bộ shell. Khi cần nested
  route hoặc lazy loading theo route thì nên chuyển sang router thật.

### ADR-006 – Dữ liệu mẫu tách riêng và được dán nhãn

- **Bối cảnh:** Phase 1 cần giao diện hoàn chỉnh trước khi có backend của Phase 2–5, nhưng đặc tả
  cấm hiển thị hash/chữ ký giả như thể là kết quả xác thực thật.
- **Quyết định:** toàn bộ dữ liệu mẫu nằm trong `src/data/placeholders.ts`, mỗi màn hình dùng nó
  đều render `DemoDataNotice` nói rõ đây là dữ liệu minh hoạ.
- **Hệ quả:** khi Phase 2–5 xong, chỉ cần thay nguồn dữ liệu và xoá notice; không có logic bảo mật
  nào nằm trong frontend để phải gỡ.

### ADR-007 – Server sở hữu id, nonce, timestamp và trạng thái

- **Bối cảnh:** nếu client được gửi `hash`, `signature`, `security_status` hay `nonce` thì toàn bộ
  mô hình đe doạ của lab mất ý nghĩa — kẻ tấn công chỉ cần tự khai báo “đã verify”.
- **Quyết định:** `TransactionCreate` đặt `extra="forbid"`; chỉ `sender`, `receiver`, `amount`,
  `description` được chấp nhận. `id` (`TX-<năm>-<8 hex>`), `nonce` (32 hex), `created_at` (UTC) và
  hai trạng thái do backend sinh. Bản ghi mới là `pending/pending`; Phase 3 mới chuyển sang
  `verified/accepted` sau khi ký và xác thực thật.
- **Hệ quả:** request chứa field lạ trả `422` thay vì bị bỏ qua im lặng. `TransactionRead` không
  trả `nonce`, `signature`, `payload_hash`; nonce vẫn được lưu để Phase 4 chống replay.

### ADR-008 – Schema v2 và cột crypto để trống

- **Bối cảnh:** Phase 3 cần lưu SHA-256 và HMAC nhưng chưa tồn tại; thêm cột sau sẽ phải viết cơ
  chế migration.
- **Quyết định:** bảng `transactions` tạo ngay từ Phase 2 với `payload_hash`/`signature` nullable,
  `nonce UNIQUE`; `init_db()` dùng `CREATE TABLE IF NOT EXISTS` nên DB v1 tự nâng cấp khi khởi động.
  Amount có CHECK `1..100_000_000`, status có CHECK theo đúng tập giá trị.
- **Hệ quả:** Phase 3 chỉ ghi hai cột khi tạo giao dịch, không đổi cấu trúc. Dữ liệu cũ (nếu có)
  vẫn đọc được vì cột mới cho phép NULL; khi verify bản ghi cũ chưa ký, backend trả `verified=false`
  kèm giải thích thay vì tự ký bù.

### ADR-009 – Field được ký và canonical JSON

- **Bối cảnh:** hash và HMAC phải ổn định, không phụ thuộc thứ tự ghép chuỗi hay encoding, và không
  được ký lên chính artefacts đầu ra.
- **Quyết định:** `SIGNED_FIELDS = (id, sender, receiver, amount, description, nonce, created_at)`;
  serialize bằng `json.dumps(sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")`.
  `payload_hash = SHA-256(canonical_bytes)`, `signature = HMAC-SHA256(key, canonical_bytes)`.
  Tạo giao dịch sẽ tự verify chữ ký trước khi ghi `verified/accepted`.
- **Hệ quả:** sửa bất kỳ field nào trong 7 field trên sẽ làm cả hash lẫn chữ ký lệch; thay đổi
  status/hash/signature không ảnh hưởng payload được ký (nhưng sửa cột hash/signature lưu trữ thì
  verification vẫn phát hiện). `GET /api/transactions/{id}/verify` là điểm vào duy nhất cho UI
  Security Center, trả cả hash gốc, hash tính lại, chữ ký gốc, cờ so khớp và giải thích tiếng Việt.

### ADR-010 – Mô phỏng tấn công không sửa bản ghi gốc

- **Bối cảnh:** cần giả lập sửa dữ liệu trên đường truyền (giữ chữ ký gốc) và gửi lại bản tin cũ,
  đồng thời lưu vết để Dashboard/Security Center hiển thị ở Phase 5.
- **Quyết định:** thêm schema v3 với `processed_nonces` (đăng ký atomic cùng lúc insert giao dịch,
  có backfill cho giao dịch cũ) và `security_events` (id, kind, transaction_id, title, detail,
  outcome, report_json, created_at). Tampering tạo bản sao candidate từ row gốc + override của
  client, tính lại SHA-256/HMAC-SHA256 trên candidate, so với hash/chữ ký gốc bằng
  `compare_digest`; response trả đầy đủ original/modified/hash/chữ ký/kết luận. Replay kiểm tra
  `transaction_id` + `nonce` trong `processed_nonces` (và fallback row đã lưu cho dữ liệu cũ),
  luôn trả `409` dù chữ ký hợp lệ. Cả hai ghi một dòng `security_events`; trạng thái giao dịch mục
  tiêu đổi thành `tampered/rejected` hoặc `replayed/rejected` nhưng các field đã ký, hash, chữ ký
  và nonce trong DB giữ nguyên.
- **Hệ quả:** không bao giờ ghi đè dữ liệu gốc đã ký — verify giao dịch gốc vẫn PASS về mặt mật mã
  sau khi bị tấn công; bản ghi tấn công là rejected kèm event để giải thích. UI Attack Simulator
  được nối API ở Phase 5.

### ADR-011 – Báo cáo lưu vết đọc lại được, UI chỉ hiển thị

- **Bối cảnh:** Phase 5 cần Security Center hiển thị lại đúng báo cáo PASS/FAIL, dữ liệu gốc/bị sửa,
  hash và HMAC sau khi người dùng tải lại trang hoặc điều hướng khỏi Attack Simulator. Response của
  `POST /api/attacks/*` không còn trong bộ nhớ trình duyệt sau reload.
- **Quyết định:** thêm `GET /api/attacks/events/{event_id}` trả summary của event kèm `report` đã
  parse từ cột `report_json` có sẵn từ Phase 4 (không đổi schema). `SecurityCenterPage` tải danh
  sách event rồi tải báo cáo của event đang chọn; tab thứ hai gọi
  `GET /api/transactions/{id}/verify` cho giao dịch gốc. Mọi response được chuẩn hoá trong
  `lib/reports.ts` thành một kiểu `VerificationReportData` dùng chung cho
  `VerificationReport` ở Attack Simulator, Security Center và Transaction Monitor.
- **Hệ quả:** không có giá trị hash/HMAC/PASS/FAIL nào do frontend tự tính; `POST /api/attacks/replay`
  trả `409` nhưng body vẫn là báo cáo đầy đủ nên `api.attacks.replay()` coi đúng `409` đó là kết
  quả thành công của mô phỏng. Dữ liệu mẫu Phase 1 (`placeholders.ts`, `DemoDataNotice`) đã bị xoá.

### ADR-012 – Kiểm thử tích hợp HTTP + kịch bản demo có thể lặp lại

- **Bối cảnh:** Phase 6 cần chứng minh các tiêu chí nghiệm thu (tạo giao dịch, hash/HMAC đúng,
  PASS/FAIL, replay bị từ chối, sự kiện hiển thị, dữ liệu còn sau reload/restart, FE/BE khớp nhau)
  thay vì chỉ test từng đơn vị rời rạc.
- **Quyết định:** thêm `backend/tests/test_integration.py` dùng `TestClient` chạy một kịch bản xuyên
  suốt mọi endpoint, tự tính lại SHA-256/HMAC từ row SQLite để đối chiếu, mở lại app lifespan lần
  hai để kiểm tra persistence sau restart, kiểm tra OpenAPI có đủ route, CORS chỉ cho origin cấu
  hình, `init_db()` backfill `processed_nonces` cho dữ liệu cũ, và quét toàn bộ response để chắc
  chắn secret không rò rỉ. Bổ sung unit test cho `frontend/src/lib/reports.ts` và test Security
  Center tải báo cáo replay kèm giao dịch gốc. Khung thuyết trình, demo bổ trợ + lệnh `curl` nằm ở
  `docs/DEMO_SCRIPT.md`, README liệt kê hạn chế đã biết.
- **Hệ quả:** test backend chạy hoàn toàn trong bộ nhớ/thư mục tạm, không cần dựng server thật;
  hành vi tích hợp FE ↔ BE và hợp đồng response được khóa bằng test hồi quy. Khi thêm endpoint mới
  phải cập nhật cả test OpenAPI trong `test_integration.py` lẫn `frontend/src/lib/api.ts`.

## 5. Bảo mật – checklist áp dụng cho các phase sau

- [x] `hmac.compare_digest()` cho mọi so sánh chữ ký (và cả hash lưu trữ với hash tính lại).
- [x] Serialize giao dịch theo thứ tự field cố định (canonical JSON: sort key, không khoảng trắng).
- [x] Lưu nonce/transaction id đã xử lý để chặn replay; trả `409` khi trùng (`processed_nonces`,
  đăng ký atomic khi tạo giao dịch, đối chiếu theo cả id lẫn nonce).
- [x] Không trả secret key, không log secret key (`repr=False`, test chống leak response kể cả
  `/openapi.json`).
- [x] Mọi response verify đều kèm `original_*` vs `recomputed_*` do backend tính.
- [x] Giới hạn độ dài input và kiểm tra kiểu dữ liệu (amount nguyên `1..100.000.000`,
  sender ≠ receiver, description ≤ 120, từ chối field lạ).

## 6. Trạng thái

Phase 0 hoàn thành: scaffold FE/BE, SQLite khởi tạo, `/api/health` được frontend gọi thành công,
test hai phía chạy được.

Phase 1 hoàn thành: shell có sidebar + hash routing, 5 màn hình (Dashboard, Payment Simulator,
Attack Simulator, Security Center, Transaction Monitor) dùng dữ liệu mẫu có dán nhãn, 22 test
frontend phủ navigation, format, status chip và validate form thanh toán.

Phase 2 hoàn thành: schema SQLite v2 với bảng `transactions`, API tạo/liệt kê/đọc giao dịch,
validate backend chặt (từ chối mọi field xác thực do client gửi), Payment Simulator ghi thật vào
DB và Transaction Monitor đọc từ API — dữ liệu còn sau khi reload. Giao dịch mới ở trạng thái
`pending/pending` cho tới Phase 3. Backend 31 test, frontend 31 test.

Phase 3 hoàn thành: crypto engine (`app/crypto`) với canonical JSON, SHA-256, HMAC-SHA256, verify
dùng `hmac.compare_digest()`; khoá HMAC lấy từ `PSL_HMAC_SECRET` (hoặc sinh tạm + cảnh báo);
tạo giao dịch sẽ ký và tự verify trước khi lưu `verified/accepted`; thêm endpoint
`GET /api/transactions/{id}/verify` trả hash gốc/tính lại, chữ ký, cờ khớp và giải thích; bản ghi
cũ chưa ký bị báo `verified=false`. Backend 62 test (31 cũ + 16 crypto + 15 verification),
frontend 31 test vẫn xanh.

Phase 4 hoàn thành: schema v3 thêm `processed_nonces` + `security_events`;
`POST /api/attacks/tamper` mô phỏng sửa field giữ chữ ký gốc và trả báo cáo PASS/FAIL;
`POST /api/attacks/replay` luôn từ chối `409` dù chữ ký hợp lệ (chống replay theo id + nonce);
`GET /api/attacks/events` liệt kê sự kiện. Backend 102 test (62 cũ + 40 mới cho attacks; giảm 1
case id trong test verification do FK bảo vệ id), frontend 31 test vẫn xanh.

Phase 5 hoàn thành: thêm `GET /api/attacks/events/{event_id}` trả báo cáo đầy đủ đã lưu; xoá dữ
liệu mẫu Phase 1. Attack Simulator nối API thật, hiển thị luồng `Sender → Channel → Attacker →
Receiver` có animation (tôn trọng `prefers-reduced-motion`), gửi field đã sửa và hiển thị
PASS/FAIL, dữ liệu gốc/bị sửa, SHA-256, HMAC-SHA256, giải thích từ backend. Security Center xem
lại báo cáo sự kiện đã lưu hoặc xác thực trực tiếp giao dịch gốc qua `/verify`. Transaction
Monitor có lọc theo trạng thái bảo mật và panel chi tiết kiểm tra toàn vẹn. Dashboard đọc số liệu,
biểu đồ 6 ngày và sự kiện gần đây từ backend. Backend 106 test (thêm 4 test event detail),
frontend 47 test (thêm 16 test cho API attacks/verify, Attack Simulator, Security Center,
Dashboard và Transaction Monitor), `tsc -b` và `oxlint` sạch.

Phase 6 hoàn thành: thêm `backend/tests/test_integration.py` (6 test) phủ trọn kịch bản nghiệm thu
qua mọi API endpoint, persistence qua restart, OpenAPI, CORS, backfill `processed_nonces` và bản ghi
legacy chưa ký; thêm 7 unit test cho `frontend/src/lib/reports.ts` và 1 test Security Center cho báo
cáo replay (tải kèm giao dịch gốc). Thêm `docs/DEMO_SCRIPT.md` (khung thuyết trình + demo bổ trợ +
lệnh `curl`), cập
nhật README (hướng dẫn demo, kiểm thử, hạn chế đã biết) và ADR-012. Backend 112 test, frontend 55
test / 11 file; `tsc -b`, `oxlint`, `npm run build` đều chạy thành công (chỉ còn cảnh báo kích thước
chunk của Vite). Đã smoke-test thủ công qua Vite proxy (`/api` → uvicorn với DB tạm): health, tạo
giao dịch, verify PASS, tamper FAIL, replay `409` và events = 2 đều hoạt động đúng.
