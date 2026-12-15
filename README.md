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

## Kiểm thử

```bash
# Backend
cd backend
python -m pytest

# Frontend
cd frontend
npx vitest run
npx tsc -b
npm run lint
```

## Cấu hình

| Biến môi trường | Mặc định | Mô tả |
| --- | --- | --- |
| `PSL_DATABASE_PATH` | `backend/data/payment_lab.db` | Đường dẫn file SQLite |
| `PSL_CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Origin được phép gọi API |
| `VITE_API_BASE_URL` | `/api` | Tiền tố API mà frontend sử dụng |

## Cấu trúc dự án

```
backend/
  app/
    config.py        # cấu hình từ biến môi trường
    db.py            # kết nối + khởi tạo SQLite
    main.py          # FastAPI app, CORS, /api/health
  tests/
  pytest.ini
frontend/
  src/
    App.tsx                # shell: sidebar + vùng nội dung
    lib/
      api.ts               # client API có kiểu dữ liệu
      navigation.ts        # hash routing (#/dashboard, #/payment, ...)
      format.ts            # định dạng tiền tệ, thời gian, digest
    hooks/
      useBackendHealth.ts  # trạng thái kết nối backend
    components/
      layout/Sidebar.tsx   # điều hướng + trạng thái backend
      AttackFlow.tsx       # Sender → Channel → Attacker → Receiver
      StatusChip.tsx       # trạng thái bảo mật / xử lý
      StatCard.tsx, PageHeader.tsx, DemoDataNotice.tsx
    pages/
      DashboardPage.tsx        # F01
      PaymentPage.tsx          # F02
      AttackPage.tsx           # F04
      SecurityCenterPage.tsx   # F05
      TransactionsPage.tsx     # F06
    data/placeholders.ts   # dữ liệu mẫu Phase 1 (sẽ bỏ dần)
    test/setup.ts          # cleanup + polyfill ResizeObserver cho jsdom
docs/
  ARCHITECTURE.md
PROJECT_PLAN.md      # đặc tả và kế hoạch triển khai
```

## Trạng thái triển khai

| Phase | Nội dung | Trạng thái |
| --- | --- | --- |
| 0 | Foundation: scaffold, SQLite, kết nối FE ↔ BE | ✅ hoàn thành |
| 1 | UI/UX: layout, sidebar, dashboard, payment, attack, security center, monitor | ✅ hoàn thành (dữ liệu mẫu) |
| 2 | Payment engine: model, tạo/lưu/truy vấn giao dịch | ⬜ chưa bắt đầu |
| 3 | Crypto engine: SHA-256, HMAC-SHA256, verify | ⬜ chưa bắt đầu |
| 4 | Attack simulation: tampering, replay | ⬜ chưa bắt đầu |
| 5 | Visualization: luồng giao dịch, PASS/FAIL, animation | ⬜ chưa bắt đầu |
| 6 | Testing & finalization | ⬜ chưa bắt đầu |

Chi tiết đặc tả: [`PROJECT_PLAN.md`](./PROJECT_PLAN.md). Quyết định kiến trúc: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).
