import type { components } from '@shared/api-types'
import type { ChecklistAnswer, HistoryStatus, ServiceOrder } from '@shared/domain'
import type { OSStatus } from '@shared/os-status'

export type ApiOrder = components['schemas']['ServiceOrder']
export type ApiStatus = ApiOrder['status']

/** Status da API (seção 8 dos requisitos) → status do app. */
export const STATUS_FROM_API: Record<ApiStatus, OSStatus> = {
  received: 'recebida',
  diagnosing: 'em-diagnostico',
  awaiting_approval: 'aguardando-aprovacao',
  approved: 'aprovada',
  in_progress: 'em-execucao',
  awaiting_part: 'aguardando-peca',
  testing: 'em-testes',
  ready: 'pronta',
  awaiting_pickup: 'aguardando-retirada',
  delivered: 'entregue',
  abandoned: 'abandonada',
  canceled: 'cancelada'
}

/** Status que a fila mostra: tudo que ainda não terminou. */
export const OPEN_API_STATUSES: ApiStatus[] = [
  'received',
  'diagnosing',
  'awaiting_approval',
  'approved',
  'in_progress',
  'awaiting_part',
  'testing',
  'ready',
  'awaiting_pickup'
]

/** Status da API de cada recorte da tela "Todas as OS"; undefined = sem filtro. */
export const HISTORY_API_STATUSES: Record<HistoryStatus, ApiStatus[] | undefined> = {
  todas: undefined,
  abertas: OPEN_API_STATUSES,
  entregues: ['delivered'],
  abandonadas: ['abandoned'],
  canceladas: ['canceled']
}

/**
 * O que a listagem de OS da API não traz e o app exibe: vem dos cadastros
 * (GET do cliente, do equipamento e dos usuários). Ausente → valor neutro, nunca inventado.
 */
export interface OrderLookups {
  phone?: string | null
  equipmentLabel?: string
  serialNumber?: string | null
  technicianName?: string
}

/** Checklist da API é um mapa chave → valor; sem o tipo do equipamento, o rótulo é a chave. */
function checklistFromApi(c: ApiOrder['entry_checklist']): ChecklistAnswer[] {
  return Object.entries(c ?? {})
    .filter(([, v]) => typeof v === 'boolean' || typeof v === 'string')
    .map(([key, value]) => ({ key, label: key, value: value as boolean | string }))
}

export function fromApi(o: ApiOrder, l: OrderLookups = {}): ServiceOrder {
  const status = STATUS_FROM_API[o.status]
  return {
    id: o.id,
    number: o.number,
    provisional: false,
    branchId: o.branch_id,
    status,
    customer: { id: o.customer_id, name: o.customer_name, phone: l.phone ?? null },
    equipment: {
      id: o.equipment_id,
      label: l.equipmentLabel ?? 'Equipamento',
      serialNumber: l.serialNumber ?? null
    },
    reportedDefect: o.reported_defect,
    checklist: checklistFromApi(o.entry_checklist),
    accessories: o.accessories ?? '',
    technician: o.technician_id ? { id: o.technician_id, name: l.technicianName ?? 'Técnico' } : null,
    dueAt: o.expected_delivery_at ?? null,
    preAuthorizedCents: o.pre_authorized_cents ?? null,
    totalCents: o.amount_due_cents > 0 ? o.amount_due_cents : null,
    warrantyReturn: o.origin_order_id ? true : null,
    readyAt: o.ready_at ?? null,
    // A garantia é por item entregue (RN-18) e a listagem não a traz.
    warrantyUntil: null,
    closedAt: o.delivered_at ?? o.abandoned_at ?? o.canceled_at ?? null,
    createdAt: o.created_at,
    createdBy: '',
    // O histórico tem rota própria (listOrderStatusHistory); a listagem não o traz.
    history: []
  }
}
