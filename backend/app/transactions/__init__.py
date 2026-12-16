"""Transaction domain package (Phase 2 payment engine + Phase 3 signing).

Split by responsibility:

* ``schemas``    – the HTTP contract and its validation rules.
* ``repository`` – SQLite persistence, no HTTP or crypto knowledge.
* ``service``    – identifiers/nonce/timestamp, signing on create, verification.
* ``router``     – FastAPI endpoints, thin glue over service and repository.
"""

from .router import router

__all__ = ["router"]
