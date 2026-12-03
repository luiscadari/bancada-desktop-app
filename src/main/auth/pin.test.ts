import { describe, expect, it } from 'vitest'
import { withinOfflineWindow } from './offline'
import { hashPin, PIN_RE, verifyPin } from './pin'

describe('PIN', () => {
  it('aceita só de 4 a 6 dígitos', () => {
    expect(PIN_RE.test('1234')).toBe(true)
    expect(PIN_RE.test('123456')).toBe(true)
    expect(PIN_RE.test('123')).toBe(false)
    expect(PIN_RE.test('1234567')).toBe(false)
    expect(PIN_RE.test('12a4')).toBe(false)
  })

  it('confere o PIN pelo hash, com sal diferente a cada vez', async () => {
    const a = await hashPin('2580')
    const b = await hashPin('2580')
    expect(a.salt).not.toBe(b.salt)
    expect(a.hash).not.toContain('2580')
    expect(await verifyPin('2580', a)).toBe(true)
    expect(await verifyPin('2581', a)).toBe(false)
  })
})

describe('janela offline (ADR-07)', () => {
  const last = '2026-11-24T12:00:00Z'
  const t = Date.parse(last)
  const day = 24 * 60 * 60 * 1000

  it('vale por até 7 dias desde o último contato', () => {
    expect(withinOfflineWindow(last, t + 7 * day)).toBe(true)
    expect(withinOfflineWindow(last, t + 7 * day + 1)).toBe(false)
  })

  it('não vale com relógio atrasado nem data inválida', () => {
    expect(withinOfflineWindow(last, t - day)).toBe(false)
    expect(withinOfflineWindow('ontem', t)).toBe(false)
  })
})
