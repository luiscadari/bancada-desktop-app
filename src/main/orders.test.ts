import { describe, expect, it } from 'vitest'
import { createApiClient } from './api/client'
import { SessionManager } from './api/session'
import { AuthService } from './auth/auth-service'
import { Numbering } from './numbering'
import { OrdersService } from './orders'
import { RegistryService } from './registry'
import { json, problem, tempVault } from './test/fakes'
import { identityServer } from './test/identity-server'

const T0 = '2026-11-24T12:00:00Z'

function apiOrder(over: Record<string, unknown> = {}) {
  return {
    id: 'o-1',
    branch_id: 'b',
    number: 'MAT-031578',
    sequence: 31578,
    customer_id: 'c-1',
    customer_name: 'Maria Exemplo',
    equipment_id: 'e-1',
    technician_id: null,
    priority: 'normal',
    origin_order_id: null,
    status: 'received',
    reported_defect: 'Não puxa papel',
    entry_checklist: {},
    accessories: 'cabo USB',
    has_device_password: false,
    pre_authorized_cents: null,
    diagnostic_fee_cents: 0,
    approved_total_cents: 0,
    amount_due_cents: 0,
    open_balance_cents: 0,
    expected_delivery_at: null,
    ready_at: null,
    created_at: T0,
    updated_at: T0,
    version: 1,
    ...over
  }
}

const customer = {
  id: 'c-1',
  type: 'individual',
  name: 'Maria Exemplo',
  document: null,
  notes: null,
  contacts: [{ id: 'ct', name: 'Maria', phone: '(19) 99999-0001', email: null, is_primary: true }],
  created_at: T0,
  updated_at: T0,
  version: 1
}
const equipment = {
  id: 'e-1',
  customer_id: 'c-1',
  type_id: 't-imp',
  brand: 'HP',
  model: '1102',
  serial_number: 'SN-A',
  attributes: {},
  created_at: T0,
  updated_at: T0,
  version: 1
}

const warranties = [
  {
    item_id: 'i-1',
    order_id: 'o-orig',
    order_number: 'MAT-000050',
    kind: 'service',
    description: 'Limpeza',
    warranty_until: '2027-01-10'
  },
  {
    item_id: 'i-2',
    order_id: 'o-orig',
    order_number: 'MAT-000050',
    kind: 'part',
    description: 'Rolete',
    warranty_until: '2027-02-10'
  }
]

const checklist = [
  { key: 'liga', label: 'Liga?', value: true },
  { key: 'obs', label: 'Observação', value: 'risco na tampa' }
]

function openInput(over: Partial<{ warrantyReturn: boolean | null }> = {}) {
  return {
    id: '01a20f64-0000-7000-8000-0000000000f1',
    customer: { id: 'c-1', name: 'Maria Exemplo', phone: '(19) 99999-0001' },
    equipment: { id: 'e-1', label: 'Impressora · HP 1102', serialNumber: 'SN-A' },
    checklist,
    accessories: 'cabo USB',
    reportedDefect: 'Não puxa papel',
    devicePassword: '1234',
    dueAt: '2026-11-30T12:00:00Z',
    preAuthorizedCents: 5000,
    warrantyReturn: null,
    ...over
  }
}

interface Routes {
  pages?: unknown[][]
  ordersDown?: boolean
  usersForbidden?: boolean
  ordersProblem?: Response
  openProblem?: Response
  warranties?: unknown[]
}

