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

  it('verifies one transaction through the dedicated endpoint', async () => {
    const fetchMock = mockFetch({
      json: async () => ({
        transaction_id: 'TX-2026-AAAA1111',
        verified: true,
        hash_matches: true,
        signature_valid: true,
      }),
    })

    const verify = await api.transactions.verify('TX-2026-AAAA1111')

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/transactions/TX-2026-AAAA1111/verify',
      expect.any(Object),
    )
    expect(verify.verified).toBe(true)
  })
})

describe('api.attacks', () => {
  it('posts only the tamper overrides', async () => {
    const fetchMock = mockFetch({
      json: async () => ({ attack: 'tampering', outcome: 'fail' }),
    })

    await api.attacks.tamper({ transaction_id: 'TX-2026-AAAA1111', amount: 999_999 })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/attacks/tamper')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({
      transaction_id: 'TX-2026-AAAA1111',
      amount: 999_999,
    })
  })

  it('treats the expected 409 reply as the replay report', async () => {
    const report = {
      attack_id: 'EV-2026-0001',
      transaction_id: 'TX-2026-AAAA1111',
      attack: 'replay',
      detail: 'Giao dịch đã được xử lý trước đó (replay bị từ chối)',
      outcome: 'fail',
      replayed: true,
      signature_valid: true,
      hash_matches: true,
      original_hash: 'a'.repeat(64),
      recomputed_hash: 'a'.repeat(64),
      original_signature: 'b'.repeat(64),
      expected_signature: 'b'.repeat(64),
      explanation: 'Chữ ký hợp lệ nhưng id/nonce đã xử lý.',
      security_status: 'replayed',
      transaction_status: 'rejected',
    }
    const fetchMock = mockFetch({
      ok: false,
      status: 409,
      statusText: 'Conflict',
      json: async () => report,
    })

    const result = await api.attacks.replay('TX-2026-AAAA1111')

    expect(result).toEqual(report)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/attacks/replay')
    expect(JSON.parse(String(init.body))).toEqual({ transaction_id: 'TX-2026-AAAA1111' })
  })

  it('still raises ApiError when replay fails for another reason', async () => {
    mockFetch({
      ok: false,
      status: 404,
      statusText: 'Not Found',
      json: async () => ({ detail: 'Không tìm thấy giao dịch' }),
    })

    await expect(api.attacks.replay('TX-MISSING')).rejects.toBeInstanceOf(ApiError)
  })

  it('lists events and reads one stored event report', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({ items: [], total: 0, limit: 50, offset: 0 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({ id: 'EV-1', report: { attack: 'tampering' } }),
      })
    vi.stubGlobal('fetch', fetchMock)

    await api.attacks.events.list({ limit: 20, offset: 5 })
    const detail = await api.attacks.events.get('EV-1')

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/attacks/events?limit=20&offset=5')
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/attacks/events/EV-1')
    expect(detail.id).toBe('EV-1')
  })
})
