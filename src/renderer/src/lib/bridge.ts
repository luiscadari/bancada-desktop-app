import type { InvokeArgs, InvokeChannel, InvokeResult, Problem, Result } from '@shared/ipc-contract'

/** Chama o processo principal (canais tipados do contrato IPC). */
export function invoke<C extends InvokeChannel>(
  channel: C,
  ...args: InvokeArgs<C>
): Promise<InvokeResult<C>> {
  return window.bancada.invoke(channel, ...args)
}

/** Erro com o Problem da API, para o TanStack Query e os formulários. */
export class ProblemError extends Error {
  constructor(readonly problem: Problem) {
    super(problem.detail)
    this.name = 'ProblemError'
  }
}

export function unwrap<T>(r: Result<T>): T {
  if (!r.ok) throw new ProblemError(r.problem)
  return r.data
}

/** Mensagem de qualquer erro, no tom do app. */
export function problemDetail(e: unknown): string {
  if (e instanceof ProblemError) return e.problem.detail
  return 'Algo deu errado no app. Tente de novo; se continuar, reinicie o Bancada.'
}

/** Erros de validação da API por campo (`errors[].field`). */
export function fieldErrors(p: Problem | null | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const e of p?.errors ?? []) out[e.field] ??= e.message
  return out
}
