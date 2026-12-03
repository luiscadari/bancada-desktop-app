import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import type { Problem } from '@shared/ipc-contract'
import { Button, Notice, TextField } from '@renderer/ds'
import { useSession } from '@renderer/app/session'
import { invoke } from '@renderer/lib/bridge'
import { AuthLayout } from './AuthLayout'

export interface LoginLocationState {
  email?: string
  notice?: string
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const state = (location.state ?? {}) as LoginLocationState
  const { boot, signedIn } = useSession()
  const [email, setEmail] = useState(state.email ?? '')
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState<Problem | null>(null)
  const [busy, setBusy] = useState(false)
  const hasPinUsers = (boot?.users ?? []).some((u) => u.hasPin)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setProblem(null)
    const r = await invoke('auth:login', { email, password })
    setBusy(false)
    if (!r.ok) {
      setProblem(r.problem)
      return
    }
    if (r.data.kind === 'needs-device') {
      navigate('/login/computador', { state: { userName: r.data.userName, branches: r.data.branches } })
      return
    }
    signedIn(r.data.session, { withPassword: true })
    navigate('/', { replace: true })
  }

  const fieldError = (field: string) => problem?.errors?.find((x) => x.field === field)?.message

  return (
    <AuthLayout>
      <h1 className="text-title">Entrar</h1>
      <p className="mt-1 text-ink-muted">
        {boot?.deviceRegistered
          ? 'Use o e-mail e a senha da sua conta no Bancada.'
          : 'Primeira vez neste computador. Depois de entrar, você escolhe a filial dele.'}
      </p>

      <form onSubmit={submit} className="mt-6 flex flex-col gap-4" noValidate>
        {state.notice && !problem ? <Notice>{state.notice}</Notice> : null}
        {problem && !problem.errors?.length ? <Notice tone="danger">{problem.detail}</Notice> : null}
        <TextField
          label="E-mail"
          type="email"
          autoComplete="username"
          autoFocus={!state.email}
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldError('email')}
        />
        <TextField
          label="Senha"
          type="password"
          autoComplete="current-password"
          autoFocus={!!state.email}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldError('password')}
        />
        <Button
          type="submit"
          variant="primary"
          shortcut="Enter"
          disabled={busy || !email.trim() || !password}
          className="mt-2 justify-between"
        >
          {busy ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>

      {hasPinUsers ? (
        <p className="mt-6 text-ink-muted">
          Já usa este computador?{' '}
          <Link to="/trocar" className="font-medium text-primary underline-offset-2 hover:underline">
            Entrar com PIN
          </Link>
        </p>
      ) : null}
    </AuthLayout>
  )
}
