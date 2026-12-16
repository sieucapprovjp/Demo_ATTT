# Thuyết trình chính & demo bổ trợ – Payment Security Lab

Tài liệu này dùng cho buổi trình bày khoảng **8–10 phút**, trong đó:

- **Thuyết trình là trục chính:** giải thích vấn đề, cơ chế và kiến trúc.
- **Demo bổ trợ chỉ 2–3 phút:** chèn đúng một lần để chứng minh ba luận điểm: dữ liệu bị sửa thì
  bị phát hiện, chữ ký không thể giả khi không có khoá, và replay bị chặn dù chữ ký vẫn đúng.
- Demo **không phải** phần dẫn dắt. Không thao tác từng màn hình, không đọc nội dung UI, không biến
  buổi nói thành hướng dẫn sử dụng phần mềm.

Mọi giao dịch đều là dữ liệu hư cấu; ứng dụng không kết nối ngân hàng hay lưu thông tin thẻ.

---

## 1. Nguyên tắc khi trình bày

1. **Nói trước, thao tác sau.** Mỗi lần chuyển sang demo, nói rõ đang chứng minh điều gì trong
   1 câu, rồi mới bấm.
2. **Chỉ demo 3 thao tác chính:** tạo giao dịch → kiểm tra toàn vẹn → tampering/replay. Các màn
   hình còn lại chỉ mở nếu còn thời gian.
3. **Không sửa lỗi trên sân khấu.** Nếu app hoặc mạng có vấn đề, chuyển ngay sang ảnh chụp, video
   hoặc lệnh API dự phòng rồi tiếp tục bài nói.
4. **Mỗi demo gắn với một slide.** Demo xong quay lại nội dung thuyết trình, không tiếp tục bấm
   lung tung.
5. **Không mở terminal/DevTools trong lúc demo**, trừ khi khán giả yêu cầu xem API trực tiếp.

---

## 2. Dàn ý thuyết trình 8–10 phút

| Thời lượng | Nội dung chính | Demo / chuyển cảnh |
| --- | --- | --- |
| 0:00–1:00 | Mở đầu: mục tiêu mô phỏng toàn vẹn và xác thực giao dịch điện tử. | Mở Dashboard, chỉ trạng thái **Backend online**. |
| 1:00–3:00 | Vấn đề: dữ liệu trên đường truyền có thể bị sửa; chữ ký có thể bị dùng lại. | Không thao tác. |
| 3:00–5:30 | Giải pháp: canonical JSON, SHA-256 phát hiện sửa đổi, HMAC-SHA256 xác thực nguồn gốc, nonce chống replay. | Không thao tác; chuẩn bị chuyển sang demo. |
| 5:30–8:00 | **Demo bổ trợ 2–3 phút** (mục 3). | Payment Simulator → Transaction Monitor → Attack Simulator. |
| 8:00–9:00 | Kiến trúc: mọi quyết định bảo mật ở backend; frontend chỉ gửi 4 trường nghiệp vụ và hiển thị kết quả. | Có thể mở nhanh Security Center nếu còn giờ. |
| 9:00–10:00 | Kết luận: bài học, giới hạn của lab, hướng phát triển. | Quay lại slide kết luận. |

> Nếu chỉ có 5–6 phút: giữ phần mở đầu, giải pháp và **một** kịch bản tampering. Bỏ replay và
> Security Center; dùng lời để giải thích.

---

## 3. Demo bổ trợ 2–3 phút

**Chuẩn bị trước khi lên trình bày:** tạo sẵn một giao dịch trong **Payment Simulator** để dùng cho
kịch bản replay, mở sẵn Dashboard và thu nhỏ cửa sổ trình duyệt cho vừa màn hình.

> Có thể dùng cùng một giao dịch cho cả tampering và replay để tiết kiệm thời gian. Nếu muốn tách
> bạch, dùng giao dịch đã tạo sẵn cho replay.

### 3.1. Tạo giao dịch – khoảng 25 giây

1. Mở **Payment Simulator**.
2. Nhập nhanh:
   - Người gửi: `Nguyễn An`
   - Người nhận: `Trần Bình`
   - Số tiền: `250000`
   - Mô tả: `Học phí lớp an toàn thông tin`
3. Bấm **Tạo giao dịch**.

**Lời thoại gợi ý:**

> “Client chỉ gửi bốn trường nghiệp vụ. Backend tự sinh id, nonce, thời gian, băm SHA-256, ký
> HMAC-SHA256, tự kiểm tra chữ ký rồi mới lưu. Khoá bí mật không bao giờ rời backend.”

**Kết quả cần chỉ:** `VERIFIED / ACCEPTED`.

### 3.2. Kiểm tra toàn vẹn – khoảng 30 giây

1. Mở **Transaction Monitor**.
2. Bấm **Chi tiết** ở giao dịch vừa tạo.
3. Chỉ vào:
   - Kết quả **PASS – Chữ ký HMAC-SHA256 hợp lệ**.
   - Hash gốc và hash tính lại **MATCH**.
   - HMAC gốc **VALID**.

**Lời thoại gợi ý:**

> “Đây là bằng chứng cho phần vừa trình bày: backend tính lại hash và xác thực HMAC trên đúng dữ
> liệu đã lưu, frontend chỉ hiển thị kết quả.”

### 3.3. Tampering – khoảng 50 giây

