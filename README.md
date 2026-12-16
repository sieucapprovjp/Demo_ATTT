# Payment Security Lab

Ứng dụng web giáo dục mô phỏng **cơ chế an toàn thông tin trong thanh toán điện tử**: tạo giao dịch
hư cấu, băm SHA-256, ký HMAC-SHA256, giả lập tấn công (sửa đổi dữ liệu, replay) và quan sát kết quả
kiểm tra toàn vẹn trên dashboard.

> ⚠️ **Chỉ phục vụ học tập.** Không có kết nối ngân hàng thật, không lưu thông tin thẻ hay dữ liệu
> tài chính cá nhân, không dùng cho môi trường production.

## Yêu cầu môi trường

| Thành phần | Phiên bản |
| --- | --- |
| Python | 3.12+ (đã kiểm thử với 3.13) |
| Node.js | 20.19+ / 22.12+ (đã kiểm thử với 26) |
| npm | 10+ |

## Cài đặt

```bash
# 1. Backend
python -m venv .venv
.venv\Scripts\activate            # Windows
# source .venv/bin/activate       # macOS / Linux
pip install -r backend/requirements.txt

# 2. Frontend
cd frontend
npm install
```

## Chạy ứng dụng

Mở hai terminal.

**Terminal 1 – Backend** (mặc định `http://127.0.0.1:8000`):

```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

**Terminal 2 – Frontend** (mặc định `http://localhost:5173`):

```bash
cd frontend
npm run dev
```

Vite proxy `/api` sang backend, nên trình duyệt chỉ làm việc với một origin. Có thể mở
`http://127.0.0.1:8000/api/health` hoặc `http://127.0.0.1:8000/docs` để kiểm tra API trực tiếp.

## API hiện có

| Method | Đường dẫn | Mô tả |
| --- | --- | --- |
| `GET` | `/api/health` | Trạng thái ứng dụng và SQLite |
| `POST` | `/api/transactions` | Tạo giao dịch hư cấu: băm SHA-256, ký HMAC-SHA256, xác thực rồi lưu (`201`) |
| `GET` | `/api/transactions?limit=50&offset=0` | Danh sách giao dịch, mới nhất trước |
| `GET` | `/api/transactions/{id}` | Chi tiết một giao dịch (`404` nếu không có) |
| `GET` | `/api/transactions/{id}/verify` | Tính lại hash, xác thực HMAC và trả kết quả PASS/FAIL (`404` nếu không có) |
| `POST` | `/api/attacks/tamper` | Giả lập sửa field nhưng giữ chữ ký gốc, trả báo cáo PASS/FAIL và ghi security event |
| `POST` | `/api/attacks/replay` | Giả lập gửi lại giao dịch đã xử lý — luôn bị từ chối với `409` và ghi security event |
| `GET` | `/api/attacks/events?limit=50&offset=0` | Danh sách security event, mới nhất trước |
| `GET` | `/api/attacks/events/{event_id}` | Chi tiết một sự kiện kèm báo cáo đầy đủ đã lưu (`404` nếu không có) |

`POST /api/transactions` chỉ chấp nhận bốn trường nghiệp vụ:

```json
{
  "sender": "Nguyễn An",
  "receiver": "Trần Bình",
  "amount": 250000,
  "description": "Học phí lớp an toàn thông tin"
}
```

Backend tự sinh `id`, `nonce`, `created_at`, hash SHA-256 và chữ ký HMAC-SHA256 trên
canonical JSON của giao dịch, tự xác thực chữ ký rồi mới lưu với trạng thái
`verified/accepted`. Gửi thêm `hash`, `signature`, `security_status`… sẽ bị từ chối với `422`
(`extra="forbid"`). Khoá HMAC chỉ nằm ở backend, không bao giờ trả về response.

`GET /api/transactions/{id}/verify` trả về `original_hash`, `recomputed_hash`,
`original_signature`, `hash_matches`, `signature_valid`, `verified`, `canonical_payload` và
`explanation`. Bản ghi cũ chưa ký (từ Phase 2) được báo `verified=false` chứ không giả là hợp lệ.

### Giả lập tấn công (Phase 4)

**Tampering** — gửi `transaction_id` kèm các field muốn sửa (`sender`, `receiver`, `amount`,
`description`); client không được gửi `hash`/`signature`/status:

```json
{
  "transaction_id": "TX-2026-ABCD1234",
  "amount": 999999,
  "receiver": "Tài Khoản Lạ"
}
```

Backend tạo bản sao đã sửa nhưng **giữ nguyên chữ ký gốc**, tính lại SHA-256 và HMAC-SHA256
trên dữ liệu mới, trả `original_data`, `modified_data`, `fields`, `original_hash`,
`recomputed_hash`, `original_signature`, `expected_signature`, `hash_matches`,
`signature_valid`, `verified`, `outcome` (`pass`/`fail`) và `explanation`. Giao dịch bị phát hiện
sửa đổi được đánh dấu `tampered/rejected`; các field đã ký và hash/chữ ký gốc trong DB không bị
thay đổi. Nếu gửi lại đúng dữ liệu gốc thì kết quả là `pass`.

