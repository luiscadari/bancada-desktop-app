import { cx } from '@renderer/lib/cx'
import { Icon } from './Icon'
import { Kbd } from './Kbd'

export interface SearchBarProps extends React.ComponentProps<'input'> {
  /** Atalho global que foca a busca. Padrão "Ctrl K". O atalho em si é ligado pela tela. */
  shortcut?: string
  /** Se informado, mostra o botão de ler o QR code da etiqueta. */
  onScan?: () => void
}

export function SearchBar({ shortcut = 'Ctrl K', onScan, className, ...rest }: SearchBarProps) {
  return (
    <div
      role="search"
      className={cx(
        'flex h-10 w-full max-w-[560px] items-center gap-2 rounded-md border border-line-strong bg-surface-raised px-3 text-ink-muted',
        'focus-within:border-primary focus-within:shadow-[0_0_0_1px_var(--primary)] transition-[border-color,box-shadow] duration-(--dur-fast) ease-out',
        className
      )}
    >
      <Icon name="search" size={18} />
      <input
        type="search"
        placeholder="Buscar OS, cliente, telefone, nº de série…"
        aria-label="Busca"
        {...rest}
        className="h-full min-w-0 flex-1 border-0 bg-transparent text-ink outline-none focus-visible:shadow-none [&::-webkit-search-cancel-button]:hidden"
      />
      {onScan ? (
        <button
          type="button"
          onClick={onScan}
          title="Ler QR code da etiqueta"
          aria-label="Ler QR code da etiqueta"
          className="press inline-flex cursor-pointer rounded-sm p-1 text-ink-muted hover:bg-primary-soft hover:text-primary"
        >
          <Icon name="qr" size={18} />
        </button>
      ) : null}
      <Kbd>{shortcut}</Kbd>
    </div>
  )
}
