# Kịch bản demo – Payment Security Lab

Tài liệu này là kịch bản thuyết trình từng bước cho buổi demo khoảng **5–7 phút**.
Mọi giao dịch đều là dữ liệu hư cấu; ứng dụng không kết nối ngân hàng hay lưu thông tin thẻ.

---

## 1. Chuẩn bị trước khi trình bày

### 1.1. Đặt khoá HMAC cố định

Nếu không đặt `PSL_HMAC_SECRET`, backend sinh khoá ngẫu nhiên mỗi lần khởi động và chữ ký cũ sẽ
không còn xác thực được sau khi restart. Với buổi demo chỉ chạy một lần thì vẫn ổn, nhưng nên đặt
cố định để dữ liệu tồn tại qua lần khởi động lại:

**PowerShell (Windows):**

```powershell
$env:PSL_HMAC_SECRET = "demo-only-secret-do-not-use-in-production"
```

**Bash (macOS / Linux):**

```bash
export PSL_HMAC_SECRET="demo-only-secret-do-not-use-in-production"
```

### 1.2. Xoá dữ liệu cũ để bắt đầu sạch

Dừng backend rồi xoá file SQLite (và các file WAL/SHM đi kèm):

```powershell
Remove-Item backend\data\payment_lab.db* -ErrorAction SilentlyContinue
```

```bash
rm -f backend/data/payment_lab.db*
```

### 1.3. Khởi động hai terminal

**Terminal 1 – Backend:**

```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

**Terminal 2 – Frontend:**

```bash
cd frontend
npm run dev
```

Mở `http://localhost:5173`. Kiểm tra sidebar hiển thị **Backend online** và **SQLite connected**.

### 1.4. Kiểm tra nhanh trước khi demo (tuỳ chọn)

```bash
cd backend && python -m pytest -q
cd frontend && npx vitest run && npx tsc -b && npm run lint
```

---

## 2. Kịch bản trình bày từng bước

### Bước 0 – Giới thiệu (khoảng 30 giây)

- Mở **Dashboard**. Giới thiệu mục tiêu: mô phỏng cách bảo vệ toàn vẹn và xác thực giao dịch điện tử
  bằng SHA-256, HMAC-SHA256, chống sửa đổi và chống replay.
- Nhấn mạnh nguyên tắc: **mọi quyết định bảo mật nằm ở backend**; frontend chỉ gửi dữ liệu nghiệp vụ
  và hiển thị kết quả. Khoá HMAC không bao giờ rời backend.

### Bước 1 – Tạo giao dịch hư cấu (khoảng 45 giây)

1. Mở **Payment Simulator**.
2. Nhập:
   - Người gửi: `Nguyễn An`
   - Người nhận: `Trần Bình`
   - Số tiền: `250000`
   - Mô tả: `Học phí lớp an toàn thông tin`
3. Chỉ vào panel **Xem trước payload**: chỉ có 4 trường nghiệp vụ, không có `hash`, `signature`,
   `security_status` hay `transaction_status`.
4. Bấm **Tạo giao dịch**. Giải thích: backend tự sinh `id`, `nonce`, `created_at`, băm SHA-256, ký
   HMAC-SHA256, tự xác thực rồi mới lưu với trạng thái `verified/accepted`.
5. Tạo thêm một giao dịch thứ hai (ví dụ `Lê Chi` → `Phạm Dũng`, `1500000`, `Đặt cọc`) để dùng cho
   kịch bản replay.

### Bước 2 – Transaction Monitor và kiểm tra toàn vẹn (khoảng 45 giây)

1. Mở **Transaction Monitor**. Hai giao dịch vừa tạo xuất hiện với trạng thái `VERIFIED` / `ACCEPTED`.
2. Bấm **Chi tiết** ở giao dịch thứ nhất:
   - Kết quả **PASS – Chữ ký HMAC-SHA256 hợp lệ**.
   - Hiển thị hash gốc vs hash tính lại, chữ ký gốc, canonical payload và giải thích từ backend.
3. Tải lại trang (`F5`): dữ liệu và trạng thái vẫn còn vì đã lưu trong SQLite.

### Bước 3 – Tampering (khoảng 1 phút 15 giây)

