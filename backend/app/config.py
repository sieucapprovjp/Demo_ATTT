"""Runtime configuration.

All values can be overridden with environment variables so that the
application never hardcodes secrets or machine-specific paths.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _env_path(name: str, default: Path) -> Path:
    raw = os.getenv(name)
    return Path(raw).expanduser().resolve() if raw else default


def _env_list(name: str, default: tuple[str, ...]) -> tuple[str, ...]:
    raw = os.getenv(name)
    if not raw:
        return default
    return tuple(item.strip() for item in raw.split(",") if item.strip())


@dataclass(frozen=True)
class Settings:
    """Immutable application settings."""

    app_name: str = "Payment Security Lab API"
    app_version: str = "0.1.0"
    api_prefix: str = "/api"
    database_path: Path = field(default_factory=lambda: _env_path("PSL_DATABASE_PATH", BASE_DIR / "data" / "payment_lab.db"))
    cors_origins: tuple[str, ...] = field(
        default_factory=lambda: _env_list(
            "PSL_CORS_ORIGINS",
            ("http://localhost:5173", "http://127.0.0.1:5173"),
        )
    )
    # NOTE: the HMAC secret key is introduced in Phase 3 and will be loaded
    # here from the environment; it must never be sent to the frontend.


settings = Settings()
