// MOCK: aguardando endpoint de OS na bancada-api.
// Atende o contrato `ServiceOrder` (src/shared/domain.ts) em memória, com uma fila de exemplo
// por filial. Quando a rota existir, trocar cada método por uma chamada `sessions.authed(...)`.
import type { CreateOrderInput, ServiceOrder, WarrantyInfo } from '@shared/domain'
import { uuidv7 } from '@shared/ids'
import { FINAL_STATUSES, type OSStatus } from '@shared/os-status'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

/** Nº de série com garantia ativa no mock, para ver o aviso do UC-01 (2b). */
export const MOCK_WARRANTY_SERIAL = 'CNB1K23456'

interface Ctx {
  user: { id: string; name: string }
  now: number
}

interface Seed {
  status: OSStatus
  customer: string
  phone: string
  equipment: string
  serial?: string
  defect: string
  tech?: 'me' | 'diego' | 'carla'
  /** Previsão em horas a partir de agora (negativo = atrasada). */
  dueIn?: number
  total?: number
  /** Dias desde que ficou pronta. */
  readyDays?: number
  ageDays: number
}

const SEEDS: Seed[] = [
  {
    status: 'em-execucao',
    customer: 'Contabilidade Ribeiro Ltda.',
    phone: '(11) 3456-7788',
    equipment: 'Impressora · HP LaserJet M428',
    serial: 'PHBQK12345',
    defect: 'Atolando papel na bandeja 2 e manchando a impressão.',
    tech: 'diego',
    dueIn: 5,
    total: 38000,
    ageDays: 3
  },
  {
    status: 'aguardando-aprovacao',
    customer: 'Marina Albuquerque',
    phone: '(11) 98877-1122',
    equipment: 'Notebook · Dell Inspiron 15 3520',
    serial: '7HXQ2T3',
    defect: 'Não liga. Caiu da mesa ontem.',
    tech: 'carla',
    dueIn: -26,
    total: 64000,
    ageDays: 6
  },
  {
    status: 'recebida',
    customer: 'José Carlos Prado',
    phone: '(11) 97654-3210',
    equipment: 'Desktop · Positivo Master D610',
    defect: 'Muito lento, travando ao abrir o navegador.',
    dueIn: 70,
    ageDays: 0
  },
  {
    status: 'pronta',
    customer: 'Escola Pequeno Saber',
    phone: '(11) 3322-1100',
    equipment: 'Impressora · Epson L3250',
    serial: 'X8GT004512',
    defect: 'Cabeça de impressão entupida.',
    tech: 'diego',
    dueIn: -32 * 24,
    total: 21000,
    readyDays: 32,
    ageDays: 36
  },
  {
    status: 'em-diagnostico',
    customer: 'Fernanda Lopes',
    phone: '(11) 99123-4567',
    equipment: 'Notebook · Lenovo IdeaPad 3',
    serial: 'PF3ABC12',
    defect: 'Tela pisca e escurece depois de alguns minutos.',
    tech: 'me',
    dueIn: 30,
    ageDays: 1
  },
  {
    status: 'aguardando-peca',
    customer: 'Padaria Pão Dourado',
    phone: '(11) 3211-9090',
    equipment: 'Desktop · Dell OptiPlex 3080',
    defect: 'Fonte queimada após queda de energia.',
    tech: 'carla',
    dueIn: 96,
    total: 42000,
    ageDays: 4
  },
  {
    status: 'aprovada',
    customer: 'Ricardo Mendes',
    phone: '(11) 98765-0001',
    equipment: 'Notebook · Acer Aspire 5',
    serial: 'NXHG8AL00',
    defect: 'Teclado com teclas falhando (A, S, D).',
    tech: 'me',
    dueIn: 20,
    total: 29000,
    ageDays: 2
  },
  {
    status: 'em-testes',
    customer: 'Studio Foto Arte',
    phone: '(11) 3030-4545',
    equipment: 'Desktop · Montado (Ryzen 5)',
    defect: 'Reinicia sozinho em jogos e edição de vídeo.',
    tech: 'diego',
    dueIn: 3,
    total: 55000,
    ageDays: 5
  },
  {
    status: 'aguardando-retirada',
    customer: 'Luciana Teixeira',
    phone: '(11) 99888-2233',
    equipment: 'Impressora · Brother DCP-T420W',
    defect: 'Não puxa papel.',
    tech: 'carla',
    dueIn: -5 * 24,
    total: 18000,
    readyDays: 5,
    ageDays: 9
  },
  {
    status: 'recebida',
    customer: 'Auto Peças Moreira',
    phone: '(11) 3344-5566',
    equipment: 'Notebook · Samsung Book E30',
    defect: 'Não carrega a bateria.',
    dueIn: 48,
    ageDays: 0
  },
  {
    status: 'em-execucao',
    customer: 'Clínica Sorriso',
    phone: '(11) 3555-1212',
    equipment: 'Desktop · HP ProDesk 400 G6',
    defect: 'Troca de SSD e reinstalação do sistema.',
    tech: 'me',
    dueIn: -3,
    total: 47000,
    ageDays: 2
  },
  {
    status: 'aguardando-aprovacao',
    customer: 'Thiago Barbosa',
    phone: '(11) 97777-3434',
    equipment: 'Notebook · Apple MacBook Air M1',
    serial: 'C02FK1XXQ6L4',
    defect: 'Derramou café no teclado.',
    tech: 'diego',
    dueIn: 50,
    total: 120000,
    ageDays: 1
  },
  {
    status: 'pronta',
    customer: 'Gabriela Nunes',
    phone: '(11) 96655-4433',
    equipment: 'Notebook · Positivo Motion',
    defect: 'Formatação e backup.',
    tech: 'me',
    dueIn: -20,
    total: 15000,
    readyDays: 1,
    ageDays: 3
  },
  {
    status: 'entregue',
    customer: 'Marina Albuquerque',
    phone: '(11) 98877-1122',
    equipment: 'Notebook · Lenovo ThinkPad E14',
    serial: MOCK_WARRANTY_SERIAL,
    defect: 'Troca de tela.',
    tech: 'carla',
    dueIn: -30 * 24,
    total: 52000,
    readyDays: 31,
    ageDays: 34
  },
  {
    status: 'cancelada',
    customer: 'Pedro Henrique Alves',
    phone: '(11) 95544-3322',
    equipment: 'Impressora · Canon G3110',
    defect: 'Orçamento recusado.',
    ageDays: 12
  }
]

