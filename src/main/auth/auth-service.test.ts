import { describe, expect, it } from 'vitest'
import { SessionManager } from '../api/session'
import { identityServer } from '../test/identity-server'
import { tempVault, user } from '../test/fakes'
import { AuthService } from './auth-service'

const DAY = 24 * 60 * 60 * 1000

function setup(
  opts: { users?: NonNullable<Parameters<typeof identityServer>[0]>['users']; vaultAvailable?: boolean } = {}
) {
  const server = identityServer({ users: opts.users })
  const vault = tempVault(opts.vaultAvailable ?? true)
  const clock = { t: Date.parse('2026-11-24T12:00:00Z') }
  const now = () => clock.t
  const sessions = new SessionManager({ client: server.client, vault, now })
  const auth = new AuthService({ client: server.client, vault, sessions, platform: 'linux', now })
  return { server, vault, sessions, auth, clock }
}

async function firstLogin(s: ReturnType<typeof setup>, email = 'u-ana@loja.test', password = 'senha-certa') {
  const r = await s.auth.login({ email, password })
  if (!r.ok || r.data.kind !== 'needs-device') throw new Error('esperava registro do dispositivo')
  const reg = await s.auth.registerDevice({ branchId: s.server.BRANCH.id, name: 'Balcão 1' })
  if (!reg.ok) throw new Error(reg.problem.detail)
  return reg.data
}

