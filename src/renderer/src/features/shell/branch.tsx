import { createContext, use, useMemo, useState } from 'react'
import type { BranchView, SessionView } from '@shared/ipc-contract'
import { rolesIn, useActiveSession } from '@renderer/app/session'

interface BranchContextValue {
  /** Filial que a tela está mostrando (fila, busca). */
  branch: BranchView
  setBranchId(id: string): void
  /** Filial deste computador: onde as OS abertas aqui são numeradas. */
  deviceBranch: BranchView | null
  canOpenOrders: boolean
}

const BranchContext = createContext<BranchContextValue | null>(null)

const storageKey = (userId: string) => `bancada.filial.${userId}`

function initialBranch(session: SessionView): string {
  try {
    const saved = localStorage.getItem(storageKey(session.user.id))
    if (saved && session.branches.some((b) => b.id === saved)) return saved
  } catch {
    // Sem armazenamento: usa a filial do computador.
  }
  const device = session.device?.branchId
  return session.branches.find((b) => b.id === device)?.id ?? session.branches[0]?.id ?? ''
}

/** Quem abre OS (matriz de permissões): dono e atendente; técnico se a filial permitir. */
export function canOpenOrdersIn(session: SessionView, branch: BranchView | null): boolean {
  if (!branch) return false
  const roles = rolesIn(session, branch.id)
  return (
    roles.includes('owner') ||
    roles.includes('attendant') ||
    (roles.includes('technician') && branch.technicianCanOpen)
  )
}

export function BranchProvider({ children }: { children: React.ReactNode }) {
  const session = useActiveSession()
  const [branchId, setBranchIdState] = useState(() => initialBranch(session))

  const value = useMemo<BranchContextValue | null>(() => {
    const branch = session.branches.find((b) => b.id === branchId) ?? session.branches[0]
    if (!branch) return null
    const deviceBranch = session.branches.find((b) => b.id === session.device?.branchId) ?? null
    return {
      branch,
      deviceBranch,
      canOpenOrders: canOpenOrdersIn(session, deviceBranch),
      setBranchId: (id) => {
        setBranchIdState(id)
        try {
          localStorage.setItem(storageKey(session.user.id), id)
        } catch {
          // ignora
        }
      }
    }
  }, [session, branchId])

  if (!value) return null
  return <BranchContext value={value}>{children}</BranchContext>
}

export function useBranch(): BranchContextValue {
  const ctx = use(BranchContext)
  if (!ctx) throw new Error('useBranch fora do BranchProvider')
  return ctx
}
