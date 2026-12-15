"""Transaction domain package (Phase 2 – payment engine).

Split by responsibility:

* ``schemas``    – the HTTP contract and its validation rules.
* ``repository`` – SQLite persistence, no HTTP knowledge.
* ``router``     – FastAPI endpoints, thin glue over the repository.
"""

from .router import router

__all__ = ["router"]
