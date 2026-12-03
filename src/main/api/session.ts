import { LOCAL_PROBLEMS, type Problem, type Result } from '@shared/ipc-contract'
import { uuidv7 } from '@shared/ids'
import { withinOfflineWindow } from '../auth/offline'
import type { SecureStore } from '../store/secure-store'
import type { ApiMe, StoredUser, VaultData } from '../store/vault'
import { AuthError, NetworkError, networkProblem, run, type ApiClient, type ApiSession } from './client'

export interface ActiveSession {
  userId: string
  /** null no modo offline. */
  accessToken: string | null
  accessExpiresAt: number
  mode: 'online' | 'offline'
}

export interface SessionDeps {
  client: ApiClient
  vault: SecureStore<VaultData>
  now?: () => number
  /** Resultado de cada contato com o servidor, para o indicador de conexão. */
  onNetwork?: (reachable: boolean) => void
}

type Headers = Record<string, string>
interface FetchLike<T> {
  data?: T
  error?: unknown
  response: Response
}

/** Renova o access token este tanto antes de expirar. */
const EXPIRY_MARGIN_MS = 30_000

/** Códigos da API que encerram a sessão neste computador. */
const SESSION_ENDING = new Set(['invalid_refresh_token', 'user_disabled', 'device_revoked'])

/**
 * Guarda a sessão ativa (só em memória) e fala com a API em nome dela. O refresh token
 * rotaciona a cada uso e a API revoga a família inteira se um token velho reaparecer, então
 * o refresh é "single-flight" por usuário e o token novo é gravado antes de ser usado.
 */
export class SessionManager {
  private active: ActiveSession | null = null
  private inflight = new Map<string, Promise<ApiSession>>()
  private listeners = new Set<(s: ActiveSession | null) => void>()
  private readonly now: () => number

  constructor(private readonly deps: SessionDeps) {
    this.now = deps.now ?? Date.now
  }

  get current(): ActiveSession | null {
    return this.active
  }

