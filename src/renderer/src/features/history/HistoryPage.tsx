import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  customerPhone,
  HISTORY_STATUSES,
  type HistoryStatus,
  type OrderHistoryPage,
  type ServiceOrder
} from '@shared/domain'
import { Button, controlClass, Icon, Notice, SelectField, SkeletonTable, TextField } from '@renderer/ds'
import { useDebounced, useNow } from '@renderer/app/queries'
import { invoke, ProblemError, problemDetail, unwrap } from '@renderer/lib/bridge'
import { cx } from '@renderer/lib/cx'
import { revealElement, rowEnter, scrollToTop } from '@renderer/lib/motion'
import { useActiveSession } from '@renderer/app/session'
import { useBranch } from '@renderer/features/shell/branch'
import { ServiceOrderPanel } from '@renderer/features/queue/ServiceOrderPanel'
import {
  cursorOf,
  FIRST_PAGE,
  invalidCustom,
  nextPage,
  pageCount,
  PERIODS,
  periodRange,
  previousPage,
  rangeLabel,
  SEARCH_DEBOUNCE_MS,
  searchTerm,
  technicianFilter,
  technicianOptions,
  type Pager,
  type Period
} from './history'
import { HistoryRow, HistoryTable } from './HistoryRow'

const rowId = (id: string) => `hist-row-${id}`
const count = new Intl.NumberFormat('pt-BR')

/** "yyyy-mm-dd" de hoje no fuso da filial. */
function todayIn(timeZone: string, now: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now)
}

/**
 * Todas as OS da filial, inclusive entregues e abandonadas (o histórico importado). Nunca
 * carrega tudo: páginas de 100 pelo cursor da API, total contado só na primeira página e
 * busca com espera de inatividade para não consultar a cada tecla.
 */
