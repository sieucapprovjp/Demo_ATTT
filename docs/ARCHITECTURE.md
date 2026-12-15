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
    config.py      # Settings bất biến, đọc từ env (PSL_*)
    db.py          # connect() / session() / init_db() / healthcheck()
    main.py        # FastAPI app + CORS + router hệ thống
  tests/           # pytest, DB trỏ vào thư mục tạm qua tests/conftest.py
frontend/
  src/
    App.tsx        # shell + hash routing
    lib/api.ts     # client fetch có kiểu, ném ApiError
    pages/         # một page cho mỗi màn hình F01/F02/F04/F05/F06
    components/    # UI dùng lại: Sidebar, StatCard, AttackFlow, StatusChip
    data/          # placeholders.ts - dữ liệu mẫu Phase 1
docs/
  ARCHITECTURE.md
```

Quy ước lớp UI: `pages/` sở hữu state của màn hình, `components/` chỉ trình bày và nhận
props. Không component nào gọi `fetch` trực tiếp — mọi lời gọi đi qua `lib/api.ts`.

## 4. Quyết định kiến trúc (ADR rút gọn)

### ADR-001 – Dùng `sqlite3` thuần thay vì ORM

- **Bối cảnh:** dự án giáo dục, cần thấy rõ dữ liệu được lưu và đọc như thế nào.
- **Quyết định:** dùng `sqlite3` của standard library, một connection cho mỗi unit of work.
- **Hệ quả:** ít dependency, dễ đọc; phải tự viết SQL và tự quản lý transaction. Khi schema lớn lên
  (Phase 2) sẽ gom toàn bộ SQL vào một module repository duy nhất.

### ADR-002 – HMAC key không rời backend, sinh ở runtime

- **Bối cảnh:** yêu cầu bảo mật số 1 của đặc tả.
- **Quyết định:** key đọc từ env var; nếu chưa cấu hình thì sinh ngẫu nhiên một lần khi khởi động
  (Phase 3) và ghi cảnh báo rằng chế độ này chỉ dùng cho demo.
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

## 5. Bảo mật – checklist áp dụng cho các phase sau

- [ ] `hmac.compare_digest()` cho mọi so sánh chữ ký.
- [ ] Serialize giao dịch theo thứ tự field cố định (canonical JSON: sort key, không khoảng trắng).
- [ ] Lưu nonce/transaction id đã xử lý để chặn replay; trả `409` khi trùng.
- [ ] Không trả secret key, không log secret key.
- [ ] Mọi response verify đều kèm `expected` vs `actual` do backend tính.
- [ ] Giới hạn độ dài input và kiểm tra kiểu dữ liệu (amount > 0, sender ≠ receiver).

## 6. Trạng thái

Phase 0 hoàn thành: scaffold FE/BE, SQLite khởi tạo, `/api/health` được frontend gọi thành công,
test hai phía chạy được.

Phase 1 hoàn thành: shell có sidebar + hash routing, 5 màn hình (Dashboard, Payment Simulator,
Attack Simulator, Security Center, Transaction Monitor) dùng dữ liệu mẫu có dán nhãn, 22 test
frontend phủ navigation, format, status chip và validate form thanh toán.
