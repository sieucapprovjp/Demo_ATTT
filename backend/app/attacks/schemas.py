"""Request/response models for the Phase 4 attack simulator.

Clients only describe the attack attempt (target id, field overrides). Hash,
signature, verification flags and statuses are always computed by the backend.
Both attack requests forbid unknown fields so a client cannot smuggle in a
pre-computed hash/signature or a fake result.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from ..transactions.schemas import (
    MAX_AMOUNT,
    MAX_DESCRIPTION_LENGTH,
    MAX_PARTY_LENGTH,
    SecurityStatus,
    TransactionStatus,
)

AttackKind = Literal["tampering", "replay", "verify"]
AttackOutcome = Literal["pass", "fail"]


class TransactionSnapshot(BaseModel):
    """Business fields of a transaction as seen by sender/receiver."""

    id: str
    sender: str
    receiver: str
    amount: int
    description: str
    created_at: str


class FieldChange(BaseModel):
    field: str
    original: str
    modified: str


class TamperAttackRequest(BaseModel):
    """Modify any subset of business fields while keeping the original signature."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    transaction_id: str = Field(min_length=1, max_length=64)
    sender: str | None = Field(default=None, min_length=1, max_length=MAX_PARTY_LENGTH)
    receiver: str | None = Field(default=None, min_length=1, max_length=MAX_PARTY_LENGTH)
    amount: int | None = Field(default=None, gt=0, le=MAX_AMOUNT)
    description: str | None = Field(default=None, min_length=1, max_length=MAX_DESCRIPTION_LENGTH)

    @model_validator(mode="after")
    def require_at_least_one_edit(self) -> TamperAttackRequest:
        if all(value is None for value in (self.sender, self.receiver, self.amount, self.description)):
            raise ValueError("Cần truyền ít nhất một trường cần sửa")
        return self


class TamperAttackResponse(BaseModel):
    attack_id: str
    transaction_id: str
    attack: Literal["tampering"] = "tampering"
    outcome: AttackOutcome
    verified: bool
    hash_matches: bool
    signature_valid: bool
    original_hash: str | None
    recomputed_hash: str
    original_signature: str | None
    expected_signature: str
    original_data: TransactionSnapshot
    modified_data: TransactionSnapshot
    fields: list[FieldChange]
    explanation: str
    security_status: SecurityStatus
    transaction_status: TransactionStatus


class ReplayAttackRequest(BaseModel):
    """Ask the backend to process an already-stored transaction again."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    transaction_id: str = Field(min_length=1, max_length=64)


class ReplayAttackResponse(BaseModel):
    attack_id: str
    transaction_id: str
    attack: Literal["replay"] = "replay"
    detail: str
    outcome: Literal["fail"] = "fail"
    replayed: bool = True
    signature_valid: bool
    hash_matches: bool
    original_hash: str | None
    recomputed_hash: str
    original_signature: str | None
    expected_signature: str
    explanation: str
    security_status: SecurityStatus
    transaction_status: TransactionStatus


class SecurityEventRead(BaseModel):
    id: str
    kind: AttackKind
    transaction_id: str
    title: str
    detail: str
    outcome: AttackOutcome
    created_at: str


class SecurityEventList(BaseModel):
    items: list[SecurityEventRead]
    total: int
    limit: int
    offset: int


class SecurityEventDetail(SecurityEventRead):
    """One security event plus the full report persisted in ``report_json``."""

    report: TamperAttackResponse | ReplayAttackResponse | None = None
