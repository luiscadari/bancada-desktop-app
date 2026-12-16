import { FINAL_STATUSES, type OSStatus } from '@shared/os-status'
import { localToIso } from '@renderer/lib/format'

/** OS por página na tela "Todas as OS" (a API aceita até 200). */
export const PAGE_SIZE = 100
/** Inatividade no campo de busca antes de consultar a API. */
export const SEARCH_DEBOUNCE_MS = 400
/** Menos que isso não filtra nada útil e só gera consulta. */
export const MIN_SEARCH = 2

export const PERIODS = [
  { id: 'tudo', label: 'Qualquer data' },
  { id: '30d', label: 'Últimos 30 dias' },
  { id: '12m', label: 'Últimos 12 meses' },
  { id: 'personalizado', label: 'Escolher período' }
] as const

export type Period = (typeof PERIODS)[number]['id']

export interface PeriodRange {
  receivedFrom: string | null
  receivedTo: string | null
}

/** "2026-03-31" + 1 dia → "2026-04-01". */
function nextDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d! + 1)).toISOString().slice(0, 10)
}

/**
 * Período de entrada → limites da API. Datas escolhidas valem no fuso da filial e o dia
 * final entra inteiro (a API usa [de, até)). Presets contam a partir do início do dia de
 * hoje, para a chave da consulta não mudar a cada minuto.
 */
export function periodRange(
  period: Period,
  custom: { from: string; to: string },
  today: string,
  timeZone: string
): PeriodRange {
  const startOf = (date: string) => localToIso(date, '00:00', timeZone)
  const daysBefore = (n: number) => {
    const [y, m, d] = today.split('-').map(Number)
    return new Date(Date.UTC(y!, m! - 1, d! - n)).toISOString().slice(0, 10)
  }
  switch (period) {
    case 'tudo':
      return { receivedFrom: null, receivedTo: null }
    case '30d':
      return { receivedFrom: startOf(daysBefore(30)), receivedTo: null }
    case '12m':
      return { receivedFrom: startOf(daysBefore(365)), receivedTo: null }
    case 'personalizado':
      return {
        receivedFrom: custom.from ? startOf(custom.from) : null,
        receivedTo: custom.to ? startOf(nextDay(custom.to)) : null
      }
  }
}

/** Período escolhido com a data inicial depois da final. */
export function invalidCustom(custom: { from: string; to: string }): boolean {
  return !!custom.from && !!custom.to && custom.from > custom.to
}

/** Termo que vai para a API: 1 caractere conta como vazio. */
export function searchTerm(raw: string): string {
  const t = raw.trim()
  return t.length >= MIN_SEARCH ? t : ''
}

export function pageCount(total: number | null): number | null {
  return total === null ? null : Math.max(1, Math.ceil(total / PAGE_SIZE))
}

/** "1–100 de 25.910". */
export function rangeLabel(page: number, shown: number, total: number | null): string {
  const n = new Intl.NumberFormat('pt-BR')
  if (shown === 0) return total === null ? '' : `0 de ${n.format(total)}`
  const first = page * PAGE_SIZE + 1
  const last = first + shown - 1
  return total === null
    ? `${n.format(first)}–${n.format(last)}`
    : `${n.format(first)}–${n.format(last)} de ${n.format(total)}`
}

/**
 * Cursores das páginas já visitadas: a API só anda para frente, então "Anterior" volta pelo
 * cursor guardado. cursors[i] abre a página i; cursors[0] é sempre null.
 */
export interface Pager {
  page: number
  cursors: (string | null)[]
}

export const FIRST_PAGE: Pager = { page: 0, cursors: [null] }

export function nextPage(p: Pager, nextCursor: string | null): Pager {
  if (!nextCursor) return p
  const cursors = p.cursors.slice(0, p.page + 1)
  cursors.push(nextCursor)
  return { page: p.page + 1, cursors }
}

export function previousPage(p: Pager): Pager {
  return p.page === 0 ? p : { page: p.page - 1, cursors: p.cursors }
}

export const cursorOf = (p: Pager): string | null => p.cursors[p.page] ?? null

/**
 * Para onde a busca global leva uma OS: a fila só tem as abertas, então as encerradas
 * abrem em "Todas as OS", já filtradas pelo número.
 */
export function orderHref(o: { id: string; number: string; status: OSStatus }): string {
  return FINAL_STATUSES.includes(o.status)
    ? `/os/todas?q=${encodeURIComponent(o.number)}&os=${o.id}`
    : `/os?os=${o.id}`
}

/** Valor do seletor de técnico: '' = qualquer, 'sem' = sem técnico, senão o id do usuário. */
export const ANY_TECHNICIAN = ''
export const NO_TECHNICIAN = 'sem'

export function technicianFilter(value: string): { technicianId: string | null; unassigned: boolean } {
  if (value === NO_TECHNICIAN) return { technicianId: null, unassigned: true }
  return { technicianId: value || null, unassigned: false }
}

/**
 * Opções do seletor: "Atribuídas a mim" sempre (quem não é dono não vê a equipe), depois
 * os demais da filial sem repetir o próprio usuário.
 */
export function technicianOptions(
  me: { id: string; name: string },
  team: { id: string; name: string }[]
): { value: string; label: string }[] {
  return [
    { value: ANY_TECHNICIAN, label: 'Qualquer técnico' },
    { value: NO_TECHNICIAN, label: 'Sem técnico' },
    { value: me.id, label: 'Atribuídas a mim' },
    ...team.filter((t) => t.id !== me.id).map((t) => ({ value: t.id, label: t.name }))
  ]
}
