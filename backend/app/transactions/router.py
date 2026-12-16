"""HTTP endpoints for simulated transactions."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, status

from . import repository, service
from .schemas import (
    TransactionCreate,
    TransactionList,
    TransactionRead,
    TransactionVerification,
)

router = APIRouter(prefix="/transactions", tags=["transactions"])

_NOT_FOUND = "Không tìm thấy giao dịch"


@router.post(
    "",
    response_model=TransactionRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a simulated payment transaction",
)
def create_transaction(payload: TransactionCreate) -> TransactionRead:
    """Hash, sign, verify and persist a new transaction.

    Only business fields are accepted. The server generates the identifier,
    nonce and timestamp, computes the SHA-256 hash and HMAC-SHA256 signature,
    and marks the record ``verified/accepted`` after the signature checks out.
    """
    record = service.create_transaction(payload)
    return TransactionRead.model_validate(record)


@router.get("", response_model=TransactionList, summary="List stored transactions")
def list_transactions(
    limit: int = Query(default=50, ge=1, le=200, description="Page size"),
    offset: int = Query(default=0, ge=0, description="Rows to skip"),
) -> TransactionList:
    items, total = repository.list_transactions(limit=limit, offset=offset)
    return TransactionList(
        items=[TransactionRead.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{transaction_id}/verify",
    response_model=TransactionVerification,
    summary="Recompute hash and verify the HMAC signature",
)
def verify_transaction(transaction_id: str) -> TransactionVerification:
    result = service.verify_transaction(transaction_id)
    if result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    return TransactionVerification.model_validate(result)


@router.get(
    "/{transaction_id}",
    response_model=TransactionRead,
    summary="Read one transaction",
)
def get_transaction(transaction_id: str) -> TransactionRead:
    record = repository.get_transaction(transaction_id)
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    return TransactionRead.model_validate(record)