export function HistoryPage() {
  const { branch } = useBranch()
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(() => params.get('q') ?? '')
  const [status, setStatus] = useState<HistoryStatus>('todas')
  const [period, setPeriod] = useState<Period>('tudo')
  const [technician, setTechnician] = useState('')
  const [custom, setCustom] = useState({ from: '', to: '' })
  const [activeId, setActiveId] = useState<string | null>(null)
  const openId = params.get('os')
  const searchRef = useRef<HTMLInputElement>(null)

  const term = searchTerm(useDebounced(q, SEARCH_DEBOUNCE_MS))
  const today = todayIn(branch.timezone, now)
  const badPeriod = period === 'personalizado' && invalidCustom(custom)
  const range = useMemo(
    () => periodRange(period, custom, today, branch.timezone),
    [period, custom, today, branch.timezone]
  )

  // Página e total valem para uma combinação de filtros; mudou o filtro, volta ao início.
  const session = useActiveSession()
  const team = useQuery({
    queryKey: ['technicians', branch.id],
    queryFn: async () => unwrap(await invoke('orders:technicians', { branchId: branch.id })),
    staleTime: 5 * 60_000
  })
  const techOptions = technicianOptions(session.user, team.data ?? [])
  const tech = technicianFilter(technician)

  const filterKey = JSON.stringify([branch.id, term, status, range, tech])
  const [paging, setPaging] = useState<{ key: string; pager: Pager }>({ key: filterKey, pager: FIRST_PAGE })
  const pager = paging.key === filterKey ? paging.pager : FIRST_PAGE

  const qc = useQueryClient()
  const keyFor = (cursor: string | null) =>
    ['orders', 'history', branch.id, term, status, range, tech, cursor] as const
  const query = useQuery({
    queryKey: keyFor(cursorOf(pager)),
    queryFn: async () =>
      unwrap(
        await invoke('orders:history', {
          branchId: branch.id,
          q: term,
          status,
          ...range,
          ...tech,
          cursor: cursorOf(pager),
          includeTotal: pager.page === 0
        })
      ),
    placeholderData: keepPreviousData,
    enabled: !badPeriod
  })

  const stale = query.isPlaceholderData
  // O total vem só com a primeira página; nas seguintes, lido do cache dela.
  const total =
    pager.page === 0
      ? stale
        ? null
        : (query.data?.total ?? null)
      : (qc.getQueryData<OrderHistoryPage>(keyFor(null))?.total ?? null)
  const pages = pageCount(total)
  const items = useMemo(() => query.data?.items ?? [], [query.data])

  // Painel: a lista não traz telefone (seriam 100 consultas por página); busca só o da OS aberta.
  const opened = items.find((o) => o.id === openId) ?? null
  const customer = useQuery({
    queryKey: ['customer', opened?.customer.id],
    queryFn: async () => unwrap(await invoke('customers:get', { id: opened!.customer.id })),
    enabled: !!opened,
    staleTime: 5 * 60_000
  })
  const openedWithPhone: ServiceOrder | null = opened
    ? {
        ...opened,
        customer: { ...opened.customer, phone: customer.data ? customerPhone(customer.data) : null }
      }
    : null

  const setOpen = (id: string | null) => {
    const next = new URLSearchParams(params)
    if (id) next.set('os', id)
    else next.delete('os')
    setParams(next, { replace: true })
  }

  const openIndex = opened ? items.findIndex((o) => o.id === opened.id) : -1
  const siblings =
    openIndex >= 0
      ? {
          index: openIndex,
          total: items.length,
          step: (delta: 1 | -1) => {
            const next = items[openIndex + delta]
            if (!next) return
            setActiveId(next.id)
            setOpen(next.id)
          }
        }
      : null

  const go = (p: Pager) => {
    setPaging({ key: filterKey, pager: p })
    setActiveId(null)
    scrollToTop(document.getElementById('hist-lista'))
  }

  useEffect(() => {
    if (openId) revealElement(document.getElementById(rowId(openId)))
  }, [openId, items])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function onRowKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!items.length) return
      const i = items.findIndex((o) => o.id === activeId)
      const next = items[Math.min(items.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))]!
      setActiveId(next.id)
      const row = document.getElementById(rowId(next.id))
      row?.focus({ preventScroll: true })
      revealElement(row)
    } else if (e.key === 'Escape' && openId) {
      setOpen(null)
    }
  }

  const offline = query.error instanceof ProblemError && query.error.problem.code === 'network_error'
  const canPrev = pager.page > 0 && !query.isFetching
  const canNext = !!query.data?.nextCursor && !stale && !query.isFetching
  const typing = q.trim() !== '' && searchTerm(q) !== term

  return (
    <div className="relative flex h-full min-h-0">
      <section className="flex min-w-0 flex-1 flex-col px-6 pt-5" aria-labelledby="hist-titulo">
        <div>
          <h1 id="hist-titulo" className="text-title">
            Todas as OS
          </h1>
          <p className="text-ink-muted" aria-live="polite">
            {branch.name} ·{' '}
            {total === null ? (
              'contando…'
            ) : (
              <>
                <span className="tabular font-semibold text-ink">{count.format(total)}</span>{' '}
                {total === 1 ? 'OS encontrada' : 'OS encontradas'}
              </>
            )}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="relative block w-full max-w-[420px]">
            <span className="sr-only">Buscar no histórico</span>
            <Icon
              name="search"
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
            />
            <input
              ref={searchRef}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setQ('')}
              placeholder="Número, cliente, telefone ou nº de série"
              className={cx(controlClass, 'pl-9')}
            />
          </label>
          <SelectField
            label="Técnico"
            value={technician}
            onChange={(e) => setTechnician(e.target.value)}
            fieldClassName="w-48"
          >
            {techOptions.map((o) => (
              <option key={o.value || 'todos'} value={o.value}>
                {o.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Entrada"
            value={period}
            onChange={(e) => setPeriod(e.target.value as Period)}
            fieldClassName="w-48"
          >
            {PERIODS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </SelectField>
          {period === 'personalizado' ? (
            <>
              <TextField
                label="De"
                type="date"
                value={custom.from}
                max={today}
                onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
                fieldClassName="w-40"
              />
              <TextField
                label="Até"
                type="date"
                value={custom.to}
                max={today}
                error={badPeriod ? 'Antes da data inicial' : undefined}
                onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
                fieldClassName="w-40"
              />
            </>
          ) : null}
        </div>

        <div role="tablist" aria-label="Filtrar por status" className="mt-3 flex flex-wrap gap-0.5">
          {HISTORY_STATUSES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={status === s.id}
              onClick={() => {
                setStatus(s.id)
                scrollToTop(document.getElementById('hist-lista'))
              }}
              className={cx(
                'press inline-flex h-8 cursor-pointer items-center rounded-md border px-2.5 text-[13px]',
                status === s.id
                  ? 'border-primary bg-primary-soft font-medium text-primary'
                  : 'border-transparent text-ink hover:bg-surface-sunken'
              )}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div id="hist-lista" className="scroll-area mt-3 min-h-0 flex-1">
          {badPeriod ? (
            <Notice tone="info">A data inicial do período precisa ser anterior à final.</Notice>
          ) : query.isError ? (
            <Notice
              tone="danger"
              action={
                <Button size="sm" onClick={() => query.refetch()}>
                  Tentar de novo
                </Button>
              }
            >
              {offline
                ? 'Sem conexão: o histórico de OS é consultado no servidor. A fila de OS em aberto continua disponível.'
                : problemDetail(query.error)}
            </Notice>
          ) : query.isPending ? (
            <SkeletonTable label="Carregando as OS…" />
          ) : (
            <div
              className={cx('transition-opacity duration-(--dur-base)', (stale || typing) && 'opacity-60')}
              aria-busy={stale}
            >
              <HistoryTable label="Todas as OS">
                {items.length === 0 ? (
                  <div role="row">
                    <p role="cell" className="px-4 py-10 text-ink-muted">
                      {term
                        ? `Nenhuma OS com “${term}” nestes filtros. Confira o número ou tente o nome do cliente.`
                        : 'Nenhuma OS nestes filtros. Troque o status, o técnico ou o período.'}
                    </p>
                  </div>
                ) : (
                  items.map((o, i) => (
                    <HistoryRow
                      key={o.id}
                      id={rowId(o.id)}
                      {...rowEnter(i)}
                      order={o}
                      timeZone={branch.timezone}
                      selected={o.id === (openId ?? activeId)}
                      onClick={() => {
                        setActiveId(o.id)
                        setOpen(o.id)
                      }}
                      onKeyDown={onRowKeyDown}
                    />
                  ))
                )}
              </HistoryTable>
            </div>
          )}
        </div>

        <footer className="flex flex-none items-center gap-3 border-t border-line py-3">
          <span className="tabular text-[13px] text-ink-muted">
            {rangeLabel(pager.page, items.length, total)}
          </span>
          <nav aria-label="Páginas" className="ml-auto flex items-center gap-2">
            <Button size="sm" disabled={!canPrev} onClick={() => go(previousPage(pager))}>
              Anterior
            </Button>
            <span className="tabular min-w-28 text-center text-[13px]" aria-live="polite">
              Página {count.format(pager.page + 1)}
              {pages !== null ? ` de ${count.format(pages)}` : ''}
            </span>
            <Button
              size="sm"
              disabled={!canNext}
              onClick={() => query.data?.nextCursor && go(nextPage(pager, query.data.nextCursor))}
            >
              Próxima
            </Button>
          </nav>
        </footer>
      </section>

      {openedWithPhone ? (
        <ServiceOrderPanel
          order={openedWithPhone}
          now={now}
          timeZone={branch.timezone}
          siblings={siblings}
          onClose={() => {
            setActiveId(openedWithPhone.id)
            setOpen(null)
            document.getElementById(rowId(openedWithPhone.id))?.focus()
          }}
        />
      ) : null}
    </div>
  )
}
