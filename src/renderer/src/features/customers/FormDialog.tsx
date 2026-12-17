import { useId, useState } from 'react'
import type { Problem, Result } from '@shared/ipc-contract'
import { Button, Dialog, Notice } from '@renderer/ds'
import { fieldErrors } from '@renderer/lib/bridge'
import type { Errors } from './forms'

interface Props<T> {
  title: React.ReactNode
  description?: React.ReactNode
  submitLabel: string
  busyLabel?: string
  width?: number
  onClose: () => void
  /** Valida no app; devolve os erros de campo (vazio = segue). */
  validate: () => Errors
  /** Grava; null = nada mudou (fecha sem chamar a API). */
  save: () => Promise<Result<T>> | null
  onSaved: (data: T) => void
  /** Campos, com os erros do app e da API juntos (os da API por nome do campo na API). */
  children: (errors: Errors, api: Record<string, string>) => React.ReactNode
  /** Ação à esquerda do rodapé (ex.: remover). */
  extra?: React.ReactNode
}

/**
 * Formulário em modal: Enter salva, Esc fecha. O erro da API aparece sempre no topo (ela pode
 * apontar um campo que o formulário não mostra) e também no campo, quando ele está na tela. Monte só quando aberto (o estado nasce do registro).
 */
export function FormDialog<T>(p: Props<T>) {
  const formId = useId()
  const [errors, setErrors] = useState<Errors>({})
  const [problem, setProblem] = useState<Problem | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const v = p.validate()
    setErrors(v)
    if (Object.keys(v).length) return
    const pending = p.save()
    if (!pending) {
      p.onClose()
      return
    }
    setBusy(true)
    setProblem(null)
    const r = await pending
    setBusy(false)
    if (!r.ok) {
      setProblem(r.problem)
      return
    }
    p.onSaved(r.data)
  }

  const api = fieldErrors(problem)
  return (
    <Dialog
      open
      onClose={p.onClose}
      title={p.title}
      description={p.description}
      width={p.width ?? 520}
      footer={
        <>
          {p.extra ? <div className="mr-auto">{p.extra}</div> : null}
          <Button onClick={p.onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} variant="primary" disabled={busy}>
            {busy ? (p.busyLabel ?? 'Salvando…') : p.submitLabel}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={submit}
        // Mexeu num campo: os avisos antigos saem; voltam no próximo salvar se ainda valerem.
        onChange={() => setErrors((e) => (Object.keys(e).length ? {} : e))}
        noValidate
        className="flex flex-col gap-4"
      >
        {problem ? <Notice tone="danger">{problem.detail}</Notice> : null}
        {p.children(errors, api)}
      </form>
    </Dialog>
  )
}
