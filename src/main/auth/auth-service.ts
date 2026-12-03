import { uuidv7 } from '@shared/ids'
import {
  LOCAL_PROBLEMS,
  pinWrong,
  type BootState,
  type BranchView,
  type LoginOutcome,
  type Problem,
  type RememberedUserView,
  type Result,
  type SessionView
} from '@shared/ipc-contract'
import { AuthError, NetworkError, run, type ApiClient, type ApiSession } from '../api/client'
import type { SessionManager } from '../api/session'
import type { SecureStore } from '../store/secure-store'
import type { ApiMe, VaultData } from '../store/vault'
import type { DevicePlatform } from './device'
import { hashPin, MAX_PIN_FAILURES, PIN_RE, verifyPin } from './pin'

export interface AuthDeps {
  client: ApiClient
  vault: SecureStore<VaultData>
  sessions: SessionManager
  platform: DevicePlatform
  now?: () => number
}

/** Login sem dispositivo, aguardando a escolha de filial (só em memória, por 10 minutos). */
interface PendingLogin {
  email: string
  password: string
  session: ApiSession
  expiresAt: number
}

const PENDING_TTL_MS = 10 * 60 * 1000

const fail = (problem: Problem): { ok: false; problem: Problem } => ({ ok: false, problem })

/**
 * Fluxos de entrada no app (ADR-07): login com senha, registro do computador na primeira
 * vez, PIN local para troca rápida e sessão offline de até 7 dias.
 */
export class AuthService {
  private pending: PendingLogin | null = null
  private readonly now: () => number

  constructor(private readonly deps: AuthDeps) {
    this.now = deps.now ?? Date.now
  }

  /** Ao abrir o app: retoma o usuário que estava ativo (online ou, sem rede, offline). */
  async bootstrap(): Promise<BootState> {
    const v = await this.deps.vault.read()
    const active = v.activeUserId ? v.users.find((u) => u.id === v.activeUserId) : undefined
    if (active && !this.deps.sessions.current) {
      try {
        await this.resume(active.id)
      } catch {
        await this.deps.vault.update((d) => {
          d.activeUserId = null
        })
      }
    }
    return this.state()
  }

  async login(input: { email: string; password: string }): Promise<Result<LoginOutcome>> {
    const email = input.email.trim()
    const v = await this.deps.vault.read()
    try {
      if (v.device) {
        const r = await run(() =>
          this.deps.client.POST('/v1/auth/login', {
            body: {
              email,
              password: input.password,
              device: {
                id: v.deviceId,
                branch_id: v.device!.branchId,
                name: v.device!.name,
                platform: v.device!.platform
              }
            }
          })
        )
        if (!r.ok) {
          if (r.problem.code === 'device_revoked') await this.resetDevice()
          return fail(r.problem)
        }
        await this.deps.sessions.adopt(r.data)
        return { ok: true, data: { kind: 'signed-in', session: (await this.view())! } }
      }

      // Primeira vez neste computador: entra sem dispositivo só para listar as filiais.
      const r = await run(() =>
        this.deps.client.POST('/v1/auth/login', { body: { email, password: input.password } })
      )
      if (!r.ok) return fail(r.problem)
      const me = await this.deps.sessions.fetchMe(r.data.access_token)
      await this.dropPending()
      this.pending = {
        email,
        password: input.password,
        session: r.data,
        expiresAt: this.now() + PENDING_TTL_MS
      }
      return {
        ok: true,
        data: { kind: 'needs-device', userName: me.user.name, branches: me.branches.map(branchView) }
      }
    } catch (e) {
      return fail(this.problemOf(e, LOCAL_PROBLEMS.offlineLogin))
    }
  }

