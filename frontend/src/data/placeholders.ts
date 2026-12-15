/**
 * Phase 1 UI scaffolding data.
 *
 * These values exist only so the interfaces can be built and reviewed before
 * the payment engine (Phase 2) and crypto engine (Phase 3) exist. Every page
 * that renders them shows a "demo data" notice, and they are replaced by real
 * API responses in later phases. No hash or signature below is a verification
 * result: Phase 3 computes those on the backend only.
 */

import type { SecurityStatus, TransactionStatus } from '../lib/api'

// Status unions are defined next to the API contract so the placeholder data
// and the real backend responses can never drift apart.
export type { SecurityStatus, TransactionStatus }

export type AttackKind = 'tampering' | 'replay'

export interface TransactionSummary {
  id: string
  sender: string
  receiver: string
  amount: number
  description: string
  createdAt: string
  securityStatus: SecurityStatus
  transactionStatus: TransactionStatus
}

export interface SecurityEvent {
  id: string
  kind: AttackKind | 'verify'
  title: string
  detail: string
  createdAt: string
  outcome: 'pass' | 'fail'
}

export interface DashboardStats {
  totalTransactions: number
  successfulTransactions: number
  rejectedTransactions: number
  detectedAttacks: number
}

export const PLACEHOLDER_STATS: DashboardStats = {
  totalTransactions: 24,
  successfulTransactions: 17,
  rejectedTransactions: 7,
  detectedAttacks: 5,
}

export const PLACEHOLDER_TRANSACTIONS: TransactionSummary[] = [
  {
    id: 'TX-2026-0007',
    sender: 'Nguyễn An',
    receiver: 'Trần Bình',
    amount: 250_000,
    description: 'Học phí lớp an toàn thông tin',
    createdAt: '2026-12-15T09:12:00+07:00',
    securityStatus: 'verified',
    transactionStatus: 'accepted',
  },
  {
    id: 'TX-2026-0006',
    sender: 'Lê Chi',
    receiver: 'Phạm Dũng',
    amount: 1_500_000,
    description: 'Đặt cọc thuê thiết bị lab',
    createdAt: '2026-12-15T08:40:00+07:00',
    securityStatus: 'tampered',
    transactionStatus: 'rejected',
  },
  {
    id: 'TX-2026-0005',
    sender: 'Vũ Em',
    receiver: 'Hoàng Giang',
    amount: 120_000,
    description: 'Thanh toán tài liệu môn học',
    createdAt: '2026-12-14T20:05:00+07:00',
    securityStatus: 'replayed',
    transactionStatus: 'rejected',
  },
  {
    id: 'TX-2026-0004',
    sender: 'Đỗ Hạnh',
    receiver: 'Bùi Khánh',
    amount: 75_000,
    description: 'Cà phê học nhóm',
    createdAt: '2026-12-14T15:22:00+07:00',
    securityStatus: 'verified',
    transactionStatus: 'accepted',
  },
  {
    id: 'TX-2026-0003',
    sender: 'Ngô Linh',
    receiver: 'Mai Nam',
    amount: 890_000,
    description: 'Mua tài khoản phòng lab',
    createdAt: '2026-12-14T11:03:00+07:00',
    securityStatus: 'verified',
    transactionStatus: 'accepted',
  },
]

export const PLACEHOLDER_EVENTS: SecurityEvent[] = [
  {
    id: 'EV-01',
    kind: 'tampering',
    title: 'Phát hiện sửa đổi số tiền',
    detail: 'TX-2026-0006: amount bị đổi 150.000 → 1.500.000, HMAC không khớp.',
    createdAt: '2026-12-15T08:41:12+07:00',
    outcome: 'fail',
  },
  {
    id: 'EV-02',
    kind: 'replay',
    title: 'Từ chối giao dịch replay',
    detail: 'TX-2026-0005: mã giao dịch đã được xử lý trước đó.',
    createdAt: '2026-12-14T20:06:02+07:00',
    outcome: 'fail',
  },
  {
    id: 'EV-03',
    kind: 'verify',
    title: 'Xác thực thành công',
    detail: 'TX-2026-0004: chữ ký HMAC-SHA256 khớp với dữ liệu gốc.',
    createdAt: '2026-12-14T15:22:31+07:00',
    outcome: 'pass',
  },
  {
    id: 'EV-04',
    kind: 'verify',
    title: 'Xác thực thành công',
    detail: 'TX-2026-0003: chữ ký HMAC-SHA256 khớp với dữ liệu gốc.',
    createdAt: '2026-12-14T11:03:18+07:00',
    outcome: 'pass',
  },
]

export const PLACEHOLDER_ACTIVITY = [
  { label: 'T2', verified: 3, rejected: 1 },
  { label: 'T3', verified: 5, rejected: 2 },
  { label: 'T4', verified: 4, rejected: 0 },
  { label: 'T5', verified: 6, rejected: 1 },
  { label: 'T6', verified: 8, rejected: 3 },
  { label: 'T7', verified: 7, rejected: 2 },
]

export interface TransactionField {
  field: string
  original: string
  modified: string
}

/**
 * Shape of the Phase 4/5 verification report. Declared now so the Security
 * Center UI can be built; the values are never produced by the frontend.
 */
export interface VerificationReport {
  transactionId: string
  attack: AttackKind
  originalHash: string
  recomputedHash: string
  originalSignature: string
  expectedSignature: string
  signatureMatches: boolean
  hashMatches: boolean
  fields: TransactionField[]
  explanation: string
}

export const PLACEHOLDER_REPORT: VerificationReport = {
  transactionId: 'TX-2026-0006',
  attack: 'tampering',
  originalHash: '9f2c1d7a4b0e5f83c6a9d21e7b4c0f5a8d3e6b9c2f7a1d4e0b5c8f3a6d9e2b7c',
  recomputedHash: '3a71f0c9d84b2e6a15c7f0d3b9e4a82c6d1f7b0e5a9c3d82f4b6e1a0c7d5f9b2',
  originalSignature: 'b41e7c0d9a2f5b8e1c4d7a0f3b6e9c2d5a8f1b4e7c0d3a6f9b2e5c8d1a4f7b0e',
  expectedSignature: '7d3a9f1c6b0e4d8a2f5c9b3e7a1d6c0f4b8e2a5d9c3f7b1e6a0d4c8f2b5e9a3d',
  signatureMatches: false,
  hashMatches: false,
  fields: [
    { field: 'amount', original: '150000', modified: '1500000' },
    { field: 'receiver', original: 'Phạm Dũng', modified: 'Phạm Dũng' },
    { field: 'description', original: 'Đặt cọc thuê thiết bị lab', modified: 'Đặt cọc thuê thiết bị lab' },
  ],
  explanation:
    'Dữ liệu giao dịch bị sửa sau khi ký nên HMAC tính lại trên dữ liệu mới không khớp chữ ký gốc. ' +
    'Kẻ tấn công không có khoá bí mật nên không thể tạo chữ ký hợp lệ cho dữ liệu đã sửa.',
}
