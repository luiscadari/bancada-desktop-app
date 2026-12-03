import type { ServiceOrder } from '@shared/domain'
import { FINAL_STATUSES, statusTone } from '@shared/os-status'
import { daysSince } from '@renderer/lib/format'

/**
 * Filtros da fila: a pergunta do DS "com quem está a bola?" (tons), mais Atrasadas e
 * Prontas não retiradas (RF-38) e Minha bancada (RF-11).
 */
export const QUEUE_FILTERS = [
  { id: 'abertas', label: 'Em aberto' },
  { id: 'loja', label: 'Com a loja' },
  { id: 'cliente', label: 'Com o cliente' },
  { id: 'peca', label: 'Aguardando peça' },
  { id: 'prontas', label: 'Prontas' },
  { id: 'atrasadas', label: 'Atrasadas' },
  { id: 'minhas', label: 'Minha bancada' }
] as const

export type QueueFilter = (typeof QUEUE_FILTERS)[number]['id']

const READY = new Set(['pronta', 'aguardando-retirada'])

export function isOpen(o: ServiceOrder): boolean {
  return !FINAL_STATUSES.includes(o.status)
}

/** Atrasada: passou da previsão e ainda não ficou pronta. */
export function isLate(o: ServiceOrder, now: number): boolean {
  return isOpen(o) && !READY.has(o.status) && o.dueAt !== null && Date.parse(o.dueAt) < now
}

/** Dias desde que ficou pronta, se ainda não foi retirada. */
export function readyDays(o: ServiceOrder, now: number): number | null {
  return READY.has(o.status) && o.readyAt ? daysSince(o.readyAt, now) : null
}

export function matchesFilter(
  o: ServiceOrder,
  f: QueueFilter,
  ctx: { now: number; userId: string }
): boolean {
  if (!isOpen(o)) return false
  const tone = statusTone(o.status)
  switch (f) {
    case 'abertas':
      return true
    case 'loja':
      return tone === 'intake' || tone === 'progress'
    case 'cliente':
      return tone === 'waiting'
    case 'peca':
      return tone === 'blocked'
    case 'prontas':
      return READY.has(o.status)
    case 'atrasadas':
      return isLate(o, ctx.now)
    case 'minhas':
      return o.technician?.id === ctx.userId
  }
}

export function countByFilter(
  orders: ServiceOrder[],
  ctx: { now: number; userId: string }
): Record<QueueFilter, number> {
  const out = Object.fromEntries(QUEUE_FILTERS.map((f) => [f.id, 0])) as Record<QueueFilter, number>
  for (const o of orders) for (const f of QUEUE_FILTERS) if (matchesFilter(o, f.id, ctx)) out[f.id] += 1
  return out
}

/** Ordem da fila: atrasadas primeiro, depois pela previsão mais próxima; sem previsão no fim. */
export function sortQueue(orders: ServiceOrder[], now: number): ServiceOrder[] {
  return orders.slice().sort((a, b) => {
    const la = isLate(a, now) ? 0 : 1
    const lb = isLate(b, now) ? 0 : 1
    if (la !== lb) return la - lb
    const da = a.dueAt ? Date.parse(a.dueAt) : Infinity
    const db = b.dueAt ? Date.parse(b.dueAt) : Infinity
    if (da !== db) return da - db
    return b.createdAt.localeCompare(a.createdAt)
  })
}