async function setup(routes: Routes = {}) {
  const server = identityServer()
  const seen: URL[] = []
  const posts: { path: string; body: Record<string, unknown>; branch: string | null }[] = []
  let down = false
  let blockStart = 1
  const pages = routes.pages ?? [[apiOrder()]]
  const hits: string[] = []
  const wrapped: typeof server.fetch = async (req) => {
    const url = new URL(req.url)
    const p = url.pathname
    hits.push(p)
    if (req.method === 'POST' && /^\/v1\/devices\/[^/]+\/number-blocks$/.test(p)) {
      if (down) throw new TypeError('fetch failed')
      const s = blockStart
      blockStart += 50
      return json(201, {
        id: `blk-${s}`,
        device_id: p.split('/')[3],
        branch_id: server.BRANCH.id,
        os_prefix: 'MAT',
        range_start: s,
        range_end: s + 49,
        first_number: `MAT-${String(s).padStart(6, '0')}`,
        last_number: `MAT-${String(s + 49).padStart(6, '0')}`
      })
    }
    if (req.method === 'POST' && (p === '/v1/service-orders' || /\/warranty-return$/.test(p))) {
      if (down) throw new TypeError('fetch failed')
      const body = (await req.json()) as Record<string, unknown>
      posts.push({ path: p, body, branch: req.headers.get('X-Branch-ID') })
      if (routes.openProblem) return routes.openProblem.clone()
      const seq = Number(body.reserved_sequence)
      return json(201, {
        order: apiOrder({ id: body.id, number: `MAT-${String(seq).padStart(6, '0')}`, sequence: seq }),
        active_warranties: []
      })
    }
    if (p === '/v1/service-orders' && req.method === 'GET') {
      seen.push(url)
      if (routes.ordersDown || down) throw new TypeError('fetch failed')
      if (routes.ordersProblem) return routes.ordersProblem.clone()
      const i = Number(url.searchParams.get('cursor') ?? 0)
      const total = url.searchParams.get('include_total') === 'true' ? pages.flat().length : undefined
      return json(200, { items: pages[i], next_cursor: i + 1 < pages.length ? String(i + 1) : null, total })
    }
    if (p === '/v1/equipment/e-1/history') {
      if (down) throw new TypeError('fetch failed')
      return json(200, { items: [], next_cursor: null, active_warranties: routes.warranties ?? [] })
    }
    if (p === '/v1/customers/c-1/history') {
      seen.push(url)
      if (down) throw new TypeError('fetch failed')
      return json(200, { items: [apiOrder({ branch_id: 'b-2', status: 'delivered' })], next_cursor: 'n2' })
    }
    if (down) throw new TypeError('fetch failed')
    if (p === '/v1/customers/c-1') return json(200, customer)
    if (p === '/v1/equipment/e-1') return json(200, equipment)
    if (p === '/v1/equipment-types') {
      return json(200, {
        items: [{ id: 't-imp', name: 'Impressora', active: true, fields: [], checklist: [] }]
      })
    }
    if (p === '/v1/users') {
      if (routes.usersForbidden) return problem(403, 'forbidden', 'Só o dono vê a equipe.')
      return json(200, {
        items: [
          {
            id: 'u-tec',
            name: 'Luciano',
            status: 'active',
            grants: [{ branch_id: server.BRANCH.id, role: 'technician' }]
          },
          { id: 'u-dono', name: 'Dona Rita', status: 'active', grants: [{ branch_id: null, role: 'owner' }] },
          {
            id: 'u-out',
            name: 'Outra Filial',
            status: 'active',
            grants: [{ branch_id: 'b-2', role: 'technician' }]
          },
          {
            id: 'u-off',
            name: 'Desligado',
            status: 'disabled',
            grants: [{ branch_id: server.BRANCH.id, role: 'technician' }]
          }
        ]
      })
    }
    if (p === '/v1/customers' || p === '/v1/equipment') return json(200, { items: [] })
    return server.fetch(req)
  }
  const client = createApiClient('http://api.test', wrapped)
  const vault = tempVault()
  const sessions = new SessionManager({ client, vault })
  const auth = new AuthService({ client, vault, sessions, platform: 'linux' })
  await auth.login({ email: 'u-ana@loja.test', password: 'senha-certa' })
  await auth.registerDevice({ branchId: server.BRANCH.id, name: 'Balcão 1' })
  const registry = new RegistryService(client, sessions)
  let changed = 0
  const orders = new OrdersService({
    client,
    numbering: new Numbering({ client, sessions, vault }),
    registry,
    sessions,
    vault,
    onChanged: () => {
      changed += 1
    }
  })
  return {
    orders,
    seen,
    hits,
    posts,
    changed: () => changed,
    branchId: server.BRANCH.id,
    auth,
    offline: () => {
      down = true
      server.offline()
    }
  }
}

