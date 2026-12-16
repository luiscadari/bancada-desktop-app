import { useRef } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { useHotkey } from '@renderer/lib/hotkeys'
import { CreatePinDialog } from '@renderer/features/auth/CreatePinDialog'
import { BranchProvider, useBranch } from './branch'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'

/** Moldura do app depois de entrar: barra lateral, barra superior e a tela atual. */
export function AppShell() {
  return (
    <BranchProvider>
      <ShellFrame />
    </BranchProvider>
  )
}

function ShellFrame() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { canOpenOrders } = useBranch()
  const searchRef = useRef<HTMLInputElement>(null)

  useHotkey('Ctrl K', () => {
    searchRef.current?.focus()
    searchRef.current?.select()
  })
  useHotkey('F2', () => navigate('/os/nova'), { enabled: canOpenOrders })
  useHotkey('Ctrl L', () => navigate('/trocar-usuario'))

  return (
    <div className="grid h-full grid-cols-[208px_1fr] grid-rows-[56px_1fr] bg-surface">
      <Sidebar />
      <TopBar searchRef={searchRef} />
      <main className="col-start-2 row-start-2 min-h-0 min-w-0 overflow-hidden">
        {/* Cada tela entra com um fade curto; a moldura (barra lateral e superior) fica parada. */}
        <div key={pathname} className="animate-fade-in h-full">
          <Outlet />
        </div>
      </main>
      <CreatePinDialog />
    </div>
  )
}
