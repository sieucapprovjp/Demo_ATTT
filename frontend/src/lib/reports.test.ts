import { describe, expect, it } from 'vitest'

import type {
  ReplayAttackResponse,
  TamperAttackResponse,
  Transaction,
  TransactionVerification,
} from './api'
import {
  replayReportData,
  snapshotFromTransaction,
  tamperReportData,
  verifyReportData,
} from './reports'

const TRANSACTION: Transaction = {
  id: 'TX-2026-AAAA1111',
  sender: 'Nguyễn An',
  receiver: 'Trần Bình',
  amount: 250_000,
  description: 'Học phí lớp an toàn thông tin',
  security_status: 'replayed',
  transaction_status: 'rejected',
  created_at: '2026-12-15T09:12:00+00:00',
}

const SNAPSHOT = {
  id: TRANSACTION.id,
  sender: TRANSACTION.sender,
  receiver: TRANSACTION.receiver,
  amount: TRANSACTION.amount,
  description: TRANSACTION.description,
  created_at: TRANSACTION.created_at,
}

const TAMPER_RESPONSE: TamperAttackResponse = {
  attack_id: 'EV-2026-TAMPER01',
  transaction_id: TRANSACTION.id,
  attack: 'tampering',
  outcome: 'fail',
  verified: false,
  hash_matches: false,
  signature_valid: false,
  original_hash: 'a'.repeat(64),
  recomputed_hash: 'b'.repeat(64),
  original_signature: 'c'.repeat(64),
  expected_signature: 'd'.repeat(64),
  original_data: SNAPSHOT,
  modified_data: { ...SNAPSHOT, amount: 999_999 },
  fields: [{ field: 'amount', original: '250000', modified: '999999' }],
  explanation: 'Dữ liệu đã bị sửa (amount) nhưng vẫn giữ chữ ký gốc.',
  security_status: 'tampered',
  transaction_status: 'rejected',
}

const REPLAY_RESPONSE: ReplayAttackResponse = {
  attack_id: 'EV-2026-REPLAY01',
  transaction_id: TRANSACTION.id,
  attack: 'replay',
  detail: 'Giao dịch đã được xử lý trước đó (replay bị từ chối)',
  outcome: 'fail',
  replayed: true,
  signature_valid: true,
  hash_matches: true,
  original_hash: 'a'.repeat(64),
  recomputed_hash: 'a'.repeat(64),
  original_signature: 'c'.repeat(64),
  expected_signature: 'c'.repeat(64),
  explanation: 'Chữ ký hợp lệ nhưng id/nonce đã xử lý.',
  security_status: 'replayed',
  transaction_status: 'rejected',
}

describe('snapshotFromTransaction', () => {
  it('copies only public business fields and drops backend statuses', () => {
    const snapshot = snapshotFromTransaction(TRANSACTION)

    expect(snapshot).toEqual(SNAPSHOT)
    expect('security_status' in snapshot).toBe(false)
    expect('transaction_status' in snapshot).toBe(false)
  })
})

describe('tamperReportData', () => {
  it('copies backend tampering results verbatim without recomputing anything', () => {
    const report = tamperReportData(TAMPER_RESPONSE)

    expect(report.transactionId).toBe(TAMPER_RESPONSE.transaction_id)
    expect(report.outcome).toBe('fail')
    expect(report.originalData).toEqual(TAMPER_RESPONSE.original_data)
    expect(report.modifiedData).toEqual(TAMPER_RESPONSE.modified_data)
    expect(report.originalHash).toBe(TAMPER_RESPONSE.original_hash)
    expect(report.recomputedHash).toBe(TAMPER_RESPONSE.recomputed_hash)
    expect(report.hashMatches).toBe(false)
    expect(report.originalSignature).toBe(TAMPER_RESPONSE.original_signature)
    expect(report.expectedSignature).toBe(TAMPER_RESPONSE.expected_signature)
    expect(report.signatureValid).toBe(false)
    expect(report.explanation).toBe(TAMPER_RESPONSE.explanation)
    expect(report.securityStatus).toBe('tampered')
    expect(report.transactionStatus).toBe('rejected')
    expect(report.summary).toMatch(/frontend chỉ hiển thị/i)
  })

  it('labels a report loaded from stored events as stored', () => {
    const report = tamperReportData(
      { ...TAMPER_RESPONSE, outcome: 'pass', verified: true },
      true,
    )

    expect(report.outcome).toBe('pass')
    expect(report.headline).toMatch(/hợp lệ/i)
    expect(report.summary).toMatch(/security_events/i)
  })
})

