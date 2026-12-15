import { Card } from '@heroui/react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { DemoDataNotice } from '../components/DemoDataNotice'
import { PageHeader } from '../components/PageHeader'
import { StatCard } from '../components/StatCard'
import {
  PLACEHOLDER_ACTIVITY,
  PLACEHOLDER_EVENTS,
  PLACEHOLDER_STATS,
  type SecurityEvent,
} from '../data/placeholders'
import { formatDateTime } from '../lib/format'

function EventRow({ event }: { event: SecurityEvent }) {
  const tone = event.outcome === 'pass' ? 'bg-success' : 'bg-danger'
  return (
    <li className="flex gap-3 border-b border-separator py-3 last:border-b-0">
      <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${tone}`} />
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium">{event.title}</p>
        <p className="text-xs leading-relaxed text-muted">{event.detail}</p>
        <p className="font-mono-data text-[11px] text-muted">{formatDateTime(event.createdAt)}</p>
      </div>
    </li>
  )
}

export function DashboardPage() {
  const stats = PLACEHOLDER_STATS

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="F01 · Dashboard"
        title="Tổng quan hệ thống thanh toán"
        description="Theo dõi số lượng giao dịch, tỉ lệ bị từ chối và các sự kiện bảo mật gần nhất. Mọi kết quả xác thực sẽ do backend trả về."
      />

      <DemoDataNotice what="Dashboard" />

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
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer height="100%" width="100%">
              <AreaChart data={PLACEHOLDER_ACTIVITY} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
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
                <CartesianGrid stroke="var(--separator)" strokeDasharray="3 3" vertical={false} />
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
          </Card.Content>
        </Card>

        <Card className="xl:col-span-2">
          <Card.Header>
            <Card.Title>Sự kiện bảo mật gần đây</Card.Title>
            <Card.Description>Luồng sự kiện do backend ghi nhận</Card.Description>
          </Card.Header>
          <Card.Content>
            <ul className="flex flex-col">
              {PLACEHOLDER_EVENTS.map((event) => (
                <EventRow key={event.id} event={event} />
              ))}
            </ul>
          </Card.Content>
        </Card>
      </div>
    </div>
  )
}
