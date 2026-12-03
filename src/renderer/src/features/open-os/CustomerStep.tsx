import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { customerPhone, type Customer } from '@shared/domain'
import { Button, Icon, Notice } from '@renderer/ds'
import { keys, useDebounced } from '@renderer/app/queries'
import { invoke, ProblemError, problemDetail, unwrap } from '@renderer/lib/bridge'
import { cx } from '@renderer/lib/cx'
import { formatDocument } from '@renderer/lib/format'
import { QuickCustomerDialog } from './QuickCustomerDialog'

interface Props {
  selected: Customer | null
  error?: string
  onSelect: (c: Customer | null) => void
}

/** Passo 1: buscar o cliente por nome, telefone ou CPF/CNPJ, ou cadastrar (UC-01, 1 e 2a). */
export function CustomerStep({ selected, error, onSelect }: Props) {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const [creating, setCreating] = useState(false)
  const listId = useId()
  const term = useDebounced(q.trim(), 200)

  const results = useQuery({
    queryKey: keys.customers(term),
    queryFn: async () => unwrap(await invoke('customers:search', { q: term })),
    enabled: term.length >= 2 && !selected
  })
  const items = term.length >= 2 ? (results.data ?? []) : []
  const offline = results.error instanceof ProblemError && results.error.problem.code === 'network_error'

  if (selected) {
    const phone = customerPhone(selected)
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-4 rounded-lg border border-line bg-surface-raised px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-heading">{selected.name}</p>
            <p className="text-ink-muted">
              {[
                selected.type === 'company' ? 'Empresa' : 'Pessoa física',
                formatDocument(selected.document),
                phone
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <Button size="sm" onClick={() => onSelect(null)}>
            Trocar cliente
          </Button>
        </div>
        <ConsentLine customer={selected} />
      </div>
    )
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (items.length) setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length)
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      const c = items[active]
      if (c) onSelect(c)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-2">
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor={`${listId}-q`} className="text-label text-ink-muted">
            Buscar cliente
          </label>
          <div className="flex h-10 items-center gap-2 rounded-md border border-line-strong bg-surface-raised px-3 text-ink-muted focus-within:border-primary focus-within:shadow-[0_0_0_1px_var(--primary)] aria-invalid:border-danger">
            <Icon name="search" size={18} />
            <input
              id={`${listId}-q`}
              autoFocus
              role="combobox"
              aria-expanded={items.length > 0}
              aria-controls={listId}
              aria-activedescendant={items[active] ? `${listId}-${items[active].id}` : undefined}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${listId}-err` : undefined}
              placeholder="Nome, telefone ou CPF/CNPJ"
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setActive(0)
              }}
              onKeyDown={onKeyDown}
              className="h-full min-w-0 flex-1 bg-transparent text-ink outline-none focus-visible:shadow-none"
            />
          </div>
        </div>
        <Button className="h-10" onClick={() => setCreating(true)}>
          <UserPlus size={16} strokeWidth={1.75} aria-hidden />
          Cadastrar cliente
        </Button>
      </div>
      {error && !items.length ? (
        <p id={`${listId}-err`} className="text-caption text-danger">
          {error}
        </p>
      ) : null}

      {offline ? (
        <Notice tone="offline">
          Sem conexão com o servidor. Nesta versão, buscar e cadastrar clientes precisa de internet.
        </Notice>
      ) : results.isError ? (
        <Notice tone="danger">{problemDetail(results.error)}</Notice>
      ) : null}

      {items.length ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Clientes encontrados"
          className="overflow-hidden rounded-lg border border-line bg-surface-raised"
        >
          {items.map((c, i) => (
            <li
              key={c.id}
              id={`${listId}-${c.id}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => onSelect(c)}
              className={cx(
                'flex cursor-pointer items-center gap-4 border-b border-line px-4 py-2 last:border-b-0',
                i === active ? 'bg-primary-soft' : 'hover:bg-surface-sunken'
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block truncate text-caption text-ink-muted">
                  {[formatDocument(c.document), customerPhone(c)].filter(Boolean).join(' · ') ||
                    'Sem documento nem telefone'}
                </span>
              </span>
              {i === active ? <span className="text-caption text-ink-muted">Enter para escolher</span> : null}
            </li>
          ))}
        </ul>
      ) : term.length >= 2 && results.isSuccess ? (
        <div className="rounded-lg border border-dashed border-line-strong px-4 py-6">
          <p>Nenhum cliente encontrado para “{term}”.</p>
          <Button variant="primary" className="mt-3" onClick={() => setCreating(true)}>
            Cadastrar cliente
          </Button>
        </div>
      ) : term.length < 2 ? (
        <p className="text-ink-muted">Digite pelo menos 2 letras ou números para buscar.</p>
      ) : (
        <p className="text-ink-muted">Buscando…</p>
      )}

      <QuickCustomerDialog
        open={creating}
        initial={q}
        onClose={() => setCreating(false)}
        onCreated={(c) => {
          setCreating(false)
          onSelect(c)
        }}
      />
    </div>
  )
}

function ConsentLine({ customer }: { customer: Customer }) {
  const channels = [
    customer.consents.whatsapp.granted ? 'WhatsApp' : null,
    customer.consents.email.granted ? 'e-mail' : null
  ].filter(Boolean)
  return (
    <p className="text-caption text-ink-muted">
      {channels.length
        ? `Recebe avisos da OS por ${channels.join(' e ')}.`
        : 'Não aceitou avisos por WhatsApp nem e-mail. Avise por telefone quando a OS ficar pronta.'}
    </p>
  )
}
