"""RSA "đồ chơi" — CHỈ DÙNG ĐỂ HỌC, TUYỆT ĐỐI KHÔNG DÙNG THẬT.

Mục đích: minh hoạ khái niệm *chữ ký số* (digital signature) và tính chất
"chống chối bỏ" (non-repudiation) mà MAC đối xứng KHÔNG có được.

Vì sao không dùng thật:
  * Không có padding an toàn theo chuẩn (RSA-PSS / EMSA-PKCS1-v1_5 đầy đủ).
  * Khoá 512-bit quá nhỏ (thực tế >= 2048/3072-bit, hoặc dùng ECDSA P-256).
  * Không chống được side-channel, không dùng CSPRNG đúng chuẩn cho prime.

Bản production: dùng thư viện `cryptography` với RSA-PSS hoặc ECDSA.
"""
from __future__ import annotations

import hashlib
import secrets
from dataclasses import dataclass

_SMALL_PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47,
                 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107,
                 109, 113, 127, 131, 137, 139, 149, 151, 157, 163, 167]


def _is_probable_prime(n: int, rounds: int = 24) -> bool:
    if n < 2:
        return False
    for p in _SMALL_PRIMES:
        if n == p:
            return True
        if n % p == 0:
            return False
    # Miller–Rabin
    d = n - 1
    r = 0
    while d % 2 == 0:
        d //= 2
        r += 1
    for _ in range(rounds):
        a = secrets.randbelow(n - 3) + 2
        x = pow(a, d, n)
        if x == 1 or x == n - 1:
            continue
        for _ in range(r - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def _gen_prime(bits: int) -> int:
    while True:
        candidate = secrets.randbits(bits) | (1 << (bits - 1)) | 1
        if _is_probable_prime(candidate):
            return candidate


@dataclass(frozen=True)
class RSAKeyPair:
    n: int
    e: int
    d: int

    @property
    def size_bytes(self) -> int:
        return (self.n.bit_length() + 7) // 8


def generate(bits: int = 512) -> RSAKeyPair:
    e = 65537
    while True:
        p = _gen_prime(bits // 2)
        q = _gen_prime(bits // 2)
        if p == q:
            continue
        phi = (p - 1) * (q - 1)
        if phi % e == 0:
            continue
        try:
            d = pow(e, -1, phi)
        except ValueError:
            continue
        return RSAKeyPair(n=p * q, e=e, d=d)


def _emsa_pad(digest: bytes, em_len: int) -> bytes:
    """Mô phỏng EMSA-PKCS1-v1_5 (rút gọn, bỏ DigestInfo)."""
    if em_len < len(digest) + 11:
        raise ValueError("modulus quá nhỏ")
    ps = b"\xff" * (em_len - len(digest) - 3)
    return b"\x00\x01" + ps + b"\x00" + digest


def sign(key: RSAKeyPair, message: bytes) -> bytes:
    digest = hashlib.sha256(message).digest()
    em = _emsa_pad(digest, key.size_bytes)
    m = int.from_bytes(em, "big")
    s = pow(m, key.d, key.n)
    return s.to_bytes(key.size_bytes, "big")


def verify(key: RSAKeyPair, message: bytes, signature: bytes) -> bool:
    try:
        s = int.from_bytes(signature, "big")
        if s >= key.n:
            return False
        em = pow(s, key.e, key.n).to_bytes(key.size_bytes, "big")
        digest = hashlib.sha256(message).digest()
        expected = _emsa_pad(digest, key.size_bytes)
        # constant-time ở mức byte
        return secrets.compare_digest(em, expected)
    except Exception:
        return False
