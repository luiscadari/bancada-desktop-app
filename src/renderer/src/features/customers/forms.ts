/**
 * Regras puras dos formulários de cliente, contato, setor e equipamento: validam o que o
 * balcão digitou e montam o corpo do POST ou do PATCH (só o que mudou; string vazia limpa).
 */
import type {
  Contact,
  ContactInput,
  ContactUpdate,
  CostCenter,
  CostCenterUpdate,
  Customer,
  CustomerCreate,
  CustomerType,
  CustomerUpdate,
  CustomField,
  Equipment,
  EquipmentUpdate,
  LegalBasis
} from '@shared/domain'
import { formatCents, onlyDigits, parseMoney } from '@renderer/lib/format'
import { documentError, isValidCnpj, isValidCpf } from './customers'

export type Errors = Record<string, string>

// ── Cliente ────────────────────────────────────────────────────────────────

export interface CustomerForm {
  type: CustomerType
  name: string
  document: string
  notes: string
  legalBasis: LegalBasis
  whatsapp: boolean
  email: boolean
}

export function customerForm(c?: Customer): CustomerForm {
  return {
    type: c?.type ?? 'individual',
    name: c?.name ?? '',
    document: c?.document ?? '',
    notes: c?.notes ?? '',
    legalBasis: c?.legal_basis ?? 'contract',
    whatsapp: c?.consents.whatsapp.granted ?? false,
    email: c?.consents.email.granted ?? false
  }
}

export function validateCustomer(f: CustomerForm): Errors {
  const e: Errors = {}
  if (!f.name.trim())
    e.name = f.type === 'company' ? 'Digite o nome da empresa.' : 'Digite o nome do cliente.'
  const doc = documentError(f.type, f.document)
  if (doc) e.document = doc
  return e
}

/** PATCH com o que mudou. null quando nada mudou. */
export function customerPatch(c: Customer, f: CustomerForm): CustomerUpdate | null {
  const p: CustomerUpdate = {}
  if (f.type !== c.type) p.type = f.type
  if (f.name.trim() !== c.name) p.name = f.name.trim()
  if (onlyDigits(f.document) !== (c.document ?? '')) p.document = onlyDigits(f.document)
  if (f.notes.trim() !== (c.notes ?? '')) p.notes = f.notes.trim()
  if (f.legalBasis !== c.legal_basis) p.legal_basis = f.legalBasis
  const consents: { whatsapp?: boolean; email?: boolean } = {}
  if (f.whatsapp !== c.consents.whatsapp.granted) consents.whatsapp = f.whatsapp
  if (f.email !== c.consents.email.granted) consents.email = f.email
  if (Object.keys(consents).length) p.consents = consents
  return Object.keys(p).length ? p : null
}

// ── Contato ────────────────────────────────────────────────────────────────

export interface ContactForm {
  name: string
  phone: string
  email: string
  isPrimary: boolean
  isRequester: boolean
  isApprover: boolean
  /** Limite de aprovação em reais, como digitado; vazio = sem limite (RN-34). */
  limit: string
}

