import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import type { ServiceOrder } from '@shared/domain'
import { statusLabel } from '@shared/os-status'
import { Notice, StatusBadge } from '@renderer/ds'
import { formatCents, formatDateTime, formatDue } from '@renderer/lib/format'
import { isLate, readyDays } from './filters'

interface Props {
  order: ServiceOrder
  now: number
  timeZone: string
  onClose: () => void
}

/** Painel lateral da OS na fila (Enter abre, Esc fecha). */
export function ServiceOrderPanel({ order: o, now, timeZone, onClose }: Props) {
  const ref = useRef<HTMLElement>(null)
  const late = isLate(o, now)
  const days = readyDays(o, now)

  useEffect(() => {
    ref.current?.focus()
  }, [o.id])

  return (
    <aside
      ref={ref}
      tabIndex={-1}
      aria-label={`OS ${o.number}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
      className="flex w-[360px] flex-none flex-col border-l border-line bg-surface-raised outline-none"
    >
      <header className="flex items-start gap-3 border-b border-line px-5 pt-5 pb-4">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[20px] leading-7 font-medium" data-selectable>
            {o.number}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusBadge status={o.status} />
            {o.provisional ? (
              <StatusBadge status="recebida" tone="waiting">
                Número provisório
              </StatusBadge>
            ) : null}
            {o.warrantyReturn ? (
              <StatusBadge status="recebida" tone="progress">
                Retorno em garantia
              </StatusBadge>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar painel"
          title="Fechar (Esc)"
          className="-mr-2 inline-flex cursor-pointer rounded-md p-1.5 text-ink-muted hover:bg-surface-sunken hover:text-ink"
        >
          <X size={18} strokeWidth={1.75} aria-hidden />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {o.provisional ? (
          <Notice tone="offline" className="mb-4">
            Aberta sem internet e sem bloco de números. O número definitivo chega quando o computador
            sincronizar.
          </Notice>
        ) : null}
        {days !== null && days >= 30 ? (
          <Notice tone="danger" className="mb-4">
            Pronta há {days} dias. Avise o cliente de novo; depois do prazo da filial o equipamento pode ser
            considerado abandonado.
          </Notice>
        ) : null}

        <dl className="grid grid-cols-[104px_1fr] gap-x-3 gap-y-3">
          <Term>Cliente</Term>
          <dd>
            <span className="font-medium">{o.customer.name}</span>
            {o.customer.phone ? (
              <span className="block text-ink-muted" data-selectable>
                {o.customer.phone}
              </span>
            ) : null}
          </dd>
          <Term>Equipamento</Term>
          <dd>
            {o.equipment.label}
            {o.equipment.serialNumber ? (
              <span className="block font-mono text-code text-ink-muted" data-selectable>
                {o.equipment.serialNumber}
              </span>
            ) : null}
          </dd>
          <Term>Defeito relatado</Term>
          <dd data-selectable>{o.reportedDefect}</dd>
          <Term>Previsão</Term>
          <dd className={late ? 'font-semibold text-status-alert' : undefined}>
            {formatDue(o.dueAt, now, timeZone)}
            {late ? ' (atrasada)' : ''}
          </dd>
          <Term>Técnico</Term>
          <dd>{o.technician?.name ?? <span className="text-ink-muted">Sem técnico</span>}</dd>
          <Term>Valor</Term>
          <dd className="tabular">
            {formatCents(o.totalCents) ??
              (o.preAuthorizedCents !== null ? (
                <>
                  {formatCents(o.preAuthorizedCents)} <span className="text-ink-muted">pré-autorizado</span>
                </>
              ) : (
                <span className="text-ink-muted">Sem orçamento</span>
              ))}
          </dd>
          {o.accessories ? (
            <>
              <Term>Acessórios</Term>
              <dd>{o.accessories}</dd>
            </>
          ) : null}
        </dl>

        {o.checklist.length ? (
          <section className="mt-6">
            <h2 className="text-heading">Checklist de entrada</h2>
            <ul className="mt-2 flex flex-col gap-1">
              {o.checklist.map((c) => (
                <li key={c.key} className="flex gap-2">
                  <span className="flex-1 text-ink-muted">{c.label}</span>
                  <span>{typeof c.value === 'boolean' ? (c.value ? 'Sim' : 'Não') : c.value}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="mt-6">
          <h2 className="text-heading">Histórico</h2>
          <ol className="mt-3 flex flex-col">
            {o.history
              .slice()
              .reverse()
              .map((h, i) => (
                <li key={`${h.status}-${h.at}`} className="relative flex gap-3 pb-4 last:pb-0">
                  <span
                    aria-hidden
                    className={
                      i === 0
                        ? 'mt-1.5 size-2 flex-none rounded-full bg-primary'
                        : 'mt-1.5 size-2 flex-none rounded-full border border-line-strong bg-surface-raised'
                    }
                  />
                  <span className="min-w-0">
                    <span className={i === 0 ? 'font-medium' : undefined}>{statusLabel(h.status)}</span>
                    <span className="block text-caption text-ink-muted">
                      {formatDateTime(h.at, timeZone)} · {h.by}
                    </span>
                  </span>
                </li>
              ))}
          </ol>
        </section>
      </div>
    </aside>
  )
}

function Term({ children }: { children: React.ReactNode }) {
  return <dt className="text-label text-ink-muted">{children}</dt>
}
