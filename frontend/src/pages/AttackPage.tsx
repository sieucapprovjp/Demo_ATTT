import {
  Alert,
  Button,
  Card,
  Description,
  FieldError,
  Input,
  Label,
  Tabs,
  TextField,
} from '@heroui/react'
import { useState } from 'react'

import { AttackFlow, type FlowNode } from '../components/AttackFlow'
import { DemoDataNotice } from '../components/DemoDataNotice'
import { PageHeader } from '../components/PageHeader'
import { SecurityStatusChip } from '../components/StatusChip'
import { PLACEHOLDER_TRANSACTIONS, type TransactionSummary } from '../data/placeholders'
import { formatCurrency } from '../lib/format'

function TamperingPanel({ target }: { target: TransactionSummary }) {
  const [amount, setAmount] = useState(String(target.amount))
  const [receiver, setReceiver] = useState(target.receiver)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const modified = amount !== String(target.amount) || receiver !== target.receiver

  const handleSend = () => {
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) {
      setError('Số tiền sau khi sửa phải là số dương')
      return
    }
    setError(null)
    // Phase 4 replaces this with POST /api/attacks/tamper. The backend
    // recomputes the digest and HMAC; the frontend sends only field values.
    setSent(true)
  }

  const nodes: FlowNode[] = [
    {
      role: 'Sender',
      title: 'Dữ liệu gốc',
      detail: `${formatCurrency(target.amount)} → ${target.receiver}`,
      tone: 'neutral',
    },
    {
      role: 'Channel',
      title: 'Gói tin đã ký',
      detail: 'HMAC-SHA256 gắn với dữ liệu gốc',
      tone: 'neutral',
    },
    {
      role: 'Attacker',
      title: 'Sửa field',
      detail: modified ? `${formatCurrency(Number(amount))} → ${receiver}` : 'Chưa sửa field nào',
      tone: 'danger',
    },
    {
      role: 'Receiver',
      title: 'Kết quả xác thực',
      detail: sent ? 'Chờ backend trả kết quả (Phase 4)' : 'Chưa gửi',
      tone: sent ? 'warning' : 'neutral',
    },
  ]

  return (
    <div className="flex flex-col gap-5">
      <AttackFlow nodes={nodes} />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField isInvalid={Boolean(error)} name="attack-amount" onChange={setAmount} value={amount}>
          <Label>Số tiền bị sửa</Label>
          <Input inputMode="numeric" />
          <Description>Gốc: {formatCurrency(target.amount)}</Description>
          <FieldError>{error}</FieldError>
        </TextField>

        <TextField name="attack-receiver" onChange={setReceiver} value={receiver}>
          <Label>Người nhận bị sửa</Label>
          <Input />
          <Description>Gốc: {target.receiver}</Description>
        </TextField>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="danger" onPress={handleSend}>
          Gửi giao dịch bị sửa
        </Button>
        <Button
          variant="ghost"
          onPress={() => {
            setAmount(String(target.amount))
            setReceiver(target.receiver)
            setError(null)
            setSent(false)
          }}
        >
          Khôi phục dữ liệu gốc
        </Button>
      </div>

      {sent && (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Sẵn sàng gửi tới backend</Alert.Title>
            <Alert.Description>
              Phase 4 sẽ gửi {target.id} cùng dữ liệu đã sửa nhưng giữ chữ ký gốc, sau đó backend
              tính lại SHA-256 và HMAC để kết luận PASS/FAIL.
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}
    </div>
  )
}

function ReplayPanel({ target }: { target: TransactionSummary }) {
  const [sent, setSent] = useState(false)

  const nodes: FlowNode[] = [
    {
      role: 'Sender',
      title: target.id,
      detail: 'Giao dịch đã được xử lý trước đó',
      tone: 'neutral',
    },
    {
      role: 'Channel',
      title: 'Gói tin hợp lệ',
      detail: 'Chữ ký vẫn đúng, không bị sửa',
      tone: 'neutral',
    },
    {
      role: 'Attacker',
      title: 'Phát lại nguyên bản',
      detail: 'Không cần phá khoá, chỉ gửi lại',
      tone: 'danger',
    },
    {
      role: 'Receiver',
      title: sent ? 'Chờ kiểm tra nonce' : 'Chưa gửi',
      detail: sent ? 'Backend đối chiếu mã giao dịch đã xử lý' : 'Chưa gửi',
      tone: sent ? 'warning' : 'neutral',
    },
  ]

  return (
    <div className="flex flex-col gap-5">
      <AttackFlow nodes={nodes} />

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface-secondary p-3">
          <dt className="text-xs text-muted">transaction_id</dt>
          <dd className="font-mono-data text-sm">{target.id}</dd>
        </div>
        <div className="rounded-xl border border-border bg-surface-secondary p-3">
          <dt className="text-xs text-muted">Trạng thái đã lưu</dt>
          <dd className="mt-1 flex items-center gap-2">
            <SecurityStatusChip status={target.securityStatus} />
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-3">
        <Button variant="danger" onPress={() => setSent(true)}>
          Gửi lại giao dịch
        </Button>
        <Button variant="ghost" onPress={() => setSent(false)}>
          Đặt lại
        </Button>
      </div>

      {sent && (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Replay đang chờ backend xử lý</Alert.Title>
            <Alert.Description>
              Phase 4 sẽ gửi lại nguyên payload và backend phải trả về 409 vì transaction_id đã nằm
              trong danh sách đã xử lý. Chữ ký đúng nhưng bản tin không còn “tươi”.
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}
    </div>
  )
}

export function AttackPage() {
  const [targetId, setTargetId] = useState(PLACEHOLDER_TRANSACTIONS[0].id)
  const target =
    PLACEHOLDER_TRANSACTIONS.find((transaction) => transaction.id === targetId) ??
    PLACEHOLDER_TRANSACTIONS[0]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="F04 · Attack Simulator"
        title="Giả lập tấn công"
        description="Hai kịch bản tấn công phổ biến: sửa dữ liệu trên đường truyền (tampering) và gửi lại bản tin cũ (replay). Chọn giao dịch mục tiêu rồi quan sát luồng."
      />

      <DemoDataNotice what="Attack Simulator" />

      <Card>
        <Card.Header>
          <Card.Title>Giao dịch mục tiêu</Card.Title>
          <Card.Description>Chọn một giao dịch mẫu để tấn công</Card.Description>
        </Card.Header>
        <Card.Content>
          <div className="flex flex-wrap gap-2">
            {PLACEHOLDER_TRANSACTIONS.map((transaction) => {
              const isActive = transaction.id === targetId
              return (
                <button
                  key={transaction.id}
                  aria-pressed={isActive}
                  type="button"
                  onClick={() => setTargetId(transaction.id)}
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

      <Tabs>
        <Tabs.ListContainer>
          <Tabs.List aria-label="Kịch bản tấn công">
            <Tabs.Tab id="tampering">
              Transaction Tampering
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="replay">
              Replay Attack
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>

        <Tabs.Panel className="pt-5" id="tampering">
          <TamperingPanel key={`tamper-${target.id}`} target={target} />
        </Tabs.Panel>

        <Tabs.Panel className="pt-5" id="replay">
          <ReplayPanel key={`replay-${target.id}`} target={target} />
        </Tabs.Panel>
      </Tabs>
    </div>
  )
}
