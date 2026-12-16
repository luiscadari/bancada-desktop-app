import { cx } from '@renderer/lib/cx'
import { Kbd } from './Kbd'

export interface ButtonProps extends React.ComponentProps<'button'> {
  /** primary: a ação da tela (no máximo uma por tela). secondary: padrão. ghost: ação terciária. danger: cancelar ou estornar. */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  /** md = 36px (padrão do app), sm = 32px (tabelas e barras densas), lg = 48px (portal do cliente). */
  size?: 'md' | 'sm' | 'lg'
  /** Atalho exibido à direita do rótulo, ex.: "F2", "Ctrl+Enter". O atalho em si é ligado pela tela. */
  shortcut?: string
}

const VARIANTS = {
  primary: 'bg-primary text-on-primary border-transparent',
  secondary: 'bg-surface-raised text-ink border-line-strong',
  ghost: 'bg-transparent text-primary border-transparent',
  danger: 'bg-surface-raised text-danger border-danger'
} as const

const SIZES = {
  md: 'h-9 px-3 rounded-md',
  sm: 'h-8 px-3 rounded-md text-[13px]',
  lg: 'h-12 px-6 rounded-xl text-base'
} as const

export function Button({
  variant = 'secondary',
  size = 'md',
  shortcut,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'press inline-flex cursor-pointer items-center gap-2 border font-medium whitespace-nowrap',
        'hover:brightness-[.96] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...rest}
    >
      <span className="inline-flex items-center gap-2">{children}</span>
      {shortcut ? <Kbd>{shortcut}</Kbd> : null}
    </button>
  )
}
