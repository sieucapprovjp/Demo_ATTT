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

interface ValidationIssue {
  msg?: string
  loc?: (string | number)[]
}

/** FastAPI returns a string for HTTPException and an array for 422 errors. */
function extractDetail(detail: unknown): string | null {
  if (typeof detail === 'string' && detail.trim()) return detail

  if (Array.isArray(detail)) {
    const messages = detail
      .map((issue) => (issue as ValidationIssue)?.msg)
      .filter((msg): msg is string => Boolean(msg))
    if (messages.length > 0) return messages.join('; ')
  }

  return null
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  })

  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`
    try {
      const body = (await response.json()) as { detail?: unknown }
      detail = extractDetail(body?.detail) ?? detail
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

/** Backend-owned states. Never set these from client input. */
export type SecurityStatus = 'pending' | 'verified' | 'tampered' | 'replayed'
export type TransactionStatus = 'pending' | 'accepted' | 'rejected'

export interface Transaction {
  id: string
  sender: string
  receiver: string
  amount: number
  description: string
  security_status: SecurityStatus
  transaction_status: TransactionStatus
  created_at: string
}

/** Only business fields: the backend generates id, nonce and statuses. */
export interface TransactionInput {
  sender: string
  receiver: string
  amount: number
  description: string
}

export interface TransactionListResponse {
  items: Transaction[]
  total: number
  limit: number
  offset: number
}

export const api = {
  health: () => request<HealthResponse>('/health'),

  transactions: {
    list: ({ limit = 50, offset = 0 }: { limit?: number; offset?: number } = {}) =>
      request<TransactionListResponse>(`/transactions?limit=${limit}&offset=${offset}`),

    get: (transactionId: string) =>
      request<Transaction>(`/transactions/${encodeURIComponent(transactionId)}`),

    create: (input: TransactionInput) =>
      request<Transaction>('/transactions', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
  },
}
