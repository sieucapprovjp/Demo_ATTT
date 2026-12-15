import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import App from './App'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('App shell', () => {
  it('renders the Phase 0 foundation page and backend status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({
          status: 'ok',
          service: 'Payment Security Lab API',
          version: '0.1.0',
          database: { ok: true, error: null },
        }),
      }),
    )

    render(<App />)

    expect(screen.getByRole('heading', { name: /payment security lab/i })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('online')).toBeInTheDocument())
    expect(screen.getByText('connected')).toBeInTheDocument()
  })
})