1. Mở **Attack Simulator**, chọn giao dịch thứ nhất (`Nguyễn An` → `Trần Bình`).
2. Ở tab **Transaction Tampering**, sửa:
   - Số tiền: `250000` → `999999`
   - Người nhận: `Trần Bình` → `Tài Khoản Lạ`
3. Quan sát lưu đồ `Sender → Channel → Attacker → Receiver`: node Attacker hiển thị rõ các field bị sửa.
4. Bấm **Gửi giao dịch bị sửa**:
   - Kết quả **FAIL – Dữ liệu đã bị thay đổi — chữ ký không còn khớp**.
   - So sánh dữ liệu gốc và dữ liệu bị sửa; hash tính lại khác hash gốc, HMAC tính lại khác chữ ký gốc.
   - Thông điệp chính: attacker sửa được dữ liệu trên đường truyền nhưng **không có khoá HMAC** nên
     không thể tạo chữ ký mới hợp lệ; chữ ký gốc vẫn bị giữ lại và lập tức lộ sai lệch.
   - Giao dịch bị đánh dấu `tampered/rejected`, nhưng các field đã ký và hash/chữ ký gốc trong DB
     không bị thay đổi.

### Bước 4 – Replay Attack (khoảng 45 giây)

1. Chọn giao dịch thứ hai trong **Attack Simulator**, chuyển sang tab **Replay Attack**.
2. Bấm **Gửi lại giao dịch**.
3. Kết quả **FAIL – Giao dịch replay bị từ chối (409)**:
   - Chữ ký HMAC-SHA256 và hash SHA-256 **vẫn hợp lệ** (bản tin không bị sửa).
   - Nhưng `transaction_id`/`nonce` đã nằm trong bảng `processed_nonces` (đăng ký atomic khi tạo
     giao dịch) nên backend trả `409` và từ chối.
   - Không có bản ghi giao dịch mới nào được thêm.
   - Thông điệp chính: xác thực toàn vẹn/nguồn gốc là chưa đủ — cần cả **chống replay** bằng định
     danh giao dịch và nonce dùng một lần.

### Bước 5 – Security Center (khoảng 45 giây)

1. Mở **Security Center** → tab **Báo cáo tấn công**.
2. Chọn sự kiện tampering và sự kiện replay vừa tạo: báo cáo đầy đủ (dữ liệu gốc/bị sửa, hash,
   HMAC, kết luận PASS/FAIL, giải thích) được đọc lại từ backend, nên **vẫn hiển thị đúng sau khi tải
   lại trang**.
3. Chuyển sang tab **Xác thực giao dịch gốc**, chọn giao dịch thứ nhất:
   - Kết quả **PASS** về mặt mật mã, dù trạng thái hiện tại là `tampered/rejected`.
   - Giải thích: bản ghi gốc đã ký không bị ghi đè; trạng thái `rejected` phản ánh việc phát hiện tấn
     công trên đường truyền, còn dữ liệu gốc vẫn toàn vẹn.

### Bước 6 – Dashboard và tổng kết (khoảng 30 giây)

1. Quay lại **Dashboard**: số liệu tổng giao dịch, thành công, bị từ chối, tấn công phát hiện, biểu
   đồ 6 ngày và danh sách sự kiện gần đây đã cập nhật từ backend.
2. Tổng kết:
   - SHA-256 phát hiện thay đổi dữ liệu; HMAC-SHA256 xác thực nguồn gốc bằng khoá bí mật chỉ ở backend.
   - `processed_nonces` chặn replay dù chữ ký hợp lệ.
   - Frontend không tự tính hash/HMAC hay tự đặt trạng thái; không nhận field xác thực từ client.
   - Đây là mô phỏng giáo dục, không phải hệ thống thanh toán production.

---

## 3. Gợi ý trả lời câu hỏi

