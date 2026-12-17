import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { customerPhone, type ServiceOrder } from '@shared/domain'
import { Button, Notice } from '@renderer/ds'
import { useNow } from '@renderer/app/queries'
import { rolesIn, useActiveSession } from '@renderer/app/session'
import { ProblemError, problemDetail } from '@renderer/lib/bridge'
import { cx } from '@renderer/lib/cx'
import { formatDocument } from '@renderer/lib/format'
import { ServiceOrderPanel } from '@renderer/features/queue/ServiceOrderPanel'
import type { OpenOsLocationState } from '@renderer/features/open-os/OpenOsPage'
import { useBranch } from '@renderer/features/shell/branch'
import { CustomerAvatar } from './CustomerRow'
import { canEditCustomers, KIND_LABEL, primaryContact } from './customers'
import { useCustomer } from './data'
import {
  ContactsSection,
  CostCentersSection,
  DataSection,
  EquipmentSection,
  HistorySection,
  useOrderTimeZone
} from './sections'

const TABS = [
  { id: 'dados', label: 'Dados' },
  { id: 'contatos', label: 'Contatos' },
  { id: 'setores', label: 'Setores' },
  { id: 'equipamentos', label: 'Equipamentos' },
  { id: 'os', label: 'Histórico de OS' }
] as const
type Tab = (typeof TABS)[number]['id']

/** Ficha do cliente (RF-01, RF-45, RF-35): tela inteira, uma aba por assunto. */
export function CustomerDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const query = useCustomer(id)
  const back = () => navigate('/clientes')

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="px-6 pt-4">
        <Button variant="ghost" size="sm" onClick={back} className="-ml-2.5">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden /> Voltar para Clientes
        </Button>
      </div>
      {query.isError ? (
        <div className="px-6 pt-4">
          <Notice
            tone={
              query.error instanceof ProblemError && query.error.problem.code === 'network_error'
                ? 'offline'
                : 'danger'
            }
            action={
              <Button size="sm" onClick={() => query.refetch()}>
                Tentar de novo
              </Button>
            }
          >
            {query.error instanceof ProblemError && query.error.problem.status === 404
              ? 'Este cliente não existe mais ou não é desta conta.'
              : problemDetail(query.error)}
          </Notice>
        </div>
      ) : query.isPending ? (
        <p className="px-6 py-8 text-ink-muted" aria-busy="true">
          Carregando cliente…
        </p>
      ) : (
        <CustomerDetail key={query.data.id} customer={query.data} />
      )}
    </div>
  )
}

function CustomerDetail({ customer: c }: { customer: NonNullable<ReturnType<typeof useCustomer>['data']> }) {
  const navigate = useNavigate()
  const session = useActiveSession()
  const { branch, canOpenOrders } = useBranch()
  const canEdit = canEditCustomers(rolesIn(session, branch.id))
  const now = useNow()
  const tzOf = useOrderTimeZone()
  const [params, setParams] = useSearchParams()
  const company = c.type === 'company'
  const tabs = TABS.filter((t) => t.id !== 'setores' || company)
  const requested = params.get('aba') as Tab | null
  const tab: Tab = tabs.some((t) => t.id === requested) ? requested! : 'dados'
  const [opened, setOpened] = useState<ServiceOrder | null>(null)
  const contact = primaryContact(c)

  const setTab = (t: Tab) => {
    const next = new URLSearchParams(params)
    next.set('aba', t)
    setParams(next, { replace: true })
    setOpened(null)
  }

  const openOs = () => navigate('/os/nova', { state: { customerId: c.id } satisfies OpenOsLocationState })

  function onTabKey(e: React.KeyboardEvent) {
    const i = tabs.findIndex((t) => t.id === tab)
    const target =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? tabs.length - 1
          : e.key === 'ArrowRight'
            ? (i + 1) % tabs.length
            : e.key === 'ArrowLeft'
              ? (i - 1 + tabs.length) % tabs.length
              : null
    if (target === null) return
    e.preventDefault()
    const next = tabs[target]!
    setTab(next.id)
    document.getElementById(`aba-${next.id}`)?.focus()
  }

  const count: Partial<Record<Tab, number>> = {
    contatos: c.contacts.length,
    setores: c.cost_centers.filter((x) => x.active).length
  }

  return (
    <div className="relative flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-4 px-6 pt-3">
          <CustomerAvatar customer={c} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-title">{c.name}</h1>
            <p className="truncate text-ink-muted">
              {[
                KIND_LABEL[c.type],
                c.document ? formatDocument(c.document) : null,
                contact?.phone ?? contact?.email ?? null
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          {canOpenOrders ? (
            <Button variant="primary" onClick={openOs}>
              Abrir OS para este cliente
            </Button>
          ) : null}
        </header>

        <div
          role="tablist"
          aria-label="Ficha do cliente"
          className="mt-4 flex gap-1 border-b border-line px-6"
          onKeyDown={onTabKey}
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              id={`aba-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls="ficha-painel"
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              aria-label={count[t.id] ? `${t.label}, ${count[t.id]}` : undefined}
              className={cx(
                '-mb-px inline-flex h-10 cursor-pointer items-center gap-1.5 border-b-2 px-3',
                tab === t.id
                  ? 'border-primary font-medium text-primary'
                  : 'border-transparent text-ink-muted hover:text-ink'
              )}
            >
              {t.label}
              {count[t.id] ? (
                <span
                  aria-hidden
                  className="tabular rounded-full bg-surface-sunken px-1.5 text-caption text-ink-muted"
                >
                  {count[t.id]}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        <div
          id="ficha-painel"
          role="tabpanel"
          tabIndex={0}
          aria-labelledby={`aba-${tab}`}
          className="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-8"
        >
          {tab === 'dados' ? <DataSection customer={c} canEdit={canEdit} /> : null}
          {tab === 'contatos' ? <ContactsSection customer={c} canEdit={canEdit} /> : null}
          {tab === 'setores' ? <CostCentersSection customer={c} canEdit={canEdit} /> : null}
          {tab === 'equipamentos' ? <EquipmentSection customer={c} canEdit={canEdit} /> : null}
          {tab === 'os' ? (
            <HistorySection customer={c} openId={opened?.id ?? null} onOpen={setOpened} />
          ) : null}
          {!canEdit ? (
            <p className="mt-6 text-caption text-ink-muted">
              Seu papel nesta filial só consulta clientes. Para corrigir um cadastro, fale com o atendente ou
              o dono.
            </p>
          ) : null}
        </div>
      </div>

      {opened ? (
        <ServiceOrderPanel
          order={{ ...opened, customer: { ...opened.customer, phone: customerPhone(c) } }}
          now={now}
          timeZone={tzOf(opened)}
          onClose={() => {
            const id = opened.id
            setOpened(null)
            document.getElementById(`cli-os-${id}`)?.focus()
          }}
        />
      ) : null}
    </div>
  )
}
