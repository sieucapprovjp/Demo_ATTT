"""
MODULE 1 — NỀN TẢNG: TOÀN VẸN (INTEGRITY) & XÁC THỰC (AUTHENTICITY)
=====================================================================

Vì sao bắt đầu ở đây?
    Mọi mô hình thanh toán điện tử — thẻ/EMV, ví điện tử, QR, chuyển khoản
    liên ngân hàng, open banking — đều dựa trên CÙNG một bộ nguyên thuỷ:

        1) Toàn vẹn   : dữ liệu không bị sửa trên đường truyền  -> MAC/HMAC
        2) Xác thực   : đúng là bên gửi hợp lệ                 -> MAC / chữ ký
        3) Chống replay: không gửi lại gói tin cũ              -> nonce + timestamp
        4) Chống chối bỏ: bên gửi KHÔNG thể phủ nhận          -> chữ ký số

    Hiểu 4 điều này thì các module sau (ISO 8583 MAC, chữ ký QR VietQR,
    webhook signature, JWT của Open Banking) chỉ là "biến thể" của chúng.

Cách chạy:
    python -m demos.m01_integrity_auth
    hoặc: python run.py 1

Mô hình thông điệp dùng chung cho cả khoá học: một lệnh chuyển tiền.
"""
from __future__ import annotations

import secrets
import time

from common import rsa_toy
from common.codec import (
    canonical_json,
    constant_time_equal,
    hmac_sha256_hex,
    sha256_hex,
)
from common.ui import attack, fail, info, kv, ok, section, title, warn

# ---------------------------------------------------------------------------
# "Hợp đồng" thông điệp thanh toán — sẽ tái sử dụng ở các module ví/QR.
# ---------------------------------------------------------------------------
SENDER_ACCOUNT = "0123456789"


def new_transfer(amount: int, to: str, nonce: str | None = None,
                 ts: int | None = None) -> dict:
    return {
        "type": "transfer",
        "from": SENDER_ACCOUNT,
        "to": to,
        "amount": amount,
        "currency": "VND",
        "nonce": nonce or secrets.token_hex(8),  # số dùng một lần
        "ts": int(time.time()) if ts is None else ts,
    }


# ---------------------------------------------------------------------------
# PHÍA SERVER: nơi áp dụng các lớp kiểm tra
# ---------------------------------------------------------------------------
class Result:
    def __init__(self, accepted: bool, reason: str = ""):
        self.accepted = accepted
        self.reason = reason


class PaymentServer:
    """Server nhận lệnh chuyển tiền, có bật/tắt từng lớp phòng vệ."""

    MAX_SKEW = 60  # giây — cửa sổ thời gian chấp nhận

    def __init__(self, shared_key: bytes,
                 check_nonce: bool = True,
                 check_ts: bool = True):
        self.key = shared_key
        self.check_nonce = check_nonce
        self.check_ts = check_ts
        self.seen_nonces: set[str] = set()
        self.ledger: list[dict] = []

    def compute_mac(self, message: dict) -> str:
        return hmac_sha256_hex(self.key, canonical_json(message))

    def handle(self, envelope: dict, now: int | None = None) -> Result:
        message, mac = envelope["message"], envelope["mac"]

        # (1) Toàn vẹn + xác thực: MAC phải khớp
        expected = self.compute_mac(message)
        if not constant_time_equal(mac, expected):
            return Result(False, "MAC không khớp -> dữ liệu bị sửa hoặc sai khoá")

        # (2) Chống replay: nonce phải chưa từng dùng
        if self.check_nonce and message["nonce"] in self.seen_nonces:
            return Result(False, "Replay: nonce đã được dùng trước đó")

        # (3) Độ tươi: timestamp phải nằm trong cửa sổ cho phép
        now = int(time.time()) if now is None else now
        if self.check_ts and abs(now - message["ts"]) > self.MAX_SKEW:
            return Result(False, "Thông điệp quá cũ / lệch giờ quá lớn")

        # Hợp lệ -> ghi nhận
        if self.check_nonce:
            self.seen_nonces.add(message["nonce"])
        self.ledger.append(message)
        return Result(True, "Chấp nhận")


def envelope_for(message: dict, key: bytes) -> dict:
    return {"message": message, "mac": hmac_sha256_hex(key, canonical_json(message))}


