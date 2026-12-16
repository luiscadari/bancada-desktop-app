import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { cx } from '@renderer/lib/cx'
import { useExitDelay } from '@renderer/lib/motion'

export interface DialogProps {
  open: boolean
  onClose: () => void
  title: React.ReactNode
  description?: React.ReactNode
  children: React.ReactNode
  /** Botões do rodapé, ação principal à direita. */
  footer?: React.ReactNode
  width?: number
  className?: string
}

/**
 * Modal sobre o <dialog> nativo: prende o foco, fecha com Esc e devolve o foco ao sair.
 * Flutua, então é o lugar da `shadow-overlay`.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 480,
  className
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  // O conteúdo fica até a saída animada terminar, para a caixa não sumir vazia.
  const mounted = useExitDelay(open)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      style={{ width }}
      className={cx(
        'm-auto max-h-[calc(100vh-48px)] max-w-[calc(100vw-48px)] rounded-lg border border-line bg-surface-raised p-0 text-ink shadow-overlay',
        'motion-overlay',
        className
      )}
    >
      {mounted ? (
        <div className="flex max-h-[inherit] flex-col">
          <header className="flex items-start gap-4 border-b border-line px-6 pt-5 pb-4">
            <div className="flex-1">
              <h2 className="text-title">{title}</h2>
              {description ? <p className="mt-1 text-ink-muted">{description}</p> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="press -mr-2 inline-flex cursor-pointer rounded-md p-1.5 text-ink-muted hover:bg-surface-sunken hover:text-ink"
            >
              <X size={18} strokeWidth={1.75} aria-hidden />
            </button>
          </header>
          <div className="overflow-y-auto px-6 py-5">{children}</div>
          {footer ? (
            <footer className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</footer>
          ) : null}
        </div>
      ) : null}
    </dialog>
  )
}
