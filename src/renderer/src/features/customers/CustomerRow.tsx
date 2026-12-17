import type { Customer } from '@shared/domain'
import { cx } from '@renderer/lib/cx'
import { formatDocument } from '@renderer/lib/format'
import { consentedChannels, initials, KIND_LABEL, primaryContact } from './customers'

const GRID =
  'grid grid-cols-[minmax(200px,1.4fr)_170px_minmax(180px,1fr)_150px] @max-[52rem]:grid-cols-[minmax(180px,1fr)_160px_minmax(160px,1fr)]'

export function CustomerTable({ children, label }: { children: React.ReactNode; label: string }) {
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
        {['Cliente', 'CPF / CNPJ', 'Contato principal'].map((h) => (
          <span key={h} role="columnheader" className="text-label text-ink-muted">
            {h}
          </span>
        ))}
        <span role="columnheader" className="text-label text-ink-muted @max-[52rem]:hidden">
          Aceita avisos por
        </span>
      </div>
      {children}
    </div>
  )
}

/** Avatar com iniciais: quadrado para empresa, redondo para pessoa. */
export function CustomerAvatar({ customer, size = 'sm' }: { customer: Customer; size?: 'sm' | 'lg' }) {
  return (
    <span
      aria-hidden
      className={cx(
        'inline-flex flex-none items-center justify-center bg-primary-soft font-semibold text-primary',
        customer.type === 'company' ? 'rounded-md' : 'rounded-full',
        size === 'lg' ? 'size-12 text-heading' : 'size-8 text-caption'
      )}
    >
      {initials(customer.name)}
    </span>
  )
}

interface RowProps {
  customer: Customer
  id: string
  selected: boolean
  onOpen: () => void
  onKeyDown: React.KeyboardEventHandler<HTMLDivElement>
}

export function CustomerRow({ customer: c, id, selected, onOpen, onKeyDown }: RowProps) {
  const contact = primaryContact(c)
  const channels = consentedChannels(c)
  return (
    <div
      id={id}
      role="row"
      tabIndex={0}
      aria-selected={selected ? true : undefined}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen()
        }
        onKeyDown(e)
      }}
      className={cx(
        GRID,
        'min-h-14 cursor-pointer items-center gap-3 border-b border-line px-4 last:border-b-0',
        selected
          ? 'bg-primary-soft shadow-[inset_3px_0_0_var(--primary)]'
          : 'bg-surface-raised hover:bg-surface-sunken'
      )}
    >
      <span role="cell" className="flex min-w-0 items-center gap-3 py-2">
        <CustomerAvatar customer={c} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold">{c.name}</span>
          <span className="truncate text-caption text-ink-muted">{KIND_LABEL[c.type]}</span>
        </span>
      </span>
      <span role="cell" className="tabular font-mono text-code text-ink-muted" data-selectable>
        {c.document ? formatDocument(c.document) : '—'}
      </span>
      <span role="cell" className="flex min-w-0 flex-col">
        {contact ? (
          <>
            <span className="truncate">{contact.name}</span>
            <span className="tabular truncate text-caption text-ink-muted">
              {contact.phone ?? contact.email ?? 'Sem telefone nem e-mail'}
            </span>
          </>
        ) : (
          <span className="text-ink-muted">Sem contato</span>
        )}
      </span>
      <span role="cell" className="text-[13px] @max-[52rem]:hidden">
        {channels.length ? channels.join(' e ') : <span className="text-ink-muted">Nenhum canal</span>}
      </span>
    </div>
  )
}
