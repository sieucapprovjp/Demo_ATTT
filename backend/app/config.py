"""Runtime configuration.

All values can be overridden with environment variables so that the
application never hardcodes secrets or machine-specific paths.
"""

from __future__ import annotations

import logging
import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
logger = logging.getLogger(__name__)


def _env_path(name: str, default: Path) -> Path:
    raw = os.getenv(name)
    return Path(raw).expanduser().resolve() if raw else default


def _env_list(name: str, default: tuple[str, ...]) -> tuple[str, ...]:
    raw = os.getenv(name)
    if not raw:
        return default
    return tuple(item.strip() for item in raw.split(",") if item.strip())


def _env_hmac_secret() -> bytes:
    """Load the HMAC key from ``PSL_HMAC_SECRET`` or generate an ephemeral one.

    The key never leaves the backend process. When the variable is not set a
    random key is generated once at startup and a warning is logged: signatures
    created in that mode stop verifying after a restart, which is fine for a
    quick demo but not for persistent data.
    """
    raw = os.getenv("PSL_HMAC_SECRET")
    if raw:
        return raw.encode("utf-8")
    logger.warning(
        "PSL_HMAC_SECRET is not set; using an ephemeral demo key. "
        "Set PSL_HMAC_SECRET to keep signatures verifiable across restarts."
    )
    return secrets.token_bytes(32)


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
    # HMAC secret key. ``repr=False`` keeps it out of logs/tracebacks; it must
    # never be sent to the frontend.
    hmac_secret: bytes = field(default_factory=_env_hmac_secret, repr=False)


settings = Settings()
