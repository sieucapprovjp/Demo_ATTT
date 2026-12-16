import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SecurityCenterPage } from './SecurityCenterPage'

const EVENT = {
  id: 'EV-2026-TAMPER01',
  kind: 'tampering',
  transaction_id: 'TX-2026-AAAA1111',
  title: 'Phát hiện sửa đổi giao dịch',
  detail: 'TX-2026-AAAA1111: đã sửa amount; hash và HMAC-SHA256 không còn khớp.',
  outcome: 'fail',
  created_at: '2026-12-15T09:13:00+00:00',
}

const TAMPER_REPORT = {
  attack_id: EVENT.id,
  transaction_id: EVENT.transaction_id,
  attack: 'tampering',
  outcome: 'fail',
  verified: false,
  hash_matches: false,
  signature_valid: false,
  original_hash: 'a'.repeat(64),
  recomputed_hash: 'b'.repeat(64),
  original_signature: 'c'.repeat(64),
  expected_signature: 'd'.repeat(64),
  original_data: {
    id: EVENT.transaction_id,
    sender: 'Nguyễn An',
    receiver: 'Trần Bình',
    amount: 250_000,
    description: 'Học phí lớp an toàn thông tin',
    created_at: '2026-12-15T09:12:00+00:00',
  },
  modified_data: {
    id: EVENT.transaction_id,
    sender: 'Nguyễn An',
    receiver: 'Trần Bình',
    amount: 999_999,
    description: 'Học phí lớp an toàn thông tin',
    created_at: '2026-12-15T09:12:00+00:00',
  },
  fields: [
    { field: 'amount', original: '250000', modified: '999999' },
  ],
  explanation: 'Dữ liệu đã bị sửa (amount) nhưng vẫn giữ chữ ký gốc.',
  security_status: 'tampered',
  transaction_status: 'rejected',
}

const REPLAY_EVENT = {
  id: 'EV-2026-REPLAY01',
  kind: 'replay',
  transaction_id: 'TX-2026-BBBB2222',
  title: 'Từ chối giao dịch replay',
  detail: 'TX-2026-BBBB2222: transaction_id/nonce đã được xử lý trước đó, bị từ chối.',
  outcome: 'fail',
  created_at: '2026-12-15T09:14:00+00:00',
}

const REPLAY_REPORT = {
  attack_id: REPLAY_EVENT.id,
  transaction_id: REPLAY_EVENT.transaction_id,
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

const TRANSACTION = {
  id: 'TX-2026-AAAA1111',
  sender: 'Nguyễn An',
  receiver: 'Trần Bình',
  amount: 250_000,
  description: 'Học phí lớp an toàn thông tin',
  security_status: 'verified',
  transaction_status: 'accepted',
  created_at: '2026-12-15T09:12:00+00:00',
}

const REPLAYED_TRANSACTION = {
  ...TRANSACTION,
  id: REPLAY_EVENT.transaction_id,
  sender: 'Lê Chi',
  receiver: 'Phạm Dũng',
  amount: 1_500_000,
  description: 'Đặt cọc',
  security_status: 'replayed',
  transaction_status: 'rejected',
}

const VERIFY_RESPONSE = {
  transaction_id: TRANSACTION.id,
  verified: true,
  hash_matches: true,
  signature_valid: true,
  original_hash: 'a'.repeat(64),
  recomputed_hash: 'a'.repeat(64),
  original_signature: 'c'.repeat(64),
  canonical_payload: '{"amount":250000,"description":"Học phí lớp an toàn thông tin"}',
  explanation: 'Hash và chữ ký HMAC-SHA256 khớp với dữ liệu đã lưu.',
  security_status: 'verified',
  transaction_status: 'accepted',
}

function ok(body: unknown) {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => body,
  }
}

