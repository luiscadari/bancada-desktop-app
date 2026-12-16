import { describe, expect, it } from 'vitest'
import {
  cursorOf,
  FIRST_PAGE,
  invalidCustom,
  nextPage,
  orderHref,
  technicianFilter,
  technicianOptions,
  pageCount,
  periodRange,
  previousPage,
  rangeLabel,
  searchTerm
} from './history'

const TZ = 'America/Sao_Paulo'
const none = { from: '', to: '' }

describe('periodRange', () => {
  it('sem período não limita', () => {
    expect(periodRange('tudo', none, '2026-12-16', TZ)).toEqual({ receivedFrom: null, receivedTo: null })
  })

  it('presets começam à meia-noite da filial', () => {
    expect(periodRange('30d', none, '2026-12-16', TZ)).toEqual({
      receivedFrom: '2026-11-16T03:00:00.000Z',
      receivedTo: null
    })
    expect(periodRange('12m', none, '2026-12-16', TZ).receivedFrom).toBe('2025-12-16T03:00:00.000Z')
  })

  it('o dia final do período escolhido entra inteiro', () => {
    expect(periodRange('personalizado', { from: '2020-01-01', to: '2020-12-31' }, '2026-12-16', TZ)).toEqual({
      receivedFrom: '2020-01-01T03:00:00.000Z',
      receivedTo: '2021-01-01T03:00:00.000Z'
    })
    expect(periodRange('personalizado', { from: '', to: '2020-02-28' }, '2026-12-16', TZ)).toEqual({
      receivedFrom: null,
      receivedTo: '2020-02-29T03:00:00.000Z'
    })
  })

  it('aponta início depois do fim', () => {
    expect(invalidCustom({ from: '2021-01-01', to: '2020-01-01' })).toBe(true)
    expect(invalidCustom({ from: '2020-01-01', to: '2020-01-01' })).toBe(false)
  })
})

describe('searchTerm', () => {
  it('ignora espaços e 1 caractere', () => {
    expect(searchTerm('  ')).toBe('')
    expect(searchTerm(' m ')).toBe('')
    expect(searchTerm(' ma ')).toBe('ma')
  })
})

describe('paginação', () => {
  it('conta páginas e rótulo', () => {
    expect(pageCount(null)).toBeNull()
    expect(pageCount(0)).toBe(1)
    expect(pageCount(25910)).toBe(260)
    expect(rangeLabel(0, 100, 25910)).toBe('1–100 de 25.910')
    expect(rangeLabel(259, 10, 25910)).toBe('25.901–25.910 de 25.910')
    expect(rangeLabel(0, 0, 0)).toBe('0 de 0')
  })

  it('avança pelo cursor e volta pelos guardados', () => {
    let p = nextPage(FIRST_PAGE, 'c1')
    p = nextPage(p, 'c2')
    expect(p).toEqual({ page: 2, cursors: [null, 'c1', 'c2'] })
    p = previousPage(previousPage(p))
    expect(cursorOf(p)).toBeNull()
    // Avançar de novo descarta o caminho antigo à frente.
    p = nextPage(p, 'c1b')
    expect(p).toEqual({ page: 1, cursors: [null, 'c1b'] })
    expect(nextPage(p, null)).toBe(p)
    expect(previousPage(FIRST_PAGE)).toBe(FIRST_PAGE)
  })
})

describe('orderHref', () => {
  it('abertas vão para a fila; encerradas para "Todas as OS" filtradas pelo número', () => {
    expect(orderHref({ id: 'o1', number: 'MAT-000001', status: 'recebida' })).toBe('/os?os=o1')
    expect(orderHref({ id: 'o2', number: 'MAT-012345', status: 'entregue' })).toBe(
      '/os/todas?q=MAT-012345&os=o2'
    )
  })
})

describe('filtro por técnico', () => {
  it('converte a escolha do seletor', () => {
    expect(technicianFilter('')).toEqual({ technicianId: null, unassigned: false })
    expect(technicianFilter('sem')).toEqual({ technicianId: null, unassigned: true })
    expect(technicianFilter('u-1')).toEqual({ technicianId: 'u-1', unassigned: false })
  })

  it('oferece "Atribuídas a mim" e a equipe sem repetir o usuário', () => {
    const me = { id: 'u-1', name: 'Ana' }
    expect(technicianOptions(me, []).map((o) => o.label)).toEqual([
      'Qualquer técnico',
      'Sem técnico',
      'Atribuídas a mim'
    ])
    expect(
      technicianOptions(me, [
        { id: 'u-1', name: 'Ana' },
        { id: 'u-2', name: 'Luciano' }
      ]).map((o) => o.value)
    ).toEqual(['', 'sem', 'u-1', 'u-2'])
  })
})
