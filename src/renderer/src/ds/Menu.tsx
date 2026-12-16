import { useId, useRef } from 'react'
import { Check } from 'lucide-react'
import { cx } from '@renderer/lib/cx'
import { Kbd } from './Kbd'

interface MenuProps {
  /** Conteúdo do botão que abre o menu. */
  label: React.ReactNode
  /** Nome acessível do botão, quando `label` não é texto. */
  ariaLabel?: string
  triggerClassName?: string
  align?: 'start' | 'end'
  width?: number
  children: (close: () => void) => React.ReactNode
}

/**
 * Menu suspenso sobre o `popover` nativo (fecha com Esc e clique fora) e ancorado ao botão
 * por CSS anchor positioning. Setas movem entre os itens.
 */
export function Menu({
  label,
  ariaLabel,
  triggerClassName,
  align = 'end',
  width = 240,
  children
}: MenuProps) {
  const id = useId()
  const anchor = `--menu-${id.replace(/[^a-zA-Z0-9]/g, '')}`
  const ref = useRef<HTMLDivElement>(null)
  const close = () => (document.getElementById(id) as HTMLElement | null)?.hidePopover()

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return
    const items = Array.from(
      ref.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])') ?? []
    )
    if (!items.length) return
    e.preventDefault()
    const i = items.indexOf(document.activeElement as HTMLElement)
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? items.length - 1
          : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    items[next]?.focus()
  }

  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-haspopup="menu"
        aria-label={ariaLabel}
        className={cx(
          'press inline-flex h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-ink hover:bg-surface-sunken',
          triggerClassName
        )}
        style={{ anchorName: anchor } as React.CSSProperties}
      >
        {label}
      </button>
      <div
        ref={ref}
        id={id}
        popover="auto"
        role="menu"
        onKeyDown={onKeyDown}
        onToggle={(e) => {
          if ((e as unknown as ToggleEvent).newState === 'open') {
            ref.current?.querySelector<HTMLElement>('[role^="menuitem"]:not([disabled])')?.focus()
          }
        }}
        className="motion-overlay m-0 rounded-lg border border-line bg-surface-raised p-1 text-ink shadow-overlay"
        style={
          {
            positionAnchor: anchor,
            position: 'fixed',
            top: 'anchor(bottom)',
            marginTop: 4,
            width,
            ...(align === 'end' ? { right: 'anchor(right)', left: 'auto' } : { left: 'anchor(left)' })
          } as React.CSSProperties
        }
      >
        {children(close)}
      </div>
    </>
  )
}

interface MenuItemProps extends Omit<React.ComponentProps<'button'>, 'role'> {
  shortcut?: string
  checked?: boolean
  tone?: 'default' | 'danger'
  icon?: React.ReactNode
}

export function MenuItem({
  shortcut,
  checked,
  tone = 'default',
  icon,
  className,
  children,
  ...rest
}: MenuItemProps) {
  const radio = checked !== undefined
  return (
    <button
      type="button"
      role={radio ? 'menuitemradio' : 'menuitem'}
      aria-checked={radio ? checked : undefined}
      className={cx(
        'flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left transition-colors duration-(--dur-fast)',
        'hover:bg-surface-sunken focus-visible:bg-surface-sunken focus-visible:shadow-none',
        'disabled:cursor-not-allowed disabled:opacity-50',
        tone === 'danger' ? 'text-danger' : 'text-ink',
        className
      )}
      {...rest}
    >
      <span className="inline-flex w-4 flex-none justify-center text-ink-muted">
        {radio ? (
          checked ? (
            <Check size={16} strokeWidth={2} aria-hidden className="text-primary" />
          ) : null
        ) : (
          icon
        )}
      </span>
      <span className="flex-1 truncate">{children}</span>
      {shortcut ? <Kbd>{shortcut}</Kbd> : null}
    </button>
  )
}

export function MenuSeparator() {
  return <div role="separator" className="my-1 border-t border-line" />
}

export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <div className="px-2 pt-1.5 pb-1 text-label text-ink-muted">{children}</div>
}
