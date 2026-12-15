import { Alert, Button, Card, Description, FieldError, Input, Label, TextArea, TextField } from '@heroui/react'
import { useId, useState } from 'react'

import { DemoDataNotice } from '../components/DemoDataNotice'
import { PageHeader } from '../components/PageHeader'
import { formatCurrency } from '../lib/format'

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
  if (!form.receiver.trim()) errors.receiver = 'Nhập tên người nhận'
  if (form.sender.trim() && form.sender.trim() === form.receiver.trim()) {
    errors.receiver = 'Người nhận phải khác người gửi'
  }

  const amount = Number(form.amount)
  if (!form.amount.trim()) {
    errors.amount = 'Nhập số tiền'
  } else if (!Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Số tiền phải là số dương'
  } else if (amount > 100_000_000) {
    errors.amount = 'Số tiền tối đa 100.000.000 (dữ liệu hư cấu)'
  }

  if (!form.description.trim()) errors.description = 'Nhập mô tả giao dịch'
  if (form.description.length > 120) errors.description = 'Mô tả tối đa 120 ký tự'

  return errors
}

export function PaymentPage() {
  const formId = useId()
  const [form, setForm] = useState<PaymentForm>(EMPTY_FORM)
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitted, setSubmitted] = useState<PaymentForm | null>(null)

  const update = (field: keyof PaymentForm) => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setSubmitted(null)
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors = validate(form)
    setErrors(nextErrors)

    if (Object.keys(nextErrors).length > 0) return

    // Phase 2 replaces this with POST /api/transactions. The frontend never
    // sends hash, signature or status: the backend owns those fields.
    setSubmitted(form)
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="F02 · Payment Simulator"
        title="Tạo giao dịch mô phỏng"
        description="Nhập thông tin hư cấu để tạo giao dịch. Backend sẽ băm SHA-256 và ký HMAC-SHA256 sau khi nhận dữ liệu; form này không gửi bất kỳ giá trị xác thực nào."
      />

      <DemoDataNotice what="Form giao dịch" />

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
                <Description>Chỉ số dương, tối đa 100.000.000</Description>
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

              <div className="flex items-center gap-3">
                <Button type="submit" variant="primary">
                  Tạo giao dịch
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onPress={() => {
                    setForm(EMPTY_FORM)
                    setErrors({})
                    setSubmitted(null)
                  }}
                >
                  Xoá form
                </Button>
              </div>
            </form>
          </Card.Content>
        </Card>

        <Card className="xl:col-span-2">
          <Card.Header>
            <Card.Title>Xem trước payload</Card.Title>
            <Card.Description>Dữ liệu sẽ được gửi tới backend ở Phase 2</Card.Description>
          </Card.Header>
          <Card.Content className="flex flex-col gap-4">
            {submitted ? (
              <Alert status="success">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>Form hợp lệ</Alert.Title>
                  <Alert.Description>
                    Phase 2 sẽ gửi payload dưới đây tới <code>POST /api/transactions</code>.
                  </Alert.Description>
                </Alert.Content>
              </Alert>
            ) : (
              <p className="text-sm text-muted">
                Điền form và bấm “Tạo giao dịch” để xem payload hợp lệ.
              </p>
            )}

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
                  {form.amount && Number(form.amount) > 0 ? formatCurrency(Number(form.amount)) : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">description</dt>
                <dd className="max-w-[60%] text-right">{form.description || '—'}</dd>
              </div>
            </dl>

            <p className="text-xs leading-relaxed text-muted">
              Không có trường <code>hash</code>, <code>signature</code> hay <code>status</code> trong
              payload — backend từ chối mọi giá trị xác thực do client gửi lên.
            </p>
          </Card.Content>
        </Card>
      </div>
    </div>
  )
}
