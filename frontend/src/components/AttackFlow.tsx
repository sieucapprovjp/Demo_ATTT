export interface FlowNode {
  role: string
  title: string
  detail: string
  tone: 'neutral' | 'danger' | 'success' | 'warning'
}

const TONE_CLASSES: Record<FlowNode['tone'], string> = {
  neutral: 'border-border bg-surface',
  danger: 'border-danger/40 bg-danger-soft',
  success: 'border-success/40 bg-success-soft',
  warning: 'border-warning/40 bg-warning-soft',
}

/**
 * Sender → Transaction Channel → Attacker → Receiver.
 *
 * Static layout in Phase 1; Phase 5 adds state transitions and verification
 * results to the same component.
 */
export function AttackFlow({ nodes }: { nodes: FlowNode[] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-[repeat(4,minmax(0,1fr))] sm:items-stretch">
      {nodes.map((node, index) => (
        <div key={node.role} className="flex items-stretch gap-2">
          <div
            className={`flex w-full flex-col gap-1 rounded-xl border p-3 ${TONE_CLASSES[node.tone]}`}
          >
            <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
              {node.role}
            </p>
            <p className="text-sm font-medium">{node.title}</p>
            <p className="text-xs leading-relaxed text-muted">{node.detail}</p>
          </div>
          {index < nodes.length - 1 && (
            <div aria-hidden="true" className="hidden items-center sm:flex">
              <span className="text-muted">→</span>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
