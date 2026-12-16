"""HTTP endpoints for the Phase 4 attack simulator."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, status

from . import service
from .schemas import (
    ReplayAttackRequest,
    ReplayAttackResponse,
    SecurityEventDetail,
    SecurityEventList,
    SecurityEventRead,
    TamperAttackRequest,
    TamperAttackResponse,
)

router = APIRouter(prefix="/attacks", tags=["attacks"])

_NOT_FOUND = "Không tìm thấy giao dịch"


@router.post(
    "/tamper",
    response_model=TamperAttackResponse,
    summary="Simulate transaction tampering while keeping the original signature",
)
def tamper_transaction(payload: TamperAttackRequest) -> TamperAttackResponse:
    """Recompute hash/HMAC on modified data and return the PASS/FAIL report."""
    try:
        result = service.tamper(payload.transaction_id, payload)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    if result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    return TamperAttackResponse.model_validate(result)


@router.post(
    "/replay",
    response_model=ReplayAttackResponse,
    status_code=status.HTTP_409_CONFLICT,
    summary="Simulate a replay attack (always rejected with 409)",
)
def replay_transaction(payload: ReplayAttackRequest) -> ReplayAttackResponse:
    """Reject a duplicate submission because id/nonce were already processed."""
    result = service.replay(payload.transaction_id)
    if result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    return ReplayAttackResponse.model_validate(result)


@router.get(
    "/events",
    response_model=SecurityEventList,
    summary="List recorded security events (newest first)",
)
def list_events(
    limit: int = Query(default=50, ge=1, le=200, description="Page size"),
    offset: int = Query(default=0, ge=0, description="Rows to skip"),
) -> SecurityEventList:
    items, total = service.list_events(limit=limit, offset=offset)
    return SecurityEventList(
        items=[SecurityEventRead.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/events/{event_id}",
    response_model=SecurityEventDetail,
    summary="Read one security event with its full stored report",
)
def get_event(event_id: str) -> SecurityEventDetail:
    result = service.get_event(event_id)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy sự kiện bảo mật",
        )
    return SecurityEventDetail.model_validate(result)
