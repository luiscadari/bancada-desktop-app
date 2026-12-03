import { LOCAL_PROBLEMS, type Problem } from '@shared/ipc-contract'
import type { NumberingStatus } from '@shared/domain'
import type { ApiClient } from './api/client'
import type { SessionManager } from './api/session'
import type { SecureStore } from './store/secure-store'
import type { StoredNumberBlock, VaultData } from './store/vault'

export const BLOCK_SIZE = 50
/** Abaixo disto, reserva o próximo bloco em segundo plano (enquanto há internet). */
export const LOW_WATER = 10

export type NextNumber = { ok: true; number: string; provisional: boolean } | { ok: false; problem: Problem }

export function formatOsNumber(prefix: string, n: number): string {
  return `${prefix}-${String(n).padStart(6, '0')}`
}

/**
 * Numeração da OS por blocos reservados para este computador (RN-04, ADR-03): o número sai
 * do bloco guardado no cofre, sem precisar do servidor. Sem bloco e sem internet, usa um
 * número provisório, marcado como tal, que o servidor troca ao sincronizar (UC-01, 7a).
 */
export class Numbering {
  private reserving: Promise<Problem | null> | null = null

  constructor(
    private readonly deps: { client: ApiClient; sessions: SessionManager; vault: SecureStore<VaultData> }
  ) {}

  async status(): Promise<NumberingStatus> {
    const v = await this.deps.vault.read()
    const blocks = v.device ? usable(v.numberBlocks, v.device.branchId) : []
    return {
      osPrefix: blocks[0]?.osPrefix ?? null,
      remaining: blocks.reduce((n, b) => n + (b.rangeEnd - b.next + 1), 0)
    }
  }

  async next(): Promise<NextNumber> {
    const v = await this.deps.vault.read()
    if (!v.device) return { ok: false, problem: { ...LOCAL_PROBLEMS.noDevice } }
    if (usable(v.numberBlocks, v.device.branchId).length === 0) {
      const problem = await this.reserve()
      if (problem && problem.code !== 'network_error') return { ok: false, problem }
    }

    let taken: string | null = null
    let provisional = false
    await this.deps.vault.update((d) => {
      const block = d.device ? usable(d.numberBlocks, d.device.branchId)[0] : undefined
      if (block) {
        taken = formatOsNumber(block.osPrefix, block.next)
        block.next += 1
      } else {
        d.provisionalSeq += 1
        provisional = true
        taken = `PROV-${d.deviceId.slice(-4).toUpperCase()}-${String(d.provisionalSeq).padStart(3, '0')}`
      }
      d.numberBlocks = d.numberBlocks.filter((b) => b.next <= b.rangeEnd)
    })

    if ((await this.status()).remaining < LOW_WATER) void this.reserve()
    return { ok: true, number: taken!, provisional }
  }

  /** Reserva um bloco na API. Uma reserva por vez. Devolve o problema, se houver. */
  reserve(): Promise<Problem | null> {
    if (!this.reserving) {
      this.reserving = this.doReserve().finally(() => {
        this.reserving = null
      })
    }
    return this.reserving
  }

  private async doReserve(): Promise<Problem | null> {
    const v = await this.deps.vault.read()
    if (!v.device) return { ...LOCAL_PROBLEMS.noDevice }
    const deviceId = v.deviceId
    const r = await this.deps.sessions.authed((headers) =>
      this.deps.client.POST('/v1/devices/{deviceId}/number-blocks', {
        params: { path: { deviceId } },
        body: { size: BLOCK_SIZE },
        headers
      })
    )
    if (!r.ok) return r.problem
    const b = r.data
    const block: StoredNumberBlock = {
      id: b.id,
      branchId: b.branch_id,
      osPrefix: b.os_prefix,
      rangeStart: b.range_start,
      rangeEnd: b.range_end,
      next: b.range_start
    }
    await this.deps.vault.update((d) => {
      if (!d.numberBlocks.some((x) => x.id === block.id)) d.numberBlocks.push(block)
    })
    return null
  }
}

function usable(blocks: StoredNumberBlock[], branchId: string): StoredNumberBlock[] {
  return blocks
    .filter((b) => b.branchId === branchId && b.next <= b.rangeEnd)
    .sort((a, b) => a.rangeStart - b.rangeStart)
}
