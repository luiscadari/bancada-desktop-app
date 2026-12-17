import { customerPhone, equipmentLabel } from '@shared/domain'
import type {
  CreateOrderInput,
  CustomerHistoryPage,
  GlobalSearchResult,
  OrderHistoryPage,
  OrderHistoryQuery,
  ServiceOrder,
  TechnicianOption,
  WarrantyInfo
} from '@shared/domain'
import { LOCAL_PROBLEMS, type Result } from '@shared/ipc-contract'
import type { ApiClient } from './api/client'
import type { SessionManager } from './api/session'
import type { Numbering } from './numbering'
import { fromApi, HISTORY_API_STATUSES, type ApiOrder, type ApiStatus, OPEN_API_STATUSES } from './orders-map'
import type { RegistryService } from './registry'
import type { SecureStore } from './store/secure-store'
import type { VaultData } from './store/vault'

export interface OrdersDeps {
  client: ApiClient
  numbering: Numbering
  registry: RegistryService
  sessions: SessionManager
  vault: SecureStore<VaultData>
  onChanged: () => void
  now?: () => number
}

const expired = { ok: false as const, problem: { ...LOCAL_PROBLEMS.sessionExpired } }
const offlineOpen = {
  ok: false as const,
  problem: {
    ...LOCAL_PROBLEMS.network,
    detail: 'Sem conexão com o servidor: a OS não foi aberta. Confira a internet e tente de novo.'
  }
}

/** Páginas de 200: a fila só traz OS abertas, então 10 páginas cobrem uma loja grande. */
const PAGE_SIZE = 200
const MAX_PAGES = 10
/** "Todas as OS" anda de 100 em 100: cada página completa até 100 equipamentos. */
const HISTORY_PAGE_SIZE = 100
/** Histórico na ficha do cliente. */
const CUSTOMER_HISTORY_PAGE_SIZE = 30
/** Cadastros mudam pouco: telefone, equipamento e nomes valem 5 minutos. */
const LOOKUP_TTL = 5 * 60_000
const LOOKUP_CONCURRENCY = 8

interface Cached<T> {
  at: number
  value: T
}

/** Roda fn para cada item, no máximo `limit` ao mesmo tempo. */
async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  const queue = items.slice()
  const workers = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await fn(item)
  })
  await Promise.all(workers)
}

/** "MAT-000123" → 123. */
function sequenceOf(number: string): number {
  return Number(number.slice(number.lastIndexOf('-') + 1))
}

/**
 * OS na bancada-api: fila e busca (GET /v1/service-orders), abertura (UC-01) com o número
 * do bloco do computador (RN-04), retorno de garantia (RN-19) e aviso de garantia ativa
 * (UC-01 2b). A listagem não traz telefone, equipamento nem nome do técnico: vêm dos
 * cadastros com cache curto.
 */
export class OrdersService {
  private readonly now: () => number
  private readonly phones = new Map<string, Cached<string | null>>()
  private readonly equipment = new Map<string, Cached<{ label: string; serial: string | null }>>()
  private users: Cached<Map<string, string>> | null = null
  /** Última fila de cada filial: serve sem internet. */
  private readonly lastQueue = new Map<string, ServiceOrder[]>()
  /** Número já tirado do bloco para uma OS ainda não confirmada: o reenvio usa o mesmo. */
  private readonly pendingNumbers = new Map<string, string>()

  constructor(private readonly deps: OrdersDeps) {
    this.now = deps.now ?? Date.now
  }

  private async ctx() {
    const a = this.deps.sessions.current
    if (!a) return null
    const v = await this.deps.vault.read()
    const u = v.users.find((x) => x.id === a.userId)
    if (!u) return null
    return { user: { id: u.id, name: u.name }, device: v.device }
  }

  private fresh<T>(c: Cached<T> | null | undefined): c is Cached<T> {
    return !!c && this.now() - c.at < LOOKUP_TTL
  }

