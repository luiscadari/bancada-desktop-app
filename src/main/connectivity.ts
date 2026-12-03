import type { ConnectivityState } from '@shared/ipc-contract'
import type { FetchFn } from './api/client'

export interface ConnectivityDeps {
  baseUrl: string
  fetch: FetchFn
  /** O SO diz que não há rede nenhuma (Electron `net.isOnline()`). */
  osOnline?: () => boolean
  intervalMs?: number
  now?: () => number
}

/**
 * Sabe se o servidor está ao alcance: ping em /healthz a cada 30 s e, entre um ping e
 * outro, o resultado de cada chamada real da API (`report`). Alimenta o SyncIndicator e
 * tira a sessão do modo offline quando a conexão volta.
 */
export class ConnectivityMonitor {
  private state: ConnectivityState
  private timer: ReturnType<typeof setInterval> | null = null
  private listeners = new Set<(s: ConnectivityState) => void>()
  private readonly now: () => number

  constructor(private readonly deps: ConnectivityDeps) {
    this.now = deps.now ?? Date.now
    this.state = { online: true, checkedAt: new Date(this.now()).toISOString() }
  }

  get current(): ConnectivityState {
    return this.state
  }

  onChange(fn: (s: ConnectivityState) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  start(): void {
    if (this.timer) return
    void this.check()
    this.timer = setInterval(() => void this.check(), this.deps.intervalMs ?? 30_000)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  report(reachable: boolean): void {
    const changed = reachable !== this.state.online
    this.state = { online: reachable, checkedAt: new Date(this.now()).toISOString() }
    if (changed) for (const fn of this.listeners) fn(this.state)
  }

  async check(): Promise<boolean> {
    if (this.deps.osOnline && !this.deps.osOnline()) {
      this.report(false)
      return false
    }
    let ok: boolean
    try {
      const res = await this.deps.fetch(
        new Request(`${this.deps.baseUrl}/healthz`, { signal: AbortSignal.timeout(5_000) })
      )
      ok = res.ok
    } catch {
      ok = false
    }
    this.report(ok)
    return ok
  }
}