const PATH: OSStatus[] = [
  'recebida',
  'em-diagnostico',
  'aguardando-aprovacao',
  'aprovada',
  'em-execucao',
  'em-testes',
  'pronta',
  'aguardando-retirada',
  'entregue'
]

export class MockServiceOrders {
  private byBranch = new Map<string, ServiceOrder[]>()

  list(branchId: string, prefix: string, ctx: Ctx): ServiceOrder[] {
    return this.orders(branchId, prefix, ctx)
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  create(
    input: CreateOrderInput,
    number: { number: string; provisional: boolean },
    branchId: string,
    prefix: string,
    ctx: Ctx
  ): ServiceOrder {
    const list = this.orders(branchId, prefix, ctx)
    const existing = list.find((o) => o.id === input.id)
    if (existing) return existing
    const at = new Date(ctx.now).toISOString()
    const order: ServiceOrder = {
      id: input.id,
      number: number.number,
      provisional: number.provisional,
      branchId,
      status: 'recebida',
      customer: input.customer,
      equipment: input.equipment,
      reportedDefect: input.reportedDefect,
      checklist: input.checklist,
      accessories: input.accessories,
      technician: null,
      dueAt: input.dueAt,
      preAuthorizedCents: input.preAuthorizedCents,
      totalCents: null,
      warrantyReturn: input.warrantyReturn,
      readyAt: null,
      warrantyUntil: null,
      createdAt: at,
      createdBy: ctx.user.name,
      history: [{ status: 'recebida', at, by: ctx.user.name }]
    }
    list.push(order)
    return order
  }

  /** Garantia ativa do equipamento (UC-01, 2b): OS entregue com garantia ainda valendo. */
  warranty(equipmentId: string, serialNumber: string | null, now: number): WarrantyInfo | null {
    const serial = serialNumber?.trim().toUpperCase()
    for (const list of this.byBranch.values()) {
      for (const o of list) {
        const same =
          o.equipment.id === equipmentId || (serial && o.equipment.serialNumber?.toUpperCase() === serial)
        if (same && o.warrantyUntil && Date.parse(o.warrantyUntil) > now) {
          return { orderNumber: o.number, until: o.warrantyUntil }
        }
      }
    }
    return null
  }

  search(q: string, branchId: string, prefix: string, ctx: Ctx): ServiceOrder[] {
    const needle = normalize(q)
    const digits = q.replace(/\D/g, '')
    if (!needle) return []
    return this.list(branchId, prefix, ctx).filter(
      (o) =>
        normalize(o.number).includes(needle) ||
        normalize(o.customer.name).includes(needle) ||
        normalize(o.equipment.label).includes(needle) ||
        (o.equipment.serialNumber && normalize(o.equipment.serialNumber).includes(needle)) ||
        (digits.length >= 4 && (o.customer.phone ?? '').replace(/\D/g, '').includes(digits))
    )
  }

  private orders(branchId: string, prefix: string, ctx: Ctx): ServiceOrder[] {
    let list = this.byBranch.get(branchId)
    if (!list) {
      list = seed(branchId, prefix, ctx)
      this.byBranch.set(branchId, list)
    }
    return list
  }
}

function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

function seed(branchId: string, prefix: string, ctx: Ctx): ServiceOrder[] {
  const techs = {
    me: ctx.user,
    diego: { id: 'mock-diego', name: 'Diego Martins' },
    carla: { id: 'mock-carla', name: 'Carla Nunes' }
  }
  return SEEDS.map((s, i) => {
    const created = ctx.now - s.ageDays * DAY - (i + 1) * 37 * 60 * 1000
    const iso = (t: number) => new Date(t).toISOString()
    const readyAt = s.readyDays !== undefined ? ctx.now - s.readyDays * DAY : null
    const upTo = s.status === 'cancelada' ? 0 : Math.max(0, PATH.indexOf(s.status))
    const steps =
      s.status === 'cancelada' ? (['recebida', 'cancelada'] as OSStatus[]) : PATH.slice(0, upTo + 1)
    const history = steps.map((status, k) => ({
      status,
      at: iso(
        status === 'pronta' && readyAt
          ? readyAt
          : created + ((ctx.now - created) * k) / Math.max(steps.length, 1)
      ),
      by: k === 0 ? 'Balcão' : s.tech ? techs[s.tech].name : 'Balcão'
    }))
    const final = FINAL_STATUSES.includes(s.status)
    return {
      id: uuidv7(created),
      number: `${prefix}-${String(120 - SEEDS.length + i + 1).padStart(6, '0')}`,
      provisional: false,
      branchId,
      status: s.status,
      customer: { id: `mock-cliente-${i}`, name: s.customer, phone: s.phone },
      equipment: { id: `mock-equip-${i}`, label: s.equipment, serialNumber: s.serial ?? null },
      reportedDefect: s.defect,
      checklist: [],
      accessories: i % 3 === 0 ? 'Cabo de força' : '',
      technician: s.tech ? techs[s.tech] : null,
      dueAt:
        s.dueIn !== undefined && !final ? iso(Math.round((ctx.now + s.dueIn * HOUR) / HOUR) * HOUR) : null,
      preAuthorizedCents: null,
      totalCents: s.total ?? null,
      warrantyReturn: null,
      readyAt: readyAt ? iso(readyAt) : null,
      warrantyUntil: s.status === 'entregue' && readyAt ? iso(readyAt + 90 * DAY) : null,
      createdAt: iso(created),
      createdBy: 'Balcão',
      history
    }
  })
}