| Câu hỏi | Trả lời ngắn |
| --- | --- |
| Vì sao sửa dữ liệu là bị phát hiện? | Hash và HMAC đều tính trên canonical JSON của 7 field đã ký (`id`, `sender`, `receiver`, `amount`, `description`, `nonce`, `created_at`). Sửa bất kỳ field nào sẽ đổi canonical payload → hash và HMAC tính lại khác giá trị gốc. |
| Attacker sửa luôn hash/chữ ký thì sao? | Chữ ký HMAC cần khoá bí mật chỉ nằm ở backend. Nếu sửa cột hash/chữ ký trong DB, bước verify vẫn tính lại và phát hiện sai lệch. |
| Vì sao replay bị chặn dù chữ ký đúng? | Backend kiểm tra `transaction_id` + `nonce` trong `processed_nonces`; bản ghi này được tạo atomic cùng giao dịch. Gửi lại luôn bị từ chối `409`. |
| Vì sao không gian lận từ DevTools? | `POST /api/transactions` và các request tấn công dùng `extra="forbid"`, từ chối field lạ (`hash`, `signature`, `status`, `nonce`…) với `422`. Mọi kết quả PASS/FAIL do backend tính. |
| Vì sao reload vẫn thấy dữ liệu? | Giao dịch, trạng thái, security event và báo cáo JSON (`report_json`) đều lưu trong SQLite; frontend đọc lại qua API. |
| Vì sao restart backend có thể làm chữ ký cũ không verify được? | Nếu không đặt `PSL_HMAC_SECRET`, backend sinh khoá ngẫu nhiên mỗi lần chạy (chỉ dành cho demo nhanh). Đặt biến môi trường cố định để giữ chữ ký qua restart. |
| Có dùng cho production được không? | Không. Đây là lab giáo dục: SQLite cục bộ, không có xác thực người dùng, dữ liệu hư cấu; production cần quản lý khoá tập trung (KMS/HSM), TLS, authn/authz, audit log bền vững… |

---

## 4. Demo API trực tiếp (tuỳ chọn)

Dùng khi muốn chứng minh backend hoạt động độc lập với frontend (`curl` có sẵn trên Windows 10+,
macOS và Linux):

```bash
# 1. Tạo giao dịch (chỉ 4 trường nghiệp vụ)
curl -s -X POST http://127.0.0.1:8000/api/transactions \
  -H "Content-Type: application/json" \
  -d '{"sender":"Nguyễn An","receiver":"Trần Bình","amount":250000,"description":"Học phí lớp ATTT"}'

# 2. Xác thực giao dịch gốc (thay <ID> bằng id trả về ở bước 1)
curl -s http://127.0.0.1:8000/api/transactions/<ID>/verify

# 3. Tampering: sửa amount nhưng backend giữ chữ ký gốc -> outcome fail
curl -s -X POST http://127.0.0.1:8000/api/attacks/tamper \
  -H "Content-Type: application/json" \
  -d '{"transaction_id":"<ID>","amount":999999}'

# 4. Replay: luôn trả HTTP 409 kèm báo cáo đầy đủ
curl -i -X POST http://127.0.0.1:8000/api/attacks/replay \
  -H "Content-Type: application/json" \
  -d '{"transaction_id":"<ID>"}'

# 5. Danh sách sự kiện và chi tiết một sự kiện (thay <EVENT_ID>)
curl -s http://127.0.0.1:8000/api/attacks/events
curl -s http://127.0.0.1:8000/api/attacks/events/<EVENT_ID>

# 6. Gửi field xác thực giả từ client -> bị từ chối 422
curl -i -X POST http://127.0.0.1:8000/api/transactions \
  -H "Content-Type: application/json" \
  -d '{"sender":"Nguyễn An","receiver":"Trần Bình","amount":250000,"description":"Thử gian lận","security_status":"verified"}'
```

Tài liệu API tương tác: `http://127.0.0.1:8000/docs`.

---

## 5. Xử lý sự cố nhanh

| Hiện tượng | Cách xử lý |
| --- | --- |
| Sidebar báo backend offline | Kiểm tra terminal backend còn chạy, đúng cổng `8000`; mở `http://127.0.0.1:8000/api/health`. |
| Cổng 8000/5173 đang bận | Dừng tiến trình cũ hoặc đổi cổng; nếu đổi cổng backend phải sửa proxy trong `frontend/vite.config.ts`. |
| Verify giao dịch cũ báo FAIL sau khi restart | `PSL_HMAC_SECRET` chưa được đặt cố định nên backend sinh khoá mới. Xoá DB và tạo lại giao dịch, hoặc đặt khoá cố định trước khi chạy. |
| Muốn làm lại demo từ đầu | Dừng backend, xoá `backend/data/payment_lab.db*`, khởi động lại backend. |
| Frontend báo lỗi tải dữ liệu | Xem terminal backend và tab Console/Network của trình duyệt; thường do backend chưa chạy hoặc DB lỗi quyền ghi. |
