import { Chip } from '@heroui/react'

import type { SecurityStatus, TransactionStatus } from '../data/placeholders'

type ChipColor = 'success' | 'warning' | 'danger' | 'default' | 'accent'

interface ChipSpec {
  label: string
  color: ChipColor
}

const SECURITY_SPEC: Record<SecurityStatus, ChipSpec> = {
  verified: { label: 'VERIFIED', color: 'success' },
  tampered: { label: 'TAMPERED', color: 'danger' },
  replayed: { label: 'REPLAY', color: 'warning' },
  pending: { label: 'PENDING', color: 'default' },
}

const TRANSACTION_SPEC: Record<TransactionStatus, ChipSpec> = {
  accepted: { label: 'ACCEPTED', color: 'success' },
  rejected: { label: 'REJECTED', color: 'danger' },
  pending: { label: 'PENDING', color: 'default' },
}

export function SecurityStatusChip({ status }: { status: SecurityStatus }) {
  const spec = SECURITY_SPEC[status]
  return (
    <Chip color={spec.color} size="sm" variant="soft">
      {spec.label}
    </Chip>
  )
}

export function TransactionStatusChip({ status }: { status: TransactionStatus }) {
  const spec = TRANSACTION_SPEC[status]
  return (
    <Chip color={spec.color} size="sm" variant="soft">
      {spec.label}
    </Chip>
  )
}
