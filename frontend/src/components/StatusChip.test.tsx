import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { SecurityStatusChip, TransactionStatusChip } from './StatusChip'

describe('status chips', () => {
  it.each([
    ['verified', 'VERIFIED'],
    ['tampered', 'TAMPERED'],
    ['replayed', 'REPLAY'],
    ['pending', 'PENDING'],
  ] as const)('renders security status %s as %s', (status, label) => {
    render(<SecurityStatusChip status={status} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it.each([
    ['accepted', 'ACCEPTED'],
    ['rejected', 'REJECTED'],
    ['pending', 'PENDING'],
  ] as const)('renders transaction status %s as %s', (status, label) => {
    render(<TransactionStatusChip status={status} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })
})
