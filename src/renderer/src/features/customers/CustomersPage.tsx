import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { Button, controlClass, Icon, Notice } from '@renderer/ds'
import { useDebounced } from '@renderer/app/queries'
import { rolesIn, useActiveSession } from '@renderer/app/session'
import { useBranch } from '@renderer/features/shell/branch'
import { invoke, ProblemError, problemDetail, unwrap } from '@renderer/lib/bridge'
import { cx } from '@renderer/lib/cx'
import { useHotkey } from '@renderer/lib/hotkeys'
import {
  canEditCustomers,
  filterByKind,
  KIND_FILTERS,
  SEARCH_DEBOUNCE_MS,
  type KindFilter
} from './customers'
import { CustomerRow, CustomerTable } from './CustomerRow'

const rowId = (id: string) => `cli-row-${id}`
export const customerListKey = (q: string) => ['customers', 'list', q] as const

/**
 * Clientes (RF-01): busca por nome, CPF/CNPJ, telefone ou e-mail, em páginas de 50 que
 * carregam sozinhas ao rolar. Cadastros são da conta (RN-02), não da filial.
 */
export function CustomersPage() {
  const navigate = useNavigate()
  const session = useActiveSession()
  const { branch } = useBranch()
  const canEdit = canEditCustomers(rolesIn(session, branch.id))
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(() => params.get('q') ?? '')
  const [kind, setKind] = useState<KindFilter>('todos')
  const [activeId, setActiveId] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const sentinel = useRef<HTMLDivElement>(null)

  const term = useDebounced(q.trim(), SEARCH_DEBOUNCE_MS)
  useEffect(() => {
    const next = new URLSearchParams(params)
    if (term) next.set('q', term)
    else next.delete('q')
    if (next.toString() !== params.toString()) setParams(next, { replace: true })
  }, [term, params, setParams])

  const query = useInfiniteQuery({
    queryKey: customerListKey(term),
    queryFn: async ({ pageParam }) => unwrap(await invoke('customers:list', { q: term, cursor: pageParam })),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    placeholderData: keepPreviousData
  })
  const loaded = useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data])
  const items = useMemo(() => filterByKind(loaded, kind), [loaded, kind])

  // Carrega a próxima página quando o fim da lista aparece.
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query
  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasNextPage) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting && !isFetchingNextPage) void fetchNextPage()
      },
      { rootMargin: '200px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, items.length])

  const newCustomer = () => navigate(`/clientes/novo${term ? `?q=${encodeURIComponent(term)}` : ''}`)
  useHotkey('/', () => searchRef.current?.focus(), { allowInInputs: false })
  useHotkey('F3', newCustomer, { enabled: canEdit })

  const open = (id: string) => navigate(`/clientes/${id}`)

  function onRowKeyDown(e: React.KeyboardEvent) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    if (!items.length) return
    const i = items.findIndex((c) => c.id === activeId)
    const next = items[Math.min(items.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))]!
    setActiveId(next.id)
    document.getElementById(rowId(next.id))?.focus()
  }

  const offline = query.error instanceof ProblemError && query.error.problem.code === 'network_error'
  const stale = query.isPlaceholderData
  const typing = q.trim() !== term

  return (
    <section className="flex h-full min-h-0 flex-col px-6 pt-5" aria-labelledby="cli-titulo">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 id="cli-titulo" className="text-title">
            Clientes
          </h1>
          <p className="text-ink-muted">Cadastros compartilhados por todas as filiais.</p>
        </div>
        {canEdit ? (
          <Button variant="primary" shortcut="F3" onClick={newCustomer}>
            Novo cliente
          </Button>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="relative block w-full max-w-[420px]">
          <span className="sr-only">Buscar cliente</span>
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
            placeholder="Nome, CPF/CNPJ, telefone ou e-mail"
            className={cx(controlClass, 'pl-9')}
            maxLength={120}
          />
        </label>
        <div role="tablist" aria-label="Filtrar por tipo" className="flex gap-0.5">
          {KIND_FILTERS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="tab"
              aria-selected={kind === k.id}
              onClick={() => setKind(k.id)}
              className={cx(
                'inline-flex h-8 cursor-pointer items-center rounded-md border px-2.5 text-[13px]',
                kind === k.id
                  ? 'border-primary bg-primary-soft font-medium text-primary'
                  : 'border-transparent text-ink hover:bg-surface-sunken'
              )}
            >
              {k.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto pb-6">
        {query.isError && !query.data ? (
          <Notice
            tone={offline ? 'offline' : 'danger'}
            action={
              <Button size="sm" onClick={() => query.refetch()}>
                Tentar de novo
              </Button>
            }
          >
            {offline
              ? 'Sem conexão: a lista de clientes é consultada no servidor. A fila de OS continua disponível.'
              : problemDetail(query.error)}
          </Notice>
        ) : query.isPending ? (
          <p className="py-8 text-ink-muted" aria-busy="true">
            Carregando clientes…
          </p>
        ) : (
          <div
            className={cx('transition-opacity', (stale || typing) && 'opacity-60')}
            aria-busy={stale || isFetchingNextPage}
          >
            <CustomerTable label="Clientes">
              {items.length === 0 ? (
                <div role="row">
                  <p role="cell" className="px-4 py-10 text-ink-muted">
                    {emptyText(term, kind, loaded.length, canEdit)}
                  </p>
                </div>
              ) : (
                items.map((c) => (
                  <CustomerRow
                    key={c.id}
                    id={rowId(c.id)}
                    customer={c}
                    selected={c.id === activeId}
                    onOpen={() => open(c.id)}
                    onKeyDown={onRowKeyDown}
                  />
                ))
              )}
            </CustomerTable>
            <div ref={sentinel} className="py-3 text-center text-[13px] text-ink-muted" aria-live="polite">
              {isFetchingNextPage ? (
                'Carregando mais…'
              ) : query.isFetchNextPageError ? (
                <Button size="sm" onClick={() => fetchNextPage()}>
                  Não carregou o resto. Tentar de novo
                </Button>
              ) : hasNextPage ? (
                ''
              ) : loaded.length > 0 ? (
                'Fim da lista'
              ) : null}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function emptyText(term: string, kind: KindFilter, loaded: number, canEdit: boolean): string {
  if (loaded > 0 && kind !== 'todos') {
    return kind === 'company'
      ? 'Nenhuma empresa entre os clientes carregados. Busque pelo nome ou CNPJ.'
      : 'Nenhuma pessoa física entre os clientes carregados. Busque pelo nome ou CPF.'
  }
  if (term) {
    return canEdit
      ? `Nenhum cliente com “${term}”. Confira a grafia ou cadastre com Novo cliente (F3).`
      : `Nenhum cliente com “${term}”. Confira a grafia ou tente o telefone.`
  }
  return canEdit
    ? 'Nenhum cliente cadastrado ainda. Use Novo cliente (F3) ou cadastre na abertura de uma OS.'
    : 'Nenhum cliente cadastrado ainda.'
}
