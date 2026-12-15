import { Button, Spinner } from '@heroui/react'

import { SECTIONS, type SectionId } from '../../lib/navigation'
import type { ConnectionState } from '../../hooks/useBackendHealth'

interface SidebarProps {
  active: SectionId
  onNavigate: (id: SectionId) => void
  connection: ConnectionState
  onRecheck: () => void
}

function ConnectionBadge({ connection }: { connection: ConnectionState }) {
  if (connection.kind === 'loading') {
    return (
      <div className="flex items-center gap-2 text-xs text-muted">
        <Spinner size="sm" /> Đang kiểm tra backend…
      </div>
    )
  }

  if (connection.kind === 'offline') {
    return (
      <div className="flex flex-col gap-1 text-xs">
        <span className="flex items-center gap-2 font-medium text-danger">
          <span className="size-2 rounded-full bg-danger" /> Backend offline
        </span>
        <span className="text-muted">Chạy uvicorn trong thư mục backend/</span>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1 text-xs">
      <span className="flex items-center gap-2 font-medium text-success">
        <span className="size-2 rounded-full bg-success" /> Backend online
      </span>
      <span className="text-muted">
        API v{connection.health.version} · SQLite{' '}
        {connection.health.database.ok ? 'connected' : 'error'}
      </span>
    </div>
  )
}

export function Sidebar({ active, onNavigate, connection, onRecheck }: SidebarProps) {
  return (
    <aside className="flex w-full shrink-0 flex-col gap-5 border-b border-border bg-surface/60 p-4 backdrop-blur sm:p-5 lg:sticky lg:top-0 lg:h-screen lg:w-72 lg:gap-6 lg:border-r lg:border-b-0">
      <div className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-xl bg-accent-soft text-lg text-accent">
          🛡
        </span>
        <div className="leading-tight">
          <p className="text-sm font-semibold">Payment Security</p>
          <p className="text-xs text-muted">Lab · mô phỏng giáo dục</p>
        </div>
      </div>

      <nav
        aria-label="Điều hướng chính"
        className="flex flex-1 flex-col gap-1 overflow-x-auto lg:overflow-visible"
      >
        {SECTIONS.map((section) => {
          const isActive = section.id === active
          return (
            <button
              key={section.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onNavigate(section.id)}
              className={[
                'group flex min-w-fit items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                isActive
                  ? 'bg-accent-soft text-foreground'
                  : 'text-muted hover:bg-default-soft hover:text-foreground',
              ].join(' ')}
            >
              <span
                aria-hidden="true"
                className={`mt-0.5 text-sm ${isActive ? 'text-accent' : 'text-muted'}`}
              >
                {section.icon}
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-medium">{section.label}</span>
                <span className="hidden text-[11px] leading-snug text-muted lg:block">
                  {section.description}
                </span>
              </span>
            </button>
          )
        })}
      </nav>

      <div className="flex flex-col gap-3 border-t border-border pt-4">
        <ConnectionBadge connection={connection} />
        <Button size="sm" variant="secondary" onPress={onRecheck}>
          Kiểm tra lại
        </Button>
        <p className="text-[11px] leading-relaxed text-muted">
          Chỉ dùng dữ liệu hư cấu. Không kết nối ngân hàng thật.
        </p>
      </div>
    </aside>
  )
}
