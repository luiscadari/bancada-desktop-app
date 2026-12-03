import { describe, expect, it } from 'vitest'
import { UUID_RE, uuidv7 } from './ids'

describe('uuidv7', () => {
  it('gera um UUID versão 7 com a variante RFC', () => {
    const id = uuidv7()
    expect(id).toMatch(UUID_RE)
    expect(id[14]).toBe('7')
    expect('89ab').toContain(id[19])
  })

  it('codifica o instante nos primeiros 48 bits, então ordena pelo tempo', () => {
    const t = Date.UTC(2026, 10, 24, 12, 0, 0)
    const id = uuidv7(t)
    expect(parseInt(id.slice(0, 8) + id.slice(9, 13), 16)).toBe(t)
    expect(uuidv7(t) < uuidv7(t + 1)).toBe(true)
  })
})
