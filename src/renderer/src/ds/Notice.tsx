import { CircleAlert, Info, WifiOff } from 'lucide-react'
import { cx } from '@renderer/lib/cx'

export interface NoticeProps {
  /** danger: erro que impede seguir. info: orientação. offline: sem servidor. */
  tone?: 'danger' | 'info' | 'offline'
  children: React.ReactNode
  className?: string
  action?: React.ReactNode
}

const TONES = {
  danger: {
    box: 'border-danger/40 bg-status-alert-soft text-ink',
    icon: CircleAlert,
    iconClass: 'text-danger'
  },
  info: { box: 'border-line bg-primary-soft text-ink', icon: Info, iconClass: 'text-primary' },
  offline: {
    box: 'border-accent/50 bg-status-waiting-soft text-ink',
    icon: WifiOff,
    iconClass: 'text-status-waiting'
  }
} as const

/** Aviso em linha, dentro do fluxo da tela (não flutua). Erros dizem o que fazer. */
export function Notice({ tone = 'info', children, className, action }: NoticeProps) {
  const t = TONES[tone]
  const Icon = t.icon
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cx('flex items-start gap-2 rounded-md border px-3 py-2', t.box, className)}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden className={cx('mt-0.5 flex-none', t.iconClass)} />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  )
}
