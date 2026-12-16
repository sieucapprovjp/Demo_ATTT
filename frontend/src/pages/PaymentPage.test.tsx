import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PaymentPage } from './PaymentPage'

const CREATED_TRANSACTION = {
  id: 'TX-2026-ABCD1234',
  sender: 'Nguyễn An',
  receiver: 'Trần Bình',
  amount: 250_000,
  description: 'Học phí lớp ATTT',
  security_status: 'verified',
  transaction_status: 'accepted',
  created_at: '2026-12-15T09:12:00+00:00',
}

function mockCreate() {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 201,
    statusText: 'Created',
    json: async () => CREATED_TRANSACTION,
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Người gửi'), 'Nguyễn An')
  await user.type(screen.getByLabelText('Người nhận'), 'Trần Bình')
  await user.type(screen.getByLabelText(/số tiền/i), '250000')
  await user.type(screen.getByLabelText('Mô tả'), 'Học phí lớp ATTT')
}

describe('PaymentPage', () => {
  it('blocks submission when required fields are empty', async () => {
    const user = userEvent.setup()
    mockCreate()
    render(<PaymentPage />)

    await user.click(screen.getByRole('button', { name: /tạo giao dịch/i }))

    expect(screen.getByText('Nhập tên người gửi')).toBeInTheDocument()
    expect(screen.getByText('Nhập tên người nhận')).toBeInTheDocument()
    expect(screen.getByText('Nhập số tiền')).toBeInTheDocument()
    expect(screen.queryByText(/đã tạo giao dịch/i)).not.toBeInTheDocument()
  })

  it('rejects a non-positive amount', async () => {
    const user = userEvent.setup()
    mockCreate()
    render(<PaymentPage />)

    await user.type(screen.getByLabelText('Người gửi'), 'Nguyễn An')
    await user.type(screen.getByLabelText('Người nhận'), 'Trần Bình')
    await user.type(screen.getByLabelText(/số tiền/i), '0')
    await user.type(screen.getByLabelText('Mô tả'), 'Học phí')
    await user.click(screen.getByRole('button', { name: /tạo giao dịch/i }))

    expect(screen.getByText('Số tiền phải là số nguyên dương')).toBeInTheDocument()
  })

  it('rejects a fractional amount before calling the backend', async () => {
    const user = userEvent.setup()
    const fetchMock = mockCreate()
    render(<PaymentPage />)

    await user.type(screen.getByLabelText('Người gửi'), 'Nguyễn An')
    await user.type(screen.getByLabelText('Người nhận'), 'Trần Bình')
    await user.type(screen.getByLabelText(/số tiền/i), '2500.5')
    await user.type(screen.getByLabelText('Mô tả'), 'Học phí')
    await user.click(screen.getByRole('button', { name: /tạo giao dịch/i }))

    expect(screen.getByText('Số tiền phải là số nguyên dương')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects the same sender and receiver', async () => {
    const user = userEvent.setup()
    mockCreate()
    render(<PaymentPage />)

    await user.type(screen.getByLabelText('Người gửi'), 'Nguyễn An')
    await user.type(screen.getByLabelText('Người nhận'), 'Nguyễn An')
    await user.type(screen.getByLabelText(/số tiền/i), '1000')
    await user.type(screen.getByLabelText('Mô tả'), 'Test')
    await user.click(screen.getByRole('button', { name: /tạo giao dịch/i }))

    expect(screen.getByText('Người nhận phải khác người gửi')).toBeInTheDocument()
  })

  it('posts only business fields and shows the stored transaction', async () => {
    const user = userEvent.setup()
    const fetchMock = mockCreate()
    render(<PaymentPage />)

    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: /tạo giao dịch/i }))

    expect(await screen.findByText(/đã tạo giao dịch TX-2026-ABCD1234/i)).toBeInTheDocument()
    expect(screen.getByText('TX-2026-ABCD1234')).toBeInTheDocument()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/transactions')
    expect(init.method).toBe('POST')

    const body = JSON.parse(String(init.body)) as Record<string, unknown>
    expect(Object.keys(body).sort()).toEqual(['amount', 'description', 'receiver', 'sender'])
    expect(body).toEqual({
      sender: 'Nguyễn An',
      receiver: 'Trần Bình',
      amount: 250_000,
      description: 'Học phí lớp ATTT',
    })
  })

  it('surfaces a backend validation error and keeps the form data', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        statusText: 'Unprocessable Content',
        json: async () => ({ detail: [{ msg: 'Người nhận phải khác người gửi' }] }),
      }),
    )
    render(<PaymentPage />)

    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: /tạo giao dịch/i }))

    expect(await screen.findByText('Không tạo được giao dịch')).toBeInTheDocument()
    expect(screen.getByText('Người nhận phải khác người gửi')).toBeInTheDocument()
    expect(screen.getByLabelText('Người gửi')).toHaveValue('Nguyễn An')
  })
})