export function contactForm(c?: Contact): ContactForm {
  return {
    name: c?.name ?? '',
    phone: c?.phone ?? '',
    email: c?.email ?? '',
    isPrimary: c?.is_primary ?? false,
    isRequester: c?.is_requester ?? false,
    isApprover: c?.is_approver ?? false,
    limit:
      c?.approval_limit_cents !== null && c?.approval_limit_cents !== undefined
        ? (formatCents(c.approval_limit_cents) ?? '').replace('R$ ', '')
        : ''
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateContact(f: ContactForm): Errors {
  const e: Errors = {}
  if (!f.name.trim()) e.name = 'Digite o nome do contato.'
  if (f.email.trim() && !EMAIL.test(f.email.trim())) e.email = 'E-mail inválido.'
  if (f.isApprover && Number.isNaN(parseMoney(f.limit))) e.limit = 'Valor inválido. Ex.: 500 ou 1.250,00'
  return e
}

function limitCents(f: ContactForm): number | null {
  if (!f.isApprover) return null
  const v = parseMoney(f.limit)
  return v === null || Number.isNaN(v) ? null : v
}

export function contactInput(f: ContactForm, id: string): ContactInput {
  const limit = limitCents(f)
  return {
    id,
    name: f.name.trim(),
    ...(f.phone.trim() ? { phone: f.phone.trim() } : {}),
    ...(f.email.trim() ? { email: f.email.trim() } : {}),
    is_primary: f.isPrimary,
    is_requester: f.isRequester,
    is_approver: f.isApprover,
    ...(limit !== null ? { approval_limit_cents: limit } : {})
  }
}

/** PATCH do contato. Limite: -1 remove (deixar em branco ou deixar de ser aprovador). */
export function contactPatch(c: Contact, f: ContactForm): ContactUpdate | null {
  const p: ContactUpdate = {}
  if (f.name.trim() !== c.name) p.name = f.name.trim()
  if (f.phone.trim() !== (c.phone ?? '')) p.phone = f.phone.trim()
  if (f.email.trim() !== (c.email ?? '')) p.email = f.email.trim()
  if (f.isPrimary !== c.is_primary) p.is_primary = f.isPrimary
  if (f.isRequester !== c.is_requester) p.is_requester = f.isRequester
  if (f.isApprover !== c.is_approver) p.is_approver = f.isApprover
  const limit = limitCents(f)
  const current = c.approval_limit_cents ?? null
  if (limit !== current) p.approval_limit_cents = limit ?? -1
  return Object.keys(p).length ? p : null
}

/** Papéis do contato para exibir (RN-34). */
export function contactRoles(c: Contact): string[] {
  const out: string[] = []
  if (c.is_primary) out.push('Principal')
  if (c.is_requester) out.push('Solicitante')
  if (c.is_approver) {
    const limit = formatCents(c.approval_limit_cents)
    out.push(limit ? `Aprova até ${limit}` : 'Aprova orçamentos')
  }
  return out
}

// ── Setor (centro de custo) ───────────────────────────────────────────────

export function costCenterPatch(c: CostCenter, name: string, code: string): CostCenterUpdate | null {
  const p: CostCenterUpdate = {}
  if (name.trim() !== c.name) p.name = name.trim()
  if (code.trim() !== (c.code ?? '')) p.code = code.trim()
  return Object.keys(p).length ? p : null
}

// ── Equipamento ────────────────────────────────────────────────────────────

export type AttrValues = Record<string, string | boolean>

/** Campos extras do tipo (RF-02) → `attributes`, com a validação de obrigatório e número. */
export function buildAttributes(
  fields: CustomField[],
  values: AttrValues
): { attributes: Record<string, unknown>; errors: Errors } {
  const errors: Errors = {}
  const attributes: Record<string, unknown> = {}
  for (const f of fields) {
    const raw = values[f.key]
    if (f.kind === 'boolean') {
      attributes[f.key] = raw === true
      continue
    }
    const s = typeof raw === 'string' ? raw.trim() : ''
    if (!s) {
      if (f.required) errors[f.key] = `Preencha ${f.label.toLowerCase()}.`
      continue
    }
    if (f.kind === 'integer' || f.kind === 'number') {
      const n = Number(s.replace(',', '.'))
      if (!Number.isFinite(n) || (f.kind === 'integer' && !Number.isInteger(n))) {
        errors[f.key] = f.kind === 'integer' ? 'Use um número inteiro.' : 'Use um número.'
        continue
      }
      attributes[f.key] = n
    } else attributes[f.key] = s
  }
  return { attributes, errors }
}

/** `attributes` gravados → valores dos campos do formulário. */
export function attrValues(fields: CustomField[], attributes: Record<string, unknown>): AttrValues {
  const out: AttrValues = {}
  for (const f of fields) {
    const v = attributes[f.key]
    if (v === undefined || v === null) continue
    out[f.key] = f.kind === 'boolean' ? v === true : String(v)
  }
  return out
}

export interface EquipmentForm {
  typeId: string
  brand: string
  model: string
  serial: string
  notes: string
}

export function equipmentForm(e: Equipment | undefined, defaultType: string): EquipmentForm {
  return {
    typeId: e?.type_id ?? defaultType,
    brand: e?.brand ?? '',
    model: e?.model ?? '',
    serial: e?.serial_number ?? '',
    notes: e?.notes ?? ''
  }
}

export function equipmentPatch(
  e: Equipment,
  f: EquipmentForm,
  attributes: Record<string, unknown>
): EquipmentUpdate | null {
  const p: EquipmentUpdate = {}
  if (f.typeId !== e.type_id) p.type_id = f.typeId
  if (f.brand.trim() !== (e.brand ?? '')) p.brand = f.brand.trim()
  if (f.model.trim() !== (e.model ?? '')) p.model = f.model.trim()
  if (f.serial.trim() !== (e.serial_number ?? '')) p.serial_number = f.serial.trim()
  if (f.notes.trim() !== (e.notes ?? '')) p.notes = f.notes.trim()
  if (JSON.stringify(attributes) !== JSON.stringify(e.attributes)) p.attributes = attributes
  return Object.keys(p).length ? p : null
}

/** Valor de um campo extra para exibir. */
export function attrText(f: CustomField, v: unknown): string | null {
  if (v === undefined || v === null || v === '') return null
  if (f.kind === 'boolean') return v === true ? 'Sim' : 'Não'
  if (f.kind === 'date' && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split('-')
    return `${d}/${m}/${y}`
  }
  return String(v)
}

// ── Cadastro completo ──────────────────────────────────────────────────────

export interface NewContact extends ContactForm {
  /** UUIDv7 gerado no app: reenviar não duplica (ADR-03). */
  id: string
}

/** Erros do cadastro: os do cliente por campo e os de cada contato como `contacts.<i>.<campo>`. */
export function validateNewCustomer(f: CustomerForm, contacts: NewContact[]): Errors {
  const e: Errors = { ...validateCustomer(f) }
  contacts.forEach((c, i) => {
    for (const [k, v] of Object.entries(validateContact(c))) e[`contacts.${i}.${k}`] = v
  })
  if (!contacts.some((c) => c.phone.trim() || c.email.trim())) {
    e.contacts = 'Informe um telefone ou um e-mail em algum contato, para avisar o cliente.'
  }
  if (contacts.filter((c) => c.isPrimary).length > 1) e.contacts = 'Marque só um contato como principal.'
  return e
}

export function newCustomerInput(id: string, f: CustomerForm, contacts: NewContact[]): CustomerCreate {
  const doc = onlyDigits(f.document)
  return {
    id,
    type: f.type,
    name: f.name.trim(),
    ...(doc ? { document: doc } : {}),
    ...(f.notes.trim() ? { notes: f.notes.trim() } : {}),
    legal_basis: f.legalBasis,
    consents: { whatsapp: f.whatsapp, email: f.email },
    contacts: contacts.map((c) => contactInput(c, c.id))
  }
}

/**
 * O que veio da busca da lista vira o primeiro dado do cadastro: CPF/CNPJ se os dígitos
 * verificadores baterem (um celular também tem 11 dígitos), telefone se for outro número,
 * senão o nome.
 */
export function guessFromSearch(q: string): { name?: string; document?: string; phone?: string } {
  const t = q.trim()
  if (!t) return {}
  const d = onlyDigits(t)
  if (d.length >= 8 && d.length === t.replace(/[\s().\-/]/g, '').length) {
    if ((d.length === 14 && isValidCnpj(d)) || (d.length === 11 && isValidCpf(d))) return { document: d }
    return { phone: t }
  }
  return { name: t }
}
