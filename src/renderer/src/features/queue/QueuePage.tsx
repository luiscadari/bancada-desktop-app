import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import type { ServiceOrder } from '@shared/domain'
import { Button, Notice, QueueHeader, QueueRow, QueueTable, SkeletonTable, StatusBadge } from '@renderer/ds'
import { useNow, useOrders } from '@renderer/app/queries'
import { rolesIn, useActiveSession } from '@renderer/app/session'
import { problemDetail } from '@renderer/lib/bridge'
import { cx } from '@renderer/lib/cx'
import { formatCents, formatDue } from '@renderer/lib/format'
import { revealElement, rowEnter, scrollToTop } from '@renderer/lib/motion'
import { useBranch } from '@renderer/features/shell/branch'
import {
  countByFilter,
  isLate,
  matchesFilter,
  QUEUE_FILTERS,
  readyDays,
  sortQueue,
  type QueueFilter
} from './filters'
import { ServiceOrderPanel } from './ServiceOrderPanel'

const rowId = (id: string) => `os-row-${id}`

export function QueuePage() {
  const session = useActiveSession()
  const navigate = useNavigate()
  const { branch, canOpenOrders } = useBranch()
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const orders = useOrders(branch.id)
  const isTechnicianOnly = rolesIn(session, branch.id).every((r) => r === 'technician')
  const [filter, setFilter] = useState<QueueFilter>(isTechnicianOnly ? 'minhas' : 'abertas')
  const [activeId, setActiveId] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const openId = params.get('os')

  const ctx = { now, userId: session.user.id }
  const all = useMemo(() => orders.data ?? [], [orders.data])
  const counts = countByFilter(all, ctx)
  const visible = useMemo(
    () =>
      sortQueue(
        all.filter((o) => matchesFilter(o, filter, { now, userId: session.user.id })),
        now
      ),
    [all, filter, now, session.user.id]
  )
  // Uma OS aberta pela busca pode estar fora do filtro atual (ex.: entregue).
  const opened = all.find((o) => o.id === openId) ?? null

  const setOpen = (id: string | null) => {
    setParams(id ? { os: id } : {}, { replace: true })
  }

  const openIndex = opened ? visible.findIndex((o) => o.id === opened.id) : -1
  const siblings =
    openIndex >= 0
      ? {
          index: openIndex,
          total: visible.length,
          step: (delta: 1 | -1) => {
            const next = visible[openIndex + delta]
            if (!next) return
            setActiveId(next.id)
            setOpen(next.id)
          }
        }
      : null

  useEffect(() => {
    if (!openId) return
    revealElement(document.getElementById(rowId(openId)))
  }, [openId])

  function moveFocus(delta: number) {
    if (!visible.length) return
    const i = visible.findIndex((o) => o.id === activeId)
    const next = visible[Math.min(visible.length - 1, Math.max(0, i + delta))]!
    setActiveId(next.id)
    // Foco sem o salto do navegador; a linha chega à vista rolando.
    const row = document.getElementById(rowId(next.id))
    row?.focus({ preventScroll: true })
    revealElement(row)
  }

  function onRowKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      moveFocus(1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      moveFocus(-1)
    } else if (e.key === 'Escape' && openId) {
      setOpen(null)
    }
  }

  return (
    <div className="relative flex h-full min-h-0">
      <section className="flex min-w-0 flex-1 flex-col px-6 pt-5" aria-labelledby="fila-titulo">
        <div className="flex items-center gap-4">
          <div className="min-w-0">
            <h1 id="fila-titulo" className="text-title">
              Fila de OS
            </h1>
            <p className="text-ink-muted">
              {branch.name} · {counts.abertas} em aberto
              {counts.atrasadas ? `, ${counts.atrasadas} atrasada${counts.atrasadas > 1 ? 's' : ''}` : ''}
            </p>
          </div>
          {canOpenOrders ? (
            <Button variant="primary" shortcut="F2" className="ml-auto" onClick={() => navigate('/os/nova')}>
              Abrir OS
            </Button>
          ) : null}
        </div>

        <div role="tablist" aria-label="Filtrar a fila" className="mt-4 flex flex-wrap gap-0.5">
          {QUEUE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => {
                setFilter(f.id)
                scrollToTop(listRef.current)
              }}
              className={cx(
                'press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-[13px]',
                filter === f.id
                  ? 'border-primary bg-primary-soft font-medium text-primary'
                  : 'border-transparent text-ink hover:bg-surface-sunken',
                f.id === 'atrasadas' && counts.atrasadas > 0 && filter !== f.id && 'text-status-alert'
              )}
            >
              {f.label}
              <span className="tabular text-ink-muted">{counts[f.id]}</span>
            </button>
          ))}
        </div>

        <div ref={listRef} className="scroll-area mt-3 min-h-0 flex-1 pb-6">
          {orders.isError ? (
            <Notice
              tone="danger"
              action={
                <Button size="sm" onClick={() => orders.refetch()}>
                  Tentar de novo
                </Button>
              }
            >
              {problemDetail(orders.error)}
            </Notice>
          ) : orders.isPending ? (
            <SkeletonTable label="Carregando a fila…" />
          ) : (
            <QueueTable label={`Fila de OS: ${QUEUE_FILTERS.find((f) => f.id === filter)!.label}`}>
              <QueueHeader />
              {visible.length === 0 ? (
                <EmptyFilter filter={filter} />
              ) : (
                visible.map((o, i) => (
                  <QueueRow
                    key={o.id}
                    id={rowId(o.id)}
                    {...rowEnter(i)}
                    {...rowProps(o, now, branch.timezone)}
                    selected={o.id === (openId ?? activeId)}
                    onClick={() => {
                      setActiveId(o.id)
                      setOpen(o.id)
                    }}
                    onKeyDown={onRowKeyDown}
                  />
                ))
              )}
            </QueueTable>
          )}
          {import.meta.env.MODE !== 'production' ? (
            <p className="mt-3 text-caption text-ink-muted">
              Dados de exemplo: a OS ainda não tem rota na bancada-api. As OS abertas neste computador entram
              aqui com o número real do bloco.
            </p>
          ) : null}
        </div>
      </section>

      {opened ? (
        <ServiceOrderPanel
          order={opened}
          now={now}
          timeZone={branch.timezone}
          siblings={siblings}
          onClose={() => {
            setActiveId(opened.id)
            setOpen(null)
            document.getElementById(rowId(opened.id))?.focus()
          }}
        />
      ) : null}
    </div>
  )
}

