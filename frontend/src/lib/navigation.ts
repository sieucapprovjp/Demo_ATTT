/**
 * Lightweight hash-based navigation.
 *
 * The app has five fixed sections, so a router dependency would add weight
 * without adding value. Hash routing keeps deep links working and survives
 * reloads, which matters because transaction history must persist (F06).
 */

import { useCallback, useEffect, useState } from 'react'

export const SECTIONS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    description: 'Tổng quan giao dịch và sự kiện bảo mật',
    icon: '◧',
  },
  {
    id: 'payment',
    label: 'Payment Simulator',
    description: 'Tạo giao dịch thanh toán hư cấu',
    icon: '⇄',
  },
  {
    id: 'attack',
    label: 'Attack Simulator',
    description: 'Giả lập sửa đổi dữ liệu và replay',
    icon: '⚠',
  },
  {
    id: 'security',
    label: 'Security Center',
    description: 'So sánh dữ liệu gốc và dữ liệu bị sửa',
    icon: '🛡',
  },
  {
    id: 'transactions',
    label: 'Transaction Monitor',
    description: 'Danh sách giao dịch và trạng thái',
    icon: '≡',
  },
] as const

export type SectionId = (typeof SECTIONS)[number]['id']

export const DEFAULT_SECTION: SectionId = 'dashboard'

const SECTION_IDS = new Set<string>(SECTIONS.map((section) => section.id))

export function parseHash(hash: string): SectionId {
  const id = hash.replace(/^#\/?/, '')
  return SECTION_IDS.has(id) ? (id as SectionId) : DEFAULT_SECTION
}

export function useHashRoute(): [SectionId, (id: SectionId) => void] {
  const [section, setSection] = useState<SectionId>(() => parseHash(window.location.hash))

  useEffect(() => {
    const onHashChange = () => setSection(parseHash(window.location.hash))
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const navigate = useCallback((id: SectionId) => {
    window.location.hash = `#/${id}`
    setSection(id)
  }, [])

  return [section, navigate]
}
