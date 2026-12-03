import { cx } from '@renderer/lib/cx'

/** Marcador de atalho de teclado ("F2", "Ctrl K"). */
export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cx(
        'rounded-sm border border-current px-1 font-mono text-[11px] leading-4 whitespace-nowrap opacity-75',
        className
      )}
    >
      {children}
    </kbd>
  )
}
