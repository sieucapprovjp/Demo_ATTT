import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AttackPage } from './AttackPage'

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

const TAMPER_RESPONSE = {
  attack_id: 'EV-2026-TAMPER01',
  transaction_id: TRANSACTION.id,
  attack: 'tampering',
  outcome: 'fail',
  verified: false,
  hash_matches: false,
  signature_valid: false,
  original_hash: '1'.repeat(64),
  recomputed_hash: '2'.repeat(64),
  original_signature: '3'.repeat(64),
  expected_signature: '4'.repeat(64),
  original_data: {
    id: TRANSACTION.id,
    sender: TRANSACTION.sender,
    receiver: TRANSACTION.receiver,
    amount: TRANSACTION.amount,
    description: TRANSACTION.description,
    created_at: TRANSACTION.created_at,
  },
  modified_data: {
    id: TRANSACTION.id,
    sender: TRANSACTION.sender,
    receiver: TRANSACTION.receiver,
    amount: 999_999,
    description: TRANSACTION.description,
    created_at: TRANSACTION.created_at,
  },
  fields: [
    { field: 'sender', original: 'Nguyễn An', modified: 'Nguyễn An' },
    { field: 'receiver', original: 'Trần Bình', modified: 'Trần Bình' },
    { field: 'amount', original: '250000', modified: '999999' },
    { field: 'description', original: TRANSACTION.description, modified: TRANSACTION.description },
  ],
  explanation: 'Dữ liệu đã bị sửa (amount) nhưng vẫn giữ chữ ký gốc.',
  security_status: 'tampered',
  transaction_status: 'rejected',
}

const REPLAY_RESPONSE = {
  attack_id: 'EV-2026-REPLAY01',
  transaction_id: TRANSACTION.id,
  attack: 'replay',
  detail: 'Giao dịch đã được xử lý trước đó (replay bị từ chối)',
  outcome: 'fail',
  replayed: true,
  signature_valid: true,
  hash_matches: true,
  original_hash: '1'.repeat(64),
  recomputed_hash: '1'.repeat(64),
  original_signature: '3'.repeat(64),
  expected_signature: '3'.repeat(64),
  explanation: 'Chữ ký vẫn hợp lệ nhưng transaction_id/nonce đã được xử lý.',
  security_status: 'replayed',
  transaction_status: 'rejected',
}

function ok(body: unknown, status = 200) {
  return {
    ok: true,
    status,
    statusText: 'OK',
    json: async () => body,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AttackPage', () => {
  it('shows an empty state when no transaction exists yet', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(ok({ items: [], total: 0, limit: 50, offset: 0 })),
    )

    render(<AttackPage />)

    expect(await screen.findByText(/chưa có giao dịch để tấn công/i)).toBeInTheDocument()
  })

  it('sends only changed fields and renders the backend PASS/FAIL report', async () => {
    const user = userEvent.setup()
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/attacks/tamper') && init?.method === 'POST') {
        return ok(TAMPER_RESPONSE)
      }
      return ok({ items: [TRANSACTION], total: 1, limit: 50, offset: 0 })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<AttackPage />)
    expect(await screen.findByText(TRANSACTION.id)).toBeInTheDocument()

    const amountInput = screen.getByLabelText('Số tiền bị sửa')
    await user.clear(amountInput)
    await user.type(amountInput, '999999')
    await user.click(screen.getByRole('button', { name: /gửi giao dịch bị sửa/i }))

    expect(await screen.findByText(/FAIL – Dữ liệu đã bị thay đổi/i)).toBeInTheDocument()
    expect(screen.getByText('1'.repeat(64))).toBeInTheDocument()
    expect(screen.getByText('2'.repeat(64))).toBeInTheDocument()
    expect(screen.getByText('3'.repeat(64))).toBeInTheDocument()
    expect(screen.getByText('4'.repeat(64))).toBeInTheDocument()
    expect(screen.getByText(/Dữ liệu đã bị sửa \(amount\)/i)).toBeInTheDocument()
    expect(screen.getAllByText('TAMPERED').length).toBeGreaterThan(0)

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url).includes('/attacks/tamper') && (init as RequestInit)?.method === 'POST',
    )
    expect(postCall).toBeTruthy()
    if (!postCall) throw new Error('POST /attacks/tamper was not called')
    const body = JSON.parse(String((postCall[1] as RequestInit).body)) as Record<string, unknown>
    expect(body).toEqual({ transaction_id: TRANSACTION.id, amount: 999_999 })
  })

  it('requires at least one modified field before calling the backend', async () => {
    const user = userEvent.setup()
    const fetchMock = vi.fn().mockResolvedValue(
      ok({ items: [TRANSACTION], total: 1, limit: 50, offset: 0 }),
    )
    vi.stubGlobal('fetch', fetchMock)

    render(<AttackPage />)
    await screen.findByText(TRANSACTION.id)

    await user.click(screen.getByRole('button', { name: /gửi giao dịch bị sửa/i }))

    expect(
      await screen.findByText(/hãy sửa ít nhất một trường để mô phỏng tampering/i),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([, init]) => (init as RequestInit)?.method === 'POST'),
      ).toBe(false),
    )
  })

  it('treats the 409 replay response as a FAIL report', async () => {
    const user = userEvent.setup()
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/attacks/replay') && init?.method === 'POST') {
        return {
          ok: false,
          status: 409,
          statusText: 'Conflict',
          json: async () => REPLAY_RESPONSE,
        }
      }
      return ok({ items: [TRANSACTION], total: 1, limit: 50, offset: 0 })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<AttackPage />)
    await screen.findByText(TRANSACTION.id)

    await user.click(screen.getByRole('tab', { name: /replay attack/i }))
    await user.click(await screen.findByRole('button', { name: /gửi lại giao dịch/i }))

    expect(
      await screen.findByText(/FAIL – Giao dịch replay bị từ chối \(409\)/i),
    ).toBeInTheDocument()
    expect(screen.getAllByText('REPLAY').length).toBeGreaterThan(0)
    expect(screen.getByText(/chữ ký vẫn hợp lệ nhưng transaction_id\/nonce/i)).toBeInTheDocument()
  })
})
