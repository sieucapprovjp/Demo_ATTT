import { Alert, Button, Card, Spinner } from '@heroui/react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { PageHeader } from '../components/PageHeader'
import { StatCard } from '../components/StatCard'
import { useSecurityEvents } from '../hooks/useSecurityEvents'
import { useTransactions } from '../hooks/useTransactions'
import type { SecurityEvent, Transaction } from '../lib/api'
import { formatDateTime } from '../lib/format'

const KIND_LABEL: Record<SecurityEvent['kind'], string> = {
  tampering: 'Tampering',
  replay: 'Replay',
  verify: 'Verify',
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

/** Buckets transactions into the last six calendar days for the area chart. */
function buildActivity(transactions: Transaction[]) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const buckets = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(today)
    date.setDate(today.getDate() - (5 - index))
    return {
      key: dayKey(date),
      label: `${date.getDate()}/${date.getMonth() + 1}`,
      verified: 0,
      rejected: 0,
    }
  })

  for (const transaction of transactions) {
    const created = new Date(transaction.created_at)
    if (Number.isNaN(created.getTime())) continue
    const bucket = buckets.find((item) => item.key === dayKey(created))
    if (!bucket) continue
    if (transaction.transaction_status === 'accepted') bucket.verified += 1
    else if (transaction.transaction_status === 'rejected') bucket.rejected += 1
  }

  return buckets.map(({ label, verified, rejected }) => ({ label, verified, rejected }))
}

