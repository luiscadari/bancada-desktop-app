import { cx } from '@renderer/lib/cx'
import { Icon, type IconName } from './Icon'

export type SyncState = 'synced' | 'syncing' | 'offline' | 'conflict'

export interface SyncIndicatorProps {
  state: SyncState
  /** Alterações locais ainda não enviadas (offline, syncing) ou conflitos na fila do dono (conflict). */
  pending?: number
  /** Texto da última sincronização, ex.: "há 2 min". */
  lastSync?: string
  /** Abre o painel de sincronização com as pendências (RF-42). */
  onClick?: () => void
  className?: string
}

const SYNC: Record<SyncState, { icon: IconName; tone: string; text: (p: SyncIndicatorProps) => string }> = {
  synced: {
    icon: 'cloudCheck',
    tone: 'text-ink-muted',
    text: (p) => 'Sincronizado' + (p.lastSync ? ' · ' + p.lastSync : '')
  },
  syncing: {
    icon: 'refresh',
    tone: 'text-ink-muted',
    text: (p) => 'Sincronizando' + (p.pending ? ` ${p.pending} alterações` : '…')
  },
  offline: {
    icon: 'cloudOff',
    tone: 'text-ink bg-surface-sunken border-line',
    text: (p) => `Sem internet · ${p.pending ?? 0} pendentes`
  },
  conflict: {
    icon: 'alert',
    tone: 'text-status-alert bg-status-alert-soft',
    text: (p) => {
      const n = p.pending || 1
      return n + (n > 1 ? ' conflitos para revisar' : ' conflito para revisar')
    }
  }
}

export function SyncIndicator(props: SyncIndicatorProps) {
  const s = SYNC[props.state]
  const className = cx(
    'inline-flex h-7 items-center gap-2 rounded-md border border-transparent px-2 text-label',
    'transition-[color,background-color,border-color] duration-(--dur-base) ease-out',
    s.tone,
    props.onClick && 'press cursor-pointer hover:brightness-[.96]',
    props.className
  )
  // Ao mudar de estado (ex.: caiu a internet), ícone e texto novos entram com fade.
  const content = (
    <>
      <span key={props.state} className="animate-fade-in inline-flex items-center gap-2">
        <span className={cx(props.state === 'syncing' && 'animate-spin-slow')}>
          <Icon name={s.icon} size={16} />
        </span>
        <span>{s.text(props)}</span>
      </span>
      {props.state === 'offline' && props.pending ? (
        <span className="tabular h-[18px] min-w-[18px] rounded-full bg-accent px-[5px] text-center text-[11px] leading-[18px] text-on-accent">
          {props.pending}
        </span>
      ) : null}
    </>
  )
  return props.onClick ? (
    <button type="button" className={className} onClick={props.onClick} aria-live="polite">
      {content}
    </button>
  ) : (
    <span className={className} aria-live="polite">
      {content}
    </span>
  )
}
