import { useCallback, useEffect, useState } from 'react'

import { api, type HealthResponse } from '../lib/api'

export type ConnectionState =
  | { kind: 'loading' }
  | { kind: 'online'; health: HealthResponse }
  | { kind: 'offline'; message: string }

export function useBackendHealth() {
  const [state, setState] = useState<ConnectionState>({ kind: 'loading' })

  const load = useCallback(async () => {
    try {
      const health = await api.health()
      setState({ kind: 'online', health })
    } catch (error) {
      setState({
        kind: 'offline',
        message: error instanceof Error ? error.message : 'Unknown error',
      })
    }
  }, [])

  const recheck = useCallback(() => {
    setState({ kind: 'loading' })
    void load()
  }, [load])

  useEffect(() => {
    // Pinging the backend on mount is the effect's purpose; the state update
    // happens after the awaited request rather than during render.
    // eslint-disable-next-line react/set-state-in-effect
    void load()
  }, [load])

  return { state, recheck }
}
