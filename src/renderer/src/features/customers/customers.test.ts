import { describe, expect, it } from 'vitest'
import type { Customer } from '@shared/domain'
import {
  canEditCustomers,
  consentedChannels,
  documentError,
  filterByKind,
  initials,
  isValidCnpj,
  isValidCpf,
  primaryContact
} from './customers'

const base: Customer = {
  id: 'c',
  type: 'individual',
  name: 'Maria',
  legal_basis: 'contract',
  consents: { whatsapp: { granted: true }, email: { granted: false } },
  contacts: [],
  cost_centers: []
} as unknown as Customer

const contact = (over: object) => ({
  id: 'x',
  customer_id: 'c',
  name: 'A',
  is_primary: false,
  is_requester: false,
  is_approver: false,
  ...over
})

describe('documentos', () => {
  it('valida CPF e CNPJ pelos dígitos verificadores, com ou sem máscara', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true)
    expect(isValidCpf('529.982.247-24')).toBe(false)
    expect(isValidCpf('111.111.111-11')).toBe(false)
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true)
    expect(isValidCnpj('11222333000180')).toBe(false)
  })

  it('documento vazio é aceito; errado diz qual conferir', () => {
    expect(documentError('individual', '')).toBeUndefined()
    expect(documentError('individual', '52998224725')).toBeUndefined()
    expect(documentError('company', '52998224725')).toMatch(/CNPJ/)
    expect(documentError('individual', '123')).toMatch(/CPF/)
  })
})

describe('lista', () => {
  it('filtra por tipo só o que já carregou', () => {
    const pj = { ...base, id: 'pj', type: 'company' } as Customer
    expect(filterByKind([base, pj], 'company')).toEqual([pj])
    expect(filterByKind([base, pj], 'todos')).toHaveLength(2)
  })

  it('contato principal, senão o primeiro', () => {
    const a = contact({ id: 'a' })
    const b = contact({ id: 'b', is_primary: true })
    expect(primaryContact({ contacts: [a, b] } as Customer)?.id).toBe('b')
    expect(primaryContact({ contacts: [a] } as Customer)?.id).toBe('a')
    expect(primaryContact({ contacts: [] } as unknown as Customer)).toBeNull()
  })

  it('canais com consentimento', () => {
    expect(consentedChannels(base)).toEqual(['WhatsApp'])
  })

  it('iniciais ignoram preposições', () => {
    expect(initials('Gráfica Central Ltda')).toBe('GC')
    expect(initials('Maria da Silva')).toBe('MS')
    expect(initials('  ')).toBe('?')
  })
})

describe('permissões', () => {
  it('técnico só consulta', () => {
    expect(canEditCustomers(['technician'])).toBe(false)
    expect(canEditCustomers(['attendant'])).toBe(true)
    expect(canEditCustomers(['technician', 'owner'])).toBe(true)
  })
})