1. Mở **Attack Simulator**, chọn giao dịch vừa tạo.
2. Ở tab **Transaction Tampering**, sửa số tiền `250000` → `999000`.
3. Bấm **Gửi giao dịch bị sửa**.

**Lời thoại gợi ý:**

> “Kẻ tấn công sửa được dữ liệu trên đường truyền nhưng không có khoá HMAC, nên không tạo được chữ
> ký mới. Chữ ký cũ bị giữ lại và lập tức lộ sai lệch.”

**Kết quả cần chỉ:** `FAIL`, hash **MISMATCH**, HMAC **MISMATCH**, trạng thái
`TAMPERED / REJECTED`.

### 3.4. Replay – khoảng 30 giây

1. Chuyển sang tab **Replay Attack**.
2. Chọn giao dịch đã chuẩn bị sẵn.
3. Bấm **Gửi lại giao dịch**.

**Lời thoại gợi ý:**

> “Bản tin không bị sửa nên chữ ký vẫn đúng. Nhưng id và nonce đã nằm trong danh sách đã xử lý,
> nên backend trả 409 và từ chối. Xác thực toàn vẹn là chưa đủ; còn phải chống replay.”

**Kết quả cần chỉ:** HTTP `409`, không có giao dịch mới.

### 3.5. Security Center – khoảng 15 giây (tuỳ chọn)

1. Mở **Security Center** → tab **Báo cáo tấn công**.
2. Chỉ vào sự kiện vừa tạo và nói:

> “Báo cáo đầy đủ được backend lưu trong SQLite, nên tải lại trang vẫn xem lại được. Đây là audit
> trail, không phải dữ liệu frontend tự dựng.”

### 3.6. Kết thúc demo

Quay lại slide đang trình bày. **Không** tiếp tục thao tác trên app.

---

## 4. Chuẩn bị trước buổi trình bày (khoảng 5 phút)

### 4.1. Đặt khoá HMAC cố định

Nếu không đặt `PSL_HMAC_SECRET`, backend sinh khoá ngẫu nhiên mỗi lần khởi động và chữ ký cũ sẽ
không xác thực được sau khi restart.

**PowerShell (Windows):**

```powershell
$env:PSL_HMAC_SECRET = "demo-only-secret-do-not-use-in-production"
```

**Bash (macOS / Linux):**

```bash
export PSL_HMAC_SECRET="demo-only-secret-do-not-use-in-production"
```

### 4.2. Xoá dữ liệu cũ để bắt đầu sạch

Dừng backend rồi xoá file SQLite (và các file WAL/SHM đi kèm):

```powershell
Remove-Item backend\data\payment_lab.db* -ErrorAction SilentlyContinue
```

```bash
rm -f backend/data/payment_lab.db*
```

### 4.3. Khởi động backend và frontend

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

### 4.4. Checklist trước khi bắt đầu

- [ ] Đã đặt `PSL_HMAC_SECRET` cố định.
- [ ] Database sạch, không còn giao dịch/sự kiện cũ.
- [ ] Backend và frontend đang chạy, sidebar báo online.
- [ ] Đã tạo sẵn một giao dịch cho kịch bản replay.
- [ ] Trình duyệt ở chế độ toàn màn hình, zoom khoảng 100–110%.
- [ ] Đã chuẩn bị ảnh chụp/video dự phòng cho 3 kết quả PASS, FAIL và 409.

---

## 5. Phương án dự phòng

| Tình huống | Cách xử lý |
| --- | --- |
| App không tải hoặc backend offline | Chuyển sang ảnh chụp 3 màn hình chính; tiếp tục giải thích bằng slide. Không khởi động lại server trước khán giả. |
| Demo tampering lỗi | Dùng ảnh báo cáo FAIL đã chuẩn bị, hoặc chạy lệnh `curl` ở mục 7. |
| Hết thời gian | Bỏ replay và Security Center; giữ tạo giao dịch + kiểm tra toàn vẹn + tampering. |
| Khán giả hỏi sâu về API | Mở `http://127.0.0.1:8000/docs` sau buổi nói, không chen vào giữa demo. |

---

## 6. Câu hỏi thường gặp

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

## 7. Phụ lục A – Demo API trực tiếp (chỉ dùng khi được hỏi)

`curl` có sẵn trên Windows 10+, macOS và Linux:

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

## 8. Phụ lục B – Xử lý sự cố nhanh

| Hiện tượng | Cách xử lý |
| --- | --- |
| Sidebar báo backend offline | Kiểm tra terminal backend còn chạy, đúng cổng `8000`; mở `http://127.0.0.1:8000/api/health`. |
| Cổng 8000/5173 đang bận | Dừng tiến trình cũ hoặc đổi cổng; nếu đổi cổng backend phải sửa proxy trong `frontend/vite.config.ts`. |
| Verify giao dịch cũ báo FAIL sau khi restart | `PSL_HMAC_SECRET` chưa được đặt cố định nên backend sinh khoá mới. Xoá DB và tạo lại giao dịch, hoặc đặt khoá cố định trước khi chạy. |
| Muốn làm lại demo từ đầu | Dừng backend, xoá `backend/data/payment_lab.db*`, khởi động lại backend. |
| Frontend báo lỗi tải dữ liệu | Xem terminal backend và tab Console/Network của trình duyệt; thường do backend chưa chạy hoặc DB lỗi quyền ghi. |
