import { describe, expect, it } from 'vitest'
import { businessDaysFrom, formatCents, formatDocument, formatDue, localToIso, parseMoney } from './format'

const TZ = 'America/Sao_Paulo'
// 24/11/2026, terça, 10h em São Paulo (UTC-3).
const NOW = Date.parse('2026-11-24T13:00:00Z')

describe('dinheiro em centavos', () => {
  it('formata como o DS', () => {
    expect(formatCents(38000)).toBe('R$ 380,00')
    expect(formatCents(123456)).toBe('R$ 1.234,56')
    expect(formatCents(null)).toBeUndefined()
  })

  it('lê o que o atendente digita', () => {
    expect(parseMoney('380')).toBe(38000)
    expect(parseMoney('380,5')).toBe(38050)
    expect(parseMoney('R$ 1.234,56')).toBe(123456)
    expect(parseMoney('')).toBeNull()
    expect(parseMoney('12,345')).toBeNaN()
    expect(parseMoney('abc')).toBeNaN()
  })
})

describe('previsão', () => {
  it('fala em hoje, amanhã e ontem no fuso da filial', () => {
    expect(formatDue('2026-11-24T20:00:00Z', NOW, TZ)).toBe('Hoje 17h')
    expect(formatDue('2026-11-25T13:30:00Z', NOW, TZ)).toBe('Amanhã 10h30')
    expect(formatDue('2026-11-23T21:00:00Z', NOW, TZ)).toBe('Ontem 18h')
    expect(formatDue('2026-11-28T21:00:00Z', NOW, TZ)).toBe('28/11')
    expect(formatDue(null, NOW, TZ)).toBe('Sem previsão')
  })

  it('à noite continua "hoje" na filial, mesmo já sendo amanhã em UTC', () => {
    expect(formatDue('2026-11-25T02:30:00Z', NOW, TZ)).toBe('Hoje 23h30')
  })

  it('converte data e hora digitadas no fuso da filial', () => {
    expect(localToIso('2026-11-27', '18:00', TZ)).toBe('2026-11-27T21:00:00.000Z')
    expect(localToIso('', '18:00', TZ)).toBeNull()
  })

  it('sugere a previsão em dias úteis', () => {
    // Terça + 3 dias úteis = sexta, 27/11.
    expect(businessDaysFrom(NOW, 3, TZ)).toBe('2026-11-27')
    // Terça + 4 dias úteis pula o fim de semana: segunda, 30/11.
    expect(businessDaysFrom(NOW, 4, TZ)).toBe('2026-11-30')
  })
})

describe('documentos', () => {
  it('formata CPF e CNPJ', () => {
    expect(formatDocument('12345678901')).toBe('123.456.789-01')
    expect(formatDocument('12345678000199')).toBe('12.345.678/0001-99')
  })
})