function mockApi(handlers: {
  events?: unknown
  eventDetail?: unknown
  transactions?: unknown
  transactionDetail?: unknown
  verify?: unknown
}) {
  const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('/verify')) return ok(handlers.verify ?? VERIFY_RESPONSE)
    if (url.includes('/attacks/events/')) return ok(handlers.eventDetail ?? { ...EVENT, report: TAMPER_REPORT })
    if (url.includes('/attacks/events')) {
      return ok(handlers.events ?? { items: [EVENT], total: 1, limit: 50, offset: 0 })
    }
    if (url.includes('/transactions?')) {
      return ok(handlers.transactions ?? { items: [TRANSACTION], total: 1, limit: 50, offset: 0 })
    }
    if (url.includes('/transactions/')) {
      return ok(handlers.transactionDetail ?? TRANSACTION)
    }
    return ok({})
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SecurityCenterPage', () => {
  it('renders the stored tampering report with original/modified data, hashes and FAIL verdict', async () => {
    mockApi({})

    render(<SecurityCenterPage />)

    expect(
      await screen.findByText(/FAIL – Dữ liệu đã bị thay đổi/i),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Nguyễn An').length).toBe(2)
    expect(screen.getByText('a'.repeat(64))).toBeInTheDocument()
    expect(screen.getByText('b'.repeat(64))).toBeInTheDocument()
    expect(screen.getByText('c'.repeat(64))).toBeInTheDocument()
    expect(screen.getByText('d'.repeat(64))).toBeInTheDocument()
    expect(screen.getAllByText('MISMATCH')).toHaveLength(2)
    expect(screen.getByText(/Dữ liệu đã bị sửa \(amount\)/i)).toBeInTheDocument()
    // Original and modified amount are formatted side by side.
    expect(screen.getByText(/250\.000/)).toBeInTheDocument()
    expect(screen.getByText(/999\.999/)).toBeInTheDocument()
  })

  it('loads the stored replay report together with the replayed transaction', async () => {
    const fetchMock = mockApi({
      events: { items: [REPLAY_EVENT], total: 1, limit: 50, offset: 0 },
      eventDetail: { ...REPLAY_EVENT, report: REPLAY_REPORT },
      transactions: {
        items: [REPLAYED_TRANSACTION],
        total: 1,
        limit: 50,
        offset: 0,
      },
      transactionDetail: REPLAYED_TRANSACTION,
    })

    render(<SecurityCenterPage />)

    expect(
      await screen.findByText(/FAIL – Giao dịch replay bị từ chối \(409\)/i),
    ).toBeInTheDocument()
    expect(screen.getByText('Bản tin bị gửi lại')).toBeInTheDocument()
    expect(screen.getAllByText('Lê Chi').length).toBe(2)
    expect(screen.getByText(/chữ ký hợp lệ nhưng id\/nonce đã xử lý/i)).toBeInTheDocument()
    // Signature and hash both match, but the replay is still rejected.
    expect(screen.getAllByText('MATCH')).toHaveLength(2)
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/transactions/${REPLAY_EVENT.transaction_id}`,
      expect.any(Object),
    )
  })

  it('shows an empty event state with a link to the Attack Simulator', async () => {
    mockApi({ events: { items: [], total: 0, limit: 50, offset: 0 } })

    render(<SecurityCenterPage />)

    expect(await screen.findByText(/chưa có báo cáo tấn công/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /attack simulator/i })).toHaveAttribute(
      'href',
      '#/attack',
    )
  })

  it('verifies a stored transaction on the second tab and renders PASS', async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({
      events: { items: [], total: 0, limit: 50, offset: 0 },
    })

    render(<SecurityCenterPage />)
    await screen.findByText(/chưa có báo cáo tấn công/i)

    await user.click(screen.getByRole('tab', { name: /xác thực giao dịch gốc/i }))

    expect(
      await screen.findByText(/PASS – Chữ ký HMAC-SHA256 hợp lệ/i),
    ).toBeInTheDocument()
    expect(screen.getByText('VALID')).toBeInTheDocument()
    expect(
      screen.getByText('{"amount":250000,"description":"Học phí lớp an toàn thông tin"}'),
    ).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/transactions/TX-2026-AAAA1111/verify',
      expect.any(Object),
    )
  })
})
