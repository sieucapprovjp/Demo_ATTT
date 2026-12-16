"""Attack simulation domain package (Phase 4).

* ``schemas``    – request/response contracts for tampering, replay and events.
* ``repository`` – SQLite persistence for the security event log and the
  processed-nonce registry.
* ``service``    – tamper/replay simulation, re-computation of hash/HMAC and
  decision logic (never trusts client-supplied verification results).
* ``router``     – FastAPI endpoints under ``/api/attacks``.
"""

from .router import router

__all__ = ["router"]
