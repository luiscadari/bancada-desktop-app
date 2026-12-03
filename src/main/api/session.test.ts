import { describe, expect, it } from 'vitest'
import { AuthService } from '../auth/auth-service'
import { identityServer } from '../test/identity-server'
import { tempVault } from '../test/fakes'
import { SessionManager } from './session'

async function signedIn() {
  const server = identityServer()
  const vault = tempVault()
  const clock = { t: Date.parse('2026-11-24T12:00:00Z') }
  const reports: boolean[] = []
  const sessions = new SessionManager({
    client: server.client,
    vault,
    now: () => clock.t,
    onNetwork: (ok) => reports.push(ok)
  })
  const auth = new AuthService({
    client: server.client,
    vault,
    sessions,
    platform: 'linux',
    now: () => clock.t
  })
  await auth.login({ email: 'u-ana@loja.test', password: 'senha-certa' })
  await auth.registerDevice({ branchId: server.BRANCH.id, name: 'Balcão 1' })
  const getMe = () => sessions.authed((headers) => server.client.GET('/v1/me', { headers }))
  return { server, vault, sessions, clock, reports, getMe }
}

const refreshCalls = (s: { server: { calls: { path: string }[] } }) =>
  s.server.calls.filter((c) => c.path === '/v1/auth/refresh').length

describe('SessionManager', () => {
  it('usa o access token enquanto ele vale', async () => {
    const s = await signedIn()
    expect((await s.getMe()).ok).toBe(true)
    expect(refreshCalls(s)).toBe(0)
  })

  it('renova uma vez só quando várias chamadas encontram o token vencido', async () => {
    const s = await signedIn()
    s.clock.t += 16 * 60 * 1000
    s.server.state.refreshDelayMs = 20
    const results = await Promise.all([s.getMe(), s.getMe(), s.getMe()])
    expect(results.every((r) => r.ok)).toBe(true)
    expect(refreshCalls(s)).toBe(1)
    // O token novo foi gravado no cofre (o velho já foi usado e não serve mais).
    const stored = (await s.vault.read()).users[0]!.refreshToken!
    expect(s.server.refresh.get(stored)?.used).toBe(false)
  })

  it('repete a chamada uma vez depois de renovar quando a API responde 401', async () => {
    const s = await signedIn()
    s.server.state.expireAccess = true
    const r = await s.getMe()
    expect(r.ok).toBe(true)
    expect(refreshCalls(s)).toBe(1)
    expect(s.server.calls.filter((c) => c.path === '/v1/me').length).toBeGreaterThanOrEqual(2)
  })

  it('sem rede e com o token vencido, passa para o modo offline', async () => {
    const s = await signedIn()
    s.clock.t += 16 * 60 * 1000
    s.server.offline()
    const r = await s.getMe()
    expect(r).toMatchObject({ ok: false, problem: { code: 'network_error' } })
    expect(s.sessions.current?.mode).toBe('offline')
    expect(s.reports.at(-1)).toBe(false)
  })

  it('refresh recusado encerra a sessão e apaga o token do cofre', async () => {
    const s = await signedIn()
    const token = (await s.vault.read()).users[0]!.refreshToken!
    s.server.refresh.get(token)!.revoked = true
    s.clock.t += 16 * 60 * 1000
    const r = await s.getMe()
    expect(r).toMatchObject({ ok: false, problem: { code: 'session_expired' } })
    expect(s.sessions.current).toBeNull()
    expect((await s.vault.read()).users[0]!.refreshToken).toBeNull()
  })
})
