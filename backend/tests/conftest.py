"""Pytest configuration.

The database path is redirected to a temporary directory *before* the
application package is imported, so tests never touch the real database.
"""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

TEST_DATA_DIR = Path(tempfile.mkdtemp(prefix="psl-tests-"))
os.environ["PSL_DATABASE_PATH"] = str(TEST_DATA_DIR / "test.db")
