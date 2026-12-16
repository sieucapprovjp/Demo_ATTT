import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import App from './App'

function stubApi() {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/attacks/events')) {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => ({ items: [], total: 0, limit: 50, offset: 0 }),
        }
      }
      if (url.includes('/transactions')) {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => ({ items: [], total: 0, limit: 50, offset: 0 }),
        }
      }
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({
          status: 'ok',
          service: 'Payment Security Lab API',
          version: '0.1.0',
          database: { ok: true, error: null },
        }),
      }
    }),
  )
}

beforeEach(() => {
  window.location.hash = ''
  stubApi()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('App shell', () => {
  it('opens on the dashboard and reports backend health', async () => {
    render(<App />)

    expect(
      screen.getByRole('heading', { name: /tổng quan hệ thống thanh toán/i }),
    ).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(/backend online/i)).toBeInTheDocument())
    expect(screen.getByText(/sqlite connected/i)).toBeInTheDocument()
  })

  it('navigates between sections from the sidebar', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: /payment simulator/i }))
    expect(screen.getByRole('heading', { name: /tạo giao dịch mô phỏng/i })).toBeInTheDocument()
    expect(window.location.hash).toBe('#/payment')

    await user.click(screen.getByRole('button', { name: /attack simulator/i }))
    expect(screen.getByRole('heading', { name: /giả lập tấn công/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /security center/i }))
    expect(screen.getByRole('heading', { name: /trung tâm phân tích bảo mật/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /transaction monitor/i }))
    expect(screen.getByRole('heading', { name: /danh sách giao dịch/i })).toBeInTheDocument()
  })

  it('restores the section from the URL hash', () => {
    window.location.hash = '#/transactions'
    render(<App />)

    expect(screen.getByRole('heading', { name: /danh sách giao dịch/i })).toBeInTheDocument()
  })
})
