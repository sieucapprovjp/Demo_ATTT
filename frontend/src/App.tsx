import { Button, Spinner } from '@heroui/react'
import { useCallback, useEffect, useState } from 'react'

import { api, type HealthResponse } from './lib/api'

type ConnectionState =
  | { kind: 'loading' }
  | { kind: 'online'; health: HealthResponse }
  | { kind: 'offline'; message: string }

const STACK = [
  { layer: 'Frontend', items: 'React 19 · TypeScript · HeroUI v3 · Tailwind v4' },
  { layer: 'Charts & motion', items: 'Recharts · Motion' },
  { layer: 'Backend', items: 'FastAPI · SQLite · hashlib · hmac' },
  { layer: 'Testing', items: 'Pytest · Vitest' },
]

const PHASE_ZERO = [
  'Frontend scaffold (Vite + React + TypeScript)',
  'Backend scaffold (FastAPI application factory)',
  'SQLite database configured and initialised',
  'Shared project structure and git ignore rules',
  'Frontend ↔ backend connectivity verified',
]

function useBackendHealth() {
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
    // Pinging an external system on mount is exactly what effects are for;
    // the state update happens after the awaited request, not during render.
    // eslint-disable-next-line react/set-state-in-effect
    void load()
  }, [load])

  return { state, recheck }
}

function StatusDot({ tone }: { tone: 'ok' | 'warn' | 'bad' }) {
  const color =
    tone === 'ok' ? 'bg-emerald-400' : tone === 'warn' ? 'bg-amber-400' : 'bg-rose-500'
  return (
    <span className="relative flex size-2.5">
      <span className={`absolute inline-flex size-full animate-ping rounded-full ${color} opacity-60`} />
      <span className={`relative inline-flex size-2.5 rounded-full ${color}`} />
    </span>
  )
}

export default function App() {
  const { state, recheck } = useBackendHealth()

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-16">
        <header className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <StatusDot
              tone={state.kind === 'online' ? 'ok' : state.kind === 'loading' ? 'warn' : 'bad'}
            />
            <p className="text-sm font-medium tracking-widest text-default-500 uppercase">
              Phase 0 · Foundation
            </p>
          </div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Payment Security Lab
          </h1>
          <p className="max-w-2xl text-base text-default-600">
            Phòng thí nghiệm mô phỏng giao dịch thanh toán điện tử: SHA-256, HMAC-SHA256, giả lập
            tấn công và kiểm tra toàn vẹn. Toàn bộ dữ liệu là hư cấu — không kết nối ngân hàng thật.
          </p>
        </header>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-default-200 bg-surface p-5">
            <h2 className="mb-3 text-sm font-semibold tracking-wide text-default-500 uppercase">
              Backend
            </h2>
            {state.kind === 'loading' && (
              <div className="flex items-center gap-3 text-default-600">
                <Spinner size="sm" /> Đang kiểm tra kết nối…
              </div>
            )}
            {state.kind === 'online' && (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-default-500">Trạng thái</dt>
                  <dd className="font-medium text-emerald-400">online</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-default-500">Phiên bản</dt>
                  <dd className="font-medium">{state.health.version}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-default-500">SQLite</dt>
                  <dd className="font-medium text-emerald-400">
                    {state.health.database.ok ? 'connected' : 'error'}
                  </dd>
                </div>
              </dl>
            )}
            {state.kind === 'offline' && (
              <div className="space-y-3 text-sm">
                <p className="font-medium text-rose-400">Không kết nối được backend</p>
                <p className="font-mono-data text-xs text-default-500">{state.message}</p>
                <p className="text-default-500">
                  Chạy <code className="font-mono-data">uvicorn app.main:app --reload</code> trong
                  thư mục <code className="font-mono-data">backend/</code>.
                </p>
              </div>
            )}
            <Button className="mt-4" size="sm" variant="secondary" onPress={() => void recheck()}>
              Kiểm tra lại
            </Button>
          </div>

          <div className="rounded-2xl border border-default-200 bg-surface p-5">
            <h2 className="mb-3 text-sm font-semibold tracking-wide text-default-500 uppercase">
              Stack
            </h2>
            <dl className="space-y-2 text-sm">
              {STACK.map((row) => (
                <div key={row.layer} className="flex flex-col gap-0.5">
                  <dt className="text-default-500">{row.layer}</dt>
                  <dd className="font-medium">{row.items}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="rounded-2xl border border-default-200 bg-surface p-5">
          <h2 className="mb-3 text-sm font-semibold tracking-wide text-default-500 uppercase">
            Phase 0 checklist
          </h2>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {PHASE_ZERO.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-0.5 text-emerald-400">✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <p className="max-w-3xl text-xs leading-relaxed text-default-500">
          Educational simulation only. Không có thông tin thẻ, tài khoản hay dữ liệu tài chính thật;
          không được dùng cho môi trường production.
        </p>
      </div>
    </main>
  )
}
