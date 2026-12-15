import {
  Alert,
  Button,
  Card,
  Description,
  FieldError,
  Input,
  Label,
  Spinner,
  TextArea,
  TextField,
} from '@heroui/react'
import { useId, useState } from 'react'

import { PageHeader } from '../components/PageHeader'
import { SecurityStatusChip, TransactionStatusChip } from '../components/StatusChip'
import { api, type Transaction } from '../lib/api'
import { formatCurrency, formatDateTime } from '../lib/format'

interface PaymentForm {
  sender: string
  receiver: string
  amount: string
  description: string
}

type FormErrors = Partial<Record<keyof PaymentForm, string>>

const EMPTY_FORM: PaymentForm = { sender: '', receiver: '', amount: '', description: '' }

function validate(form: PaymentForm): FormErrors {
  const errors: FormErrors = {}

  if (!form.sender.trim()) errors.sender = 'Nhập tên người gửi'
  else if (form.sender.trim().length > 80) errors.sender = 'Tên người gửi tối đa 80 ký tự'

  if (!form.receiver.trim()) errors.receiver = 'Nhập tên người nhận'
  else if (form.receiver.trim().length > 80) errors.receiver = 'Tên người nhận tối đa 80 ký tự'
  if (form.sender.trim() && form.sender.trim().toLowerCase() === form.receiver.trim().toLowerCase()) {
    errors.receiver = 'Người nhận phải khác người gửi'
  }

  const amount = Number(form.amount)
  if (!form.amount.trim()) {
    errors.amount = 'Nhập số tiền'
  } else if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount <= 0) {
    errors.amount = 'Số tiền phải là số nguyên dương'
  } else if (amount > 100_000_000) {
    errors.amount = 'Số tiền tối đa 100.000.000 (dữ liệu hư cấu)'
  }

  if (!form.description.trim()) errors.description = 'Nhập mô tả giao dịch'
  else if (form.description.trim().length > 120) errors.description = 'Mô tả tối đa 120 ký tự'

  return errors
}

