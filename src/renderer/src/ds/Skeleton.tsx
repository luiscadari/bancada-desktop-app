import { cx } from '@renderer/lib/cx'

/** Larguras das barras por linha, variando para não parecer uma grade. */
const WIDTHS = ['72%', '54%', '64%', '48%', '68%', '58%']

/**
 * Lugar de uma lista enquanto ela carrega: linhas na altura das reais (48px) com um brilho lento,
 * para a tela não pular quando os dados chegam. O texto vai para leitores de tela.
 */
export function SkeletonTable({
  label,
  rows = 6,
  className
}: {
  /** Ex.: "Carregando a fila…". */
  label: string
  rows?: number
  className?: string
}) {
  return (
    <div
      role="status"
      className={cx('overflow-hidden rounded-lg border border-line bg-surface-raised', className)}
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden className="h-8 border-b border-line bg-surface-sunken" />
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          aria-hidden
          className="flex h-12 items-center gap-6 border-b border-line px-4 last:border-b-0"
          style={{ opacity: 1 - i * 0.12 }}
        >
          <span className="skeleton h-3 w-20 flex-none" />
          <span className="skeleton h-5 w-28 flex-none" />
          <span className="skeleton h-3" style={{ width: WIDTHS[i % WIDTHS.length] }} />
        </div>
      ))}
    </div>
  )
}
