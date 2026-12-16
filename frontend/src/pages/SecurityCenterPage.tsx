import { Alert, Button, Card, Chip, Spinner, Tabs } from '@heroui/react'
import { useEffect, useState } from 'react'

import { PageHeader } from '../components/PageHeader'
import { VerificationReport } from '../components/VerificationReport'
import { useSecurityEvents } from '../hooks/useSecurityEvents'
import { useTransactions } from '../hooks/useTransactions'
import {
  api,
  type SecurityEventDetail,
  type Transaction,
  type TransactionVerification,
} from '../lib/api'
import { formatDateTime } from '../lib/format'
import {
  replayReportData,
  tamperReportData,
  verifyReportData,
  type VerificationReportData,
} from '../lib/reports'

type EventDetailState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; event: SecurityEventDetail; transaction: Transaction | null }
  | { kind: 'error'; message: string }

function AttackReportsPanel() {
  const { state, refresh } = useSecurityEvents()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<EventDetailState>({ kind: 'idle' })

  const events = state.kind === 'ready' ? state.items : []
  const activeId =
    selectedId && events.some((event) => event.id === selectedId)
      ? selectedId
      : (events[0]?.id ?? null)

  useEffect(() => {
    if (!activeId) {
      // eslint-disable-next-line react/set-state-in-effect
      setDetail({ kind: 'idle' })
      return
    }
    let cancelled = false
    // eslint-disable-next-line react/set-state-in-effect
    setDetail({ kind: 'loading' })
    void (async () => {
      try {
        const event = await api.attacks.events.get(activeId)
        let transaction: Transaction | null = null
        if (event.report?.attack === 'replay') {
          try {
            transaction = await api.transactions.get(event.transaction_id)
          } catch {
            transaction = null
          }
        }
        if (!cancelled) setDetail({ kind: 'ready', event, transaction })
      } catch (error) {
        if (!cancelled) {
          setDetail({
            kind: 'error',
            message: error instanceof Error ? error.message : 'Không tải được báo cáo',
          })
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [activeId])

  if (state.kind === 'loading') {
    return (
      <Card>
        <Card.Content>
          <div className="flex items-center gap-3 py-8 text-sm text-muted">
            <Spinner size="sm" /> Đang tải lịch sử sự kiện bảo mật…
          </div>
        </Card.Content>
      </Card>
    )
  }

  if (state.kind === 'error') {
    return (
      <Alert status="danger">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>Không tải được sự kiện bảo mật</Alert.Title>
          <Alert.Description>{state.message}</Alert.Description>
          <div className="mt-3">
            <Button size="sm" variant="secondary" onPress={() => void refresh()}>
              Thử lại
            </Button>
          </div>
        </Alert.Content>
      </Alert>
    )
  }

  if (state.items.length === 0) {
    return (
      <Card>
        <Card.Header>
          <Card.Title>Chưa có báo cáo tấn công</Card.Title>
          <Card.Description>
            Chạy một kịch bản trong{' '}
            <a className="font-medium text-accent underline underline-offset-4" href="#/attack">
              Attack Simulator
            </a>{' '}
            để backend ghi security event kèm báo cáo PASS/FAIL đầy đủ.
          </Card.Description>
        </Card.Header>
      </Card>
    )
  }

  let report: VerificationReportData | null = null
  if (detail.kind === 'ready' && detail.event.report) {
    report =
      detail.event.report.attack === 'tampering'
        ? tamperReportData(detail.event.report, true)
        : replayReportData(detail.event.report, detail.transaction)
  }

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <Card.Header>
          <Card.Title>Sự kiện bảo mật đã ghi nhận</Card.Title>
          <Card.Description>
            {state.total} sự kiện · chọn một sự kiện để xem báo cáo đầy đủ do backend lưu
          </Card.Description>
        </Card.Header>
        <Card.Content>
          <div className="flex flex-col gap-2">
            {state.items.map((event) => {
              const isActive = event.id === activeId
              return (
                <button
                  key={event.id}
                  aria-pressed={isActive}
                  type="button"
                  onClick={() => setSelectedId(event.id)}
                  className={[
                    'flex flex-col gap-1 rounded-xl border p-3 text-left transition-colors sm:flex-row sm:items-center sm:justify-between',
                    isActive
                      ? 'border-accent bg-accent-soft'
                      : 'border-border hover:border-accent',
                  ].join(' ')}
                >
                  <span className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 size-2 shrink-0 rounded-full ${
                        event.outcome === 'pass' ? 'bg-success' : 'bg-danger'
                      }`}
                    />
                    <span className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium">{event.title}</span>
                      <span className="text-xs leading-relaxed text-muted">{event.detail}</span>
                      <span className="font-mono-data text-[11px] text-muted">
                        {event.transaction_id} · {formatDateTime(event.created_at)}
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 pl-4 sm:pl-0">
                    <Chip color="default" size="sm" variant="soft">
                      {event.kind === 'tampering' ? 'TAMPERING' : event.kind.toUpperCase()}
                    </Chip>
                    <Chip
                      color={event.outcome === 'pass' ? 'success' : 'danger'}
                      size="sm"
                      variant="soft"
                    >
                      {event.outcome.toUpperCase()}
                    </Chip>
                  </span>
                </button>
              )
            })}
          </div>
        </Card.Content>
      </Card>

      {detail.kind === 'loading' && (
        <Card>
          <Card.Content>
            <div className="flex items-center gap-3 py-6 text-sm text-muted">
              <Spinner size="sm" /> Đang tải báo cáo chi tiết…
            </div>
          </Card.Content>
        </Card>
      )}

      {detail.kind === 'error' && (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Không tải được báo cáo</Alert.Title>
            <Alert.Description>{detail.message}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {detail.kind === 'ready' && !detail.event.report && (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Sự kiện không có báo cáo chi tiết</Alert.Title>
            <Alert.Description>{detail.event.detail}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {detail.kind === 'ready' && report && <VerificationReport report={report} />}
    </div>
  )
}

function VerifyTransactionPanel() {
  const { state } = useTransactions()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [verifyState, setVerifyState] = useState<
    | { kind: 'idle' }
    | { kind: 'loading' }
    | { kind: 'ready'; result: TransactionVerification; transaction: Transaction }
    | { kind: 'error'; message: string }
  >({ kind: 'idle' })

  const items = state.kind === 'ready' ? state.items : []
  const active =
    items.find((transaction) => transaction.id === selectedId) ?? items[0] ?? null

  useEffect(() => {
    if (!active) {
      // eslint-disable-next-line react/set-state-in-effect
      setVerifyState({ kind: 'idle' })
      return
    }
    let cancelled = false
    // eslint-disable-next-line react/set-state-in-effect
    setVerifyState({ kind: 'loading' })
    void (async () => {
      try {
        const result = await api.transactions.verify(active.id)
        if (!cancelled) setVerifyState({ kind: 'ready', result, transaction: active })
      } catch (error) {
        if (!cancelled) {
          setVerifyState({
            kind: 'error',
            message: error instanceof Error ? error.message : 'Không xác thực được giao dịch',
          })
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [active])

  if (state.kind === 'loading') {
    return (
      <Card>
        <Card.Content>
          <div className="flex items-center gap-3 py-8 text-sm text-muted">
            <Spinner size="sm" /> Đang tải danh sách giao dịch…
          </div>
        </Card.Content>
      </Card>
    )
  }

  if (state.kind === 'error') {
    return (
      <Alert status="danger">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>Không tải được danh sách giao dịch</Alert.Title>
          <Alert.Description>{state.message}</Alert.Description>
        </Alert.Content>
      </Alert>
    )
  }

  if (items.length === 0 || !active) {
    return (
      <Card>
        <Card.Header>
          <Card.Title>Chưa có giao dịch để xác thực</Card.Title>
          <Card.Description>
            Tạo giao dịch trong{' '}
            <a
              className="font-medium text-accent underline underline-offset-4"
              href="#/payment"
            >
              Payment Simulator
            </a>{' '}
            rồi quay lại kiểm tra toàn vẹn.
          </Card.Description>
        </Card.Header>
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <Card.Header>
          <Card.Title>Chọn giao dịch cần xác thực</Card.Title>
          <Card.Description>
            Backend tính lại SHA-256 và kiểm tra HMAC-SHA256 trên canonical payload đã lưu
          </Card.Description>
        </Card.Header>
        <Card.Content>
          <div className="flex flex-wrap gap-2">
            {items.map((transaction) => {
              const isActive = transaction.id === active.id
              return (
                <button
                  key={transaction.id}
                  aria-pressed={isActive}
                  type="button"
                  onClick={() => setSelectedId(transaction.id)}
                  className={[
                    'rounded-lg border px-3 py-1.5 font-mono-data text-xs transition-colors',
                    isActive
                      ? 'border-accent bg-accent-soft text-foreground'
                      : 'border-border text-muted hover:border-accent hover:text-foreground',
                  ].join(' ')}
                >
                  {transaction.id}
                </button>
              )
            })}
          </div>
        </Card.Content>
      </Card>

      {verifyState.kind === 'loading' && (
        <Card>
          <Card.Content>
            <div className="flex items-center gap-3 py-6 text-sm text-muted">
              <Spinner size="sm" /> Backend đang tính lại hash và xác thực chữ ký…
            </div>
          </Card.Content>
        </Card>
      )}

      {verifyState.kind === 'error' && (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Không xác thực được giao dịch</Alert.Title>
            <Alert.Description>{verifyState.message}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {verifyState.kind === 'ready' && (
        <VerificationReport
          report={verifyReportData(verifyState.result, verifyState.transaction)}
        />
      )}
    </div>
  )
}

export function SecurityCenterPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="F05 · Security Center"
        title="Trung tâm phân tích bảo mật"
        description="Đối chiếu dữ liệu gốc với dữ liệu sau khi bị can thiệp: hash tương ứng, HMAC gốc và HMAC backend tính lại trên dữ liệu hiện tại, kèm kết luận PASS/FAIL."
      />

      <Tabs defaultSelectedKey="reports">
        <Tabs.ListContainer>
          <Tabs.List aria-label="Chế độ phân tích bảo mật">
            <Tabs.Tab id="reports">
              Báo cáo tấn công
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="verify">
              Xác thực giao dịch gốc
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>

        <Tabs.Panel className="pt-5" id="reports">
          <AttackReportsPanel />
        </Tabs.Panel>

        <Tabs.Panel className="pt-5" id="verify">
          <VerifyTransactionPanel />
        </Tabs.Panel>
      </Tabs>
    </div>
  )
}
