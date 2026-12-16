import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { cx } from '@renderer/lib/cx'

/**
 * Campos de formulário do app: 36px, borda `line-strong`, foco em `primary`.
 * Rótulo em `label`, ajuda em `caption`, erro em `danger` dizendo o que fazer.
 */
export const controlClass = cx(
  'h-9 w-full min-w-0 rounded-md border border-line-strong bg-surface-raised px-3 text-ink',
  'focus:border-primary focus-visible:shadow-[0_0_0_1px_var(--primary)] outline-none transition-[border-color,box-shadow] duration-(--dur-fast) ease-out',
  'disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-muted',
  'aria-invalid:border-danger'
)

interface FieldShellProps {
  label: React.ReactNode
  hint?: React.ReactNode
  error?: string
  /** Mostra "(opcional)" ao lado do rótulo. */
  optional?: boolean
  id: string
  className?: string
  children: React.ReactNode
}

function FieldShell({ label, hint, error, optional, id, className, children }: FieldShellProps) {
  return (
    <div className={cx('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="text-label text-ink-muted">
        {label}
        {optional ? <span className="font-normal"> (opcional)</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="animate-fade-in text-caption text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-caption text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

function describedBy(id: string, error?: string, hint?: React.ReactNode) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined
}

export interface TextFieldProps extends Omit<React.ComponentProps<'input'>, 'id'> {
  label: React.ReactNode
  hint?: React.ReactNode
  error?: string
  optional?: boolean
  id?: string
  /** Fonte mono para o que se confere caractere a caractere (nº de série, SKU). */
  code?: boolean
  fieldClassName?: string
}

export function TextField({
  label,
  hint,
  error,
  optional,
  id,
  code,
  fieldClassName,
  className,
  ...rest
}: TextFieldProps) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      optional={optional}
      id={fid}
      className={fieldClassName}
    >
      <input
        id={fid}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fid, error, hint)}
        className={cx(controlClass, code && 'font-mono text-code', className)}
        {...rest}
      />
    </FieldShell>
  )
}

export interface TextAreaProps extends Omit<React.ComponentProps<'textarea'>, 'id'> {
  label: React.ReactNode
  hint?: React.ReactNode
  error?: string
  optional?: boolean
  id?: string
  fieldClassName?: string
}

export function TextArea({
  label,
  hint,
  error,
  optional,
  id,
  fieldClassName,
  className,
  ...rest
}: TextAreaProps) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      optional={optional}
      id={fid}
      className={fieldClassName}
    >
      <textarea
        id={fid}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fid, error, hint)}
        className={cx(controlClass, 'h-auto min-h-20 resize-y py-2', className)}
        {...rest}
      />
    </FieldShell>
  )
}

export interface SelectFieldProps extends Omit<React.ComponentProps<'select'>, 'id'> {
  label: React.ReactNode
  hint?: React.ReactNode
  error?: string
  optional?: boolean
  id?: string
  fieldClassName?: string
}

export function SelectField({
  label,
  hint,
  error,
  optional,
  id,
  fieldClassName,
  className,
  children,
  ...rest
}: SelectFieldProps) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      optional={optional}
      id={fid}
      className={fieldClassName}
    >
      <div className="relative">
        <select
          id={fid}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(fid, error, hint)}
          className={cx(controlClass, 'cursor-pointer appearance-none pr-8', className)}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown
          size={16}
          strokeWidth={1.75}
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-ink-muted"
        />
      </div>
    </FieldShell>
  )
}

export interface CheckboxProps extends Omit<React.ComponentProps<'input'>, 'type'> {
  label: React.ReactNode
  description?: React.ReactNode
}

export function Checkbox({ label, description, className, id, ...rest }: CheckboxProps) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <label htmlFor={fid} className={cx('flex cursor-pointer items-start gap-2 py-1', className)}>
      <span className="relative mt-0.5 inline-flex size-4 flex-none">
        <input
          id={fid}
          type="checkbox"
          className="peer size-4 cursor-pointer appearance-none rounded-sm border border-line-strong bg-surface-raised checked:border-primary checked:bg-primary"
          {...rest}
        />
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden size-4 text-on-primary peer-checked:block"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      <span className="flex flex-col">
        <span>{label}</span>
        {description ? <span className="text-caption text-ink-muted">{description}</span> : null}
      </span>
    </label>
  )
}
