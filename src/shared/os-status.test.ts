import { describe, expect, it } from 'vitest'
import { OS_STATUSES, STATUS_META, statusTone } from './os-status'

describe('status da OS', () => {
  it('tem os 12 status da seção 8 dos requisitos', () => {
    expect(OS_STATUSES).toHaveLength(12)
    expect(Object.keys(STATUS_META).sort()).toEqual([...OS_STATUSES].sort())
  })

  it('agrupa os status nos 7 tons do design system ("com quem está a bola?")', () => {
    const byTone = (tone: string) => OS_STATUSES.filter((s) => statusTone(s) === tone).sort()
    expect(byTone('intake')).toEqual(['em-diagnostico', 'recebida'])
    expect(byTone('waiting')).toEqual(['aguardando-aprovacao', 'aguardando-retirada'])
    expect(byTone('progress')).toEqual(['aprovada', 'em-execucao', 'em-testes'])
    expect(byTone('blocked')).toEqual(['aguardando-peca'])
    expect(byTone('ready')).toEqual(['pronta'])
    expect(byTone('closed')).toEqual(['cancelada', 'entregue'])
    expect(byTone('alert')).toEqual(['abandonada'])
  })
})
