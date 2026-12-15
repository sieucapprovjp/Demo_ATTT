# Demo_ATTT — An toàn thông tin trong thanh toán điện tử

Dự án học + demo các **cơ chế an toàn bảo mật** trong 4 mô hình thanh toán điện tử:
thẻ/EMV, ví điện tử & QR, chuyển khoản liên ngân hàng, và Open Banking/API.

Mỗi module là một script Python **chạy được**, gồm: giải thích lý thuyết ngắn →
demo cơ chế phòng vệ → **mô phỏng tấn công** → kết luận. Chỉ dùng thư viện chuẩn
(không cần cài thêm gì).

## Chạy

```bash
python run.py        # liệt kê module
python run.py 1      # chạy module 1
```

Hoặc chạy trực tiếp một module:

```bash
python -m demos.m01_integrity_auth
```

## Lộ trình

| # | Module | Nội dung | Mô hình |
|---|--------|----------|---------|
| 1 | `m01_integrity_auth` | Toàn vẹn & xác thực: hash vs MAC, HMAC, chống replay, chữ ký số | Nền tảng |
| 2 | `m02_card_emv` | EMV ARQC cryptogram, tokenization, 3-D Secure 2 (SCA) | Thẻ |
| 3 | `m03_wallet_qr` | OTP, idempotency, race condition/double-spend, ký QR VietQR | Ví & QR |
| 4 | `m04_interbank` | ISO 8583 MAC, chữ ký lô, đối soát & toàn vẹn settlement | Liên ngân hàng |
| 5 | `m05_openbanking` | OAuth2 + PKCE, mTLS, webhook signature, consent | Open Banking |

## Cấu trúc

```
common/
  codec.py     # canonical JSON, HMAC, so sánh constant-time
  rsa_toy.py   # RSA "đồ chơi" để minh hoạ chữ ký số (KHÔNG dùng thật)
  ui.py        # in màu cho dễ đọc
demos/
  m01_integrity_auth.py
run.py
```

> ⚠️ Toàn bộ code ở đây **chỉ để học**. Mật mã thật phải dùng thư viện đã được
> kiểm định (`cryptography`) với tham số đúng chuẩn (RSA-3072/ECDSA P-256,
> AES-GCM, HKDF...), HSM cho khoá, và tuân thủ PCI DSS / EMVCo / quy định SBV.