export function rowProps(o: ServiceOrder, now: number, timeZone: string) {
  const days = readyDays(o, now)
  return {
    numero: o.number,
    status: o.status,
    cliente: o.customer.name,
    equipamento: o.equipment.label,
    tecnico: o.technician?.name.split(' ')[0],
    previsao: formatDue(o.dueAt, now, timeZone),
    atrasada: isLate(o, now),
    valor: formatCents(o.totalCents),
    badge:
      days !== null && days >= 7 ? (
        <StatusBadge status={o.status} tone={days >= 30 ? 'alert' : undefined}>
          Pronta há {days} dias
        </StatusBadge>
      ) : undefined
  }
}

const EMPTY: Record<QueueFilter, string> = {
  abertas: 'Nenhuma OS em aberto nesta filial. As OS abertas no balcão aparecem aqui.',
  loja: 'Nenhuma OS esperando a loja agora.',
  cliente: 'Nenhuma OS esperando resposta ou retirada do cliente.',
  peca: 'Nenhuma OS parada por falta de peça.',
  prontas: 'Nenhuma OS pronta esperando retirada.',
  atrasadas: 'Nenhuma OS atrasada.',
  minhas: 'Nenhuma OS atribuída a você.'
}

function EmptyFilter({ filter }: { filter: QueueFilter }) {
  return (
    <div role="row">
      <p role="cell" className="px-4 py-10 text-ink-muted">
        {EMPTY[filter]}
      </p>
    </div>
  )
}
