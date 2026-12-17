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
export type CustomerUpdate = Schemas['CustomerUpdate']
export type CustomerType = Schemas['CustomerType']
export type LegalBasis = Schemas['LegalBasis']
export type Contact = Schemas['Contact']
export type ContactInput = Schemas['ContactInput']
export type ContactUpdate = Schemas['ContactUpdate']
export type CostCenter = Schemas['CostCenter']
export type CostCenterInput = Schemas['CostCenterInput']
export type CostCenterUpdate = Schemas['CostCenterUpdate']
export type Equipment = Schemas['Equipment']
export type EquipmentCreate = Schemas['EquipmentCreate']
export type EquipmentUpdate = Schemas['EquipmentUpdate']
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
  /** Quando foi entregue, abandonada ou cancelada; null enquanto aberta. */
  closedAt: string | null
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

/** Recortes de status da tela "Todas as OS". */
export const HISTORY_STATUSES = [
  { id: 'todas', label: 'Todas' },
  { id: 'abertas', label: 'Em aberto' },
  { id: 'entregues', label: 'Entregues' },
  { id: 'abandonadas', label: 'Abandonadas' },
  { id: 'canceladas', label: 'Canceladas' }
] as const

export type HistoryStatus = (typeof HISTORY_STATUSES)[number]['id']

/** Uma página do histórico de OS da filial (GET /v1/service-orders, sem limite de status). */
export interface OrderHistoryQuery {
  branchId: string
  /** Número, cliente, telefone ou nº de série; vazio lista tudo. */
  q: string
  status: HistoryStatus
  /** Entrada em [receivedFrom, receivedTo), ISO; null = sem limite. */
  receivedFrom: string | null
  receivedTo: string | null
  /** Só as OS deste técnico. */
  technicianId: string | null
  /** Só as OS sem técnico (ignora technicianId). */
  unassigned: boolean
  /** null = primeira página. */
  cursor: string | null
  /** Contar o total custa uma consulta a mais: só na primeira página. */
  includeTotal: boolean
}

export interface OrderHistoryPage {
  items: ServiceOrder[]
  nextCursor: string | null
  /** Só vem quando pedido (includeTotal). */
  total: number | null
}

/** Quem pode aparecer no filtro por técnico. */
export interface TechnicianOption {
  id: string
  name: string
}

/** Uma página da lista de clientes (GET /v1/customers). */
export interface CustomerPage {
  items: Customer[]
  nextCursor: string | null
}

/** Uma página do histórico de OS do cliente, em todas as filiais que o usuário acessa (RF-35). */
export interface CustomerHistoryPage {
  items: ServiceOrder[]
  nextCursor: string | null
}
