"""Request/response models for simulated transactions.

Security rules encoded here:

* ``extra="forbid"`` means a client cannot smuggle ``hash``, ``signature``,
  ``nonce``, ``security_status`` or ``transaction_status`` into a create call.
  Those are backend-owned values; unknown fields are rejected with HTTP 422.
* Amounts are whole VND integers in a bounded range, matching the DB CHECK.
* Sender and receiver must differ, otherwise the payment is meaningless.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

SecurityStatus = Literal["pending", "verified", "tampered", "replayed"]
TransactionStatus = Literal["pending", "accepted", "rejected"]

MAX_AMOUNT = 100_000_000
MAX_PARTY_LENGTH = 80
MAX_DESCRIPTION_LENGTH = 120


class TransactionCreate(BaseModel):
    """Payload a client is allowed to send to ``POST /api/transactions``."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    sender: str = Field(min_length=1, max_length=MAX_PARTY_LENGTH)
    receiver: str = Field(min_length=1, max_length=MAX_PARTY_LENGTH)
    amount: int = Field(gt=0, le=MAX_AMOUNT)
    description: str = Field(min_length=1, max_length=MAX_DESCRIPTION_LENGTH)

    @model_validator(mode="after")
    def parties_must_differ(self) -> TransactionCreate:
        if self.sender.casefold() == self.receiver.casefold():
            raise ValueError("Người nhận phải khác người gửi")
        return self


class TransactionRead(BaseModel):
    """Public representation of a stored transaction.

    The HMAC signature, stored hash and nonce are not part of the list/detail
    contract; the dedicated ``/verify`` response exposes the hash/signature
    artefacts for the Security Center. The secret key is never exposed.
    """

    id: str
    sender: str
    receiver: str
    amount: int
    description: str
    security_status: SecurityStatus
    transaction_status: TransactionStatus
    created_at: str


class TransactionList(BaseModel):
    """Envelope for the paginated transaction list."""

    items: list[TransactionRead]
    total: int
    limit: int
    offset: int


class TransactionVerification(BaseModel):
    """Backend-computed integrity result for one transaction.

    Exposes the public hash/HMAC artefacts for teaching purposes but never
    the secret key. ``original_hash``/``original_signature`` are what was
    stored; ``recomputed_hash`` is calculated fresh from the stored fields.
    """

    transaction_id: str
    verified: bool
    hash_matches: bool
    signature_valid: bool
    original_hash: str | None
    recomputed_hash: str
    original_signature: str | None
    canonical_payload: str
    explanation: str
    security_status: SecurityStatus
    transaction_status: TransactionStatus
