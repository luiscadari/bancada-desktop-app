import type { OSStatus } from '@shared/os-status'
import { cx } from '@renderer/lib/cx'
import { Icon } from './Icon'
import { StatusBadge } from './StatusBadge'

export interface QueueRowProps {
  /** Número da OS, ex.: "MAT-000123". */
  numero: string
  status: OSStatus
  cliente: string
  /** Tipo, marca e modelo, ex.: "Impressora · HP LaserJet M428". */
  equipamento: string
  tecnico?: string
  /** Previsão de entrega já formatada, ex.: "Hoje 17h", "26/11". */
  previsao: string
  atrasada?: boolean
  /** Valor do orçamento já formatado, ex.: "R$ 380,00". */
  valor?: string
  /** Substitui o selo padrão, ex.: "Pronta há 32 dias" em tom de alerta. */
  badge?: React.ReactNode
  selected?: boolean
  /** Clique ou Enter na linha. */
  onClick?: () => void
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>
  ref?: React.Ref<HTMLDivElement>
  id?: string
  className?: string
  style?: React.CSSProperties
}

/**
 * Colunas em ordem fixa: número → status → cliente → técnico → previsão → valor.
 * Em contêiner estreito (`@container` em QueueTable), a coluna de técnico some antes da de valor.
 */
const GRID =
  'grid grid-cols-[104px_176px_minmax(180px,1fr)_120px_112px_96px] @max-[56rem]:grid-cols-[104px_176px_minmax(160px,1fr)_112px_96px]'

export function QueueTable({
  children,
  className,
  label = 'Fila de OS'
}: {
  children: React.ReactNode
  className?: string
  label?: string
}) {
  return (
    <div
      role="table"
      aria-label={label}
      className={cx('@container overflow-hidden rounded-lg border border-line bg-surface-raised', className)}
    >
      {children}
    </div>
  )
}

export function QueueHeader() {
  const cell = 'text-label text-ink-muted'
  return (
    <div
      role="row"
      className={cx(GRID, 'h-8 items-center gap-3 border-b border-line bg-surface-sunken px-4')}
    >
      <span role="columnheader" className={cell}>
        OS
      </span>
      <span role="columnheader" className={cell}>
        Status
      </span>
      <span role="columnheader" className={cell}>
        Cliente e equipamento
      </span>
      <span role="columnheader" className={cx(cell, '@max-[56rem]:hidden')}>
        Técnico
      </span>
      <span role="columnheader" className={cell}>
        Previsão
      </span>
      <span role="columnheader" className={cx(cell, 'text-right')}>
        Valor
      </span>
    </div>
  )
}

export function QueueRow({ ref, ...props }: QueueRowProps) {
  const { selected, atrasada } = props
  return (
    <div
      ref={ref}
      id={props.id}
      role="row"
      style={props.style}
      tabIndex={0}
      aria-selected={selected ? true : undefined}
      onClick={props.onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter') props.onClick?.()
        props.onKeyDown?.(e)
      }}
      className={cx(
        GRID,
        'min-h-12 cursor-pointer items-center gap-3 border-b border-line px-4 last:border-b-0',
        'transition-[background-color,box-shadow] duration-(--dur-fast) ease-out',
        selected
          ? 'bg-primary-soft shadow-[inset_3px_0_0_var(--primary)]'
          : 'bg-surface-raised hover:bg-surface-sunken',
        props.className
      )}
    >
      <span role="cell" className="font-mono text-code" data-selectable>
        {props.numero}
      </span>
      <span role="cell">{props.badge ?? <StatusBadge status={props.status} />}</span>
      <span role="cell" className="flex min-w-0 flex-col py-1">
        <span className="truncate font-semibold">{props.cliente}</span>
        <span className="truncate text-caption text-ink-muted">{props.equipamento}</span>
      </span>
      <span
        role="cell"
        className="inline-flex items-center gap-1 text-[13px] whitespace-nowrap text-ink-muted @max-[56rem]:hidden"
      >
        {props.tecnico ? (
          <>
            <Icon name="user" size={14} />
            <span className="truncate">{props.tecnico}</span>
          </>
        ) : (
          'Sem técnico'
        )}
      </span>
      <span
        role="cell"
        className={cx(
          'inline-flex items-center gap-1 text-[13px] whitespace-nowrap',
          atrasada ? 'font-semibold text-status-alert' : 'text-ink-muted'
        )}
      >
        <Icon name={atrasada ? 'alert' : 'clock'} size={14} />
        {props.previsao}
        {atrasada ? <span className="sr-only">(atrasada)</span> : null}
      </span>
      <span role="cell" className="tabular text-right font-semibold">
        {props.valor ?? '—'}
      </span>
    </div>
  )
}
