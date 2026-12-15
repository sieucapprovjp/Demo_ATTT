import { Alert, Card, Chip } from '@heroui/react'

import { DemoDataNotice } from '../components/DemoDataNotice'
import { PageHeader } from '../components/PageHeader'
import { PLACEHOLDER_REPORT } from '../data/placeholders'

function CompareRow({ label, original, candidate }: { label: string; original: string; candidate: string }) {
  const match = original === candidate
  return (
    <div className="flex flex-col gap-1 border-b border-separator py-3 last:border-b-0">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold tracking-wider text-muted uppercase">{label}</p>
        <Chip color={match ? 'success' : 'danger'} size="sm" variant="soft">
          {match ? 'MATCH' : 'MISMATCH'}
        </Chip>
      </div>
      <p className="font-mono-data text-[11px] leading-relaxed text-foreground">{original}</p>
      <p className="font-mono-data text-[11px] leading-relaxed text-muted">{candidate}</p>
    </div>
  )
}

export function SecurityCenterPage() {
  const report = PLACEHOLDER_REPORT
  const verdictPass = report.signatureMatches && report.hashMatches

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="F05 · Security Center"
        title="Trung tâm phân tích bảo mật"
        description="Đối chiếu dữ liệu gốc với dữ liệu sau khi bị can thiệp: hash tương ứng, HMAC gốc và HMAC backend tính lại trên dữ liệu hiện tại."
      />

      <DemoDataNotice what="Security Center" />

      <Alert status={verdictPass ? 'success' : 'danger'}>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>
            {verdictPass ? 'PASS – chữ ký hợp lệ' : 'FAIL – dữ liệu đã bị thay đổi'}
          </Alert.Title>
          <Alert.Description>
            Giao dịch {report.transactionId} · kịch bản {report.attack}. Kết luận này do backend tính;
            frontend chỉ hiển thị.
          </Alert.Description>
        </Alert.Content>
      </Alert>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <Card.Header>
            <Card.Title>Dữ liệu gốc</Card.Title>
            <Card.Description>Bản ghi đã ký và lưu trong database</Card.Description>
          </Card.Header>
          <Card.Content>
            <dl className="flex flex-col gap-2 text-sm">
              {report.fields.map((field) => (
                <div key={field.field} className="flex justify-between gap-4">
                  <dt className="font-mono-data text-xs text-muted">{field.field}</dt>
                  <dd className="text-right">{field.original}</dd>
                </div>
              ))}
            </dl>
          </Card.Content>
        </Card>

        <Card>
          <Card.Header>
            <Card.Title>Dữ liệu bị sửa</Card.Title>
            <Card.Description>Bản tin kẻ tấn công gửi tới, giữ nguyên chữ ký cũ</Card.Description>
          </Card.Header>
          <Card.Content>
            <dl className="flex flex-col gap-2 text-sm">
              {report.fields.map((field) => {
                const changed = field.original !== field.modified
                return (
                  <div key={field.field} className="flex justify-between gap-4">
                    <dt className="font-mono-data text-xs text-muted">{field.field}</dt>
                    <dd className={`text-right ${changed ? 'font-semibold text-danger' : ''}`}>
                      {field.modified}
                    </dd>
                  </div>
                )
              })}
            </dl>
          </Card.Content>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <Card.Header>
            <Card.Title>SHA-256</Card.Title>
            <Card.Description>Dòng thứ hai là hash tính lại trên dữ liệu hiện tại</Card.Description>
          </Card.Header>
          <Card.Content>
            <CompareRow
              candidate={report.recomputedHash}
              label="Original vs recomputed"
              original={report.originalHash}
            />
          </Card.Content>
        </Card>

        <Card>
          <Card.Header>
            <Card.Title>HMAC-SHA256</Card.Title>
            <Card.Description>Chữ ký gốc và chữ ký backend tính lại bằng khoá bí mật</Card.Description>
          </Card.Header>
          <Card.Content>
            <CompareRow
              candidate={report.expectedSignature}
              label="Original vs expected"
              original={report.originalSignature}
            />
          </Card.Content>
        </Card>
      </div>

      <Card>
        <Card.Header>
          <Card.Title>Vì sao kết quả như vậy?</Card.Title>
          <Card.Description>Giải thích ở mức khái niệm, không phụ thuộc khoá cụ thể</Card.Description>
        </Card.Header>
        <Card.Content>
          <p className="text-sm leading-relaxed text-muted">{report.explanation}</p>
        </Card.Content>
      </Card>
    </div>
  )
}
