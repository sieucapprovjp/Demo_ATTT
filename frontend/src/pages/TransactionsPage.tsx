import { Alert, Button, Card, Spinner, Table } from '@heroui/react'
import { useEffect, useState } from 'react'

import { PageHeader } from '../components/PageHeader'
import { SecurityStatusChip, TransactionStatusChip } from '../components/StatusChip'
import { VerificationReport } from '../components/VerificationReport'
import { useTransactions } from '../hooks/useTransactions'
import { api, type SecurityStatus, type Transaction } from '../lib/api'
import { formatCurrency, formatDateTime } from '../lib/format'
import { verifyReportData } from '../lib/reports'

type StatusFilter = 'all' | SecurityStatus

const FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'verified', label: 'Hợp lệ' },
  { value: 'tampered', label: 'Bị sửa' },
  { value: 'replayed', label: 'Replay' },
  { value: 'pending', label: 'Chờ xử lý' },
]

type VerifyDetailState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; transaction: Transaction; result: Awaited<ReturnType<typeof api.transactions.verify>> }
  | { kind: 'error'; message: string }

export function TransactionsPage() {
  const { state, refresh } = useTransactions()
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<VerifyDetailState>({ kind: 'idle' })

  const items = state.kind === 'ready' ? state.items : []
  const selectedTransaction = items.find((transaction) => transaction.id === selectedId) ?? null
  const visibleItems =
    filter === 'all' ? items : items.filter((transaction) => transaction.security_status === filter)

  useEffect(() => {
    if (!selectedTransaction) {
      // eslint-disable-next-line react/set-state-in-effect
      setDetail({ kind: 'idle' })
      return
    }
    let cancelled = false
    // eslint-disable-next-line react/set-state-in-effect
    setDetail({ kind: 'loading' })
    void (async () => {
      try {
        const result = await api.transactions.verify(selectedTransaction.id)
        if (!cancelled) setDetail({ kind: 'ready', transaction: selectedTransaction, result })
      } catch (error) {
        if (!cancelled) {
          setDetail({
            kind: 'error',
            message: error instanceof Error ? error.message : 'Không xác thực được giao dịch',
          })
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [selectedTransaction])

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refresh()
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="F06 · Transaction Monitor"
        title="Danh sách giao dịch"
        description="Bảng theo dõi giao dịch đã lưu trong SQLite kèm trạng thái bảo mật và trạng thái xử lý. Dữ liệu vẫn còn sau khi tải lại trang vì backend là nguồn duy nhất."
      />

      <Card>
        <Card.Header className="flex-row items-center justify-between gap-4">
          <div>
            <Card.Title>Giao dịch gần đây</Card.Title>
            <Card.Description>
              {state.kind === 'ready' ? `${state.total} bản ghi` : 'Đang tải từ backend'}
            </Card.Description>
          </div>
          <Button
            isDisabled={state.kind === 'loading' || refreshing}
            size="sm"
            variant="secondary"
            onPress={handleRefresh}
          >
            {refreshing ? 'Đang tải…' : 'Làm mới'}
          </Button>
        </Card.Header>

        <Card.Content className="flex flex-col gap-4">
          {state.kind === 'loading' && (
            <div className="flex items-center gap-3 py-10 text-sm text-muted">
              <Spinner size="sm" /> Đang tải danh sách giao dịch…
            </div>
          )}

          {state.kind === 'error' && (
            <Alert status="danger">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>Không tải được danh sách giao dịch</Alert.Title>
                <Alert.Description>
                  {state.message}. Kiểm tra backend đang chạy rồi thử lại.
                </Alert.Description>
              </Alert.Content>
            </Alert>
          )}

          {state.kind === 'ready' && state.items.length > 0 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo trạng thái bảo mật">
              {FILTERS.map((option) => {
                const isActive = filter === option.value
                return (
                  <button
                    key={option.value}
                    aria-pressed={isActive}
                    type="button"
                    onClick={() => setFilter(option.value)}
                    className={[
                      'rounded-lg border px-3 py-1.5 text-xs transition-colors',
                      isActive
                        ? 'border-accent bg-accent-soft text-foreground'
                        : 'border-border text-muted hover:border-accent hover:text-foreground',
                    ].join(' ')}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          )}

          {state.kind === 'ready' && state.items.length === 0 && (
            <div className="flex flex-col gap-2 py-10 text-sm">
              <p className="font-medium">Chưa có giao dịch nào</p>
              <p className="text-muted">
                Tạo giao dịch đầu tiên trong{' '}
                <a
                  className="font-medium text-accent underline underline-offset-4"
                  href="#/payment"
                >
                  Payment Simulator
                </a>
                .
              </p>
            </div>
          )}

          {state.kind === 'ready' && state.items.length > 0 && visibleItems.length === 0 && (
            <div className="py-8 text-sm text-muted">
              Không có giao dịch nào ở trạng thái “{FILTERS.find((f) => f.value === filter)?.label}”.
            </div>
          )}

          {state.kind === 'ready' && visibleItems.length > 0 && (
            <Table>
              <Table.ScrollContainer>
                <Table.Content aria-label="Danh sách giao dịch đã lưu">
                  <Table.Header>
                    <Table.Column isRowHeader>Mã giao dịch</Table.Column>
                    <Table.Column>Người gửi</Table.Column>
                    <Table.Column>Người nhận</Table.Column>
                    <Table.Column>Số tiền</Table.Column>
                    <Table.Column>Thời gian</Table.Column>
                    <Table.Column>Bảo mật</Table.Column>
                    <Table.Column>Trạng thái</Table.Column>
                    <Table.Column>Chi tiết</Table.Column>
                  </Table.Header>
                  <Table.Body>
                    {visibleItems.map((transaction) => (
                      <Table.Row key={transaction.id} id={transaction.id}>
                        <Table.Cell>
                          <span className="font-mono-data text-xs">{transaction.id}</span>
                        </Table.Cell>
                        <Table.Cell>{transaction.sender}</Table.Cell>
                        <Table.Cell>{transaction.receiver}</Table.Cell>
                        <Table.Cell className="tabular-nums">
                          {formatCurrency(transaction.amount)}
                        </Table.Cell>
                        <Table.Cell>
                          <span className="font-mono-data text-xs text-muted">
                            {formatDateTime(transaction.created_at)}
                          </span>
                        </Table.Cell>
                        <Table.Cell>
                          <SecurityStatusChip status={transaction.security_status} />
                        </Table.Cell>
                        <Table.Cell>
                          <TransactionStatusChip status={transaction.transaction_status} />
                        </Table.Cell>
                        <Table.Cell>
                          <Button
                            aria-label={`Chi tiết ${transaction.id}`}
                            size="sm"
                            variant="ghost"
                            onPress={() =>
                              setSelectedId((current) =>
                                current === transaction.id ? null : transaction.id,
                              )
                            }
                          >
                            {selectedId === transaction.id ? 'Ẩn' : 'Chi tiết'}
                          </Button>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Content>
              </Table.ScrollContainer>
            </Table>
          )}
        </Card.Content>
      </Card>

      {selectedTransaction && (
        <section aria-label={`Chi tiết bảo mật ${selectedTransaction.id}`} className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold">Kiểm tra toàn vẹn {selectedTransaction.id}</h2>
            <Button size="sm" variant="ghost" onPress={() => setSelectedId(null)}>
              Đóng chi tiết
            </Button>
          </div>

          {detail.kind === 'loading' && (
            <Card>
              <Card.Content>
                <div className="flex items-center gap-3 py-6 text-sm text-muted">
                  <Spinner size="sm" /> Backend đang tính lại hash và xác thực chữ ký…
                </div>
              </Card.Content>
            </Card>
          )}

          {detail.kind === 'error' && (
            <Alert status="danger">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>Không xác thực được giao dịch</Alert.Title>
                <Alert.Description>{detail.message}</Alert.Description>
              </Alert.Content>
            </Alert>
          )}

          {detail.kind === 'ready' && (
            <VerificationReport report={verifyReportData(detail.result, detail.transaction)} />
          )}
        </section>
      )}
    </div>
  )
}