  /** Segundo passo do primeiro login: registra o computador na filial escolhida. */
  async registerDevice(input: { branchId: string; name: string }): Promise<Result<SessionView>> {
    const p = this.pending
    if (!p || p.expiresAt < this.now()) {
      await this.dropPending()
      return fail({ ...LOCAL_PROBLEMS.noPendingLogin })
    }
    const name = input.name.trim()
    try {
      let v = await this.deps.vault.read()
      const attempt = (deviceId: string) =>
        run(() =>
          this.deps.client.POST('/v1/auth/login', {
            body: {
              email: p.email,
              password: p.password,
              device: { id: deviceId, branch_id: input.branchId, name, platform: this.deps.platform }
            }
          })
        )
      let r = await attempt(v.deviceId)
      if (!r.ok && (r.problem.code === 'device_id_taken' || r.problem.code === 'device_revoked')) {
        await this.resetDevice()
        v = await this.deps.vault.read()
        r = await attempt(v.deviceId)
      }
      if (!r.ok) return fail(r.problem)
      await this.deps.vault.update((d) => {
        d.device = { branchId: input.branchId, name, platform: this.deps.platform }
      })
      await this.dropPending()
      await this.deps.sessions.adopt(r.data)
      return { ok: true, data: (await this.view())! }
    } catch (e) {
      return fail(this.problemOf(e, LOCAL_PROBLEMS.network))
    }
  }

  async cancelDeviceSetup(): Promise<void> {
    await this.dropPending()
  }

  /** Troca rápida: confere o PIN localmente e abre a sessão do usuário. */
  async unlock(input: { userId: string; pin: string }): Promise<Result<SessionView>> {
    const v = await this.deps.vault.read()
    const user = v.users.find((u) => u.id === input.userId)
    if (!user?.pin) return fail({ ...LOCAL_PROBLEMS.sessionExpired })
    if (!(await verifyPin(input.pin, user.pin))) {
      const failures = user.pin.failures + 1
      await this.deps.vault.update((d) => {
        const u = d.users.find((x) => x.id === user.id)
        if (!u?.pin) return
        if (failures >= MAX_PIN_FAILURES) u.pin = null
        else u.pin.failures = failures
      })
      return fail(
        failures >= MAX_PIN_FAILURES ? { ...LOCAL_PROBLEMS.pinLocked } : pinWrong(MAX_PIN_FAILURES - failures)
      )
    }
    if (user.pin.failures > 0) {
      await this.deps.vault.update((d) => {
        const u = d.users.find((x) => x.id === user.id)
        if (u?.pin) u.pin.failures = 0
      })
    }
    try {
      this.deps.sessions.clear()
      await this.resume(user.id)
      return { ok: true, data: (await this.view())! }
    } catch (e) {
      return fail(this.problemOf(e, LOCAL_PROBLEMS.offlineExpired))
    }
  }

  async setPin(input: { pin: string }): Promise<Result<SessionView>> {
    const active = this.deps.sessions.current
    if (!active) return fail({ ...LOCAL_PROBLEMS.sessionExpired })
    if (!PIN_RE.test(input.pin)) return fail({ ...LOCAL_PROBLEMS.pinFormat })
    if (!this.deps.vault.persistent) return fail({ ...LOCAL_PROBLEMS.noVault })
    const pin = await hashPin(input.pin)
    await this.deps.vault.update((d) => {
      const u = d.users.find((x) => x.id === active.userId)
      if (u) u.pin = pin
    })
    return { ok: true, data: (await this.view())! }
  }

  /** "Trocar usuário": fecha a sessão em memória; o refresh token continua no cofre para o PIN. */
  async lock(): Promise<BootState> {
    await this.deps.vault.update((d) => {
      d.activeUserId = null
    })
    this.deps.sessions.clear()
    return this.state()
  }

  /** "Sair": encerra a sessão no servidor e esquece o usuário neste computador. */
  async logout(): Promise<BootState> {
    const active = this.deps.sessions.current
    if (active) return this.forgetUser({ userId: active.userId })
    return this.state()
  }

