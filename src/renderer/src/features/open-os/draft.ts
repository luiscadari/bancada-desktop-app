import type {
  ChecklistAnswer,
  CreateOrderInput,
  Customer,
  Equipment,
  EquipmentType,
  WarrantyInfo
} from '@shared/domain'
import { customerPhone, equipmentLabel } from '@shared/domain'
import { localToIso, parseMoney } from '@renderer/lib/format'

export const STEPS = [
  { n: 1, title: 'Cliente' },
  { n: 2, title: 'Equipamento' },
  { n: 3, title: 'Checklist de entrada' },
  { n: 4, title: 'Defeito e previsão' }
] as const

export type StepNumber = (typeof STEPS)[number]['n']

export interface Draft {
  customer: Customer | null
  equipment: Equipment | null
  /** Garantia ativa encontrada para o equipamento (UC-01, 2b). */
  warranty: WarrantyInfo | null
  warrantyReturn: boolean | null
  /** Respostas do checklist por chave; undefined = não respondido. */
  checklist: Record<string, boolean | string | undefined>
  accessories: string
  defect: string
  devicePassword: string
  dueDate: string
  dueTime: string
  preAuthorized: string
}

export function emptyDraft(dueDate: string): Draft {
  return {
    customer: null,
    equipment: null,
    warranty: null,
    warrantyReturn: null,
    checklist: {},
    accessories: '',
    defect: '',
    devicePassword: '',
    dueDate,
    dueTime: '18:00',
    preAuthorized: ''
  }
}

export type Errors = Record<string, string>

/** O que falta para sair de cada passo. Mensagens dizem o que fazer. */
export function validateStep(
  step: StepNumber,
  d: Draft,
  type: EquipmentType | undefined,
  now: number,
  timeZone: string
): Errors {
  const e: Errors = {}
  if (step === 1 && !d.customer) e.customer = 'Escolha o cliente na busca ou cadastre um novo.'
  if (step === 2) {
    if (!d.equipment) e.equipment = 'Escolha um equipamento do cliente ou cadastre um novo.'
    else if (d.warranty && d.warrantyReturn === null) e.warrantyReturn = 'Responda se é retorno em garantia.'
  }
  if (step === 3) {
    for (const item of type?.checklist ?? []) {
      if (!item.required) continue
      const v = d.checklist[item.key]
      if (item.kind === 'check' && typeof v !== 'boolean') e[`checklist.${item.key}`] = 'Marque Sim ou Não.'
      if (item.kind === 'text' && !(typeof v === 'string' && v.trim()))
        e[`checklist.${item.key}`] = 'Preencha este item.'
    }
    if (!d.accessories.trim())
      e.accessories = 'Anote os acessórios. Se veio só o equipamento, escreva “Nenhum”.'
  }
  if (step === 4) {
    if (!d.defect.trim()) e.defect = 'Descreva o defeito com as palavras do cliente.'
    if (d.dueDate) {
      const due = localToIso(d.dueDate, d.dueTime, timeZone)
      if (!due) e.due = 'Data inválida.'
      else if (Date.parse(due) < now) e.due = 'A previsão já passou. Escolha uma data futura.'
    }
    const money = parseMoney(d.preAuthorized)
    if (Number.isNaN(money)) e.preAuthorized = 'Use só números, como 150 ou 150,00.'
  }
  return e
}

/** Primeiro passo com pendência (para "Abrir OS" de qualquer passo). */
export function firstInvalidStep(
  d: Draft,
  type: EquipmentType | undefined,
  now: number,
  tz: string
): StepNumber | null {
  for (const s of STEPS) if (Object.keys(validateStep(s.n, d, type, now, tz)).length) return s.n
  return null
}

export function toCreateInput(
  id: string,
  d: Draft,
  type: EquipmentType | undefined,
  tz: string
): CreateOrderInput {
  const checklist: ChecklistAnswer[] = []
  for (const item of type?.checklist ?? []) {
    const v = d.checklist[item.key]
    if (typeof v === 'boolean' || (typeof v === 'string' && v.trim())) {
      checklist.push({ key: item.key, label: item.label, value: typeof v === 'string' ? v.trim() : v })
    }
  }
  const money = parseMoney(d.preAuthorized)
  return {
    id,
    customer: { id: d.customer!.id, name: d.customer!.name, phone: customerPhone(d.customer!) },
    equipment: {
      id: d.equipment!.id,
      label: equipmentLabel(type?.name, d.equipment!),
      serialNumber: d.equipment!.serial_number ?? null
    },
    checklist,
    accessories: d.accessories.trim(),
    reportedDefect: d.defect.trim(),
    devicePassword: d.devicePassword.trim() || null,
    dueAt: d.dueDate ? localToIso(d.dueDate, d.dueTime, tz) : null,
    preAuthorizedCents: money === null || Number.isNaN(money) ? null : money,
    warrantyReturn: d.warranty ? d.warrantyReturn : null
  }
}
