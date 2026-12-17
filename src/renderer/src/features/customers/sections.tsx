import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus } from 'lucide-react'
import {
  equipmentLabel,
  type Contact,
  type CostCenter,
  type Customer,
  type Equipment,
  type EquipmentType,
  type ServiceOrder
} from '@shared/domain'
import { Button, Notice } from '@renderer/ds'
import { useEquipmentTypes } from '@renderer/app/queries'
import { useActiveSession } from '@renderer/app/session'
import { invoke, ProblemError, problemDetail, unwrap } from '@renderer/lib/bridge'
import { cx } from '@renderer/lib/cx'
import { formatDate, formatDocument } from '@renderer/lib/format'
import { HistoryRow, HistoryTable } from '@renderer/features/history/HistoryRow'
import type { OpenOsLocationState } from '@renderer/features/open-os/OpenOsPage'
import { useBranch } from '@renderer/features/shell/branch'
import { KIND_LABEL, LEGAL_BASIS } from './customers'
import { customerHistoryKey, useCustomerEquipment, useRefreshCustomer } from './data'
import { ContactDialog, CostCenterDialog, CustomerDataDialog, EquipmentDialog } from './dialogs'
import { attrText, contactRoles } from './forms'

interface SectionProps {
  customer: Customer
  canEdit: boolean
}

/** Cabeçalho de seção: título e a ação de adicionar à direita. */
function SectionHead({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <h2 className="flex-1 text-heading">{title}</h2>
      {action}
    </div>
  )
}

function EditButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex size-9 flex-none cursor-pointer items-center justify-center rounded-md text-ink-muted hover:bg-surface-sunken hover:text-ink"
    >
      <Pencil size={16} strokeWidth={1.75} aria-hidden />
    </button>
  )
}

const List = ({ children, label }: { children: React.ReactNode; label: string }) => (
  <ul aria-label={label} className="overflow-hidden rounded-lg border border-line bg-surface-raised">
    {children}
  </ul>
)

const Item = ({ children, muted }: { children: React.ReactNode; muted?: boolean }) => (
  <li
    className={cx(
      'flex min-h-14 items-center gap-3 border-b border-line px-4 py-2 last:border-b-0',
      muted && 'text-ink-muted'
    )}
  >
    {children}
  </li>
)

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-ink-muted">{children}</p>
)

const isOffline = (e: unknown) => e instanceof ProblemError && e.problem.code === 'network_error'

// ── Dados ──────────────────────────────────────────────────────────────────

