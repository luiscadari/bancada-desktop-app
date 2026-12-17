import { createHashRouter, Navigate, Outlet } from 'react-router'
import { DevComponentsPage } from '@renderer/features/dev/DevComponentsPage'
import { DeviceSetupPage } from '@renderer/features/auth/DeviceSetupPage'
import { LoginPage } from '@renderer/features/auth/LoginPage'
import { PinSwitchPage } from '@renderer/features/auth/PinSwitchPage'
import { OpenOsPage } from '@renderer/features/open-os/OpenOsPage'
import { QueuePage } from '@renderer/features/queue/QueuePage'
import { HistoryPage } from '@renderer/features/history/HistoryPage'
import { CustomersPage } from '@renderer/features/customers/CustomersPage'
import { CustomerDetailPage } from '@renderer/features/customers/CustomerDetailPage'
import { NewCustomerPage } from '@renderer/features/customers/NewCustomerPage'
import { AppShell } from '@renderer/features/shell/AppShell'
import { ComingSoonPage } from '@renderer/features/shell/ComingSoonPage'
import { SessionExit } from '@renderer/features/shell/SessionExit'
import symbol from '@renderer/assets/logos/bancada-simbolo.svg'
import { useSession } from './session'

/** Espera o main retomar a sessão antes de decidir a primeira tela. */
function Root() {
  const { boot } = useSession()
  if (!boot) {
    return (
      <div className="flex h-full items-center justify-center bg-surface" aria-busy="true">
        <img src={symbol} alt="Bancada" className="size-12 opacity-80" />
      </div>
    )
  }
  return <Outlet />
}

function RequireSession({ children }: { children: React.ReactNode }) {
  const { boot } = useSession()
  if (!boot?.session) return <Navigate to={boot?.users.length ? '/trocar' : '/login'} replace />
  return children
}

/** Telas de entrada: com sessão aberta, vai direto para o app. */
function SignedOutOnly({ children }: { children: React.ReactNode }) {
  const { boot } = useSession()
  if (boot?.session) return <Navigate to="/" replace />
  return children
}

export const router = createHashRouter([
  {
    element: <Root />,
    children: [
      {
        path: '/login',
        element: (
          <SignedOutOnly>
            <LoginPage />
          </SignedOutOnly>
        )
      },
      {
        path: '/login/computador',
        element: (
          <SignedOutOnly>
            <DeviceSetupPage />
          </SignedOutOnly>
        )
      },
      {
        path: '/trocar',
        element: (
          <SignedOutOnly>
            <PinSwitchPage />
          </SignedOutOnly>
        )
      },
      {
        path: '/',
        element: (
          <RequireSession>
            <AppShell />
          </RequireSession>
        ),
        children: [
          { index: true, element: <Navigate to="/os" replace /> },
          { path: 'os', element: <QueuePage /> },
          { path: 'os/nova', element: <OpenOsPage /> },
          { path: 'os/todas', element: <HistoryPage /> },
          { path: 'clientes', element: <CustomersPage /> },
          { path: 'clientes/novo', element: <NewCustomerPage /> },
          { path: 'clientes/:id', element: <CustomerDetailPage /> },
          { path: 'em-breve/:modulo', element: <ComingSoonPage /> },
          { path: 'trocar-usuario', element: <SessionExit kind="lock" /> },
          { path: 'sair', element: <SessionExit kind="logout" /> }
        ]
      },
      ...(import.meta.env.MODE !== 'production'
        ? [{ path: '/dev/componentes', element: <DevComponentsPage /> }]
        : []),
      { path: '*', element: <Navigate to="/" replace /> }
    ]
  }
])
