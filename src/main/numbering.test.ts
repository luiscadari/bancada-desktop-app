import { describe, expect, it } from 'vitest'
import { createApiClient } from './api/client'
import { SessionManager } from './api/session'
import { AuthService } from './auth/auth-service'
import { Numbering } from './numbering'
import { json, tempVault } from './test/fakes'
import { identityServer } from './test/identity-server'

async function setup(blockSize = 3) {
  let start = 1
  let reserves = 0
  let down = false
  const server = identityServer()
  // A rota tem parâmetro no caminho; o servidor falso casa caminhos exatos, então ela fica aqui.
  const fetch = server.fetch
  const wrapped: typeof fetch = async (req) => {
    const url = new URL(req.url)
    if (req.method === 'POST' && /^\/v1\/devices\/[^/]+\/number-blocks$/.test(url.pathname)) {
      if (down) throw new TypeError('fetch failed')
      reserves += 1
      const s = start
      start += blockSize
      return json(201, {
        id: `blk-${s}`,
        device_id: url.pathname.split('/')[3],
        branch_id: server.BRANCH.id,
        os_prefix: 'MAT',
        range_start: s,
        range_end: s + blockSize - 1,
        first_number: `MAT-${String(s).padStart(6, '0')}`,
        last_number: `MAT-${String(s + blockSize - 1).padStart(6, '0')}`
      })
    }
    return fetch(req)
  }
  const client = createApiClient('http://api.test', wrapped)
  const vault = tempVault()
  const sessions = new SessionManager({ client, vault })
  const auth = new AuthService({ client, vault, sessions, platform: 'linux' })
  await auth.login({ email: 'u-ana@loja.test', password: 'senha-certa' })
  await auth.registerDevice({ branchId: server.BRANCH.id, name: 'Balcão 1' })
  const numbering = new Numbering({ client, sessions, vault })
  return {
    numbering,
    vault,
    server,
    reserves: () => reserves,
    offline: () => {
      down = true
      server.offline()
    }
  }
}

describe('Numbering (RN-04)', () => {
  it('reserva um bloco e entrega os números em sequência, com o prefixo da filial', async () => {
    const s = await setup(50)
    const a = await s.numbering.next()
    const b = await s.numbering.next()
    expect(a).toEqual({ ok: true, number: 'MAT-000001', provisional: false })
    expect(b).toMatchObject({ number: 'MAT-000002' })
    expect(s.reserves()).toBe(1)
    expect(await s.numbering.status()).toEqual({ osPrefix: 'MAT', remaining: 48 })
  })

  it('reserva o próximo bloco antes de acabar e segue a sequência', async () => {
    const s = await setup(3)
    const numbers: string[] = []
    for (let i = 0; i < 5; i++) {
      const n = await s.numbering.next()
      if (n.ok) numbers.push(n.number)
    }
    expect(numbers).toEqual(['MAT-000001', 'MAT-000002', 'MAT-000003', 'MAT-000004', 'MAT-000005'])
    expect(new Set(numbers).size).toBe(5)
  })

  it('sem bloco e sem internet, usa número provisório marcado (UC-01, 7a)', async () => {
    const s = await setup()
    s.offline()
    const n = await s.numbering.next()
    expect(n).toMatchObject({ ok: true, provisional: true })
    if (n.ok) expect(n.number).toMatch(/^PROV-[0-9A-F]{4}-001$/)
  })

  it('offline, usa o que sobrou do bloco guardado no cofre', async () => {
    const s = await setup(50)
    await s.numbering.next()
    s.offline()
    expect(await s.numbering.next()).toEqual({ ok: true, number: 'MAT-000002', provisional: false })
  })
})