  /** Completa as OS da API com o que a listagem não traz. Falha num cadastro → valor neutro. */
  private async enrich(
    orders: ApiOrder[],
    me: { id: string; name: string },
    { phones = true } = {}
  ): Promise<ServiceOrder[]> {
    if (orders.length === 0) return []
    const types = await this.deps.registry.listEquipmentTypes()
    const typeName = new Map(types.ok ? types.data.map((t) => [t.id, t.name]) : [])

    const customerIds = phones
      ? [...new Set(orders.map((o) => o.customer_id))].filter((id) => !this.fresh(this.phones.get(id)))
      : []
    const equipmentIds = [...new Set(orders.map((o) => o.equipment_id))].filter(
      (id) => !this.fresh(this.equipment.get(id))
    )
    await Promise.all([
      pool(customerIds, LOOKUP_CONCURRENCY, async (id) => {
        const r = await this.deps.registry.getCustomer(id)
        if (r.ok) this.phones.set(id, { at: this.now(), value: customerPhone(r.data) })
      }),
      pool(equipmentIds, LOOKUP_CONCURRENCY, async (id) => {
        const r = await this.deps.registry.getEquipment(id)
        if (r.ok) {
          const label = equipmentLabel(typeName.get(r.data.type_id), r.data)
          this.equipment.set(id, { at: this.now(), value: { label, serial: r.data.serial_number ?? null } })
        }
      })
    ])
    const others = orders.some((o) => o.technician_id && o.technician_id !== me.id)
    const names = others ? await this.userNames() : new Map<string, string>()
    names.set(me.id, me.name)

    return orders.map((o) => {
      const eq = this.equipment.get(o.equipment_id)?.value
      return fromApi(o, {
        phone: this.phones.get(o.customer_id)?.value,
        equipmentLabel: eq?.label,
        serialNumber: eq?.serial,
        technicianName: o.technician_id ? names.get(o.technician_id) : undefined
      })
    })
  }

  /** Nomes dos usuários (GET /v1/users é só do dono; sem acesso, o técnico fica sem nome). */
  private async userNames(): Promise<Map<string, string>> {
    if (this.fresh(this.users)) return new Map(this.users.value)
    const r = await this.deps.sessions.authed((headers) => this.deps.client.GET('/v1/users', { headers }))
    const names = new Map(r.ok ? r.data.items.map((u) => [u.id, u.name]) : [])
    this.users = { at: this.now(), value: names }
    return new Map(names)
  }

  private fetchOrders(
    branchId: string,
    query: {
      q?: string
      status?: ApiStatus[]
      limit: number
      cursor?: string
      received_from?: string
      received_to?: string
      include_total?: boolean
      technician_id?: string
      unassigned?: boolean
    }
  ) {
    return this.deps.sessions.authed(
      (headers) =>
        this.deps.client.GET('/v1/service-orders', {
          params: { query, header: { 'X-Branch-ID': branchId } },
          headers
        }),
      { branchId }
    )
  }

  async list(branchId: string): Promise<Result<ServiceOrder[]>> {
    const c = await this.ctx()
    if (!c) return expired
    const items: ApiOrder[] = []
    let cursor: string | undefined
    for (let page = 0; page < MAX_PAGES; page++) {
      const r = await this.fetchOrders(branchId, { status: OPEN_API_STATUSES, limit: PAGE_SIZE, cursor })
      if (!r.ok) {
        const last = this.lastQueue.get(branchId)
        if (last && r.problem.code === 'network_error') return { ok: true, data: last }
        return r
      }
      items.push(...r.data.items)
      cursor = r.data.next_cursor ?? undefined
      if (!cursor) break
    }
    const data = await this.enrich(items, c.user)
    this.lastQueue.set(branchId, data)
    return { ok: true, data }
  }

