import {
  Alert,
  Button,
  Card,
  Description,
  Input,
  Label,
  Spinner,
  Tabs,
  TextArea,
  TextField,
} from '@heroui/react'
import { useCallback, useState } from 'react'

import { AttackFlow, type FlowNode } from '../components/AttackFlow'
import { PageHeader } from '../components/PageHeader'
import { SecurityStatusChip, TransactionStatusChip } from '../components/StatusChip'
import { VerificationReport } from '../components/VerificationReport'
import { useTransactions } from '../hooks/useTransactions'
import {
  api,
  type ReplayAttackResponse,
  type SecurityStatus,
  type TamperAttackInput,
  type TamperAttackResponse,
  type Transaction,
  type TransactionStatus,
} from '../lib/api'
import { formatCurrency } from '../lib/format'
import { replayReportData, tamperReportData } from '../lib/reports'

interface PanelProps {
  target: Transaction
  onStatusChange: (
    transactionId: string,
    securityStatus: SecurityStatus,
    transactionStatus: TransactionStatus,
  ) => void
}

function TamperingPanel({ target, onStatusChange }: PanelProps) {
  const [sender, setSender] = useState(target.sender)
  const [receiver, setReceiver] = useState(target.receiver)
  const [amount, setAmount] = useState(String(target.amount))
  const [description, setDescription] = useState(target.description)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [requestError, setRequestError] = useState<string | null>(null)
  const [result, setResult] = useState<TamperAttackResponse | null>(null)

  const resetResult = () => {
    setResult(null)
    setRequestError(null)
    setFormError(null)
  }

  const buildInput = (): { input: TamperAttackInput } | { error: string } => {
    const nextSender = sender.trim()
    const nextReceiver = receiver.trim()
    const nextDescription = description.trim()

    if (!nextSender) return { error: 'Nhập tên người gửi' }
    if (nextSender.length > 80) return { error: 'Tên người gửi tối đa 80 ký tự' }
    if (!nextReceiver) return { error: 'Nhập tên người nhận' }
    if (nextReceiver.length > 80) return { error: 'Tên người nhận tối đa 80 ký tự' }
    if (nextSender.toLowerCase() === nextReceiver.toLowerCase()) {
      return { error: 'Người nhận phải khác người gửi' }
    }

    const amountValue = Number(amount)
    if (!amount.trim()) return { error: 'Nhập số tiền' }
    if (!Number.isFinite(amountValue) || !Number.isInteger(amountValue) || amountValue <= 0) {
      return { error: 'Số tiền phải là số nguyên dương' }
    }
    if (amountValue > 100_000_000) {
      return { error: 'Số tiền tối đa 100.000.000' }
    }

    if (!nextDescription) return { error: 'Nhập mô tả giao dịch' }
    if (nextDescription.length > 120) return { error: 'Mô tả tối đa 120 ký tự' }

    const input: TamperAttackInput = { transaction_id: target.id }
    if (nextSender !== target.sender) input.sender = nextSender
    if (nextReceiver !== target.receiver) input.receiver = nextReceiver
    if (amountValue !== target.amount) input.amount = amountValue
    if (nextDescription !== target.description) input.description = nextDescription

    if (Object.keys(input).length === 1) {
      return { error: 'Hãy sửa ít nhất một trường để mô phỏng tampering' }
    }
    return { input }
  }

  const handleSend = async () => {
    resetResult()
    const built = buildInput()
    if ('error' in built) {
      setFormError(built.error)
      return
    }

    setSubmitting(true)
    try {
      const response = await api.attacks.tamper(built.input)
      setResult(response)
      onStatusChange(
        response.transaction_id,
        response.security_status,
        response.transaction_status,
      )
    } catch (error) {
      setRequestError(
        error instanceof Error ? error.message : 'Không gửi được giao dịch bị sửa',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const handleRestore = () => {
    setSender(target.sender)
    setReceiver(target.receiver)
    setAmount(String(target.amount))
    setDescription(target.description)
    resetResult()
  }

  const changes: string[] = []
  if (sender.trim() !== target.sender) changes.push(`sender: ${target.sender} → ${sender.trim()}`)
  if (receiver.trim() !== target.receiver) {
    changes.push(`receiver: ${target.receiver} → ${receiver.trim()}`)
  }
  const draftAmount = Number(amount)
  if (Number.isFinite(draftAmount) && draftAmount !== target.amount) {
    changes.push(
      `amount: ${formatCurrency(target.amount)} → ${formatCurrency(draftAmount)}`,
    )
  }
  if (description.trim() !== target.description) {
    changes.push(`description: ${target.description} → ${description.trim()}`)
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
      detail: 'SHA-256 + HMAC-SHA256 gắn với dữ liệu gốc',
      tone: 'neutral',
    },
    {
      role: 'Attacker',
      title: changes.length > 0 ? 'Sửa field' : 'Chưa sửa field',
      detail: changes.length > 0 ? changes.join('; ') : 'Chưa sửa field nào',
      tone: changes.length > 0 ? 'danger' : 'neutral',
    },
    {
      role: 'Receiver',
      title: result
        ? result.outcome === 'pass'
          ? 'Chấp nhận giao dịch'
          : 'Từ chối giao dịch'
        : submitting
          ? 'Đang xác thực…'
          : 'Chưa gửi',
      detail: result
        ? result.outcome === 'pass'
          ? 'Hash và HMAC-SHA256 khớp bản gốc'
          : 'Hash/HMAC không khớp — phát hiện sửa đổi'
        : 'Backend kiểm tra hash và HMAC-SHA256',
      tone: result
        ? result.outcome === 'pass'
          ? 'success'
          : 'danger'
        : submitting
          ? 'warning'
          : 'neutral',
      badge: result ? result.outcome.toUpperCase() : undefined,
    },
  ]

  return (
    <div className="flex flex-col gap-5">
      <AttackFlow nodes={nodes} />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          name="attack-sender"
          onChange={(value) => {
            setSender(value)
            resetResult()
          }}
          value={sender}
        >
          <Label>Người gửi bị sửa</Label>
          <Input />
          <Description>Gốc: {target.sender}</Description>
        </TextField>

        <TextField
          name="attack-receiver"
          onChange={(value) => {
            setReceiver(value)
            resetResult()
          }}
          value={receiver}
        >
          <Label>Người nhận bị sửa</Label>
          <Input />
          <Description>Gốc: {target.receiver}</Description>
        </TextField>

        <TextField
          name="attack-amount"
          onChange={(value) => {
            setAmount(value)
            resetResult()
          }}
          value={amount}
        >
          <Label>Số tiền bị sửa</Label>
          <Input inputMode="numeric" />
          <Description>Gốc: {formatCurrency(target.amount)}</Description>
        </TextField>

        <TextField
          name="attack-description"
          onChange={(value) => {
            setDescription(value)
            resetResult()
          }}
          value={description}
        >
          <Label>Mô tả bị sửa</Label>
          <TextArea rows={3} />
          <Description>Gốc: {target.description}</Description>
        </TextField>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button isDisabled={submitting} variant="danger" onPress={handleSend}>
          {submitting ? 'Đang gửi…' : 'Gửi giao dịch bị sửa'}
        </Button>
        <Button variant="ghost" onPress={handleRestore}>
          Khôi phục dữ liệu gốc
        </Button>
        {submitting && <Spinner size="sm" />}
      </div>

      {formError && (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Chưa thể gửi</Alert.Title>
            <Alert.Description>{formError}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {requestError && (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Backend từ chối yêu cầu</Alert.Title>
            <Alert.Description>{requestError}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {result && (
        <div className="flex flex-col gap-4">
          <VerificationReport report={tamperReportData(result)} />
          <a
            className="text-sm font-medium text-accent underline underline-offset-4"
            href="#/security"
          >
            Xem lại báo cáo trong Security Center →
          </a>
        </div>
      )}
    </div>
  )
}

function ReplayPanel({ target, onStatusChange }: PanelProps) {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ReplayAttackResponse | null>(null)

  const handleReplay = async () => {
    setError(null)
    setResult(null)
    setSubmitting(true)
    try {
      const response = await api.attacks.replay(target.id)
      setResult(response)
      onStatusChange(
        response.transaction_id,
        response.security_status,
        response.transaction_status,
      )
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : 'Không gửi được giao dịch replay',
      )
    } finally {
      setSubmitting(false)
    }
  }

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
      title: result
        ? 'Từ chối replay (409)'
        : submitting
          ? 'Đang kiểm tra nonce…'
          : 'Chưa gửi',
      detail: result
        ? result.signature_valid
          ? 'Chữ ký hợp lệ nhưng id/nonce đã được xử lý'
          : 'Bị từ chối: id/nonce đã xử lý'
        : 'Backend đối chiếu processed_nonces',
      tone: result ? 'danger' : submitting ? 'warning' : 'neutral',
      badge: result ? 'FAIL' : undefined,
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
            <SecurityStatusChip status={target.security_status} />
            <TransactionStatusChip status={target.transaction_status} />
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center gap-3">
        <Button isDisabled={submitting} variant="danger" onPress={handleReplay}>
          {submitting ? 'Đang gửi…' : 'Gửi lại giao dịch'}
        </Button>
        <Button
          variant="ghost"
          onPress={() => {
            setResult(null)
            setError(null)
          }}
        >
          Đặt lại
        </Button>
        {submitting && <Spinner size="sm" />}
      </div>

      {error && (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Backend từ chối yêu cầu</Alert.Title>
            <Alert.Description>{error}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {result && (
        <div className="flex flex-col gap-4">
          <VerificationReport report={replayReportData(result, target)} />
          <a
            className="text-sm font-medium text-accent underline underline-offset-4"
            href="#/security"
          >
            Xem lại báo cáo trong Security Center →
          </a>
        </div>
      )}
    </div>
  )
}

export function AttackPage() {
  const { state, refresh } = useTransactions()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [statusOverrides, setStatusOverrides] = useState<
    Record<string, { security_status: SecurityStatus; transaction_status: TransactionStatus }>
  >({})

  const items =
    state.kind === 'ready'
      ? state.items.map((transaction) => {
          const override = statusOverrides[transaction.id]
          return override ? { ...transaction, ...override } : transaction
        })
      : []

  const target = items.find((transaction) => transaction.id === selectedId) ?? items[0] ?? null

  const handleStatusChange = useCallback(
    (
      transactionId: string,
      securityStatus: SecurityStatus,
      transactionStatus: TransactionStatus,
    ) => {
      setStatusOverrides((current) => ({
        ...current,
        [transactionId]: {
          security_status: securityStatus,
          transaction_status: transactionStatus,
        },
      }))
    },
    [],
  )

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="F04 · Attack Simulator"
        title="Giả lập tấn công"
        description="Hai kịch bản tấn công phổ biến: sửa dữ liệu trên đường truyền (tampering) và gửi lại bản tin cũ (replay). Chọn giao dịch mục tiêu rồi quan sát luồng và kết quả xác thực từ backend."
      />

      {state.kind === 'loading' && (
        <Card>
          <Card.Content>
            <div className="flex items-center gap-3 py-6 text-sm text-muted">
              <Spinner size="sm" /> Đang tải danh sách giao dịch…
            </div>
          </Card.Content>
        </Card>
      )}

      {state.kind === 'error' && (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Không tải được giao dịch</Alert.Title>
            <Alert.Description>
              {state.message}. Kiểm tra backend đang chạy rồi thử lại.
            </Alert.Description>
            <div className="mt-3">
              <Button size="sm" variant="secondary" onPress={() => void refresh()}>
                Thử lại
              </Button>
            </div>
          </Alert.Content>
        </Alert>
      )}

      {state.kind === 'ready' && items.length === 0 && (
        <Card>
          <Card.Header>
            <Card.Title>Chưa có giao dịch để tấn công</Card.Title>
            <Card.Description>
              Hãy tạo ít nhất một giao dịch trong{' '}
              <a
                className="font-medium text-accent underline underline-offset-4"
                href="#/payment"
              >
                Payment Simulator
              </a>
              .
            </Card.Description>
          </Card.Header>
        </Card>
      )}

      {state.kind === 'ready' && target && (
        <>
          <Card>
            <Card.Header>
              <Card.Title>Giao dịch mục tiêu</Card.Title>
              <Card.Description>Chọn một giao dịch đã lưu trong SQLite để tấn công</Card.Description>
            </Card.Header>
            <Card.Content className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-2">
                {items.map((transaction) => {
                  const isActive = transaction.id === target.id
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

              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-surface-secondary p-3">
                  <dt className="text-xs text-muted">Luồng giao dịch</dt>
                  <dd className="mt-1">
                    {target.sender} → {target.receiver}
                  </dd>
                </div>
                <div className="rounded-xl border border-border bg-surface-secondary p-3">
                  <dt className="text-xs text-muted">Số tiền &amp; mô tả</dt>
                  <dd className="mt-1">
                    {formatCurrency(target.amount)} · {target.description}
                  </dd>
                </div>
                <div className="rounded-xl border border-border bg-surface-secondary p-3">
                  <dt className="text-xs text-muted">Trạng thái bảo mật</dt>
                  <dd className="mt-1">
                    <SecurityStatusChip status={target.security_status} />
                  </dd>
                </div>
                <div className="rounded-xl border border-border bg-surface-secondary p-3">
                  <dt className="text-xs text-muted">Trạng thái xử lý</dt>
                  <dd className="mt-1">
                    <TransactionStatusChip status={target.transaction_status} />
                  </dd>
                </div>
              </dl>
            </Card.Content>
          </Card>

          <Tabs defaultSelectedKey="tampering">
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
              <TamperingPanel
                key={`tamper-${target.id}`}
                onStatusChange={handleStatusChange}
                target={target}
              />
            </Tabs.Panel>

            <Tabs.Panel className="pt-5" id="replay">
              <ReplayPanel
                key={`replay-${target.id}`}
                onStatusChange={handleStatusChange}
                target={target}
              />
            </Tabs.Panel>
          </Tabs>
        </>
      )}
    </div>
  )
}