export function DataSection({ customer: c, canEdit }: SectionProps) {
  const { branch } = useBranch()
  const refresh = useRefreshCustomer()
  const [editing, setEditing] = useState(false)
  const tz = branch.timezone
  const consent = (granted: boolean, at: string | null | undefined) =>
    granted ? (at ? `Aceito em ${formatDate(at, tz)}` : 'Aceito') : 'Não aceito'

  const rows: [string, React.ReactNode][] = [
    ['Tipo', KIND_LABEL[c.type]],
    [
      c.type === 'company' ? 'CNPJ' : 'CPF',
      c.document ? (
        <span className="font-mono text-code" data-selectable>
          {formatDocument(c.document)}
        </span>
      ) : (
        <span className="text-ink-muted">Não informado</span>
      )
    ],
    ['Avisos por WhatsApp', consent(c.consents.whatsapp.granted, c.consents.whatsapp.updated_at)],
    ['Avisos por e-mail', consent(c.consents.email.granted, c.consents.email.updated_at)],
    ['Base legal (LGPD)', LEGAL_BASIS.find((b) => b.id === c.legal_basis)?.label ?? c.legal_basis],
    ['Cadastrado em', formatDate(c.created_at, tz)],
    [
      'Observações',
      c.notes ? (
        <span className="whitespace-pre-line">{c.notes}</span>
      ) : (
        <span className="text-ink-muted">—</span>
      )
    ]
  ]

  return (
    <section>
      <SectionHead
        title="Dados"
        action={canEdit ? <Button onClick={() => setEditing(true)}>Editar dados</Button> : undefined}
      />
      <dl className="grid max-w-[720px] grid-cols-[200px_1fr] gap-x-6 rounded-lg border border-line bg-surface-raised px-4 py-1">
        {rows.map(([k, v]) => (
          <div
            key={k}
            className="col-span-2 grid grid-cols-subgrid border-b border-line py-2.5 last:border-b-0"
          >
            <dt className="text-ink-muted">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {editing ? (
        <CustomerDataDialog
          customer={c}
          onClose={() => setEditing(false)}
          onSaved={() => {
            refresh(c.id)
            setEditing(false)
          }}
        />
      ) : null}
    </section>
  )
}

// ── Contatos ───────────────────────────────────────────────────────────────

export function ContactsSection({ customer: c, canEdit }: SectionProps) {
  const refresh = useRefreshCustomer()
  const [editing, setEditing] = useState<Contact | 'new' | null>(null)
  const sorted = [...c.contacts].sort((a, b) => Number(b.is_primary) - Number(a.is_primary))
  return (
    <section>
      <SectionHead
        title="Contatos"
        action={
          canEdit ? (
            <Button onClick={() => setEditing('new')}>
              <Plus size={16} strokeWidth={1.75} aria-hidden /> Adicionar contato
            </Button>
          ) : undefined
        }
      />
      {sorted.length === 0 ? (
        <Empty>Nenhum contato. Sem telefone ou e-mail, a loja não consegue avisar o cliente.</Empty>
      ) : (
        <List label="Contatos">
          {sorted.map((ct) => (
            <Item key={ct.id}>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{ct.name}</span>
                <span className="truncate text-caption text-ink-muted">
                  {contactRoles(ct).join(', ') || 'Sem papel definido'}
                </span>
              </span>
              <span className="tabular w-44 truncate" data-selectable>
                {ct.phone ?? <span className="text-ink-muted">Sem telefone</span>}
              </span>
              <span className="w-56 truncate" data-selectable>
                {ct.email ?? <span className="text-ink-muted">Sem e-mail</span>}
              </span>
              {canEdit ? <EditButton label={`Editar ${ct.name}`} onClick={() => setEditing(ct)} /> : null}
            </Item>
          ))}
        </List>
      )}
      {editing ? (
        <ContactDialog
          customer={c}
          contact={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            refresh(c.id)
            setEditing(null)
          }}
        />
      ) : null}
    </section>
  )
}

// ── Setores (PJ) ───────────────────────────────────────────────────────────

export function CostCentersSection({ customer: c, canEdit }: SectionProps) {
  const refresh = useRefreshCustomer()
  const [editing, setEditing] = useState<CostCenter | 'new' | null>(null)
  const [error, setError] = useState<{ text: string; offline: boolean } | null>(null)
  const [toggling, setToggling] = useState<string | null>(null)

  async function toggle(cc: CostCenter) {
    if (toggling) return
    setError(null)
    setToggling(cc.id)
    const r = await invoke('cost-centers:update', {
      customerId: c.id,
      costCenterId: cc.id,
      patch: { active: !cc.active }
    })
    setToggling(null)
    if (r.ok) refresh(c.id)
    else
      setError(
        r.problem.code === 'network_error'
          ? { text: 'Sem conexão: o setor não mudou. Tente de novo quando voltar a internet.', offline: true }
          : { text: r.problem.detail, offline: false }
      )
  }

  const sorted = [...c.cost_centers].sort((a, b) => Number(b.active) - Number(a.active))
  return (
    <section>
      <SectionHead
        title="Setores"
        action={
          canEdit ? (
            <Button onClick={() => setEditing('new')}>
              <Plus size={16} strokeWidth={1.75} aria-hidden /> Adicionar setor
            </Button>
          ) : undefined
        }
      />
      <p className="-mt-2 mb-3 max-w-[64ch] text-ink-muted">
        Departamentos da empresa a cobrar. Na OS, o balcão escolhe o setor e quem aprovou o orçamento.
      </p>
      {error ? (
        <Notice tone={error.offline ? 'offline' : 'danger'} className="mb-3">
          {error.text}
        </Notice>
      ) : null}
      {sorted.length === 0 ? (
        <Empty>Nenhum setor cadastrado.</Empty>
      ) : (
        <List label="Setores">
          {sorted.map((cc) => (
            <Item key={cc.id} muted={!cc.active}>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={cx('truncate', cc.active && 'font-semibold')}>{cc.name}</span>
                {cc.active ? null : <span className="text-caption">Desativado: não aparece na OS</span>}
              </span>
              <span className="w-32 truncate font-mono text-code" data-selectable>
                {cc.code ?? '—'}
              </span>
              {canEdit ? (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={toggling === cc.id}
                    onClick={() => void toggle(cc)}
                  >
                    {cc.active ? 'Desativar' : 'Reativar'}
                  </Button>
                  <EditButton label={`Editar ${cc.name}`} onClick={() => setEditing(cc)} />
                </>
              ) : null}
            </Item>
          ))}
        </List>
      )}
      {editing ? (
        <CostCenterDialog
          customer={c}
          costCenter={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            refresh(c.id)
            setEditing(null)
          }}
        />
      ) : null}
    </section>
  )
}

// ── Equipamentos ───────────────────────────────────────────────────────────

export function EquipmentSection({ customer: c, canEdit }: SectionProps) {
  const navigate = useNavigate()
  const { canOpenOrders } = useBranch()
  const refresh = useRefreshCustomer()
  const equipment = useCustomerEquipment(c.id)
  const types = useEquipmentTypes()
  const [editing, setEditing] = useState<Equipment | 'new' | null>(null)
  const typeOf = useMemo(() => new Map((types.data ?? []).map((t) => [t.id, t])), [types.data])

  return (
    <section>
      <SectionHead
        title="Equipamentos"
        action={
          canEdit ? (
            <Button onClick={() => setEditing('new')} disabled={!types.data}>
              <Plus size={16} strokeWidth={1.75} aria-hidden /> Adicionar equipamento
            </Button>
          ) : undefined
        }
      />
      {types.isError ? (
        <Notice tone={isOffline(types.error) ? 'offline' : 'danger'} className="mb-3">
          {isOffline(types.error)
            ? 'Sem conexão: para cadastrar equipamento, os tipos precisam vir do servidor.'
            : problemDetail(types.error)}
        </Notice>
      ) : null}
      {equipment.isError ? (
        <Notice
          tone={isOffline(equipment.error) ? 'offline' : 'danger'}
          action={
            <Button size="sm" onClick={() => equipment.refetch()}>
              Tentar de novo
            </Button>
          }
        >
          {isOffline(equipment.error)
            ? 'Sem conexão: os equipamentos do cliente são consultados no servidor.'
            : problemDetail(equipment.error)}
        </Notice>
      ) : equipment.isPending ? (
        <p className="py-4 text-ink-muted" aria-busy="true">
          Carregando equipamentos…
        </p>
      ) : equipment.data.length === 0 ? (
        <Empty>Nenhum equipamento. Cadastre aqui ou na abertura da OS.</Empty>
      ) : (
        <List label="Equipamentos">
          {equipment.data.map((e) => (
            <EquipmentItem
              key={e.id}
              equipment={e}
              type={typeOf.get(e.type_id)}
              onEdit={canEdit ? () => setEditing(e) : undefined}
              onOpenOs={
                canOpenOrders
                  ? () =>
                      navigate('/os/nova', {
                        state: { customerId: c.id, equipmentId: e.id } satisfies OpenOsLocationState
                      })
                  : undefined
              }
            />
          ))}
        </List>
      )}
      {editing && types.data ? (
        <EquipmentDialog
          customer={c}
          equipment={editing === 'new' ? undefined : editing}
          types={types.data}
          onClose={() => setEditing(null)}
          onSaved={() => {
            refresh(c.id)
            setEditing(null)
          }}
        />
      ) : null}
    </section>
  )
}

function EquipmentItem({
  equipment: e,
  type,
  onEdit,
  onOpenOs
}: {
  equipment: Equipment
  type: EquipmentType | undefined
  onEdit?: () => void
  onOpenOs?: () => void
}) {
  const extras = (type?.fields ?? [])
    .map((f) => [f.label, attrText(f, e.attributes[f.key])] as const)
    .filter(([, v]) => v !== null)
  return (
    <Item>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold">{equipmentLabel(type?.name, e)}</span>
        {extras.length || e.notes ? (
          <span className="truncate text-caption text-ink-muted">
            {[...extras.map(([k, v]) => `${k}: ${v}`), e.notes].filter(Boolean).join('; ')}
          </span>
        ) : null}
      </span>
      <span className="w-44 truncate font-mono text-code" data-selectable>
        {e.serial_number ?? <span className="font-sans text-ink-muted">Sem nº de série</span>}
      </span>
      {onOpenOs ? (
        <Button size="sm" variant="ghost" onClick={onOpenOs}>
          Abrir OS
        </Button>
      ) : null}
      {onEdit ? <EditButton label={`Editar ${equipmentLabel(type?.name, e)}`} onClick={onEdit} /> : null}
    </Item>
  )
}

// ── Histórico de OS ────────────────────────────────────────────────────────

/** Fuso da filial da OS (o histórico atravessa filiais). */
export function useOrderTimeZone() {
  const session = useActiveSession()
  const { branch } = useBranch()
  return (o: ServiceOrder) => session.branches.find((b) => b.id === o.branchId)?.timezone ?? branch.timezone
}

export function HistorySection({
  customer: c,
  openId,
  onOpen
}: {
  customer: Customer
  openId: string | null
  onOpen: (o: ServiceOrder | null) => void
}) {
  const session = useActiveSession()
  const qc = useQueryClient()
  const tzOf = useOrderTimeZone()
  const query = useInfiniteQuery({
    queryKey: customerHistoryKey(c.id),
    queryFn: async ({ pageParam }) =>
      unwrap(await invoke('customers:history', { customerId: c.id, cursor: pageParam })),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor
  })
  const items = useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data])
  const branchName = (o: ServiceOrder) => session.branches.find((b) => b.id === o.branchId)?.name
  const multiBranch = new Set(items.map((o) => o.branchId)).size > 1
  const offline = isOffline(query.error)

  return (
    <section>
      <SectionHead title="Histórico de OS" />
      {query.isError && !query.data ? (
        <Notice
          tone={offline ? 'offline' : 'danger'}
          action={
            <Button size="sm" onClick={() => void qc.resetQueries({ queryKey: customerHistoryKey(c.id) })}>
              Tentar de novo
            </Button>
          }
        >
          {offline
            ? 'Sem conexão: o histórico do cliente é consultado no servidor.'
            : problemDetail(query.error)}
        </Notice>
      ) : query.isPending ? (
        <p className="py-4 text-ink-muted" aria-busy="true">
          Carregando OS…
        </p>
      ) : items.length === 0 ? (
        <Empty>Nenhuma OS deste cliente nas filiais que você acessa.</Empty>
      ) : (
        <>
          <HistoryTable label={`OS de ${c.name}`}>
            {items.map((o) => (
              <HistoryRow
                key={o.id}
                id={`cli-os-${o.id}`}
                order={
                  multiBranch && branchName(o)
                    ? {
                        ...o,
                        equipment: { ...o.equipment, label: `${o.equipment.label} · ${branchName(o)}` }
                      }
                    : o
                }
                timeZone={tzOf(o)}
                selected={o.id === openId}
                onClick={() => onOpen(o)}
                onKeyDown={(e) => e.key === 'Escape' && onOpen(null)}
              />
            ))}
          </HistoryTable>
          <div className="py-3 text-center">
            {query.isFetchNextPageError ? (
              <Notice
                tone={isOffline(query.error) ? 'offline' : 'danger'}
                action={
                  <Button size="sm" onClick={() => query.fetchNextPage()}>
                    Tentar de novo
                  </Button>
                }
              >
                {isOffline(query.error)
                  ? 'Sem conexão: não carregou as OS mais antigas.'
                  : `Não carregou as OS mais antigas. ${problemDetail(query.error)}`}
              </Notice>
            ) : query.hasNextPage ? (
              <Button size="sm" onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
                {query.isFetchingNextPage ? 'Carregando…' : 'Carregar OS mais antigas'}
              </Button>
            ) : (
              <span className="text-caption text-ink-muted">
                {items.length === 1 ? '1 OS' : `${items.length} OS`} no total
              </span>
            )}
          </div>
        </>
      )}
    </section>
  )
}