describe('primeiro login', () => {
  it('entra sem dispositivo, lista as filiais e registra o computador na escolhida', async () => {
    const s = setup()
    const r = await s.auth.login({ email: 'u-ana@loja.test', password: 'senha-certa' })
    expect(r).toMatchObject({ ok: true, data: { kind: 'needs-device', userName: 'Ana Souza' } })
    if (!r.ok || r.data.kind !== 'needs-device') return
    expect(r.data.branches).toEqual([
      {
        id: s.server.BRANCH.id,
        name: 'Matriz',
        osPrefix: 'MAT',
        timezone: 'America/Sao_Paulo',
        technicianCanOpen: false
      }
    ])
    expect(s.sessions.current).toBeNull()

    const reg = await s.auth.registerDevice({ branchId: s.server.BRANCH.id, name: ' Balcão 1 ' })
    expect(reg.ok).toBe(true)
    if (!reg.ok) return
    expect(reg.data.device).toMatchObject({ name: 'Balcão 1', branchId: s.server.BRANCH.id })
    expect(reg.data.mode).toBe('online')

    const v = await s.vault.read()
    expect(s.server.devices.get(v.deviceId)).toMatchObject({ name: 'Balcão 1' })
    // A sessão provisória, sem dispositivo, foi revogada no servidor.
    const logouts = s.server.calls.filter((c) => c.path === '/v1/auth/logout')
    expect(logouts).toHaveLength(1)
  })

  it('nos logins seguintes envia o dispositivo registrado', async () => {
    const s = setup()
    await firstLogin(s)
    await s.auth.lock()
    const r = await s.auth.login({ email: 'u-ana@loja.test', password: 'senha-certa' })
    expect(r).toMatchObject({ ok: true, data: { kind: 'signed-in' } })
    const last = s.server.calls.filter((c) => c.path === '/v1/auth/login').at(-1)!
    expect((last.body as { device: { name: string } }).device.name).toBe('Balcão 1')
  })

  it('mostra o erro da API em pt-BR quando a senha está errada', async () => {
    const s = setup()
    const r = await s.auth.login({ email: 'u-ana@loja.test', password: 'errada' })
    expect(r).toEqual({
      ok: false,
      problem: { status: 401, code: 'invalid_credentials', detail: 'E-mail ou senha incorretos.' }
    })
  })

  it('sem rede, orienta a usar o PIN', async () => {
    const s = setup()
    s.server.offline()
    const r = await s.auth.login({ email: 'u-ana@loja.test', password: 'senha-certa' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.problem.detail).toContain('PIN')
  })
})

describe('PIN e troca rápida', () => {
  it('troca de usuário com PIN e renova a sessão no servidor', async () => {
    const s = setup()
    await firstLogin(s)
    expect((await s.auth.setPin({ pin: '2580' })).ok).toBe(true)
    const locked = await s.auth.lock()
    expect(locked.session).toBeNull()
    expect(locked.users).toEqual([{ id: 'u-ana', name: 'Ana Souza', email: 'u-ana@loja.test', hasPin: true }])

    const r = await s.auth.unlock({ userId: 'u-ana', pin: '2580' })
    expect(r).toMatchObject({ ok: true, data: { mode: 'online', hasPin: true } })
  })

  it('bloqueia o PIN depois de 5 erros e exige a senha', async () => {
    const s = setup()
    await firstLogin(s)
    await s.auth.setPin({ pin: '2580' })
    await s.auth.lock()
    for (let i = 1; i <= 4; i++) {
      const r = await s.auth.unlock({ userId: 'u-ana', pin: '0000' })
      expect(r).toMatchObject({ ok: false, problem: { code: 'pin_invalid' } })
    }
    const fifth = await s.auth.unlock({ userId: 'u-ana', pin: '0000' })
    expect(fifth).toMatchObject({ ok: false, problem: { code: 'pin_locked' } })
    const right = await s.auth.unlock({ userId: 'u-ana', pin: '2580' })
    expect(right.ok).toBe(false)
    expect((await s.auth.state()).users[0]?.hasPin).toBe(false)
  })

  it('PIN certo zera a contagem de erros', async () => {
    const s = setup()
    await firstLogin(s)
    await s.auth.setPin({ pin: '2580' })
    await s.auth.lock()
    await s.auth.unlock({ userId: 'u-ana', pin: '0000' })
    await s.auth.unlock({ userId: 'u-ana', pin: '2580' })
    expect((await s.vault.read()).users[0]?.pin?.failures).toBe(0)
  })

  it('recusa PIN fora do formato e PIN sem cofre no sistema', async () => {
    const s = setup()
    await firstLogin(s)
    expect(await s.auth.setPin({ pin: '12' })).toMatchObject({ ok: false, problem: { code: 'pin_format' } })

    const noVault = setup({ vaultAvailable: false })
    await firstLogin(noVault)
    expect(await noVault.auth.setPin({ pin: '1234' })).toMatchObject({
      ok: false,
      problem: { code: 'vault_unavailable' }
    })
  })
})

describe('sessão offline (ADR-07)', () => {
  it('sem rede, entra com PIN usando o /me em cache por até 7 dias', async () => {
    const s = setup()
    await firstLogin(s)
    await s.auth.setPin({ pin: '2580' })
    await s.auth.lock()
    s.server.offline()
    s.clock.t += 6 * DAY
    const r = await s.auth.unlock({ userId: 'u-ana', pin: '2580' })
    expect(r).toMatchObject({ ok: true, data: { mode: 'offline', user: { name: 'Ana Souza' } } })
  })

  it('depois de 7 dias sem servidor, exige conexão e senha', async () => {
    const s = setup()
    await firstLogin(s)
    await s.auth.setPin({ pin: '2580' })
    await s.auth.lock()
    s.server.offline()
    s.clock.t += 8 * DAY
    const r = await s.auth.unlock({ userId: 'u-ana', pin: '2580' })
    expect(r).toMatchObject({ ok: false, problem: { code: 'offline_expired' } })
  })

  it('ao abrir o app, retoma o usuário ativo; sem rede, abre offline', async () => {
    const s = setup()
    await firstLogin(s)
    s.sessions.clear()
    const online = await s.auth.bootstrap()
    expect(online.session?.mode).toBe('online')

    s.sessions.clear()
    s.server.offline()
    const offline = await s.auth.bootstrap()
    expect(offline.session?.mode).toBe('offline')

    s.server.offline(false)
    await s.sessions.tryGoOnline()
    expect(s.sessions.current?.mode).toBe('online')
  })
})

describe('sair e esquecer', () => {
  it('"Sair" revoga a sessão no servidor e remove o usuário deste computador', async () => {
    const s = setup({
      users: [
        { u: user(), password: 'senha-certa' },
        { u: user('u-bia', 'Bia Lima'), password: 'outra-senha' }
      ]
    })
    await firstLogin(s)
    await s.auth.lock()
    await s.auth.login({ email: 'u-bia@loja.test', password: 'outra-senha' })
    const token = (await s.vault.read()).users.find((u) => u.id === 'u-bia')!.refreshToken!
    const after = await s.auth.logout()
    expect(after.session).toBeNull()
    expect(after.users.map((u) => u.name)).toEqual(['Ana Souza'])
    expect(s.server.refresh.get(token)?.revoked).toBe(true)
  })
})