**Replay** — gửi `{"transaction_id": "..."}`. Chữ ký/hash vẫn hợp lệ nhưng `id`/`nonce` đã nằm
trong bảng `processed_nonces` (đăng ký atomic khi tạo giao dịch) nên backend trả `409` kèm báo
cáo (`signature_valid=true`, `security_status="replayed"`, `transaction_status="rejected"`).
Giao dịch mục tiêu được đánh dấu `replayed/rejected`; không có bản ghi mới được thêm.

Mọi lần thử tấn công đều được ghi vào `security_events` (kèm `report_json` để đối chiếu) và đọc
qua `GET /api/attacks/events`. Báo cáo chi tiết của từng sự kiện được đọc lại qua
`GET /api/attacks/events/{event_id}` để Security Center vẫn hiển thị đúng sau khi tải lại trang.

UI Phase 5 nối toàn bộ các màn hình với API thật (không còn dữ liệu mẫu):

- **Attack Simulator**: lưu đồ `Sender → Channel → Attacker → Receiver` có animation, gửi field đã
  sửa tới `POST /api/attacks/tamper` hoặc `POST /api/attacks/replay`, hiển thị PASS/FAIL, dữ liệu
  gốc/bị sửa, hash và HMAC do backend trả về.
- **Security Center**: xem lại báo cáo đã lưu trong `security_events` theo từng sự kiện, hoặc xác
  thực trực tiếp một giao dịch gốc qua `GET /api/transactions/{id}/verify`.
- **Transaction Monitor**: lọc theo trạng thái bảo mật và mở chi tiết kiểm tra toàn vẹn ngay trên
  bảng.
- **Dashboard**: số liệu tổng hợp, biểu đồ 6 ngày gần nhất và sự kiện bảo mật gần đây đọc từ
  backend.

## Kịch bản demo

Kịch bản thuyết trình từng bước (chuẩn bị, lời thoại, câu hỏi thường gặp và lệnh `curl` demo API)
nằm trong [`docs/DEMO_SCRIPT.md`](./docs/DEMO_SCRIPT.md).

Tóm tắt nhanh các bước demo:

1. Tạo 2 giao dịch hư cấu trong **Payment Simulator**.
2. Xem **Transaction Monitor**, mở chi tiết để thấy PASS và hash/HMAC backend tính; tải lại trang để
   thấy dữ liệu vẫn còn.
3. Chạy **Transaction Tampering** (sửa `amount`/`receiver`) → FAIL do hash và HMAC không còn khớp.
4. Chạy **Replay Attack** → bị từ chối `409` dù chữ ký vẫn hợp lệ (id/nonce đã xử lý).
5. Mở **Security Center** xem lại báo cáo đã lưu và xác thực giao dịch gốc → PASS.
6. Quay lại **Dashboard** xem số liệu và sự kiện bảo mật cập nhật.

