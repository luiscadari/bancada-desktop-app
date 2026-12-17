import type { Contact, Customer, CustomerType, LegalBasis } from '@shared/domain'
import type { Role } from '@shared/ipc-contract'
import { onlyDigits } from '@renderer/lib/format'

/** Espera depois da última tecla antes de buscar no servidor. */
export const SEARCH_DEBOUNCE_MS = 300

export const KIND_FILTERS = [
  { id: 'todos', label: 'Todos' },
  { id: 'individual', label: 'Pessoa física' },
  { id: 'company', label: 'Empresa' }
] as const
export type KindFilter = (typeof KIND_FILTERS)[number]['id']

export const KIND_LABEL: Record<CustomerType, string> = {
  individual: 'Pessoa física',
  company: 'Empresa'
}

/** Base legal da LGPD (RN-31), em termos de balcão. */
export const LEGAL_BASIS: { id: LegalBasis; label: string }[] = [
  { id: 'contract', label: 'Execução do serviço contratado' },
  { id: 'consent', label: 'Consentimento do cliente' },
  { id: 'legal_obligation', label: 'Obrigação legal' },
  { id: 'legitimate_interest', label: 'Interesse legítimo da loja' }
]

/** A API não filtra por tipo: o filtro vale para as páginas já carregadas. */
export function filterByKind(items: Customer[], kind: KindFilter): Customer[] {
  return kind === 'todos' ? items : items.filter((c) => c.type === kind)
}

/** Contato principal; senão o primeiro. */
export function primaryContact(c: Pick<Customer, 'contacts'>): Contact | null {
  return c.contacts.find((x) => x.is_primary) ?? c.contacts[0] ?? null
}

/** Canais em que o cliente aceita avisos (RF-01, RN-29). */
export function consentedChannels(c: Pick<Customer, 'consents'>): ('WhatsApp' | 'E-mail')[] {
  const out: ('WhatsApp' | 'E-mail')[] = []
  if (c.consents.whatsapp.granted) out.push('WhatsApp')
  if (c.consents.email.granted) out.push('E-mail')
  return out
}

/** Criar e editar cadastros: dono e atendente. Técnico só consulta (a API também bloqueia). */
export function canEditCustomers(roles: Role[]): boolean {
  return roles.includes('owner') || roles.includes('attendant')
}

function checkDigit(digits: number[], weights: number[]): number {
  const sum = digits.reduce((acc, d, i) => acc + d * weights[i]!, 0)
  const r = sum % 11
  return r < 2 ? 0 : 11 - r
}

export function isValidCpf(value: string): boolean {
  const d = onlyDigits(value).split('').map(Number)
  if (d.length !== 11 || d.every((x) => x === d[0])) return false
  const first = checkDigit(d.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2])
  const second = checkDigit(d.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2])
  return d[9] === first && d[10] === second
}

export function isValidCnpj(value: string): boolean {
  const d = onlyDigits(value).split('').map(Number)
  if (d.length !== 14 || d.every((x) => x === d[0])) return false
  const first = checkDigit(d.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  const second = checkDigit(d.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  return d[12] === first && d[13] === second
}

/** Documento é opcional (RF-01); se vier, tem que ser um CPF ou CNPJ válido para o tipo. */
export function documentError(type: CustomerType, value: string): string | undefined {
  const d = onlyDigits(value)
  if (!d) return undefined
  if (type === 'individual') return isValidCpf(d) ? undefined : 'CPF inválido. Confira os 11 números.'
  return isValidCnpj(d) ? undefined : 'CNPJ inválido. Confira os 14 números.'
}

/** Iniciais para o avatar: "Gráfica Central Ltda" → "GC". */
export function initials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 2 || /^[A-ZÀ-Ú]/.test(w))
  const pick = (words.length ? words : [name.trim()]).slice(0, 2)
  return pick.map((w) => w[0]?.toUpperCase() ?? '').join('') || '?'
}
