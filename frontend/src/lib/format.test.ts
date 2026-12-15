import { describe, expect, it } from 'vitest'

import { formatCurrency, formatDateTime, truncateDigest } from './format'

describe('format helpers', () => {
  it('formats VND amounts without decimals', () => {
    expect(formatCurrency(250000).replace(/\s/g, ' ')).toMatch(/250\.000/)
  })

  it('returns an em dash for an invalid timestamp', () => {
    expect(formatDateTime('not-a-date')).toBe('—')
  })

  it('keeps short digests unchanged', () => {
    expect(truncateDigest('abcdef')).toBe('abcdef')
  })

  it('truncates long digests while keeping both ends', () => {
    const digest = 'a'.repeat(32) + 'b'.repeat(32)
    const shortened = truncateDigest(digest, 6)

    expect(shortened).toBe('aaaaaa…bbbbbb')
  })
})
