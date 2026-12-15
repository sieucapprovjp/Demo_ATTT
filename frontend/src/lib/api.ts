/**
 * Thin typed client for the Payment Security Lab API.
 *
 * The frontend never computes hashes, signatures or verification results:
 * it only renders what the backend returns.
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api'

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  })

  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`
    try {
      const body = (await response.json()) as { detail?: string }
      if (body?.detail) detail = body.detail
    } catch {
      // Response had no JSON body - keep the HTTP status text.
    }
    throw new ApiError(detail, response.status)
  }

  return (await response.json()) as T
}

export interface HealthResponse {
  status: 'ok' | 'degraded'
  service: string
  version: string
  database: { ok: boolean; error: string | null }
}

export const api = {
  health: () => request<HealthResponse>('/health'),
}
