import { describe, expect, it } from 'vitest'
import type { Contact, Customer, CustomField, Equipment } from '@shared/domain'
import {
  attrValues,
  buildAttributes,
  contactForm,
  contactInput,
  contactPatch,
  contactRoles,
  customerForm,
  customerPatch,
  equipmentForm,
  equipmentPatch,
  guessFromSearch,
  newCustomerInput,
  validateContact,
  validateCustomer,
  validateNewCustomer,
  type NewContact
} from './forms'

const customer = {
  id: 'c',
  type: 'individual',
  name: 'Maria',
  document: '52998224725',
  notes: null,
  legal_basis: 'contract',
  consents: { whatsapp: { granted: true }, email: { granted: false } },
  contacts: [],
  cost_centers: []
} as unknown as Customer

const contact: Contact = {
  id: 'ct',
  customer_id: 'c',
  name: 'Paula',
  phone: '(19) 99999-0002',
  email: null,
  is_primary: true,
  is_requester: true,
  is_approver: true,
  approval_limit_cents: 50000
} as Contact

describe('cliente', () => {
  it('sem mudança não gera PATCH', () => {
    expect(customerPatch(customer, customerForm(customer))).toBeNull()
  })

  it('manda só o que mudou, documento sem máscara e string vazia para limpar', () => {
    const f = { ...customerForm(customer), document: '', notes: ' Prefere WhatsApp ', email: true }
    expect(customerPatch(customer, f)).toEqual({
      document: '',
      notes: 'Prefere WhatsApp',
      consents: { email: true }
    })
  })

  it('valida nome e documento conforme o tipo', () => {
    expect(validateCustomer({ ...customerForm(), name: ' ' })).toHaveProperty('name')
    expect(validateCustomer({ ...customerForm(customer), type: 'company' })).toHaveProperty('document')
  })
})

describe('contato', () => {
  it('ida e volta do limite em reais', () => {
    expect(contactForm(contact).limit).toBe('500,00')
    expect(contactPatch(contact, contactForm(contact))).toBeNull()
  })

  it('limite em branco ou deixar de aprovar manda -1', () => {
    expect(contactPatch(contact, { ...contactForm(contact), limit: '' })).toEqual({
      approval_limit_cents: -1
    })
    expect(contactPatch(contact, { ...contactForm(contact), isApprover: false })).toEqual({
      is_approver: false,
      approval_limit_cents: -1
    })
  })

  it('cria com o id dado e sem campos vazios', () => {
    const f = { ...contactForm(), name: 'João', isApprover: true, limit: '1.250,5' }
    expect(contactInput(f, 'id-1')).toEqual({
      id: 'id-1',
      name: 'João',
      is_primary: false,
      is_requester: false,
      is_approver: true,
      approval_limit_cents: 125050
    })
  })

  it('valida e-mail e valor', () => {
    const e = validateContact({ ...contactForm(), name: 'A', email: 'x@', isApprover: true, limit: 'abc' })
    expect(Object.keys(e).sort()).toEqual(['email', 'limit'])
  })

  it('papéis para exibir', () => {
    expect(contactRoles(contact)).toEqual(['Principal', 'Solicitante', 'Aprova até R$ 500,00'])
  })
})

describe('equipamento', () => {
  const fields: CustomField[] = [
    { key: 'paginas', label: 'Contador de páginas', kind: 'integer', required: true },
    { key: 'wifi', label: 'Tem Wi-Fi', kind: 'boolean', required: false }
  ] as CustomField[]

  it('monta attributes e acusa obrigatório e número', () => {
    expect(buildAttributes(fields, { paginas: '1200', wifi: true })).toEqual({
      attributes: { paginas: 1200, wifi: true },
      errors: {}
    })
    expect(buildAttributes(fields, {}).errors).toHaveProperty('paginas')
    expect(buildAttributes(fields, { paginas: '1,5' }).errors.paginas).toMatch(/inteiro/)
  })

  it('edição: volta aos valores do formulário e só manda o que mudou', () => {
    const e = {
      id: 'e',
      customer_id: 'c',
      type_id: 't',
      brand: 'HP',
      model: null,
      serial_number: 'SN',
      notes: null,
      attributes: { paginas: 1200, wifi: false }
    } as unknown as Equipment
    expect(attrValues(fields, e.attributes)).toEqual({ paginas: '1200', wifi: false })
    const f = { ...equipmentForm(e, 't'), serial: '' }
    expect(equipmentPatch(e, f, e.attributes)).toEqual({ serial_number: '' })
    expect(equipmentPatch(e, equipmentForm(e, 't'), { paginas: 1300, wifi: false })).toEqual({
      attributes: { paginas: 1300, wifi: false }
    })
  })
})

describe('cadastro completo', () => {
  const contato = (over: Partial<NewContact> = {}): NewContact => ({
    ...contactForm(),
    id: 'ct-1',
    name: 'Paula',
    phone: '(19) 99999-0002',
    isPrimary: true,
    ...over
  })

  it('exige um jeito de avisar e um só principal', () => {
    const f = { ...customerForm(), name: 'Gráfica', type: 'company' as const }
    expect(validateNewCustomer(f, [contato()])).toEqual({})
    expect(validateNewCustomer(f, [contato({ phone: '' })]).contacts).toMatch(/telefone ou um e-mail/)
    expect(validateNewCustomer(f, [contato(), contato({ id: 'ct-2' })]).contacts).toMatch(/só um/)
    expect(validateNewCustomer(f, [contato({ name: '' })])).toHaveProperty(['contacts.0.name'])
  })

  it('monta o POST com documento sem máscara e os ids dos contatos', () => {
    const f = { ...customerForm(), name: ' Maria ', document: '529.982.247-25', whatsapp: true }
    expect(newCustomerInput('c-1', f, [contato()])).toEqual({
      id: 'c-1',
      type: 'individual',
      name: 'Maria',
      document: '52998224725',
      legal_basis: 'contract',
      consents: { whatsapp: true, email: false },
      contacts: [
        {
          id: 'ct-1',
          name: 'Paula',
          phone: '(19) 99999-0002',
          is_primary: true,
          is_requester: false,
          is_approver: false
        }
      ]
    })
  })

  it('aproveita o que foi buscado na lista', () => {
    expect(guessFromSearch('Maria')).toEqual({ name: 'Maria' })
    expect(guessFromSearch('529.982.247-25')).toEqual({ document: '52998224725' })
    expect(guessFromSearch('(19) 99999-0002')).toEqual({ phone: '(19) 99999-0002' })
    expect(guessFromSearch(' ')).toEqual({})
  })
})