# ---------------------------------------------------------------------------
# PHẦN 1 — Hash KHÔNG phải là MAC
# ---------------------------------------------------------------------------
def part1_hash_vs_mac() -> None:
    section("PHẦN 1 — Hash (SHA-256) không đủ để chống sửa")
    msg = new_transfer(500_000, "9876543210")
    digest = sha256_hex(canonical_json(msg))
    info("Kẻ tấn công sửa amount 500.000 -> 50.000.000 rồi TỰ tính lại hash:")
    tampered = dict(msg, amount=50_000_000)
    forged = sha256_hex(canonical_json(tampered))
    kv("hash gốc", digest[:32] + "...")
    kv("hash sau khi sửa", forged[:32] + "...")
    warn("Hash công khai, ai cũng tính lại được -> không xác thực được nguồn gốc.")
    ok("Cần một BÍ MẬT dùng chung: đó là MAC (keyed hash).")


# ---------------------------------------------------------------------------
# PHẦN 2 — HMAC chống sửa
# ---------------------------------------------------------------------------
def part2_hmac_tamper() -> None:
    section("PHẦN 2 — HMAC-SHA256: sửa 1 byte là hỏng toàn bộ")
    key = secrets.token_bytes(32)
    server = PaymentServer(key)
    msg = new_transfer(500_000, "9876543210")
    env = envelope_for(msg, key)
    kv("MAC hợp lệ", env["mac"][:40] + "...")

    r = server.handle(env)
    ok(f"Lệnh gốc           -> {r.reason}")

    attack("Sửa số tiền 500.000 -> 50.000.000, giữ nguyên MAC cũ")
    env_tampered = {"message": dict(msg, amount=50_000_000), "mac": env["mac"]}
    r = server.handle(env_tampered)
    fail(f"Server trả lời       -> {r.reason}")

    attack("Kẻ tấn công thử tính lại MAC nhưng KHÔNG có khoá bí mật")
    guessed = envelope_for(dict(msg, amount=50_000_000), secrets.token_bytes(32))
    r = server.handle(guessed)
    fail(f"Server trả lời       -> {r.reason}")


# ---------------------------------------------------------------------------
# PHẦN 3 — Replay attack
# ---------------------------------------------------------------------------
def part3_replay() -> None:
    section("PHẦN 3 — Replay: gửi lại y nguyên một gói tin hợp lệ")

    key = secrets.token_bytes(32)
    msg = new_transfer(500_000, "9876543210")
    env = envelope_for(msg, key)

    info("Kịch bản A: server CHỈ kiểm MAC (không có nonce/timestamp)")
    naive = PaymentServer(key, check_nonce=False, check_ts=False)
    for i in range(1, 4):
        r = naive.handle(env)
        (ok if r.accepted else fail)(f"  Lần gửi #{i}: {r.reason}")
    warn(f"Tiền bị trừ {len(naive.ledger)} lần từ MỘT lệnh duy nhất!")

    info("Kịch bản B: server có nonce + timestamp")
    secure = PaymentServer(key, check_nonce=True, check_ts=True)
    for i in range(1, 4):
        r = secure.handle(env)
        (ok if r.accepted else fail)(f"  Lần gửi #{i}: {r.reason}")
    ok(f"Chỉ trừ tiền đúng {len(secure.ledger)} lần.")

    attack("Đổi nonce mới để né bộ lọc — nhưng phải tính lại MAC mà KHÔNG có khoá")
    replay = envelope_for(dict(msg, nonce=secrets.token_hex(8)), secrets.token_bytes(32))
    r = secure.handle(replay)
    fail(f"  Kết quả: {r.reason}  <-- đổi nonce cũng vô ích vì MAC gắn chặt dữ liệu")