> 💡 Đặt `PSL_HMAC_SECRET` cố định trước khi chạy demo nếu muốn chữ ký vẫn xác thực được sau khi
> restart backend (xem mục [Cấu hình](#cấu-hình)).

## Kiểm thử

```bash
# Backend (112 test, gồm integration flow qua toàn bộ API)
cd backend
python -m pytest

# Frontend (55 test / 11 file) + type-check, lint, build
cd frontend
npx vitest run
npx tsc -b
npm run lint
npm run build
```

Backend test dùng SQLite trong thư mục tạm (không đụng DB thật). `backend/tests/test_integration.py`
chạy một kịch bản end-to-end qua mọi endpoint (tạo → xác thực → tamper → replay → security events →
đọc lại báo cáo), kiểm tra dữ liệu còn sau khi khởi động lại app, danh sách route trong OpenAPI, CORS
và backfill `processed_nonces` cho schema cũ. Frontend test phủ API client, chuẩn hoá báo cáo
(`lib/reports.ts`), các màn hình và trạng thái lỗi/rỗng.

## Hạn chế đã biết

- Ứng dụng chỉ phục vụ học tập/demo, không có đăng nhập, phân quyền hay multi-user; không dùng cho
  production.
- Nếu không đặt `PSL_HMAC_SECRET`, khoá HMAC được sinh ngẫu nhiên mỗi lần khởi động nên chữ ký đã
  lưu sẽ không xác thực được sau restart. Đặt biến môi trường cố định khi cần giữ dữ liệu lâu dài.
- Dashboard và bộ lọc Transaction Monitor đọc tối đa 200/50 bản ghi gần nhất từ API phân trang; số
  liệu thành công/bị từ chối trên Dashboard được tính trên cửa sổ 200 bản ghi đó (cột "Tổng giao
  dịch" dùng `total` của backend).
- Security Center hiển thị tối đa 50 sự kiện gần nhất (giới hạn mặc định của `useSecurityEvents`).
- Bước build frontend có cảnh báo kích thước một chunk > 500 kB (không ảnh hưởng chức năng).
- Báo cáo verify trực tiếp qua `GET /api/transactions/{id}/verify` không tạo security event; chỉ các
  lần mô phỏng tấn công (tampering/replay) được ghi vào `security_events`.

## Cấu hình

| Biến môi trường | Mặc định | Mô tả |
| --- | --- | --- |
| `PSL_DATABASE_PATH` | `backend/data/payment_lab.db` | Đường dẫn file SQLite |
| `PSL_CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Origin được phép gọi API |
| `PSL_HMAC_SECRET` | (sinh ngẫu nhiên mỗi lần khởi động + cảnh báo) | Khoá HMAC-SHA256, chỉ ở backend. Đặt cố định để chữ ký còn xác thực được sau khi restart |
| `VITE_API_BASE_URL` | `/api` | Tiền tố API mà frontend sử dụng |

## Cấu trúc dự án

```
backend/
  app/
    config.py        # cấu hình từ biến môi trường (gồm PSL_HMAC_SECRET)
    db.py            # kết nối + schema SQLite (v3: transactions, processed_nonces, security_events)
    main.py          # FastAPI app, CORS, /api/health
    crypto/          # crypto engine (Phase 3)
      canonical.py   # serialize canonical JSON, chọn field được ký
      engine.py      # SHA-256, HMAC-SHA256, verify dùng compare_digest
    transactions/    # domain giao dịch (Phase 2 + 3)
      schemas.py     # Pydantic: validate input, lọc output, response verify
      repository.py  # SQLite: insert / đọc / liệt kê / cập nhật trạng thái
      service.py     # sinh id/nonce/timestamp, ký khi tạo, verify khi đọc
      router.py      # POST/GET /api/transactions, GET .../verify
    attacks/         # domain giả lập tấn công (Phase 4)
      schemas.py     # request/response tamper, replay, security event
      repository.py  # security_events, kiểm tra processed_nonces theo id + nonce
      service.py     # mô phỏng tampering/replay, tính lại hash/HMAC, ghi event
      router.py      # POST /api/attacks/tamper, /replay; GET /api/attacks/events[/{id}]
  tests/             # pytest: crypto, transactions, verification, attacks + test_integration.py
  pytest.ini
frontend/
  src/
    App.tsx                # shell: sidebar + vùng nội dung
    lib/
      api.ts               # client API có kiểu dữ liệu
      navigation.ts        # hash routing (#/dashboard, #/payment, ...)
      format.ts            # định dạng tiền tệ, thời gian, digest
      reports.ts           # chuẩn hoá báo cáo backend cho các màn hình
    hooks/
      useBackendHealth.ts  # trạng thái kết nối backend
      useTransactions.ts   # tải danh sách giao dịch từ API
      useSecurityEvents.ts # tải danh sách security event
    components/
      layout/Sidebar.tsx   # điều hướng + trạng thái backend
      AttackFlow.tsx       # Sender → Channel → Attacker → Receiver (animation)
      VerificationReport.tsx # PASS/FAIL, dữ liệu gốc/bị sửa, hash, HMAC, giải thích
      CompareDigest.tsx    # so sánh giá trị gốc vs backend tính lại
      StatusChip.tsx       # trạng thái bảo mật / xử lý
      StatCard.tsx, PageHeader.tsx
    pages/
      DashboardPage.tsx        # F01 – số liệu, biểu đồ, sự kiện từ API
      PaymentPage.tsx          # F02 – tạo giao dịch qua API
      AttackPage.tsx           # F04/F07 – tampering, replay, luồng giao dịch
      SecurityCenterPage.tsx   # F05 – báo cáo tấn công + xác thực giao dịch gốc
      TransactionsPage.tsx     # F06 – lọc, chi tiết và kiểm tra toàn vẹn
    test/setup.ts          # cleanup + polyfill ResizeObserver/getAnimations cho jsdom
docs/
  ARCHITECTURE.md      # kiến trúc, ADR, trạng thái từng phase
  DEMO_SCRIPT.md       # kịch bản demo thuyết trình từng bước
PROJECT_PLAN.md        # đặc tả và kế hoạch triển khai
```

## Trạng thái triển khai

| Phase | Nội dung | Trạng thái |
| --- | --- | --- |
| 0 | Foundation: scaffold, SQLite, kết nối FE ↔ BE | ✅ hoàn thành |
| 1 | UI/UX: layout, sidebar, dashboard, payment, attack, security center, monitor | ✅ hoàn thành (dữ liệu mẫu) |
| 2 | Payment engine: model, tạo/lưu/truy vấn giao dịch | ✅ hoàn thành |
| 3 | Crypto engine: SHA-256, HMAC-SHA256, ký, verify, endpoint `/verify` | ✅ hoàn thành |
| 4 | Attack simulation: tampering, replay, security events | ✅ hoàn thành |
| 5 | Visualization: luồng giao dịch, PASS/FAIL, animation, giám sát giao dịch | ✅ hoàn thành |
| 6 | Testing & finalization: integration tests, demo script, README/ARCHITECTURE | ✅ hoàn thành |

Chi tiết đặc tả: [`PROJECT_PLAN.md`](./PROJECT_PLAN.md). Quyết định kiến trúc: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).
