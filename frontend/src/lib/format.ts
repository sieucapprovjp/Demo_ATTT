/** Presentation helpers. Pure functions only - no security logic lives here. */

const currencyFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
})

const dateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'medium',
})

export function formatCurrency(amount: number): string {
  return currencyFormatter.format(amount)
}

export function formatDateTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp)
  return Number.isNaN(date.getTime()) ? '—' : dateTimeFormatter.format(date)
}

/** Shortens long hex digests for tables while keeping both ends visible. */
export function truncateDigest(digest: string, visible = 10): string {
  if (digest.length <= visible * 2 + 1) return digest
  return `${digest.slice(0, visible)}…${digest.slice(-visible)}`
}