  /**
   * Uma página da tela "Todas as OS". O total (uma contagem a mais na API) só é pedido na
   * primeira página. O telefone de cada cliente não é buscado: a tabela não o mostra e
   * seriam até 100 GETs a mais por página. Sem cache offline: é consulta, não trabalho do dia.
   */
  async history(input: OrderHistoryQuery): Promise<Result<OrderHistoryPage>> {
    const c = await this.ctx()
    if (!c) return expired
    const q = input.q.trim()
    const r = await this.fetchOrders(input.branchId, {
      limit: HISTORY_PAGE_SIZE,
      q: q || undefined,
      status: HISTORY_API_STATUSES[input.status],
      received_from: input.receivedFrom ?? undefined,
      received_to: input.receivedTo ?? undefined,
      cursor: input.cursor ?? undefined,
      include_total: input.includeTotal || undefined,
      unassigned: input.unassigned || undefined,
      technician_id: (!input.unassigned && input.technicianId) || undefined
    })
    if (!r.ok) return r
    return {
      ok: true,
      data: {
        items: await this.enrich(r.data.items, c.user, { phones: false }),
        nextCursor: r.data.next_cursor ?? null,
        total: r.data.total ?? null
      }
    }
  }

  /**
   * OS de um cliente, mais novas primeiro, em todas as filiais que o usuário acessa (RF-35).
   * Sem X-Branch-ID: a rota não é de uma filial. O telefone não é buscado (é o próprio cliente).
   */
  async customerHistory(customerId: string, cursor: string | null): Promise<Result<CustomerHistoryPage>> {
    const c = await this.ctx()
    if (!c) return expired
    const r = await this.deps.sessions.authed((headers) =>
      this.deps.client.GET('/v1/customers/{customerId}/history', {
        params: {
          path: { customerId },
          query: { limit: CUSTOMER_HISTORY_PAGE_SIZE, cursor: cursor ?? undefined }
        },
        headers
      })
    )
    if (!r.ok) return r
    return {
      ok: true,
      data: {
        items: await this.enrich(r.data.items, c.user, { phones: false }),
        nextCursor: r.data.next_cursor ?? null
      }
    }
  }

