import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { TransactionsPage } from './TransactionsPage'

const TRANSACTIONS = [
  {
    id: 'TX-2026-AAAA1111',
    sender: 'Nguyễn An',
    receiver: 'Trần Bình',
    amount: 250_000,
    description: 'Học phí',
    security_status: 'pending',
    transaction_status: 'pending',
    created_at: '2026-12-15T09:12:00+00:00',
  },
  {
    id: 'TX-2026-BBBB2222',
    sender: 'Lê Chi',
    receiver: 'Phạm Dũng',
    amount: 1_500_000,
    description: 'Đặt cọc',
    security_status: 'verified',
    transaction_status: 'accepted',
    created_at: '2026-12-14T18:05:00+00:00',
  },
]

function mockList(body: unknown, init: Partial<Response> = {}) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => body,
    ...init,
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('TransactionsPage', () => {
  it('renders transactions loaded from the backend', async () => {
    mockList({ items: TRANSACTIONS, total: 2, limit: 50, offset: 0 })
    render(<TransactionsPage />)

    expect(screen.getByText(/đang tải danh sách giao dịch/i)).toBeInTheDocument()

    expect(await screen.findByText('TX-2026-AAAA1111')).toBeInTheDocument()
    expect(screen.getByText('TX-2026-BBBB2222')).toBeInTheDocument()
    expect(screen.getByText('Nguyễn An')).toBeInTheDocument()
    expect(screen.getByText('2 bản ghi')).toBeInTheDocument()
    // Legacy unsigned rows can still be pending; verified rows show both badges.
    expect(screen.getAllByText('PENDING')).toHaveLength(2)
    expect(screen.getByText('VERIFIED')).toBeInTheDocument()
    expect(screen.getByText('ACCEPTED')).toBeInTheDocument()
  })

  it('calls the list endpoint once on mount', async () => {
    const fetchMock = mockList({ items: [], total: 0, limit: 50, offset: 0 })
    render(<TransactionsPage />)

    await screen.findByText(/chưa có giao dịch nào/i)

    const [url] = fetchMock.mock.calls[0] as [string]
    expect(url).toBe('/api/transactions?limit=50&offset=0')
  })

  it('shows an empty state without a table', async () => {
    mockList({ items: [], total: 0, limit: 50, offset: 0 })
    render(<TransactionsPage />)

    expect(await screen.findByText(/chưa có giao dịch nào/i)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows the backend error and can retry', async () => {
    const user = userEvent.setup()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: async () => ({ detail: 'database unavailable' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({ items: [], total: 0, limit: 50, offset: 0 }),
      })
    vi.stubGlobal('fetch', fetchMock)

    render(<TransactionsPage />)

    expect(await screen.findByText(/không tải được danh sách giao dịch/i)).toBeInTheDocument()
    expect(screen.getByText(/database unavailable/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /làm mới/i }))

    expect(await screen.findByText(/chưa có giao dịch nào/i)).toBeInTheDocument()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })

  it('filters transactions by security status', async () => {
    const user = userEvent.setup()
    const tampered = {
      ...TRANSACTIONS[1],
      id: 'TX-2026-CCCC3333',
      security_status: 'tampered',
      transaction_status: 'rejected',
    }
    mockList({ items: [...TRANSACTIONS, tampered], total: 3, limit: 50, offset: 0 })
    render(<TransactionsPage />)

    await screen.findByText('TX-2026-CCCC3333')

    await user.click(screen.getByRole('button', { name: 'Bị sửa' }))

    expect(screen.getByText('TX-2026-CCCC3333')).toBeInTheDocument()
    expect(screen.queryByText('TX-2026-AAAA1111')).not.toBeInTheDocument()
    expect(screen.queryByText('TX-2026-BBBB2222')).not.toBeInTheDocument()
  })

  it('opens a detail panel and shows the backend verification result', async () => {
    const user = userEvent.setup()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({ items: TRANSACTIONS, total: 2, limit: 50, offset: 0 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({
          transaction_id: 'TX-2026-AAAA1111',
          verified: true,
          hash_matches: true,
          signature_valid: true,
          original_hash: 'a'.repeat(64),
          recomputed_hash: 'a'.repeat(64),
          original_signature: 'c'.repeat(64),
          canonical_payload: '{"id":"TX-2026-AAAA1111"}',
          explanation: 'Hash và chữ ký hợp lệ.',
          security_status: 'verified',
          transaction_status: 'accepted',
        }),
      })
    vi.stubGlobal('fetch', fetchMock)

    render(<TransactionsPage />)
    await screen.findByText('TX-2026-AAAA1111')

    await user.click(screen.getByRole('button', { name: /Chi tiết TX-2026-AAAA1111/i }))

    expect(await screen.findByText(/PASS – Chữ ký HMAC-SHA256 hợp lệ/i)).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/transactions/TX-2026-AAAA1111/verify',
      expect.any(Object),
    )
    expect(screen.getByText('{"id":"TX-2026-AAAA1111"}')).toBeInTheDocument()
  })
})