describe('OrdersService.list (fila na API)', () => {
  it('traz só as OS abertas da filial e completa cliente, equipamento e técnico', async () => {
    const s = await setup({
      pages: [
        [
          apiOrder({
            status: 'awaiting_part',
            technician_id: 'u-tec',
            expected_delivery_at: '2026-11-30T12:00:00Z',
            amount_due_cents: 15000
          })
        ]
      ]
    })
    const r = await s.orders.list(s.branchId)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data).toHaveLength(1)
    expect(r.data[0]).toMatchObject({
      id: 'o-1',
      number: 'MAT-031578',
      provisional: false,
      status: 'aguardando-peca',
      customer: { id: 'c-1', name: 'Maria Exemplo', phone: '(19) 99999-0001' },
      equipment: { id: 'e-1', label: 'Impressora · HP 1102', serialNumber: 'SN-A' },
      technician: { id: 'u-tec', name: 'Luciano' },
      dueAt: '2026-11-30T12:00:00Z',
      totalCents: 15000,
      accessories: 'cabo USB',
      createdAt: T0
    })
    expect(s.seen[0]!.searchParams.getAll('status')).toEqual([
      'received',
      'diagnosing',
      'awaiting_approval',
      'approved',
      'in_progress',
      'awaiting_part',
      'testing',
      'ready',
      'awaiting_pickup'
    ])
  })

  it('segue o cursor até a última página', async () => {
    const s = await setup({
      pages: [[apiOrder({ id: 'o-1' })], [apiOrder({ id: 'o-2', number: 'MAT-000002' })]]
    })
    const r = await s.orders.list(s.branchId)
    expect(r.ok && r.data.map((o) => o.id)).toEqual(['o-1', 'o-2'])
  })

  it('devolve o problem da API sem engolir', async () => {
    const s = await setup({ ordersProblem: problem(403, 'forbidden', 'Sem acesso a esta filial.') })
    const r = await s.orders.list(s.branchId)
    expect(r).toMatchObject({
      ok: false,
      problem: { code: 'forbidden', detail: 'Sem acesso a esta filial.' }
    })
  })

  it('sem rede, serve a última fila carregada', async () => {
    const s = await setup()
    const first = await s.orders.list(s.branchId)
    expect(first.ok).toBe(true)
    s.offline()
    expect(await s.orders.list(s.branchId)).toEqual(first)
  })

  it('sem rede e sem fila anterior, devolve o erro de rede', async () => {
    const s = await setup({ ordersDown: true })
    const r = await s.orders.list(s.branchId)
    expect(r).toMatchObject({ ok: false, problem: { code: 'network_error' } })
  })

  it('sem sessão, pede login', async () => {
    const s = await setup()
    await s.auth.logout()
    const r = await s.orders.list(s.branchId)
    expect(r).toMatchObject({ ok: false, problem: { code: 'session_expired' } })
  })
})

