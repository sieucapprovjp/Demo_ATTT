import { Card, Table } from '@heroui/react'

import { DemoDataNotice } from '../components/DemoDataNotice'
import { PageHeader } from '../components/PageHeader'
import { SecurityStatusChip, TransactionStatusChip } from '../components/StatusChip'
import { PLACEHOLDER_TRANSACTIONS } from '../data/placeholders'
import { formatCurrency, formatDateTime } from '../lib/format'

export function TransactionsPage() {
  const transactions = PLACEHOLDER_TRANSACTIONS

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="F06 · Transaction Monitor"
        title="Danh sách giao dịch"
        description="Bảng theo dõi toàn bộ giao dịch kèm trạng thái bảo mật và trạng thái xử lý. Dữ liệu sẽ được đọc từ SQLite ở Phase 2 nên vẫn còn sau khi tải lại trang."
      />

      <DemoDataNotice what="Transaction Monitor" />

      <Card>
        <Card.Header className="flex-row items-center justify-between">
          <div>
            <Card.Title>Giao dịch gần đây</Card.Title>
            <Card.Description>{transactions.length} bản ghi</Card.Description>
          </div>
        </Card.Header>
        <Card.Content>
          <Table>
            <Table.ScrollContainer>
              <Table.Content aria-label="Danh sách giao dịch mô phỏng">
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
                  {transactions.map((transaction) => (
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
                          {formatDateTime(transaction.createdAt)}
                        </span>
                      </Table.Cell>
                      <Table.Cell>
                        <SecurityStatusChip status={transaction.securityStatus} />
                      </Table.Cell>
                      <Table.Cell>
                        <TransactionStatusChip status={transaction.transactionStatus} />
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>
        </Card.Content>
      </Card>
    </div>
  )
}
