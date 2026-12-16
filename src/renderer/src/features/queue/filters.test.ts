import { describe, expect, it } from 'vitest'
import type { ServiceOrder } from '@shared/domain'
import type { OSStatus } from '@shared/os-status'
import { countByFilter, isLate, readyDays, sortQueue } from './filters'

const NOW = Date.parse('2026-11-24T13:00:00Z')
const H = 60 * 60 * 1000

function order(id: string, status: OSStatus, extra: Partial<ServiceOrder> = {}): ServiceOrder {
  return {
    id,
    number: `MAT-${id}`,
    provisional: false,
    branchId: 'b',
    status,
    customer: { id: 'c', name: 'Cliente', phone: null },
    equipment: { id: 'e', label: 'Notebook', serialNumber: null },
    reportedDefect: 'x',
    checklist: [],
    accessories: '',
    technician: null,
    dueAt: null,
    preAuthorizedCents: null,
    totalCents: null,
    warrantyReturn: null,
    readyAt: null,
    warrantyUntil: null,
    closedAt: null,
    createdAt: '2026-11-20T12:00:00Z',
    createdBy: 'Balcão',
    history: [],
    ...extra
  }
}

describe('fila de OS', () => {
  const late = order('1', 'em-execucao', { dueAt: new Date(NOW - 2 * H).toISOString() })
  const soon = order('2', 'recebida', { dueAt: new Date(NOW + 5 * H).toISOString() })
  const waiting = order('3', 'aguardando-aprovacao', { technician: { id: 'me', name: 'Ana' } })
  const ready = order('4', 'pronta', {
    readyAt: new Date(NOW - 32 * 24 * H).toISOString(),
    dueAt: new Date(NOW - 40 * 24 * H).toISOString()
  })
  const part = order('5', 'aguardando-peca')
  const done = order('6', 'entregue', { dueAt: new Date(NOW - 99 * H).toISOString() })

  it('pronta não conta como atrasada, mesmo com a previsão vencida', () => {
    expect(isLate(late, NOW)).toBe(true)
    expect(isLate(ready, NOW)).toBe(false)
    expect(isLate(done, NOW)).toBe(false)
    expect(readyDays(ready, NOW)).toBe(32)
  })

  it('conta cada filtro pela pergunta "com quem está a bola?"', () => {
    expect(countByFilter([late, soon, waiting, ready, part, done], { now: NOW, userId: 'me' })).toEqual({
      abertas: 5,
      loja: 2,
      cliente: 1,
      peca: 1,
      prontas: 1,
      atrasadas: 1,
      minhas: 1
    })
  })

  it('ordena atrasadas primeiro e depois pela previsão mais próxima', () => {
    expect(sortQueue([waiting, soon, late], NOW).map((o) => o.id)).toEqual(['1', '2', '3'])
  })
})
