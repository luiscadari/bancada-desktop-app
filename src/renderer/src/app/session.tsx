import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { BootState, Role, SessionView } from '@shared/ipc-contract'
import { invoke } from '@renderer/lib/bridge'
import { queryClient } from './queries'

interface SessionContextValue {
  /** null enquanto o main ainda está retomando a sessão. */
  boot: BootState | null
  session: SessionView | null
  /** Sugerir criar PIN (logo depois de um login com senha). */
  offerPin: boolean
  /** Atualiza o estado depois de login, registro do computador ou PIN. */
  signedIn(session: SessionView, opts?: { withPassword?: boolean }): void
  setBoot(boot: BootState): void
  dismissPinOffer(): void
  lock(): Promise<void>
  logout(): Promise<void>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [boot, setBoot] = useState<BootState | null>(null)
  const [offerPin, setOfferPin] = useState(false)

  useEffect(() => {
    let alive = true
    void invoke('auth:bootstrap').then((b) => alive && setBoot(b))
    // O main avisa quando a sessão muda sozinha (renovação, modo offline, revogação).
    const off = window.bancada.on('session:changed', (session) => {
      if (session) setBoot((b) => (b ? { ...b, session } : b))
      else {
        queryClient.clear()
        void invoke('auth:bootstrap').then((b) => alive && setBoot(b))
      }
    })
    return () => {
      alive = false
      off()
    }
  }, [])

  const signedIn = useCallback((session: SessionView, opts: { withPassword?: boolean } = {}) => {
    setBoot((b) => {
      // Outro usuário: nada do cache do anterior pode aparecer.
      if (b?.session && b.session.user.id !== session.user.id) queryClient.clear()
      return {
        session,
        users: b?.users ?? [],
        deviceRegistered: session.device !== null
      }
    })
    if (opts.withPassword) setOfferPin(true)
  }, [])

  const lock = useCallback(async () => {
    setOfferPin(false)
    queryClient.clear()
    setBoot(await invoke('auth:lock'))
  }, [])

  const logout = useCallback(async () => {
    setOfferPin(false)
    queryClient.clear()
    setBoot(await invoke('auth:logout'))
  }, [])

  const value = useMemo<SessionContextValue>(
    () => ({
      boot,
      session: boot?.session ?? null,
      offerPin,
      signedIn,
      setBoot,
      dismissPinOffer: () => setOfferPin(false),
      lock,
      logout
    }),
    [boot, offerPin, signedIn, lock, logout]
  )
  return <SessionContext value={value}>{children}</SessionContext>
}

export function useSession(): SessionContextValue {
  const ctx = use(SessionContext)
  if (!ctx) throw new Error('useSession fora do SessionProvider')
  return ctx
}

/** A sessão ativa; só use dentro das rotas protegidas. */
export function useActiveSession(): SessionView {
  const { session } = useSession()
  if (!session) throw new Error('sem sessão ativa')
  return session
}

/** Papéis do usuário, na filial dada (o dono vale para todas). */
export function rolesIn(session: SessionView, branchId: string | null): Role[] {
  return session.user.grants
    .filter((g) => g.branch_id === null || g.branch_id === branchId)
    .map((g) => g.role)
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Dono',
  attendant: 'Atendente',
  technician: 'Técnico'
}