function EventRow({ event }: { event: SecurityEvent }) {
  const tone = event.outcome === 'pass' ? 'bg-success' : 'bg-danger'
  return (
    <li className="flex gap-3 border-b border-separator py-3 last:border-b-0">
      <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${tone}`} />
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium">{event.title}</p>
        <p className="text-xs leading-relaxed text-muted">{event.detail}</p>
        <p className="font-mono-data text-[11px] text-muted">
          {KIND_LABEL[event.kind]} · {formatDateTime(event.created_at)}
        </p>
      </div>
    </li>
  )
}

export function DashboardPage() {
  const transactions = useTransactions(200)
  const events = useSecurityEvents(200)

  const txItems = transactions.state.kind === 'ready' ? transactions.state.items : []
  const eventItems = events.state.kind === 'ready' ? events.state.items : []
  const loading =
    transactions.state.kind === 'loading' || events.state.kind === 'loading'
  const errorMessage =
    transactions.state.kind === 'error'
      ? transactions.state.message
      : events.state.kind === 'error'
        ? events.state.message
        : null

  const stats = {
    totalTransactions:
      transactions.state.kind === 'ready' ? transactions.state.total : 0,
    successfulTransactions: txItems.filter((item) => item.transaction_status === 'accepted')
      .length,
    rejectedTransactions: txItems.filter((item) => item.transaction_status === 'rejected')
      .length,
    detectedAttacks: eventItems.filter(
      (event) =>
        (event.kind === 'tampering' || event.kind === 'replay') && event.outcome === 'fail',
    ).length,
  }
  const activity = buildActivity(txItems)
  const recentEvents = eventItems.slice(0, 6)

  const retry = () => {
    void transactions.refresh()
    void events.refresh()
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="F01 · Dashboard"
        title="Tổng quan hệ thống thanh toán"
        description="Theo dõi số lượng giao dịch, tỉ lệ bị từ chối và các sự kiện bảo mật gần nhất. Mọi kết quả xác thực do backend trả về."
      />

      {errorMessage && (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Không tải được dữ liệu dashboard</Alert.Title>
            <Alert.Description>
              {errorMessage}. Kiểm tra backend đang chạy rồi thử lại.
            </Alert.Description>
            <div className="mt-3">
              <Button size="sm" variant="secondary" onPress={retry}>
                Thử lại
              </Button>
            </div>
          </Alert.Content>
        </Alert>
      )}

      {loading && !errorMessage && (
        <Card>
          <Card.Content>
            <div className="flex items-center gap-3 py-8 text-sm text-muted">
              <Spinner size="sm" /> Đang tải dữ liệu từ backend…
            </div>
          </Card.Content>
        </Card>
      )}

      {!loading && !errorMessage && (
        <>
          <section aria-label="Chỉ số tổng quan" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Tổng giao dịch" value={stats.totalTransactions} hint="Toàn bộ bản ghi" />
            <StatCard
              label="Thành công"
              value={stats.successfulTransactions}
              tone="success"
              hint="Chữ ký hợp lệ"
            />
            <StatCard
              label="Bị từ chối"
              value={stats.rejectedTransactions}
              tone="danger"
              hint="Sai chữ ký hoặc replay"
            />
            <StatCard
              label="Tấn công phát hiện"
              value={stats.detectedAttacks}
              tone="warning"
              hint="Tampering + replay"
            />
          </section>

          <div className="grid gap-6 xl:grid-cols-5">
            <Card className="xl:col-span-3">
              <Card.Header>
                <Card.Title>Giao dịch theo ngày</Card.Title>
                <Card.Description>Hợp lệ so với bị từ chối trong 6 ngày gần nhất</Card.Description>
              </Card.Header>
              <Card.Content>
                {txItems.length === 0 ? (
                  <div className="flex flex-col gap-2 py-16 text-sm">
                    <p className="font-medium">Chưa có giao dịch nào</p>
                    <p className="text-muted">
                      Tạo giao dịch đầu tiên trong{' '}
                      <a
                        className="font-medium text-accent underline underline-offset-4"
                        href="#/payment"
                      >
                        Payment Simulator
                      </a>{' '}
                      để xem biểu đồ.
                    </p>
                  </div>
                ) : (
                  <div className="h-64 w-full min-w-0">
                    <ResponsiveContainer height="100%" width="100%">
                      <AreaChart
                        data={activity}
                        margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="verifiedFill" x1="0" x2="0" y1="0" y2="1">
                            <stop offset="0%" stopColor="var(--success)" stopOpacity={0.45} />
                            <stop offset="100%" stopColor="var(--success)" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="rejectedFill" x1="0" x2="0" y1="0" y2="1">
                            <stop offset="0%" stopColor="var(--danger)" stopOpacity={0.4} />
                            <stop offset="100%" stopColor="var(--danger)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          stroke="var(--separator)"
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis
                          axisLine={false}
                          dataKey="label"
                          stroke="var(--muted)"
                          tick={{ fontSize: 12 }}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          axisLine={false}
                          stroke="var(--muted)"
                          tick={{ fontSize: 12 }}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            background: 'var(--surface-secondary)',
                            border: '1px solid var(--border)',
                            borderRadius: 12,
                            color: 'var(--foreground)',
                            fontSize: 12,
                          }}
                        />
                        <Area
                          dataKey="verified"
                          fill="url(#verifiedFill)"
                          name="Hợp lệ"
                          stroke="var(--success)"
                          strokeWidth={2}
                          type="monotone"
                        />
                        <Area
                          dataKey="rejected"
                          fill="url(#rejectedFill)"
                          name="Bị từ chối"
                          stroke="var(--danger)"
                          strokeWidth={2}
                          type="monotone"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card.Content>
            </Card>

            <Card className="xl:col-span-2">
              <Card.Header>
                <Card.Title>Sự kiện bảo mật gần đây</Card.Title>
                <Card.Description>Luồng sự kiện do backend ghi nhận</Card.Description>
              </Card.Header>
              <Card.Content>
                {recentEvents.length === 0 ? (
                  <div className="flex flex-col gap-2 py-6 text-sm">
                    <p className="font-medium">Chưa có sự kiện bảo mật</p>
                    <p className="text-muted">
                      Chạy thử một kịch bản trong{' '}
                      <a
                        className="font-medium text-accent underline underline-offset-4"
                        href="#/attack"
                      >
                        Attack Simulator
                      </a>{' '}
                      để ghi nhận sự kiện.
                    </p>
                  </div>
                ) : (
                  <ul className="flex flex-col">
                    {recentEvents.map((event) => (
                      <EventRow key={event.id} event={event} />
                    ))}
                  </ul>
                )}
              </Card.Content>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
