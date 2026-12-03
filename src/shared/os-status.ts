/**
 * Os 12 status da OS (requisitos, seção 8) e os 7 tons do design system,
 * agrupados pela pergunta "com quem está a bola?".
 */
export const OS_STATUSES = [
  'recebida',
  'em-diagnostico',
  'aguardando-aprovacao',
  'aprovada',
  'em-execucao',
  'aguardando-peca',
  'em-testes',
  'pronta',
  'aguardando-retirada',
  'entregue',
  'abandonada',
  'cancelada'
] as const

export type OSStatus = (typeof OS_STATUSES)[number]

export type StatusTone = 'intake' | 'waiting' | 'progress' | 'blocked' | 'ready' | 'closed' | 'alert'

export const STATUS_META: Record<OSStatus, { label: string; tone: StatusTone }> = {
  recebida: { label: 'Recebida', tone: 'intake' },
  'em-diagnostico': { label: 'Em diagnóstico', tone: 'intake' },
  'aguardando-aprovacao': { label: 'Aguardando aprovação', tone: 'waiting' },
  aprovada: { label: 'Aprovada', tone: 'progress' },
  'em-execucao': { label: 'Em execução', tone: 'progress' },
  'aguardando-peca': { label: 'Aguardando peça', tone: 'blocked' },
  'em-testes': { label: 'Em testes', tone: 'progress' },
  pronta: { label: 'Pronta', tone: 'ready' },
  'aguardando-retirada': { label: 'Aguardando retirada', tone: 'waiting' },
  entregue: { label: 'Entregue', tone: 'closed' },
  abandonada: { label: 'Abandonada', tone: 'alert' },
  cancelada: { label: 'Cancelada', tone: 'closed' }
}

export function statusTone(status: OSStatus): StatusTone {
  return STATUS_META[status].tone
}

export function statusLabel(status: OSStatus): string {
  return STATUS_META[status].label
}

/** Estados finais: nada pendente na loja. */
export const FINAL_STATUSES: readonly OSStatus[] = ['entregue', 'abandonada', 'cancelada']