describe('replayReportData', () => {
  it('uses the transaction snapshot for original and replayed message', () => {
    const report = replayReportData(REPLAY_RESPONSE, TRANSACTION)

    expect(report.outcome).toBe('fail')
    expect(report.originalData).toEqual(SNAPSHOT)
    expect(report.modifiedData).toEqual(SNAPSHOT)
    expect(report.modifiedTitle).toBe('Bản tin bị gửi lại')
    expect(report.summary).toBe(REPLAY_RESPONSE.detail)
    expect(report.hashMatches).toBe(true)
    expect(report.signatureValid).toBe(true)
    expect(report.securityStatus).toBe('replayed')
    expect(report.transactionStatus).toBe('rejected')
  })

  it('still renders when the stored transaction cannot be loaded', () => {
    const report = replayReportData(REPLAY_RESPONSE, null)

    expect(report.transactionId).toBe(REPLAY_RESPONSE.transaction_id)
    expect(report.originalData).toBeNull()
    expect(report.modifiedData).toBeNull()
    expect(report.originalHash).toBe(REPLAY_RESPONSE.original_hash)
  })
})

describe('verifyReportData', () => {
  const VERIFICATION: TransactionVerification = {
    transaction_id: TRANSACTION.id,
    verified: true,
    hash_matches: true,
    signature_valid: true,
    original_hash: 'a'.repeat(64),
    recomputed_hash: 'a'.repeat(64),
    original_signature: 'c'.repeat(64),
    canonical_payload: '{"amount":250000}',
    explanation: 'Chữ ký HMAC-SHA256 hợp lệ.',
    security_status: 'verified',
    transaction_status: 'accepted',
  }

  it('maps a valid verification to a PASS report with VALID label', () => {
    const report = verifyReportData(
      VERIFICATION,
      { ...TRANSACTION, security_status: 'verified', transaction_status: 'accepted' },
    )

    expect(report.outcome).toBe('pass')
    expect(report.attackLabel).toBe('Xác thực giao dịch gốc')
    expect(report.originalData).toEqual(SNAPSHOT)
    expect(report.modifiedData).toBeUndefined()
    expect(report.originalHash).toBe(VERIFICATION.original_hash)
    expect(report.recomputedHash).toBe(VERIFICATION.recomputed_hash)
    expect(report.hashMatches).toBe(true)
    expect(report.expectedSignature).toBeNull()
    expect(report.signatureValid).toBe(true)
    expect(report.signatureMatchLabel).toBe('VALID')
    expect(report.canonicalPayload).toBe(VERIFICATION.canonical_payload)
    expect(report.securityStatus).toBe('verified')
    expect(report.transactionStatus).toBe('accepted')
  })

  it('maps a failed verification to a FAIL report with INVALID label', () => {
    const report = verifyReportData(
      {
        ...VERIFICATION,
        verified: false,
        hash_matches: false,
        signature_valid: false,
        original_hash: 'a'.repeat(64),
        recomputed_hash: 'b'.repeat(64),
        explanation: 'Sai lệch hash và chữ ký.',
        security_status: 'tampered',
        transaction_status: 'rejected',
      },
      { ...TRANSACTION, security_status: 'tampered' },
    )

    expect(report.outcome).toBe('fail')
    expect(report.headline).toMatch(/không thể xác thực/i)
    expect(report.originalHash).toBe('a'.repeat(64))
    expect(report.recomputedHash).toBe('b'.repeat(64))
    expect(report.hashMatches).toBe(false)
    expect(report.signatureValid).toBe(false)
    expect(report.signatureMatchLabel).toBe('INVALID')
  })
})
