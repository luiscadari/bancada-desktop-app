import { useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import type { Problem, RememberedUserView } from '@shared/ipc-contract'
import { Button, Dialog, Notice, TextField } from '@renderer/ds'
import { useSession } from '@renderer/app/session'
import { invoke } from '@renderer/lib/bridge'
import { cx } from '@renderer/lib/cx'
import { shake } from '@renderer/lib/motion'
import { AuthLayout } from './AuthLayout'

/** Troca rápida no balcão (ADR-07): escolher quem vai usar e digitar o PIN. */
export function PinSwitchPage() {
  const navigate = useNavigate()
  const { boot, signedIn, setBoot } = useSession()
  const users = boot?.users ?? []
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    users.length === 1 && users[0]!.hasPin ? users[0]!.id : null
  )
  const [pin, setPin] = useState('')
  const [problem, setProblem] = useState<Problem | null>(null)
  const [busy, setBusy] = useState(false)
  const pinRef = useRef<HTMLDivElement>(null)
  const [forgetting, setForgetting] = useState<RememberedUserView | null>(null)

  if (users.length === 0) return <Navigate to="/login" replace />
  const selected = users.find((u) => u.id === selectedId) ?? null

  function choose(u: RememberedUserView) {
    setProblem(null)
    setPin('')
    if (!u.hasPin) {
      navigate('/login', { state: { email: u.email } })
      return
    }
    setSelectedId(u.id)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!selected || busy) return
    setBusy(true)
    setProblem(null)
    const r = await invoke('auth:unlock', { userId: selected.id, pin })
    setBusy(false)
    if (r.ok) {
      signedIn(r.data)
      navigate('/', { replace: true })
      return
    }
    setPin('')
    if (
      r.problem.code === 'pin_locked' ||
      r.problem.code === 'session_expired' ||
      r.problem.code === 'offline_expired'
    ) {
      setBoot(await invoke('auth:bootstrap'))
      navigate('/login', { state: { email: selected.email, notice: r.problem.detail } })
      return
    }
    setProblem(r.problem)
    shake(pinRef.current)
  }

  async function forget(u: RememberedUserView) {
    setForgetting(null)
    setSelectedId(null)
    setBoot(await invoke('auth:forget-user', { userId: u.id }))
  }

  return (
    <AuthLayout>
      <h1 className="text-title">Quem vai usar o Bancada?</h1>
      <p className="mt-1 text-ink-muted">Escolha seu nome e digite o PIN. Sua sessão abre de onde parou.</p>

      <ul className="mt-6 flex flex-col gap-1" aria-label="Usuários deste computador">
        {users.map((u) => {
          const active = u.id === selectedId
          return (
            <li key={u.id}>
              <button
                type="button"
                onClick={() => choose(u)}
                aria-pressed={active}
                className={cx(
                  'press flex w-full cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-left',
                  active
                    ? 'border-primary bg-primary-soft'
                    : 'border-transparent hover:border-line hover:bg-surface-raised'
                )}
              >
                <Initials name={u.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{u.name}</span>
                  <span className="block truncate text-caption text-ink-muted">
                    {u.hasPin ? u.email : `${u.email} · entra com senha`}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {selected ? (
        <form onSubmit={submit} className="animate-rise mt-6 flex flex-col gap-4" key={selected.id}>
          {problem ? <Notice tone="danger">{problem.detail}</Notice> : null}
          <div ref={pinRef}>
            <TextField
              label={`PIN de ${selected.name.split(' ')[0]}`}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              className="tracking-[0.4em]"
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            shortcut="Enter"
            disabled={busy || pin.length < 4}
            className="justify-between"
          >
            {busy ? 'Entrando…' : 'Entrar'}
          </Button>
          <div className="flex flex-wrap gap-x-4">
            <Button
              variant="ghost"
              size="sm"
              className="px-0"
              onClick={() => navigate('/login', { state: { email: selected.email } })}
            >
              Esqueci o PIN, entrar com senha
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="px-0 text-ink-muted"
              onClick={() => setForgetting(selected)}
            >
              Esquecer este usuário
            </Button>
          </div>
        </form>
      ) : null}

      <div className="mt-8 border-t border-line pt-4">
        <Button variant="ghost" size="sm" className="px-0" onClick={() => navigate('/login')}>
          Entrar com outra conta
        </Button>
      </div>

      <Dialog
        open={forgetting !== null}
        onClose={() => setForgetting(null)}
        title="Esquecer este usuário?"
        description={
          forgetting
            ? `${forgetting.name} sai deste computador e o PIN é apagado. Para voltar, entra com e-mail e senha.`
            : undefined
        }
        width={440}
        footer={
          <>
            <Button onClick={() => setForgetting(null)}>Manter</Button>
            <Button variant="danger" onClick={() => forgetting && forget(forgetting)}>
              Esquecer usuário
            </Button>
          </>
        }
      >
        <p className="text-ink-muted">A conta continua ativa; só este computador deixa de lembrar dela.</p>
      </Dialog>
    </AuthLayout>
  )
}

export function Initials({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const parts = name.trim().split(/\s+/)
  const text = ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')).toUpperCase()
  return (
    <span
      aria-hidden
      className={cx(
        'inline-flex flex-none items-center justify-center rounded-full bg-primary font-semibold text-on-primary',
        size === 'md' ? 'size-9 text-[13px]' : 'size-7 text-[11px]'
      )}
    >
      {text}
    </span>
  )
}
