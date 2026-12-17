import type {
  Contact,
  ContactInput,
  ContactUpdate,
  CostCenter,
  CostCenterInput,
  CostCenterUpdate,
  Customer,
  CustomerCreate,
  CustomerPage,
  CustomerUpdate,
  Equipment,
  EquipmentCreate,
  EquipmentType,
  EquipmentUpdate
} from '@shared/domain'
import { uuidv7 } from '@shared/ids'
import type { Result } from '@shared/ipc-contract'
import type { ApiClient } from './api/client'
import type { SessionManager } from './api/session'

/** Tamanho da página da tela Clientes. */
export const CUSTOMER_PAGE_SIZE = 50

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

  /** Tela Clientes: uma página, com cursor para a próxima. */
  listCustomers(q: string, cursor: string | null): Promise<Result<CustomerPage>> {
    return this.sessions
      .authed((headers) =>
        this.client.GET('/v1/customers', {
          params: {
            query: { q: q.trim() || undefined, limit: CUSTOMER_PAGE_SIZE, cursor: cursor ?? undefined }
          },
          headers
        })
      )
      .then((r) => map(r, (d) => ({ items: d.items, nextCursor: d.next_cursor ?? null })))
  }

  /** PATCH: string vazia limpa documento ou observações. */
  updateCustomer(id: string, patch: CustomerUpdate): Promise<Result<Customer>> {
    return this.sessions.authed((headers) =>
      this.client.PATCH('/v1/customers/{customerId}', {
        params: { path: { customerId: id } },
        body: patch,
        headers
      })
    )
  }

  createContact(customerId: string, contact: ContactInput): Promise<Result<Contact>> {
    const body: ContactInput = { ...contact, id: contact.id ?? uuidv7() }
    return this.sessions.authed((headers) =>
      this.client.POST('/v1/customers/{customerId}/contacts', {
        params: { path: { customerId } },
        body,
        headers
      })
    )
  }

  /** `approval_limit_cents: -1` remove o limite; string vazia limpa telefone ou e-mail. */
  updateContact(customerId: string, contactId: string, patch: ContactUpdate): Promise<Result<Contact>> {
    return this.sessions.authed((headers) =>
      this.client.PATCH('/v1/customers/{customerId}/contacts/{contactId}', {
        params: { path: { customerId, contactId } },
        body: patch,
        headers
      })
    )
  }

  deleteContact(customerId: string, contactId: string): Promise<Result<null>> {
    return this.sessions
      .authed((headers) =>
        this.client.DELETE('/v1/customers/{customerId}/contacts/{contactId}', {
          params: { path: { customerId, contactId } },
          headers
        })
      )
      .then((r) => map(r, () => null))
  }

  createCostCenter(customerId: string, costCenter: CostCenterInput): Promise<Result<CostCenter>> {
    const body: CostCenterInput = { ...costCenter, id: costCenter.id ?? uuidv7() }
    return this.sessions.authed((headers) =>
      this.client.POST('/v1/customers/{customerId}/cost-centers', {
        params: { path: { customerId } },
        body,
        headers
      })
    )
  }

  updateCostCenter(
    customerId: string,
    costCenterId: string,
    patch: CostCenterUpdate
  ): Promise<Result<CostCenter>> {
    return this.sessions.authed((headers) =>
      this.client.PATCH('/v1/customers/{customerId}/cost-centers/{costCenterId}', {
        params: { path: { customerId, costCenterId } },
        body: patch,
        headers
      })
    )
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

  /** PATCH: string vazia limpa marca, modelo, série ou observações; `attributes` substitui tudo. */
  updateEquipment(id: string, patch: EquipmentUpdate): Promise<Result<Equipment>> {
    return this.sessions.authed((headers) =>
      this.client.PATCH('/v1/equipment/{equipmentId}', {
        params: { path: { equipmentId: id } },
        body: patch,
        headers
      })
    )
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
