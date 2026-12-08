import type { Customer, CustomerCreate, Equipment, EquipmentCreate, EquipmentType } from '@shared/domain'
import { uuidv7 } from '@shared/ids'
import type { Result } from '@shared/ipc-contract'
import type { ApiClient } from './api/client'
import type { SessionManager } from './api/session'

const map = <A, B>(r: Result<A>, fn: (a: A) => B): Result<B> => (r.ok ? { ok: true, data: fn(r.data) } : r)

/**
 * Cadastros compartilhados pelas filiais (RN-02): clientes, equipamentos e tipos.
 * Rotas reais da bancada-api; o app gera o id (UUIDv7) para que reenviar não duplique.
 */
export class RegistryService {
  constructor(
    private readonly client: ApiClient,
    private readonly sessions: SessionManager
  ) {}

  searchCustomers(q: string): Promise<Result<Customer[]>> {
    return this.sessions
      .authed((headers) =>
        this.client.GET('/v1/customers', {
          params: { query: { q: q.trim() || undefined, limit: 20 } },
          headers
        })
      )
      .then((r) => map(r, (d) => d.items))
  }

  createCustomer(input: CustomerCreate): Promise<Result<Customer>> {
    const body: CustomerCreate = { ...input, id: input.id ?? uuidv7() }
    return this.sessions.authed((headers) => this.client.POST('/v1/customers', { body, headers }))
  }

  getCustomer(id: string): Promise<Result<Customer>> {
    return this.sessions.authed((headers) =>
      this.client.GET('/v1/customers/{customerId}', { params: { path: { customerId: id } }, headers })
    )
  }

  listEquipment(customerId: string): Promise<Result<Equipment[]>> {
    return this.sessions
      .authed((headers) =>
        this.client.GET('/v1/equipment', {
          params: { query: { customer_id: customerId, limit: 100 } },
          headers
        })
      )
      .then((r) => map(r, (d) => d.items))
  }

  getEquipment(id: string): Promise<Result<Equipment>> {
    return this.sessions.authed((headers) =>
      this.client.GET('/v1/equipment/{equipmentId}', { params: { path: { equipmentId: id } }, headers })
    )
  }

  searchEquipment(q: string): Promise<Result<Equipment[]>> {
    return this.sessions
      .authed((headers) =>
        this.client.GET('/v1/equipment', { params: { query: { q: q.trim(), limit: 10 } }, headers })
      )
      .then((r) => map(r, (d) => d.items))
  }

  createEquipment(input: EquipmentCreate): Promise<Result<Equipment>> {
    const body: EquipmentCreate = { ...input, id: input.id ?? uuidv7() }
    return this.sessions.authed((headers) => this.client.POST('/v1/equipment', { body, headers }))
  }

  private types: { at: number; items: EquipmentType[] } | null = null

  /** Tipos mudam pouco: cache de 5 minutos, e o último resultado serve offline. */
  async listEquipmentTypes(): Promise<Result<EquipmentType[]>> {
    if (this.types && Date.now() - this.types.at < 5 * 60_000) return { ok: true, data: this.types.items }
    const r = await this.sessions.authed((headers) => this.client.GET('/v1/equipment-types', { headers }))
    if (r.ok) {
      this.types = { at: Date.now(), items: r.data.items }
      return { ok: true, data: r.data.items }
    }
    if (this.types && r.problem.code === 'network_error') return { ok: true, data: this.types.items }
    return r
  }
}
