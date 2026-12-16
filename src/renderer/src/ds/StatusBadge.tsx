import { STATUS_META, type OSStatus, type StatusTone } from '@shared/os-status'
import { useState } from 'react'
import { cx } from '@renderer/lib/cx'

export interface StatusBadgeProps {
  /** Um dos 12 status da OS; o tom de cor é escolhido a partir dele. */
  status: OSStatus
  /** Força um tom, ex.: 'alert' para "Pronta há 32 dias". */
  tone?: StatusTone
  /** Substitui o rótulo padrão. */
  children?: React.ReactNode
  className?: string
}

export const TONE_CLASSES: Record<StatusTone, string> = {
  intake: 'text-status-intake bg-status-intake-soft',
  waiting: 'text-status-waiting bg-status-waiting-soft',
  progress: 'text-status-progress bg-status-progress-soft',
  blocked: 'text-status-blocked bg-status-blocked-soft',
  ready: 'text-status-ready bg-status-ready-soft',
  closed: 'text-status-closed bg-status-closed-soft',
  alert: 'text-status-alert bg-status-alert-soft'
}

export function StatusBadge({ status, tone, children, className }: StatusBadgeProps) {
  const meta = STATUS_META[status]
  const t = tone ?? meta.tone
  // Quando o status muda com o selo na tela, um anel se abre uma vez: dá para notar a mudança.
  const [prev, setPrev] = useState(status)
  const [changes, setChanges] = useState(0)
  if (prev !== status) {
    setPrev(status)
    setChanges((n) => n + 1)
  }
  return (
    <span
      key={changes}
      data-tone={t}
      title={meta.label}
      className={cx(
        'inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-label whitespace-nowrap',
        TONE_CLASSES[t],
        changes > 0 && 'animate-ping-once',
        className
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {children ?? meta.label}
    </span>
  )
}
