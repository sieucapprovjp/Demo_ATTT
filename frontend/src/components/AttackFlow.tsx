import { motion, useReducedMotion } from 'motion/react'

export interface FlowNode {
  role: string
  title: string
  detail: string
  tone: 'neutral' | 'danger' | 'success' | 'warning'
  /** Optional result badge such as PASS / FAIL / 409. */
  badge?: string
}

const TONE_CLASSES: Record<FlowNode['tone'], string> = {
  neutral: 'border-border bg-surface',
  danger: 'border-danger/40 bg-danger-soft',
  success: 'border-success/40 bg-success-soft',
  warning: 'border-warning/40 bg-warning-soft',
}

const BADGE_CLASSES: Record<FlowNode['tone'], string> = {
  neutral: 'bg-default-soft text-muted',
  danger: 'bg-danger/15 text-danger',
  success: 'bg-success/15 text-success',
  warning: 'bg-warning/15 text-warning',
}

/**
 * Sender → Transaction Channel → Attacker → Receiver.
 *
 * Phase 5 adds state transitions and verification results: nodes animate in
 * as the backend report arrives, arrows carry a moving packet hint, and the
 * receiver node shows the verdict badge. Motion is disabled when the user
 * prefers reduced motion.
 */
export function AttackFlow({ nodes }: { nodes: FlowNode[] }) {
  const reduceMotion = useReducedMotion()

  return (
    <ol
      aria-label="Luồng giao dịch"
      className="grid gap-2 sm:grid-cols-[repeat(4,minmax(0,1fr))] sm:items-stretch"
    >
      {nodes.map((node, index) => (
        <li key={node.role} className="flex items-stretch gap-2">
          <motion.div
            animate={{ opacity: 1, y: 0 }}
            className={`flex w-full flex-col gap-1 rounded-xl border p-3 ${TONE_CLASSES[node.tone]}`}
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            transition={{ delay: reduceMotion ? 0 : index * 0.08, duration: 0.25 }}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                {node.role}
              </p>
              {node.badge && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${BADGE_CLASSES[node.tone]}`}
                >
                  {node.badge}
                </span>
              )}
            </div>
            <p className="text-sm font-medium">{node.title}</p>
            <p className="text-xs leading-relaxed text-muted">{node.detail}</p>
          </motion.div>
          {index < nodes.length - 1 && (
            <div aria-hidden="true" className="hidden items-center sm:flex">
              <motion.span
                animate={
                  reduceMotion ? undefined : { opacity: [0.35, 1, 0.35], x: [0, 4, 0] }
                }
                className="text-muted"
                transition={
                  reduceMotion
                    ? undefined
                    : { delay: index * 0.2, duration: 1.2, repeat: Infinity }
                }
              >
                →
              </motion.span>
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}
