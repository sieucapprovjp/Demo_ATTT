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
