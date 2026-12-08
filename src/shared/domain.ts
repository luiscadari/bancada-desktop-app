/**
 * Tipos de domínio do app. Cadastros vêm da API (`api-types.ts`). A OS ainda não tem rota
 * na bancada-api: `ServiceOrder` e `CreateOrderInput` são o contrato que o app espera e que
 * hoje é atendido por um mock no processo principal (src/main/mocks).
 */
import type { components } from './api-types'
import type { OSStatus } from './os-status'

type Schemas = components['schemas']
export type Customer = Schemas['Customer']
export type CustomerCreate = Schemas['CustomerCreate']
export type Equipment = Schemas['Equipment']
export type EquipmentCreate = Schemas['EquipmentCreate']
export type EquipmentType = Schemas['EquipmentType']
export type ChecklistItem = Schemas['ChecklistItem']
export type CustomField = Schemas['CustomField']

export interface ChecklistAnswer {
  key: string
  label: string
  /** check: marcado ou não; text: o que foi anotado. */
  value: boolean | string
}

export interface StatusChange {
  status: OSStatus
  at: string
  by: string
}

export interface ServiceOrder {
  id: string
  /** "MAT-000123", ou provisório ("PROV-…") quando aberto offline sem bloco (UC-01, 7a). */
  number: string
  provisional: boolean
  branchId: string
  status: OSStatus
  customer: { id: string; name: string; phone: string | null }
  equipment: { id: string; label: string; serialNumber: string | null }
  reportedDefect: string
  checklist: ChecklistAnswer[]
  accessories: string
  technician: { id: string; name: string } | null
  /** Previsão de entrega (ISO). */
  dueAt: string | null
  preAuthorizedCents: number | null
  /** Valor do orçamento, quando houver. */
  totalCents: number | null
  /** Resposta do balcão ao aviso de garantia ativa (UC-01, 2b); null se não houve aviso. */
  warrantyReturn: boolean | null
  /** Quando ficou pronta (para "Pronta há N dias"). */
  readyAt: string | null
  /** Até quando vale a garantia do serviço entregue. */
  warrantyUntil: string | null
  createdAt: string
  createdBy: string
  history: StatusChange[]
}

export interface CreateOrderInput {
  /** UUIDv7 gerado no renderer: repetir o envio não duplica a OS. */
  id: string
  customer: { id: string; name: string; phone: string | null }
  equipment: { id: string; label: string; serialNumber: string | null }
  checklist: ChecklistAnswer[]
  accessories: string
  reportedDefect: string
  /** Senha do equipamento (opcional, RN-05). Não volta na listagem. */
  devicePassword: string | null
  dueAt: string | null
  preAuthorizedCents: number | null
  warrantyReturn: boolean | null
}

export interface WarrantyInfo {
  /** OS original, de onde sai o retorno de garantia (RN-19). */
  orderId: string
  orderNumber: string
  until: string
  /** Itens dessa OS ainda na garantia, cobertos pelo retorno. */
  itemIds: string[]
}

export interface GlobalSearchResult {
  orders: ServiceOrder[]
  customers: Customer[]
  equipment: Equipment[]
  /** Busca exata pelo número da OS (leitor de código ou digitação completa). */
  exactOrder: ServiceOrder | null
  /** Partes que falharam (ex.: sem internet para clientes). */
  unavailable: ('orders' | 'customers' | 'equipment')[]
}

/** Números de OS ainda disponíveis neste computador (RN-04). */
export interface NumberingStatus {
  osPrefix: string | null
  remaining: number
}

/** Rótulo do equipamento: "Impressora · HP LaserJet M428". */
export function equipmentLabel(typeName: string | undefined, e: Pick<Equipment, 'brand' | 'model'>): string {
  const model = [e.brand, e.model].filter(Boolean).join(' ')
  return [typeName, model].filter(Boolean).join(' · ') || 'Equipamento'
}

/** Telefone principal do cliente (contato principal, senão o primeiro com telefone). */
export function customerPhone(c: Pick<Customer, 'contacts'>): string | null {
  const primary = c.contacts.find((x) => x.is_primary && x.phone)
  return primary?.phone ?? c.contacts.find((x) => x.phone)?.phone ?? null
}
