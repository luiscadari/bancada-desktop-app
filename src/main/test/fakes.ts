import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { uuidv7 } from '@shared/ids'
import { createApiClient, type ApiSession, type FetchFn } from '../api/client'
import { SecureStore, type Encryptor } from '../store/secure-store'
import { emptyVault, type ApiMe, type VaultData } from '../store/vault'

/** "Cifra" reversível para testes. */
export function fakeEncryptor(available = true): Encryptor {
  return {
    available: () => available,
    encrypt: async (s) => Buffer.from(`enc:${Buffer.from(s).toString('base64')}`),
    decrypt: async (b) => {
      const s = b.toString()
      if (!s.startsWith('enc:')) throw new Error('não cifrado')
      return { text: Buffer.from(s.slice(4), 'base64').toString(), reencrypt: false }
    }
  }
}

export function tempVault(available = true): SecureStore<VaultData> {
  const dir = mkdtempSync(join(tmpdir(), 'bancada-test-'))
  return new SecureStore(
    join(dir, 'cofre.bin'),
    fakeEncryptor(available),
    () => emptyVault(uuidv7()),
    () => {}
  )
}

type Handler = (req: Request, body: unknown) => Response | Promise<Response>

/** Servidor falso: rotas "MÉTODO /caminho" → handler. `offline()` derruba a rede. */
export function fakeServer(routes: Record<string, Handler>) {
  let down = false
  const calls: { method: string; path: string; body: unknown; headers: Headers }[] = []
  const fetch: FetchFn = async (req) => {
    if (down) throw new TypeError('fetch failed')
    const url = new URL(req.url)
    const text = req.method === 'GET' ? '' : await req.text()
    const body = text ? JSON.parse(text) : undefined
    calls.push({ method: req.method, path: url.pathname, body, headers: req.headers })
    const route = routes[`${req.method} ${url.pathname}`]
    if (!route) return problem(404, 'not_found', `sem rota ${req.method} ${url.pathname}`)
    return route(req, body)
  }
  return {
    fetch,
    client: createApiClient('http://api.test', fetch),
    calls,
    offline: (v = true) => {
      down = v
    }
  }
}

export function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
}

export function problem(status: number, code: string, detail = code): Response {
  return new Response(JSON.stringify({ type: 'about:blank', title: code, status, code, detail }), {
    status,
    headers: { 'content-type': 'application/problem+json' }
  })
}

const T0 = '2026-11-24T12:00:00Z'

export const BRANCH = {
  id: '01a20f64-0000-7000-8000-000000000001',
  name: 'Matriz',
  os_prefix: 'MAT',
  timezone: 'America/Sao_Paulo',
  settings: {} as never,
  created_at: T0,
  updated_at: T0,
  version: 1
}

export function user(id = 'u-ana', name = 'Ana Souza') {
  return {
    id,
    name,
    email: `${id}@loja.test`,
    status: 'active' as const,
    mfa_enabled: false,
    grants: [{ branch_id: null, role: 'owner' as const }],
    created_at: T0,
    updated_at: T0,
    version: 1
  }
}

export const ACCOUNT = {
  id: 'acc-1',
  trade_name: 'Assistência Teste',
  niche: 'it_repair',
  status: 'trial' as const,
  trial_ends_at: null,
  created_at: T0,
  updated_at: T0,
  version: 1
}

let seq = 0
export function session(u = user(), deviceId: string | null = null): ApiSession {
  seq += 1
  return {
    access_token: `access-${seq}`,
    token_type: 'Bearer',
    expires_in: 900,
    refresh_token: `refresh-${seq}`,
    refresh_expires_at: '2026-12-24T12:00:00Z',
    device_id: deviceId,
    user: u,
    account: ACCOUNT
  }
}

export function me(u = user()): ApiMe {
  return { user: u, account: ACCOUNT, branches: [BRANCH], device_id: null }
}
