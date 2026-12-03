import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fakeEncryptor } from '../test/fakes'
import { SecureStore } from './secure-store'

function setup(available = true) {
  const dir = mkdtempSync(join(tmpdir(), 'bancada-store-'))
  const file = join(dir, 'cofre.bin')
  const make = () =>
    new SecureStore(
      file,
      fakeEncryptor(available),
      () => ({ n: 0, secret: '' }),
      () => {}
    )
  return { dir, file, make }
}

describe('SecureStore', () => {
  it('grava cifrado e lê de volta numa nova instância', async () => {
    const { file, make } = setup()
    await make().update((d) => {
      d.n = 1
      d.secret = 'refresh-token-123'
    })
    expect(readFileSync(file, 'utf8')).not.toContain('refresh-token-123')
    expect(await make().read()).toEqual({ n: 1, secret: 'refresh-token-123' })
  })

  it('sem cofre no sistema, guarda só em memória', async () => {
    const { file, make } = setup(false)
    const store = make()
    await store.update((d) => {
      d.n = 5
    })
    expect((await store.read()).n).toBe(5)
    expect(existsSync(file)).toBe(false)
    expect(store.persistent).toBe(false)
  })

  it('arquivo ilegível é posto de lado e o cofre recomeça vazio', async () => {
    const { dir, file, make } = setup()
    writeFileSync(file, 'lixo')
    expect(await make().read()).toEqual({ n: 0, secret: '' })
    expect(readdirSync(dir).some((f) => f.startsWith('cofre.bin.ilegivel-'))).toBe(true)
  })

  it('atualizações concorrentes não se perdem', async () => {
    const { make } = setup()
    const store = make()
    await Promise.all(
      Array.from({ length: 10 }, () =>
        store.update((d) => {
          d.n += 1
        })
      )
    )
    expect((await make().read()).n).toBe(10)
  })
})
