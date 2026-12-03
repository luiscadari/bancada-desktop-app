import createClient, { type Client } from 'openapi-fetch'
import type { components, paths } from '@shared/api-types'
import { LOCAL_PROBLEMS, type Problem, type Result } from '@shared/ipc-contract'

export type ApiClient = Client<paths>
export type ApiSession = components['schemas']['Session']
export type FetchFn = (input: Request) => Promise<Response>

export const DEFAULT_API_URL = 'http://localhost:8080'

export function createApiClient(baseUrl: string, fetchImpl: FetchFn): ApiClient {
  return createClient<paths>({ baseUrl, fetch: fetchImpl })
}

/** A requisição nem chegou ao servidor (sem internet, DNS, servidor fora do ar). */
export class NetworkError extends Error {
  constructor(cause?: unknown) {
    super('network', { cause })
    this.name = 'NetworkError'
  }
}

/** O servidor recusou a sessão (token revogado, usuário desativado, computador revogado). */
export class AuthError extends Error {
  constructor(readonly problem: Problem) {
    super(problem.code)
    this.name = 'AuthError'
  }
}

/** Converte o corpo de erro da API (problem+json) no Problem do contrato. */
export function toProblem(error: unknown, status: number): Problem {
  const e = (error ?? {}) as Partial<Problem> & { title?: string }
  return {
    status,
    code: typeof e.code === 'string' ? e.code : `http_${status}`,
    detail:
      typeof e.detail === 'string' && e.detail
        ? e.detail
        : status >= 500
          ? 'O servidor teve um problema. Tente de novo em instantes.'
          : (e.title ?? 'A operação não foi aceita pelo servidor.'),
    ...(Array.isArray(e.errors) ? { errors: e.errors } : {})
  }
}

interface FetchLike<T> {
  data?: T
  error?: unknown
  response: Response
}

/**
 * Roda uma chamada do openapi-fetch e devolve Result. Falha de rede vira NetworkError
 * (lançada), para quem chama decidir entre modo offline e mensagem.
 */
export async function run<T>(call: () => Promise<FetchLike<T>>): Promise<Result<T>> {
  let res: FetchLike<T>
  try {
    res = await call()
  } catch (e) {
    throw new NetworkError(e)
  }
  if (res.response.ok) return { ok: true, data: res.data as T }
  return { ok: false, problem: toProblem(res.error, res.response.status) }
}

export function isNetworkError(e: unknown): e is NetworkError {
  return e instanceof NetworkError
}

export function networkProblem(): Problem {
  return { ...LOCAL_PROBLEMS.network }
}
