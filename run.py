"""Launcher: chạy các module demo.

    python run.py          # liệt kê module
    python run.py 1        # chạy Module 1
"""
from __future__ import annotations

import runpy
import sys

MODULES = {
    "1": ("m01_integrity_auth", "Nền tảng: Toàn vẹn & Xác thực (MAC/HMAC, chữ ký, chống replay)"),
    # Các module tiếp theo sẽ được thêm dần:
    # "2": ("m02_card_emv",      "Thẻ & EMV / 3-D Secure: cryptogram, tokenization"),
    # "3": ("m03_wallet_qr",     "Ví điện tử & QR (VN): OTP, idempotency, chống double-spend"),
    # "4": ("m04_interbank",     "Chuyển khoản liên ngân hàng: ISO 8583 MAC, đối soát"),
    # "5": ("m05_openbanking",   "Open Banking / API: OAuth2 PKCE, mTLS, webhook signature"),
}


def list_modules() -> None:
    print("\nCác module demo:\n")
    for key, (_, desc) in MODULES.items():
        print(f"  [{key}] {desc}")
    print("\nChạy:  python run.py <số>\n")


def main() -> None:
    if len(sys.argv) < 2 or sys.argv[1] not in MODULES:
        list_modules()
        return
    name, _ = MODULES[sys.argv[1]]
    runpy.run_module(f"demos.{name}", run_name="__main__")


if __name__ == "__main__":
    main()
