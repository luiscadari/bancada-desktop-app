import { BRANCH, fakeServer, json, me, problem, session, user } from './fakes'

type U = ReturnType<typeof user>

/**
 * Servidor de identidade falso com as regras da bancada-api que importam para o app:
 * senha, dispositivo, rotação do refresh token (reuso revoga) e access token por sessão.
 */
export function identityServer(
  opts: { users?: { u: U; password: string }[]; routes?: Parameters<typeof fakeServer>[0] } = {}
) {
  const users = opts.users ?? [{ u: user(), password: 'senha-certa' }]
  const refresh = new Map<string, { userId: string; used: boolean; revoked: boolean }>()
  const access = new Map<string, string>()
  const devices = new Map<string, { branchId: string; name: string; revoked: boolean }>()
  const state = { refreshDelayMs: 0, expireAccess: false }

  const issue = (u: U, deviceId: string | null) => {
    const s = session(u, deviceId)
    refresh.set(s.refresh_token, { userId: u.id, used: false, revoked: false })
    access.set(s.access_token, u.id)
    return s
  }
  const authUser = (req: Request) => {
    const token = req.headers.get('authorization')?.replace('Bearer ', '') ?? ''
    if (state.expireAccess) return undefined
    const id = access.get(token)
    return users.find((x) => x.u.id === id)?.u
  }

  const server = fakeServer({
    'POST /v1/auth/login': (_req, body) => {
      const b = body as {
        email: string
        password: string
        device?: { id: string; branch_id: string; name: string }
      }
      const found = users.find((x) => x.u.email === b.email && x.password === b.password)
      if (!found) return problem(401, 'invalid_credentials', 'E-mail ou senha incorretos.')
      if (b.device) {
        const d = devices.get(b.device.id)
        if (d?.revoked) return problem(403, 'device_revoked', 'Computador desconectado.')
        devices.set(b.device.id, { branchId: b.device.branch_id, name: b.device.name, revoked: false })
      }
      return json(200, issue(found.u, b.device?.id ?? null))
    },
    'POST /v1/auth/refresh': async (_req, body) => {
      if (state.refreshDelayMs) await new Promise((r) => setTimeout(r, state.refreshDelayMs))
      const t = refresh.get((body as { refresh_token: string }).refresh_token)
      if (!t || t.revoked) return problem(401, 'invalid_refresh_token', 'Sua sessão expirou.')
      if (t.used) {
        for (const x of refresh.values()) if (x.userId === t.userId) x.revoked = true
        return problem(401, 'invalid_refresh_token', 'Sua sessão expirou.')
      }
      t.used = true
      state.expireAccess = false
      return json(200, issue(users.find((x) => x.u.id === t.userId)!.u, null))
    },
    'POST /v1/auth/logout': (_req, body) => {
      const t = refresh.get((body as { refresh_token: string }).refresh_token)
      if (t) t.revoked = true
      return new Response(null, { status: 204 })
    },
    'GET /v1/me': (req) => {
      const u = authUser(req)
      return u ? json(200, me(u)) : problem(401, 'unauthorized', 'Entre de novo.')
    },
    ...opts.routes
  })

  return { ...server, refresh, devices, state, BRANCH }
}
