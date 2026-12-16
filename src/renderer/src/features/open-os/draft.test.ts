import { describe, expect, it } from 'vitest'
import type { Customer, Equipment, EquipmentType } from '@shared/domain'
import { emptyDraft, firstInvalidStep, toCreateInput, validateStep, type Draft } from './draft'

const TZ = 'America/Sao_Paulo'
const NOW = Date.parse('2026-11-24T13:00:00Z')
const T = '2026-11-24T12:00:00Z'

const type = {
  id: 'type-1',
  name: 'Notebook',
  active: true,
  fields: [],
  field_schema: {},
  checklist: [
    { key: 'charger', label: 'Carregador', kind: 'check', required: true },
    { key: 'powers_on', label: 'Liga na entrada', kind: 'check', required: false },
    { key: 'physical_state', label: 'Estado físico', kind: 'text', required: true }
  ],
  created_at: T,
  updated_at: T,
  version: 1
} as EquipmentType

const customer = {
  id: 'c-1',
  type: 'individual',
  name: 'Marina Albuquerque',
  legal_basis: 'contract',
  consents: { whatsapp: { granted: true }, email: { granted: false } },
  contacts: [
    {
      id: 'k',
      customer_id: 'c-1',
      name: 'Marina',
      phone: '(11) 98877-1122',
      is_primary: true,
      is_requester: true,
      is_approver: true
    }
  ],
  cost_centers: [],
  created_at: T,
  updated_at: T,
  version: 1
} as Customer

const equipment = {
  id: 'e-1',
  customer_id: 'c-1',
  type_id: 'type-1',
  brand: 'Dell',
  model: 'Inspiron 15',
  serial_number: '7HXQ2T3',
  attributes: {},
  created_at: T,
  updated_at: T,
  version: 1
} as Equipment

function complete(): Draft {
  return {
    ...emptyDraft('2026-11-27'),
    customer,
    equipment,
    checklist: { charger: true, physical_state: 'Risco na tampa' },
    accessories: 'Carregador',
    defect: 'Não liga.'
  }
}

describe('Abrir OS: o que cada passo exige (RN-05)', () => {
  it('cliente e equipamento são obrigatórios', () => {
    const d = emptyDraft('2026-11-27')
    expect(validateStep(1, d, type, NOW, TZ)).toHaveProperty('customer')
    expect(validateStep(2, d, type, NOW, TZ)).toHaveProperty('equipment')
  })

  it('com garantia ativa, exige a resposta "é retorno em garantia?" (UC-01, 2b)', () => {
    const d = {
      ...complete(),
      warranty: {
        orderId: 'o-101',
        orderNumber: 'MAT-000101',
        until: '2027-01-01T00:00:00Z',
        itemIds: ['i-1']
      }
    }
    expect(validateStep(2, d, type, NOW, TZ)).toEqual({
      warrantyReturn: 'Responda se é retorno em garantia.'
    })
    expect(validateStep(2, { ...d, warrantyReturn: false }, type, NOW, TZ)).toEqual({})
  })

  it('itens obrigatórios do checklist e acessórios precisam de resposta; "Não" conta como resposta', () => {
    const d = { ...complete(), checklist: { charger: false }, accessories: ' ' }
    expect(Object.keys(validateStep(3, d, type, NOW, TZ)).sort()).toEqual([
      'accessories',
      'checklist.physical_state'
    ])
  })

  it('defeito é obrigatório, previsão no passado e valor inválido são recusados', () => {
    const d = { ...complete(), defect: '', dueDate: '2026-11-20', preAuthorized: '12,345' }
    expect(Object.keys(validateStep(4, d, type, NOW, TZ)).sort()).toEqual(['defect', 'due', 'preAuthorized'])
  })

  it('aponta o primeiro passo com pendência', () => {
    expect(firstInvalidStep(complete(), type, NOW, TZ)).toBeNull()
    expect(firstInvalidStep({ ...complete(), accessories: '' }, type, NOW, TZ)).toBe(3)
  })

  it('monta o pedido com a previsão no fuso da filial e o valor em centavos', () => {
    const input = toCreateInput(
      'os-1',
      { ...complete(), preAuthorized: '150', devicePassword: ' 1234 ' },
      type,
      TZ
    )
    expect(input).toMatchObject({
      id: 'os-1',
      customer: { id: 'c-1', name: 'Marina Albuquerque', phone: '(11) 98877-1122' },
      equipment: { id: 'e-1', label: 'Notebook · Dell Inspiron 15', serialNumber: '7HXQ2T3' },
      checklist: [
        { key: 'charger', label: 'Carregador', value: true },
        { key: 'physical_state', label: 'Estado físico', value: 'Risco na tampa' }
      ],
      dueAt: '2026-11-27T21:00:00.000Z',
      preAuthorizedCents: 15000,
      devicePassword: '1234',
      warrantyReturn: null
    })
  })
})
