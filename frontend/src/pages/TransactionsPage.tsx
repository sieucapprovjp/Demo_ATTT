import { Alert, Button, Card, Spinner, Table } from '@heroui/react'
import { useState } from 'react'

import { PageHeader } from '../components/PageHeader'
import { SecurityStatusChip, TransactionStatusChip } from '../components/StatusChip'
import { useTransactions } from '../hooks/useTransactions'
import { formatCurrency, formatDateTime } from '../lib/format'

export function TransactionsPage() {
  const { state, refresh } = useTransactions()
  const [refreshing, setRefreshing] = useState(false)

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

        <Card.Content>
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

          {state.kind === 'ready' && state.items.length > 0 && (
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
                  </Table.Header>
                  <Table.Body>
                    {state.items.map((transaction) => (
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
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Content>
              </Table.ScrollContainer>
            </Table>
          )}
        </Card.Content>
      </Card>
    </div>
  )
}
