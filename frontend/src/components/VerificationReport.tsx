import { Alert, Card } from '@heroui/react'

import type { TransactionSnapshot } from '../lib/api'
import { formatCurrency, formatDateTime } from '../lib/format'
import type { VerificationReportData } from '../lib/reports'
import { CompareDigest } from './CompareDigest'
import { SecurityStatusChip, TransactionStatusChip } from './StatusChip'

const SNAPSHOT_ROWS: Array<{ key: keyof TransactionSnapshot; label: string }> = [
  { key: 'sender', label: 'sender' },
  { key: 'receiver', label: 'receiver' },
  { key: 'amount', label: 'amount' },
  { key: 'description', label: 'description' },
  { key: 'created_at', label: 'created_at' },
]

function displayValue(key: keyof TransactionSnapshot, value: string | number): string {
  if (key === 'amount' && typeof value === 'number') return formatCurrency(value)
  if (key === 'created_at' && typeof value === 'string') return formatDateTime(value)
  return String(value)
}

function SnapshotCard({
  title,
  description,
  data,
  compareWith,
}: {
  title: string
  description: string
  data: TransactionSnapshot
  compareWith?: TransactionSnapshot | null
}) {
  return (
    <Card>
      <Card.Header>
        <Card.Title>{title}</Card.Title>
        <Card.Description>{description}</Card.Description>
      </Card.Header>
      <Card.Content>
        <dl className="flex flex-col gap-2 text-sm">
          {SNAPSHOT_ROWS.map(({ key, label }) => {
            const changed =
              compareWith !== undefined &&
              compareWith !== null &&
              String(data[key]) !== String(compareWith[key])
            return (
              <div key={key} className="flex justify-between gap-4">
                <dt className="font-mono-data text-xs text-muted">{label}</dt>
                <dd
                  className={`max-w-[70%] text-right ${changed ? 'font-semibold text-danger' : ''}`}
                >
                  {displayValue(key, data[key])}
                </dd>
              </div>
            )
          })}
        </dl>
      </Card.Content>
    </Card>
  )
}

/**
 * Full verification view: PASS/FAIL verdict, original vs modified data,
 * SHA-256 and HMAC-SHA256 comparison, explanation and statuses.
 * Every value comes from a backend response; no crypto happens here.
 */
export function VerificationReport({ report }: { report: VerificationReportData }) {
  const pass = report.outcome === 'pass'

  return (
    <div className="flex flex-col gap-5">
      <Alert status={pass ? 'success' : 'danger'}>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>
            {pass ? 'PASS' : 'FAIL'} – {report.headline}
          </Alert.Title>
          <Alert.Description>
            {report.summary} · Giao dịch {report.transactionId} · kịch bản {report.attackLabel}.
          </Alert.Description>
        </Alert.Content>
      </Alert>

      {(report.securityStatus || report.transactionStatus) && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>Trạng thái do backend ghi nhận:</span>
          {report.securityStatus && <SecurityStatusChip status={report.securityStatus} />}
          {report.transactionStatus && (
            <TransactionStatusChip status={report.transactionStatus} />
          )}
        </div>
      )}

      {report.originalData && (
        <div className="grid gap-4 lg:grid-cols-2">
          <SnapshotCard
            data={report.originalData}
            description="Bản ghi đã ký và lưu trong database"
            title="Dữ liệu gốc"
          />
          {report.modifiedData && (
            <SnapshotCard
              compareWith={report.originalData}
              data={report.modifiedData}
              description={
                report.modifiedNote ?? 'Bản tin kẻ tấn công gửi tới, giữ nguyên chữ ký cũ'
              }
              title={report.modifiedTitle ?? 'Dữ liệu bị sửa'}
            />
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <Card.Header>
            <Card.Title>SHA-256</Card.Title>
            <Card.Description>
              Backend tính lại hash trên dữ liệu hiện tại và so với hash gốc
            </Card.Description>
          </Card.Header>
          <Card.Content>
            <CompareDigest
              candidate={report.recomputedHash}
              candidateLabel="Hash tính lại"
              label="Original vs recomputed"
              match={report.hashMatches}
              original={report.originalHash}
              originalLabel="Hash gốc"
            />
          </Card.Content>
        </Card>

        <Card>
          <Card.Header>
            <Card.Title>HMAC-SHA256</Card.Title>
            <Card.Description>
              Chữ ký gốc và chữ ký backend tính lại bằng khoá bí mật
            </Card.Description>
          </Card.Header>
          <Card.Content>
            <CompareDigest
              candidate={report.expectedSignature ?? undefined}
              candidateLabel="Chữ ký tính lại"
              label={report.expectedSignature !== null ? 'Original vs expected' : 'Chữ ký gốc'}
              match={report.signatureValid}
              matchLabel={report.signatureMatchLabel}
              original={report.originalSignature}
              originalLabel="Chữ ký gốc"
            />
          </Card.Content>
        </Card>
      </div>

      <Card>
        <Card.Header>
          <Card.Title>Vì sao kết quả như vậy?</Card.Title>
          <Card.Description>Giải thích do backend trả về</Card.Description>
        </Card.Header>
        <Card.Content className="flex flex-col gap-4">
          <p className="text-sm leading-relaxed text-muted">{report.explanation}</p>
          {report.canonicalPayload && (
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold tracking-wider text-muted uppercase">
                Canonical payload đã ký
              </p>
              <p className="font-mono-data rounded-lg border border-border bg-surface-secondary p-3 text-[11px] leading-relaxed">
                {report.canonicalPayload}
              </p>
            </div>
          )}
        </Card.Content>
      </Card>
    </div>
  )
}
