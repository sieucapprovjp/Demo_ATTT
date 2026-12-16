import { useCallback, useEffect, useState } from 'react'

import { api, type SecurityEvent } from '../lib/api'

export type SecurityEventsState =
  | { kind: 'loading' }
  | { kind: 'ready'; items: SecurityEvent[]; total: number }
  | { kind: 'error'; message: string }

/** Loads the backend audit log of attack and verification events. */
export function useSecurityEvents(limit = 50) {
  const [state, setState] = useState<SecurityEventsState>({ kind: 'loading' })

  const load = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!silent) setState({ kind: 'loading' })
      try {
        const response = await api.attacks.events.list({ limit })
        setState({ kind: 'ready', items: response.items, total: response.total })
      } catch (error) {
        setState({
          kind: 'error',
          message: error instanceof Error ? error.message : 'Không tải được sự kiện bảo mật',
        })
      }
    },
    [limit],
  )

  useEffect(() => {
    // Fetching on mount is the effect's purpose; state is set after the
    // awaited request, not during render.
    // eslint-disable-next-line react/set-state-in-effect
    void load()
  }, [load])

  return { state, refresh: load }
}
