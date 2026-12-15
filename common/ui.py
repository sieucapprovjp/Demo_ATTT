"""Tiện ích hiển thị cho các demo (chỉ để trình bày cho đẹp)."""
from __future__ import annotations

import os
import sys

try:  # Console Windows có thể mặc định cp1252 -> ép UTF-8 để in tiếng Việt
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:  # pragma: no cover
    pass

_COLOR = sys.stdout.isatty() and os.environ.get("NO_COLOR") is None


def _c(code: str, s: str) -> str:
    return f"\033[{code}m{s}\033[0m" if _COLOR else s


def title(text: str) -> None:
    print()
    line = "═" * 74
    print(_c("1;36", line))
    print(_c("1;36", f"  {text}"))
    print(_c("1;36", line))


def section(text: str) -> None:
    print()
    print(_c("1;33", f"▸ {text}"))


def ok(text: str) -> None:
    print(_c("32", f"  ✔ {text}"))


def fail(text: str) -> None:
    print(_c("31", f"  ✘ {text}"))


def warn(text: str) -> None:
    print(_c("33", f"  ! {text}"))


def info(text: str = "") -> None:
    print(f"  {text}")


def attack(text: str) -> None:
    print(_c("1;35", f"  ⚔ {text}"))


def kv(key: str, value: object) -> None:
    print(f"    {key:<24} {value}")