export function PaymentPage() {
  const formId = useId()
  const [form, setForm] = useState<PaymentForm>(EMPTY_FORM)
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [created, setCreated] = useState<Transaction | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const update = (field: keyof PaymentForm) => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setSubmitError(null)
  }

  const reset = () => {
    setForm(EMPTY_FORM)
    setErrors({})
    setCreated(null)
    setSubmitError(null)
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors = validate(form)
    setErrors(nextErrors)

    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    setSubmitError(null)
    setCreated(null)

    try {
      // Only business fields are sent. The backend owns id, nonce, timestamps
      // and every security status; sending them would be rejected with 422.
      const transaction = await api.transactions.create({
        sender: form.sender.trim(),
        receiver: form.receiver.trim(),
        amount: Number(form.amount),
        description: form.description.trim(),
      })
      setCreated(transaction)
      setForm(EMPTY_FORM)
      setErrors({})
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Không tạo được giao dịch, thử lại sau.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="F02 · Payment Simulator"
        title="Tạo giao dịch mô phỏng"
        description="Nhập thông tin hư cấu để tạo giao dịch. Backend kiểm tra dữ liệu, lưu vào SQLite và trả về mã giao dịch; form này không gửi bất kỳ giá trị xác thực nào."
      />

      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <Card.Header>
            <Card.Title>Thông tin giao dịch</Card.Title>
            <Card.Description>Tất cả trường đều bắt buộc</Card.Description>
          </Card.Header>
          <Card.Content>
            <form className="flex flex-col gap-4" noValidate onSubmit={handleSubmit}>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  isInvalid={Boolean(errors.sender)}
                  name={`${formId}-sender`}
                  onChange={update('sender')}
                  value={form.sender}
                >
                  <Label>Người gửi</Label>
                  <Input placeholder="Nguyễn An" />
                  <FieldError>{errors.sender}</FieldError>
                </TextField>

                <TextField
                  isInvalid={Boolean(errors.receiver)}
                  name={`${formId}-receiver`}
                  onChange={update('receiver')}
                  value={form.receiver}
                >
                  <Label>Người nhận</Label>
                  <Input placeholder="Trần Bình" />
                  <FieldError>{errors.receiver}</FieldError>
                </TextField>
              </div>

              <TextField
                isInvalid={Boolean(errors.amount)}
                name={`${formId}-amount`}
                onChange={update('amount')}
                value={form.amount}
              >
                <Label>Số tiền (VND)</Label>
                <Input inputMode="numeric" placeholder="250000" />
                <Description>Số nguyên dương, tối đa 100.000.000</Description>
                <FieldError>{errors.amount}</FieldError>
              </TextField>

              <TextField
                isInvalid={Boolean(errors.description)}
                name={`${formId}-description`}
                onChange={update('description')}
                value={form.description}
              >
                <Label>Mô tả</Label>
                <TextArea placeholder="Học phí lớp an toàn thông tin" rows={3} />
                <Description>{form.description.length}/120 ký tự</Description>
                <FieldError>{errors.description}</FieldError>
              </TextField>

              <div className="flex flex-wrap items-center gap-3">
                <Button isDisabled={submitting} type="submit" variant="primary">
                  {submitting ? 'Đang tạo…' : 'Tạo giao dịch'}
                </Button>
                <Button type="button" variant="ghost" onPress={reset}>
                  Xoá form
                </Button>
                {submitting && <Spinner size="sm" />}
              </div>
            </form>
          </Card.Content>
        </Card>

        <Card className="xl:col-span-2">
          <Card.Header>
            <Card.Title>{created ? 'Giao dịch đã lưu' : 'Xem trước payload'}</Card.Title>
            <Card.Description>
              {created
                ? 'Bản ghi do backend trả về sau khi ghi vào SQLite'
                : 'Chỉ gồm các trường nghiệp vụ, không có dữ liệu xác thực'}
            </Card.Description>
          </Card.Header>
          <Card.Content className="flex flex-col gap-4">
            {created ? (
              <>
                <Alert status="success">
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Title>Đã tạo giao dịch {created.id}</Alert.Title>
                    <Alert.Description>
                      Giao dịch đang ở trạng thái chờ. Phase 3 sẽ băm SHA-256 và ký HMAC-SHA256
                      trên backend, sau đó mới kết luận hợp lệ hay không.
                    </Alert.Description>
                  </Alert.Content>
                </Alert>

                <dl className="flex flex-col gap-3 text-sm">
                  <div className="flex justify-between gap-4 border-b border-separator pb-2">
                    <dt className="text-muted">Mã giao dịch</dt>
                    <dd className="font-mono-data text-right text-xs">{created.id}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-separator pb-2">
                    <dt className="text-muted">Số tiền</dt>
                    <dd className="font-mono-data text-right tabular-nums">
                      {formatCurrency(created.amount)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-separator pb-2">
                    <dt className="text-muted">Thời gian</dt>
                    <dd className="font-mono-data text-right text-xs">
                      {formatDateTime(created.created_at)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-b border-separator pb-2">
                    <dt className="text-muted">Bảo mật</dt>
                    <dd>
                      <SecurityStatusChip status={created.security_status} />
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Xử lý</dt>
                    <dd>
                      <TransactionStatusChip status={created.transaction_status} />
                    </dd>
                  </div>
                </dl>

                <a
                  className="text-sm font-medium text-accent underline underline-offset-4"
                  href="#/transactions"
                >
                  Xem trong Transaction Monitor →
                </a>
              </>
            ) : (
              <>
                {submitError && (
                  <Alert status="danger">
                    <Alert.Indicator />
                    <Alert.Content>
                      <Alert.Title>Không tạo được giao dịch</Alert.Title>
                      <Alert.Description>{submitError}</Alert.Description>
                    </Alert.Content>
                  </Alert>
                )}

                <p className="text-sm text-muted">
                  Điền form và bấm “Tạo giao dịch” để gửi payload tới{' '}
                  <code>POST /api/transactions</code>.
                </p>

                <dl className="flex flex-col gap-3 text-sm">
                  <div className="flex justify-between gap-4 border-b border-separator pb-2">
                    <dt className="text-muted">sender</dt>
                    <dd className="font-mono-data text-right">{form.sender || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-separator pb-2">
                    <dt className="text-muted">receiver</dt>
                    <dd className="font-mono-data text-right">{form.receiver || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-separator pb-2">
                    <dt className="text-muted">amount</dt>
                    <dd className="font-mono-data text-right">
                      {form.amount && Number(form.amount) > 0
                        ? formatCurrency(Number(form.amount))
                        : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">description</dt>
                    <dd className="max-w-[60%] text-right">{form.description || '—'}</dd>
                  </div>
                </dl>

                <p className="text-xs leading-relaxed text-muted">
                  Không có trường <code>hash</code>, <code>signature</code> hay{' '}
                  <code>status</code> trong payload — backend từ chối mọi giá trị xác thực do
                  client gửi lên.
                </p>
              </>
            )}
          </Card.Content>
        </Card>
      </div>
    </div>
  )
}
