import { Card } from '@heroui/react'

interface StatCardProps {
  label: string
  value: number | string
  hint?: string
  tone?: 'default' | 'success' | 'danger' | 'warning' | 'accent'
}

const TONE_TEXT: Record<NonNullable<StatCardProps['tone']>, string> = {
  default: 'text-foreground',
  success: 'text-success',
  danger: 'text-danger',
  warning: 'text-warning',
  accent: 'text-accent',
}

export function StatCard({ label, value, hint, tone = 'default' }: StatCardProps) {
  return (
    <Card className="gap-1">
      <Card.Content>
        <p className="text-xs font-medium tracking-wider text-muted uppercase">{label}</p>
        <p className={`mt-2 text-3xl font-semibold tabular-nums ${TONE_TEXT[tone]}`}>{value}</p>
        {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
      </Card.Content>
    </Card>
  )
}
