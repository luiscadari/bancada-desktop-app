import { useNavigate } from 'react-router'
import { Building2, ChevronDown, LogOut, Users } from 'lucide-react'
import { Menu, MenuItem, MenuLabel, MenuSeparator, SyncIndicator } from '@renderer/ds'
import { useConnectivity } from '@renderer/app/queries'
import { ROLE_LABEL, rolesIn, useActiveSession } from '@renderer/app/session'
import { useTheme, type ThemeChoice } from '@renderer/app/theme'
import { Initials } from '@renderer/features/auth/PinSwitchPage'
import { useBranch } from './branch'
import { GlobalSearch } from './GlobalSearch'

export function TopBar({ searchRef }: { searchRef: React.RefObject<HTMLInputElement | null> }) {
  const session = useActiveSession()
  const connectivity = useConnectivity()
  const offline = session.mode === 'offline' || !connectivity.online

  return (
    <header className="col-start-2 flex min-w-0 items-center gap-3 border-b border-line bg-surface px-4">
      <GlobalSearch inputRef={searchRef} />
      <div className="ml-auto flex flex-none items-center gap-1">
        <BranchSwitcher />
        <SyncIndicator state={offline ? 'offline' : 'synced'} pending={0} className="mx-1" />
        <UserMenu />
      </div>
    </header>
  )
}

function BranchSwitcher() {
  const session = useActiveSession()
  const { branch, setBranchId, deviceBranch } = useBranch()
  if (session.branches.length < 2) {
    return (
      <span className="inline-flex h-9 items-center gap-2 px-2 text-ink-muted">
        <Building2 size={16} strokeWidth={1.75} aria-hidden />
        <span className="text-ink">{branch.name}</span>
      </span>
    )
  }
  return (
    <Menu
      align="end"
      width={260}
      ariaLabel={`Filial: ${branch.name}. Trocar filial`}
      label={
        <>
          <Building2 size={16} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
          <span>{branch.name}</span>
          <ChevronDown size={14} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
        </>
      }
    >
      {(close) => (
        <>
          <MenuLabel>Ver a fila da filial</MenuLabel>
          {session.branches.map((b) => (
            <MenuItem
              key={b.id}
              checked={b.id === branch.id}
              onClick={() => {
                setBranchId(b.id)
                close()
              }}
            >
              {b.name}
              {b.id === deviceBranch?.id ? <span className="text-ink-muted"> · este computador</span> : null}
            </MenuItem>
          ))}
        </>
      )}
    </Menu>
  )
}

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Escuro' },
  { id: 'system', label: 'Igual ao sistema' }
]

function UserMenu() {
  const navigate = useNavigate()
  const session = useActiveSession()
  const { choice, setChoice } = useTheme()
  const { branch } = useBranch()
  const roles = rolesIn(session, branch.id)
  const firstName = session.user.name.split(' ')[0]

  return (
    <Menu
      align="end"
      width={272}
      ariaLabel={`${session.user.name}: menu do usuário`}
      label={
        <>
          <Initials name={session.user.name} size="sm" />
          <span className="max-w-32 truncate">{firstName}</span>
          <ChevronDown size={14} strokeWidth={1.75} aria-hidden className="text-ink-muted" />
        </>
      }
    >
      {(close) => (
        <>
          <div className="px-2 pt-1.5 pb-2">
            <p className="truncate font-medium">{session.user.name}</p>
            <p className="truncate text-caption text-ink-muted">
              {[...new Set(roles.map((r) => ROLE_LABEL[r]))].join(', ')} · {session.account.tradeName}
            </p>
          </div>
          <MenuSeparator />
          <MenuLabel>Tema</MenuLabel>
          {THEMES.map((t) => (
            <MenuItem key={t.id} checked={choice === t.id} onClick={() => setChoice(t.id)}>
              {t.label}
            </MenuItem>
          ))}
          <MenuSeparator />
          <MenuItem
            icon={<Users size={16} strokeWidth={1.75} aria-hidden />}
            shortcut="Ctrl L"
            onClick={() => {
              close()
              navigate('/trocar-usuario')
            }}
          >
            Trocar usuário
          </MenuItem>
          <MenuItem
            icon={<LogOut size={16} strokeWidth={1.75} aria-hidden />}
            onClick={() => {
              close()
              navigate('/sair')
            }}
          >
            Sair deste computador
          </MenuItem>
        </>
      )}
    </Menu>
  )
}
