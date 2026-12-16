import { Chip } from '@heroui/react'

interface CompareDigestProps {
  label: string
  original: string | null
  candidate?: string | null
  match: boolean
  /** Override the badge text (defaults to MATCH / MISMATCH). */
  matchLabel?: string
  originalLabel?: string
  candidateLabel?: string
}

/**
 * Shows an original cryptographic value next to the value the backend
 * recomputed, with a MATCH / MISMATCH badge. Purely presentational.
 */
export function CompareDigest({
  label,
  original,
  candidate,
  match,
  matchLabel,
  originalLabel = 'Gốc',
  candidateLabel = 'Tính lại',
}: CompareDigestProps) {
  return (
    <div className="flex flex-col gap-2 border-b border-separator py-3 first:pt-0 last:border-b-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold tracking-wider text-muted uppercase">{label}</p>
        <Chip color={match ? 'success' : 'danger'} size="sm" variant="soft">
          {matchLabel ?? (match ? 'MATCH' : 'MISMATCH')}
        </Chip>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-[11px] font-medium text-muted">{originalLabel}</p>
        <p className="font-mono-data text-[11px] leading-relaxed text-foreground">
          {original ?? '— (bản ghi chưa được ký)'}
        </p>
      </div>
      {candidate !== undefined && (
        <div className="flex flex-col gap-1">
          <p className="text-[11px] font-medium text-muted">{candidateLabel}</p>
          <p className="font-mono-data text-[11px] leading-relaxed text-muted">
            {candidate ?? '— (backend không công bố giá trị này)'}
          </p>
        </div>
      )}
    </div>
  )
}
