import type { CustomerType, LegalBasis } from '@shared/domain'
import { Checkbox, SelectField, TextArea, TextField } from '@renderer/ds'
import { cx } from '@renderer/lib/cx'
import { formatDocument, onlyDigits } from '@renderer/lib/format'
import { KIND_LABEL, LEGAL_BASIS } from './customers'
import type { CustomerForm } from './forms'

/** Escolha curta entre poucas opções (radiogroup com cara de abas). */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: T
  options: readonly (readonly [T, string])[]
  onChange: (v: T) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={cx(
            'h-8 cursor-pointer rounded-md border px-3 text-[13px]',
            value === v ? 'border-primary bg-primary-soft font-medium text-primary' : 'border-line-strong'
          )}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

const KINDS = (Object.keys(KIND_LABEL) as CustomerType[]).map((k) => [k, KIND_LABEL[k]] as const)

/**
 * Dados do cliente (RF-01): tipo, nome, CPF/CNPJ opcional, observações, base legal (RN-31)
 * e consentimento por canal. Usado na edição da ficha e no cadastro completo.
 */
export function CustomerFields({
  form: f,
  errors,
  onChange,
  autoFocus
}: {
  form: CustomerForm
  errors: Partial<Record<'name' | 'document' | 'notes', string | undefined>>
  onChange: (patch: Partial<CustomerForm>) => void
  autoFocus?: boolean
}) {
  const company = f.type === 'company'
  return (
    <div className="flex flex-col gap-4">
      <Segmented
        label="Tipo de cliente"
        value={f.type}
        options={KINDS}
        onChange={(type) => onChange({ type })}
      />
      <TextField
        label={company ? 'Razão social ou nome fantasia' : 'Nome completo'}
        autoFocus={autoFocus}
        value={f.name}
        onChange={(e) => onChange({ name: e.target.value })}
        error={errors.name}
        maxLength={200}
      />
      <div className="grid grid-cols-2 gap-4">
        <TextField
          label={company ? 'CNPJ' : 'CPF'}
          optional
          inputMode="numeric"
          value={f.document}
          onChange={(e) => onChange({ document: e.target.value })}
          onBlur={() => onDocumentBlur(f.document, onChange)}
          error={errors.document}
          maxLength={20}
        />
        <SelectField
          label="Base legal (LGPD)"
          value={f.legalBasis}
          onChange={(e) => onChange({ legalBasis: e.target.value as LegalBasis })}
          hint="Por que a loja guarda os dados deste cliente."
        >
          {LEGAL_BASIS.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
        </SelectField>
      </div>
      <fieldset className="flex flex-col">
        <legend className="mb-1 text-label text-ink-muted">O cliente aceita receber avisos da OS</legend>
        <Checkbox
          label="Por WhatsApp"
          checked={f.whatsapp}
          onChange={(e) => onChange({ whatsapp: e.target.checked })}
        />
        <Checkbox
          label="Por e-mail"
          checked={f.email}
          onChange={(e) => onChange({ email: e.target.checked })}
        />
      </fieldset>
      <TextArea
        label="Observações"
        optional
        value={f.notes}
        onChange={(e) => onChange({ notes: e.target.value })}
        error={errors.notes}
        maxLength={2000}
        rows={3}
      />
    </div>
  )
}

/** Ao sair do campo, mostra o documento com máscara se tiver o tamanho certo. */
function onDocumentBlur(value: string, onChange: (p: Partial<CustomerForm>) => void) {
  const d = onlyDigits(value)
  if (d.length === 11 || d.length === 14) onChange({ document: formatDocument(d) })
}