describe('OrdersService.history (tela "Todas as OS")', () => {
  const base = {
    q: '',
    status: 'todas' as const,
    receivedFrom: null,
    receivedTo: null,
    technicianId: null,
    unassigned: false,
    cursor: null
  }

  it('pede 100 por página, repassa filtros e devolve o total da primeira página', async () => {
    const s = await setup({
      pages: [
        [apiOrder({ status: 'delivered', delivered_at: '2026-11-25T15:00:00Z' })],
        [apiOrder({ id: 'o-2', number: 'MAT-000002', status: 'abandoned' })]
      ]
    })
    const r = await s.orders.history({
      ...base,
      branchId: s.branchId,
      q: '  maria ',
      status: 'entregues',
      receivedFrom: '2026-01-01T03:00:00.000Z',
      receivedTo: '2026-12-01T03:00:00.000Z',
      includeTotal: true
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data.total).toBe(2)
    expect(r.data.nextCursor).toBe('1')
    expect(r.data.items[0]).toMatchObject({
      status: 'entregue',
      closedAt: '2026-11-25T15:00:00Z',
      equipment: { label: 'Impressora · HP 1102' }
    })
    const url = s.seen[0]!
    expect(url.searchParams.get('limit')).toBe('100')
    expect(url.searchParams.get('q')).toBe('maria')
    expect(url.searchParams.getAll('status')).toEqual(['delivered'])
    expect(url.searchParams.get('received_from')).toBe('2026-01-01T03:00:00.000Z')
    expect(url.searchParams.get('received_to')).toBe('2026-12-01T03:00:00.000Z')
    expect(url.searchParams.get('include_total')).toBe('true')
  })

  it('nas páginas seguintes não conta de novo nem manda filtros vazios', async () => {
    const s = await setup({ pages: [[apiOrder()], [apiOrder({ id: 'o-2', number: 'MAT-000002' })]] })
    const r = await s.orders.history({ ...base, branchId: s.branchId, cursor: '1', includeTotal: false })
    expect(r.ok && r.data).toMatchObject({ total: null, nextCursor: null })
    const url = s.seen[0]!
    expect(url.searchParams.get('cursor')).toBe('1')
    for (const k of [
      'include_total',
      'q',
      'status',
      'received_from',
      'received_to',
      'technician_id',
      'unassigned'
    ]) {
      expect(url.searchParams.has(k), k).toBe(false)
    }
  })

  it('filtra por técnico ou pelas OS sem técnico', async () => {
    const s = await setup()
    await s.orders.history({ ...base, branchId: s.branchId, technicianId: 'u-tec', includeTotal: true })
    await s.orders.history({ ...base, branchId: s.branchId, unassigned: true, includeTotal: true })
    expect(s.seen[0]!.searchParams.get('technician_id')).toBe('u-tec')
    expect(s.seen[0]!.searchParams.has('unassigned')).toBe(false)
    expect(s.seen[1]!.searchParams.get('unassigned')).toBe('true')
    expect(s.seen[1]!.searchParams.has('technician_id')).toBe(false)
  })

  it('não busca o telefone de cada cliente: a tabela não mostra', async () => {
    const s = await setup()
    await s.orders.history({ ...base, branchId: s.branchId, includeTotal: true })
    expect(s.hits).not.toContain('/v1/customers/c-1')
    expect(s.hits).toContain('/v1/equipment/e-1')
  })

  it('sem conexão devolve o erro de rede (o histórico não fica em cache)', async () => {
    const s = await setup({ ordersDown: true })
    const r = await s.orders.history({ ...base, branchId: s.branchId, includeTotal: true })
    expect(!r.ok && r.problem.code).toBe('network_error')
  })
})

describe('OrdersService.technicians (filtro por técnico)', () => {
  it('lista, em ordem alfabética, quem está ativo e trabalha na filial (dono vale em todas)', async () => {
    const s = await setup()
    expect(await s.orders.technicians(s.branchId)).toEqual({
      ok: true,
      data: [
        { id: 'u-dono', name: 'Dona Rita' },
        { id: 'u-tec', name: 'Luciano' }
      ]
    })
  })

  it('quem não é dono não vê a equipe: lista vazia, não erro', async () => {
    const s = await setup({ usersForbidden: true })
    expect(await s.orders.technicians(s.branchId)).toEqual({ ok: true, data: [] })
  })
})

describe('OrdersService.search (busca na API)', () => {
  it('busca OS pelo termo na filial e acha a OS exata pelo número', async () => {
    const s = await setup({ pages: [[apiOrder({ status: 'delivered' })]] })
    const r = await s.orders.search('mat-031578', s.branchId)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(s.seen[0]!.searchParams.get('q')).toBe('mat-031578')
    expect(r.data.orders[0]).toMatchObject({ number: 'MAT-031578', status: 'entregue' })
    expect(r.data.exactOrder?.id).toBe('o-1')
    expect(r.data.unavailable).toEqual([])
  })

  it('sem rede para as OS, avisa em vez de falhar a busca toda', async () => {
    const s = await setup({ ordersDown: true })
    const r = await s.orders.search('maria', s.branchId)
    expect(r).toMatchObject({ ok: true, data: { orders: [], exactOrder: null } })
    expect(r.ok && r.data.unavailable).toContain('orders')
  })
})

describe('OrdersService.create (abertura na API, UC-01)', () => {
  it('abre a OS com o número do bloco do computador e devolve a OS da API', async () => {
    const s = await setup()
    const r = await s.orders.create(openInput())
    expect(r).toMatchObject({
      ok: true,
      data: { id: openInput().id, number: 'MAT-000001', equipment: { label: 'Impressora · HP 1102' } }
    })
    expect(s.posts).toHaveLength(1)
    expect(s.posts[0]).toMatchObject({
      path: '/v1/service-orders',
      branch: s.branchId,
      body: {
        id: openInput().id,
        reserved_sequence: 1,
        customer_id: 'c-1',
        equipment_id: 'e-1',
        reported_defect: 'Não puxa papel',
        entry_checklist: { liga: true, obs: 'risco na tampa' },
        accessories: 'cabo USB',
        device_password: '1234',
        expected_delivery_at: '2026-11-30T12:00:00Z',
        pre_authorized_cents: 5000
      }
    })
    expect(s.changed()).toBe(1)
  })

  it('reenviar a mesma OS usa o mesmo número (ADR-03)', async () => {
    const s = await setup({ openProblem: problem(500, 'internal', 'falhou') })
    await s.orders.create(openInput())
    await s.orders.create(openInput())
    expect(s.posts.map((p) => p.body.reserved_sequence)).toEqual([1, 1])
  })

  it('devolve o problem da API sem engolir', async () => {
    const s = await setup({ openProblem: problem(422, 'validation_failed', 'Checklist incompleto.') })
    const r = await s.orders.create(openInput())
    expect(r).toMatchObject({
      ok: false,
      problem: { code: 'validation_failed', detail: 'Checklist incompleto.' }
    })
    expect(s.changed()).toBe(0)
  })

  it('sem internet, avisa que não dá para abrir agora', async () => {
    const s = await setup()
    s.offline()
    const r = await s.orders.create(openInput())
    expect(r).toMatchObject({ ok: false, problem: { code: 'network_error' } })
    expect(s.posts).toHaveLength(0)
  })

  it('retorno de garantia abre pela OS original com os itens cobertos (RN-19)', async () => {
    const s = await setup({ warranties })
    const r = await s.orders.create(openInput({ warrantyReturn: true }))
    expect(r.ok).toBe(true)
    expect(s.posts[0]).toMatchObject({
      path: '/v1/service-orders/o-orig/warranty-return',
      body: { id: openInput().id, reserved_sequence: 1, covered_item_ids: ['i-1', 'i-2'] }
    })
  })
})

describe('OrdersService.warranty (aviso de garantia, UC-01 2b)', () => {
  it('mostra a garantia ativa mais longa do equipamento', async () => {
    const s = await setup({ warranties })
    expect(await s.orders.warranty('e-1', 'SN-A')).toEqual({
      ok: true,
      data: { orderId: 'o-orig', orderNumber: 'MAT-000050', until: '2027-02-10', itemIds: ['i-1', 'i-2'] }
    })
  })

  it('sem garantia ativa, não avisa', async () => {
    const s = await setup()
    expect(await s.orders.warranty('e-1', null)).toEqual({ ok: true, data: null })
  })
})

describe('OrdersService.customerHistory (ficha do cliente, RF-35)', () => {
  it('traz as OS do cliente de outras filiais, com equipamento e cursor, sem buscar telefone', async () => {
    const s = await setup()
    const r = await s.orders.customerHistory('c-1', 'n1')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data.nextCursor).toBe('n2')
    expect(r.data.items[0]).toMatchObject({
      branchId: 'b-2',
      status: 'entregue',
      equipment: { label: 'Impressora · HP 1102', serialNumber: 'SN-A' }
    })
    const url = s.seen.at(-1)!
    expect(url.searchParams.get('cursor')).toBe('n1')
    expect(url.searchParams.get('limit')).toBe('30')
    expect(s.hits).not.toContain('/v1/customers/c-1')
  })

  it('sem rede, devolve o erro de rede', async () => {
    const s = await setup()
    s.offline()
    const r = await s.orders.customerHistory('c-1', null)
    expect(r).toMatchObject({ ok: false, problem: { code: 'network_error' } })
  })
})