  /**
   * Quem aparece no filtro por técnico: usuários ativos com papel nesta filial (o dono vale
   * em todas). GET /v1/users é só do dono; para os demais a lista vem vazia e a tela oferece
   * apenas "Atribuídas a mim" e "Sem técnico".
   */
  async technicians(branchId: string): Promise<Result<TechnicianOption[]>> {
    if (!this.deps.sessions.current) return expired
    const r = await this.deps.sessions.authed((headers) => this.deps.client.GET('/v1/users', { headers }))
    if (!r.ok) return r.problem.status === 403 ? { ok: true, data: [] } : r
    const data = r.data.items
      .filter(
        (u) => u.status === 'active' && u.grants.some((g) => g.branch_id === null || g.branch_id === branchId)
      )
      .map((u) => ({ id: u.id, name: u.name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    return { ok: true, data }
  }

  /**
   * Abre a OS (UC-01) com um número do bloco do computador (RN-04). O id vem do renderer:
   * reenviar devolve a OS existente (ADR-03), e o número tirado fica guardado para o
   * reenvio. Sem internet a OS não é aberta: a fila de envio offline ainda não existe.
   */
  async create(input: CreateOrderInput): Promise<Result<ServiceOrder>> {
    const c = await this.ctx()
    if (!c) return expired
    if (!c.device) return { ok: false, problem: { ...LOCAL_PROBLEMS.noDevice } }
    const branchId = c.device.branchId

    let original: WarrantyInfo | null = null
    if (input.warrantyReturn) {
      const w = await this.warranty(input.equipment.id, input.equipment.serialNumber)
      if (!w.ok) return w.problem.code === 'network_error' ? offlineOpen : w
      original = w.data
    }

    let number = this.pendingNumbers.get(input.id)
    if (!number) {
      const n = await this.deps.numbering.next()
      if (!n.ok) return n
      if (n.provisional) return offlineOpen
      number = n.number
      this.pendingNumbers.set(input.id, number)
    }

    const common = {
      id: input.id,
      reserved_sequence: sequenceOf(number),
      reported_defect: input.reportedDefect,
      entry_checklist: Object.fromEntries(input.checklist.map((a) => [a.key, a.value])),
      accessories: input.accessories || undefined,
      device_password: input.devicePassword || undefined,
      expected_delivery_at: input.dueAt ?? undefined
    }
    const r = await this.deps.sessions.authed(
      (headers) =>
        original
          ? this.deps.client.POST('/v1/service-orders/{orderId}/warranty-return', {
              params: { path: { orderId: original.orderId }, header: { 'X-Branch-ID': branchId } },
              body: { ...common, covered_item_ids: original.itemIds },
              headers
            })
          : this.deps.client.POST('/v1/service-orders', {
              params: { header: { 'X-Branch-ID': branchId } },
              body: {
                ...common,
                customer_id: input.customer.id,
                equipment_id: input.equipment.id,
                pre_authorized_cents: input.preAuthorizedCents ?? undefined
              },
              headers
            }),
      { branchId }
    )
    if (!r.ok) return r.problem.code === 'network_error' ? offlineOpen : r
    this.pendingNumbers.delete(input.id)
    this.deps.onChanged()
    return {
      ok: true,
      data: fromApi(r.data.order, {
        phone: input.customer.phone,
        equipmentLabel: input.equipment.label,
        serialNumber: input.equipment.serialNumber,
        technicianName: c.user.name
      })
    }
  }

  /** Garantia ativa do equipamento (UC-01 2b): a de prazo mais longo, com os itens cobertos. */
  async warranty(equipmentId: string, _serialNumber: string | null): Promise<Result<WarrantyInfo | null>> {
    if (!this.deps.sessions.current) return expired
    const r = await this.deps.sessions.authed((headers) =>
      this.deps.client.GET('/v1/equipment/{equipmentId}/history', {
        params: { path: { equipmentId }, query: { limit: 1 } },
        headers
      })
    )
    if (!r.ok) return r
    const active = r.data.active_warranties
    if (active.length === 0) return { ok: true, data: null }
    const latest = active.reduce((a, b) => (b.warranty_until > a.warranty_until ? b : a))
    return {
      ok: true,
      data: {
        orderId: latest.order_id,
        orderNumber: latest.order_number,
        until: latest.warranty_until,
        itemIds: active.filter((w) => w.order_id === latest.order_id).map((w) => w.item_id)
      }
    }
  }

  async search(q: string, branchId: string): Promise<Result<GlobalSearchResult>> {
    const c = await this.ctx()
    if (!c) return expired
    const term = q.trim()
    const unavailable: GlobalSearchResult['unavailable'] = []
    let orders: ServiceOrder[] = []
    if (term) {
      const r = await this.fetchOrders(branchId, { q: term, limit: 8 })
      if (r.ok) orders = await this.enrich(r.data.items, c.user)
      else unavailable.push('orders')
    }
    const exactOrder = orders.find((o) => o.number.toUpperCase() === term.toUpperCase()) ?? null
    if (term.length < 2) {
      return { ok: true, data: { orders, customers: [], equipment: [], exactOrder, unavailable } }
    }
    const [customers, equipment] = await Promise.all([
      this.deps.registry.searchCustomers(term),
      this.deps.registry.searchEquipment(term)
    ])
    if (!customers.ok) unavailable.push('customers')
    if (!equipment.ok) unavailable.push('equipment')
    return {
      ok: true,
      data: {
        orders,
        customers: customers.ok ? customers.data.slice(0, 6) : [],
        equipment: equipment.ok ? equipment.data.slice(0, 6) : [],
        exactOrder,
        unavailable
      }
    }
  }
}