  async forgetUser(input: { userId: string }): Promise<BootState> {
    const v = await this.deps.vault.read()
    const token = v.users.find((u) => u.id === input.userId)?.refreshToken
    if (this.deps.sessions.current?.userId === input.userId) this.deps.sessions.clear()
    await this.deps.vault.update((d) => {
      d.users = d.users.filter((u) => u.id !== input.userId)
      if (d.activeUserId === input.userId) d.activeUserId = null
    })
    if (token) await this.revoke(token)
    return this.state()
  }

  async state(): Promise<BootState> {
    const v = await this.deps.vault.read()
    return {
      session: await this.view(),
      users: v.users.map(rememberedView),
      deviceRegistered: v.device !== null
    }
  }

  /** Visão da sessão ativa para o renderer (sem tokens). */
  async view(): Promise<SessionView | null> {
    const a = this.deps.sessions.current
    if (!a) return null
    const v = await this.deps.vault.read()
    const u = v.users.find((x) => x.id === a.userId)
    if (!u) return null
    return sessionView(u.me, {
      device: v.device ? { id: v.deviceId, name: v.device.name, branchId: v.device.branchId } : null,
      mode: a.mode,
      lastOnlineAt: u.lastOnlineAt,
      hasPin: u.pin !== null,
      canStoreSecrets: this.deps.vault.persistent
    })
  }

  /** Refresh do usuário; sem rede e dentro de 7 dias, abre offline. Lança AuthError/NetworkError. */
  private async resume(userId: string): Promise<void> {
    try {
      const s = await this.deps.sessions.refreshUser(userId)
      await this.deps.sessions.adopt(s)
    } catch (e) {
      if (!(e instanceof NetworkError)) throw e
      if (!(await this.deps.sessions.goOffline(userId))) {
        throw new AuthError({ ...LOCAL_PROBLEMS.offlineExpired })
      }
    }
  }

  private async resetDevice(): Promise<void> {
    await this.deps.vault.update((d) => {
      d.deviceId = uuidv7(this.now())
      d.device = null
      d.numberBlocks = []
    })
  }

  /** Descarta o login provisório sem dispositivo (e revoga a sessão dele no servidor). */
  private async dropPending(): Promise<void> {
    const p = this.pending
    this.pending = null
    if (p) await this.revoke(p.session.refresh_token)
  }

  private async revoke(refreshToken: string): Promise<void> {
    try {
      await this.deps.client.POST('/v1/auth/logout', { body: { refresh_token: refreshToken } })
    } catch {
      // Sem rede: o token expira sozinho; o servidor pode revogar o computador se preciso.
    }
  }

  private problemOf(e: unknown, onNetwork: Problem): Problem {
    if (e instanceof NetworkError) return { ...onNetwork }
    if (e instanceof AuthError) return e.problem
    console.error('[auth]', e)
    return { ...LOCAL_PROBLEMS.unexpected }
  }
}

export function branchView(b: ApiMe['branches'][number]): BranchView {
  return {
    id: b.id,
    name: b.name,
    osPrefix: b.os_prefix,
    timezone: b.timezone,
    technicianCanOpen: b.settings?.technician_can_open_and_deliver ?? false
  }
}

function rememberedView(u: VaultData['users'][number]): RememberedUserView {
  return { id: u.id, name: u.name, email: u.email, hasPin: u.pin !== null && u.refreshToken !== null }
}

export function sessionView(
  me: ApiMe,
  extra: Pick<SessionView, 'device' | 'mode' | 'lastOnlineAt' | 'hasPin' | 'canStoreSecrets'>
): SessionView {
  return {
    user: { id: me.user.id, name: me.user.name, email: me.user.email, grants: me.user.grants },
    account: {
      id: me.account.id,
      tradeName: me.account.trade_name,
      status: me.account.status,
      trialEndsAt: me.account.trial_ends_at ?? null
    },
    branches: me.branches.map(branchView),
    ...extra
  }
}
