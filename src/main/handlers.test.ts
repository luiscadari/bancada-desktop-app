import { describe, expect, it, vi } from 'vitest'
import { uuidv7 } from '@shared/ids'
import { createHandlers, type Services } from './handlers'

function setup() {
  const ok = vi.fn(async () => ({ ok: true as const, data: null }))
  const registry = new Proxy({}, { get: () => ok })
  const orders = new Proxy({}, { get: () => ok })
  const h = createHandlers({ registry, orders } as unknown as Services)
  return { h, ok }
}

describe('ids vindos do renderer', () => {
  it('passa UUID para o serviço', async () => {
    const { h, ok } = setup()
    const id = uuidv7()
    expect(await h['contacts:delete']({ customerId: id, contactId: uuidv7() })).toEqual({
      ok: true,
      data: null
    })
    expect(ok).toHaveBeenCalledOnce()
    await h['customers:get']({ id: id.toUpperCase() })
    expect(ok).toHaveBeenCalledTimes(2)
  })

  it('recusa id que mudaria a rota da API, sem chamar o serviço', async () => {
    const { h, ok } = setup()
    for (const bad of ['..', '../auth', '', 'x/y']) {
      const r = await h['contacts:delete']({ customerId: bad, contactId: uuidv7() })
      expect(r).toMatchObject({ ok: false, problem: { code: 'invalid_id' } })
    }
    const r2 = await h['cost-centers:update']({
      customerId: uuidv7(),
      costCenterId: '..',
      patch: { active: false }
    })
    expect(r2).toMatchObject({ ok: false, problem: { code: 'invalid_id' } })
    expect(ok).not.toHaveBeenCalled()
  })
})
