import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import type { BranchView, Problem } from '@shared/ipc-contract'
import { Button, Notice, SelectField, TextField } from '@renderer/ds'
import { useSession } from '@renderer/app/session'
import { invoke } from '@renderer/lib/bridge'
import { AuthLayout } from './AuthLayout'

interface DeviceSetupState {
  userName: string
  branches: BranchView[]
}

/** Segundo passo do primeiro login: em que filial este computador fica e como se chama. */
export function DeviceSetupPage() {
  const navigate = useNavigate()
  const state = useLocation().state as DeviceSetupState | null
  const { signedIn } = useSession()
  const [branchId, setBranchId] = useState(state?.branches[0]?.id ?? '')
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<Problem | null>(null)
  const [busy, setBusy] = useState(false)

  if (!state) return <Navigate to="/login" replace />
  const firstName = state.userName.split(' ')[0]
  const branch = state.branches.find((b) => b.id === branchId)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setProblem(null)
    const r = await invoke('auth:register-device', { branchId, name })
    setBusy(false)
    if (!r.ok) {
      if (r.problem.code === 'login_expired') {
        navigate('/login', { replace: true, state: { notice: r.problem.detail } })
        return
      }
      setProblem(r.problem)
      return
    }
    signedIn(r.data, { withPassword: true })
    navigate('/', { replace: true })
  }

  async function back() {
    await invoke('auth:cancel-device-setup')
    navigate('/login', { replace: true })
  }

  if (state.branches.length === 0) {
    return (
      <AuthLayout>
        <h1 className="text-title">Sem filial para este computador</h1>
        <Notice tone="danger" className="mt-4">
          Seu usuário ainda não tem acesso a nenhuma filial. Peça ao dono da conta para liberar uma filial
          para você e entre de novo.
        </Notice>
        <Button className="mt-6" onClick={back}>
          Voltar para o login
        </Button>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <h1 className="text-title">Registrar este computador</h1>
      <p className="mt-1 text-ink-muted">
        Olá, {firstName}. Diga onde este computador fica. As OS abertas nele usam a numeração da filial
        escolhida.
      </p>

      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        {problem && !problem.errors?.length ? <Notice tone="danger">{problem.detail}</Notice> : null}
        <SelectField
          label="Filial"
          value={branchId}
          onChange={(e) => setBranchId(e.target.value)}
          hint={branch ? `Números de OS como ${branch.osPrefix}-000123.` : undefined}
        >
          {state.branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Nome do computador"
          placeholder="Balcão 1"
          autoFocus
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
          hint="Aparece para o dono na lista de computadores da conta."
          error={problem?.errors?.find((x) => x.field.endsWith('name'))?.message}
        />
        <div className="mt-2 flex items-center gap-2">
          <Button
            type="submit"
            variant="primary"
            shortcut="Enter"
            disabled={busy || !branchId || !name.trim()}
            className="flex-1 justify-between"
          >
            {busy ? 'Registrando…' : 'Registrar computador'}
          </Button>
          <Button variant="ghost" onClick={back} disabled={busy}>
            Voltar
          </Button>
        </div>
      </form>
    </AuthLayout>
  )
}
