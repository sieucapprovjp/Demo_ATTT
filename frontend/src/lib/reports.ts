/**
 * Maps backend responses into one normalized report shape used by every
 * visualization (Attack Simulator, Security Center, Transaction Monitor).
 * No value is computed or altered here: fields are copied verbatim.
 */

import type {
  AttackOutcome,
  ReplayAttackResponse,
  SecurityStatus,
  TamperAttackResponse,
  Transaction,
  TransactionSnapshot,
  TransactionStatus,
  TransactionVerification,
} from './api'

export interface VerificationReportData {
  transactionId: string
  attackLabel: string
  outcome: AttackOutcome
  headline: string
  summary: string
  originalData: TransactionSnapshot | null
  modifiedData?: TransactionSnapshot | null
  modifiedTitle?: string
  modifiedNote?: string
  originalHash: string | null
  recomputedHash: string
  hashMatches: boolean
  originalSignature: string | null
  expectedSignature: string | null
  signatureValid: boolean
  signatureMatchLabel?: string
  explanation: string
  canonicalPayload?: string | null
  securityStatus?: SecurityStatus
  transactionStatus?: TransactionStatus
}

export function snapshotFromTransaction(transaction: Transaction): TransactionSnapshot {
  return {
    id: transaction.id,
    sender: transaction.sender,
    receiver: transaction.receiver,
    amount: transaction.amount,
    description: transaction.description,
    created_at: transaction.created_at,
  }
}

export function tamperReportData(
  response: TamperAttackResponse,
  stored = false,
): VerificationReportData {
  return {
    transactionId: response.transaction_id,
    attackLabel: 'Transaction Tampering',
    outcome: response.outcome,
    headline:
      response.outcome === 'pass'
        ? 'Chữ ký và hash hợp lệ'
        : 'Dữ liệu đã bị thay đổi — chữ ký không còn khớp',
    summary: stored
      ? 'Báo cáo do backend lưu trong security_events; frontend chỉ hiển thị.'
      : 'Kết luận do backend tính; frontend chỉ hiển thị.',
    originalData: response.original_data,
    modifiedData: response.modified_data,
    originalHash: response.original_hash,
    recomputedHash: response.recomputed_hash,
    hashMatches: response.hash_matches,
    originalSignature: response.original_signature,
    expectedSignature: response.expected_signature,
    signatureValid: response.signature_valid,
    explanation: response.explanation,
    securityStatus: response.security_status,
    transactionStatus: response.transaction_status,
  }
}

export function replayReportData(
  response: ReplayAttackResponse,
  transaction: Transaction | null,
): VerificationReportData {
  return {
    transactionId: response.transaction_id,
    attackLabel: 'Replay Attack',
    outcome: response.outcome,
    headline: 'Giao dịch replay bị từ chối (409)',
    summary: response.detail,
    originalData: transaction ? snapshotFromTransaction(transaction) : null,
    modifiedData: transaction ? snapshotFromTransaction(transaction) : null,
    modifiedTitle: 'Bản tin bị gửi lại',
    modifiedNote: 'Giống hệt bản gốc — attacker chỉ gửi lại, không sửa field nào',
    originalHash: response.original_hash,
    recomputedHash: response.recomputed_hash,
    hashMatches: response.hash_matches,
    originalSignature: response.original_signature,
    expectedSignature: response.expected_signature,
    signatureValid: response.signature_valid,
    explanation: response.explanation,
    securityStatus: response.security_status,
    transactionStatus: response.transaction_status,
  }
}

export function verifyReportData(
  response: TransactionVerification,
  transaction: Transaction,
): VerificationReportData {
  return {
    transactionId: response.transaction_id,
    attackLabel: 'Xác thực giao dịch gốc',
    outcome: response.verified ? 'pass' : 'fail',
    headline: response.verified
      ? 'Chữ ký HMAC-SHA256 hợp lệ'
      : 'Không thể xác thực giao dịch',
    summary:
      'Backend tính lại SHA-256 và xác thực HMAC bằng khoá bí mật; frontend chỉ hiển thị.',
    originalData: snapshotFromTransaction(transaction),
    originalHash: response.original_hash,
    recomputedHash: response.recomputed_hash,
    hashMatches: response.hash_matches,
    originalSignature: response.original_signature,
    expectedSignature: null,
    signatureValid: response.signature_valid,
    signatureMatchLabel: response.signature_valid ? 'VALID' : 'INVALID',
    explanation: response.explanation,
    canonicalPayload: response.canonical_payload,
    securityStatus: response.security_status,
    transactionStatus: response.transaction_status,
  }
}
