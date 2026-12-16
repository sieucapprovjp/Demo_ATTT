/**
 * Thin typed client for the Payment Security Lab API.
 *
 * The frontend never computes hashes, signatures or verification results:
 * it only renders what the backend returns.
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api'

export class ApiError extends Error {
  readonly status: number
  /** Parsed JSON body when the backend returned one (useful for 409 reports). */
  readonly payload: unknown

  constructor(message: string, status: number, payload?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.payload = payload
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
    let payload: unknown
    try {
      payload = await response.json()
      detail = extractDetail((payload as { detail?: unknown })?.detail) ?? detail
    } catch {
      // Response had no JSON body - keep the HTTP status text.
    }
    throw new ApiError(detail, response.status, payload)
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

export interface TransactionVerification {
  transaction_id: string
  verified: boolean
  hash_matches: boolean
  signature_valid: boolean
  original_hash: string | null
  recomputed_hash: string
  original_signature: string | null
  canonical_payload: string
  explanation: string
  security_status: SecurityStatus
  transaction_status: TransactionStatus
}

export interface TransactionSnapshot {
  id: string
  sender: string
  receiver: string
  amount: number
  description: string
  created_at: string
}

export interface FieldChange {
  field: string
  original: string
  modified: string
}

export type AttackKind = 'tampering' | 'replay' | 'verify'
export type AttackOutcome = 'pass' | 'fail'

/** Only business overrides: the backend keeps the original signature. */
export interface TamperAttackInput {
  transaction_id: string
  sender?: string
  receiver?: string
  amount?: number
  description?: string
}

export interface TamperAttackResponse {
  attack_id: string
  transaction_id: string
  attack: 'tampering'
  outcome: AttackOutcome
  verified: boolean
  hash_matches: boolean
  signature_valid: boolean
  original_hash: string | null
  recomputed_hash: string
  original_signature: string | null
  expected_signature: string
  original_data: TransactionSnapshot
  modified_data: TransactionSnapshot
  fields: FieldChange[]
  explanation: string
  security_status: SecurityStatus
  transaction_status: TransactionStatus
}

export interface ReplayAttackResponse {
  attack_id: string
  transaction_id: string
  attack: 'replay'
  detail: string
  outcome: 'fail'
  replayed: true
  signature_valid: boolean
  hash_matches: boolean
  original_hash: string | null
  recomputed_hash: string
  original_signature: string | null
  expected_signature: string
  explanation: string
  security_status: SecurityStatus
  transaction_status: TransactionStatus
}

export type AttackReport = TamperAttackResponse | ReplayAttackResponse

export interface SecurityEvent {
  id: string
  kind: AttackKind
  transaction_id: string
  title: string
  detail: string
  outcome: AttackOutcome
  created_at: string
}

export interface SecurityEventDetail extends SecurityEvent {
  report: AttackReport | null
}

export interface SecurityEventListResponse {
  items: SecurityEvent[]
  total: number
  limit: number
  offset: number
}

function isReplayAttackResponse(value: unknown): value is ReplayAttackResponse {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<ReplayAttackResponse>
  return (
    candidate.attack === 'replay' &&
    typeof candidate.transaction_id === 'string' &&
    typeof candidate.explanation === 'string' &&
    typeof candidate.signature_valid === 'boolean'
  )
}

export const api = {
  health: () => request<HealthResponse>('/health'),

  transactions: {
    list: ({ limit = 50, offset = 0 }: { limit?: number; offset?: number } = {}) =>
      request<TransactionListResponse>(`/transactions?limit=${limit}&offset=${offset}`),

    get: (transactionId: string) =>
      request<Transaction>(`/transactions/${encodeURIComponent(transactionId)}`),

    verify: (transactionId: string) =>
      request<TransactionVerification>(
        `/transactions/${encodeURIComponent(transactionId)}/verify`,
      ),

    create: (input: TransactionInput) =>
      request<Transaction>('/transactions', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
  },

  attacks: {
    tamper: (input: TamperAttackInput) =>
      request<TamperAttackResponse>('/attacks/tamper', {
        method: 'POST',
        body: JSON.stringify(input),
      }),

    /**
     * The backend rejects every replay with HTTP 409 and still returns the
     * full report body. That expected 409 is the successful outcome here.
     */
    replay: async (transactionId: string): Promise<ReplayAttackResponse> => {
      try {
        return await request<ReplayAttackResponse>('/attacks/replay', {
          method: 'POST',
          body: JSON.stringify({ transaction_id: transactionId }),
        })
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.status === 409 &&
          isReplayAttackResponse(error.payload)
        ) {
          return error.payload
        }
        throw error
      }
    },

    events: {
      list: ({ limit = 50, offset = 0 }: { limit?: number; offset?: number } = {}) =>
        request<SecurityEventListResponse>(`/attacks/events?limit=${limit}&offset=${offset}`),

      get: (eventId: string) =>
        request<SecurityEventDetail>(`/attacks/events/${encodeURIComponent(eventId)}`),
    },
  },
}
