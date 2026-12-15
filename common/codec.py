"""Mã hoá / chuẩn hoá dữ liệu dùng chung cho mọi module.

Ý tưởng quan trọng: trước khi tính MAC / chữ ký, hai bên phải thống nhất
một cách biểu diễn byte DUY NHẤT cho cùng một object ("canonical form").
Nếu không, hai bên băm ra hai chuỗi byte khác nhau dù nội dung như nhau.
"""
from __future__ import annotations

import hashlib
import hmac
import json


def canonical_json(obj: object) -> bytes:
    """Biểu diễn object -> bytes một cách tất định (ổn định, sắp xếp key)."""
    return json.dumps(
        obj,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    ).encode("utf-8")


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def hmac_sha256(key: bytes, data: bytes) -> bytes:
    return hmac.new(key, data, hashlib.sha256).digest()


def hmac_sha256_hex(key: bytes, data: bytes) -> str:
    return hmac_sha256(key, data).hex()


def constant_time_equal(a: bytes | str, b: bytes | str) -> bool:
    """So sánh an toàn thời gian (chống timing attack).

    KHÔNG dùng `a == b` khi so sánh MAC/chữ ký, vì Python so sánh chuỗi
    theo kiểu 'thoát sớm khi khác byte đầu tiên' -> lộ thông tin qua thời gian.
    """
    try:
        return hmac.compare_digest(a, b)
    except TypeError:
        return hmac.compare_digest(str(a), str(b))
