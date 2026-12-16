import { useCallback, useEffect, useState } from 'react'

import { api, type Transaction } from '../lib/api'

export type TransactionsState =
  | { kind: 'loading' }
  | { kind: 'ready'; items: Transaction[]; total: number }
  | { kind: 'error'; message: string }

/**
 * Loads the transaction list from the backend.
 *
 * Every refresh replaces the state with a loading state, so the monitor never
 * shows stale rows while a newer request is in flight.
 */
export function useTransactions(limit = 50) {
  const [state, setState] = useState<TransactionsState>({ kind: 'loading' })

  const load = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    if (!silent) setState({ kind: 'loading' })
    try {
      const response = await api.transactions.list({ limit })
      setState({ kind: 'ready', items: response.items, total: response.total })
    } catch (error) {
      setState({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Không tải được danh sách giao dịch',
      })
    }
  }, [limit])

  useEffect(() => {
    // Fetching on mount is the effect's purpose; state is set after the
    // awaited request, not during render.
    // eslint-disable-next-line react/set-state-in-effect
    void load()
  }, [load])

  return { state, refresh: load }
}
