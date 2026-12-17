import { describe, expect, it } from 'vitest'
import { SessionManager } from './api/session'
import { AuthService } from './auth/auth-service'
import { CUSTOMER_PAGE_SIZE, RegistryService } from './registry'
import { fakeServer, json, problem, tempVault } from './test/fakes'
import { identityServer } from './test/identity-server'

const T0 = '2026-12-17T12:00:00Z'

function customer(over: Record<string, unknown> = {}) {
  return {
    id: 'c-1',
    type: 'company',
    name: 'Gráfica Central',
    document: '11222333000181',
    notes: null,
    legal_basis: 'contract',
    consents: { whatsapp: { granted: true, updated_at: T0 }, email: { granted: false, updated_at: null } },
    contacts: [],
    cost_centers: [],
    created_at: T0,
    updated_at: T0,
    version: 1,
    ...over
  }
}

const contact = {
  id: 'ct-1',
  customer_id: 'c-1',
  name: 'Paula',
  phone: '(19) 99999-0002',
  email: null,
  is_primary: false,
  is_requester: true,
  is_approver: true,
  approval_limit_cents: 50000
}

async function setup(routes: Parameters<typeof fakeServer>[0] = {}) {
  const server = identityServer({ routes })
  const vault = tempVault()
  const sessions = new SessionManager({ client: server.client, vault })
  const auth = new AuthService({ client: server.client, vault, sessions, platform: 'linux' })
  await auth.login({ email: 'u-ana@loja.test', password: 'senha-certa' })
  await auth.registerDevice({ branchId: server.BRANCH.id, name: 'Balcão 1' })
  return { registry: new RegistryService(server.client, sessions), server, auth }
}

/** Corpo da i-ésima chamada a `path`. */
const sentTo = (s: Awaited<ReturnType<typeof setup>>, path: string, i = 0) =>
  s.server.calls.filter((c) => c.path === path)[i]?.body

describe('RegistryService.listCustomers (tela Clientes)', () => {
  it('pede uma página de 50 com o termo e devolve o cursor seguinte', async () => {
    let url: URL | null = null
    const s = await setup({
      'GET /v1/customers': (req) => {
        url = new URL(req.url)
        return json(200, { items: [customer()], next_cursor: 'abc' })
      }
    })
    const r = await s.registry.listCustomers('  gráfica ', 'prev')
    expect(r).toEqual({ ok: true, data: { items: [customer()], nextCursor: 'abc' } })
    expect(url!.searchParams.get('q')).toBe('gráfica')
    expect(url!.searchParams.get('limit')).toBe(String(CUSTOMER_PAGE_SIZE))
    expect(url!.searchParams.get('cursor')).toBe('prev')
  })

  it('sem termo nem cursor, não manda parâmetros vazios; última página vem com cursor null', async () => {
    let url: URL | null = null
    const s = await setup({
      'GET /v1/customers': (req) => {
        url = new URL(req.url)
        return json(200, { items: [] })
      }
    })
    const r = await s.registry.listCustomers('', null)
    expect(r).toEqual({ ok: true, data: { items: [], nextCursor: null } })
    expect(url!.searchParams.has('q')).toBe(false)
    expect(url!.searchParams.has('cursor')).toBe(false)
  })

  it('sem rede, devolve o erro de rede', async () => {
    const s = await setup()
    s.server.offline()
    const r = await s.registry.listCustomers('', null)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.problem.code).toBe('network_error')
  })
})

describe('RegistryService: ficha do cliente', () => {
  it('edita o cliente com PATCH só dos campos enviados', async () => {
    const s = await setup({
      'PATCH /v1/customers/c-1': (_req, body) => json(200, customer(body as Record<string, unknown>))
    })
    const r = await s.registry.updateCustomer('c-1', { notes: '', consents: { email: true } })
    expect(r.ok).toBe(true)
    expect(sentTo(s, '/v1/customers/c-1')).toEqual({ notes: '', consents: { email: true } })
  })

  it('repassa o problem da API (ex.: técnico sem permissão)', async () => {
    const s = await setup({
      'PATCH /v1/customers/c-1': () => problem(403, 'forbidden', 'Seu papel não permite editar clientes.')
    })
    const r = await s.registry.updateCustomer('c-1', { name: 'X' })
    expect(r).toMatchObject({ ok: false, problem: { status: 403, code: 'forbidden' } })
  })

  it('cria contato com id UUIDv7 gerado no app, e mantém o id num reenvio', async () => {
    const s = await setup({
      'POST /v1/customers/c-1/contacts': (_req, body) => json(201, { ...contact, ...(body as object) })
    })
    const r = await s.registry.createContact('c-1', { name: 'Paula', is_approver: true })
    expect(r.ok).toBe(true)
    const sent = sentTo(s, '/v1/customers/c-1/contacts') as { id: string }
    expect(sent.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/)
    await s.registry.createContact('c-1', { id: sent.id, name: 'Paula' })
    expect((sentTo(s, '/v1/customers/c-1/contacts', 1) as { id: string } | undefined)?.id).toBe(sent.id)
  })

  it('edita e remove contato (204 vira null)', async () => {
    const s = await setup({
      'PATCH /v1/customers/c-1/contacts/ct-1': () => json(200, { ...contact, approval_limit_cents: null }),
      'DELETE /v1/customers/c-1/contacts/ct-1': () => new Response(null, { status: 204 })
    })
    const u = await s.registry.updateContact('c-1', 'ct-1', { approval_limit_cents: -1 })
    expect(u).toMatchObject({ ok: true, data: { approval_limit_cents: null } })
    expect(await s.registry.deleteContact('c-1', 'ct-1')).toEqual({ ok: true, data: null })
  })

  it('cria e edita setor de cliente PJ', async () => {
    const cc = { id: 'cc-1', customer_id: 'c-1', name: 'Financeiro', code: 'FIN', active: true }
    const s = await setup({
      'POST /v1/customers/c-1/cost-centers': (_req, body) => json(201, { ...cc, ...(body as object) }),
      'PATCH /v1/customers/c-1/cost-centers/cc-1': () => json(200, { ...cc, active: false })
    })
    const c = await s.registry.createCostCenter('c-1', { name: 'Financeiro', code: 'FIN' })
    expect(c).toMatchObject({ ok: true, data: { name: 'Financeiro' } })
    expect((sentTo(s, '/v1/customers/c-1/cost-centers') as { id?: string } | undefined)?.id).toBeTruthy()
    const u = await s.registry.updateCostCenter('c-1', 'cc-1', { active: false })
    expect(u).toMatchObject({ ok: true, data: { active: false } })
  })

  it('edita equipamento', async () => {
    const s = await setup({
      'PATCH /v1/equipment/e-1': (_req, body) =>
        json(200, { id: 'e-1', customer_id: 'c-1', type_id: 't', attributes: {}, ...(body as object) })
    })
    const r = await s.registry.updateEquipment('e-1', { serial_number: 'SN-B' })
    expect(r).toMatchObject({ ok: true, data: { serial_number: 'SN-B' } })
  })

  it('sem sessão, pede login sem chamar a API', async () => {
    const s = await setup()
    await s.auth.logout()
    const before = s.server.calls.length
    const r = await s.registry.updateCustomer('c-1', { name: 'X' })
    expect(r).toMatchObject({ ok: false, problem: { code: 'session_expired' } })
    expect(s.server.calls.length).toBe(before)
  })
})