  onChange(fn: (s: ActiveSession | null) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private set(next: ActiveSession | null): void {
    this.active = next
    for (const fn of this.listeners) fn(next)
  }

  /** Troca o refresh token do usuário por uma sessão nova. Lança NetworkError ou AuthError. */
  refreshUser(userId: string): Promise<ApiSession> {
    const existing = this.inflight.get(userId)
    if (existing) return existing
    const p = this.doRefresh(userId).finally(() => this.inflight.delete(userId))
    this.inflight.set(userId, p)
    return p
  }

  private async doRefresh(userId: string): Promise<ApiSession> {
    const user = (await this.deps.vault.read()).users.find((u) => u.id === userId)
    if (!user?.refreshToken) throw new AuthError({ ...LOCAL_PROBLEMS.sessionExpired })
    const refreshToken = user.refreshToken
    const r = await this.reach(() =>
      this.deps.client.POST('/v1/auth/refresh', { body: { refresh_token: refreshToken } })
    )
    if (!r.ok) {
      await this.endSessionByServer(userId, r.problem)
      throw new AuthError(
        r.problem.code === 'invalid_refresh_token' ? { ...LOCAL_PROBLEMS.sessionExpired } : r.problem
      )
    }
    const s = r.data
    await this.deps.vault.update((v) => {
      const u = v.users.find((x) => x.id === userId)
      if (!u) return
      u.refreshToken = s.refresh_token
      u.refreshExpiresAt = s.refresh_expires_at
      u.lastOnlineAt = new Date(this.now()).toISOString()
      u.name = s.user.name
      u.email = s.user.email
      u.me = { ...u.me, user: s.user, account: s.account }
    })
    if (this.active?.userId === userId) {
      this.set({ ...this.active, ...this.tokenOf(s), mode: 'online' })
    }
    return s
  }

  /**
   * Depois de login ou refresh: busca /v1/me, grava o usuário no cofre e o torna ativo.
   */
  async adopt(s: ApiSession): Promise<StoredUser> {
    const me = await this.fetchMe(s.access_token)
    const nowIso = new Date(this.now()).toISOString()
    let stored!: StoredUser
    await this.deps.vault.update((v) => {
      const prev = v.users.find((u) => u.id === s.user.id)
      stored = {
        id: s.user.id,
        name: s.user.name,
        email: s.user.email,
        refreshToken: s.refresh_token,
        refreshExpiresAt: s.refresh_expires_at,
        me,
        lastOnlineAt: nowIso,
        pin: prev?.pin ?? null
      }
      v.users = [stored, ...v.users.filter((u) => u.id !== s.user.id)]
      v.activeUserId = s.user.id
    })
    this.set({ userId: s.user.id, ...this.tokenOf(s), mode: 'online' })
    return stored
  }

  async fetchMe(accessToken: string): Promise<ApiMe> {
    const r = await this.reach(() =>
      this.deps.client.GET('/v1/me', { headers: { Authorization: `Bearer ${accessToken}` } })
    )
    if (!r.ok) throw new AuthError(r.problem)
    return r.data
  }

  /** Abre a sessão com o /me em cache, sem servidor (ADR-07). Falso se passou da janela. */
  async goOffline(userId: string): Promise<boolean> {
    const v = await this.deps.vault.read()
    const user = v.users.find((u) => u.id === userId)
    if (!user || !withinOfflineWindow(user.lastOnlineAt, this.now())) return false
    await this.deps.vault.update((d) => {
      d.activeUserId = userId
    })
    this.set({ userId, accessToken: null, accessExpiresAt: 0, mode: 'offline' })
    return true
  }

  /** No modo offline, tenta voltar a falar com o servidor. Não lança. */
  async tryGoOnline(): Promise<void> {
    const a = this.active
    if (!a || a.mode !== 'offline') return
    try {
      await this.refreshUser(a.userId)
    } catch (e) {
      if (e instanceof AuthError) this.clear()
    }
  }

  clear(): void {
    if (this.active) this.set(null)
  }

  /**
   * Chamada autenticada. Renova o token quando falta pouco para expirar e repete uma vez se a
   * API responder 401. Sem rede, devolve o problema `network_error` (e, se o token já venceu,
   * passa a sessão para o modo offline).
   */
  async authed<T>(
    call: (headers: Headers) => Promise<FetchLike<T>>,
    opts: { branchId?: string } = {}
  ): Promise<Result<T>> {
    const a = this.active
    if (!a) return { ok: false, problem: { ...LOCAL_PROBLEMS.sessionExpired } }
    const headers = (token: string): Headers => ({
      Authorization: `Bearer ${token}`,
      ...(opts.branchId ? { 'X-Branch-ID': opts.branchId } : {})
    })
    try {
      let token = await this.accessToken(a)
      let r = await this.reach(() => call(headers(token)))
      if (!r.ok && r.problem.status === 401) {
        token = (await this.refreshUser(a.userId)).access_token
        r = await this.reach(() => call(headers(token)))
      }
      return r
    } catch (e) {
      if (e instanceof NetworkError) {
        if (this.active?.mode === 'online' && this.active.accessExpiresAt <= this.now()) {
          await this.goOffline(this.active.userId)
        }
        return { ok: false, problem: networkProblem() }
      }
      if (e instanceof AuthError) {
        if (SESSION_ENDING.has(e.problem.code) || e.problem.code === 'session_expired') this.clear()
        return { ok: false, problem: e.problem }
      }
      throw e
    }
  }

  private async accessToken(a: ActiveSession): Promise<string> {
    if (a.mode === 'online' && a.accessToken && a.accessExpiresAt - EXPIRY_MARGIN_MS > this.now()) {
      return a.accessToken
    }
    return (await this.refreshUser(a.userId)).access_token
  }

  private tokenOf(s: ApiSession): Pick<ActiveSession, 'accessToken' | 'accessExpiresAt'> {
    return { accessToken: s.access_token, accessExpiresAt: this.now() + s.expires_in * 1000 }
  }

  /** `run` + aviso ao indicador de conexão. */
  private async reach<T>(call: () => Promise<FetchLike<T>>): Promise<Result<T>> {
    try {
      const r = await run(call)
      this.deps.onNetwork?.(true)
      return r
    } catch (e) {
      if (e instanceof NetworkError) this.deps.onNetwork?.(false)
      throw e
    }
  }

  /** O servidor recusou o refresh: o token morreu; se o computador foi revogado, tudo morreu. */
  private async endSessionByServer(userId: string, problem: Problem): Promise<void> {
    if (!SESSION_ENDING.has(problem.code)) return
    await this.deps.vault.update((v) => {
      if (problem.code === 'device_revoked') {
        // O id revogado não pode ser registrado de novo: o próximo login registra outro.
        v.deviceId = uuidv7(this.now())
        v.device = null
        v.numberBlocks = []
        v.activeUserId = null
        for (const u of v.users) u.refreshToken = null
        return
      }
      const u = v.users.find((x) => x.id === userId)
      if (u) u.refreshToken = null
      if (v.activeUserId === userId) v.activeUserId = null
    })
    if (this.active?.userId === userId || problem.code === 'device_revoked') this.set(null)
  }
}
