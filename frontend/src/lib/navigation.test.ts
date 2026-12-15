import { describe, expect, it } from 'vitest'

import { DEFAULT_SECTION, parseHash } from './navigation'

describe('parseHash', () => {
  it('reads a known section from the hash', () => {
    expect(parseHash('#/payment')).toBe('payment')
    expect(parseHash('#transactions')).toBe('transactions')
  })

  it('falls back to the default section for unknown or empty hashes', () => {
    expect(parseHash('')).toBe(DEFAULT_SECTION)
    expect(parseHash('#/does-not-exist')).toBe(DEFAULT_SECTION)
  })
})
