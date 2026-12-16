import { useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import {
  ChartColumn,
  FilePlus2,
  History,
  ListChecks,
  Monitor,
  Package,
  Settings,
  Users,
  Wallet,
  type LucideIcon
} from 'lucide-react'
import { Kbd } from '@renderer/ds'
import { useTheme } from '@renderer/app/theme'
import { rolesIn, useActiveSession } from '@renderer/app/session'
import { cx } from '@renderer/lib/cx'
import logoLight from '@renderer/assets/logos/bancada-logo.svg'
import logoDark from '@renderer/assets/logos/bancada-logo-escuro.svg'
import { useBranch } from './branch'
import type { Role } from '@shared/ipc-contract'

interface NavEntry {
  to: string
  label: string
  icon: LucideIcon
  shortcut?: string
  /** Quem vê o item (matriz de permissões). */
  roles?: Role[]
  end?: boolean
}

export const MODULES: Record<string, string> = {
  clientes: 'Clientes',
  estoque: 'Estoque',
  caixa: 'Caixa',
  relatorios: 'Relatórios',
  configuracoes: 'Configurações'
}

export function Sidebar() {
  const session = useActiveSession()
  const { resolved } = useTheme()
  const { branch, deviceBranch, canOpenOrders } = useBranch()
  const roles = rolesIn(session, branch.id)

  const work: NavEntry[] = [
    { to: '/os', label: 'Fila de OS', icon: ListChecks, end: true },
    { to: '/os/todas', label: 'Todas as OS', icon: History },
    ...(canOpenOrders ? [{ to: '/os/nova', label: 'Abrir OS', icon: FilePlus2, shortcut: 'F2' }] : [])
  ]
  const later: NavEntry[] = [
    { to: '/em-breve/clientes', label: 'Clientes', icon: Users, roles: ['owner', 'attendant'] },
    { to: '/em-breve/estoque', label: 'Estoque', icon: Package },
    { to: '/em-breve/caixa', label: 'Caixa', icon: Wallet, roles: ['owner', 'attendant'] },
    { to: '/em-breve/relatorios', label: 'Relatórios', icon: ChartColumn, roles: ['owner'] },
    { to: '/em-breve/configuracoes', label: 'Configurações', icon: Settings, roles: ['owner'] }
  ]
  const visible = (e: NavEntry) => !e.roles || e.roles.some((r) => roles.includes(r))
  const { navRef, pill } = useActivePill()

  return (
    <nav
      ref={navRef}
      aria-label="Principal"
      className="relative row-span-2 flex min-h-0 flex-col border-r border-line bg-surface-sunken"
    >
      {/* Realce do item ativo: um só, que desliza até o item novo ao trocar de tela. */}
      <span
        aria-hidden
        className={cx(
          'pointer-events-none absolute top-0 right-2 left-2 h-9 rounded-md bg-surface-raised shadow-[inset_3px_0_0_var(--primary)]',
          pill.animate && 'transition-transform duration-(--dur-slow) ease-(--ease-out)'
        )}
        style={{ transform: `translateY(${pill.y}px)`, opacity: pill.visible ? 1 : 0 }}
      />
      <div className="flex h-14 flex-none items-center px-4">
        <img src={resolved === 'dark' ? logoDark : logoLight} alt="Bancada" className="h-7" />
      </div>
      <ul className="relative flex flex-col gap-0.5 px-2 pt-2">
        {work.filter(visible).map((e) => (
          <NavItem key={e.to} entry={e} />
        ))}
      </ul>
      <ul className="relative mt-4 flex flex-col gap-0.5 border-t border-line px-2 pt-4">
        {later.filter(visible).map((e) => (
          <NavItem key={e.to} entry={e} />
        ))}
      </ul>
      {session.device ? (
        <div className="mt-auto flex items-start gap-2 border-t border-line px-4 py-3 text-caption text-ink-muted">
          <Monitor size={16} strokeWidth={1.75} aria-hidden className="mt-px flex-none" />
          <span className="min-w-0">
            <span className="block truncate text-ink">{session.device.name}</span>
            <span className="block truncate">{deviceBranch?.name ?? 'Filial removida'}</span>
          </span>
        </div>
      ) : null}
    </nav>
  )
}

function NavItem({ entry }: { entry: NavEntry }) {
  const Icon = entry.icon
  return (
    <li>
      <NavLink
        to={entry.to}
        end={entry.end}
        className={({ isActive }) =>
          cx(
            'flex h-9 items-center gap-2.5 rounded-md px-2.5 transition-colors duration-(--dur-fast)',
            isActive ? 'font-medium text-primary' : 'text-ink hover:bg-surface-raised'
          )
        }
      >
        <Icon size={18} strokeWidth={1.75} aria-hidden className="flex-none" />
        <span className="flex-1 truncate">{entry.label}</span>
        {entry.shortcut ? <Kbd className="text-ink-muted">{entry.shortcut}</Kbd> : null}
      </NavLink>
    </li>
  )
}

/**
 * Posição do realce do item ativo, medida no DOM a cada troca de rota. Na primeira medida o
 * realce aparece no lugar, sem deslizar; nas seguintes, desliza.
 */
function useActivePill() {
  const navRef = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  const [pill, setPill] = useState({ y: 0, visible: false, animate: false })

  useLayoutEffect(() => {
    const nav = navRef.current
    const link = nav?.querySelector<HTMLElement>('a[aria-current="page"]')
    if (!nav || !link) {
      setPill((p) => ({ ...p, visible: false }))
      return
    }
    const y = link.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop
    setPill((p) => ({ y, visible: true, animate: p.visible }))
  }, [pathname])

  return { navRef, pill }
}
