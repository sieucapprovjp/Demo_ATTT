import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DashboardPage } from './DashboardPage'

const TRANSACTIONS = [
  {
    id: 'TX-2026-AAAA1111',
    sender: 'Nguyễn An',
    receiver: 'Trần Bình',
    amount: 250_000,
    description: 'Học phí',
    security_status: 'verified',
    transaction_status: 'accepted',
    created_at: new Date().toISOString(),
  },
  {
    id: 'TX-2026-BBBB2222',
    sender: 'Lê Chi',
    receiver: 'Phạm Dũng',
    amount: 1_500_000,
    description: 'Đặt cọc',
    security_status: 'tampered',
    transaction_status: 'rejected',
    created_at: new Date().toISOString(),
  },
]

const EVENTS = [
  {
    id: 'EV-1',
    kind: 'tampering',
    transaction_id: 'TX-2026-BBBB2222',
    title: 'Phát hiện sửa đổi giao dịch',
    detail: 'TX-2026-BBBB2222: đã sửa amount.',
    outcome: 'fail',
    created_at: new Date().toISOString(),
  },
  {
    id: 'EV-2',
    kind: 'verify',
    transaction_id: 'TX-2026-AAAA1111',
    title: 'Xác thực thành công',
    detail: 'TX-2026-AAAA1111: hợp lệ.',
    outcome: 'pass',
    created_at: new Date().toISOString(),
  },
]

function ok(body: unknown) {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => body,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function statValue(label: string): string {
  return screen.getByText(label).parentElement?.textContent ?? ''
}

describe('DashboardPage', () => {
  it('derives transaction stats and recent events from backend data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/attacks/events')) {
          return ok({ items: EVENTS, total: 2, limit: 200, offset: 0 })
        }
        return ok({ items: TRANSACTIONS, total: 2, limit: 200, offset: 0 })
      }),
    )

    render(<DashboardPage />)

    expect(await screen.findByText('Phát hiện sửa đổi giao dịch')).toBeInTheDocument()
    expect(screen.getByText('Xác thực thành công')).toBeInTheDocument()
    expect(statValue('Tổng giao dịch')).toContain('2')
    expect(statValue('Thành công')).toContain('1')
    expect(statValue('Bị từ chối')).toContain('1')
    expect(statValue('Tấn công phát hiện')).toContain('1')
    expect(screen.queryByText(/dữ liệu minh hoạ/i)).not.toBeInTheDocument()
  })

  it('shows an empty state linking to the Attack Simulator when there are no events', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/attacks/events')) {
          return ok({ items: [], total: 0, limit: 200, offset: 0 })
        }
        return ok({ items: [], total: 0, limit: 200, offset: 0 })
      }),
    )

    render(<DashboardPage />)

    expect(await screen.findByText(/chưa có sự kiện bảo mật/i)).toBeInTheDocument()
    expect(screen.getByText(/chưa có giao dịch nào/i)).toBeInTheDocument()
  })
})
