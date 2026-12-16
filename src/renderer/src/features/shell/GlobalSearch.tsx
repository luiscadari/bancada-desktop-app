import { useId, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { customerPhone, type GlobalSearchResult } from '@shared/domain'
import { SearchBar, StatusBadge } from '@renderer/ds'
import { keys, useDebounced, useEquipmentTypes } from '@renderer/app/queries'
import { orderHref } from '@renderer/features/history/history'
import { invoke, unwrap } from '@renderer/lib/bridge'
import { cx } from '@renderer/lib/cx'
import { revealElement } from '@renderer/lib/motion'
import { formatDocument } from '@renderer/lib/format'
import { equipmentLabel } from '@shared/domain'
import { useBranch } from './branch'

interface Item {
  id: string
  group: 'OS' | 'Clientes' | 'Equipamentos'
  title: React.ReactNode
  detail: React.ReactNode
  aside?: React.ReactNode
  go: () => void
}

/**
 * Busca global (Ctrl K): OS, clientes e equipamentos. O leitor de código USB "digita" o número
 * e termina em Enter, então Enter com o número exato abre a OS direto.
 */
export function GlobalSearch({ inputRef }: { inputRef: React.RefObject<HTMLInputElement | null> }) {
  const navigate = useNavigate()
  const { branch, canOpenOrders } = useBranch()
  const types = useEquipmentTypes()
  const listId = useId()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const term = useDebounced(q.trim(), 200)

  const search = useQuery({
    queryKey: keys.search(branch.id, term),
    queryFn: async () => unwrap(await invoke('search:global', { q: term, branchId: branch.id })),
    enabled: term.length >= 2,
    staleTime: 5_000
  })

  const finish = () => {
    setOpen(false)
    setQ('')
    inputRef.current?.blur()
  }

  const items = useMemo(() => {
    const r: GlobalSearchResult | undefined = search.data
    if (!r || term.length < 2) return []
    const typeName = (id: string) => types.data?.find((t) => t.id === id)?.name
    const out: Item[] = []
    for (const o of r.orders) {
      out.push({
        id: `os-${o.id}`,
        group: 'OS',
        title: <span className="font-mono text-code">{o.number}</span>,
        detail: `${o.customer.name} · ${o.equipment.label}`,
        aside: <StatusBadge status={o.status} />,
        go: () => navigate(orderHref(o))
      })
    }
    for (const c of r.customers) {
      const phone = customerPhone(c)
      out.push({
        id: `cli-${c.id}`,
        group: 'Clientes',
        title: c.name,
        detail:
          [formatDocument(c.document), phone].filter(Boolean).join(' · ') || 'Sem documento nem telefone',
        aside: canOpenOrders ? <span className="text-caption text-primary">Abrir OS</span> : undefined,
        go: () => (canOpenOrders ? navigate('/os/nova', { state: { customerId: c.id } }) : undefined)
      })
    }
    for (const e of r.equipment) {
      out.push({
        id: `eq-${e.id}`,
        group: 'Equipamentos',
        title: equipmentLabel(typeName(e.type_id), e),
        detail: e.serial_number ? (
          <span className="font-mono text-code">{e.serial_number}</span>
        ) : (
          'Sem nº de série'
        ),
        aside: canOpenOrders ? <span className="text-caption text-primary">Abrir OS</span> : undefined,
        go: () =>
          canOpenOrders
            ? navigate('/os/nova', { state: { customerId: e.customer_id, equipmentId: e.id } })
            : undefined
      })
    }
    return out
  }, [search.data, term, types.data, navigate, canOpenOrders])

  const choose = (item: Item | undefined) => {
    if (!item) return
    item.go()
    finish()
  }

  async function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      e.preventDefault()
      finish()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      if (items.length) {
        const next = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
        setActive(next)
        // O item ativo é só aria-activedescendant (o foco fica no campo): rola a lista até ele.
        revealElement(document.getElementById(items[next]!.id))
      }
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const typed = q.trim()
      if (!typed) return
      // Leitor de código: o Enter chega antes do debounce; busca o número exato na hora.
      if (typed !== term || !search.data) {
        const r = await invoke('search:global', { q: typed, branchId: branch.id })
        if (r.ok && r.data.exactOrder) {
          navigate(orderHref(r.data.exactOrder))
          finish()
        }
        return
      }
      if (search.data.exactOrder) {
        navigate(orderHref(search.data.exactOrder))
        finish()
        return
      }
      choose(items[active])
    }
  }

  const showPanel = open && term.length >= 2
  const activeItem = items[active]
  let lastGroup = ''

  return (
    <div className="relative w-full max-w-[560px] min-w-0">
      <SearchBar
        ref={inputRef}
        value={q}
        role="combobox"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showPanel && activeItem ? activeItem.id : undefined}
        onChange={(e) => {
          setQ(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
      />
      {showPanel ? (
        <div className="animate-pop absolute top-full right-0 left-0 z-30 mt-1 max-h-[min(480px,70vh)] overflow-y-auto overscroll-contain rounded-lg border border-line bg-surface-raised p-1 shadow-overlay">
          {search.data?.unavailable.length ? (
            <p className="px-2 py-1.5 text-caption text-ink-muted">
              Sem conexão com o servidor: parte dos resultados não aparece na busca.
            </p>
          ) : null}
          <ul id={listId} role="listbox" aria-label="Resultados da busca">
            {items.map((item, i) => {
              const header = item.group !== lastGroup ? item.group : null
              lastGroup = item.group
              return (
                <li key={item.id} role="presentation">
                  {header ? <div className="px-2 pt-2 pb-1 text-label text-ink-muted">{header}</div> : null}
                  <div
                    id={item.id}
                    role="option"
                    aria-selected={i === active}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => choose(item)}
                    className={cx(
                      'flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 transition-colors duration-(--dur-fast)',
                      i === active && 'bg-primary-soft'
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{item.title}</span>
                      <span className="block truncate text-caption text-ink-muted">{item.detail}</span>
                    </span>
                    {item.aside}
                  </div>
                </li>
              )
            })}
          </ul>
          {search.isFetching && !items.length ? <p className="px-2 py-2 text-ink-muted">Buscando…</p> : null}
          {!search.isFetching && search.data && !items.length ? (
            <p className="px-2 py-2 text-ink-muted">Nada encontrado para “{term}”.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
