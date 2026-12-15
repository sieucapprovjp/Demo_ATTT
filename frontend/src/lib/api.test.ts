import { describe, expect, it, vi, afterEach } from 'vitest'

import { ApiError, api } from './api'

function mockFetch(response: Partial<Response> & { json?: () => unknown }) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ({}),
    ...response,
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('api.health', () => {
  it('calls the health endpoint through the /api prefix', async () => {
    const fetchMock = mockFetch({
      json: async () => ({
        status: 'ok',
        service: 'Payment Security Lab API',
        version: '0.1.0',
        database: { ok: true, error: null },
      }),
    })

    const health = await api.health()

    expect(fetchMock).toHaveBeenCalledWith('/api/health', expect.any(Object))
    expect(health.status).toBe('ok')
    expect(health.database.ok).toBe(true)
  })

  it('raises ApiError with the backend detail message', async () => {
    mockFetch({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
      json: async () => ({ detail: 'database unavailable' }),
    })

    await expect(api.health()).rejects.toBeInstanceOf(ApiError)
    await expect(api.health()).rejects.toThrow('database unavailable')
  })
})

describe('api.transactions', () => {
  it('lists transactions with pagination parameters', async () => {
    const fetchMock = mockFetch({
      json: async () => ({ items: [], total: 7, limit: 10, offset: 20 }),
    })

    const page = await api.transactions.list({ limit: 10, offset: 20 })

    expect(fetchMock).toHaveBeenCalledWith('/api/transactions?limit=10&offset=20', expect.any(Object))
    expect(page.total).toBe(7)
  })

  it('posts only the transaction input', async () => {
    const fetchMock = mockFetch({
      status: 201,
      statusText: 'Created',
      json: async () => ({ id: 'TX-2026-AAAA1111' }),
    })

    await api.transactions.create({
      sender: 'Nguyễn An',
      receiver: 'Trần Bình',
      amount: 250_000,
      description: 'Học phí',
    })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/transactions')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({
      sender: 'Nguyễn An',
      receiver: 'Trần Bình',
      amount: 250_000,
      description: 'Học phí',
    })
  })

  it('joins FastAPI validation messages from a 422 response', async () => {
    mockFetch({
      ok: false,
      status: 422,
      statusText: 'Unprocessable Content',
      json: async () => ({
        detail: [{ msg: 'Số tiền phải lớn hơn 0' }, { msg: 'Người nhận phải khác người gửi' }],
      }),
    })

    await expect(
      api.transactions.create({
        sender: 'Nguyễn An',
        receiver: 'Nguyễn An',
        amount: 0,
        description: '',
      }),
    ).rejects.toThrow('Số tiền phải lớn hơn 0; Người nhận phải khác người gửi')
  })
})