# ---------------------------------------------------------------------------
# PHẦN 4 — Giới hạn của MAC: không có tính chống chối bỏ
# ---------------------------------------------------------------------------
def part4_hmac_vs_signature() -> None:
    section("PHẦN 4 — Vì sao MAC vẫn chưa đủ? (non-repudiation)")

    key = secrets.token_bytes(32)
    server = PaymentServer(key)
    client_msg = new_transfer(500_000, "9876543210")
    ok("Client gửi lệnh hợp lệ, server chấp nhận.")

    info("Bằng chứng: server tự tạo một lệnh KHÁC rồi 'ký' bằng chính khoá chung.")
    fabricated = new_transfer(99_000_000, "1111111111")
    fake_env = envelope_for(fabricated, key)
    r = server.handle(fake_env)
    warn(f"Server tự kiểm tra lệnh giả: {r.reason}  <-- KHÔNG phân biệt được ai tạo ra!")
    warn("Vì cả hai cùng giữ một khoá đối xứng, không ai chứng minh được 'ai đã ký'.")

    info("Giải pháp: CHỮ KÝ SỐ (bất đối xứng). Client giữ private key,")
    info("server chỉ có public key -> server không thể giả mạo chữ ký.")

    pair = rsa_toy.generate(bits=512)
    info(f"(RSA demo {pair.n.bit_length()}-bit — chỉ để học)")
    signed_msg = canonical_json(client_msg)
    signature = rsa_toy.sign(pair, signed_msg)
    kv("chữ ký (hex, rút gọn)", signature.hex()[:48] + "...")

    if rsa_toy.verify(pair, signed_msg, signature):
        ok("Client ký -> server verify: HỢP LỆ (đúng người gửi).")
    else:
        fail("verify thất bại (không nên xảy ra)")

    attack("Sửa nội dung sau khi ký (500.000 -> 99.000.000)")
    if rsa_toy.verify(pair, canonical_json(dict(client_msg, amount=99_000_000)), signature):
        fail("Đáng lẽ phải fail!")
    else:
        ok("Server từ chối: chữ ký không còn khớp nội dung.")

    attack("Kẻ tấn công (chỉ có public key) bịa chữ ký cho lệnh 99.000.000")
    forged_sig = secrets.token_bytes(pair.size_bytes)
    if rsa_toy.verify(pair, canonical_json(fabricated), forged_sig):
        fail("Đáng lẽ phải fail!")
    else:
        ok("Server từ chối: chữ ký bịa không hợp lệ.")
    info("Private key d chỉ nằm ở client -> server/kẻ tấn công không thể giả mạo.")


# ---------------------------------------------------------------------------
# TÓM TẮT
# ---------------------------------------------------------------------------
def summary() -> None:
    section("TÓM TẮT MODULE 1")
    rows = [
        ("Hash (SHA-256)", "Phát hiện sửa ngoài ý muốn", "Ai cũng tính lại được", "Không"),
        ("MAC / HMAC",     "Toàn vẹn + xác thực",        "Cần khoá chia sẻ",       "Không"),
        ("Chữ ký số",      "Toàn vẹn + xác thực + chống chối bỏ", "Cặp khoá",     "Có"),
        ("Nonce + timestamp", "Chống replay",            "Kèm trong thông điệp",   "—"),
    ]
    print(f"    {'Cơ chế':<20}{'Bảo vệ':<42}{'Yêu cầu':<24}{'Chống chối bỏ'}")
    print("    " + "-" * 104)
    for name, protects, requires, nonrep in rows:
        print(f"    {name:<20}{protects:<42}{requires:<24}{nonrep}")

    print()
    info("Ánh xạ sang thực tế:")
    info("  • ISO 8583 (chuyển khoản/thẻ)  -> field MAC (thường 3DES-CBC MAC)  = biến thể của MAC")
    info("  • Webhook / API Open Banking   -> HMAC-SHA256 trong header         = HMAC")
    info("  • JWT của OAuth2               -> chữ ký RS256/ES256               = chữ ký số")
    info("  • VietQR / EMVCo QR            -> chữ ký trên payload QR           = chữ ký số")

    print()
    warn("BÀI TẬP:")
    warn("  1. Bỏ check_ts nhưng giữ nonce — replay trong cửa sổ hẹp có chặn được không? Vì sao nonce là bắt buộc?")
    warn("  2. Thử đặt MAX_SKEW = 0 và = 86400, quan sát trade-off giữa bảo mật và lỗi đồng hồ.")
    warn("  3. Giải thích: tại sao phải so sánh MAC bằng constant_time_equal?")


def main() -> None:
    title("MODULE 1 — Toàn vẹn & Xác thực trong thanh toán điện tử")
    part1_hash_vs_mac()
    part2_hmac_tamper()
    part3_replay()
    part4_hmac_vs_signature()
    summary()


if __name__ == "__main__":
    main()
