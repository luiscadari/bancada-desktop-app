import type { CreateOrderInput, GlobalSearchResult, ServiceOrder, WarrantyInfo } from '@shared/domain'
import { LOCAL_PROBLEMS, type Result } from '@shared/ipc-contract'
import type { SessionManager } from './api/session'
import type { MockServiceOrders } from './mocks/service-orders'
import type { Numbering } from './numbering'
import type { RegistryService } from './registry'
import type { SecureStore } from './store/secure-store'
import type { VaultData } from './store/vault'

export interface OrdersDeps {
  mock: MockServiceOrders
  numbering: Numbering
  registry: RegistryService
  sessions: SessionManager
  vault: SecureStore<VaultData>
  onChanged: () => void
  now?: () => number
}

const expired = { ok: false as const, problem: { ...LOCAL_PROBLEMS.sessionExpired } }

/**
 * OS: listagem, abertura (UC-01) e busca global. Os dados da OS vêm do mock até a rota
 * existir; o número vem do bloco real do computador e cliente/equipamento são reais.
 */
export class OrdersService {
  private readonly now: () => number

  constructor(private readonly deps: OrdersDeps) {
    this.now = deps.now ?? Date.now
  }

  private async ctx() {
    const a = this.deps.sessions.current
    if (!a) return null
    const v = await this.deps.vault.read()
    const u = v.users.find((x) => x.id === a.userId)
    if (!u) return null
    const prefixOf = (branchId: string) => u.me.branches.find((b) => b.id === branchId)?.os_prefix ?? 'OS'
    return { user: { id: u.id, name: u.name }, now: this.now(), prefixOf, device: v.device }
  }

  async list(branchId: string): Promise<Result<ServiceOrder[]>> {
    const c = await this.ctx()
    if (!c) return expired
    return { ok: true, data: this.deps.mock.list(branchId, c.prefixOf(branchId), c) }
  }

  async create(input: CreateOrderInput): Promise<Result<ServiceOrder>> {
    const c = await this.ctx()
    if (!c) return expired
    if (!c.device) return { ok: false, problem: { ...LOCAL_PROBLEMS.noDevice } }
    const branchId = c.device.branchId
    const prefix = c.prefixOf(branchId)
    const existing = this.deps.mock.list(branchId, prefix, c).find((o) => o.id === input.id)
    if (existing) return { ok: true, data: existing }
    const n = await this.deps.numbering.next()
    if (!n.ok) return n
    const order = this.deps.mock.create(input, n, branchId, prefix, c)
    this.deps.onChanged()
    return { ok: true, data: order }
  }

  async warranty(equipmentId: string, serialNumber: string | null): Promise<Result<WarrantyInfo | null>> {
    if (!this.deps.sessions.current) return expired
    return { ok: true, data: this.deps.mock.warranty(equipmentId, serialNumber, this.now()) }
  }

  async search(q: string, branchId: string): Promise<Result<GlobalSearchResult>> {
    const c = await this.ctx()
    if (!c) return expired
    const term = q.trim()
    const orders = this.deps.mock.search(term, branchId, c.prefixOf(branchId), c)
    const exactOrder = orders.find((o) => o.number.toUpperCase() === term.toUpperCase()) ?? null
    if (term.length < 2) {
      return { ok: true, data: { orders, customers: [], equipment: [], exactOrder, unavailable: [] } }
    }
    const [customers, equipment] = await Promise.all([
      this.deps.registry.searchCustomers(term),
      this.deps.registry.searchEquipment(term)
    ])
    const unavailable: GlobalSearchResult['unavailable'] = []
    if (!customers.ok) unavailable.push('customers')
    if (!equipment.ok) unavailable.push('equipment')
    return {
      ok: true,
      data: {
        orders: orders.slice(0, 8),
        customers: customers.ok ? customers.data.slice(0, 6) : [],
        equipment: equipment.ok ? equipment.data.slice(0, 6) : [],
        exactOrder,
        unavailable
      }
    }
  }
}
