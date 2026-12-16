import type { ServiceOrder } from '@shared/domain'
import { StatusBadge } from '@renderer/ds'
import { cx } from '@renderer/lib/cx'
import { formatCents, formatDate } from '@renderer/lib/format'

/**
 * Linha do histórico. Mesma cara da fila (QueueRow), mas com o que importa numa OS antiga:
 * quando entrou e quando saiu, em vez de técnico e previsão.
 */
const GRID =
  'grid grid-cols-[104px_160px_minmax(180px,1fr)_96px_96px_96px] @max-[52rem]:grid-cols-[104px_160px_minmax(160px,1fr)_96px_96px]'

export function HistoryTable({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div
      role="table"
      aria-label={label}
      className="@container overflow-hidden rounded-lg border border-line bg-surface-raised"
    >
      <div
        role="row"
        className={cx(GRID, 'h-8 items-center gap-3 border-b border-line bg-surface-sunken px-4')}
      >
        {['OS', 'Status', 'Cliente e equipamento', 'Entrada', 'Saída'].map((h) => (
          <span key={h} role="columnheader" className="text-label text-ink-muted">
            {h}
          </span>
        ))}
        <span role="columnheader" className="text-right text-label text-ink-muted @max-[52rem]:hidden">
          Valor
        </span>
      </div>
      {children}
    </div>
  )
}

interface RowProps {
  order: ServiceOrder
  timeZone: string
  selected: boolean
  id: string
  onClick: () => void
  onKeyDown: React.KeyboardEventHandler<HTMLDivElement>
  className?: string
  style?: React.CSSProperties
}

export function HistoryRow({
  order: o,
  timeZone,
  selected,
  id,
  onClick,
  onKeyDown,
  className,
  style
}: RowProps) {
  return (
    <div
      id={id}
      role="row"
      style={style}
      tabIndex={0}
      aria-selected={selected ? true : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onClick()
        onKeyDown(e)
      }}
      className={cx(
        GRID,
        'min-h-12 cursor-pointer items-center gap-3 border-b border-line px-4 last:border-b-0',
        'transition-[background-color,box-shadow] duration-(--dur-fast) ease-out',
        selected
          ? 'bg-primary-soft shadow-[inset_3px_0_0_var(--primary)]'
          : 'bg-surface-raised hover:bg-surface-sunken',
        className
      )}
    >
      <span role="cell" className="font-mono text-code" data-selectable>
        {o.number}
      </span>
      <span role="cell">
        <StatusBadge status={o.status} />
      </span>
      <span role="cell" className="flex min-w-0 flex-col py-1">
        <span className="truncate font-semibold">{o.customer.name}</span>
        <span className="truncate text-caption text-ink-muted">{o.equipment.label}</span>
      </span>
      <span role="cell" className="tabular text-[13px] text-ink-muted">
        {formatDate(o.createdAt, timeZone)}
      </span>
      <span role="cell" className="tabular text-[13px] text-ink-muted">
        {o.closedAt ? formatDate(o.closedAt, timeZone) : '—'}
      </span>
      <span role="cell" className="tabular text-right font-semibold @max-[52rem]:hidden">
        {formatCents(o.totalCents) ?? '—'}
      </span>
    </div>
  )
}
